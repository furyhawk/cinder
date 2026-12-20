import { describe, expect, it } from 'vitest';
import { COMMON_ENEMY_TYPES, ENEMY_ARCHETYPES } from '../../src/sim/enemy-archetypes';
import {
  createInputFrame,
  createWorld,
  MINI_WAVE_SWARM_BASE,
  MINI_WAVE_SWARM_MAX,
  swarmSizeForMiniWave,
} from '../../src/sim/world';

describe('common enemy swarms', () => {
  it('spawns a bigger swarm of common enemies during the first mini-wave', () => {
    const world = createWorld('swarm-wave-one', 'normal');
    world.state.player.hp = 1_000_000;
    world.state.player.maxHp = 1_000_000;

    for (let tick = 0; tick < 90 && world.state.enemies.length === 0; tick += 1) {
      world.step(createInputFrame(tick));
    }

    const enemies = world.state.enemies;
    const common = enemies.filter((enemy) => ENEMY_ARCHETYPES[enemy.kind].common);
    expect(enemies.length).toBeGreaterThanOrEqual(MINI_WAVE_SWARM_BASE + 2);
    expect(common.length).toBeGreaterThanOrEqual(MINI_WAVE_SWARM_BASE);
    expect(common.every((enemy) => COMMON_ENEMY_TYPES.includes(enemy.kind))).toBe(true);
  });

  it('grows the swarm with wave number and difficulty', () => {
    expect(swarmSizeForMiniWave(1, 'normal')).toBe(MINI_WAVE_SWARM_BASE);
    expect(swarmSizeForMiniWave(5, 'normal')).toBeGreaterThan(MINI_WAVE_SWARM_BASE);
    expect(swarmSizeForMiniWave(25, 'normal')).toBe(MINI_WAVE_SWARM_MAX);
    expect(swarmSizeForMiniWave(1, 'easy')).toBeLessThan(swarmSizeForMiniWave(1, 'hard'));
  });
});
