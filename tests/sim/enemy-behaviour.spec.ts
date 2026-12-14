import { describe, expect, it } from 'vitest';
import { stepEnemyBehaviour } from '../../src/sim/entities/enemy';
import { createInputFrame, createWorld, type EnemyState, type EnemyType } from '../../src/sim/world';
import { foundryLayouts } from '../../src/sim/arena/layouts';
import { isPositionSafe } from '../../src/sim/arena/validate';

const kinds: EnemyType[] = [
  'drone',
  'runner',
  'orbiter',
  'charger',
  'turret',
  'spinner',
  'splitter',
  'lancer',
  'weaver',
  'bomber',
  'sentinel',
  'mortar',
  'juggernaut',
  'brute',
  'archer',
  'shade',
  'prism',
  'marauder',
  'voidling',
];

describe('enemy behaviour determinism', () => {
  it('returns deterministic output for each archetype with fixed seed/tick', () => {
    for (const kind of kinds) {
      const first = stepEnemyBehaviour({
        kind,
        x: 100,
        y: 120,
        speed: 150,
        seed: 4242,
        tick: 180,
        playerX: 640,
        playerY: 360,
      });
      const second = stepEnemyBehaviour({
        kind,
        x: 100,
        y: 120,
        speed: 150,
        seed: 4242,
        tick: 180,
        playerX: 640,
        playerY: 360,
      });
      expect(first).toEqual(second);
    }
  });
});

function manualEnemy(overrides: Partial<EnemyState> & { kind: EnemyType; x: number; y: number }): EnemyState {
  return {
    id: 1,
    vx: 0,
    vy: 0,
    radius: 14,
    hp: 1000,
    maxHp: 1000,
    speed: 0,
    contactDamage: 0,
    fireCooldown: 9999,
    seed: 1,
    spawnWarningMs: 0,
    ...overrides,
  };
}

describe('charger movement and post-movement contact', () => {
  it('applies the charger speed bonus once per tick', () => {
    const world = createWorld('charger-displacement', 'normal');
    world.state.enemies.length = 0;
    world.state.player.hp = 1_000_000;
    world.state.player.maxHp = 1_000_000;
    const startX = world.state.player.x - 220;
    const startY = world.state.player.y;
    world.state.enemies.push(
      manualEnemy({ id: 9001, kind: 'charger', x: startX, y: startY, speed: 100, radius: 16 }),
    );

    world.step(createInputFrame(0));

    const charger = world.state.enemies.find((enemy) => enemy.id === 9001);
    expect(charger).toBeDefined();
    expect(charger!.x - startX).toBeCloseTo((100 * 1.5) / 60, 4);
    expect(charger!.y).toBeCloseTo(startY, 4);
  });

  it('keeps chargers inside the active arena polygon', () => {
    const world = createWorld('charger-containment', 'normal');
    world.state.enemies.length = 0;
    world.state.player.hp = 1_000_000;
    world.state.player.maxHp = 1_000_000;
    world.state.enemies.push(
      manualEnemy({ id: 9002, kind: 'charger', x: 82, y: 360, speed: 200, radius: 16 }),
    );

    for (let tick = 0; tick < 120; tick += 1) {
      world.step(createInputFrame(tick));
    }

    const charger = world.state.enemies.find((enemy) => enemy.id === 9002);
    expect(charger).toBeDefined();
    expect(isPositionSafe([charger!.x, charger!.y], foundryLayouts[0].polygon, charger!.radius)).toBe(
      true,
    );
  });

  it('uses resolved post-movement distance for contact damage', () => {
    const world = createWorld('post-movement-contact', 'normal');
    world.state.enemies.length = 0;
    const player = world.state.player;
    const initialHp = player.hp;
    const runnerRadius = 11;
    const startDistance = player.radius + runnerRadius + 3;
    world.state.enemies.push(
      manualEnemy({
        id: 9003,
        kind: 'runner',
        x: player.x + startDistance,
        y: player.y,
        speed: 200,
        radius: runnerRadius,
        contactDamage: 10,
      }),
    );

    world.step(createInputFrame(0));

    // Pre-move distance was outside contact range; post-move distance is inside.
    expect(world.state.player.hp).toBeLessThan(initialHp);
  });
});

describe('spinner ring attack', () => {
  it('fires an eight-projectile ring when active and in range', () => {
    const world = createWorld('spinner-ring', 'normal');
    world.state.enemies.length = 0;
    world.state.player.hp = 1_000_000;
    world.state.player.maxHp = 1_000_000;
    world.state.enemies.push(
      manualEnemy({
        id: 9004,
        kind: 'spinner',
        x: world.state.player.x + 200,
        y: world.state.player.y,
        speed: 90,
        radius: 16,
        fireCooldown: 0,
      }),
    );

    world.step(createInputFrame(0));

    const enemyShots = world.state.projectiles.filter((projectile) => projectile.owner === 'enemy');
    expect(enemyShots).toHaveLength(8);
    for (const shot of enemyShots) {
      expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(220, 5);
    }
  });
});
