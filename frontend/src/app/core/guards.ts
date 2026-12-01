import { inject } from '@angular/core';
import { Router, type CanActivateFn, type UrlTree } from '@angular/router';
import { SessionService } from './session';
import { landingRoute } from './session-state';

/**
 * Reglas de navegacion del cliente. El servidor sigue siendo la autoridad
 * (CA-09); estas guardas solo evitan mostrar pantallas que devolverian 403.
 */

function loginTree(router: Router): UrlTree {
  return router.createUrlTree(['/login']);
}

export const authGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const user = await session.ensureLoaded();
  return user === null ? loginTree(router) : true;
};

/** Pantallas de usuario normal (Hoy, pendientes y editor de tareas). */
export const taskGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const user = await session.ensureLoaded();
  if (user === null) {
    return loginTree(router);
  }
  if (user.mustChangePassword) {
    return router.createUrlTree(['/change-password']);
  }
  if (user.isAdmin) {
    return router.createUrlTree(['/admin']);
  }
  return true;
};

export const adminGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const user = await session.ensureLoaded();
  if (user === null) {
    return loginTree(router);
  }
  if (user.mustChangePassword) {
    return router.createUrlTree(['/change-password']);
  }
  return user.isAdmin ? true : router.createUrlTree(['/today']);
};

/** Login y registro: si ya hay sesion, ir a la ruta de aterrizaje. */
export const guestGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const user = await session.ensureLoaded();
  const route = landingRoute(user);
  return route === '/login' ? true : router.createUrlTree([route]);
};

/**
 * La pantalla de cambio de contrasena requiere sesion, pero admite tanto al
 * usuario normal como al administrador y a la cuenta con temporal pendiente.
 */
export const passwordChangeGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const user = await session.ensureLoaded();
  return user === null ? loginTree(router) : true;
};
