import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { SessionState } from './core/session-state';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient()],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders the brand and no navigation without a session', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-brand')?.textContent).toContain('Habitude');
    expect(compiled.querySelector('.app-nav')).toBeNull();
  });

  it('shows the task navigation for a normal user', async () => {
    const state = TestBed.inject(SessionState);
    state.setUser({
      id: 'user-1',
      email: 'user@example.com',
      isAdmin: false,
      mustChangePassword: false,
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.app-nav')?.textContent).toContain('Hoy');
    expect(compiled.querySelector('.app-nav')?.textContent).toContain('Pendientes');
  });

  it('shows only administration links for the administrator (no tasks)', async () => {
    const state = TestBed.inject(SessionState);
    state.setUser({
      id: 'admin-1',
      email: 'admin@example.com',
      isAdmin: true,
      mustChangePassword: false,
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).querySelector('.app-nav')?.textContent;
    expect(text).toContain('Cuentas');
    expect(text).not.toContain('Pendientes');
  });
});
