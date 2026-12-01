import { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody, FieldError } from '../models';

export const NETWORK_ERROR_MESSAGE =
  'No hay conexion con el servidor. Revisa tu conexion e intentalo de nuevo.';
export const GENERIC_ERROR_MESSAGE = 'No se pudo completar la operacion. Intentalo de nuevo.';

function isFieldError(value: unknown): value is FieldError {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record['field'] === 'string' && typeof record['message'] === 'string';
}

/** Comprueba que un cuerpo desconocido tiene la forma `{ code, message, fieldErrors? }`. */
export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record['code'] !== 'string' || typeof record['message'] !== 'string') {
    return false;
  }
  const fieldErrors = record['fieldErrors'];
  return fieldErrors === undefined || (Array.isArray(fieldErrors) && fieldErrors.every(isFieldError));
}

/**
 * Normaliza cualquier fallo HTTP al envoltorio de error del contrato. Sin
 * cuerpo valido se devuelve un mensaje claro en espanol (FE-13).
 */
export function toApiError(error: unknown): ApiErrorBody {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return { code: 'NETWORK_ERROR', message: NETWORK_ERROR_MESSAGE };
    }
    if (isApiErrorBody(error.error)) {
      return error.error;
    }
    return { code: `HTTP_${error.status}`, message: GENERIC_ERROR_MESSAGE };
  }
  return { code: 'UNKNOWN_ERROR', message: GENERIC_ERROR_MESSAGE };
}

/** Convierte `fieldErrors` en un mapa campo -> mensaje para pintarlo junto al campo. */
export function fieldErrorMap(error: ApiErrorBody): Record<string, string> {
  const result: Record<string, string> = {};
  for (const fieldError of error.fieldErrors ?? []) {
    result[fieldError.field] = fieldError.message;
  }
  return result;
}
