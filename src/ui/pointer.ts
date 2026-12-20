import {
  DIFFICULTY_SELECTOR_LAYOUT,
  UPGRADE_AXIS_LAYOUT,
} from './layout';

export {
  DIFFICULTY_SELECTOR_LAYOUT,
  UPGRADE_AXIS_LAYOUT,
  UPGRADE_CARD_LAYOUT,
} from './layout';

export interface Point {
  x: number;
  y: number;
}

export interface CanvasRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function canvasPointFromClient(
  clientX: number,
  clientY: number,
  rect: CanvasRectLike,
  canvasWidth: number,
  canvasHeight: number,
): Point {
  return {
    x: ((clientX - rect.left) / rect.width) * canvasWidth,
    y: ((clientY - rect.top) / rect.height) * canvasHeight,
  };
}

export function aimVectorFromPlayerToPointer(player: Point, pointer: Point): Point {
  const dx = pointer.x - player.x;
  const dy = pointer.y - player.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return { x: 1, y: 0 };
  return { x: dx / length, y: dy / length };
}

export function upgradeAxisIndexAt(point: Point, count: number): number {
  for (let index = 0; index < count; index += 1) {
    const x = UPGRADE_AXIS_LAYOUT.firstCardX + index * UPGRADE_AXIS_LAYOUT.cardStepX;
    const y = UPGRADE_AXIS_LAYOUT.firstCardY;
    if (
      point.x >= x &&
      point.x <= x + UPGRADE_AXIS_LAYOUT.cardWidth &&
      point.y >= y &&
      point.y <= y + UPGRADE_AXIS_LAYOUT.cardHeight
    ) {
      return index;
    }
  }
  return -1;
}

export function difficultyOptionIndexAt(point: Point, count: number): number {
  for (let index = 0; index < count; index += 1) {
    const x =
      DIFFICULTY_SELECTOR_LAYOUT.firstX +
      index * (DIFFICULTY_SELECTOR_LAYOUT.width + DIFFICULTY_SELECTOR_LAYOUT.gap);
    const y = DIFFICULTY_SELECTOR_LAYOUT.y;
    if (
      point.x >= x &&
      point.x <= x + DIFFICULTY_SELECTOR_LAYOUT.width &&
      point.y >= y &&
      point.y <= y + DIFFICULTY_SELECTOR_LAYOUT.height
    ) {
      return index;
    }
  }
  return -1;
}

/** Backwards-compatible alias for callers migrated from the card system. */
export const upgradeCardIndexAt = upgradeAxisIndexAt;
