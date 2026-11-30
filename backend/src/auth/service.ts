import { randomBytes } from 'node:crypto';
import { errors } from '../http/errors.js';
import { systemClock, type Clock } from './clock.js';
import { argon2PasswordHasher, type PasswordHasher } from './password.js';
import type { SessionRepository, UserRecord, UserRepository } from './ports.js';
import { generateSessionToken, hashSessionToken, newUserId } from './tokens.js';
import { validateCredentials, validateNewPassword } from './validation.js';

/** 5 fallos consecutivos bloquean la cuenta 15 minutos (P-10, S-21). */
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface AuthServiceDeps {
  readonly users: UserRepository;
  readonly sessions: SessionRepository;
  readonly clock?: Clock;
  readonly passwordHasher?: PasswordHasher;
}

export interface AuthSessionResult {
  readonly token: string;
  readonly user: UserRecord;
}

export interface AuthService {
  register(email: string, password: string): Promise<AuthSessionResult>;
  login(email: string, password: string): Promise<AuthSessionResult>;
  /** Devuelve el usuario de la sesion o `null` si el token no es valido. */
  authenticate(token: string): Promise<UserRecord | null>;
  logout(token: string): Promise<void>;
  /**
   * Cambia la contrasena del usuario de la sesion `token`. La actual es
   * obligatoria salvo que haya una contrasena temporal pendiente. Invalida las
   * demas sesiones de la cuenta y conserva la actual (P-12, S-20).
   */
  changePassword(
    token: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<void>;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Servicio de autenticacion.
 *
 * - El bloqueo cuenta solo si la cuenta existe y se aplica tambien al
 *   administrador (S-33). La quinta falla consecutiva responde `423` y deja
 *   `locked_until = now + 15 min`; el mensaje no revela el tiempo restante.
 * - Las sesiones son opacas: se guarda solo el SHA-256 del token y no caducan.
 */
export class DefaultAuthService implements AuthService {
  private readonly users: UserRepository;
  private readonly sessions: SessionRepository;
  private readonly clock: Clock;
  private readonly hasher: PasswordHasher;
  private dummyHash: Promise<string> | undefined;

  constructor(deps: AuthServiceDeps) {
    this.users = deps.users;
    this.sessions = deps.sessions;
    this.clock = deps.clock ?? systemClock;
    this.hasher = deps.passwordHasher ?? argon2PasswordHasher;
  }

  async register(email: string, password: string): Promise<AuthSessionResult> {
    const credentials = validateCredentials(email, password);

    if ((await this.users.findByEmail(credentials.email)) !== null) {
      throw errors.emailAlreadyRegistered();
    }

    const passwordHash = await this.hasher.hash(credentials.password);
    let user: UserRecord;
    try {
      user = await this.users.create({
        id: newUserId(),
        email: credentials.email,
        passwordHash,
        // El registro publico nunca crea administradores (ADR-0006).
        isAdmin: false,
        mustChangePassword: false,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw errors.emailAlreadyRegistered();
      }
      throw error;
    }

    const token = await this.openSession(user.id);
    return { token, user };
  }

  async login(email: string, password: string): Promise<AuthSessionResult> {
    const credentials = validateCredentials(email, password);
    const now = this.clock.now();

    const found = await this.users.findByEmail(credentials.email);
    if (found === null) {
      // Iguala el coste de la verificacion y no almacena estado (CL-21).
      await this.consumeDummyHash(credentials.password);
      throw errors.invalidCredentials();
    }

    let user = await this.clearActiveLock(found, now);

    const isValid = await this.hasher.verify(user.passwordHash, credentials.password);
    if (!isValid) {
      await this.recordFailedAttempt(user, now);
      throw errors.invalidCredentials();
    }

    if (user.failedAttempts !== 0 || user.lockedUntil !== null) {
      await this.users.updateLockState(user.id, 0, null);
      user = { ...user, failedAttempts: 0, lockedUntil: null };
    }

    const token = await this.openSession(user.id);
    return { token, user };
  }

  async authenticate(token: string): Promise<UserRecord | null> {
    if (token.length === 0) {
      return null;
    }
    const tokenHash = hashSessionToken(token);
    const found = await this.sessions.findWithUser(tokenHash);
    if (found === null) {
      return null;
    }
    await this.sessions.touch(tokenHash, this.clock.now());
    return found.user;
  }

  async logout(token: string): Promise<void> {
    if (token.length === 0) {
      return;
    }
    await this.sessions.delete(hashSessionToken(token));
  }

  async changePassword(
    token: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<void> {
    if (token.length === 0) {
      throw errors.unauthenticated();
    }
    const tokenHash = hashSessionToken(token);
    const found = await this.sessions.findWithUser(tokenHash);
    if (found === null) {
      throw errors.unauthenticated();
    }

    const now = this.clock.now();
    const user = await this.clearActiveLock(found.user, now);

    // La nueva contrasena se valida antes de tocar nada: un error de formato no
    // cuenta como intento fallido.
    validateNewPassword(newPassword);

    // Con una temporal pendiente (mustChangePassword) la actual es opcional; en
    // el resto de casos es obligatoria (P-08, contrato `ChangePasswordRequest`).
    if (!user.mustChangePassword) {
      if (currentPassword === undefined || currentPassword.length === 0) {
        throw errors.validation([
          { field: 'currentPassword', message: 'Es obligatorio.' },
        ]);
      }
      const isValid = await this.hasher.verify(user.passwordHash, currentPassword);
      if (!isValid) {
        // Cuenta como intento fallido de la cuenta existente (CL-22, S-21).
        await this.recordFailedAttempt(user, now);
        throw errors.currentPasswordIncorrect();
      }
    }

    const passwordHash = await this.hasher.hash(newPassword);
    // Limpia `must_change_password` y el bloqueo; despues invalida las demas
    // sesiones conservando la actual (S-20, P-12, FP-13).
    await this.users.updatePassword(user.id, passwordHash);
    await this.sessions.deleteAllForUserExcept(user.id, tokenHash);
  }

  /**
   * Si el bloqueo esta activo lanza `423` sin revelar el tiempo (S-22). Si
   * expiro, lo limpia de forma perezosa y devuelve el usuario actualizado.
   */
  private async clearActiveLock(user: UserRecord, now: Date): Promise<UserRecord> {
    if (user.lockedUntil === null) {
      return user;
    }
    if (user.lockedUntil.getTime() > now.getTime()) {
      throw errors.accountLocked();
    }
    await this.users.updateLockState(user.id, 0, null);
    return { ...user, failedAttempts: 0, lockedUntil: null };
  }

  /**
   * Suma un fallo de contrasena. Al llegar al limite bloquea la cuenta y lanza
   * `423`; por debajo del limite solo actualiza el contador y vuelve, para que
   * cada llamada decida el error (credenciales invalidas o actual incorrecta).
   */
  private async recordFailedAttempt(user: UserRecord, now: Date): Promise<void> {
    const failedAttempts = user.failedAttempts + 1;
    if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(now.getTime() + LOCK_DURATION_MS);
      // El contador se reinicia; el bloqueo se levanta al expirar o al
      // desbloquear el administrador (Slice 6).
      await this.users.updateLockState(user.id, 0, lockedUntil);
      throw errors.accountLocked();
    }
    await this.users.updateLockState(user.id, failedAttempts, null);
  }

  private async openSession(userId: string): Promise<string> {
    const token = generateSessionToken();
    await this.sessions.create(hashSessionToken(token), userId, this.clock.now());
    return token;
  }

  private async consumeDummyHash(password: string): Promise<void> {
    this.dummyHash ??= this.hasher.hash(randomBytes(16).toString('base64url'));
    await this.hasher.verify(await this.dummyHash, password);
  }
}
