import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { TasksApi } from '../../core/api/tasks-api';
import { formatCalendarDate, localDay } from '../../core/date';
import type { Task, TodayView } from '../../core/models';
import { RefreshNotice } from '../../core/refresh';
import { TaskItem } from '../../shared/task-item';

/**
 * Vista Hoy: muestra lo que devuelve `/api/today` para el dia local del
 * dispositivo. El cliente no reproduce la regla de 8; solo deriva el estado
 * "vencida / vence hoy" para presentarlo (CA-04 a CA-08).
 */
@Component({
  selector: 'app-today-page',
  imports: [RouterLink, TaskItem],
  templateUrl: './today-page.html',
})
export class TodayPage implements OnInit {
  private readonly api = inject(TasksApi);
  private readonly refresh = inject(RefreshNotice);

  readonly view = signal<TodayView | null>(null);
  readonly day = signal(localDay());
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly tasks = computed(() => this.view()?.tasks ?? []);
  readonly hasMore = computed(() => this.view()?.hasMore === true);
  readonly dayLabel = computed(() => formatCalendarDate(this.day()));

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    const day = localDay();
    this.day.set(day);
    try {
      const view = await firstValueFrom(this.api.today(day));
      this.view.set(view);
      this.refresh.observe(view.tasks);
    } catch (error) {
      this.view.set(null);
      this.error.set(toApiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async complete(task: Task): Promise<void> {
    const base = this.refresh.knownVersion(task.id) ?? task.version;
    try {
      const updated = await firstValueFrom(this.api.complete(task.id));
      this.refresh.confirmWrite(updated, base);
      await this.load();
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'TASK_NOT_FOUND') {
        await this.load();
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
      await this.load();
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'TASK_NOT_FOUND') {
        await this.load();
        return;
      }
      this.error.set(apiError.message);
    }
  }
}
