import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_SELECTOR_LAYOUT,
  UPGRADE_AXIS_LAYOUT,
  aimVectorFromPlayerToPointer,
  canvasPointFromClient,
  difficultyOptionIndexAt,
  upgradeAxisIndexAt,
} from '../../src/ui/pointer';

describe('pointer mapping', () => {
  it('aims from the player position instead of a fixed canvas centre', () => {
    expect(aimVectorFromPlayerToPointer({ x: 100, y: 100 }, { x: 200, y: 100 })).toEqual({
      x: 1,
      y: 0,
    });
    expect(aimVectorFromPlayerToPointer({ x: 100, y: 100 }, { x: 100, y: 200 })).toEqual({
      x: 0,
      y: 1,
    });
  });

  it('maps client coordinates through the canvas CSS transform', () => {
    expect(
      canvasPointFromClient(370, 200, { left: 50, top: 20, width: 640, height: 360 }, 1280, 720),
    ).toEqual({ x: 640, y: 360 });
  });

  it('matches five fixed-axis hitboxes to the rendered layout', () => {
    const fifthAxis = {
      x: UPGRADE_AXIS_LAYOUT.firstCardX + UPGRADE_AXIS_LAYOUT.cardStepX * 4 + 20,
      y: UPGRADE_AXIS_LAYOUT.firstCardY + 20,
    };
    expect(upgradeAxisIndexAt(fifthAxis, 5)).toBe(4);
    expect(upgradeAxisIndexAt({ x: 10, y: 10 }, 5)).toBe(-1);
  });

  it('keeps the upgrade strip below the playable arena and inside the canvas', () => {
    const layout = UPGRADE_AXIS_LAYOUT;
    const cardRight = layout.firstCardX + layout.cardStepX * 4 + layout.cardWidth;
    const cardBottom = layout.firstCardY + layout.cardHeight;

    // The lowest playable arena coordinate is y=640.
    expect(layout.panelY).toBeGreaterThanOrEqual(640);
    expect(layout.panelY + layout.panelHeight).toBeLessThanOrEqual(720);
    expect(layout.firstCardY).toBeGreaterThanOrEqual(layout.panelY);
    expect(cardBottom).toBeLessThanOrEqual(layout.panelY + layout.panelHeight);
    expect(cardRight).toBeLessThanOrEqual(layout.panelX + layout.panelWidth);
  });

  it('matches difficulty pills to their rendered title-screen layout', () => {
    const layout = DIFFICULTY_SELECTOR_LAYOUT;
    const centers = [0, 1, 2].map((index) => ({
      x: layout.firstX + index * (layout.width + layout.gap) + layout.width / 2,
      y: layout.y + layout.height / 2,
    }));
    expect(centers.map((point) => difficultyOptionIndexAt(point, 3))).toEqual([0, 1, 2]);
    expect(difficultyOptionIndexAt({ x: layout.firstX - 1, y: layout.y + 10 }, 3)).toBe(-1);
    expect(
      difficultyOptionIndexAt({ x: layout.firstX + 20, y: layout.y + layout.height + 1 }, 3),
    ).toBe(-1);

    const lastRight = layout.firstX + 2 * (layout.width + layout.gap) + layout.width;
    expect(layout.y + layout.height).toBeLessThanOrEqual(720);
    expect(lastRight).toBeLessThanOrEqual(1280);
    expect(layout.firstX).toBeGreaterThanOrEqual(0);
  });
});
