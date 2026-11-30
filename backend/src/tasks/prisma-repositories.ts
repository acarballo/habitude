import type { Prisma, PrismaClient, Task as PrismaTask } from '@prisma/client';
import { sortPending } from './ordering.js';
import type {
  ListPendingOptions,
  NewTask,
  PendingPage,
  TaskChanges,
  TaskRecord,
  TaskRepository,
  TaskWriteOutcome,
  TodayCandidates,
} from './ports.js';

/** `YYYY-MM-DD` -> instante UTC a medianoche (la columna es DATE, S-01). */
function toDbDate(dueDate: string): Date {
  return new Date(`${dueDate}T00:00:00.000Z`);
}

/** DATE de MySQL -> `YYYY-MM-DD` leyendo en UTC (Prisma la entrega a medianoche UTC). */
function toCalendarDate(value: Date): string {
  const year = String(value.getUTCFullYear()).padStart(4, '0');
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toRecord(row: PrismaTask): TaskRecord {
  return {
    id: row.id,
    userId: row.userId,
    title: row.title,
    dueDate: row.dueDate === null ? null : toCalendarDate(row.dueDate),
    weight: row.weight,
    completedAt: row.completedAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function changesToData(
  changes: TaskChanges,
): Prisma.TaskUpdateManyMutationInput {
  const data: Prisma.TaskUpdateManyMutationInput = {};
  if (changes.title !== undefined) {
    data.title = changes.title;
  }
  if (changes.dueDate !== undefined) {
    data.dueDate = changes.dueDate === null ? null : toDbDate(changes.dueDate);
  }
  if (changes.weight !== undefined) {
    data.weight = changes.weight;
  }
  return data;
}

/**
 * Listado de pendientes con paginacion por posicion.
 *
 * MySQL/MariaDB ordenan `NULL` primero en ascendente y Prisma no permite
 * `nulls: 'last'` con el provider `mysql`; por eso se consultan dos tramos
 * (con y sin fecha limite) y se ordenan/mezclan en memoria con el comparador
 * compartido. Se pide `offset + limit + 1` de cada tramo para saber si hay
 * siguiente pagina (el elemento global buscado esta como mucho en esa posicion
 * dentro de su tramo).
 */
function pendingOrders(
  sort: ListPendingOptions['sort'],
): { dated: Prisma.TaskOrderByWithRelationInput[]; undated: Prisma.TaskOrderByWithRelationInput[] } {
  if (sort === 'weight') {
    return {
      dated: [{ weight: 'desc' }, { dueDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      undated: [{ weight: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    };
  }
  return {
    dated: [{ dueDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    undated: [{ createdAt: 'asc' }, { id: 'asc' }],
  };
}

export function createPrismaTaskRepository(prisma: PrismaClient): TaskRepository {
  const pendingWhere = (userId: string): Prisma.TaskWhereInput => ({
    userId,
    completedAt: null,
  });

  return {
    async create(task: NewTask): Promise<TaskRecord> {
      const row = await prisma.task.create({
        data: {
          id: task.id,
          userId: task.userId,
          title: task.title,
          dueDate: task.dueDate === null ? null : toDbDate(task.dueDate),
          weight: task.weight,
        },
      });
      return toRecord(row);
    },

    async findById(userId: string, id: string): Promise<TaskRecord | null> {
      const row = await prisma.task.findFirst({ where: { id, userId } });
      return row === null ? null : toRecord(row);
    },

    async listPending(userId: string, options: ListPendingOptions): Promise<PendingPage> {
      const take = options.offset + options.limit + 1;
      const order = pendingOrders(options.sort);
      const base = pendingWhere(userId);

      const [dated, undated] = await Promise.all([
        prisma.task.findMany({
          where: { ...base, dueDate: { not: null } },
          orderBy: order.dated,
          take,
        }),
        prisma.task.findMany({
          where: { ...base, dueDate: null },
          orderBy: order.undated,
          take,
        }),
      ]);

      const merged = sortPending(options.sort, [
        ...dated.map(toRecord),
        ...undated.map(toRecord),
      ]);
      const items = merged.slice(options.offset, options.offset + options.limit);
      const hasMore = merged.length > options.offset + options.limit;
      return {
        items,
        nextOffset: hasMore ? options.offset + options.limit : null,
      };
    },

    async listToday(
      userId: string,
      date: string,
      limit: number,
    ): Promise<TodayCandidates> {
      // Conjunto de Hoy: pendientes con due_date <= date (vencidas y de hoy).
      const where: Prisma.TaskWhereInput = {
        userId,
        completedAt: null,
        dueDate: { lte: toDbDate(date) },
      };

      // El top-N se aplica en base de datos con el orden de seleccion (peso
      // descendente, fecha y creacion ascendentes; S-02). El total del conjunto
      // (una consulta de conteo) decide `hasMore` sin traer filas de mas.
      const [rows, total] = await Promise.all([
        prisma.task.findMany({
          where,
          orderBy: [
            { weight: 'desc' },
            { dueDate: 'asc' },
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
          take: limit,
        }),
        prisma.task.count({ where }),
      ]);

      return { items: rows.map(toRecord), total };
    },

    async updatePending(
      userId: string,
      id: string,
      changes: TaskChanges,
    ): Promise<TaskWriteOutcome> {
      // Condicionado a `completedAt = null`: si la tarea se completo en paralelo
      // no se modifica (S-27) y se informa como completada.
      const updated = await prisma.task.updateMany({
        where: { id, userId, completedAt: null },
        data: { ...changesToData(changes), version: { increment: 1 } },
      });
      const row = await prisma.task.findFirst({ where: { id, userId } });
      if (row === null) {
        return { status: 'not-found' };
      }
      if (updated.count === 0) {
        return { status: 'completed' };
      }
      return { status: 'ok', task: toRecord(row) };
    },

    async complete(userId: string, id: string, now: Date): Promise<TaskWriteOutcome> {
      // Solo la primera llamada fija `completedAt`; la segunda no lo cambia (S-06).
      await prisma.task.updateMany({
        where: { id, userId, completedAt: null },
        data: { completedAt: now, version: { increment: 1 } },
      });
      const row = await prisma.task.findFirst({ where: { id, userId } });
      if (row === null) {
        return { status: 'not-found' };
      }
      return { status: 'ok', task: toRecord(row) };
    },

    async delete(userId: string, id: string): Promise<boolean> {
      const result = await prisma.task.deleteMany({ where: { id, userId } });
      return result.count > 0;
    },
  };
}
