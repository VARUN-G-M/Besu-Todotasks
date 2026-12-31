import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronRight, Flag, Sparkles, X } from 'lucide-react';
import type { AddTaskPayload } from '../hooks/useBesuData';
import type { Task, TaskPriority, TaskView } from '../types/besu';
import { formatTaskDueLabel } from '../utils/dates';
import { parseTaskInput } from '../utils/parser';
import { TaskRow } from './TaskRow';

interface TasksTabProps {
  tasks: Task[];
  todayKey: string;
  focusNonce: number;
  onAddTask: (payload: AddTaskPayload) => void;
  onToggleComplete: (id: string) => void;
  onEditTitle: (id: string, title: string) => void;
  onTogglePriority: (id: string) => void;
  onToggleDueToday: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onClearCompleted: (ids: string[]) => void;
  onReorderTasks: (orderedIds: string[]) => void;
  onEditingChange: (editing: boolean) => void;
}

const VIEWS: Array<{ id: TaskView; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'all', label: 'All' },
];

export function TasksTab({
  tasks,
  todayKey,
  focusNonce,
  onAddTask,
  onToggleComplete,
  onEditTitle,
  onTogglePriority,
  onToggleDueToday,
  onDeleteTask,
  onClearCompleted,
  onReorderTasks,
  onEditingChange,
}: TasksTabProps) {
  const [view, setView] = useState<TaskView>('today');
  const [inputValue, setInputValue] = useState('');
  const [dismissedDatePhrase, setDismissedDatePhrase] = useState<string | null>(
    null,
  );
  const [manualPriority, setManualPriority] = useState<TaskPriority | null>(
    null,
  );
  const [completedOpen, setCompletedOpen] = useState(false);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const dragStateRef = useRef<{
    id: string | null;
    targetId: string | null;
  }>({ id: null, targetId: null });

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [focusNonce]);

  const rawParsed = useMemo(() => parseTaskInput(inputValue), [inputValue]);
  const isDateDismissed =
    dismissedDatePhrase !== null &&
    rawParsed.detectedDateText === dismissedDatePhrase;

  const parsed = useMemo(
    () =>
      parseTaskInput(inputValue, {
        dismissDate: isDateDismissed,
      }),
    [inputValue, isDateDismissed],
  );

  const effectivePriority: TaskPriority =
    manualPriority ?? parsed.priority;

  const detectedDateChipLabel =
    !isDateDismissed && (parsed.dueDate || parsed.dueTime)
      ? formatTaskDueLabel(parsed.dueDate, parsed.dueTime, todayKey)
      : null;

  const handleInputChange = (val: string) => {
    setInputValue(val);
    if (!val.trim()) {
      setDismissedDatePhrase(null);
      setManualPriority(null);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const title = parsed.cleanTitle.trim();
    if (!title) return;

    onAddTask({
      title,
      dueDate: parsed.dueDate,
      dueTime: parsed.dueTime,
      priority: effectivePriority,
    });

    setInputValue('');
    setDismissedDatePhrase(null);
    setManualPriority(null);
    inputRef.current?.focus();
  };

  const { activeTasks, completedTasks } = useMemo(() => {
    const active: Task[] = [];
    const completed: Task[] = [];

    for (const t of tasks) {
      if (t.completed) {
        if (view === 'all') {
          completed.push(t);
        } else if (view === 'upcoming') {
          if (t.dueDate && t.dueDate > todayKey) completed.push(t);
        } else {
          const completedToday =
            t.completedAt !== null && t.completedAt.startsWith(todayKey);
          if (
            t.dueDate === null ||
            t.dueDate <= todayKey ||
            completedToday
          ) {
            completed.push(t);
          }
        }
      } else {
        if (view === 'all') {
          active.push(t);
        } else if (view === 'upcoming') {
          if (t.dueDate !== null && t.dueDate > todayKey) active.push(t);
        } else {
          if (t.dueDate === null || t.dueDate <= todayKey) {
            active.push(t);
          }
        }
      }
    }

    if (view === 'upcoming') {
      active.sort(
        (a, b) =>
          (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
          (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99') ||
          a.order - b.order,
      );
    } else {
      active.sort((a, b) => a.order - b.order);
    }

    completed.sort((a, b) =>
      (b.completedAt ?? '').localeCompare(a.completedAt ?? ''),
    );

    return { activeTasks: active, completedTasks: completed };
  }, [tasks, todayKey, view]);

  const canReorder = view !== 'upcoming' && activeTasks.length > 1;

  useEffect(() => {
    if (!draggingId) return;

    const handleMove = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el?.closest('[data-task-row-id]') as HTMLElement | null;
      const targetId = row?.dataset.taskRowId ?? null;
      if (targetId && targetId !== dragStateRef.current.id) {
        dragStateRef.current.targetId = targetId;
        setDropTargetId(targetId);
      }
    };

    const handleUp = () => {
      const fromId = dragStateRef.current.id;
      const toId = dragStateRef.current.targetId;
      if (fromId && toId && fromId !== toId) {
        const ids = activeTasks.map((t) => t.id);
        const fromIdx = ids.indexOf(fromId);
        const toIdx = ids.indexOf(toId);
        if (fromIdx !== -1 && toIdx !== -1) {
          const [moved] = ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, moved);
          onReorderTasks(ids);
        }
      }
      dragStateRef.current = { id: null, targetId: null };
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
  }, [draggingId, activeTasks, onReorderTasks]);

  const handleDragHandlePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    taskId: string,
  ) => {
    if (e.button !== 0 || !canReorder) return;
    e.preventDefault();
    dragStateRef.current = { id: taskId, targetId: null };
    setDraggingId(taskId);
    setDropTargetId(null);
  };

  const handleKeyboardMove = (taskId: string, direction: -1 | 1) => {
    const ids = activeTasks.map((t) => t.id);
    const idx = ids.indexOf(taskId);
    const nextIdx = idx + direction;
    if (idx === -1 || nextIdx < 0 || nextIdx >= ids.length) return;
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved);
    onReorderTasks(ids);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form onSubmit={handleSubmit} className="shrink-0 px-3 pt-2.5 pb-2">
        <div
          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition-colors focus-within:border-[var(--besu-accent-blue)]"
          style={{
            backgroundColor: 'var(--besu-bg-card)',
            borderColor: 'var(--besu-border)',
            transitionDuration: '150ms',
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="What needs to be done?"
            aria-label="What needs to be done?"
            className="min-w-0 flex-1 bg-transparent text-[13px] font-normal placeholder:text-slate-400 focus:outline-none"
            style={{ color: 'var(--besu-text-primary)' }}
          />
          <button
            type="button"
            onClick={() =>
              setManualPriority((curr) => {
                const currentEff = curr ?? parsed.priority;
                return currentEff === 'high' ? 'normal' : 'high';
              })
            }
            aria-label="Toggle high priority"
            title="Toggle High priority (!high)"
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-[var(--besu-bg-hover)]"
            style={{
              color:
                effectivePriority === 'high'
                  ? 'var(--besu-accent-orange)'
                  : 'var(--besu-text-secondary)',
            }}
          >
            <Flag className="h-3.5 w-3.5" />
          </button>
          <button
            type="submit"
            disabled={!inputValue.trim()}
            className="shrink-0 cursor-pointer rounded-lg px-2.5 py-1 text-[12px] font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
            style={{
              backgroundColor: 'var(--besu-accent-orange)',
              color: 'var(--besu-text-primary)',
            }}
          >
            Add
          </button>
        </div>

        {(detectedDateChipLabel || effectivePriority === 'high') && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {detectedDateChipLabel && (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                style={{
                  backgroundColor: 'var(--besu-bg-hover)',
                  borderColor: '#BFDBFE',
                  color: 'var(--besu-accent-blue)',
                }}
              >
                <Calendar className="h-3 w-3" />
                <span>{detectedDateChipLabel}</span>
                <button
                  type="button"
                  aria-label="Remove detected date"
                  onClick={() =>
                    setDismissedDatePhrase(rawParsed.detectedDateText)
                  }
                  className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-blue-200/50"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
            {effectivePriority === 'high' && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--besu-accent-yellow)',
                  color: 'var(--besu-text-primary)',
                }}
              >
                High priority
                <button
                  type="button"
                  aria-label="Clear high priority"
                  onClick={() => setManualPriority('normal')}
                  className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}
          </div>
        )}
      </form>

      <div className="flex shrink-0 items-center justify-between px-3 pb-2">
        <div className="flex items-center gap-1" role="group" aria-label="Task views">
          {VIEWS.map((v) => {
            const active = view === v.id;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => setView(v.id)}
                className="cursor-pointer rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors"
                style={{
                  backgroundColor: active
                    ? 'var(--besu-bg-hover)'
                    : 'transparent',
                  color: active
                    ? 'var(--besu-accent-blue)'
                    : 'var(--besu-text-secondary)',
                  transitionDuration: '150ms',
                }}
              >
                {v.label}
              </button>
            );
          })}
        </div>
        <span
          className="text-[11px]"
          style={{ color: 'var(--besu-text-secondary)' }}
        >
          {activeTasks.length} active
        </span>
      </div>

      <div className="besu-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {activeTasks.length === 0 ? (
          <div
            className="flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center"
            style={{
              borderColor: 'var(--besu-border)',
              backgroundColor: 'rgba(255, 255, 255, 0.55)',
            }}
          >
            <Sparkles
              className="mb-1.5 h-5 w-5"
              style={{ color: 'var(--besu-accent-blue)' }}
            />
            <p
              className="text-[13px] font-medium"
              style={{ color: 'var(--besu-text-primary)' }}
            >
              {view === 'today'
                ? 'All clear for today'
                : view === 'upcoming'
                  ? 'Nothing upcoming yet'
                  : 'No tasks yet'}
            </p>
            <p
              className="mt-0.5 text-[11.5px]"
              style={{ color: 'var(--besu-text-secondary)' }}
            >
              Try typing “Call plumber Friday 3pm !high”
            </p>
          </div>
        ) : (
          activeTasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              todayKey={todayKey}
              canReorder={canReorder}
              isDragging={draggingId === task.id}
              isDropTarget={dropTargetId === task.id}
              onToggleComplete={onToggleComplete}
              onEditTitle={onEditTitle}
              onTogglePriority={onTogglePriority}
              onToggleDueToday={onToggleDueToday}
              onDelete={onDeleteTask}
              onEditingChange={onEditingChange}
              onDragHandlePointerDown={handleDragHandlePointerDown}
              onKeyboardMove={handleKeyboardMove}
            />
          ))
        )}

        {completedTasks.length > 0 && (
          <div className="pt-2">
            <div className="flex items-center justify-between px-0.5 py-1">
              <button
                type="button"
                aria-expanded={completedOpen}
                onClick={() => setCompletedOpen((o) => !o)}
                className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-medium hover:underline"
                style={{ color: 'var(--besu-text-secondary)' }}
              >
                {completedOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                Completed ({completedTasks.length})
              </button>

              <button
                type="button"
                onClick={() =>
                  onClearCompleted(completedTasks.map((t) => t.id))
                }
                className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors hover:bg-[var(--besu-bg-hover)]"
                style={{ color: 'var(--besu-accent-blue)' }}
              >
                Clear Completed
              </button>
            </div>

            {completedOpen && (
              <div className="mt-1 space-y-1.5">
                {completedTasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    todayKey={todayKey}
                    onToggleComplete={onToggleComplete}
                    onEditTitle={onEditTitle}
                    onTogglePriority={onTogglePriority}
                    onToggleDueToday={onToggleDueToday}
                    onDelete={onDeleteTask}
                    onEditingChange={onEditingChange}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
