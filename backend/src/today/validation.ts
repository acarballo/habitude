import { isValidCalendarDate } from '../tasks/validation.js';

/**
 * Mensaje de validacion del parametro `date` de `GET /today`. Se comparte con
 * el traductor de errores de JSON Schema (`http/error-handler.ts`) para que el
 * rechazo por `format` y la validacion de calendario de dominio coincidan.
 */
export const TODAY_DATE_INVALID_MESSAGE = 'La fecha no es valida.';

/**
 * El cliente envia el dia local como fecha de calendario `YYYY-MM-DD` (S-17).
 * El `format: date` del schema valida la forma; esta comprobacion cubre el
 * calendario real (p. ej. `2026-02-30`) tambien en llamadas directas al servicio.
 */
export function isValidTodayDate(value: string): boolean {
  return isValidCalendarDate(value);
}
