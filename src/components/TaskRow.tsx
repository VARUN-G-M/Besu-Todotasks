import { useEffect, useRef, useState } from 'react';
import { Calendar, Check, Flag, GripVertical, X } from 'lucide-react';
import type { Task } from '../types/besu';
import { formatTaskDueLabel } from '../utils/dates';

interface TaskRowProps {
  task: Task;
  todayKey: string;
  canReorder?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onToggleComplete: (id: string) => void;
  onEditTitle: (id: string, nextTitle: string) => void;
  onTogglePriority: (id: string) => void;
  onToggleDueToday: (id: string) => void;
  onDelete: (id: string) => void;
  onEditingChange: (editing: boolean) => void;
  onDragHandlePointerDown?: (
    e: React.PointerEvent<HTMLButtonElement>,
    taskId: string,
  ) => void;
  onKeyboardMove?: (taskId: string, direction: -1 | 1) => void;
}

export function TaskRow({
  task,
  todayKey,
  canReorder = false,
  isDragging = false,
  isDropTarget = false,
  onToggleComplete,
  onEditTitle,
  onTogglePriority,
  onToggleDueToday,
  onDelete,
  onEditingChange,
  onDragHandlePointerDown,
  onKeyboardMove,
}: TaskRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(task.title);
  const [justChecked, setJustChecked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftTitle(task.title);
  }, [task.title]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const startEdit = () => {
    setDraftTitle(task.title);
    setIsEditing(true);
    onEditingChange(true);
  };

  const cancelEdit = () => {
    setDraftTitle(task.title);
    setIsEditing(false);
    onEditingChange(false);
  };

  const commitEdit = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== task.title) {
      onEditTitle(task.id, trimmed);
    }
    setIsEditing(false);
    onEditingChange(false);
  };

  const isOverdue =
    !task.completed && task.dueDate !== null && task.dueDate < todayKey;
  const isDueToday = task.dueDate === todayKey;
  const dueLabel = formatTaskDueLabel(task.dueDate, task.dueTime, todayKey);

  return (
    <div
      data-task-row-id={task.id}
      className={`group relative flex items-start gap-2 rounded-[10px] border px-2.5 py-2 transition-all ${
        isDragging ? 'opacity-50 scale-[0.99]' : ''
      } ${isDropTarget ? 'ring-2 ring-[var(--besu-accent-blue)]' : ''}`}
      style={{
        backgroundColor: 'var(--besu-bg-card)',
        borderColor: isOverdue ? '#FDE68A' : 'var(--besu-border)',
        boxShadow: 'var(--besu-shadow-card)',
        transitionDuration: '150ms',
      }}
    >
      {canReorder && !task.completed && (
        <button
          type="button"
          aria-label={`Reorder ${task.title}`}
          title="Drag to reorder (or Alt+Up/Down)"
          onPointerDown={(e) => onDragHandlePointerDown?.(e, task.id)}
          onKeyDown={(e) => {
            if (e.altKey && e.key === 'ArrowUp') {
              e.preventDefault();
              onKeyboardMove?.(task.id, -1);
            } else if (e.altKey && e.key === 'ArrowDown') {
              e.preventDefault();
              onKeyboardMove?.(task.id, 1);
            }
          }}
          className="mt-0.5 flex h-5 w-4 shrink-0 cursor-grab items-center justify-center rounded text-slate-300 opacity-0 transition-opacity hover:text-[var(--besu-text-secondary)] group-hover:opacity-100 focus:opacity-100 active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        role="checkbox"
        aria-checked={task.completed}
        aria-label={
          task.completed
            ? `Mark "${task.title}" incomplete`
            : `Mark "${task.title}" complete`
        }
        onClick={() => {
          if (!task.completed) {
            setJustChecked(true);
            window.setTimeout(() => setJustChecked(false), 240);
          }
          onToggleComplete(task.id);
        }}
        className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition-colors ${
          justChecked ? 'besu-check-pop' : ''
        }`}
        style={{
          borderColor: task.completed
            ? 'var(--besu-accent-blue)'
            : '#CBD5E1',
          backgroundColor: task.completed
            ? 'var(--besu-accent-blue)'
            : 'var(--besu-bg-card)',
          color: '#FFFFFF',
          transitionDuration: '150ms',
        }}
      >
        {task.completed && <Check className="h-3 w-3 stroke-[3]" />}
      </button>

      <div className="min-w-0 flex-1">
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={draftTitle}
            aria-label="Edit task title"
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                commitEdit();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                cancelEdit();
              }
            }}
            onBlur={commitEdit}
            className="w-full rounded border px-1.5 py-0.5 text-[13px] font-medium focus:outline-none"
            style={{
              borderColor: 'var(--besu-accent-blue)',
              color: 'var(--besu-text-primary)',
              backgroundColor: 'var(--besu-bg-card)',
            }}
          />
        ) : (
          <div
            onDoubleClick={startEdit}
            title="Double-click to edit"
            className="cursor-text text-[13px] leading-[1.35] font-medium break-words"
            style={{ color: 'var(--besu-text-primary)' }}
          >
            <span className={task.completed ? 'besu-strike-text' : ''}>
              {task.title}
            </span>
          </div>
        )}

        {(dueLabel || task.priority === 'high') && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {dueLabel && (
              <span
                className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10.5px] font-medium"
                style={{
                  backgroundColor: isOverdue
                    ? 'var(--besu-bg-callout)'
                    : isDueToday
                      ? 'var(--besu-bg-hover)'
                      : '#F1F5F9',
                  color: isOverdue
                    ? '#92400E'
                    : isDueToday
                      ? 'var(--besu-accent-blue)'
                      : 'var(--besu-text-secondary)',
                }}
              >
                {isOverdue ? `Overdue · ${dueLabel}` : dueLabel}
              </span>
            )}
            {task.priority === 'high' && (
              <span
                className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--besu-accent-yellow)',
                  color: 'var(--besu-text-primary)',
                }}
              >
                High
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {!task.completed && (
          <>
            <button
              type="button"
              onClick={() => onTogglePriority(task.id)}
              aria-label={
                task.priority === 'high'
                  ? 'Set normal priority'
                  : 'Set high priority'
              }
              title={
                task.priority === 'high'
                  ? 'Priority: High (click for Normal)'
                  : 'Set High priority'
              }
              className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md transition-opacity hover:bg-[var(--besu-bg-hover)] ${
                task.priority === 'high'
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`}
              style={{
                color:
                  task.priority === 'high'
                    ? 'var(--besu-accent-orange)'
                    : 'var(--besu-text-secondary)',
              }}
            >
              <Flag className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onToggleDueToday(task.id)}
              aria-label={
                isDueToday ? 'Clear due today' : 'Schedule for today'
              }
              title={isDueToday ? 'Due today (click to clear)' : 'Move to Today'}
              className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md transition-opacity hover:bg-[var(--besu-bg-hover)] ${
                isDueToday
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`}
              style={{
                color: isDueToday
                  ? 'var(--besu-accent-blue)'
                  : 'var(--besu-text-secondary)',
              }}
            >
              <Calendar className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onDelete(task.id)}
          aria-label={`Delete "${task.title}"`}
          title="Delete task"
          className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-[var(--besu-text-secondary)] opacity-0 transition-opacity hover:bg-[var(--besu-danger-bg)] hover:text-[var(--besu-danger)] group-hover:opacity-100 focus:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
