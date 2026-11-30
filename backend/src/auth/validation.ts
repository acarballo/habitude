import { isValidEmail, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../config/env.js';
import { errors, type FieldError } from '../http/errors.js';

/** Normalizacion de email (S-08, CL-08): sin espacios y en minusculas. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface ValidCredentials {
  readonly email: string;
  readonly password: string;
}

/**
 * Validacion de dominio compartida por registro y acceso. La validacion de
 * forma la hace tambien el JSON Schema de la ruta; esto cubre llamadas directas
 * al servicio y mantiene los mismos mensajes.
 */
export function validateCredentials(email: string, password: string): ValidCredentials {
  const normalized = normalizeEmail(email);
  const fieldErrors: FieldError[] = [];

  if (!isValidEmail(normalized)) {
    fieldErrors.push({ field: 'email', message: 'El email no es valido.' });
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    fieldErrors.push({
      field: 'password',
      message: `La contrasena debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    });
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    fieldErrors.push({
      field: 'password',
      message: `La contrasena no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`,
    });
  }

  if (fieldErrors.length > 0) {
    throw errors.validation(fieldErrors);
  }

  return { email: normalized, password };
}

/**
 * Validacion de dominio de la contrasena nueva (cambio de contrasena, Slices 5).
 * El JSON Schema de la ruta ya aplica `minLength`/`maxLength`; esto cubre
 * llamadas directas al servicio y mantiene un mensaje claro (P-04, S-26).
 */
export function validateNewPassword(newPassword: string): void {
  if (newPassword.length < PASSWORD_MIN_LENGTH) {
    throw errors.validation([
      {
        field: 'newPassword',
        message: `La contrasena debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
      },
    ]);
  }
  if (newPassword.length > PASSWORD_MAX_LENGTH) {
    throw errors.validation([
      {
        field: 'newPassword',
        message: `La contrasena no puede superar ${PASSWORD_MAX_LENGTH} caracteres.`,
      },
    ]);
  }
}
