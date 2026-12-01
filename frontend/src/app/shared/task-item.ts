import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dueStatus, dueStatusLabel, formatCalendarDate } from '../core/date';
import type { Task } from '../core/models';

/**
 * Tarjeta de tarea compartida por Hoy y pendientes. El estado (vencida /
 * vence hoy / programada / sin fecha) y el peso se muestran con texto, no solo
 * con color (S-13).
 */
@Component({
  selector: 'app-task-item',
  imports: [RouterLink],
  template: `
    <article class="task">
      <div class="task-main">
        <h3 class="task-title">{{ task().title }}</h3>
        <p class="task-meta">
          <span class="badge" [class.overdue]="status() === 'overdue'">{{ statusLabel() }}</span>
          <span>{{ dueLabel() }}</span>
          <span>Peso {{ task().weight }}</span>
        </p>
      </div>
      <div class="task-actions">
        <button
          type="button"
          class="primary"
          (click)="complete.emit(task())"
          [attr.aria-label]="'Completar ' + task().title"
        >
          Completar
        </button>
        <a
          [routerLink]="['/tasks', task().id, 'edit']"
          [attr.aria-label]="'Editar ' + task().title"
        >
          Editar
        </a>
        <button
          type="button"
          class="danger"
          (click)="remove.emit(task())"
          [attr.aria-label]="'Borrar ' + task().title"
        >
          Borrar
        </button>
      </div>
    </article>
  `,
  styles: `
    .task {
      border: 1px solid #d4d4d8;
      border-radius: 0.75rem;
      padding: 0.75rem;
      background: #ffffff;
      min-width: 0;
    }

    .task-main {
      min-width: 0;
    }

    .task-title {
      margin: 0 0 0.35rem;
      font-size: 1.05rem;
      overflow-wrap: anywhere;
    }

    .task-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0;
      color: #3f3f46;
      font-size: 0.9rem;
    }

    .badge {
      border: 1px solid #3f3f46;
      border-radius: 999px;
      padding: 0 0.5rem;
      font-weight: 600;
    }

    .badge.overdue {
      border-color: #b91c1c;
      color: #b91c1c;
      background: #fef2f2;
    }

    .task-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.65rem;
    }

    .task-actions > * {
      flex: 1 1 auto;
      min-height: 44px;
      min-width: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 0.5rem;
      border: 1px solid #1d4ed8;
      background: #ffffff;
      color: #1d4ed8;
      font: inherit;
      text-decoration: none;
      cursor: pointer;
      padding: 0 0.75rem;
    }

    .task-actions .primary {
      background: #1d4ed8;
      color: #ffffff;
    }

    .task-actions .danger {
      border-color: #b91c1c;
      color: #b91c1c;
    }
  `,
})
export class TaskItem {
  readonly task = input.required<Task>();
  readonly day = input.required<string>();

  readonly complete = output<Task>();
  readonly remove = output<Task>();

  protected readonly status = computed(() => dueStatus(this.task().dueDate, this.day()));
  protected readonly statusLabel = computed(() => dueStatusLabel(this.status()));
  protected readonly dueLabel = computed(() => formatCalendarDate(this.task().dueDate));
}
