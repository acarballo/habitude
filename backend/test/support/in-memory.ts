import type { FastifyInstance } from 'fastify';
import type { Clock } from '../../src/auth/clock.js';
import type { PasswordHasher } from '../../src/auth/password.js';
import type {
  NewUser,
  SessionRepository,
  SessionWithUser,
  UserRecord,
  UserRepository,
} from '../../src/auth/ports.js';
import { DefaultAuthService } from '../../src/auth/service.js';
import { buildApp } from '../../src/app.js';

/**
 * Repositorios en memoria con el mismo contrato que los de Prisma. Permiten
 * probar el servicio y las rutas sin base de datos.
 */

export class InMemoryUserRepository implements UserRepository {
  private readonly byEmail = new Map<string, UserRecord>();

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.byEmail.get(email) ?? null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    for (const user of this.byEmail.values()) {
      if (user.id === id) {
        return user;
      }
    }
    return null;
  }

  async listAll(): Promise<UserRecord[]> {
    return [...this.byEmail.values()].sort((a, b) => a.email.localeCompare(b.email));
  }

  async findAdministrator(): Promise<UserRecord | null> {
    for (const user of this.byEmail.values()) {
      if (user.isAdmin) {
        return user;
      }
    }
    return null;
  }

  // Sin `await` entre la comprobacion y la insercion: la operacion es atomica
  // dentro del bucle de eventos, como el UNIQUE de la base de datos.
  async create(user: NewUser): Promise<UserRecord> {
    if (this.byEmail.has(user.email)) {
      throw Object.assign(new Error('email duplicado'), { code: 'P2002' });
    }
    for (const existing of this.byEmail.values()) {
      if (existing.isAdmin && user.isAdmin) {
        throw Object.assign(new Error('administrador duplicado'), { code: 'P2002' });
      }
    }
    const record: UserRecord = {
      id: user.id,
      email: user.email,
      passwordHash: user.passwordHash,
      isAdmin: user.isAdmin,
      mustChangePassword: user.mustChangePassword,
      failedAttempts: 0,
      lockedUntil: null,
    };
    this.byEmail.set(record.email, record);
    return record;
  }

  async updateLockState(
    id: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    for (const [email, user] of this.byEmail) {
      if (user.id === id) {
        this.byEmail.set(email, { ...user, failedAttempts, lockedUntil });
        return;
      }
    }
    throw new Error(`usuario no encontrado: ${id}`);
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> {
    for (const [email, user] of this.byEmail) {
      if (user.id === id) {
        this.byEmail.set(email, {
          ...user,
          passwordHash,
          mustChangePassword: false,
          failedAttempts: 0,
          lockedUntil: null,
        });
        return;
      }
    }
    throw new Error(`usuario no encontrado: ${id}`);
  }

  async applyTemporaryPassword(id: string, passwordHash: string): Promise<void> {
    for (const [email, user] of this.byEmail) {
      if (user.id === id) {
        // Solo cambia el hash y la marca; el bloqueo se mantiene (P-20, S-32).
        this.byEmail.set(email, {
          ...user,
          passwordHash,
          mustChangePassword: true,
        });
        return;
      }
    }
    throw new Error(`usuario no encontrado: ${id}`);
  }

  /** Utilidad de tests para partir de una cuenta existente. */
  seed(user: UserRecord): void {
    this.byEmail.set(user.email, user);
  }

  snapshot(): UserRecord[] {
    return [...this.byEmail.values()];
  }

  get size(): number {
    return this.byEmail.size;
  }
}

export class InMemorySessionRepository implements SessionRepository {
  private readonly sessions = new Map<string, { userId: string; createdAt: Date; lastUsedAt: Date }>();

  constructor(private readonly users: InMemoryUserRepository) {}

  async create(tokenHash: string, userId: string, now: Date): Promise<void> {
    this.sessions.set(tokenHash, { userId, createdAt: now, lastUsedAt: now });
  }

  async findWithUser(tokenHash: string): Promise<SessionWithUser | null> {
    const stored = this.sessions.get(tokenHash);
    if (stored === undefined) {
      return null;
    }
    const user = await this.findUserById(stored.userId);
    if (user === null) {
      return null;
    }
    return {
      session: {
        tokenHash,
        userId: stored.userId,
        createdAt: stored.createdAt,
        lastUsedAt: stored.lastUsedAt,
      },
      user,
    };
  }

