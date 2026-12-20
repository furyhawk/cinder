import { describe, expect, it } from 'vitest';
import { STAGES } from '../../src/data/content';
import {
  COMMON_ENEMY_TYPES,
  ENEMY_ARCHETYPES,
  ENEMY_ARCHETYPE_LIST,
  ENEMY_SPAWN_ORDER,
} from '../../src/sim/enemy-archetypes';
import { CRUCIBLE_ENEMY_TYPES } from '../../src/sim/enemy-types';
import { ENEMY_SILHOUETTES } from '../../src/render/enemy-silhouettes';

describe('enemy archetype registry', () => {
  it('covers every authored enemy with movement, render, spawn order, and stage pool coverage', () => {
    expect(Object.keys(ENEMY_ARCHETYPES).sort()).toEqual([...CRUCIBLE_ENEMY_TYPES].sort());
    expect(ENEMY_SPAWN_ORDER).toHaveLength(CRUCIBLE_ENEMY_TYPES.length);
    expect(new Set(ENEMY_SPAWN_ORDER).size).toBe(CRUCIBLE_ENEMY_TYPES.length);

    const pooled = new Set(STAGES.flatMap((stage) => stage.enemyPool));
    for (const archetype of ENEMY_ARCHETYPE_LIST) {
      expect(archetype.stats.id).toBe(archetype.id);
      expect(archetype.movement.length).toBeGreaterThan(0);
      expect(typeof ENEMY_SILHOUETTES[archetype.render]).toBe('function');
      expect(Number.isInteger(archetype.spawnOrder)).toBe(true);
      expect(pooled.has(archetype.id)).toBe(true);
      if (archetype.stats.fire) {
        expect(archetype.attack).not.toBeNull();
        expect(archetype.attack?.pattern).toBe(archetype.stats.fire.pattern);
        expect(archetype.attack?.range).toBe(archetype.stats.fire.range);
        expect(archetype.attack?.projectileRadius).toBe(archetype.stats.fire.projectileRadius);
      } else {
        expect(archetype.attack).toBeNull();
      }
    }
  });

  it('keeps on-death splits data-driven', () => {
    const splitter = ENEMY_ARCHETYPES.splitter;
    expect(splitter.onDeath).toEqual({
      type: 'split',
      child: 'drone',
      count: 2,
      radiusOffset: 12,
      angleTickRate: 0.31,
    });
    expect(ENEMY_ARCHETYPES.drone.onDeath).toBeNull();
  });

  it('uses unique spawn order priority from data', () => {
    const orders = ENEMY_ARCHETYPE_LIST.map((archetype) => archetype.spawnOrder);
    expect(new Set(orders).size).toBe(orders.length);
    expect(ENEMY_SPAWN_ORDER[0]).toBe('voidling');
    expect(ENEMY_SPAWN_ORDER[ENEMY_SPAWN_ORDER.length - 1]).toBe('drone');
  });

  it('marks common fodder archetypes for swarm spawning', () => {
    expect(COMMON_ENEMY_TYPES).toEqual(['drone', 'runner', 'orbiter', 'charger', 'weaver']);
    expect(COMMON_ENEMY_TYPES.every((type) => ENEMY_ARCHETYPES[type].common)).toBe(true);
  });
});
