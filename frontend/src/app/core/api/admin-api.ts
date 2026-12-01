import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { Observable } from 'rxjs';
import type { AccountSummary, ResetPasswordResponse } from '../models';

const API = '/api';

/** Llamadas de `/api/admin/*` del contrato (solo administrador). */
@Service()
export class AdminApi {
  private readonly http = inject(HttpClient);

  listAccounts(): Observable<readonly AccountSummary[]> {
    return this.http.get<readonly AccountSummary[]>(`${API}/admin/accounts`);
  }

  unlock(id: string): Observable<void> {
    return this.http.post<void>(`${API}/admin/accounts/${id}/unlock`, {});
  }

  resetPassword(id: string): Observable<ResetPasswordResponse> {
    return this.http.post<ResetPasswordResponse>(
      `${API}/admin/accounts/${id}/reset-password`,
      {},
    );
  }
}
