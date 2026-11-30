import type { FastifyPluginAsync } from 'fastify';
import { createSessionGuard, getAuthContext, requireTaskAccess } from '../auth/guard.js';
import type { AuthService } from '../auth/service.js';
import { errors } from '../http/errors.js';
import { errorResponse } from '../http/schemas.js';
import type { TaskSort } from '../tasks/ports.js';
import type { TaskService } from '../tasks/service.js';
import { TITLE_REQUIRED_MESSAGE } from '../tasks/validation.js';
import { taskViewResponse, toTaskView } from '../tasks/view.js';

export interface TaskRoutesOptions {
  readonly auth: AuthService;
  readonly cookieName: string;
  readonly tasks: TaskService;
}

interface TaskInputBody {
  readonly title: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}

interface TaskPatchBody {
  readonly title?: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}

interface ListQuery {
  readonly sort?: TaskSort;
  readonly limit?: number;
  readonly cursor?: string;
}

interface IdParams {
  readonly id: string;
}

const taskPageResponse = {
  type: 'object',
  required: ['items', 'nextCursor'],
  additionalProperties: false,
  properties: {
    items: { type: 'array', items: taskViewResponse },
    nextCursor: { type: 'string', nullable: true },
  },
} as const;

/**
 * `additionalProperties: false` en cada cuerpo de entrada: junto con
 * `ajv.customOptions.removeAdditional = false` (ver `app.ts`), una propiedad no
 * declarada produce `400` en lugar de descartarse en silencio.
 */
const taskInputBody = {
  type: 'object',
  required: ['title'],
  additionalProperties: false,
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 120 },
    dueDate: { type: ['string', 'null'], format: 'date' },
    weight: { type: 'integer', minimum: 1, maximum: 5, default: 3 },
  },
} as const;

const taskPatchBody = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 120 },
    dueDate: { type: ['string', 'null'], format: 'date' },
    weight: { type: 'integer', minimum: 1, maximum: 5 },
  },
} as const;

const listQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sort: { type: 'string', enum: ['dueDate', 'weight'], default: 'dueDate' },
    limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
    cursor: { type: 'string' },
  },
} as const;

const idParams = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', format: 'uuid' },
  },
} as const;

/**
 * Recorta el titulo antes de la validacion por schema para que la longitud se
 * cuente sin espacios laterales (S-23) y el mensaje de titulo vacio sea claro.
 * Se ejecuta en `preValidation`, antes de que Ajv valide el cuerpo.
 */
function normalizeTaskBody(body: unknown): void {
  if (typeof body !== 'object' || body === null) {
    return;
  }
  const record = body as { title?: unknown };
  if (typeof record.title === 'string') {
    const trimmed = record.title.trim();
    record.title = trimmed;
    if (trimmed.length === 0) {
      throw errors.validation([{ field: 'title', message: TITLE_REQUIRED_MESSAGE }]);
    }
  }
}

export const taskRoutes: FastifyPluginAsync<TaskRoutesOptions> = async (app, options) => {
  app.decorateRequest('authContext', null);
  const requireSession = createSessionGuard(options.auth, options.cookieName);
  // Orden: sesion valida (401) -> sin contrasena temporal (403) -> no admin (403).
  const guarded = { preHandler: [requireSession, requireTaskAccess] };

  app.get<{ Querystring: ListQuery }>(
    '/tasks',
    {
      ...guarded,
      schema: {
        querystring: listQuerySchema,
        response: { 200: taskPageResponse, 400: errorResponse, 401: errorResponse, 403: errorResponse },
      },
    },
    async (request) => {
      const context = getAuthContext(request);
      const page = await options.tasks.list(context.user.id, {
        sort: request.query.sort ?? 'dueDate',
        limit: request.query.limit ?? 100,
        cursor: request.query.cursor,
      });
      return {
        items: page.items.map(toTaskView),
        nextCursor: page.nextCursor,
      };
    },
  );

  app.post<{ Body: TaskInputBody }>(
    '/tasks',
    {
      ...guarded,
      preValidation: async (request) => {
        normalizeTaskBody(request.body);
      },
      schema: {
        body: taskInputBody,
        response: {
          201: taskViewResponse,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
        },
      },
    },
    async (request, reply) => {
      const context = getAuthContext(request);
      const task = await options.tasks.create(context.user.id, request.body);
      return reply.code(201).send(toTaskView(task));
    },
  );

  app.get<{ Params: IdParams }>(
    '/tasks/:id',
    {
      ...guarded,
      schema: {
        params: idParams,
        response: {
          200: taskViewResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request) => {
      const context = getAuthContext(request);
      const task = await options.tasks.get(context.user.id, request.params.id);
      return toTaskView(task);
    },
  );

  app.patch<{ Params: IdParams; Body: TaskPatchBody }>(
    '/tasks/:id',
    {
      ...guarded,
      preValidation: async (request) => {
        normalizeTaskBody(request.body);
      },
      schema: {
        params: idParams,
        body: taskPatchBody,
        response: {
          200: taskViewResponse,
          400: errorResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request) => {
      const context = getAuthContext(request);
      const task = await options.tasks.update(context.user.id, request.params.id, request.body);
      return toTaskView(task);
    },
  );

  app.post<{ Params: IdParams }>(
    '/tasks/:id/complete',
    {
      ...guarded,
      schema: {
        params: idParams,
        response: {
          200: taskViewResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request) => {
      const context = getAuthContext(request);
      const task = await options.tasks.complete(context.user.id, request.params.id);
      return toTaskView(task);
    },
  );

  app.delete<{ Params: IdParams }>(
    '/tasks/:id',
    {
      ...guarded,
      schema: {
        params: idParams,
        response: {
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request, reply) => {
      const context = getAuthContext(request);
      await options.tasks.remove(context.user.id, request.params.id);
      return reply.code(204).send();
    },
  );
};
