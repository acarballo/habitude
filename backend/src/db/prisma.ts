import { PrismaClient } from '@prisma/client';
import type { AppConfig } from '../config/env.js';

export function createPrismaClient(
  config: Pick<AppConfig, 'databaseUrl'>,
): PrismaClient {
  return new PrismaClient({
    datasourceUrl: config.databaseUrl,
    log: [],
  });
}

/**
 * Comprueba que el motor responde con una consulta trivial.
 * Se usa en el arranque (aviso, no bloqueante) y en `npm run db:check`.
 */
export async function checkDatabaseConnection(prisma: PrismaClient): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
