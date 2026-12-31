import { useEffect, useRef, useState } from 'react';
import besuLogo from '../assets/besu-logo.png';
import {
  getInitialPendingCount,
  isTauriRuntime,
  openIconContextMenu,
  startIconWindowDrag,
  togglePanelWindow,
} from '../utils/storage';
import { DragClickTracker } from '../utils/windowPosition';

export function FloatingIcon() {
  const [pendingCount, setPendingCount] = useState(0);
  const [isPressed, setIsPressed] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [breatheAtLaunch, setBreatheAtLaunch] = useState(true);
  const trackerRef = useRef(new DragClickTracker(5));

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let mounted = true;

    getInitialPendingCount()
      .then((count) => {
        if (mounted) setPendingCount(count);
      })
      .catch(() => {});

    if (isTauriRuntime()) {
      import('@tauri-apps/api/event')
        .then(({ listen }) =>
          listen<number>('besu://pending-count', (event) => {
            if (mounted && typeof event.payload === 'number') {
              setPendingCount(event.payload);
            }
          }),
        )
        .then((fn) => {
          unlisten = fn;
        })
        .catch(() => {});
    }

    const breatheTimer = window.setTimeout(() => {
      if (mounted) setBreatheAtLaunch(false);
    }, 2600);

    return () => {
      mounted = false;
      window.clearTimeout(breatheTimer);
      unlisten?.();
    };
  }, []);

  const badgeLabel =
    pendingCount <= 0 ? null : pendingCount > 99 ? '99+' : String(pendingCount);

  const scale = isPressed ? 0.94 : isHovered ? 1.08 : 1;

  const getPointerCoords = (e: React.PointerEvent<HTMLButtonElement>) => ({
    x: e.screenX || e.clientX,
    y: e.screenY || e.clientY,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    setIsPressed(true);
    trackerRef.current.pointerDown(getPointerCoords(e));
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported in test env
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const outcome = trackerRef.current.pointerMove(getPointerCoords(e));
    if (outcome === 'start_drag') {
      setIsPressed(false);
      setIsHovered(false);
      try {
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      void startIconWindowDrag();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    setIsPressed(false);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    const outcome = trackerRef.current.pointerUp();
    if (outcome === 'click') {
      void togglePanelWindow();
    }
  };

  const handlePointerCancel = () => {
    setIsPressed(false);
    trackerRef.current.cancel();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void togglePanelWindow();
    }
  };

  return (
    <div className="flex h-[72px] w-[72px] items-center justify-center bg-transparent">
      <button
        type="button"
        aria-label="Besu — Tasks"
        title="Besu — Tasks"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onPointerEnter={() => setIsHovered(true)}
        onPointerLeave={() => {
          setIsHovered(false);
          setIsPressed(false);
        }}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) => {
          e.preventDefault();
          void openIconContextMenu();
        }}
        className={`relative flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-[15px] border-0 bg-transparent p-0 focus:outline-none ${
          breatheAtLaunch ? 'besu-icon-breathe' : ''
        }`}
        style={{
          transform: `scale(${scale})`,
          boxShadow: isHovered
            ? 'var(--besu-shadow-icon-hover)'
            : 'var(--besu-shadow-icon)',
          transition:
            'transform var(--besu-transition-fast), box-shadow var(--besu-transition-fast)',
        }}
      >
        <img
          src={besuLogo}
          alt="Besu"
          draggable={false}
          className="h-[56px] w-[56px] rounded-[15px] object-cover pointer-events-none"
        />

        {badgeLabel !== null && (
          <span
            aria-label={`${pendingCount} pending tasks`}
            className="pointer-events-none absolute -top-1 -right-1 flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-[1px] text-[10px] font-bold leading-[14px] shadow-sm ring-2 ring-white"
            style={{
              backgroundColor: 'var(--besu-accent-yellow)',
              color: 'var(--besu-text-primary)',
            }}
          >
            {badgeLabel}
          </span>
        )}
      </button>
    </div>
  );
}