  async touch(tokenHash: string, now: Date): Promise<void> {
    const stored = this.sessions.get(tokenHash);
    if (stored !== undefined) {
      this.sessions.set(tokenHash, { ...stored, lastUsedAt: now });
    }
  }

  async delete(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async deleteAllForUserExcept(userId: string, keepTokenHash: string): Promise<void> {
    for (const [tokenHash, session] of this.sessions) {
      if (session.userId === userId && tokenHash !== keepTokenHash) {
        this.sessions.delete(tokenHash);
      }
    }
  }

  async deleteAllForUser(userId: string): Promise<void> {
    for (const [tokenHash, session] of this.sessions) {
      if (session.userId === userId) {
        this.sessions.delete(tokenHash);
      }
    }
  }

  /** Utilidad de tests: numero de sesiones de un usuario. */
  countForUser(userId: string): number {
    let total = 0;
    for (const session of this.sessions.values()) {
      if (session.userId === userId) {
        total += 1;
      }
    }
    return total;
  }

  get size(): number {
    return this.sessions.size;
  }

  private async findUserById(id: string): Promise<UserRecord | null> {
    for (const user of await this.allUsers()) {
      if (user.id === id) {
        return user;
      }
    }
    return null;
  }

  private async allUsers(): Promise<UserRecord[]> {
    // El repositorio en memoria de usuarios guarda por email; se expone via seed/find.
    return this.users.snapshot();
  }
}

export class FakeClock implements Clock {
  private current: Date;

  constructor(start: string | Date = '2026-11-12T10:00:00.000Z') {
    this.current = typeof start === 'string' ? new Date(start) : new Date(start.getTime());
  }

  now(): Date {
    return new Date(this.current.getTime());
  }

  advance(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }
}

/** Hash determinista y barato: los tests unitarios no pagan argon2id. */
export const fakePasswordHasher: PasswordHasher = {
  hash: async (password: string) => `fake-hash:${password}`,
  verify: async (passwordHash: string, password: string) =>
    passwordHash === `fake-hash:${password}`,
};

export interface AuthTestFixture {
  readonly app: FastifyInstance;
  readonly users: InMemoryUserRepository;
  readonly sessions: InMemorySessionRepository;
  readonly clock: FakeClock;
  readonly auth: DefaultAuthService;
  readonly cookieName: string;
}

export function createAuthTestFixture(start?: string | Date): AuthTestFixture {
  const users = new InMemoryUserRepository();
  const sessions = new InMemorySessionRepository(users);
  const clock = new FakeClock(start);
  const auth = new DefaultAuthService({
    users,
    sessions,
    clock,
    passwordHasher: fakePasswordHasher,
  });
  const cookieName = 'session';
  const app = buildApp({ auth: { auth, cookieName } });
  return { app, users, sessions, clock, auth, cookieName };
}

/** Extrae `name=value` de la cabecera `Set-Cookie` para reenviarla en tests. */
export function cookiePairFrom(response: { headers: Record<string, unknown> }, name: string): string {
  const raw = response.headers['set-cookie'];
  const values = Array.isArray(raw) ? raw.map(String) : [String(raw ?? '')];
  for (const value of values) {
    const pair = value.split(';', 1)[0] ?? '';
    if (pair.startsWith(`${name}=`)) {
      return pair;
    }
  }
  throw new Error(`Set-Cookie no contiene la cookie ${name}`);
}

export function seedUser(
  users: InMemoryUserRepository,
  overrides: Partial<UserRecord> & { email: string; password: string },
): UserRecord {
  const { password, ...rest } = overrides;
  const user: UserRecord = {
    id: rest.id ?? `00000000-0000-4000-8000-${String(users.size + 1).padStart(12, '0')}`,
    email: rest.email,
    passwordHash: rest.passwordHash ?? `fake-hash:${password}`,
    isAdmin: rest.isAdmin ?? false,
    mustChangePassword: rest.mustChangePassword ?? false,
    failedAttempts: rest.failedAttempts ?? 0,
    lockedUntil: rest.lockedUntil ?? null,
  };
  users.seed(user);
  return user;
}
