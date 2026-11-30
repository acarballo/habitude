import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { createSessionGuard, getAuthContext } from '../auth/guard.js';
import type { UserRecord } from '../auth/ports.js';
import type { AuthService } from '../auth/service.js';
import { errorResponse } from '../http/schemas.js';

export interface AuthRoutesOptions {
  readonly auth: AuthService;
  readonly cookieName: string;
}

/**
 * 400 dias es el maximo que respetan los navegadores actuales para `Max-Age`.
 * La sesion en base de datos no caduca (P-12): la cookie persistente evita
 * perder la sesion al cerrar el navegador (CA-13).
 */
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 400;

interface UserView {
  readonly id: string;
  readonly email: string;
  readonly isAdmin: boolean;
  readonly mustChangePassword: boolean;
}

function toUserView(user: UserRecord): UserView {
  return {
    id: user.id,
    email: user.email,
    isAdmin: user.isAdmin,
    mustChangePassword: user.mustChangePassword,
  };
}

const credentialsBody = {
  type: 'object',
  required: ['email', 'password'],
  additionalProperties: false,
  properties: {
    email: { type: 'string', format: 'email', maxLength: 255 },
    password: { type: 'string', minLength: 6, maxLength: 128 },
  },
} as const;

const changePasswordBody = {
  type: 'object',
  required: ['newPassword'],
  additionalProperties: false,
  properties: {
    // Opcional solo con contrasena temporal pendiente (contrato).
    currentPassword: { type: 'string' },
    newPassword: { type: 'string', minLength: 6, maxLength: 128 },
  },
} as const;

const userResponse = {
  type: 'object',
  required: ['id', 'email', 'isAdmin', 'mustChangePassword'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    email: { type: 'string' },
    isAdmin: { type: 'boolean' },
    mustChangePassword: { type: 'boolean' },
  },
} as const;

function setSessionCookie(reply: FastifyReply, cookieName: string, token: string): void {
  reply.setCookie(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: COOKIE_MAX_AGE_SECONDS,
    // Red local por HTTP (sin TLS): `Secure` impediria enviar la cookie.
    secure: false,
  });
}

interface CredentialsBody {
  readonly email: string;
  readonly password: string;
}

interface ChangePasswordBody {
  readonly currentPassword?: string;
  readonly newPassword: string;
}

/**
 * Normaliza el email antes de la validacion por JSON Schema: el formato
 * `email` no admite espacios laterales, pero el contrato normaliza el valor
 * (S-08). La validacion de dominio vuelve a normalizar por si se llama al
 * servicio directamente.
 */
function normalizeBodyEmail(body: unknown): void {
  if (typeof body !== 'object' || body === null) {
    return;
  }
  const record = body as { email?: unknown };
  if (typeof record.email === 'string') {
    record.email = record.email.trim().toLowerCase();
  }
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, options) => {
  app.decorateRequest('authContext', null);
  const requireSession = createSessionGuard(options.auth, options.cookieName);

  app.post<{ Body: CredentialsBody }>(
    '/auth/register',
    {
      preValidation: async (request) => {
        normalizeBodyEmail(request.body);
      },
      schema: {
        body: credentialsBody,
        response: { 201: userResponse, 400: errorResponse, 409: errorResponse },
      },
    },
    async (request, reply) => {
      const result = await options.auth.register(request.body.email, request.body.password);
      setSessionCookie(reply, options.cookieName, result.token);
      return reply.code(201).send(toUserView(result.user));
    },
  );

  app.post<{ Body: CredentialsBody }>(
    '/auth/login',
    {
      preValidation: async (request) => {
        normalizeBodyEmail(request.body);
      },
      schema: {
        body: credentialsBody,
        response: {
          200: userResponse,
          400: errorResponse,
          401: errorResponse,
          423: errorResponse,
        },
      },
    },
    async (request, reply) => {
      const result = await options.auth.login(request.body.email, request.body.password);
      setSessionCookie(reply, options.cookieName, result.token);
      return reply.code(200).send(toUserView(result.user));
    },
  );

  app.post<{ Body: ChangePasswordBody }>(
    '/auth/change-password',
    {
      preHandler: requireSession,
      schema: {
        body: changePasswordBody,
        response: { 400: errorResponse, 401: errorResponse, 423: errorResponse },
      },
    },
    async (request, reply) => {
      const context = getAuthContext(request);
      await options.auth.changePassword(
        context.token,
        request.body.currentPassword,
        request.body.newPassword,
      );
      return reply.code(204).send();
    },
  );

  app.post('/auth/logout', { preHandler: requireSession }, async (request, reply) => {
    const context = getAuthContext(request);
    await options.auth.logout(context.token);
    reply.clearCookie(options.cookieName, { path: '/' });
    return reply.code(204).send();
  });

  app.get(
    '/auth/me',
    {
      preHandler: requireSession,
      schema: { response: { 200: userResponse, 401: errorResponse } },
    },
    async (request) => {
      const context = getAuthContext(request);
      return toUserView(context.user);
    },
  );
};
