import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { MockInstance } from 'vitest';
import { authErrorInterceptor } from './auth.interceptor';
import { REFRESH_MISSING_MESSAGE, RefreshNotice } from './refresh';
import { SessionState } from './session-state';
import type { User } from './models';

const normalUser: User = {
  id: 'user-1',
  email: 'user@example.com',
  isAdmin: false,
  mustChangePassword: false,
};

describe('authErrorInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let router: Router;
  let state: SessionState;
  let navigate: MockInstance<Router['navigateByUrl']>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    state = TestBed.inject(SessionState);
    navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    controller.verify();
  });

  function requestWithError(path: string, status: number, body: object): void {
    http.get(path).subscribe({ error: () => undefined });
    controller
      .expectOne(path)
      .flush(body, { status, statusText: String(status) });
  }

  it('redirects to login and clears the session on 401', () => {
    state.setUser(normalUser);
    requestWithError('/api/tasks', 401, {
      code: 'UNAUTHENTICATED',
      message: 'Sesion no valida.',
    });

    expect(navigate).toHaveBeenCalledWith('/login');
    expect(state.user()).toBeNull();
  });

  it('does not redirect on invalid login credentials', () => {
    requestWithError('/api/auth/login', 401, {
      code: 'INVALID_CREDENTIALS',
      message: 'Email o contrasena incorrectos.',
    });

    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not redirect on a 401 from the session probe when no user is loaded', () => {
    requestWithError('/api/auth/me', 401, {
      code: 'UNAUTHENTICATED',
      message: 'Sesion no valida.',
    });

    expect(navigate).not.toHaveBeenCalled();
    expect(state.user()).toBeNull();
  });

  it('redirects to the temporary password change on 403 PASSWORD_CHANGE_REQUIRED', () => {
    state.setUser(normalUser);
    requestWithError('/api/tasks', 403, {
      code: 'PASSWORD_CHANGE_REQUIRED',
      message: 'Debes cambiar la contrasena temporal antes de continuar.',
    });

    expect(navigate).toHaveBeenCalledWith('/change-password');
    expect(state.user()?.mustChangePassword).toBe(true);
  });

  it('keeps the administrator out of tasks', () => {
    state.setUser({ ...normalUser, isAdmin: true });
    requestWithError('/api/today?date=2026-11-11', 403, {
      code: 'TASK_ACCESS_FORBIDDEN',
      message: 'El administrador no tiene acceso a las tareas.',
    });

    expect(navigate).toHaveBeenCalledWith('/admin');
  });

  it('shows the refresh warning when a task disappeared (404)', () => {
    const refresh = TestBed.inject(RefreshNotice);
    requestWithError('/api/tasks/task-1/complete', 404, {
      code: 'TASK_NOT_FOUND',
      message: 'La tarea no existe o ya no esta disponible.',
    });

    expect(refresh.message()).toBe(REFRESH_MISSING_MESSAGE);
  });
});
