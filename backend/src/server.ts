import type { PrismaClient } from '@prisma/client';
import { DefaultAdminService } from './admin/service.js';
import { buildApp } from './app.js';
import { argon2PasswordHasher } from './auth/password.js';
import {
  createPrismaSessionRepository,
  createPrismaUserRepository,
} from './auth/prisma-repositories.js';
import { DefaultAuthService } from './auth/service.js';
import { ensureAdministrator, type BootstrapResult } from './bootstrap/admin.js';
import {
  describeDatabaseTarget,
  EnvConfigError,
  loadEnvConfig,
  type AppConfig,
} from './config/env.js';
import { checkDatabaseConnection, createPrismaClient } from './db/prisma.js';
import { createPrismaTaskRepository } from './tasks/prisma-repositories.js';
import { DefaultTaskService } from './tasks/service.js';
import { DefaultTodayService } from './today/service.js';

async function verifyDatabase(prisma: PrismaClient, config: AppConfig): Promise<boolean> {
  const target = describeDatabaseTarget(config.databaseUrl);
  try {
    await checkDatabaseConnection(prisma);
    // Sin datos sensibles: solo host, puerto y nombre de la base.
    process.stdout.write(
      `[arranque] Conexion a la base de datos verificada (${target.host}:${target.port}/${target.database}).\n`,
    );
    return true;
  } catch {
    // No se registra el error de conexion: puede contener la URL con credenciales.
    process.stderr.write(
      `[arranque] Aviso: no se pudo verificar la conexion a la base de datos (${target.host}:${target.port}/${target.database}). La API arranca igualmente; comprueba el servidor de base de datos con "npm run db:check".\n`,
    );
    return false;
  }
}

function reportBootstrap(result: BootstrapResult): void {
  switch (result.status) {
    case 'already-provisioned':
      process.stdout.write('[arranque] Administrador ya provisionado.\n');
      break;
    case 'created':
      process.stdout.write('[arranque] Administrador creado con la contrasena configurada.\n');
      break;
    case 'created-with-temporary-password':
      // Se imprime una sola vez en la consola, nunca en los logs estructurados.
      process.stdout.write('[arranque] Administrador creado con una contrasena temporal.\n');
      process.stdout.write(
        `[arranque] Contrasena temporal (se muestra una sola vez): ${result.temporaryPassword ?? ''}\n`,
      );
      process.stdout.write(
        '[arranque] Deberas cambiarla al entrar; no se vuelve a mostrar.\n',
      );
      break;
    case 'email-conflict':
      process.stderr.write(
        '[arranque] Aviso: ADMIN_EMAIL pertenece a una cuenta que no es administradora. Revisa la configuracion.\n',
      );
      break;
  }
}

async function main(): Promise<void> {
  let config: AppConfig;
  try {
    config = loadEnvConfig();
  } catch (error) {
    if (error instanceof EnvConfigError) {
      process.stderr.write(`Error de configuracion al arrancar:\n${error.message}\n`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }

  const prisma = createPrismaClient(config);
  const users = createPrismaUserRepository(prisma);
  const sessions = createPrismaSessionRepository(prisma);
  const auth = new DefaultAuthService({ users, sessions });
  const taskRepository = createPrismaTaskRepository(prisma);
  const tasks = new DefaultTaskService({ tasks: taskRepository });
  const today = new DefaultTodayService({ tasks: taskRepository });
  const admin = new DefaultAdminService({ users, sessions });

  const app = buildApp({
    logger: {
      level: config.logLevel,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'res.headers["set-cookie"]',
        ],
        censor: '[redactado]',
      },
    },
    auth: { auth, cookieName: config.sessionCookieName },
    tasks: { auth, cookieName: config.sessionCookieName, tasks },
    today: { auth, cookieName: config.sessionCookieName, today },
    admin: { auth, cookieName: config.sessionCookieName, admin },
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    app.log.info({ signal }, 'Apagando el servicio');
    try {
      await app.close();
      await prisma.$disconnect();
    } catch (error) {
      app.log.error({ error }, 'Error al apagar el servicio');
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  const databaseReady = await verifyDatabase(prisma, config);
  if (databaseReady) {
    try {
      const result = await ensureAdministrator({
        users,
        passwordHasher: argon2PasswordHasher,
        adminEmail: config.adminEmail,
        ...(config.adminPassword !== undefined ? { adminPassword: config.adminPassword } : {}),
      });
      reportBootstrap(result);
    } catch {
      // Sin detalles: el error de Prisma podria incluir datos de la consulta.
      process.stderr.write(
        '[arranque] Aviso: no se pudo provisionar el administrador. Revisa la configuracion y la base de datos.\n',
      );
    }
  }

  try {
    const address = await app.listen({ host: config.host, port: config.port });
    app.log.info({ address }, 'API de Habitude escuchando');
  } catch (error) {
    app.log.error({ error }, 'No se pudo iniciar el servidor HTTP');
    await prisma.$disconnect();
    process.exitCode = 1;
  }
}

await main();
