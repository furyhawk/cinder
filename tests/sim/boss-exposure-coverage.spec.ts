import { describe, expect, it } from 'vitest';
import {
  createBossRuntime,
  stepBossRuntime,
  type BossSpec,
} from '../../src/sim/boss';
import wardenGen1 from '../../src/data/boss.warden.json';
import wardenGen2 from '../../src/data/boss.warden.gen2.json';
import forgeheart from '../../src/data/boss.forgeheart.json';
import slagmaw from '../../src/data/boss.slagmaw.json';
import obsidianSeraph from '../../src/data/boss.obsidian_seraph.json';
import cinderSovereign from '../../src/data/boss.cinder_sovereign.json';

const specs = [
  wardenGen1,
  wardenGen2,
  forgeheart,
  slagmaw,
  obsidianSeraph,
  cinderSovereign,
] as unknown as BossSpec[];

describe('boss runtime exposure coverage', () => {
  it('opens a non-core weak point in every pattern vulnerable window', () => {
    for (const spec of specs) {
      let runtime = createBossRuntime(spec, { x: 640, y: 210 });
      const vulnerablePatterns = new Set<string>();

      for (let tick = 0; tick < 60 * 40; tick += 1) {
        const result = stepBossRuntime(runtime, spec, {
          dtMs: 1000 / 60,
          tick,
          playerX: 640,
          playerY: 620,
        });
        runtime = result.state;
        if (runtime.patternPhase === 'vulnerable') {
          vulnerablePatterns.add(runtime.patternId);
          expect(
            runtime.modules.some((module) => module.exposed && !module.destroyed),
          ).toBe(true);
        }
      }

      expect(vulnerablePatterns.size).toBe(spec.patterns.length);
    }
  });
});
