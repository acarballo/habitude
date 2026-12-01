import type { FastifyRequest } from 'fastify';
import { errors } from '../http/errors.js';
import type { UserRecord } from './ports.js';
import type { AuthService } from './service.js';

export interface AuthContext {
  readonly token: string;
  readonly user: UserRecord;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Contexto de la sesion validada por `createSessionGuard`. */
    authContext: AuthContext | null;
  }
}

/**
 * Pre-handler que exige una cookie de sesion valida. Deja el contexto en
 * `request.authContext` y responde `401 UNAUTHENTICATED` si no la hay.
 */
export function createSessionGuard(
  auth: AuthService,
  cookieName: string,
): (request: FastifyRequest) => Promise<void> {
  return async (request: FastifyRequest): Promise<void> => {
    const token = request.cookies[cookieName];
    if (typeof token !== 'string' || token.length === 0) {
      throw errors.unauthenticated();
    }
    const user = await auth.authenticate(token);
    if (user === null) {
      throw errors.unauthenticated();
    }
    request.authContext = { token, user };
  };
}

/**
 * Guarda de los endpoints de tareas y Hoy (Slices 3 y 4).
 *
 * - Mientras `mustChangePassword` sea true se rechaza con `403
 *   PASSWORD_CHANGE_REQUIRED` (FP-13, S-30).
 * - El administrador no accede a tareas: `403 TASK_ACCESS_FORBIDDEN` (P-08,
 *   CA-09, FE-15).
 *
 * `/auth/me` queda fuera de esta guarda a proposito para que el cliente pueda
 * mostrar el estado de la cuenta.
 */
export async function requireTaskAccess(request: FastifyRequest): Promise<void> {
  const context = request.authContext;
  if (context === null) {
    throw errors.unauthenticated();
  }
  if (context.user.mustChangePassword) {
    throw errors.passwordChangeRequired();
  }
  if (context.user.isAdmin) {
    throw errors.taskAccessForbiddenForAdmin();
  }
}

/**
 * Guarda de los endpoints `/admin/*` (Slice 6): exige sesion valida (401) y
 * cuenta administradora (403). El administrador sigue sujeto a las reglas de
 * bloqueo, pero una sesion ya abierta no se ve afectada por el bloqueo del
 * acceso (S-33).
 */
export async function requireAdministrator(request: FastifyRequest): Promise<void> {
  const context = request.authContext;
  if (context === null) {
    throw errors.unauthenticated();
  }
  if (!context.user.isAdmin) {
    throw errors.adminAccessRequired();
  }
}

/** Devuelve el contexto o lanza 401 (para rutas con `createSessionGuard`). */
export function getAuthContext(request: FastifyRequest): AuthContext {
  if (request.authContext === null) {
    throw errors.unauthenticated();
  }
  return request.authContext;
}
