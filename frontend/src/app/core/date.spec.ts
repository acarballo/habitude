import { dueStatus, formatCalendarDate, localDay } from './date';

describe('localDay', () => {
  it('uses the local calendar day, not UTC', () => {
    const local = new Date(2026, 10, 11, 0, 30, 0);
    expect(localDay(local)).toBe('2026-11-11');
  });

  it('keeps the day late at night in the device timezone', () => {
    const local = new Date(2026, 10, 11, 23, 59, 0);
    expect(localDay(local)).toBe('2026-11-11');
  });

  it('pads month and day to two digits', () => {
    expect(localDay(new Date(2026, 0, 5, 9, 0, 0))).toBe('2026-01-05');
  });
});

describe('dueStatus', () => {
  it('marks past due dates as overdue', () => {
    expect(dueStatus('2026-11-10', '2026-11-11')).toBe('overdue');
  });

  it('marks the same calendar day as today', () => {
    expect(dueStatus('2026-11-11', '2026-11-11')).toBe('today');
  });

  it('marks future due dates as future', () => {
    expect(dueStatus('2026-11-12', '2026-11-11')).toBe('future');
  });

  it('treats a missing due date as none', () => {
    expect(dueStatus(null, '2026-11-11')).toBe('none');
    expect(dueStatus('', '2026-11-11')).toBe('none');
  });
});

describe('formatCalendarDate', () => {
  it('formats a calendar date without shifting the timezone', () => {
    expect(formatCalendarDate('2026-11-11')).toContain('2026');
    expect(formatCalendarDate('2026-11-11')).toContain('11');
  });

  it('labels a missing date', () => {
    expect(formatCalendarDate(null)).toBe('Sin fecha');
  });
});
