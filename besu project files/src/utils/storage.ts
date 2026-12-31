import type { BesuData } from '../types/besu';

export const CURRENT_DATA_VERSION = 1;

export function createEmptyData(): BesuData {
  return {
    version: CURRENT_DATA_VERSION,
    tasks: [],
    habits: [],
  };
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__)
  );
}

const LOCAL_STORAGE_FALLBACK_KEY = 'besu_tasks_fallback_v1';

export async function loadBesuData(): Promise<BesuData> {
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<BesuData>('load_tasks_data');
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_FALLBACK_KEY);
    if (!raw) return createEmptyData();
    const parsed = JSON.parse(raw) as BesuData;
    return {
      version: parsed.version || CURRENT_DATA_VERSION,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
    };
  } catch {
    return createEmptyData();
  }
}

export async function saveBesuData(data: BesuData): Promise<number> {
  const payload: BesuData = {
    version: CURRENT_DATA_VERSION,
    tasks: data.tasks,
    habits: data.habits,
  };

  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<number>('save_tasks_data', { data: payload });
  }

  try {
    window.localStorage.setItem(LOCAL_STORAGE_FALLBACK_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors in fallback mode
  }
  return payload.tasks.filter((t) => !t.completed).length;
}

export async function loadUiPrefs<T>(key: string, fallback: T): Promise<T> {
  if (!isTauriRuntime()) return fallback;
  try {
    const { load } = await import('@tauri-apps/plugin-store');
    const store = await load('besu-settings.json', { autoSave: true });
    const val = await store.get<T>(key);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

export async function saveUiPref<T>(key: string, value: T): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    const { load } = await import('@tauri-apps/plugin-store');
    const store = await load('besu-settings.json', { autoSave: true });
    await store.set(key, value);
    await store.save();
  } catch {
    // ignore non-fatal UI pref write failures
  }
}

export async function togglePanelWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('toggle_panel');
}

export async function hidePanelWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('hide_panel');
}

export async function setPanelHeight(height: number): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_panel_height', { height });
}

export async function startIconWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}

export async function getInitialPendingCount(): Promise<number> {
  if (!isTauriRuntime()) return 0;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<number>('get_pending_count');
}

export async function quitBesuApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('quit_app');
}

export async function openIconContextMenu(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('show_icon_menu');
}
