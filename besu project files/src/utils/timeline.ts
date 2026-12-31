import type { Task } from '../types/besu';
import { pad2 } from './dates';

export const BASE_TIMELINE_START_MIN = 6 * 60;
export const BASE_TIMELINE_END_MIN = 23 * 60;
export const SLOT_MINUTES = 30;
export const DEFAULT_DURATION_MINUTES = 30;
export const MIN_DURATION_MINUTES = 30;

export interface TimelineBounds {
  startMin: number;
  endMin: number;
  slots: number[];
}

export interface PositionedTimelineBlock {
  task: Task;
  startMin: number;
  endMin: number;
  durationMinutes: number;
  column: number;
  totalColumns: number;
}

export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function snapMinutes(minutes: number, step: number = SLOT_MINUTES): number {
  return Math.round(minutes / step) * step;
}

export function formatSlotLabel(startMin: number): string {
  const h24 = Math.floor(startMin / 60) % 24;
  const m = startMin % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${period}` : `${h12}:${pad2(m)}`;
}

export function computeTimelineBounds(timedTasks: Task[]): TimelineBounds {
  let startMin = BASE_TIMELINE_START_MIN;
  let endMin = BASE_TIMELINE_END_MIN;

  for (const task of timedTasks) {
    if (!task.dueTime) continue;
    const taskStart = hhmmToMinutes(task.dueTime);
    const duration = Math.max(
      MIN_DURATION_MINUTES,
      task.durationMinutes ?? DEFAULT_DURATION_MINUTES,
    );
    const taskEnd = taskStart + duration;

    if (taskStart < startMin) {
      startMin = Math.max(0, Math.floor(taskStart / SLOT_MINUTES) * SLOT_MINUTES);
    }
    if (taskEnd > endMin) {
      endMin = Math.min(24 * 60, Math.ceil(taskEnd / SLOT_MINUTES) * SLOT_MINUTES);
    }
  }

  const slots: number[] = [];
  for (let m = startMin; m < endMin; m += SLOT_MINUTES) {
    slots.push(m);
  }

  return { startMin, endMin, slots };
}

export function layoutTimelineBlocks(timedTasks: Task[]): PositionedTimelineBlock[] {
  const normalized = timedTasks
    .filter((t) => Boolean(t.dueTime))
    .map((task) => {
      const startMin = hhmmToMinutes(task.dueTime!);
      const durationMinutes = Math.max(
        MIN_DURATION_MINUTES,
        task.durationMinutes ?? DEFAULT_DURATION_MINUTES,
      );
      return {
        task,
        startMin,
        endMin: startMin + durationMinutes,
        durationMinutes,
      };
    })
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin || a.task.order - b.task.order);

  const results: PositionedTimelineBlock[] = [];
  let cluster: typeof normalized = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;

    const colEnds: number[] = [];
    const assignments: Array<{ item: (typeof normalized)[number]; column: number }> = [];

    for (const item of cluster) {
      let col = colEnds.findIndex((end) => end <= item.startMin);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.endMin);
      } else {
        colEnds[col] = item.endMin;
      }
      assignments.push({ item, column: col });
    }

    const totalColumns = Math.max(1, colEnds.length);
    for (const { item, column } of assignments) {
      results.push({
        task: item.task,
        startMin: item.startMin,
        endMin: item.endMin,
        durationMinutes: item.durationMinutes,
        column,
        totalColumns,
      });
    }

    cluster = [];
    clusterEnd = -1;
  };

  for (const item of normalized) {
    if (cluster.length === 0 || item.startMin < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMin);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.endMin;
    }
  }
  flushCluster();

  return results;
}
