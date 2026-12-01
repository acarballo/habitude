/**
 * Utilidades de fecha de calendario.
 *
 * El dia actual se calcula con la zona horaria del dispositivo y se envia como
 * `YYYY-MM-DD` a `/api/today` (S-17). No se usa `toISOString()`, que devuelve
 * el dia en UTC y adelantaria o retrasaria la fecha cerca de medianoche.
 */

export type DueStatus = 'overdue' | 'today' | 'future' | 'none';

export function localDay(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Deriva en cliente el estado de vencimiento comparando la fecha limite de
 * calendario con el dia local enviado a la API (CA-04).
 */
export function dueStatus(dueDate: string | null, day: string): DueStatus {
  if (dueDate === null || dueDate === '') {
    return 'none';
  }
  if (dueDate < day) {
    return 'overdue';
  }
  if (dueDate === day) {
    return 'today';
  }
  return 'future';
}

export function dueStatusLabel(status: DueStatus): string {
  switch (status) {
    case 'overdue':
      return 'Vencida';
    case 'today':
      return 'Vence hoy';
    case 'future':
      return 'Programada';
    case 'none':
      return 'Sin fecha';
  }
}

export function formatCalendarDate(value: string | null): string {
  if (value === null || value === '') {
    return 'Sin fecha';
  }
  const parts = value.split('-').map(Number);
  const [year, month, day] = parts;
  if (parts.length !== 3 || !year || !month || !day) {
    return value;
  }
  return new Date(year, month - 1, day).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
