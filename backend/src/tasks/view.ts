import type { TaskRecord } from './ports.js';

/**
 * Representacion publica de una tarea segun `components/schemas/Task` del
 * contrato. Compartida por las rutas de tareas y la vista Hoy.
 */
export const taskViewResponse = {
  type: 'object',
  required: ['id', 'title', 'weight', 'version', 'createdAt', 'updatedAt'],
  additionalProperties: false,
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    dueDate: { type: 'string', nullable: true },
    weight: { type: 'integer' },
    completedAt: { type: 'string', nullable: true },
    version: { type: 'integer' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string' },
  },
} as const;

export function toTaskView(task: TaskRecord): Record<string, unknown> {
  return {
    id: task.id,
    title: task.title,
    dueDate: task.dueDate,
    weight: task.weight,
    completedAt: task.completedAt === null ? null : task.completedAt.toISOString(),
    version: task.version,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}
