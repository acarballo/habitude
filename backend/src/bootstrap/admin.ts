import { generateTemporaryPassword, type PasswordHasher } from '../auth/password.js';
import type { UserRepository } from '../auth/ports.js';
import { newUserId } from '../auth/tokens.js';
import { normalizeEmail } from '../auth/validation.js';

export type BootstrapStatus =
  | 'created'
  | 'created-with-temporary-password'
  | 'already-provisioned'
  | 'email-conflict';

export interface BootstrapResult {
  readonly status: BootstrapStatus;
  /**
   * Contrasena temporal generada (solo cuando `status` es
   * `created-with-temporary-password`). Quien llama debe mostrarla una sola vez
   * en la consola; nunca se guarda en logs ni en disco.
   */
  readonly temporaryPassword?: string;
}

export interface BootstrapOptions {
  readonly users: UserRepository;
  readonly passwordHasher: PasswordHasher;
  readonly adminEmail: string;
  /** Si falta, se genera una temporal y la cuenta queda `mustChangePassword`. */
  readonly adminPassword?: string;
  readonly generatePassword?: () => string;
  readonly createId?: () => string;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Provision del administrador unico en el arranque (ADR-0006).
 *
 * - Idempotente: si ya existe un administrador, no crea otro.
 * - Nunca se registra por la API publica.
 * - La unicidad final la garantiza la base de datos (`users.admin_slot` con
 *   UNIQUE), que cubre tambien dos instancias arrancando a la vez.
 */
export async function ensureAdministrator(options: BootstrapOptions): Promise<BootstrapResult> {
  if ((await options.users.findAdministrator()) !== null) {
    return { status: 'already-provisioned' };
  }

  const email = normalizeEmail(options.adminEmail);
  if ((await options.users.findByEmail(email)) !== null) {
    // Una cuenta normal ocupa el email configurado: no se promociona en
    // silencio. Requiere intervencion manual del operador.
    return { status: 'email-conflict' };
  }

  const usesTemporaryPassword = options.adminPassword === undefined;
  const password = options.adminPassword ?? (options.generatePassword ?? generateTemporaryPassword)();
  const passwordHash = await options.passwordHasher.hash(password);

  try {
    await options.users.create({
      id: (options.createId ?? newUserId)(),
      email,
      passwordHash,
      isAdmin: true,
      mustChangePassword: usesTemporaryPassword,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Carrera con otra instancia: si ya hay administrador, la provision esta
      // hecha; si no, el email lo ocupa una cuenta normal.
      const status = (await options.users.findAdministrator()) !== null
        ? 'already-provisioned'
        : 'email-conflict';
      return { status };
    }
    throw error;
  }

  return usesTemporaryPassword
    ? { status: 'created-with-temporary-password', temporaryPassword: password }
    : { status: 'created' };
}
