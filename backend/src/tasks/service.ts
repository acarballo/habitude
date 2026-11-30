import { randomUUID } from 'node:crypto';
import { systemClock, type Clock } from '../auth/clock.js';
import { errors } from '../http/errors.js';
import { decodeCursor, encodeCursor } from './ordering.js';
import type {
  TaskChanges,
  TaskRecord,
  TaskRepository,
  TaskSort,
  TaskWriteOutcome,
} from './ports.js';
import { validateNewTask, validateTaskChanges, type NewTaskInput } from './validation.js';

export interface TaskServiceDeps {
  readonly tasks: TaskRepository;
  readonly clock?: Clock;
}

export interface ListTasksQuery {
  readonly sort: TaskSort;
  readonly limit: number;
  readonly cursor?: string | undefined;
}

export interface TaskPage {
  readonly items: readonly TaskRecord[];
  readonly nextCursor: string | null;
}

export interface TaskService {
  create(userId: string, input: NewTaskInput): Promise<TaskRecord>;
  list(userId: string, query: ListTasksQuery): Promise<TaskPage>;
  /** 404 indistinguible si no existe o es de otro usuario (CA-09). */
  get(userId: string, id: string): Promise<TaskRecord>;
  update(userId: string, id: string, changes: TaskChanges): Promise<TaskRecord>;
  complete(userId: string, id: string): Promise<TaskRecord>;
  remove(userId: string, id: string): Promise<void>;
}

function presented(outcome: TaskWriteOutcome): TaskRecord {
  switch (outcome.status) {
    case 'ok':
      return outcome.task;
    case 'completed':
      // Editar una tarea completada no esta permitido (S-27, P-14).
      throw errors.taskCompleted();
    case 'not-found':
      throw errors.taskNotFound();
  }
}

/**
 * Servicio de tareas.
 *
 * - Concurrencia de ultima escritura (ADR-0004): cada escritura aplica e
 *   incrementa `version`; nunca se rechaza por conflicto ni hay `409`.
 * - Completar es idempotente: la segunda llamada conserva `completedAt` (S-06).
 * - Todas las operaciones filtran por `userId`: una tarea ajena es 404 (CA-09).
 */
export class DefaultTaskService implements TaskService {
  private readonly tasks: TaskRepository;
  private readonly clock: Clock;

  constructor(deps: TaskServiceDeps) {
    this.tasks = deps.tasks;
    this.clock = deps.clock ?? systemClock;
  }

  async create(userId: string, input: NewTaskInput): Promise<TaskRecord> {
    const valid = validateNewTask(input);
    return this.tasks.create({
      id: randomUUID(),
      userId,
      title: valid.title,
      dueDate: valid.dueDate,
      weight: valid.weight,
    });
  }

  async list(userId: string, query: ListTasksQuery): Promise<TaskPage> {
    let offset = 0;
    if (query.cursor !== undefined && query.cursor.length > 0) {
      const decoded = decodeCursor(query.cursor);
      if (decoded === null || decoded.sort !== query.sort) {
        throw errors.validation([
          { field: 'cursor', message: 'El cursor de paginacion no es valido.' },
        ]);
      }
      offset = decoded.offset;
    }

    const page = await this.tasks.listPending(userId, {
      sort: query.sort,
      offset,
      limit: query.limit,
    });

    return {
      items: page.items,
      nextCursor:
        page.nextOffset === null ? null : encodeCursor(query.sort, page.nextOffset),
    };
  }

  async get(userId: string, id: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(userId, id);
    if (task === null) {
      throw errors.taskNotFound();
    }
    return task;
  }

  async update(userId: string, id: string, changes: TaskChanges): Promise<TaskRecord> {
    const valid = validateTaskChanges(changes);
    const outcome = await this.tasks.updatePending(userId, id, valid);
    return presented(outcome);
  }

  async complete(userId: string, id: string): Promise<TaskRecord> {
    const outcome = await this.tasks.complete(userId, id, this.clock.now());
    return presented(outcome);
  }

  async remove(userId: string, id: string): Promise<void> {
    const deleted = await this.tasks.delete(userId, id);
    if (!deleted) {
      throw errors.taskNotFound();
    }
  }
}
