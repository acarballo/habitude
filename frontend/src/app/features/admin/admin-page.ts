import { Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AdminApi } from '../../core/api/admin-api';
import { toApiError } from '../../core/api/api-error';
import type { AccountSummary } from '../../core/models';

interface TemporaryPassword {
  readonly accountId: string;
  readonly email: string;
  readonly password: string;
}

/**
 * Administracion de cuentas. El administrador no ve tareas (regla 7). La
 * contrasena temporal se muestra una sola vez en memoria del componente: no se
 * escribe en almacenamiento local ni en ningun log.
 */
@Component({
  selector: 'app-admin-page',
  imports: [],
  templateUrl: './admin-page.html',
})
export class AdminPage implements OnInit {
  private readonly api = inject(AdminApi);

  readonly accounts = signal<readonly AccountSummary[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly statusMessage = signal<string | null>(null);
  readonly temporary = signal<TemporaryPassword | null>(null);
  readonly busyId = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const accounts = await firstValueFrom(this.api.listAccounts());
      this.accounts.set(accounts);
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async unlock(account: AccountSummary): Promise<void> {
    this.busyId.set(account.id);
    this.error.set(null);
    this.statusMessage.set(null);
    try {
      await firstValueFrom(this.api.unlock(account.id));
      this.accounts.update((list) =>
        list.map((item) => (item.id === account.id ? { ...item, locked: false } : item)),
      );
      this.statusMessage.set('Cuenta desbloqueada. Ya puede volver a iniciar sesion.');
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.busyId.set(null);
    }
  }

  async resetPassword(account: AccountSummary): Promise<void> {
    const confirmed = window.confirm(
      `Se generara una contrasena temporal para ${account.email} y se cerraran sus sesiones. Continuar?`,
    );
    if (!confirmed) {
      return;
    }
    this.busyId.set(account.id);
    this.error.set(null);
    this.statusMessage.set(null);
    try {
      const result = await firstValueFrom(this.api.resetPassword(account.id));
      this.temporary.set({
        accountId: account.id,
        email: account.email,
        password: result.temporaryPassword,
      });
      this.accounts.update((list) =>
        list.map((item) =>
          item.id === account.id ? { ...item, mustChangePassword: true } : item,
        ),
      );
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.busyId.set(null);
    }
  }

  dismissTemporary(): void {
    this.temporary.set(null);
  }
}
