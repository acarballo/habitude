import { Component, computed, inject, signal } from '@angular/core';
import {
  FormField,
  form as createForm,
  email as emailRule,
  maxLength,
  minLength,
  required,
  submit,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { fieldErrorMap, toApiError } from '../../core/api/api-error';
import type { ApiErrorBody } from '../../core/models';
import { SessionService } from '../../core/session';
import { landingRoute } from '../../core/session-state';

interface RegisterModel {
  email: string;
  password: string;
}

@Component({
  selector: 'app-register-page',
  imports: [FormField, RouterLink],
  templateUrl: './register-page.html',
})
export class RegisterPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly model = signal<RegisterModel>({ email: '', password: '' });

  readonly form = createForm(this.model, (path) => {
    required(path.email, { message: 'El email es obligatorio.' });
    emailRule(path.email, { message: 'El email no tiene un formato valido.' });
    required(path.password, { message: 'La contrasena es obligatoria.' });
    minLength(path.password, 6, {
      message: 'La contrasena debe tener al menos 6 caracteres.',
    });
    maxLength(path.password, 128, {
      message: 'La contrasena no puede superar 128 caracteres.',
    });
  });

  readonly serverErrors = signal<Record<string, string>>({});
  readonly formError = signal<string | null>(null);

  readonly emailError = computed(() => this.fieldMessage('email', this.form.email()));
  readonly passwordError = computed(() => this.fieldMessage('password', this.form.password()));

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.formError.set(null);
    this.serverErrors.set({});

    await submit(this.form, async () => {
      try {
        const user = await this.session.register({
          email: this.model().email,
          password: this.model().password,
        });
        await this.router.navigateByUrl(landingRoute(user));
      } catch (error) {
        this.applyError(toApiError(error));
      }
    });
  }

  private fieldMessage(
    field: string,
    state: { touched(): boolean; invalid(): boolean; errors(): readonly { message?: string }[] },
  ): string | null {
    const server = this.serverErrors()[field];
    if (server !== undefined) {
      return server;
    }
    if (state.touched() && state.invalid()) {
      return state.errors()[0]?.message ?? 'El valor no es valido.';
    }
    return null;
  }

  private applyError(error: ApiErrorBody): void {
    const fields = fieldErrorMap(error);
    if (error.code === 'EMAIL_ALREADY_REGISTERED') {
      fields['email'] = error.message;
    }
    this.serverErrors.set(fields);
    if (Object.keys(fields).length === 0) {
      this.formError.set(error.message);
    }
  }
}
