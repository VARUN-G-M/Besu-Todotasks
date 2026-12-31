import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatTaskDueLabel,
  getDayOfWeek,
  getLocalDateKey,
  msUntilNextMidnight,
} from '../src/utils/dates';

describe('local dates utility', () => {
  it('formats local date without UTC drift', () => {
    const lateNight = new Date(2026, 11, 31, 23, 45, 0);
    expect(getLocalDateKey(lateNight)).toBe('2026-12-31');
  });

  it('adds calendar days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('computes weekday accurately', () => {
    expect(getDayOfWeek('2026-12-31')).toBe(4);
    expect(getDayOfWeek('2027-01-01')).toBe(5);
  });

  it('formats relative task due labels cleanly', () => {
    expect(formatTaskDueLabel('2026-12-31', '15:00', '2026-12-31')).toBe(
      'Today, 3 PM',
    );
    expect(formatTaskDueLabel('2027-01-01', '09:30', '2026-12-31')).toBe(
      'Tomorrow, 9:30 AM',
    );
    expect(formatTaskDueLabel(null, null, '2026-12-31')).toBeNull();
  });

  it('calculates positive milliseconds until next local midnight', () => {
    const at2359 = new Date(2026, 11, 31, 23, 59, 0, 0);
    const ms = msUntilNextMidnight(at2359);
    expect(ms).toBe(60_050);
  });
});
