import type { TaskRecord, TaskSort } from './ports.js';

/**
 * Ordenacion del listado de pendientes (P-16, S-02).
 *
 * - `dueDate`: fecha limite ascendente y **sin fecha al final**.
 * - `weight`: peso descendente; empates por fecha limite ascendente (sin fecha
 *   al final) y despues por fecha de creacion.
 *
 * MySQL/MariaDB ordenan los `NULL` primero en ascendente y Prisma no admite
 * `nulls` para este provider, asi que el orden definitivo se aplica aqui y el
 * repositorio Prisma recupera los dos tramos (con y sin fecha) por separado.
 */
export function compareTasks(sort: TaskSort, a: TaskRecord, b: TaskRecord): number {
  if (sort === 'weight' && a.weight !== b.weight) {
    return b.weight - a.weight;
  }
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

/** `null` al final; las fechas `YYYY-MM-DD` se comparan lexicograficamente. */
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

export function sortPending(sort: TaskSort, tasks: readonly TaskRecord[]): TaskRecord[] {
  return [...tasks].sort((a, b) => compareTasks(sort, a, b));
}

interface CursorPayload {
  readonly s: TaskSort;
  readonly o: number;
}

/**
 * El cursor es opaco para el cliente: base64url de `{ sort, offset }`.
 * Devuelve `null` si el contenido no es un cursor valido.
 */
export function encodeCursor(sort: TaskSort, offset: number): string {
  const payload: CursorPayload = { s: sort, o: offset };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(cursor: string): { sort: TaskSort; offset: number } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  const record = parsed as { s?: unknown; o?: unknown };
  const sort = record.s;
  const offset = record.o;
  if ((sort !== 'dueDate' && sort !== 'weight') || typeof offset !== 'number') {
    return null;
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return null;
  }
  return { sort, offset };
}
