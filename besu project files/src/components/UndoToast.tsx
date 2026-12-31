import { RotateCcw, X } from 'lucide-react';
import type { UndoItem } from '../types/besu';

interface UndoToastProps {
  item: UndoItem | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoToast({ item, onUndo, onDismiss }: UndoToastProps) {
  if (!item) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-3 mb-2.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 shadow-sm"
      style={{
        backgroundColor: 'var(--besu-bg-callout)',
        borderColor: '#FDE68A',
        color: 'var(--besu-text-primary)',
      }}
    >
      <span className="truncate text-[12px] font-medium">{item.label}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-semibold transition-colors hover:opacity-90"
          style={{
            backgroundColor: 'var(--besu-accent-yellow)',
            color: 'var(--besu-text-primary)',
          }}
        >
          <RotateCcw className="h-3 w-3" />
          Undo
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="cursor-pointer rounded p-0.5 text-[var(--besu-text-secondary)] hover:bg-black/5"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
