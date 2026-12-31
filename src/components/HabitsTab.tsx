import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, GripVertical, Pencil, Plus, Repeat, X } from 'lucide-react';
import type { Habit, HabitSchedule } from '../types/besu';
import { calculateHabitStreak, getSevenDayRow, isHabitScheduledOn } from '../utils/streaks';

interface HabitsTabProps {
  habits: Habit[];
  todayKey: string;
  onAddHabit: (name: string, schedule: HabitSchedule) => void;
  onUpdateHabit: (id: string, patch: Partial<Omit<Habit, 'id'>>) => void;
  onToggleHabitDate: (id: string, dateKey: string) => void;
  onDeleteHabit: (id: string) => void;
  onReorderHabits: (orderedIds: string[]) => void;
  onEditingChange: (editing: boolean) => void;
}

const WEEKDAYS = [
  { dow: 0, short: 'S', label: 'Sun' },
  { dow: 1, short: 'M', label: 'Mon' },
  { dow: 2, short: 'T', label: 'Tue' },
  { dow: 3, short: 'W', label: 'Wed' },
  { dow: 4, short: 'T', label: 'Thu' },
  { dow: 5, short: 'F', label: 'Fri' },
  { dow: 6, short: 'S', label: 'Sat' },
];

function formatScheduleLabel(schedule: HabitSchedule): string {
  if (schedule === 'daily') return 'Daily';
  const sorted = [...schedule].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Daily';
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
  return sorted.map((d) => WEEKDAYS[d].label).join(', ');
}

