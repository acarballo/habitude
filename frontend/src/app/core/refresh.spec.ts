import type { Task } from './models';
import {
  REFRESH_MISSING_MESSAGE,
  REFRESH_VERSION_MESSAGE,
  RefreshNotice,
} from './refresh';

function task(id: string, version: number): Task {
  return {
    id,
    title: 'Tarea',
    dueDate: null,
    weight: 3,
    completedAt: null,
    version,
    createdAt: '2026-11-11T10:00:00.000Z',
    updatedAt: '2026-11-11T10:00:00.000Z',
  };
}

describe('RefreshNotice', () => {
  let notice: RefreshNotice;

  beforeEach(() => {
    notice = new RefreshNotice();
  });

  it('does not warn on the first observation', () => {
    notice.observe([task('a', 1)]);
    expect(notice.message()).toBeNull();
  });

  it('does not warn when the version is unchanged', () => {
    notice.observe([task('a', 1)]);
    notice.observe([task('a', 1)]);
    expect(notice.message()).toBeNull();
  });

  it('warns when a response has a different version', () => {
    notice.observe([task('a', 1)]);
    notice.observe([task('a', 2)]);
    expect(notice.message()).toBe(REFRESH_VERSION_MESSAGE);
  });

  it('accepts our own write that increments the version by one', () => {
    notice.observe([task('a', 3)]);
    notice.confirmWrite(task('a', 4), 3);
    expect(notice.message()).toBeNull();
  });

  it('warns when our write returns a version that skipped a write', () => {
    notice.observe([task('a', 3)]);
    notice.confirmWrite(task('a', 5), 3);
    expect(notice.message()).toBe(REFRESH_VERSION_MESSAGE);
  });

  it('warns when the task is no longer available and can be dismissed', () => {
    notice.notifyMissing();
    expect(notice.message()).toBe(REFRESH_MISSING_MESSAGE);
    notice.dismiss();
    expect(notice.message()).toBeNull();
  });

  it('forgets known versions on reset', () => {
    notice.observe([task('a', 1)]);
    notice.reset();
    notice.observe([task('a', 2)]);
    expect(notice.message()).toBeNull();
  });
});
