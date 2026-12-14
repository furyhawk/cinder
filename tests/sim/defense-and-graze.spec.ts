import { describe, expect, it } from 'vitest';
import {
  createInputFrame,
  createWorld,
  GRAZE_MARGIN_PX,
  GRAZE_SURGE_REFUND_MS,
  upgradeAxisCost,
  type EnemyState,
  type ProjectileState,
} from '../../src/sim/world';

const TICK_MS = 1000 / 60;

function enemyAt(x: number, y: number): EnemyState {
  return {
    id: 9201,
    kind: 'drone',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 12,
    hp: 100,
    maxHp: 100,
    speed: 0,
    contactDamage: 20,
    fireCooldown: 999999,
    seed: 1,
  };
}

function enemyShot(x: number, y: number): ProjectileState {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 4,
    damage: 20,
    life: 1000,
    owner: 'enemy',
    kind: 'enemy',
  };
}

describe('shield charges', () => {
  it('grants a blocking charge when the Shields axis is levelled', () => {
    const world = createWorld('shield-level', 'normal');
    world.state.xp = upgradeAxisCost('shields', 0);

    world.applyUpgrade('shields');

    expect(world.state.player.shield).toBe(1);
    expect(world.state.player.maxHp).toBe(125);
    expect(world.state.player.hp).toBe(125);
  });

  it('absorbs one projectile hit per charge before health is touched', () => {
    const world = createWorld('shield-projectile', 'normal');
    world.state.enemies.length = 0;
    world.state.projectiles.length = 0;
    world.state.xp = upgradeAxisCost('shields', 0);
    world.applyUpgrade('shields');
    const hpBefore = world.state.player.hp;

    world.state.player.invuln = 0;
    world.state.projectiles.push(enemyShot(world.state.player.x, world.state.player.y));
    const shieldedEvents = world.step(createInputFrame(0));

    expect(shieldedEvents.filter((event) => event.type === 'shield_absorbed')).toHaveLength(1);
    expect(world.state.player.shield).toBe(0);
    expect(world.state.player.hp).toBe(hpBefore);
    expect(world.state.player.invuln).toBeGreaterThan(0);
    expect(world.state.projectiles).toHaveLength(0);

    // The invulnerability window prevents chain-shield depletion from contact
    // or a second projectile in the same burst.
    world.state.player.invuln = 0;
    world.state.projectiles.push(enemyShot(world.state.player.x, world.state.player.y));
    const lethalEvents = world.step(createInputFrame(1));

    expect(lethalEvents.some((event) => event.type === 'shield_absorbed')).toBe(false);
    expect(lethalEvents.some((event) => event.type === 'player_hit')).toBe(true);
    expect(world.state.player.hp).toBe(hpBefore - 20);
    expect(world.state.player.shield).toBe(0);
  });

  it('routes contact damage through an active shield too', () => {
    const world = createWorld('shield-contact', 'normal');
    world.state.enemies.length = 0;
    world.state.projectiles.length = 0;
    world.state.xp = upgradeAxisCost('shields', 0);
    world.applyUpgrade('shields');
    const hpBefore = world.state.player.hp;
    world.state.enemies.push(
      enemyAt(world.state.player.x + world.state.player.radius + 4, world.state.player.y),
    );

    const events = world.step(createInputFrame(0));

    expect(events.some((event) => event.type === 'shield_absorbed')).toBe(true);
    expect(events.some((event) => event.type === 'player_hit')).toBe(false);
    expect(world.state.player.hp).toBe(hpBefore);
    expect(world.state.player.shield).toBe(0);
  });
});

describe('graze near misses', () => {
  it('rewards one near miss per projectile with XP and Surge refund', () => {
    const world = createWorld('graze-reward', 'normal');
    world.state.enemies.length = 0;
    world.state.projectiles.length = 0;
    const player = world.state.player;
    player.invuln = 0;
    player.surgeCooldown = 300;
    const hullRange = player.radius + 4;
    world.state.projectiles.push(enemyShot(player.x + hullRange + GRAZE_MARGIN_PX / 2, player.y));

    const events = world.step(createInputFrame(0));

    expect(events.filter((event) => event.type === 'graze')).toHaveLength(1);
    expect(world.state.grazeCount).toBe(1);
    expect(world.state.xp).toBe(1);
    expect(player.surgeCooldown).toBeCloseTo(
      300 - TICK_MS - GRAZE_SURGE_REFUND_MS,
      5,
    );
    expect(player.invuln).toBe(0);

    const beforeSecondTick = player.surgeCooldown;
    const secondEvents = world.step(createInputFrame(1));
    expect(secondEvents.some((event) => event.type === 'graze')).toBe(false);
    expect(world.state.grazeCount).toBe(1);
    expect(world.state.xp).toBe(1);
    expect(player.surgeCooldown).toBeCloseTo(Math.max(0, beforeSecondTick - TICK_MS), 5);
    expect(world.state.projectiles).toHaveLength(1);
  });

  it('does not reward near misses while invulnerable', () => {
    const world = createWorld('graze-invulnerable', 'normal');
    world.state.enemies.length = 0;
    world.state.projectiles.length = 0;
    const player = world.state.player;
    player.invuln = 100;
    player.surgeCooldown = 300;
    world.state.projectiles.push(enemyShot(player.x + player.radius + 12, player.y));

    const events = world.step(createInputFrame(0));

    expect(events.some((event) => event.type === 'graze')).toBe(false);
    expect(world.state.grazeCount).toBe(0);
    expect(world.state.xp).toBe(0);
  });

  it('does not reward a shot just outside the graze margin', () => {
    const world = createWorld('graze-outside', 'normal');
    world.state.enemies.length = 0;
    world.state.projectiles.length = 0;
    const player = world.state.player;
    player.invuln = 0;
    player.surgeCooldown = 300;
    const hullRange = player.radius + 4;
    world.state.projectiles.push(
      enemyShot(player.x + hullRange + GRAZE_MARGIN_PX + 2, player.y),
    );

    const events = world.step(createInputFrame(0));

    expect(events.some((event) => event.type === 'graze')).toBe(false);
    expect(world.state.grazeCount).toBe(0);
  });
});
