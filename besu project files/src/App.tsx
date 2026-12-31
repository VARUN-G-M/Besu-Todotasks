import { useEffect, useRef, useState } from 'react';
import { FloatingIcon } from './components/FloatingIcon';
import { HabitsTab } from './components/HabitsTab';
import { PanelHeader } from './components/PanelHeader';
import { PlanTab } from './components/PlanTab';
import { TasksTab } from './components/TasksTab';
import { UndoToast } from './components/UndoToast';
import { useBesuData } from './hooks/useBesuData';
import { useNowMinute } from './hooks/useNowMinute';
import type { TabId } from './types/besu';
import {
  hidePanelWindow,
  isTauriRuntime,
  quitBesuApp,
  setPanelHeight,
} from './utils/storage';

function getWindowRole(): 'icon' | 'panel' {
  const params = new URLSearchParams(window.location.search);
  return params.get('window') === 'panel' ? 'panel' : 'icon';
}

function PanelApp() {
  const {
    data,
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
  } = useBesuData();

  const [activeTab, setActiveTab] = useState<TabId>('tasks');
  const [focusNonce, setFocusNonce] = useState(0);
  const [isEditingInline, setIsEditingInline] = useState(false);
  const [panelVisible, setPanelVisible] = useState(true);
  const cardRef = useRef<HTMLDivElement>(null);

  const nowMinutes = useNowMinute(activeTab === 'plan' && panelVisible);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlistenOpen: (() => void) | undefined;
    let unlistenQuickAdd: (() => void) | undefined;

    import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        unlistenOpen = await listen('besu://panel-opened', () => {
          setPanelVisible(true);
          setFocusNonce((n) => n + 1);
        });
        unlistenQuickAdd = await listen('besu://quick-add', () => {
          setPanelVisible(true);
          setActiveTab('tasks');
          setFocusNonce((n) => n + 1);
        });
      })
      .catch(() => {});

    const onFocus = () => setPanelVisible(true);
    window.addEventListener('focus', onFocus);

    return () => {
      window.removeEventListener('focus', onFocus);
      unlistenOpen?.();
      unlistenQuickAdd?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isEditingInline && !e.defaultPrevented) {
        e.preventDefault();
        setPanelVisible(false);
        void hidePanelWindow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditingInline]);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !isTauriRuntime()) return;

    const updateHeight = () => {
      if (activeTab === 'plan') {
        void setPanelHeight(520);
        return;
      }
      const measured = Math.ceil(el.scrollHeight + 12);
      const clamped = Math.max(260, Math.min(520, measured));
      void setPanelHeight(clamped);
    };

    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTab, data.tasks.length, data.habits.length, undoItem]);

  return (
    <div className="flex h-full w-full items-stretch justify-center p-[6px]">
      <div
        ref={cardRef}
        className="besu-panel-enter flex max-h-[508px] w-full flex-col overflow-hidden rounded-[16px] border"
        style={{
          backgroundColor: 'var(--besu-bg-panel-translucent)',
          borderColor: 'var(--besu-border)',
          boxShadow: 'var(--besu-shadow-panel)',
          color: 'var(--besu-text-primary)',
        }}
      >
        <PanelHeader
          todayKey={todayKey}
          pendingCount={pendingCount}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setIsEditingInline(false);
            setActiveTab(tab);
            if (tab === 'tasks') setFocusNonce((n) => n + 1);
          }}
          onCollapse={() => {
            setPanelVisible(false);
            void hidePanelWindow();
          }}
          onQuit={() => {
            void quitBesuApp();
          }}
        />

        <main className="flex min-h-0 flex-1 flex-col">
          {activeTab === 'tasks' && (
            <TasksTab
              tasks={data.tasks}
              todayKey={todayKey}
              focusNonce={focusNonce}
              onAddTask={addTask}
              onToggleComplete={toggleTaskCompleted}
              onEditTitle={(id, title) => updateTask(id, { title })}
              onTogglePriority={toggleTaskPriority}
              onToggleDueToday={toggleTaskDueToday}
              onDeleteTask={deleteTask}
              onClearCompleted={clearCompletedTasks}
              onReorderTasks={reorderTasks}
              onEditingChange={setIsEditingInline}
            />
          )}

          {activeTab === 'habits' && (
            <HabitsTab
              habits={data.habits}
              todayKey={todayKey}
              onAddHabit={addHabit}
              onUpdateHabit={updateHabit}
              onToggleHabitDate={toggleHabitDate}
              onDeleteHabit={deleteHabit}
              onReorderHabits={reorderHabits}
              onEditingChange={setIsEditingInline}
            />
          )}

          {activeTab === 'plan' && (
            <PlanTab
              tasks={data.tasks}
              todayKey={todayKey}
              nowMinutes={nowMinutes}
              onUpdateTask={updateTask}
              onToggleComplete={toggleTaskCompleted}
            />
          )}
        </main>

        <UndoToast
          item={undoItem}
          onUndo={triggerUndo}
          onDismiss={dismissUndo}
        />
      </div>
    </div>
  );
}

export function App() {
  const role = getWindowRole();
  return role === 'icon' ? <FloatingIcon /> : <PanelApp />;
}

export default App;
