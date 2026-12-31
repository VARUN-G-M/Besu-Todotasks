import { describe, expect, it } from 'vitest';
import {
  DragClickTracker,
  computePanelPlacement,
} from '../src/utils/windowPosition';

describe('icon drag-vs-click threshold (>5px)', () => {
  it('treats movement <= 5px as a click that toggles panel', () => {
    const tracker = new DragClickTracker(5);
    tracker.pointerDown({ x: 100, y: 100 });
    expect(tracker.pointerMove({ x: 103, y: 104 })).toBe('none');
    expect(tracker.pointerUp()).toBe('click');
  });

  it('starts drag over 5px and never toggles panel on pointerUp', () => {
    const tracker = new DragClickTracker(5);
    tracker.pointerDown({ x: 100, y: 100 });
    expect(tracker.pointerMove({ x: 106, y: 100 })).toBe('start_drag');
    expect(tracker.dragging).toBe(true);
    expect(tracker.pointerUp()).toBe('none');
  });
});

describe('panel flip and clamp placement', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1032 };
  const panelSize = { width: 360, height: 520 };

  it('places panel to the left of bottom-right icon and clamps above taskbar', () => {
    const pos = computePanelPlacement(
      { x: 1824, y: 936, width: 72, height: 72 },
      panelSize,
      workArea,
    );
    expect(pos.side).toBe('left');
    expect(pos.x).toBe(1824 - 10 - 360);
    expect(pos.y).toBe(1008 - 520);
    expect(pos.y + panelSize.height).toBeLessThanOrEqual(workArea.height);
  });

  it('flips panel to the right when icon is near left edge', () => {
    const pos = computePanelPlacement(
      { x: 24, y: 200, width: 72, height: 72 },
      panelSize,
      workArea,
    );
    expect(pos.side).toBe('right');
    expect(pos.x).toBe(24 + 72 + 10);
    expect(pos.y).toBe(200);
  });

  it('clamps cleanly inside small monitors so it is never cut off', () => {
    const small = { x: 0, y: 0, width: 400, height: 540 };
    const pos = computePanelPlacement(
      { x: 300, y: 460, width: 72, height: 72 },
      panelSize,
      small,
    );
    expect(pos.x).toBeGreaterThanOrEqual(0);
    expect(pos.x + panelSize.width).toBeLessThanOrEqual(small.width);
    expect(pos.y).toBeGreaterThanOrEqual(0);
    expect(pos.y + panelSize.height).toBeLessThanOrEqual(small.height);
  });
});
