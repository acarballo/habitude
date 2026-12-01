import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { toApiError } from './api/api-error';
import { RefreshNotice } from './refresh';
import { SessionState } from './session-state';

/**
 * Redirecciones transversales exigidas por el brief:
 * - `401` (sesion expirada) -> volver al formulario de acceso.
 * - `403 PASSWORD_CHANGE_REQUIRED` -> cambio de contrasena temporal.
 * - `403 TASK_ACCESS_FORBIDDEN` -> el administrador solo ve administracion.
 * - `404 TASK_NOT_FOUND` en una operacion -> aviso de refresco (FE-10).
 *
 * Solo se considera una "sesion expirada" cuando el cliente ya tenia un
 * usuario cargado. Un `401` sin usuario en memoria (p. ej. el sondeo
 * `GET /auth/me` al abrir una ruta publica como `/register`) es simplemente
 * "no hay sesion": no se redirige y la guarda decide donde ir (D-09).
 *
 * `INVALID_CREDENTIALS` (401 del login) se deja al formulario: no es una
 * sesion expirada.
 */
export const authErrorInterceptor: HttpInterceptorFn = (request, next) => {
  const router = inject(Router);
  const session = inject(SessionState);
  const refresh = inject(RefreshNotice);

  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        const apiError = toApiError(error);

        if (
          error.status === 401 &&
          apiError.code !== 'INVALID_CREDENTIALS' &&
          session.user() !== null
        ) {
          session.clear();
          void router.navigateByUrl('/login');
        } else if (error.status === 403 && apiError.code === 'PASSWORD_CHANGE_REQUIRED') {
          session.markPasswordChangeRequired();
          void router.navigateByUrl('/change-password');
        } else if (error.status === 403 && apiError.code === 'TASK_ACCESS_FORBIDDEN') {
          void router.navigateByUrl('/admin');
        } else if (error.status === 404 && apiError.code === 'TASK_NOT_FOUND') {
          refresh.notifyMissing();
        }
      }
      return throwError(() => error);
    }),
  );
};
