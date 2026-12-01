import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Task } from '../../core/models';
import { PendingPage } from './pending-page';

function task(id: string, title: string): Task {
  return {
    id,
    title,
    dueDate: '2026-12-01',
    weight: 3,
    completedAt: null,
    version: 1,
    createdAt: '2026-11-11T10:00:00.000Z',
    updatedAt: '2026-11-11T10:00:00.000Z',
  };
}

describe('PendingPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PendingPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('uses the default order and loads the next page with the cursor (ver mas)', async () => {
    const fixture = TestBed.createComponent(PendingPage);
    fixture.detectChanges();
    await Promise.resolve();

    const first = http.expectOne((request) => request.url === '/api/tasks');
    expect(first.request.params.get('sort')).toBe('dueDate');
    expect(first.request.params.get('cursor')).toBeNull();
    first.flush({ items: [task('a', 'Primera tarea')], nextCursor: 'cursor-1' });

    await fixture.whenStable();
    fixture.detectChanges();

    const viewMore = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('Ver mas pendientes'));
    expect(viewMore).toBeDefined();
    viewMore?.click();

    await Promise.resolve();
    const second = http.expectOne((request) => request.url === '/api/tasks');
    expect(second.request.params.get('cursor')).toBe('cursor-1');
    second.flush({ items: [task('b', 'Segunda tarea')], nextCursor: null });

    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Primera tarea');
    expect(text).toContain('Segunda tarea');
    expect(text).not.toContain('Ver mas pendientes');
  });
});
