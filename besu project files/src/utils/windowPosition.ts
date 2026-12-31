export interface ScreenPoint {
  x: number;
  y: number;
}

export type DragClickOutcome = 'none' | 'start_drag' | 'click';

export class DragClickTracker {
  private readonly thresholdPx: number;
  private isDown = false;
  private isDragging = false;
  private startPoint: ScreenPoint = { x: 0, y: 0 };

  constructor(thresholdPx: number = 5) {
    this.thresholdPx = thresholdPx;
  }

  pointerDown(point: ScreenPoint): void {
    this.isDown = true;
    this.isDragging = false;
    this.startPoint = point;
  }

  pointerMove(point: ScreenPoint): DragClickOutcome {
    if (!this.isDown || this.isDragging) return 'none';
    const dist = Math.hypot(
      point.x - this.startPoint.x,
      point.y - this.startPoint.y,
    );
    if (dist > this.thresholdPx) {
      this.isDragging = true;
      this.isDown = false;
      return 'start_drag';
    }
    return 'none';
  }

  pointerUp(): DragClickOutcome {
    const wasClick = this.isDown && !this.isDragging;
    this.isDown = false;
    return wasClick ? 'click' : 'none';
  }

  cancel(): void {
    this.isDown = false;
  }

  get dragging(): boolean {
    return this.isDragging;
  }
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

export function computePanelPlacement(
  iconRect: Rect,
  panelSize: Size,
  workArea: Rect,
  gap: number = 10,
): { x: number; y: number; side: 'left' | 'right' } {
  const spaceLeft = iconRect.x - workArea.x;
  const spaceRight =
    workArea.x + workArea.width - (iconRect.x + iconRect.width);

  let side: 'left' | 'right';
  let rawX: number;

  if (spaceLeft >= panelSize.width + gap) {
    side = 'left';
    rawX = iconRect.x - gap - panelSize.width;
  } else if (spaceRight >= panelSize.width + gap) {
    side = 'right';
    rawX = iconRect.x + iconRect.width + gap;
  } else if (spaceLeft >= spaceRight) {
    side = 'left';
    rawX = iconRect.x - gap - panelSize.width;
  } else {
    side = 'right';
    rawX = iconRect.x + iconRect.width + gap;
  }

  const maxX = Math.max(workArea.x, workArea.x + workArea.width - panelSize.width);
  const clampedX = Math.min(Math.max(rawX, workArea.x), maxX);

  const iconCenterY = iconRect.y + iconRect.height / 2;
  const workCenterY = workArea.y + workArea.height / 2;
  const rawY =
    iconCenterY > workCenterY
      ? iconRect.y + iconRect.height - panelSize.height
      : iconRect.y;

  const maxY = Math.max(
    workArea.y,
    workArea.y + workArea.height - panelSize.height,
  );
  const clampedY = Math.min(Math.max(rawY, workArea.y), maxY);

  return {
    x: Math.round(clampedX),
    y: Math.round(clampedY),
    side,
  };
}
