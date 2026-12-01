import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { MockInstance } from 'vitest';
import { LoginPage } from './login-page';

const user = {
  id: 'user-1',
  email: 'user@example.com',
  isAdmin: false,
  mustChangePassword: false,
};

describe('LoginPage', () => {
  let http: HttpTestingController;
  let navigate: MockInstance<Router['navigateByUrl']>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
  });

  it('shows the generic message on invalid credentials and does not navigate', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const component = fixture.componentInstance;
    component.model.set({ email: 'user@example.com', password: 'wrong-password' });

    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();
    http.expectOne('/api/auth/login').flush(
      { code: 'INVALID_CREDENTIALS', message: 'Email o contrasena incorrectos.' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await submission;
    fixture.detectChanges();

    expect(component.formError()).toBe('Email o contrasena incorrectos.');
    const text = (fixture.nativeElement as HTMLElement).querySelector('.form-error');
    expect(text?.textContent).toContain('incorrectos');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('redirects a normal user to Today', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const component = fixture.componentInstance;
    component.model.set({ email: 'user@example.com', password: 'secret123' });

    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();
    http.expectOne('/api/auth/login').flush(user, { status: 200, statusText: 'OK' });
    await submission;

    expect(navigate).toHaveBeenCalledWith('/today');
  });

  it('redirects a temporary password account to the password change', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const component = fixture.componentInstance;
    component.model.set({ email: 'user@example.com', password: 'temporal1' });

    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();
    http
      .expectOne('/api/auth/login')
      .flush({ ...user, mustChangePassword: true }, { status: 200, statusText: 'OK' });
    await submission;

    expect(navigate).toHaveBeenCalledWith('/change-password');
  });

  it('redirects the administrator to administration', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const component = fixture.componentInstance;
    component.model.set({ email: 'admin@example.com', password: 'secret123' });

    const submission = component.onSubmit(new Event('submit'));
    await Promise.resolve();
    http
      .expectOne('/api/auth/login')
      .flush({ ...user, email: 'admin@example.com', isAdmin: true }, {
        status: 200,
        statusText: 'OK',
      });
    await submission;

    expect(navigate).toHaveBeenCalledWith('/admin');
  });
});
