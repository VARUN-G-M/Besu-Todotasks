import { ChevronDown, Power } from 'lucide-react';
import type { TabId } from '../types/besu';
import { formatHeaderDate } from '../utils/dates';

interface PanelHeaderProps {
  todayKey: string;
  pendingCount: number;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onCollapse: () => void;
  onQuit: () => void;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'tasks', label: 'Tasks' },
  { id: 'habits', label: 'Habits' },
  { id: 'plan', label: 'Plan' },
];

export function PanelHeader({
  todayKey,
  pendingCount,
  activeTab,
  onSelectTab,
  onCollapse,
  onQuit,
}: PanelHeaderProps) {
  return (
    <header
      className="shrink-0 border-b px-4 pt-3 pb-2"
      style={{ borderColor: 'var(--besu-border)' }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1
            className="text-[15px] font-semibold tracking-tight"
            style={{ color: 'var(--besu-text-primary)' }}
          >
            {formatHeaderDate(todayKey)}
          </h1>
          <span
            className="rounded-full border px-2 py-0.5 text-[11px] font-medium"
            style={{
              backgroundColor:
                pendingCount > 0 ? 'var(--besu-bg-hover)' : 'var(--besu-bg-card)',
              borderColor: 'var(--besu-border)',
              color:
                pendingCount > 0
                  ? 'var(--besu-accent-blue)'
                  : 'var(--besu-text-secondary)',
            }}
          >
            {pendingCount} pending
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse panel"
            title="Hide panel (Esc)"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border transition-colors hover:bg-[var(--besu-bg-hover)]"
            style={{
              borderColor: 'transparent',
              color: 'var(--besu-text-secondary)',
              transitionDuration: '150ms',
            }}
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onQuit}
            aria-label="Quit Besu"
            title="Quit Besu (stop app)"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border text-[var(--besu-text-secondary)] transition-colors hover:bg-[var(--besu-danger-bg)] hover:text-[var(--besu-danger)]"
            style={{
              borderColor: 'transparent',
              transitionDuration: '150ms',
            }}
          >
            <Power className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <nav
        aria-label="Besu sections"
        role="tablist"
        className="mt-2.5 flex gap-1 rounded-xl p-0.5"
        style={{ backgroundColor: '#EFF3F9' }}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => {
                const idx = TABS.findIndex((t) => t.id === tab.id);
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  onSelectTab(TABS[(idx + 1) % TABS.length].id);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  onSelectTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
                }
              }}
              className="flex-1 cursor-pointer rounded-[9px] py-1.5 text-[12.5px] font-medium transition-all"
              style={{
                backgroundColor: isActive ? 'var(--besu-bg-card)' : 'transparent',
                color: isActive
                  ? 'var(--besu-accent-blue)'
                  : 'var(--besu-text-secondary)',
                boxShadow: isActive ? '0 1px 3px rgba(20, 25, 35, 0.08)' : 'none',
                transitionDuration: '150ms',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
