import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { AccountSummary } from '../../core/models';
import { AdminPage } from './admin-page';

const account: AccountSummary = {
  id: 'user-1',
  email: 'user@example.com',
  locked: false,
  mustChangePassword: false,
};

describe('AdminPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AdminPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('shows the account list without any task information', async () => {
    const fixture = TestBed.createComponent(AdminPage);
    fixture.detectChanges();
    http.expectOne('/api/admin/accounts').flush([{ ...account, locked: true }]);
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('user@example.com');
    expect(text).toContain('Bloqueada');
    expect(text).not.toContain('Completar');
  });

  it('shows the temporary password once and never stores it', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');

    const fixture = TestBed.createComponent(AdminPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne('/api/admin/accounts').flush([account]);
    await fixture.whenStable();

    const reset = component.resetPassword(account);
    await Promise.resolve();
    http
      .expectOne('/api/admin/accounts/user-1/reset-password')
      .flush({ temporaryPassword: 'Temporal-123' });
    await reset;
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Temporal-123');
    expect(element.textContent).toContain('fuera de la aplicacion');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(setItem).not.toHaveBeenCalled();

    component.dismissTemporary();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Temporal-123');
  });

  it('unlocks an account and reflects it without reloading tasks', async () => {
    const fixture = TestBed.createComponent(AdminPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne('/api/admin/accounts').flush([{ ...account, locked: true }]);
    await fixture.whenStable();

    const unlock = component.unlock({ ...account, locked: true });
    await Promise.resolve();
    http
      .expectOne('/api/admin/accounts/user-1/unlock')
      .flush(null, { status: 204, statusText: 'No Content' });
    await unlock;
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Cuenta desbloqueada');
    expect(text).toContain('Activa');
  });
});
