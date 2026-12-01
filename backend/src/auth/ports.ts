/**
 * Puertos (interfaces) del modulo de autenticacion.
 *
 * La logica de auth depende solo de estas interfaces; las implementaciones
 * reales usan Prisma y los tests usan repositorios en memoria. Esto permite
 * probar el bloqueo con un reloj inyectable sin base de datos.
 */

export interface UserRecord {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly isAdmin: boolean;
  readonly mustChangePassword: boolean;
  readonly failedAttempts: number;
  readonly lockedUntil: Date | null;
}

export interface NewUser {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly isAdmin: boolean;
  readonly mustChangePassword: boolean;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  /** Todas las cuentas (listado del administrador, Slice 6). */
  listAll(): Promise<UserRecord[]>;
  /** Primer (y unico) usuario con `isAdmin = true`. */
  findAdministrator(): Promise<UserRecord | null>;
  /** @throws error con `code === 'P2002'` si el email ya existe (carrera). */
  create(user: NewUser): Promise<UserRecord>;
  updateLockState(
    id: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void>;
  /**
   * Cambia la contrasena, limpia `must_change_password` y reinicia el bloqueo
   * (un cambio correcto equivale a un acceso correcto, S-21).
   */
  updatePassword(id: string, passwordHash: string): Promise<void>;
  /**
   * Restablecimiento por el administrador (Slice 6): fija el hash de la
   * contrasena temporal y marca `must_change_password = true`. **No** altera el
   * bloqueo (`failed_attempts`/`locked_until`), segun el contrato y P-20/S-32.
   */
  applyTemporaryPassword(id: string, passwordHash: string): Promise<void>;
}

export interface SessionRecord {
  readonly tokenHash: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly lastUsedAt: Date;
}

export interface SessionWithUser {
  readonly session: SessionRecord;
  readonly user: UserRecord;
}

export interface SessionRepository {
  create(tokenHash: string, userId: string, now: Date): Promise<void>;
  findWithUser(tokenHash: string): Promise<SessionWithUser | null>;
  touch(tokenHash: string, now: Date): Promise<void>;
  delete(tokenHash: string): Promise<void>;
  /**
   * Borra todas las sesiones del usuario salvo la indicada (al cambiar la
   * contrasena propia, P-12 / S-20).
   */
  deleteAllForUserExcept(userId: string, keepTokenHash: string): Promise<void>;
  /**
   * Borra todas las sesiones del usuario (al restablecer su contrasena por el
   * administrador, S-32).
   */
  deleteAllForUser(userId: string): Promise<void>;
}
