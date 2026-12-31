import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Check, GripVertical, X } from 'lucide-react';
import type { Task } from '../types/besu';
import { formatTime12h } from '../utils/dates';
import {
  SLOT_MINUTES,
  computeTimelineBounds,
  formatSlotLabel,
  layoutTimelineBlocks,
  minutesToHHMM,
  snapMinutes,
} from '../utils/timeline';

const SLOT_HEIGHT_PX = 28;

interface PlanTabProps {
  tasks: Task[];
  todayKey: string;
  nowMinutes: number;
  onUpdateTask: (id: string, patch: Partial<Omit<Task, 'id'>>) => void;
  onToggleComplete: (id: string) => void;
}

type DragInteraction =
  | {
      kind: 'schedule_tray';
      taskId: string;
      hoverSlotMin: number | null;
    }
  | {
      kind: 'move_block';
      taskId: string;
      originStartMin: number;
      startClientY: number;
      currentStartMin: number;
      durationMinutes: number;
    }
  | {
      kind: 'resize_block';
      taskId: string;
      originDuration: number;
      startClientY: number;
      currentDuration: number;
      startMin: number;
    };

export function PlanTab({
  tasks,
  todayKey,
  nowMinutes,
  onUpdateTask,
  onToggleComplete,
}: PlanTabProps) {
  const [interaction, setInteraction] = useState<DragInteraction | null>(null);
  const interactionRef = useRef<DragInteraction | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const todayTimedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.dueDate === todayKey && t.dueTime !== null && !t.completed,
      ),
    [tasks, todayKey],
  );

  const allTodayTimedTasks = useMemo(
    () => tasks.filter((t) => t.dueDate === todayKey && t.dueTime !== null),
    [tasks, todayKey],
  );

  const unscheduledTodayTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) =>
            !t.completed &&
            t.dueTime === null &&
            (t.dueDate === null || t.dueDate <= todayKey),
        )
        .sort((a, b) => a.order - b.order),
    [tasks, todayKey],
  );

  const bounds = useMemo(
    () => computeTimelineBounds(allTodayTimedTasks),
    [allTodayTimedTasks],
  );

  const blocks = useMemo(
    () => layoutTimelineBlocks(allTodayTimedTasks),
    [allTodayTimedTasks],
  );

  const totalSlots = bounds.slots.length;
  const totalHeightPx = totalSlots * SLOT_HEIGHT_PX;

  const pixelsToMinutesDelta = (dy: number) =>
    (dy / SLOT_HEIGHT_PX) * SLOT_MINUTES;

  useEffect(() => {
    const container = timelineRef.current;
    if (!container) return;
    const targetMin =
      todayTimedTasks.length > 0
        ? Math.min(
            nowMinutes,
            ...todayTimedTasks.map((t) => {
              const [h, m] = (t.dueTime ?? '09:00').split(':').map(Number);
              return h * 60 + m;
            }),
          )
        : nowMinutes;
    const offsetPx =
      ((Math.max(bounds.startMin, targetMin - 60) - bounds.startMin) /
        SLOT_MINUTES) *
      SLOT_HEIGHT_PX;
    container.scrollTop = Math.max(0, offsetPx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!interaction) return;

    const handleMove = (e: PointerEvent) => {
      const curr = interactionRef.current;
      if (!curr) return;

      if (curr.kind === 'schedule_tray') {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const slotEl = el?.closest('[data-slot-min]') as HTMLElement | null;
        const slotMin = slotEl ? Number(slotEl.dataset.slotMin) : null;
        const next: DragInteraction = { ...curr, hoverSlotMin: slotMin };
        interactionRef.current = next;
        setInteraction(next);
      } else if (curr.kind === 'move_block') {
        const deltaMin = snapMinutes(
          pixelsToMinutesDelta(e.clientY - curr.startClientY),
          SLOT_MINUTES,
        );
        const maxStart = Math.max(0, 24 * 60 - curr.durationMinutes);
        const nextStart = Math.max(
          0,
          Math.min(maxStart, curr.originStartMin + deltaMin),
        );
        const next: DragInteraction = { ...curr, currentStartMin: nextStart };
        interactionRef.current = next;
        setInteraction(next);
      } else if (curr.kind === 'resize_block') {
        const deltaMin = snapMinutes(
          pixelsToMinutesDelta(e.clientY - curr.startClientY),
          SLOT_MINUTES,
        );
        const maxDur = 24 * 60 - curr.startMin;
        const nextDur = Math.max(
          SLOT_MINUTES,
          Math.min(maxDur, curr.originDuration + deltaMin),
        );
        const next: DragInteraction = { ...curr, currentDuration: nextDur };
        interactionRef.current = next;
        setInteraction(next);
      }
    };

    const handleUp = () => {
      const curr = interactionRef.current;
      if (curr) {
        if (curr.kind === 'schedule_tray' && curr.hoverSlotMin !== null) {
          onUpdateTask(curr.taskId, {
            dueDate: todayKey,
            dueTime: minutesToHHMM(curr.hoverSlotMin),
            durationMinutes: 30,
          });
        } else if (
          curr.kind === 'move_block' &&
          curr.currentStartMin !== curr.originStartMin
        ) {
          onUpdateTask(curr.taskId, {
            dueDate: todayKey,
            dueTime: minutesToHHMM(curr.currentStartMin),
          });
        } else if (
          curr.kind === 'resize_block' &&
          curr.currentDuration !== curr.originDuration
        ) {
          onUpdateTask(curr.taskId, {
            durationMinutes: curr.currentDuration,
          });
        }
      }
      interactionRef.current = null;
      setInteraction(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [interaction !== null, todayKey, onUpdateTask]);

  const startTrayDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    taskId: string,
  ) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const next: DragInteraction = {
      kind: 'schedule_tray',
      taskId,
      hoverSlotMin: null,
    };
    interactionRef.current = next;
    setInteraction(next);
  };

  const nowOffsetPx =
    nowMinutes >= bounds.startMin && nowMinutes <= bounds.endMin
      ? ((nowMinutes - bounds.startMin) / SLOT_MINUTES) * SLOT_HEIGHT_PX
      : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="shrink-0 border-b px-3 py-2"
        style={{ borderColor: 'var(--besu-border)' }}
      >
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[11px] font-semibold tracking-wide uppercase"
            style={{ color: 'var(--besu-text-secondary)' }}
          >
            Drag onto timeline
          </span>
          <span
            className="text-[11px]"
            style={{ color: 'var(--besu-text-secondary)' }}
          >
            {unscheduledTodayTasks.length} unscheduled
          </span>
        </div>

        {unscheduledTodayTasks.length === 0 ? (
          <p
            className="flex items-center gap-1.5 py-0.5 text-[11.5px]"
            style={{ color: 'var(--besu-text-secondary)' }}
          >
            <CalendarClock className="h-3.5 w-3.5 text-[var(--besu-accent-blue)]" />
            All today tasks are scheduled on your timeline.
          </p>
        ) : (
          <div className="besu-scroll flex max-h-[68px] flex-wrap gap-1.5 overflow-y-auto">
            {unscheduledTodayTasks.map((task) => {
              const isDraggingThis =
                interaction?.kind === 'schedule_tray' &&
                interaction.taskId === task.id;
              return (
                <div
                  key={task.id}
                  onPointerDown={(e) => startTrayDrag(e, task.id)}
                  title="Drag onto a 30-minute time slot"
                  className={`inline-flex max-w-[160px] cursor-grab items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-medium transition-colors hover:bg-[var(--besu-bg-hover)] active:cursor-grabbing ${
                    isDraggingThis ? 'opacity-50' : ''
                  }`}
                  style={{
                    backgroundColor: 'var(--besu-bg-card)',
                    borderColor: 'var(--besu-border)',
                    color: 'var(--besu-text-primary)',
                  }}
                >
                  <GripVertical className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate">{task.title}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        ref={timelineRef}
        className="besu-scroll relative min-h-0 flex-1 overflow-y-auto px-3 py-2"
      >
        <div
          className="relative select-none"
          style={{ height: `${totalHeightPx}px` }}
        >
          {bounds.slots.map((slotMin, idx) => {
            const isHour = slotMin % 60 === 0;
            const isDropHover =
              interaction?.kind === 'schedule_tray' &&
              interaction.hoverSlotMin === slotMin;
            return (
              <div
                key={slotMin}
                data-slot-min={slotMin}
                className="relative flex items-start"
                style={{
                  height: `${SLOT_HEIGHT_PX}px`,
                }}
              >
                <span
                  className="-mt-1.5 w-[44px] shrink-0 pr-2 text-right text-[10px] font-medium"
                  style={{
                    color: isHour
                      ? 'var(--besu-text-secondary)'
                      : 'transparent',
                  }}
                >
                  {formatSlotLabel(slotMin)}
                </span>
                <div
                  className="h-full flex-1 border-t transition-colors"
                  style={{
                    borderColor: isHour
                      ? 'var(--besu-border)'
                      : 'rgba(226, 232, 240, 0.45)',
                    borderTopStyle: isHour ? 'solid' : 'dashed',
                    backgroundColor: isDropHover
                      ? 'var(--besu-bg-hover)'
                      : idx % 2 === 0
                        ? 'transparent'
                        : 'rgba(248, 250, 252, 0.5)',
                  }}
                />
              </div>
            );
          })}

          <div
            className="absolute right-0 left-[44px] border-t"
            style={{
              top: `${totalHeightPx}px`,
              borderColor: 'var(--besu-border)',
            }}
          />

          {nowOffsetPx !== null && (
            <div
              aria-label="Current time"
              className="pointer-events-none absolute right-0 left-[40px] z-20 flex items-center"
              style={{ top: `${nowOffsetPx}px`, transform: 'translateY(-50%)' }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--besu-accent-orange)' }}
              />
              <div
                className="h-[1.5px] flex-1"
                style={{ backgroundColor: 'var(--besu-accent-orange)' }}
              />
            </div>
          )}

          <div className="pointer-events-none absolute top-0 right-0 bottom-0 left-[46px]">
            {blocks.map((block) => {
              const isMoving =
                interaction?.kind === 'move_block' &&
                interaction.taskId === block.task.id;
              const isResizing =
                interaction?.kind === 'resize_block' &&
                interaction.taskId === block.task.id;

              const effectiveStart = isMoving
                ? interaction.currentStartMin
                : block.startMin;
              const effectiveDuration = isResizing
                ? interaction.currentDuration
                : block.durationMinutes;

              const topPx =
                ((effectiveStart - bounds.startMin) / SLOT_MINUTES) *
                SLOT_HEIGHT_PX;
              const heightPx = Math.max(
                SLOT_HEIGHT_PX - 2,
                (effectiveDuration / SLOT_MINUTES) * SLOT_HEIGHT_PX - 2,
              );

              const widthPct = 100 / block.totalColumns;
              const leftPct = block.column * widthPct;
              const timeStr = formatTime12h(minutesToHHMM(effectiveStart));

              return (
                <div
                  key={block.task.id}
                  data-plan-block-id={block.task.id}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    const target = e.target as HTMLElement;
                    if (target.closest('button') || target.dataset.resizeHandle) {
                      return;
                    }
                    e.preventDefault();
                    const next: DragInteraction = {
                      kind: 'move_block',
                      taskId: block.task.id,
                      originStartMin: block.startMin,
                      startClientY: e.clientY,
                      currentStartMin: block.startMin,
                      durationMinutes: block.durationMinutes,
                    };
                    interactionRef.current = next;
                    setInteraction(next);
                  }}
                  className={`pointer-events-auto group absolute flex flex-col justify-between overflow-hidden rounded-lg border px-1.5 py-0.5 shadow-xs ${
                    isMoving || isResizing ? 'z-30 shadow-md' : 'z-10'
                  } cursor-grab active:cursor-grabbing`}
                  style={{
                    top: `${topPx + 1}px`,
                    height: `${heightPx}px`,
                    left: `calc(${leftPct}% + 1px)`,
                    width: `calc(${widthPct}% - 2px)`,
                    backgroundColor: block.task.completed
                      ? '#F1F5F9'
                      : block.task.priority === 'high'
                        ? 'var(--besu-bg-callout)'
                        : 'var(--besu-bg-hover)',
                    borderColor: block.task.completed
                      ? 'var(--besu-border)'
                      : block.task.priority === 'high'
                        ? '#F59E0B'
                        : '#93C5FD',
                    borderLeftWidth: '3px',
                    borderLeftColor: block.task.completed
                      ? '#94A3B8'
                      : block.task.priority === 'high'
                        ? 'var(--besu-accent-orange)'
                        : 'var(--besu-accent-blue)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Toggle ${block.task.title}`}
                        onClick={() => onToggleComplete(block.task.id)}
                        className="flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded border bg-white"
                        style={{
                          borderColor: block.task.completed
                            ? 'var(--besu-accent-blue)'
                            : '#94A3B8',
                          backgroundColor: block.task.completed
                            ? 'var(--besu-accent-blue)'
                            : '#FFFFFF',
                          color: '#FFFFFF',
                        }}
                      >
                        {block.task.completed && (
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        )}
                      </button>
                      <span
                        className={`truncate text-[11px] font-semibold ${
                          block.task.completed ? 'line-through opacity-60' : ''
                        }`}
                        style={{ color: 'var(--besu-text-primary)' }}
                      >
                        {block.task.title}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className="text-[9.5px] font-medium"
                        style={{ color: 'var(--besu-text-secondary)' }}
                      >
                        {timeStr}
                      </span>
                      <button
                        type="button"
                        aria-label={`Unschedule ${block.task.title}`}
                        title="Unschedule (keeps task)"
                        onClick={() =>
                          onUpdateTask(block.task.id, {
                            dueTime: null,
                            durationMinutes: null,
                          })
                        }
                        className="flex h-4 w-4 cursor-pointer items-center justify-center rounded text-[var(--besu-text-secondary)] opacity-0 transition-opacity hover:bg-black/10 group-hover:opacity-100 focus:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  </div>

                  <div
                    data-resize-handle="true"
                    title="Drag to resize duration"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      const next: DragInteraction = {
                        kind: 'resize_block',
                        taskId: block.task.id,
                        originDuration: block.durationMinutes,
                        startClientY: e.clientY,
                        currentDuration: block.durationMinutes,
                        startMin: block.startMin,
                      };
                      interactionRef.current = next;
                      setInteraction(next);
                    }}
                    className="h-1.5 w-full shrink-0 cursor-ns-resize rounded-b opacity-0 transition-opacity group-hover:opacity-100"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
