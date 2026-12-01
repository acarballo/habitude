import { Service, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from './api/auth-api';
import { toApiError } from './api/api-error';
import type { ChangePasswordRequest, Credentials, User } from './models';
import { SessionState } from './session-state';

/**
 * Acciones de autenticacion sobre la API. Mantiene `SessionState` sincronizado
 * con `/auth/me`; no persiste nada sensible en el navegador.
 */
@Service()
export class SessionService {
  private readonly api = inject(AuthApi);
  private readonly state = inject(SessionState);

  readonly user = this.state.user;
  readonly isAdmin = this.state.isAdmin;
  readonly mustChangePassword = this.state.mustChangePassword;

  /**
   * Carga la sesion una sola vez (cookie persistente, P-12). Un 401 se trata
   * como "sin sesion" y no se propaga a la interfaz.
   */
  async ensureLoaded(): Promise<User | null> {
    if (this.state.loaded()) {
      return this.state.user();
    }
    try {
      const user = await firstValueFrom(this.api.me());
      this.state.setUser(user);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code !== 'NETWORK_ERROR') {
        this.state.clear();
      }
    }
    return this.state.user();
  }

  async login(credentials: Credentials): Promise<User> {
    const user = await firstValueFrom(this.api.login(credentials));
    this.state.setUser(user);
    return user;
  }

  async register(credentials: Credentials): Promise<User> {
    const user = await firstValueFrom(this.api.register(credentials));
    this.state.setUser(user);
    return user;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.api.logout());
    } finally {
      this.state.clear();
    }
  }

  async changePassword(request: ChangePasswordRequest): Promise<User> {
    await firstValueFrom(this.api.changePassword(request));
    const user = await firstValueFrom(this.api.me());
    this.state.setUser(user);
    return user;
  }
}
