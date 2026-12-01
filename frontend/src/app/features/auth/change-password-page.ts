import { Component, computed, inject, signal } from '@angular/core';
import {
  FormField,
  form as createForm,
  maxLength,
  minLength,
  required,
  submit,
} from '@angular/forms/signals';
import { Router } from '@angular/router';
import { fieldErrorMap, toApiError } from '../../core/api/api-error';
import type { ApiErrorBody, ChangePasswordRequest } from '../../core/models';
import { SessionService } from '../../core/session';
import { landingRoute } from '../../core/session-state';

interface ChangePasswordModel {
  currentPassword: string;
  newPassword: string;
}

@Component({
  selector: 'app-change-password-page',
  imports: [FormField],
  templateUrl: './change-password-page.html',
})
export class ChangePasswordPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly model = signal<ChangePasswordModel>({ currentPassword: '', newPassword: '' });

  readonly form = createForm(this.model, (path) => {
    required(path.newPassword, { message: 'La nueva contrasena es obligatoria.' });
    minLength(path.newPassword, 6, {
      message: 'La contrasena debe tener al menos 6 caracteres.',
    });
    maxLength(path.newPassword, 128, {
      message: 'La contrasena no puede superar 128 caracteres.',
    });
  });

  /** Con contrasena temporal pendiente no se pide la actual (FP-13). */
  readonly forced = computed(() => this.session.mustChangePassword());

  readonly serverErrors = signal<Record<string, string>>({});
  readonly formError = signal<string | null>(null);

  readonly currentError = computed(() => this.serverErrors()['currentPassword'] ?? null);

  readonly newError = computed(() => {
    const server = this.serverErrors()['newPassword'];
    if (server !== undefined) {
      return server;
    }
    const state = this.form.newPassword();
    if (state.touched() && state.invalid()) {
      return state.errors()[0]?.message ?? 'La contrasena no es valida.';
    }
    return null;
  });

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.formError.set(null);
    this.serverErrors.set({});

    await submit(this.form, async () => {
      if (!this.forced() && this.model().currentPassword.trim() === '') {
        this.serverErrors.set({
          currentPassword: 'La contrasena actual es obligatoria.',
        });
        return;
      }

      const request: ChangePasswordRequest = this.forced()
        ? { newPassword: this.model().newPassword }
        : {
            currentPassword: this.model().currentPassword,
            newPassword: this.model().newPassword,
          };

      try {
        const user = await this.session.changePassword(request);
        await this.router.navigateByUrl(landingRoute(user));
      } catch (error) {
        this.applyError(toApiError(error));
      }
    });
  }

  private applyError(error: ApiErrorBody): void {
    const fields = fieldErrorMap(error);
    this.serverErrors.set(fields);
    if (error.code === 'CURRENT_PASSWORD_INCORRECT') {
      this.serverErrors.set({ currentPassword: error.message });
      return;
    }
    if (Object.keys(fields).length === 0) {
      this.formError.set(error.message);
    }
  }
}
