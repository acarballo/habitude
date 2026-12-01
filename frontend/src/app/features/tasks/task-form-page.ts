import { Component, OnInit, computed, inject, signal } from '@angular/core';
import {
  FormField,
  form as createForm,
  maxLength,
  required,
  submit,
} from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fieldErrorMap, toApiError } from '../../core/api/api-error';
import { TasksApi } from '../../core/api/tasks-api';
import type { ApiErrorBody, TaskInput, TaskPatch } from '../../core/models';
import { RefreshNotice } from '../../core/refresh';

interface TaskFormModel {
  title: string;
  dueDate: string;
  weight: string;
}

const WEIGHTS = ['1', '2', '3', '4', '5'] as const;

@Component({
  selector: 'app-task-form-page',
  imports: [FormField, RouterLink],
  templateUrl: './task-form-page.html',
})
export class TaskFormPage implements OnInit {
  private readonly api = inject(TasksApi);
  private readonly refresh = inject(RefreshNotice);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly weights = WEIGHTS;
  readonly model = signal<TaskFormModel>({ title: '', dueDate: '', weight: '3' });

  readonly form = createForm(this.model, (path) => {
    required(path.title, { message: 'El titulo es obligatorio.' });
    maxLength(path.title, 120, {
      message: 'El titulo no puede superar 120 caracteres.',
    });
    required(path.weight, { message: 'El peso es obligatorio.' });
  });

  readonly taskId = signal<string | null>(null);
  readonly editing = computed(() => this.taskId() !== null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly serverErrors = signal<Record<string, string>>({});
  private originalVersion: number | null = null;

  readonly titleError = computed(() => {
    const server = this.serverErrors()['title'];
    if (server !== undefined) {
      return server;
    }
    const state = this.form.title();
    if (state.touched() && state.invalid()) {
      return state.errors()[0]?.message ?? 'El titulo no es valido.';
    }
    return null;
  });

  readonly dueDateError = computed(() => this.serverErrors()['dueDate'] ?? null);
  readonly weightError = computed(() => this.serverErrors()['weight'] ?? null);

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (id === null) {
      return;
    }
    this.taskId.set(id);
    this.loading.set(true);
    try {
      const task = await firstValueFrom(this.api.get(id));
      this.originalVersion = task.version;
      this.model.set({
        title: task.title,
        dueDate: task.dueDate ?? '',
        weight: String(task.weight),
      });
    } catch (error) {
      this.error.set(toApiError(error).message);
    } finally {
      this.loading.set(false);
    }
  }

  async onSubmit(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);
    this.serverErrors.set({});

    await submit(this.form, async () => {
      const title = this.model().title.trim();
      if (title.length === 0) {
        this.serverErrors.set({ title: 'El titulo es obligatorio.' });
        return;
      }

      const weight = Number(this.model().weight);
      if (!Number.isInteger(weight) || weight < 1 || weight > 5) {
        this.serverErrors.set({ weight: 'El peso debe ser un numero entero entre 1 y 5.' });
        return;
      }

      const dueDate = this.model().dueDate.trim() === '' ? null : this.model().dueDate;
      this.saving.set(true);
      try {
        const id = this.taskId();
        if (id === null) {
          const input: TaskInput = { title, dueDate, weight };
          await firstValueFrom(this.api.create(input));
          await this.router.navigateByUrl('/today');
        } else {
          const patch: TaskPatch = { title, dueDate, weight };
          const updated = await firstValueFrom(this.api.update(id, patch));
          this.refresh.confirmWrite(updated, this.originalVersion ?? undefined);
          await this.router.navigateByUrl('/pending');
        }
      } catch (error) {
        this.applyError(toApiError(error));
      } finally {
        this.saving.set(false);
      }
    });
  }

  async remove(): Promise<void> {
    const id = this.taskId();
    if (id === null) {
      return;
    }
    if (!window.confirm('Borrar esta tarea? No se puede deshacer.')) {
      return;
    }
    try {
      await firstValueFrom(this.api.remove(id));
      await this.router.navigateByUrl('/pending');
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === 'TASK_NOT_FOUND') {
        await this.router.navigateByUrl('/pending');
        return;
      }
      this.error.set(apiError.message);
    }
  }

  private applyError(error: ApiErrorBody): void {
    const fields = fieldErrorMap(error);
    this.serverErrors.set(fields);
    if (error.code === 'TASK_COMPLETED' || Object.keys(fields).length === 0) {
      this.error.set(error.message);
    }
  }
}
