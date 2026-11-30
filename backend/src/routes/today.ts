import type { FastifyPluginAsync } from 'fastify';
import { createSessionGuard, getAuthContext, requireTaskAccess } from '../auth/guard.js';
import type { AuthService } from '../auth/service.js';
import { errorResponse } from '../http/schemas.js';
import { taskViewResponse, toTaskView } from '../tasks/view.js';
import type { TodayService } from '../today/service.js';

export interface TodayRoutesOptions {
  readonly auth: AuthService;
  readonly cookieName: string;
  readonly today: TodayService;
}

interface TodayQuery {
  readonly date: string;
}

/**
 * Vista Hoy segun `docs/api/openapi.yaml` (`GET /today`).
 *
 * `date` es obligatorio y lo envia el cliente con el dia local del dispositivo
 * (S-17). El schema exige `format: date`; el servicio valida ademas el
 * calendario real. La guarda es la misma que en tareas: sesion (401), sin
 * contrasena temporal (403) y sin administrador (403 TASK_ACCESS_FORBIDDEN).
 */
const todayQuerySchema = {
  type: 'object',
  required: ['date'],
  additionalProperties: false,
  properties: {
    date: { type: 'string', format: 'date' },
  },
} as const;

const todayViewResponse = {
  type: 'object',
  required: ['date', 'tasks', 'hasMore'],
  additionalProperties: false,
  properties: {
    date: { type: 'string' },
    tasks: { type: 'array', items: taskViewResponse },
    hasMore: { type: 'boolean' },
  },
} as const;

export const todayRoutes: FastifyPluginAsync<TodayRoutesOptions> = async (app, options) => {
  app.decorateRequest('authContext', null);
  const requireSession = createSessionGuard(options.auth, options.cookieName);
  const guarded = { preHandler: [requireSession, requireTaskAccess] };

  app.get<{ Querystring: TodayQuery }>(
    '/today',
    {
      ...guarded,
      schema: {
        querystring: todayQuerySchema,
        response: {
          200: todayViewResponse,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
        },
      },
    },
    async (request) => {
      const context = getAuthContext(request);
      const view = await options.today.get(context.user.id, request.query.date);
      return {
        date: view.date,
        tasks: view.tasks.map(toTaskView),
        hasMore: view.hasMore,
      };
    },
  );
};
