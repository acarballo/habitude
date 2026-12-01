import { Service, computed, signal } from '@angular/core';
import type { User } from './models';

/**
 * Estado de la sesion en el cliente (signals). No guarda tokens: la sesion
 * vive en una cookie HttpOnly gestionada por el navegador.
 */
@Service()
export class SessionState {
  private readonly userSignal = signal<User | null>(null);
  private readonly loadedSignal = signal(false);

  readonly user = this.userSignal.asReadonly();
  readonly loaded = this.loadedSignal.asReadonly();
  readonly isAdmin = computed(() => this.userSignal()?.isAdmin === true);
  readonly mustChangePassword = computed(() => this.userSignal()?.mustChangePassword === true);

  setUser(user: User | null): void {
    this.userSignal.set(user);
    this.loadedSignal.set(true);
  }

  clear(): void {
    this.userSignal.set(null);
    this.loadedSignal.set(true);
  }

  markPasswordChangeRequired(): void {
    const current = this.userSignal();
    if (current !== null) {
      this.userSignal.set({ ...current, mustChangePassword: true });
    }
  }
}

/**
 * Ruta de aterrizaje segun el rol y el estado de contrasena temporal. El
 * administrador solo ve administracion (regla 7) y una cuenta con temporal
 * pendiente va obligatoriamente al cambio de contrasena (FP-13).
 */
export function landingRoute(user: User | null): string {
  if (user === null) {
    return '/login';
  }
  if (user.mustChangePassword) {
    return '/change-password';
  }
  return user.isAdmin ? '/admin' : '/today';
}
