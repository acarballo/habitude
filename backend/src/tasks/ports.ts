/**
 * Puertos del modulo de tareas.
 *
 * La logica de tareas depende solo de estas interfaces; la implementacion real
 * usa Prisma y los tests usan un repositorio en memoria (misma semantica,
 * incluida la concurrencia de ultima escritura con incremento de `version`).
 */

/** Tarea en el dominio. `dueDate` es una fecha de calendario `YYYY-MM-DD` (S-01). */
export interface TaskRecord {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly dueDate: string | null;
  readonly weight: number;
  /** Instante de cierre en UTC; `null` = pendiente (P-17). */
  readonly completedAt: Date | null;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface NewTask {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly dueDate: string | null;
  readonly weight: number;
}

/** Cambios parciales; una propiedad ausente no se modifica, `dueDate: null` lo limpia. */
export interface TaskChanges {
  readonly title?: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}

export type TaskSort = 'dueDate' | 'weight';

export interface ListPendingOptions {
  readonly sort: TaskSort;
  /** Posicion a partir de la cual se devuelve la pagina (cursor opaco). */
  readonly offset: number;
  readonly limit: number;
}

export interface PendingPage {
  readonly items: readonly TaskRecord[];
  readonly nextOffset: number | null;
}

/**
 * Candidatas de la vista Hoy: las `limit` de mayor peso del conjunto (pendientes
 * con `dueDate <= date`) y el total del conjunto para calcular `hasMore`.
 * `items` va en orden de seleccion; la presentacion la aplica el servicio.
 */
export interface TodayCandidates {
  readonly items: readonly TaskRecord[];
  readonly total: number;
}

/**
 * Resultado de una escritura condicionada. `completed` solo aparece al editar:
 * una tarea completada no se puede modificar en F-001 (S-27).
 */
export type TaskWriteOutcome =
  | { readonly status: 'ok'; readonly task: TaskRecord }
  | { readonly status: 'not-found' }
  | { readonly status: 'completed' };

export interface TaskRepository {
  create(task: NewTask): Promise<TaskRecord>;
  findById(userId: string, id: string): Promise<TaskRecord | null>;
  /** Pendientes del usuario, ordenadas y paginadas (P-16, S-02). */
  listPending(userId: string, options: ListPendingOptions): Promise<PendingPage>;
  /**
   * Conjunto de la vista Hoy: pendientes con `dueDate <= date`, las `limit` de
   * mayor peso (orden de seleccion) y el total del conjunto (P-01, CA-04..CA-07).
   */
  listToday(userId: string, date: string, limit: number): Promise<TodayCandidates>;
  /** Edita solo si sigue pendiente; incrementa `version` (ADR-0004). */
  updatePending(userId: string, id: string, changes: TaskChanges): Promise<TaskWriteOutcome>;
  /** Idempotente: si ya estaba completada conserva `completedAt` (S-06). */
  complete(userId: string, id: string, now: Date): Promise<TaskWriteOutcome>;
  /** `true` si borro la tarea del usuario; `false` si no existia o es ajena. */
  delete(userId: string, id: string): Promise<boolean>;
}
