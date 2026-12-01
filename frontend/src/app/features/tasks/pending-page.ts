import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { TasksApi } from '../../core/api/tasks-api';
import { localDay } from '../../core/date';
import type { Task, TaskSort } from '../../core/models';
import { RefreshNotice } from '../../core/refresh';
import { TaskItem } from '../../shared/task-item';

/**
 * Vista de todas las pendientes con el orden P-16 por defecto (fecha limite
 * ascendente, sin fecha al final) y paginacion por cursor ("ver mas").
 */
@Component({
  selector: 'app-pending-page',
  imports: [RouterLink, TaskItem],
  templateUrl: './pending-page.html',
})
export class PendingPage implements OnInit {
  private readonly api = inject(TasksApi);
  private readonly refresh = inject(RefreshNotice);

  readonly items = signal<readonly Task[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly sort = signal<TaskSort>('dueDate');
  readonly day = signal(localDay());
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    await this.load(true);
  }

  async load(reset: boolean): Promise<void> {
    this.error.set(null);
    if (reset) {
      this.loading.set(true);
    } else {
      this.loadingMore.set(true);
    }
    try {
      const cursor = reset ? null : this.nextCursor();
      const page = await firstValueFrom(this.api.list(this.sort(), cursor));
      this.items.update((current) => (reset ? [...page.items] : [...current, ...page.items]));
      this.nextCursor.set(page.nextCursor);
      this.refresh.observe(page.items);
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.loading.set(false);
      this.loadingMore.set(false);
    }
  }

  changeSort(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.sort.set(value === 'weight' ? 'weight' : 'dueDate');
    void this.load(true);
  }

  async complete(task: Task): Promise<void> {
    const base = this.refresh.knownVersion(task.id) ?? task.version;
    try {
      const updated = await firstValueFrom(this.api.complete(task.id));
      this.refresh.confirmWrite(updated, base);
      await this.load(true);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'TASK_NOT_FOUND') {
        await this.load(true);
        return;
      }
      this.error.set(apiError.message);
    }
  }

  async remove(task: Task): Promise<void> {
    if (!window.confirm('Borrar esta tarea? No se puede deshacer.')) {
      return;
    }
    try {
      await firstValueFrom(this.api.remove(task.id));
      await this.load(true);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'TASK_NOT_FOUND') {
        await this.load(true);
        return;
      }
      this.error.set(apiError.message);
    }
  }
}
