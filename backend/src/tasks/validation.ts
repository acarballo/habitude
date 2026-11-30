import { errors, type FieldError } from '../http/errors.js';
import type { TaskChanges } from './ports.js';

/** Longitud maxima del titulo tras recortar espacios (P-06, S-23). */
export const TITLE_MAX_LENGTH = 120;
/** Peso por defecto cuando no se indica (P-02). */
export const DEFAULT_WEIGHT = 3;
export const WEIGHT_MIN = 1;
export const WEIGHT_MAX = 5;

/**
 * Mensajes de validacion compartidos con el traductor de errores de JSON Schema
 * (`http/error-handler.ts`): Ajv solo informa del limite, asi que el mensaje de
 * negocio se reutiliza alli para no duplicarlo (D-04, CL-03, FE-08).
 */
export const WEIGHT_RANGE_MESSAGE = `El peso debe ser un numero entero entre ${WEIGHT_MIN} y ${WEIGHT_MAX}.`;
export const DUE_DATE_INVALID_MESSAGE = 'La fecha limite no es valida.';
export const TITLE_REQUIRED_MESSAGE = 'El titulo es obligatorio.';
export const TITLE_NOT_TEXT_MESSAGE = `El titulo debe ser un texto de 1 a ${TITLE_MAX_LENGTH} caracteres.`;

/** Cuenta caracteres Unicode (no unidades UTF-16): emojis cuentan como uno (S-23). */
export function unicodeLength(value: string): number {
  let count = 0;
  for (const _ of value) {
    count += 1;
  }
  return count;
}

export function normalizeTitle(title: string): string {
  return title.trim();
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Valida una fecha de calendario `YYYY-MM-DD` comprobando que el dia existe
 * (rechaza `2026-02-30`): el formato `date` del schema no valida el calendario.
 */
export function isValidCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function scheduleTitleError(input: { title: string }): FieldError | null {
  const title = normalizeTitle(input.title);
  if (title.length === 0) {
    return { field: 'title', message: TITLE_REQUIRED_MESSAGE };
  }
  if (unicodeLength(title) > TITLE_MAX_LENGTH) {
    return {
      field: 'title',
      message: `El titulo no puede superar ${TITLE_MAX_LENGTH} caracteres.`,
    };
  }
  return null;
}

function weightError(weight: number): FieldError | null {
  if (!Number.isInteger(weight) || weight < WEIGHT_MIN || weight > WEIGHT_MAX) {
    return {
      field: 'weight',
      message: WEIGHT_RANGE_MESSAGE,
    };
  }
  return null;
}

function dueDateError(dueDate: string): FieldError | null {
  if (!isValidCalendarDate(dueDate)) {
    return { field: 'dueDate', message: DUE_DATE_INVALID_MESSAGE };
  }
  return null;
}

export interface ValidNewTask {
  readonly title: string;
  readonly dueDate: string | null;
  readonly weight: number;
}

export interface NewTaskInput {
  readonly title: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}

/**
 * Validacion de dominio de la creacion. El JSON Schema de la ruta valida la
 * forma; esta capa cubre el recorte de espacios, el calendario real y las
 * llamadas directas al servicio, con los mismos mensajes.
 */
export function validateNewTask(input: NewTaskInput): ValidNewTask {
  const fieldErrors: FieldError[] = [];

  const titleIssue = scheduleTitleError(input);
  if (titleIssue !== null) {
    fieldErrors.push(titleIssue);
  }

  const dueDate = input.dueDate ?? null;
  if (dueDate !== null) {
    const issue = dueDateError(dueDate);
    if (issue !== null) {
      fieldErrors.push(issue);
    }
  }

  const weight = input.weight ?? DEFAULT_WEIGHT;
  const weightIssue = weightError(weight);
  if (weightIssue !== null) {
    fieldErrors.push(weightIssue);
  }

  if (fieldErrors.length > 0) {
    throw errors.validation(fieldErrors);
  }

  return { title: normalizeTitle(input.title), dueDate, weight };
}

/**
 * Validacion de dominio de la edicion. Al menos un campo; el titulo recortado
 * no puede quedar vacio y `dueDate: null` limpia la fecha.
 */
export function validateTaskChanges(input: TaskChanges): TaskChanges {
  const fieldErrors: FieldError[] = [];
  const changes: { title?: string; dueDate?: string | null; weight?: number } = {};

  if (input.title !== undefined) {
    const titleIssue = scheduleTitleError({ title: input.title });
    if (titleIssue !== null) {
      fieldErrors.push(titleIssue);
    } else {
      changes.title = normalizeTitle(input.title);
    }
  }

  if (input.dueDate !== undefined && input.dueDate !== null) {
    const issue = dueDateError(input.dueDate);
    if (issue !== null) {
      fieldErrors.push(issue);
    } else {
      changes.dueDate = input.dueDate;
    }
  } else if (input.dueDate === null) {
    changes.dueDate = null;
  }

  if (input.weight !== undefined) {
    const issue = weightError(input.weight);
    if (issue !== null) {
      fieldErrors.push(issue);
    } else {
      changes.weight = input.weight;
    }
  }

  if (fieldErrors.length === 0 && Object.keys(changes).length === 0) {
    fieldErrors.push({ field: 'body', message: 'Debes indicar al menos un campo a modificar.' });
  }

  if (fieldErrors.length > 0) {
    throw errors.validation(fieldErrors);
  }

  return changes;
}
