import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type { ChangePasswordRequest, Credentials, User } from '../models';

const API = '/api';

/** Llamadas de `/api/auth/*` del contrato. */
@Service()
export class AuthApi {
  private readonly http = inject(HttpClient);

  register(body: Credentials): Observable<User> {
    return this.http.post<User>(`${API}/auth/register`, body);
  }

  login(body: Credentials): Observable<User> {
    return this.http.post<User>(`${API}/auth/login`, body);
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${API}/auth/logout`, {});
  }

  me(): Observable<User> {
    return this.http.get<User>(`${API}/auth/me`);
  }

  changePassword(body: ChangePasswordRequest): Observable<void> {
    return this.http.post<void>(`${API}/auth/change-password`, body);
  }
}
