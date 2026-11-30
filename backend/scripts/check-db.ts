/**
 * Comprobacion manual de conectividad con la base de datos:
 *   npm run db:check
 *
 * No imprime credenciales ni la conexion completa.
 */
import { describeDatabaseTarget, EnvConfigError, loadEnvConfig } from '../src/config/env.js';
import { checkDatabaseConnection, createPrismaClient } from '../src/db/prisma.js';

let config;
try {
  config = loadEnvConfig();
} catch (error) {
  if (error instanceof EnvConfigError) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
    process.exit();
  }
  throw error;
}

const target = describeDatabaseTarget(config.databaseUrl);
const prisma = createPrismaClient(config);

try {
  await checkDatabaseConnection(prisma);
  process.stdout.write(
    `Conexion a la base de datos OK (${target.host}:${target.port}/${target.database}).\n`,
  );
} catch {
  process.stderr.write(
    `No se pudo conectar a la base de datos (${target.host}:${target.port}/${target.database}). Revisa DATABASE_URL y que el servidor MySQL/MariaDB este en marcha.\n`,
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
