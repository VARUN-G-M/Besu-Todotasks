export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function getLocalTimestamp(date: Date = new Date()): string {
  return `${getLocalDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const next = new Date(y, m - 1, d + delta, 12, 0, 0, 0);
  return getLocalDateKey(next);
}

export function getDayOfWeek(dateKey: string): number {
  return parseLocalDateKey(dateKey).getDay();
}

export function formatHeaderDate(dateKey: string): string {
  const date = parseLocalDateKey(dateKey);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatHHMM(hours: number, minutes: number): string {
  return `${pad2(hours)}:${pad2(minutes)}`;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12} ${period}` : `${hour12}:${pad2(m)} ${period}`;
}

export function formatTaskDueLabel(
  dueDate: string | null,
  dueTime: string | null,
  todayKey: string,
): string | null {
  if (!dueDate && !dueTime) return null;

  let datePart = '';
  if (dueDate) {
    const tomorrowKey = addDays(todayKey, 1);
    const yesterdayKey = addDays(todayKey, -1);
    if (dueDate === todayKey) {
      datePart = 'Today';
    } else if (dueDate === tomorrowKey) {
      datePart = 'Tomorrow';
    } else if (dueDate === yesterdayKey) {
      datePart = 'Yesterday';
    } else {
      const d = parseLocalDateKey(dueDate);
      const todayYear = Number(todayKey.slice(0, 4));
      datePart = d.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        ...(d.getFullYear() !== todayYear ? { year: 'numeric' } : {}),
      });
    }
  }

  if (dueTime) {
    const timePart = formatTime12h(dueTime);
    return datePart ? `${datePart}, ${timePart}` : timePart;
  }

  return datePart;
}

export function msUntilNextMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    50,
  );
  return Math.max(100, nextMidnight.getTime() - now.getTime());
}
