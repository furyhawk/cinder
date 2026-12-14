import { describe, expect, it } from 'vitest';
import enemiesData from '../../src/data/enemies.json';
import { difficultyModifiersFor } from '../../src/sim/world';

/**
 * Health totals before the 25% standard-enemy rebalance. Kept here so a future
 * tuning pass cannot accidentally revert standard enemies to the old values.
 */
const preRebalanceHp: Record<string, number> = {
  drone: 12,
  runner: 10,
  orbiter: 22,
  charger: 30,
  turret: 26,
  spinner: 34,
  splitter: 28,
  lancer: 20,
  weaver: 18,
  bomber: 42,
  sentinel: 46,
  mortar: 40,
  juggernaut: 90,
  brute: 130,
  archer: 32,
  shade: 36,
  prism: 65,
  marauder: 55,
  voidling: 70,
};

describe('standard enemy health rebalance', () => {
  it('raises every standard archetype by 25 percent with rounded totals', () => {
    const specs = enemiesData as Array<{ id: string; hp: number }>;
    for (const [id, previousHp] of Object.entries(preRebalanceHp)) {
      const spec = specs.find((candidate) => candidate.id === id);
      expect(spec, `missing enemy archetype ${id}`).toBeDefined();
      expect(spec!.hp).toBe(Math.round(previousHp * 1.25));
      expect(spec!.hp).toBeGreaterThan(previousHp);
    }
  });

  it('leaves Normal difficulty at its authored 1x standard-enemy multiplier', () => {
    expect(difficultyModifiersFor('normal').enemyHpMul).toBe(1);
  });
});
