import type { Habit } from '../types/besu';
import { addDays, getDayOfWeek } from './dates';

export type DayDotStatus = 'completed' | 'missed' | 'unscheduled' | 'pending_today';

export interface HabitDayDot {
  dateKey: string;
  weekdayShort: string;
  isToday: boolean;
  scheduled: boolean;
  completed: boolean;
  status: DayDotStatus;
}

const WEEKDAY_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function isHabitScheduledOn(habit: Pick<Habit, 'schedule'>, dateKey: string): boolean {
  if (habit.schedule === 'daily') return true;
  const dow = getDayOfWeek(dateKey);
  return habit.schedule.includes(dow);
}

export function calculateHabitStreak(
  habit: Pick<Habit, 'schedule' | 'completedDates' | 'createdAt'>,
  todayKey: string,
): number {
  if (habit.completedDates.length === 0) return 0;

  const completedSet = new Set(habit.completedDates);
  const sortedDates = [...completedSet].sort();
  const earliestCompleted = sortedDates[0];
  const lowerBound =
    habit.createdAt && habit.createdAt < earliestCompleted
      ? habit.createdAt
      : earliestCompleted;

  let streak = 0;

  if (completedSet.has(todayKey)) {
    streak += 1;
  }

  let cursor = addDays(todayKey, -1);
  let safetySteps = 0;
  while (cursor >= lowerBound && safetySteps < 3650) {
    safetySteps += 1;
    const done = completedSet.has(cursor);
    const scheduled = isHabitScheduledOn(habit, cursor);

    if (done) {
      streak += 1;
    } else if (scheduled) {
      break;
    }

    cursor = addDays(cursor, -1);
  }

  return streak;
}

export function getSevenDayRow(
  habit: Pick<Habit, 'schedule' | 'completedDates'>,
  todayKey: string,
): HabitDayDot[] {
  const completedSet = new Set(habit.completedDates);
  const result: HabitDayDot[] = [];

  for (let offset = -6; offset <= 0; offset += 1) {
    const dateKey = addDays(todayKey, offset);
    const isToday = offset === 0;
    const scheduled = isHabitScheduledOn(habit, dateKey);
    const completed = completedSet.has(dateKey);
    const dow = getDayOfWeek(dateKey);

    let status: DayDotStatus;
    if (completed) {
      status = 'completed';
    } else if (!scheduled) {
      status = 'unscheduled';
    } else if (isToday) {
      status = 'pending_today';
    } else {
      status = 'missed';
    }

    result.push({
      dateKey,
      weekdayShort: WEEKDAY_SINGLE[dow],
      isToday,
      scheduled,
      completed,
      status,
    });
  }

  return result;
}
