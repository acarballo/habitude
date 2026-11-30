import type { TaskRecord } from '../tasks/ports.js';

/**
 * Reglas de orden de la vista Hoy (diseno, seccion "Reglas de la vista Hoy";
 * analisis FP-08, CL-04, CL-05, CL-14, CL-15, S-02).
 *
 * Hay dos ordenes distintos y no hay que confundirlos:
 * - **Seleccion** (top-8): peso descendente; empates por fecha limite
 *   ascendente y despues por creacion. Es el que aplica la base de datos para
 *   quedarse con las 8 de mayor peso del conjunto.
 * - **Presentacion**: primero las vencidas (`due_date < date`), despues las que
 *   vencen hoy (`due_date = date`); dentro de cada grupo, peso descendente con
 *   los mismos desempates de S-02.
 */

/** Maximo de tareas que muestra la vista Hoy (P-01, CA-06). */
export const TODAY_LIMIT = 8;

/** `null` al final (no deberia aparecer en el conjunto de Hoy, por defensa). */
function compareDueDate(a: string | null, b: string | null): number {
  if (a === null && b === null) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareCommon(a: TaskRecord, b: TaskRecord): number {
  const dueDateCompare = compareDueDate(a.dueDate, b.dueDate);
  if (dueDateCompare !== 0) {
    return dueDateCompare;
  }
  const createdCompare = a.createdAt.getTime() - b.createdAt.getTime();
  if (createdCompare !== 0) {
    return createdCompare;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Orden de seleccion del top-8: peso descendente y desempates de S-02. */
export function compareTodaySelection(a: TaskRecord, b: TaskRecord): number {
  if (a.weight !== b.weight) {
    return b.weight - a.weight;
  }
  return compareCommon(a, b);
}

/** 0 = vencida, 1 = vence hoy, 2 = fuera del conjunto (defensivo). */
function todayCategory(date: string, dueDate: string | null): number {
  if (dueDate === null) {
    return 2;
  }
  if (dueDate < date) {
    return 0;
  }
  return dueDate === date ? 1 : 2;
}

/** Orden de presentacion: vencidas primero y, en cada grupo, peso descendente. */
export function compareTodayPresentation(date: string, a: TaskRecord, b: TaskRecord): number {
  const categoryCompare = todayCategory(date, a.dueDate) - todayCategory(date, b.dueDate);
  if (categoryCompare !== 0) {
    return categoryCompare;
  }
  if (a.weight !== b.weight) {
    return b.weight - a.weight;
  }
  return compareCommon(a, b);
}
