import { describe, expect, it } from 'vitest';
import { TelemetrySession } from '../../src/telemetry';
import type { SimEvent, WorldState } from '../../src/sim/world';

function worldFixture(): WorldState {
  return {
    tick: 0,
    seed: 'seed',
    difficulty: 'normal',
    status: 'playing',
    wave: 1,
    waveTimer: 0,
    waveBreakMs: null,
    waveBreakTotalMs: 0,
    bossWarningMs: 0,
    bossWarningTotalMs: 0,
    boss: null,
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 7,
      hp: 100,
      maxHp: 100,
      moveSpeed: 220,
      fireCooldown: 0,
      shotRate: 8.5,
      projectileSpeed: 900,
      projectileDamage: 24,
      aimX: 1,
      aimY: 0,
      invuln: 0,
      surgeCooldown: 0,
      surgeTimer: 0,
      surgeDamage: 24,
      surgeDistance: 110,
      shield: 0,
      deck: 'bulwark',
      fireBufferMs: 0,
      surgeBufferMs: 0,
      missileDamage: 0,
      missileCooldown: 0,
    },
    enemies: [],
    projectiles: [],
    pickups: [],
    powerUps: [],
    xp: 0,
    pendingUpgrades: [],
    axisLevels: {
      speed: 0,
      shields: 0,
      missiles: 0,
      blaster: 0,
      surge: 0,
    },
    killCount: 0,
    score: 0,
    grazeCount: 0,
    rng: 0,
    arena: {
      currentLayoutId: 'foundry_ring',
      nextLayoutId: null,
      timerMs: 0,
      telegraphMsRemaining: 0,
    },
    chain: {
      count: 0,
      timerMs: 0,
      multiplier: 1,
    },
    cardsOwned: [],
    cardEffects: {
      moveSpeedMul: 0,
      fireRateMul: 0,
      surgeCooldownMul: 0,
      bossDamageMul: 0,
      contactDamageTakenMul: 0,
      chainBonus: 0,
      shockRingDamage: 0,
      healOnSurge: 0,
      surgeDamageMul: 0,
      resetFireCooldown: false,
      reviveHp: 0,
    },
    reviveUsed: false,
  };
}

describe('telemetry session', () => {
  it('serializes NDJSON records for run lifecycle and sim events', () => {
    const telemetry = new TelemetrySession('run-test', 'build-test');
    const world = worldFixture();
    telemetry.emitRunStart(world);

    const events: SimEvent[] = [
      { type: 'card_offered', tick: 1 },
      { type: 'player_hit', tick: 2, data: { source: 'contact', hp: 0, kind: 'drone' } },
    ];
    telemetry.emitSimEvents(world, events);
    telemetry.emitRunEnd(world, 'defeat');

    const lines = telemetry.exportNdjson().split('\n').filter(Boolean);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.some((line) => line.includes('"event":"run_start"'))).toBe(true);
    expect(lines.some((line) => line.includes('"event":"player_death"'))).toBe(true);
    expect(lines.some((line) => line.includes('"event":"run_end"'))).toBe(true);
  });

  it('records player death only for lethal damage', () => {
    const telemetry = new TelemetrySession('run-test', 'build-test');
    const world = worldFixture();

    telemetry.emitSimEvents(world, [
      { type: 'player_hit', tick: 1, data: { source: 'contact', hp: 37, kind: 'runner' } },
    ]);
    expect(telemetry.exportNdjson()).not.toContain('"event":"player_death"');

    telemetry.emitSimEvents(world, [
      { type: 'player_hit', tick: 2, data: { source: 'projectile', hp: 0, kind: 'turret' } },
    ]);
    const deaths = telemetry
      .exportNdjson()
      .split('\n')
      .filter((line) => line.includes('"event":"player_death"'));
    expect(deaths).toHaveLength(1);
    expect(deaths[0]).toContain('"hpAtDeath":0');
    expect(deaths[0]).toContain('"causeKind":"projectile"');
  });
});

describe('telemetry run retention', () => {
  it('clears records on a new run and labels events with the active wave', () => {
    const telemetry = new TelemetrySession('run-one', 'build-test');
    const world = worldFixture();
    world.activeWave = 3;
    telemetry.emitRunStart(world);
    telemetry.emitSimEvents(world, [
      { type: 'powerup_collected', tick: 1, data: { powerUp: 'speed' } },
    ]);

    expect(telemetry.exportNdjson()).toContain('"waveId":"wave_03"');

    telemetry.beginRun('run-two');
    expect(telemetry.exportNdjson()).toBe('');
    telemetry.emit('run_start');
    expect(telemetry.exportNdjson()).toContain('"runId":"run-two"');
  });
});
