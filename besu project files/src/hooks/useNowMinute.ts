import { useEffect, useState } from 'react';

function currentMinuteOfDay(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function useNowMinute(enabled: boolean): number {
  const [nowMinutes, setNowMinutes] = useState(currentMinuteOfDay);

  useEffect(() => {
    if (!enabled) return;

    let timeoutId: number | null = null;
    let intervalId: number | null = null;

    const sync = () => setNowMinutes(currentMinuteOfDay());
    sync();

    const msToNextMinute = 60_000 - (Date.now() % 60_000) + 25;
    timeoutId = window.setTimeout(() => {
      sync();
      intervalId = window.setInterval(sync, 60_000);
    }, msToNextMinute);

    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [enabled]);

  return nowMinutes;
}
