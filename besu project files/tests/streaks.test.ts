import { describe, expect, it } from 'vitest';
import { calculateHabitStreak, getSevenDayRow } from '../src/utils/streaks';

describe('habit streaks & midnight rollover', () => {
  it('today is not missed until it ends', () => {
    const habit = {
      schedule: 'daily' as const,
      createdAt: '2026-12-28',
      completedDates: ['2026-12-29', '2026-12-30'],
    };

    expect(calculateHabitStreak(habit, '2026-12-31')).toBe(2);
    expect(calculateHabitStreak(habit, '2027-01-01')).toBe(0);
  });

  it('unscheduled days never break the streak', () => {
    const habit = {
      schedule: [1, 3, 5],
      createdAt: '2026-12-21',
      completedDates: ['2026-12-25', '2026-12-28', '2026-12-30'],
    };

    expect(calculateHabitStreak(habit, '2026-12-31')).toBe(3);
    expect(calculateHabitStreak(habit, '2027-01-01')).toBe(3);
    expect(calculateHabitStreak(habit, '2027-01-02')).toBe(0);
  });

  it('builds 7-day dot row with accurate statuses', () => {
    const habit = {
      schedule: [1, 3, 5],
      completedDates: ['2026-12-28', '2026-12-30'],
    };

    const row = getSevenDayRow(habit, '2026-12-31');
    expect(row).toHaveLength(7);
    expect(row[0].dateKey).toBe('2026-12-25');
    expect(row[0].status).toBe('missed');
    expect(row[1].status).toBe('unscheduled');
    expect(row[3].status).toBe('completed');
    expect(row[5].status).toBe('completed');
    expect(row[6].isToday).toBe(true);
    expect(row[6].status).toBe('unscheduled');
  });
});
