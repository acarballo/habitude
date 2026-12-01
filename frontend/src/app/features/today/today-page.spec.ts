import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { REFRESH_VERSION_MESSAGE, RefreshNotice } from '../../core/refresh';
import type { Task } from '../../core/models';
import { TodayPage } from './today-page';

function task(version: number): Task {
  return {
    id: 'task-1',
    title: 'Pagar el seguro',
    dueDate: '2000-01-01',
    weight: 5,
    completedAt: null,
    version,
    createdAt: '2026-11-11T10:00:00.000Z',
    updatedAt: '2026-11-11T10:00:00.000Z',
  };
}

describe('TodayPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TodayPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function todayRequest() {
    return http.expectOne((request) => request.url === '/api/today');
  }

  it('sends the local day and shows the empty state (FA-01)', async () => {
    const fixture = TestBed.createComponent(TodayPage);
    fixture.detectChanges();
    await Promise.resolve();

    const request = todayRequest();
    expect(request.request.params.get('date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    request.flush({ date: '2026-11-11', tasks: [], hasMore: false });

    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('No tienes tareas para hoy');
    expect(element.textContent).toContain('Ver todas las pendientes');
  });

  it('shows the more-tasks notice and the action to see all pending tasks', async () => {
    const fixture = TestBed.createComponent(TodayPage);
    fixture.detectChanges();
    await Promise.resolve();

    todayRequest().flush({ date: '2026-11-11', tasks: [task(1)], hasMore: true });
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Hay mas tareas para hoy');
    expect(text).toContain('Ver todas las pendientes');
    expect(text).toContain('Vencida');
    expect(text).toContain('Peso 5');
  });

  it('warns when a refreshed response has a different task version', async () => {
    const fixture = TestBed.createComponent(TodayPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();

    todayRequest().flush({ date: '2026-11-11', tasks: [task(1)], hasMore: false });
    await fixture.whenStable();

    const refresh = TestBed.inject(RefreshNotice);
    const reload = component.load();
    await Promise.resolve();
    todayRequest().flush({ date: '2026-11-11', tasks: [task(2)], hasMore: false });
    await reload;

    expect(refresh.message()).toBe(REFRESH_VERSION_MESSAGE);
  });
});
