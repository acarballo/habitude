import cookie from '@fastify/cookie';
import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import { registerErrorHandler } from './http/error-handler.js';
import { adminRoutes, type AdminRoutesOptions } from './routes/admin.js';
import { authRoutes, type AuthRoutesOptions } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { taskRoutes, type TaskRoutesOptions } from './routes/tasks.js';
import { todayRoutes, type TodayRoutesOptions } from './routes/today.js';

export interface BuildAppOptions {
  /** Opciones de logger de Fastify (o `false` para silenciar, p. ej. en tests). */
  readonly logger?: FastifyServerOptions['logger'];
  /**
   * Servicio de auth y nombre de cookie. `server.ts` siempre lo pasa. Si se
   * omite (tests de salud), las rutas `/api/auth/*` no se registran.
   */
  readonly auth?: AuthRoutesOptions;
  /**
   * Servicio de tareas. Si se omite (tests que no tocan tareas), las rutas
   * `/api/tasks/*` no se registran.
   */
  readonly tasks?: TaskRoutesOptions;
  /**
   * Servicio de la vista Hoy. Si se omite, las rutas `/api/today` no se
   * registran.
   */
  readonly today?: TodayRoutesOptions;
  /**
   * Servicio de administracion. Si se omite, las rutas `/api/admin/*` no se
   * registran.
   */
  readonly admin?: AdminRoutesOptions;
}

/**
 * Construye la instancia de Fastify con las rutas de la API bajo `/api`.
 * No abre puertos ni conecta a la base de datos: eso es responsabilidad de
 * `server.ts` (y los tests usan `app.inject`).
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: false,
    ajv: {
      customOptions: {
        // Fastify descarta por defecto las propiedades extra (`removeAdditional:
        // true`). El contrato exige rechazarlas con 400 (decision 2026-11-14):
        // con `true` aqui y `additionalProperties: false` en cada schema de
        // entrada, Ajv responde con error de validacion en lugar de borrarlas.
        removeAdditional: false,
      },
    },
  });

  registerErrorHandler(app);
  app.register(cookie);
  app.register(healthRoutes, { prefix: '/api' });

  if (options.auth !== undefined) {
    app.register(authRoutes, { prefix: '/api', ...options.auth });
  }

  if (options.tasks !== undefined) {
    app.register(taskRoutes, { prefix: '/api', ...options.tasks });
  }

  if (options.today !== undefined) {
    app.register(todayRoutes, { prefix: '/api', ...options.today });
  }

  if (options.admin !== undefined) {
    app.register(adminRoutes, { prefix: '/api', ...options.admin });
  }

  return app;
}
