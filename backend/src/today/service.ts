import { errors } from '../http/errors.js';
import type { TaskRecord, TaskRepository } from '../tasks/ports.js';
import {
  compareTodayPresentation,
  TODAY_LIMIT,
} from './ordering.js';
import { isValidTodayDate, TODAY_DATE_INVALID_MESSAGE } from './validation.js';

/** Vista Hoy segun `components/schemas/TodayView` del contrato. */
export interface TodayView {
  readonly date: string;
  readonly tasks: readonly TaskRecord[];
  readonly hasMore: boolean;
}

export interface TodayService {
  /** Calcula la vista Hoy del usuario para la fecha local `date` (S-17). */
  get(userId: string, date: string): Promise<TodayView>;
}

export interface TodayServiceDeps {
  readonly tasks: TaskRepository;
  /** Tope mostrado; por defecto 8 (P-01). Existe para tests de la regla. */
  readonly limit?: number;
}

/**
 * Regla de la vista Hoy (diseno, "Reglas de la vista Hoy"):
 *
 * 1. Conjunto = pendientes con `dueDate <= date` (vencidas `< date` y de hoy `= date`).
 *    Sin fecha y futuras quedan fuera (P-02, P-03). Completadas no aparecen.
 * 2. Seleccion del top-8 por peso en la base de datos (P-01, S-02).
 * 3. Presentacion: vencidas primero; dentro de cada grupo, peso descendente.
 * 4. `hasMore` si el total del conjunto supera el tope (S-04: exactamente 8 -> false).
 * 5. Aislamiento por `userId` en la consulta (CA-09).
 */
export class DefaultTodayService implements TodayService {
  private readonly tasks: TaskRepository;
  private readonly limit: number;

  constructor(deps: TodayServiceDeps) {
    this.tasks = deps.tasks;
    this.limit = deps.limit ?? TODAY_LIMIT;
  }

  async get(userId: string, date: string): Promise<TodayView> {
    if (!isValidTodayDate(date)) {
      throw errors.validation([{ field: 'date', message: TODAY_DATE_INVALID_MESSAGE }]);
    }

    const candidates = await this.tasks.listToday(userId, date, this.limit);
    const tasks = [...candidates.items].sort((a, b) =>
      compareTodayPresentation(date, a, b),
    );

    return {
      date,
      tasks,
      hasMore: candidates.total > this.limit,
    };
  }
}
