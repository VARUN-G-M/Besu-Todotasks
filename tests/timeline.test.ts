import { describe, expect, it } from 'vitest';
import type { Task } from '../src/types/besu';
import {
  BASE_TIMELINE_END_MIN,
  BASE_TIMELINE_START_MIN,
  computeTimelineBounds,
  layoutTimelineBlocks,
} from '../src/utils/timeline';

function makeTimedTask(
  id: string,
  dueTime: string,
  durationMinutes: number | null = 30,
): Task {
  return {
    id,
    title: id,
    completed: false,
    completedAt: null,
    createdAt: '2026-12-31T08:00:00',
    dueDate: '2026-12-31',
    dueTime,
    durationMinutes,
    priority: 'normal',
    order: 0,
  };
}

describe('timeline bounds and overlap layout', () => {
  it('defaults to 6 AM - 11 PM with 30-min slots', () => {
    const bounds = computeTimelineBounds([]);
    expect(bounds.startMin).toBe(BASE_TIMELINE_START_MIN);
    expect(bounds.endMin).toBe(BASE_TIMELINE_END_MIN);
    expect(bounds.slots).toHaveLength(34);
  });

  it('extends earlier and later when tasks fall outside 6 AM - 11 PM', () => {
    const bounds = computeTimelineBounds([
      makeTimedTask('early', '05:00', 30),
      makeTimedTask('late', '23:00', 60),
    ]);
    expect(bounds.startMin).toBe(5 * 60);
    expect(bounds.endMin).toBe(24 * 60);
  });

  it('lays out overlapping tasks side by side in separate columns', () => {
    const blocks = layoutTimelineBlocks([
      makeTimedTask('a', '10:00', 60),
      makeTimedTask('b', '10:30', 30),
      makeTimedTask('c', '14:00', 30),
    ]);

    const a = blocks.find((b) => b.task.id === 'a')!;
    const b = blocks.find((b) => b.task.id === 'b')!;
    const c = blocks.find((b) => b.task.id === 'c')!;

    expect(a.totalColumns).toBe(2);
    expect(b.totalColumns).toBe(2);
    expect(a.column).not.toBe(b.column);
    expect(c.totalColumns).toBe(1);
    expect(c.column).toBe(0);
  });
});