export function HabitsTab({
  habits,
  todayKey,
  onAddHabit,
  onUpdateHabit,
  onToggleHabitDate,
  onDeleteHabit,
  onReorderHabits,
  onEditingChange,
}: HabitsTabProps) {
  const [nameInput, setNameInput] = useState('');
  const [scheduleMode, setScheduleMode] = useState<'daily' | 'custom'>('daily');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editMode, setEditMode] = useState<'daily' | 'custom'>('daily');
  const [editDays, setEditDays] = useState<number[]>([1, 2, 3, 4, 5]);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const dragRef = useRef<{ id: string | null; targetId: string | null }>({
    id: null,
    targetId: null,
  });

  const orderedHabits = useMemo(
    () => [...habits].sort((a, b) => a.order - b.order),
    [habits],
  );

  const toggleDayInList = (days: number[], dow: number): number[] => {
    if (days.includes(dow)) {
      if (days.length <= 1) return days;
      return days.filter((d) => d !== dow);
    }
    return [...days, dow].sort((a, b) => a - b);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    const schedule: HabitSchedule =
      scheduleMode === 'daily' || selectedDays.length === 7
        ? 'daily'
        : selectedDays;
    onAddHabit(trimmed, schedule);
    setNameInput('');
    setScheduleMode('daily');
  };

  const startEdit = (habit: Habit) => {
    setEditingHabitId(habit.id);
    setEditName(habit.name);
    if (habit.schedule === 'daily') {
      setEditMode('daily');
      setEditDays([1, 2, 3, 4, 5]);
    } else {
      setEditMode('custom');
      setEditDays(habit.schedule);
    }
    onEditingChange(true);
  };

  const cancelEdit = () => {
    setEditingHabitId(null);
    onEditingChange(false);
  };

  const saveEdit = (habitId: string) => {
    const trimmed = editName.trim();
    if (trimmed) {
      const schedule: HabitSchedule =
        editMode === 'daily' || editDays.length === 7 ? 'daily' : editDays;
      onUpdateHabit(habitId, { name: trimmed, schedule });
    }
    setEditingHabitId(null);
    onEditingChange(false);
  };

  useEffect(() => {
    if (!draggingId) return;

    const handleMove = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const card = el?.closest('[data-habit-id]') as HTMLElement | null;
      const target = card?.dataset.habitId ?? null;
      if (target && target !== dragRef.current.id) {
        dragRef.current.targetId = target;
        setDropTargetId(target);
      }
    };

    const handleUp = () => {
      const fromId = dragRef.current.id;
      const toId = dragRef.current.targetId;
      if (fromId && toId && fromId !== toId) {
        const ids = orderedHabits.map((h) => h.id);
        const fromIdx = ids.indexOf(fromId);
        const toIdx = ids.indexOf(toId);
        if (fromIdx !== -1 && toIdx !== -1) {
          const [moved] = ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, moved);
          onReorderHabits(ids);
        }
      }
      dragRef.current = { id: null, targetId: null };
      setDraggingId(null);
      setDropTargetId(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [draggingId, orderedHabits, onReorderHabits]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        onSubmit={handleAddSubmit}
        className="shrink-0 space-y-2 border-b px-3 pt-2.5 pb-2.5"
        style={{ borderColor: 'var(--besu-border)' }}
      >
        <div
          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 focus-within:border-[var(--besu-accent-blue)]"
          style={{
            backgroundColor: 'var(--besu-bg-card)',
            borderColor: 'var(--besu-border)',
          }}
        >
          <input
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="New habit (e.g. Read 20 mins)"
            aria-label="New habit name"
            className="min-w-0 flex-1 bg-transparent text-[13px] placeholder:text-slate-400 focus:outline-none"
            style={{ color: 'var(--besu-text-primary)' }}
          />
          <button
            type="submit"
            disabled={!nameInput.trim()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
            style={{
              backgroundColor: 'var(--besu-accent-orange)',
              color: 'var(--besu-text-primary)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setScheduleMode('daily')}
              className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor:
                  scheduleMode === 'daily'
                    ? 'var(--besu-bg-hover)'
                    : 'transparent',
                color:
                  scheduleMode === 'daily'
                    ? 'var(--besu-accent-blue)'
                    : 'var(--besu-text-secondary)',
              }}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setScheduleMode('custom')}
              className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor:
                  scheduleMode === 'custom'
                    ? 'var(--besu-bg-hover)'
                    : 'transparent',
                color:
                  scheduleMode === 'custom'
                    ? 'var(--besu-accent-blue)'
                    : 'var(--besu-text-secondary)',
              }}
            >
              Weekdays
            </button>
          </div>

          {scheduleMode === 'custom' && (
            <div className="flex items-center gap-1" role="group" aria-label="Choose weekdays">
              {WEEKDAYS.map((day) => {
                const active = selectedDays.includes(day.dow);
                return (
                  <button
                    key={day.dow}
                    type="button"
                    aria-label={day.label}
                    aria-pressed={active}
                    onClick={() =>
                      setSelectedDays((prev) => toggleDayInList(prev, day.dow))
                    }
                    className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[10px] font-semibold transition-colors"
                    style={{
                      backgroundColor: active
                        ? 'var(--besu-accent-blue)'
                        : '#E2E8F0',
                      color: active ? '#FFFFFF' : 'var(--besu-text-secondary)',
                    }}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </form>

      <div className="besu-scroll min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-2.5">
        {orderedHabits.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center"
            style={{
              borderColor: 'var(--besu-border)',
              backgroundColor: 'rgba(255, 255, 255, 0.55)',
            }}
          >
            <Repeat
              className="mb-1.5 h-5 w-5"
              style={{ color: 'var(--besu-accent-blue)' }}
            />
            <p
              className="text-[13px] font-medium"
              style={{ color: 'var(--besu-text-primary)' }}
            >
              Build steady habits
            </p>
            <p
              className="mt-0.5 text-[11.5px]"
              style={{ color: 'var(--besu-text-secondary)' }}
            >
              Pick daily or chosen weekdays — unscheduled days never break your streak.
            </p>
          </div>
        ) : (
          orderedHabits.map((habit) => {
            const doneToday = habit.completedDates.includes(todayKey);
            const scheduledToday = isHabitScheduledOn(habit, todayKey);
            const streak = calculateHabitStreak(habit, todayKey);
            const dots = getSevenDayRow(habit, todayKey);
            const isEditing = editingHabitId === habit.id;

            return (
              <div
                key={habit.id}
                data-habit-id={habit.id}
                className={`group rounded-xl border p-2.5 transition-all ${
                  draggingId === habit.id ? 'opacity-50' : ''
                } ${
                  dropTargetId === habit.id
                    ? 'ring-2 ring-[var(--besu-accent-blue)]'
                    : ''
                }`}
                style={{
                  backgroundColor: 'var(--besu-bg-card)',
                  borderColor: 'var(--besu-border)',
                  boxShadow: 'var(--besu-shadow-card)',
                }}
              >
                {isEditing ? (
                  <div
                    className="space-y-2"
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        cancelEdit();
                      }
                    }}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveEdit(habit.id);
                        }
                      }}
                      className="w-full rounded-lg border px-2 py-1 text-[13px] font-medium focus:outline-none"
                      style={{
                        borderColor: 'var(--besu-accent-blue)',
                        color: 'var(--besu-text-primary)',
                      }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditMode('daily')}
                          className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor:
                              editMode === 'daily'
                                ? 'var(--besu-bg-hover)'
                                : 'transparent',
                            color:
                              editMode === 'daily'
                                ? 'var(--besu-accent-blue)'
                                : 'var(--besu-text-secondary)',
                          }}
                        >
                          Daily
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditMode('custom')}
                          className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor:
                              editMode === 'custom'
                                ? 'var(--besu-bg-hover)'
                                : 'transparent',
                            color:
                              editMode === 'custom'
                                ? 'var(--besu-accent-blue)'
                                : 'var(--besu-text-secondary)',
                          }}
                        >
                          Weekdays
                        </button>
                      </div>

                      {editMode === 'custom' && (
                        <div className="flex items-center gap-1">
                          {WEEKDAYS.map((day) => {
                            const active = editDays.includes(day.dow);
                            return (
                              <button
                                key={day.dow}
                                type="button"
                                onClick={() =>
                                  setEditDays((prev) =>
                                    toggleDayInList(prev, day.dow),
                                  )
                                }
                                className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[10px] font-semibold"
                                style={{
                                  backgroundColor: active
                                    ? 'var(--besu-accent-blue)'
                                    : '#E2E8F0',
                                  color: active
                                    ? '#FFFFFF'
                                    : 'var(--besu-text-secondary)',
                                }}
                              >
                                {day.short}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium"
                        style={{ color: 'var(--besu-text-secondary)' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(habit.id)}
                        className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--besu-accent-orange)',
                          color: 'var(--besu-text-primary)',
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      {orderedHabits.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Reorder ${habit.name}`}
                          title="Drag to reorder (or Alt+Up/Down)"
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            e.preventDefault();
                            dragRef.current = { id: habit.id, targetId: null };
                            setDraggingId(habit.id);
                            setDropTargetId(null);
                          }}
                          onKeyDown={(e) => {
                            const ids = orderedHabits.map((h) => h.id);
                            const idx = ids.indexOf(habit.id);
                            if (e.altKey && e.key === 'ArrowUp' && idx > 0) {
                              e.preventDefault();
                              const [moved] = ids.splice(idx, 1);
                              ids.splice(idx - 1, 0, moved);
                              onReorderHabits(ids);
                            } else if (
                              e.altKey &&
                              e.key === 'ArrowDown' &&
                              idx < ids.length - 1
                            ) {
                              e.preventDefault();
                              const [moved] = ids.splice(idx, 1);
                              ids.splice(idx + 1, 0, moved);
                              onReorderHabits(ids);
                            }
                          }}
                          className="flex h-5 w-4 shrink-0 cursor-grab items-center justify-center text-slate-300 opacity-0 transition-opacity hover:text-[var(--besu-text-secondary)] group-hover:opacity-100 focus:opacity-100"
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleHabitDate(habit.id, todayKey)}
                        aria-label={
                          doneToday
                            ? `Uncheck ${habit.name} for today`
                            : `Check off ${habit.name} for today`
                        }
                        title={
                          scheduledToday
                            ? 'Check off today'
                            : 'Not scheduled today (tap to log anyway)'
                        }
                        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all"
                        style={{
                          borderColor: doneToday
                            ? 'var(--besu-accent-blue)'
                            : scheduledToday
                              ? 'var(--besu-accent-blue)'
                              : '#CBD5E1',
                          backgroundColor: doneToday
                            ? 'var(--besu-accent-blue)'
                            : 'transparent',
                          color: '#FFFFFF',
                        }}
                      >
                        {doneToday && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="truncate text-[13px] font-medium"
                            style={{ color: 'var(--besu-text-primary)' }}
                          >
                            {habit.name}
                          </span>
                        </div>
                        <span
                          className="text-[11px]"
                          style={{ color: 'var(--besu-text-secondary)' }}
                        >
                          {formatScheduleLabel(habit.schedule)}
                          {!scheduledToday && !doneToday ? ' · Rest day' : ''}
                        </span>
                      </div>

                      <span
                        aria-label={`${streak} day streak`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor:
                            streak > 0 ? 'var(--besu-bg-hover)' : '#F1F5F9',
                          color:
                            streak > 0
                              ? 'var(--besu-accent-blue)'
                              : 'var(--besu-text-secondary)',
                        }}
                      >
                        <Flame className="h-3 w-3" />
                        {streak}
                      </span>

                      <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => startEdit(habit)}
                          aria-label={`Edit ${habit.name}`}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--besu-text-secondary)] hover:bg-[var(--besu-bg-hover)]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHabit(habit.id)}
                          aria-label={`Delete ${habit.name}`}
                          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--besu-text-secondary)] hover:bg-[var(--besu-danger-bg)] hover:text-[var(--besu-danger)]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div
                      className="mt-2 flex items-center justify-between gap-1 rounded-lg px-2 py-1.5"
                      style={{ backgroundColor: '#F8FAFC' }}
                    >
                      {dots.map((dot) => (
                        <div
                          key={dot.dateKey}
                          title={`${dot.dateKey}: ${dot.status.replace('_', ' ')}`}
                          className="flex flex-col items-center gap-1"
                        >
                          <span
                            className="text-[9.5px] font-medium"
                            style={{
                              color: dot.isToday
                                ? 'var(--besu-accent-blue)'
                                : 'var(--besu-text-secondary)',
                            }}
                          >
                            {dot.weekdayShort}
                          </span>
                          {dot.status === 'completed' ? (
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: 'var(--besu-accent-blue)',
                              }}
                            />
                          ) : dot.status === 'pending_today' ? (
                            <span
                              className="h-2.5 w-2.5 rounded-full border-2 bg-white"
                              style={{ borderColor: 'var(--besu-accent-blue)' }}
                            />
                          ) : dot.status === 'missed' ? (
                            <span className="h-2.5 w-2.5 rounded-full border border-slate-300 bg-white" />
                          ) : (
                            <span
                              aria-label="unscheduled"
                              className="my-[4px] h-[2px] w-2 rounded-full bg-slate-300"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
