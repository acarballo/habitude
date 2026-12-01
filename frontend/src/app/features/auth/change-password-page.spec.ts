import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { MockInstance } from 'vitest';
import { SessionState } from '../../core/session-state';
import { ChangePasswordPage } from './change-password-page';

const baseUser = {
  id: 'user-1',
  email: 'user@example.com',
  isAdmin: false,
  mustChangePassword: false,
};

describe('ChangePasswordPage', () => {
  let http: HttpTestingController;
  let state: SessionState;
  let navigate: MockInstance<Router['navigateByUrl']>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChangePasswordPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    state = TestBed.inject(SessionState);
    navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
  });

  it('in forced mode hides the current password and sends only the new one', async () => {
    state.setUser({ ...baseUser, mustChangePassword: true });
    const fixture = TestBed.createComponent(ChangePasswordPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('#current-password')).toBeNull();
    expect(element.textContent).toContain('contrasena temporal');

    component.model.set({ currentPassword: '', newPassword: 'nueva123' });
    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();

    const request = http.expectOne('/api/auth/change-password');
    expect(request.request.body).toEqual({ newPassword: 'nueva123' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    await Promise.resolve();
    http
      .expectOne('/api/auth/me')
      .flush({ ...baseUser, mustChangePassword: false }, { status: 200, statusText: 'OK' });
    await submission;

    expect(navigate).toHaveBeenCalledWith('/today');
  });

  it('shows the current-password error next to the field (FE-12)', async () => {
    state.setUser(baseUser);
    const fixture = TestBed.createComponent(ChangePasswordPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.model.set({ currentPassword: 'incorrecta', newPassword: 'nueva123' });
    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();
    http.expectOne('/api/auth/change-password').flush(
      { code: 'CURRENT_PASSWORD_INCORRECT', message: 'La contrasena actual es incorrecta.' },
      { status: 400, statusText: 'Bad Request' },
    );
    await submission;
    fixture.detectChanges();

    expect(component.currentError()).toBe('La contrasena actual es incorrecta.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'La contrasena actual es incorrecta.',
    );
  });
});
