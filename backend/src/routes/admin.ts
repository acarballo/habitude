import type { FastifyPluginAsync } from 'fastify';
import type { AdminService } from '../admin/service.js';
import { createSessionGuard, requireAdministrator } from '../auth/guard.js';
import type { AuthService } from '../auth/service.js';
import { errorResponse } from '../http/schemas.js';

export interface AdminRoutesOptions {
  readonly auth: AuthService;
  readonly cookieName: string;
  readonly admin: AdminService;
}

interface IdParams {
  readonly id: string;
}

/**
 * Contrato `AccountSummary`: solo datos de cuenta; nunca tareas ni contadores
 * (P-08, FE-15). `additionalProperties: false` garantiza que no se filtre nada
 * mas aunque el servicio cambie.
 */
const accountSummaryResponse = {
  type: 'object',
  required: ['id', 'email', 'locked', 'mustChangePassword'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    email: { type: 'string' },
    locked: { type: 'boolean' },
    mustChangePassword: { type: 'boolean' },
  },
} as const;

const accountListResponse = {
  type: 'array',
  items: accountSummaryResponse,
} as const;

/** Contrato `ResetPasswordResponse`: la temporal se muestra una sola vez (S-31). */
const resetPasswordResponse = {
  type: 'object',
  required: ['temporaryPassword'],
  additionalProperties: false,
  properties: {
    temporaryPassword: { type: 'string' },
  },
} as const;

/**
 * El id se acepta como texto plano (sin `format: uuid`) para que cualquier
 * identificador desconocido responda `404` y no un `400` no declarado en el
 * contrato de administracion (FE-17, CL-29).
 */
const idParams = {
  type: 'object',
  required: ['id'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
  },
} as const;

/**
 * Rutas bajo `/admin/*` (Slice 6). Requieren sesion (401) y administrador
 * (403). Ningun endpoint devuelve tareas (P-08).
 */
export const adminRoutes: FastifyPluginAsync<AdminRoutesOptions> = async (app, options) => {
  app.decorateRequest('authContext', null);
  const requireSession = createSessionGuard(options.auth, options.cookieName);
  // Orden: sesion valida (401) -> administrador (403).
  const guarded = { preHandler: [requireSession, requireAdministrator] };

  app.get(
    '/admin/accounts',
    {
      ...guarded,
      schema: {
        response: {
          200: accountListResponse,
          401: errorResponse,
          403: errorResponse,
        },
      },
    },
    async () => options.admin.listAccounts(),
  );

  app.post<{ Params: IdParams }>(
    '/admin/accounts/:id/unlock',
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
      await options.admin.unlockAccount(request.params.id);
      return reply.code(204).send();
    },
  );

  app.post<{ Params: IdParams }>(
    '/admin/accounts/:id/reset-password',
    {
      ...guarded,
      schema: {
        params: idParams,
        response: {
          200: resetPasswordResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse,
        },
      },
    },
    async (request) => options.admin.resetPassword(request.params.id),
  );
};
