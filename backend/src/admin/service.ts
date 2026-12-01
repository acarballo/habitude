import { systemClock, type Clock } from '../auth/clock.js';
import { argon2PasswordHasher, generateTemporaryPassword, type PasswordHasher } from '../auth/password.js';
import type { SessionRepository, UserRepository } from '../auth/ports.js';
import { errors } from '../http/errors.js';

/** Resumen de cuenta para el listado del administrador (contrato `AccountSummary`). */
export interface AccountSummary {
  readonly id: string;
  readonly email: string;
  readonly locked: boolean;
  readonly mustChangePassword: boolean;
}

export interface ResetPasswordResult {
  /** Contrasena temporal mostrada una sola vez al administrador (S-31). */
  readonly temporaryPassword: string;
}

export interface AdminServiceDeps {
  readonly users: UserRepository;
  readonly sessions: SessionRepository;
  readonly clock?: Clock;
  readonly passwordHasher?: PasswordHasher;
  /** Inyectable en tests; por defecto 96 bits base64url (>= 6 caracteres). */
  readonly generatePassword?: () => string;
}

export interface AdminService {
  /** Listado de cuentas sin tareas ni contadores (P-08, contrato). */
  listAccounts(): Promise<AccountSummary[]>;
  /** Desbloquea la cuenta: `failed_attempts = 0`, `locked_until = null` (P-10). */
  unlockAccount(id: string): Promise<void>;
  /**
   * Genera una temporal, la guarda hasheada, marca el cambio obligatorio e
   * invalida todas las sesiones de la cuenta objetivo (S-30, S-32). No altera
   * el bloqueo (P-20 y contrato).
   */
  resetPassword(id: string): Promise<ResetPasswordResult>;
}

/**
 * Servicio de administracion de cuentas (Slice 6).
 *
 * Solo accede a `users` y `sessions`: no toca las tareas, por lo que ninguna
 * respuesta puede exponer contenido de ningun usuario (P-08, FE-15).
 */
export class DefaultAdminService implements AdminService {
  private readonly users: UserRepository;
  private readonly sessions: SessionRepository;
  private readonly clock: Clock;
  private readonly hasher: PasswordHasher;
  private readonly generatePassword: () => string;

  constructor(deps: AdminServiceDeps) {
    this.users = deps.users;
    this.sessions = deps.sessions;
    this.clock = deps.clock ?? systemClock;
    this.hasher = deps.passwordHasher ?? argon2PasswordHasher;
    this.generatePassword = deps.generatePassword ?? generateTemporaryPassword;
  }

  async listAccounts(): Promise<AccountSummary[]> {
    const now = this.clock.now();
    const users = await this.users.listAll();
    return users.map((user) => ({
      id: user.id,
      email: user.email,
      locked: user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime(),
      mustChangePassword: user.mustChangePassword,
    }));
  }

  async unlockAccount(id: string): Promise<void> {
    const user = await this.users.findById(id);
    if (user === null) {
      throw errors.accountNotFound();
    }
    // Desbloqueo inmediato: reinicia contador y levanta el bloqueo (P-10, CL-20).
    await this.users.updateLockState(user.id, 0, null);
  }

  async resetPassword(id: string): Promise<ResetPasswordResult> {
    const user = await this.users.findById(id);
    if (user === null) {
      throw errors.accountNotFound();
    }

    // Se hashea antes de escribir: si falla el hash, la cuenta no cambia.
    const temporaryPassword = this.generatePassword();
    const passwordHash = await this.hasher.hash(temporaryPassword);

    // `must_change_password = true` sin tocar el bloqueo (contrato, P-20, S-32).
    await this.users.applyTemporaryPassword(user.id, passwordHash);
    // Invalida todas las sesiones abiertas de la cuenta objetivo (S-32).
    await this.sessions.deleteAllForUser(user.id);

    return { temporaryPassword };
  }
}
