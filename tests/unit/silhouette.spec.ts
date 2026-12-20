import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ENEMY_SILHOUETTES } from '../../src/render/enemy-silhouettes';
import type { EnemyState } from '../../src/sim/state';

interface EnemySpec {
  behaviour: string;
  silhouette: number;
}

function readEnemies(): EnemySpec[] {
  const path = join(process.cwd(), 'src', 'data', 'enemies.json');
  return JSON.parse(readFileSync(path, 'utf8')) as EnemySpec[];
}

function recordingContext(): { context: CanvasRenderingContext2D; rotations: number[] } {
  const rotations: number[] = [];
  const methods: Record<string, (...args: unknown[]) => void> = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: (angle) => rotations.push(angle as number),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    arc: () => {},
    fillRect: () => {},
    strokeRect: () => {},
  };
  return {
    context: { ...methods, fillStyle: '', strokeStyle: '', lineWidth: 1 } as unknown as CanvasRenderingContext2D,
    rotations,
  };
}

function sampleEnemy(kind: EnemyState['kind']): EnemyState {
  return {
    id: 1,
    kind,
    x: 200,
    y: 150,
    vx: 0,
    vy: 0,
    radius: 14,
    hp: 30,
    maxHp: 30,
    speed: 100,
    contactDamage: 10,
    fireCooldown: 999,
    seed: 7,
    spawnWarningMs: 0,
  };
}

describe('enemy silhouettes', () => {
  it('maps each behaviour class to exactly one silhouette and no silhouette is shared', () => {
    const enemies = readEnemies();
    expect(enemies.length).toBeGreaterThanOrEqual(10);
    const behaviourToSilhouette = new Map<string, number>();
    const silhouetteToBehaviour = new Map<number, string>();

    for (const enemy of enemies) {
      const existingSilhouette = behaviourToSilhouette.get(enemy.behaviour);
      if (existingSilhouette !== undefined) {
        expect(enemy.silhouette).toBe(existingSilhouette);
      } else {
        behaviourToSilhouette.set(enemy.behaviour, enemy.silhouette);
      }

      const existingBehaviour = silhouetteToBehaviour.get(enemy.silhouette);
      if (existingBehaviour !== undefined) {
        expect(enemy.behaviour).toBe(existingBehaviour);
      } else {
        silhouetteToBehaviour.set(enemy.silhouette, enemy.behaviour);
      }
    }
  });

  it('faces directional silhouettes toward the player instead of spinning with the tick', () => {
    const toPlayerAngle = 0.75;
    for (const kind of ['drone', 'runner', 'charger', 'turret', 'lancer'] as const) {
      const { context, rotations } = recordingContext();
      ENEMY_SILHOUETTES[kind](context, sampleEnemy(kind), 12_345, toPlayerAngle);
      expect(rotations[0], `${kind} should rotate to the player angle`).toBeCloseTo(
        toPlayerAngle,
        10,
      );
    }
  });

  it('keeps tick-driven silhouettes independent of the player angle', () => {
    for (const kind of ['spinner', 'prism'] as const) {
      const { context, rotations } = recordingContext();
      ENEMY_SILHOUETTES[kind](context, sampleEnemy(kind), 600, 0.75);
      expect(rotations.length).toBeGreaterThan(0);
      expect(rotations.every((angle) => Math.abs(angle - 0.75) > 1e-6)).toBe(true);
    }
  });
});
