export type TaskPriority = 'normal' | 'high';

export type TabId = 'tasks' | 'habits' | 'plan';

export type TaskView = 'today' | 'upcoming' | 'all';

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  dueDate: string | null;
  dueTime: string | null;
  durationMinutes: number | null;
  priority: TaskPriority;
  order: number;
}

export type HabitSchedule = 'daily' | number[];

export interface Habit {
  id: string;
  name: string;
  schedule: HabitSchedule;
  completedDates: string[];
  createdAt: string;
  order: number;
}

export interface BesuData {
  version: 1;
  tasks: Task[];
  habits: Habit[];
}

export interface UndoItem {
  id: string;
  label: string;
  restore: () => void;
  expiresAt: number;
}
