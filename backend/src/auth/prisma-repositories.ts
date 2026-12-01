import type { PrismaClient } from '@prisma/client';
import type {
  NewUser,
  SessionRepository,
  SessionWithUser,
  UserRecord,
  UserRepository,
} from './ports.js';

const userSelect = {
  id: true,
  email: true,
  passwordHash: true,
  isAdmin: true,
  mustChangePassword: true,
  failedAttempts: true,
  lockedUntil: true,
} as const;

const sessionSelect = {
  tokenHash: true,
  userId: true,
  createdAt: true,
  lastUsedAt: true,
} as const;

export function createPrismaUserRepository(prisma: PrismaClient): UserRepository {
  return {
    async findByEmail(email: string): Promise<UserRecord | null> {
      return prisma.user.findUnique({ where: { email }, select: userSelect });
    },

    async findById(id: string): Promise<UserRecord | null> {
      return prisma.user.findUnique({ where: { id }, select: userSelect });
    },

    async listAll(): Promise<UserRecord[]> {
      return prisma.user.findMany({ select: userSelect, orderBy: { email: 'asc' } });
    },

    async findAdministrator(): Promise<UserRecord | null> {
      return prisma.user.findFirst({ where: { isAdmin: true }, select: userSelect });
    },

    async create(user: NewUser): Promise<UserRecord> {
      return prisma.user.create({
        data: {
          id: user.id,
          email: user.email,
          passwordHash: user.passwordHash,
          isAdmin: user.isAdmin,
          mustChangePassword: user.mustChangePassword,
        },
        select: userSelect,
      });
    },

    async updateLockState(
      id: string,
      failedAttempts: number,
      lockedUntil: Date | null,
    ): Promise<void> {
      await prisma.user.update({
        where: { id },
        data: { failedAttempts, lockedUntil },
      });
    },

    async updatePassword(id: string, passwordHash: string): Promise<void> {
      await prisma.user.update({
        where: { id },
        data: {
          passwordHash,
          // La temporal deja de ser valida y el bloqueo se reinicia (S-21).
          mustChangePassword: false,
          failedAttempts: 0,
          lockedUntil: null,
        },
      });
    },

    async applyTemporaryPassword(id: string, passwordHash: string): Promise<void> {
      await prisma.user.update({
        where: { id },
        // No se tocan `failed_attempts` ni `locked_until`: el restablecimiento no
        // altera el bloqueo (contrato `resetPassword`, P-20, S-32).
        data: { passwordHash, mustChangePassword: true },
      });
    },
  };
}

export function createPrismaSessionRepository(prisma: PrismaClient): SessionRepository {
  return {
    async create(tokenHash: string, userId: string, now: Date): Promise<void> {
      await prisma.session.create({
        data: { tokenHash, userId, createdAt: now, lastUsedAt: now },
      });
    },

    async findWithUser(tokenHash: string): Promise<SessionWithUser | null> {
      const found = await prisma.session.findUnique({
        where: { tokenHash },
        select: { ...sessionSelect, user: { select: userSelect } },
      });
      if (found === null) {
        return null;
      }
      const { user, ...session } = found;
      return { session, user };
    },

    async touch(tokenHash: string, now: Date): Promise<void> {
      // updateMany no falla si la sesion se borro entre la lectura y este punto.
      await prisma.session.updateMany({
        where: { tokenHash },
        data: { lastUsedAt: now },
      });
    },

    async delete(tokenHash: string): Promise<void> {
      await prisma.session.deleteMany({ where: { tokenHash } });
    },

    async deleteAllForUserExcept(userId: string, keepTokenHash: string): Promise<void> {
      await prisma.session.deleteMany({
        where: { userId, tokenHash: { not: keepTokenHash } },
      });
    },

    async deleteAllForUser(userId: string): Promise<void> {
      await prisma.session.deleteMany({ where: { userId } });
    },
  };
}
