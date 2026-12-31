import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BesuData,
  Habit,
  HabitSchedule,
  Task,
  TaskPriority,
  UndoItem,
} from '../types/besu';
import {
  getLocalDateKey,
  getLocalTimestamp,
  msUntilNextMidnight,
} from '../utils/dates';
import {
  createEmptyData,
  loadBesuData,
  saveBesuData,
} from '../utils/storage';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface AddTaskPayload {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: TaskPriority;
  durationMinutes?: number | null;
}

export function useBesuData() {
  const [data, setData] = useState<BesuData>(createEmptyData);
  const [loaded, setLoaded] = useState(false);
  const [todayKey, setTodayKey] = useState(() => getLocalDateKey());
  const [undoItem, setUndoItem] = useState<UndoItem | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    loadBesuData()
      .then((initial) => {
        if (active) {
          setData(initial);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let timerId: number | null = null;

    const checkRollover = () => {
      const current = getLocalDateKey();
      setTodayKey((prev) => (prev === current ? prev : current));
    };

    const scheduleMidnight = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      const waitMs = msUntilNextMidnight();
      timerId = window.setTimeout(() => {
        checkRollover();
        scheduleMidnight();
      }, waitMs);
    };

    scheduleMidnight();
    const onResume = () => {
      checkRollover();
      scheduleMidnight();
    };
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
    };
  }, []);

  const commit = useCallback((updater: (prev: BesuData) => BesuData) => {
    setData((prev) => {
      const next = updater(prev);
      void saveBesuData(next);
      return next;
    });
  }, []);

  const pushUndo = useCallback((label: string, restore: () => void) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    const id = makeId('undo');
    const expiresAt = Date.now() + 5000;
    setUndoItem({ id, label, restore, expiresAt });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoItem((curr) => (curr?.id === id ? null : curr));
      undoTimerRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const triggerUndo = useCallback(() => {
    if (!undoItem) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const fn = undoItem.restore;
    setUndoItem(null);
    fn();
  }, [undoItem]);

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoItem(null);
  }, []);

  const addTask = useCallback(
    (payload: AddTaskPayload) => {
      const title = payload.title.trim();
      if (!title) return;
      commit((prev) => {
        const minOrder = prev.tasks.reduce(
          (min, t) => Math.min(min, t.order),
          0,
        );
        const newTask: Task = {
          id: makeId('task'),
          title,
          completed: false,
          completedAt: null,
          createdAt: getLocalTimestamp(),
          dueDate: payload.dueDate,
          dueTime: payload.dueTime,
          durationMinutes: payload.dueTime
            ? payload.durationMinutes ?? 30
            : null,
          priority: payload.priority,
          order: minOrder - 1,
        };
        return {
          ...prev,
          tasks: [newTask, ...prev.tasks],
        };
      });
    },
    [commit],
  );

  const toggleTaskCompleted = useCallback(
    (taskId: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? getLocalTimestamp() : null,
              }
            : t,
        ),
      }));
    },
    [commit],
  );

  const updateTask = useCallback(
    (taskId: string, patch: Partial<Omit<Task, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
      }));
    },
    [commit],
  );

  const toggleTaskDueToday = useCallback(
    (taskId: string) => {
      const today = getLocalDateKey();
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          if (t.dueDate === today) {
            return { ...t, dueDate: null, dueTime: null, durationMinutes: null };
          }
          return { ...t, dueDate: today };
        }),
      }));
    },
    [commit],
  );

  const toggleTaskPriority = useCallback(
    (taskId: string) => {
      commit((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? { ...t, priority: t.priority === 'high' ? 'normal' : 'high' }
            : t,
        ),
      }));
    },
    [commit],
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      let deletedIndex = -1;
      let deletedTask: Task | null = null;
      commit((prev) => {
        deletedIndex = prev.tasks.findIndex((t) => t.id === taskId);
        if (deletedIndex === -1) return prev;
        deletedTask = prev.tasks[deletedIndex];
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== taskId),
        };
      });

      if (deletedTask) {
        const snapshotTask: Task = deletedTask;
        const idx = deletedIndex;
        pushUndo(`Deleted "${snapshotTask.title}"`, () => {
          commit((curr) => {
            if (curr.tasks.some((t) => t.id === snapshotTask.id)) return curr;
            const copy = [...curr.tasks];
            copy.splice(Math.min(idx, copy.length), 0, snapshotTask);
            return { ...curr, tasks: copy };
          });
        });
      }
    },
    [commit, pushUndo],
  );

  const clearCompletedTasks = useCallback(
    (taskIdsToClear?: string[]) => {
      let cleared: Task[] = [];
      let previousTasks: Task[] = [];
      commit((prev) => {
        previousTasks = prev.tasks;
        const idSet = taskIdsToClear ? new Set(taskIdsToClear) : null;
        cleared = prev.tasks.filter(
          (t) => t.completed && (!idSet || idSet.has(t.id)),
        );
        if (cleared.length === 0) return prev;
        const clearedIds = new Set(cleared.map((t) => t.id));
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => !clearedIds.has(t.id)),
        };
      });

      if (cleared.length > 0) {
        const restoreSnapshot = previousTasks;
        const count = cleared.length;
        pushUndo(
          `Cleared ${count} completed ${count === 1 ? 'task' : 'tasks'}`,
          () => {
            commit((curr) => {
              const existingIds = new Set(curr.tasks.map((t) => t.id));
              const missing = restoreSnapshot.filter((t) => !existingIds.has(t.id));
              return {
                ...curr,
                tasks: [...curr.tasks, ...missing].sort((a, b) => a.order - b.order),
              };
            });
          },
        );
      }
    },
    [commit, pushUndo],
  );

  const reorderTasks = useCallback(
    (orderedVisibleIds: string[]) => {
      commit((prev) => {
        const posMap = new Map(orderedVisibleIds.map((id, i) => [id, i]));
        const visibleTasks = prev.tasks
          .filter((t) => posMap.has(t.id))
          .sort((a, b) => (posMap.get(a.id) ?? 0) - (posMap.get(b.id) ?? 0));
        const slots = prev.tasks
          .filter((t) => posMap.has(t.id))
          .map((t) => t.order)
          .sort((a, b) => a - b);

        const newOrderById = new Map<string, number>();
        visibleTasks.forEach((t, idx) => {
          newOrderById.set(t.id, slots[idx] ?? idx);
        });

        const nextTasks = prev.tasks
          .map((t) =>
            newOrderById.has(t.id)
              ? { ...t, order: newOrderById.get(t.id)! }
              : t,
          )
          .sort((a, b) => a.order - b.order);

        return { ...prev, tasks: nextTasks };
      });
    },
    [commit],
  );

  const addHabit = useCallback(
    (name: string, schedule: HabitSchedule) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const today = getLocalDateKey();
      commit((prev) => {
        const maxOrder = prev.habits.reduce(
          (max, h) => Math.max(max, h.order),
          -1,
        );
        const newHabit: Habit = {
          id: makeId('habit'),
          name: trimmed,
          schedule,
          completedDates: [],
          createdAt: today,
          order: maxOrder + 1,
        };
        return {
          ...prev,
          habits: [...prev.habits, newHabit],
        };
      });
    },
    [commit],
  );

  const updateHabit = useCallback(
    (habitId: string, patch: Partial<Omit<Habit, 'id'>>) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId ? { ...h, ...patch } : h,
        ),
      }));
    },
    [commit],
  );

  const toggleHabitDate = useCallback(
    (habitId: string, dateKey: string) => {
      commit((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const has = h.completedDates.includes(dateKey);
          const nextDates = has
            ? h.completedDates.filter((d) => d !== dateKey)
            : [...h.completedDates, dateKey].sort();
          return { ...h, completedDates: nextDates };
        }),
      }));
    },
    [commit],
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      let deletedIndex = -1;
      let deletedHabit: Habit | null = null;
      commit((prev) => {
        deletedIndex = prev.habits.findIndex((h) => h.id === habitId);
        if (deletedIndex === -1) return prev;
        deletedHabit = prev.habits[deletedIndex];
        return {
          ...prev,
          habits: prev.habits.filter((h) => h.id !== habitId),
        };
      });

      if (deletedHabit) {
        const snapshot: Habit = deletedHabit;
        const idx = deletedIndex;
        pushUndo(`Deleted habit "${snapshot.name}"`, () => {
          commit((curr) => {
            if (curr.habits.some((h) => h.id === snapshot.id)) return curr;
            const copy = [...curr.habits];
            copy.splice(Math.min(idx, copy.length), 0, snapshot);
            return { ...curr, habits: copy };
          });
        });
      }
    },
    [commit, pushUndo],
  );

  const reorderHabits = useCallback(
    (orderedIds: string[]) => {
      commit((prev) => {
        const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
        const nextHabits = prev.habits
          .map((h) =>
            orderMap.has(h.id) ? { ...h, order: orderMap.get(h.id)! } : h,
          )
          .sort((a, b) => a.order - b.order);
        return { ...prev, habits: nextHabits };
      });
    },
    [commit],
  );

  const pendingCount = useMemo(
    () => data.tasks.filter((t) => !t.completed).length,
    [data.tasks],
  );

  return {
    data,
    loaded,
    todayKey,
    pendingCount,
    undoItem,
    triggerUndo,
    dismissUndo,
    addTask,
    toggleTaskCompleted,
    updateTask,
    toggleTaskDueToday,
    toggleTaskPriority,
    deleteTask,
    clearCompletedTasks,
    reorderTasks,
    addHabit,
    updateHabit,
    toggleHabitDate,
    deleteHabit,
    reorderHabits,
  };
}
