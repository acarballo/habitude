import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Task, TaskInput, TaskPage, TaskPatch, TaskSort, TodayView } from '../models';

const API = '/api';

/** Llamadas de `/api/tasks/*` y `/api/today` del contrato. */
@Service()
export class TasksApi {
  private readonly http = inject(HttpClient);

  today(date: string): Observable<TodayView> {
    const params = new HttpParams().set('date', date);
    return this.http.get<TodayView>(`${API}/today`, { params });
  }

  list(sort: TaskSort, cursor: string | null = null, limit = 100): Observable<TaskPage> {
    let params = new HttpParams().set('sort', sort).set('limit', String(limit));
    if (cursor !== null) {
      params = params.set('cursor', cursor);
    }
    return this.http.get<TaskPage>(`${API}/tasks`, { params });
  }

  get(id: string): Observable<Task> {
    return this.http.get<Task>(`${API}/tasks/${id}`);
  }

  create(input: TaskInput): Observable<Task> {
    return this.http.post<Task>(`${API}/tasks`, input);
  }

  update(id: string, patch: TaskPatch): Observable<Task> {
    return this.http.patch<Task>(`${API}/tasks/${id}`, patch);
  }

  complete(id: string): Observable<Task> {
    return this.http.post<Task>(`${API}/tasks/${id}/complete`, {});
  }

  remove(id: string): Observable<void> {
    return this.http.delete<void>(`${API}/tasks/${id}`);
  }
}
