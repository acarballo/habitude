import type { FastifyInstance, FastifyServerOptions } from 'fastify';
import { DefaultAdminService } from '../../src/admin/service.js';
import { systemClock, type Clock } from '../../src/auth/clock.js';
import { DefaultAuthService } from '../../src/auth/service.js';
import { buildApp } from '../../src/app.js';
import { sortPending } from '../../src/tasks/ordering.js';
import type {
  ListPendingOptions,
  NewTask,
  PendingPage,
  TaskChanges,
  TaskRecord,
  TaskRepository,
  TaskWriteOutcome,
  TodayCandidates,
} from '../../src/tasks/ports.js';
import { DefaultTaskService } from '../../src/tasks/service.js';
import { compareTodaySelection } from '../../src/today/ordering.js';
import { DefaultTodayService } from '../../src/today/service.js';
import {
  FakeClock,
  fakePasswordHasher,
  InMemorySessionRepository,
  InMemoryUserRepository,
} from './in-memory.js';

/**
 * Repositorio de tareas en memoria con la misma semantica que el de Prisma:
 * filtrado por usuario, completado idempotente y ultima escritura gana con
 * incremento de `version`. Las escrituras son atomicas dentro del bucle de
 * eventos (no hay `await` entre la comprobacion y el cambio).
 */
export class InMemoryTaskRepository implements TaskRepository {
  private readonly rows = new Map<string, TaskRecord>();

  constructor(private readonly clock: Clock = systemClock) {}

  async create(task: NewTask): Promise<TaskRecord> {
    const now = this.clock.now();
    const record: TaskRecord = {
      id: task.id,
      userId: task.userId,
      title: task.title,
      dueDate: task.dueDate,
      weight: task.weight,
      completedAt: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.rows.set(record.id, record);
    return record;
  }

  async findById(userId: string, id: string): Promise<TaskRecord | null> {
    const row = this.rows.get(id);
    return row !== undefined && row.userId === userId ? row : null;
  }

  async listPending(userId: string, options: ListPendingOptions): Promise<PendingPage> {
    const pending = [...this.rows.values()].filter(
      (task) => task.userId === userId && task.completedAt === null,
    );
    const sorted = sortPending(options.sort, pending);
    const items = sorted.slice(options.offset, options.offset + options.limit);
    const hasMore = sorted.length > options.offset + options.limit;
    return {
      items,
      nextOffset: hasMore ? options.offset + options.limit : null,
    };
  }

  async listToday(userId: string, date: string, limit: number): Promise<TodayCandidates> {
    // Conjunto de Hoy: pendientes del usuario con fecha limite <= date.
    const matching = [...this.rows.values()].filter(
      (task) =>
        task.userId === userId &&
        task.completedAt === null &&
        task.dueDate !== null &&
        task.dueDate <= date,
    );
    const sorted = [...matching].sort(compareTodaySelection);
    return {
      items: sorted.slice(0, limit),
      total: matching.length,
    };
  }

  async updatePending(
    userId: string,
    id: string,
    changes: TaskChanges,
  ): Promise<TaskWriteOutcome> {
    const row = this.rows.get(id);
    if (row === undefined || row.userId !== userId) {
      return { status: 'not-found' };
    }
    if (row.completedAt !== null) {
      return { status: 'completed' };
    }
    const updated: TaskRecord = {
      ...row,
      title: changes.title ?? row.title,
      dueDate: changes.dueDate === undefined ? row.dueDate : changes.dueDate,
      weight: changes.weight ?? row.weight,
      version: row.version + 1,
      updatedAt: this.clock.now(),
    };
    this.rows.set(id, updated);
    return { status: 'ok', task: updated };
  }

  async complete(userId: string, id: string, now: Date): Promise<TaskWriteOutcome> {
    const row = this.rows.get(id);
    if (row === undefined || row.userId !== userId) {
      return { status: 'not-found' };
    }
    if (row.completedAt !== null) {
      // Idempotente: no cambia `completedAt` ni `version` (S-06).
      return { status: 'ok', task: row };
    }
    const updated: TaskRecord = {
      ...row,
      completedAt: now,
      version: row.version + 1,
      updatedAt: now,
    };
    this.rows.set(id, updated);
    return { status: 'ok', task: updated };
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const row = this.rows.get(id);
    if (row === undefined || row.userId !== userId) {
      return false;
    }
    return this.rows.delete(id);
  }

  /** Utilidad de tests: todas las filas (incluidas completadas). */
  snapshot(): TaskRecord[] {
    return [...this.rows.values()];
  }

  find(id: string): TaskRecord | undefined {
    return this.rows.get(id);
  }
}

export interface TaskTestFixture {
  readonly app: FastifyInstance;
  readonly users: InMemoryUserRepository;
  readonly sessions: InMemorySessionRepository;
  readonly taskRepository: InMemoryTaskRepository;
  readonly clock: FakeClock;
  readonly auth: DefaultAuthService;
  readonly tasks: DefaultTaskService;
  readonly today: DefaultTodayService;
  readonly admin: DefaultAdminService;
  readonly cookieName: string;
}

export function createTaskTestFixture(
  start?: string | Date,
  logger?: FastifyServerOptions['logger'],
): TaskTestFixture {
  const users = new InMemoryUserRepository();
  const sessions = new InMemorySessionRepository(users);
  const clock = new FakeClock(start);
  const auth = new DefaultAuthService({
    users,
    sessions,
    clock,
    passwordHasher: fakePasswordHasher,
  });
  const taskRepository = new InMemoryTaskRepository(clock);
  const tasks = new DefaultTaskService({ tasks: taskRepository, clock });
  const today = new DefaultTodayService({ tasks: taskRepository });
  const admin = new DefaultAdminService({
    users,
    sessions,
    clock,
    passwordHasher: fakePasswordHasher,
  });
  const cookieName = 'session';
  const app = buildApp({
    logger: logger ?? false,
    auth: { auth, cookieName },
    tasks: { auth, cookieName, tasks },
    today: { auth, cookieName, today },
    admin: { auth, cookieName, admin },
  });
  return {
    app,
    users,
    sessions,
    taskRepository,
    clock,
    auth,
    tasks,
    today,
    admin,
    cookieName,
  };
}
