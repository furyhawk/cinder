import { describe, expect, it } from 'vitest';
import enemiesData from '../../src/data/enemies.json';
import {
  createInputFrame,
  createWorld,
  DIFFICULTY_MODIFIERS,
  difficultyModifiersFor,
  enemySpawnIntervalMsFor,
  waveThreatBudgetForDifficulty,
  type Difficulty,
  type EnemyState,
} from '../../src/sim/world';

const difficulties: Difficulty[] = ['easy', 'normal', 'hard'];

function firstActiveEnemy(difficulty: Difficulty): EnemyState {
  const world = createWorld(`difficulty-enemy-${difficulty}`, difficulty, {
    waveBreakMs: 0,
    miniWaveBreakMs: 0,
  });
  for (let tick = 0; tick < 120 && world.state.enemies.length === 0; tick += 1) {
    world.step(createInputFrame(tick));
  }
  const enemy = world.state.enemies[0];
  if (!enemy) throw new Error('Expected an enemy to spawn');
  return enemy;
}

describe('difficulty scaling contract', () => {
  it('keeps player health independent of difficulty', () => {
    for (const difficulty of difficulties) {
      const world = createWorld(`difficulty-player-${difficulty}`, difficulty);
      expect(world.state.player.hp).toBe(100);
      expect(world.state.player.maxHp).toBe(100);
    }
  });

  it('scales enemy health and movement from authored difficulty data', () => {
    for (const difficulty of difficulties) {
      const enemy = firstActiveEnemy(difficulty);
      const spec = (enemiesData as Array<{ id: string; hp: number; speed: number }>).find(
        (candidate) => candidate.id === enemy.kind,
      );
      expect(spec).toBeDefined();
      const modifiers = difficultyModifiersFor(difficulty);
      expect(enemy.maxHp).toBeCloseTo(spec!.hp * modifiers.enemyHpMul, 5);
      expect(enemy.speed).toBeCloseTo(spec!.speed * modifiers.enemySpeedMul, 5);
    }
  });

  it('makes spawn budget and cadence direction explicit', () => {
    expect(waveThreatBudgetForDifficulty(1, 'easy')).toBeLessThan(
      waveThreatBudgetForDifficulty(1, 'normal'),
    );
    expect(waveThreatBudgetForDifficulty(1, 'hard')).toBeGreaterThan(
      waveThreatBudgetForDifficulty(1, 'normal'),
    );
    expect(enemySpawnIntervalMsFor(1, 'easy')).toBeGreaterThan(
      enemySpawnIntervalMsFor(1, 'normal'),
    );
    expect(enemySpawnIntervalMsFor(1, 'hard')).toBeLessThan(
      enemySpawnIntervalMsFor(1, 'normal'),
    );
    expect(DIFFICULTY_MODIFIERS.easy.enemyHpMul).toBeLessThan(1);
    expect(DIFFICULTY_MODIFIERS.hard.enemyHpMul).toBeGreaterThan(1);
  });

  it('scales enemy projectile speed while leaving player shots unchanged', () => {
    for (const difficulty of difficulties) {
      const world = createWorld(`difficulty-projectile-${difficulty}`, difficulty);
      world.state.player.hp = 1_000_000;
      world.state.player.maxHp = 1_000_000;
      world.state.enemies.length = 0;
      const player = world.state.player;
      world.state.enemies.push({
        id: 1,
        kind: 'turret',
        x: player.x + 200,
        y: player.y,
        vx: 0,
        vy: 0,
        radius: 14,
        hp: 1_000_000,
        maxHp: 1_000_000,
        speed: 0,
        contactDamage: 0,
        fireCooldown: 0,
        seed: 1,
        spawnWarningMs: 0,
      });
      world.step(createInputFrame(0));
      const shot = world.state.projectiles.find((projectile) => projectile.owner === 'enemy');
      expect(shot).toBeDefined();
      const speed = Math.hypot(shot!.vx, shot!.vy);
      expect(speed).toBeCloseTo(260 * DIFFICULTY_MODIFIERS[difficulty].enemyProjectileSpeedMul, 5);
    }
  });

  it('scales bosses and their arrival telegraphs by difficulty', () => {
    const expectedBossHp: Record<Difficulty, number> = {
      easy: 2400 * 0.9,
      normal: 2400,
      hard: 3200 * 1.2,
    };
    const expectedWarningMs: Record<Difficulty, number> = {
      easy: 5000 * 1.15,
      normal: 5000,
      hard: 5000 * 0.9,
    };

    for (const difficulty of difficulties) {
      const warningWorld = createWorld(`difficulty-boss-warning-${difficulty}`, difficulty);
      warningWorld.state.wave = 6;
      warningWorld.state.waveTimer = 999_999;
      const warningEvents = warningWorld.step(createInputFrame(0));
      expect(warningEvents.some((event) => event.type === 'boss_warning')).toBe(true);
      expect(warningWorld.state.bossWarningMs).toBeCloseTo(expectedWarningMs[difficulty], 5);

      const world = createWorld(`difficulty-boss-${difficulty}`, difficulty, {
        bossWarningMs: 0,
      });
      world.state.wave = 6;
      world.state.waveTimer = 999_999;
      world.step(createInputFrame(0));
      expect(world.state.boss).not.toBeNull();
      expect(world.state.boss!.maxHp).toBeCloseTo(expectedBossHp[difficulty], 5);
    }
  });
});
