import { describe, expect, it } from 'vitest';
import enemiesRaw from '../../src/data/enemies.json';
import stagesRaw from '../../src/data/stages.json';
import difficultyRaw from '../../src/data/difficulty.json';
import upgradesRaw from '../../src/data/upgrades.json';
import wavesRaw from '../../src/data/waves.foundry.json';
import powerupsRaw from '../../src/data/powerups.json';
import tuningRaw from '../../src/data/tuning.json';
import wardenRaw from '../../src/data/boss.warden.json';
import wardenGen2Raw from '../../src/data/boss.warden.gen2.json';
import forgeheartRaw from '../../src/data/boss.forgeheart.json';
import slagmawRaw from '../../src/data/boss.slagmaw.json';
import obsidianSeraphRaw from '../../src/data/boss.obsidian_seraph.json';
import cinderSovereignRaw from '../../src/data/boss.cinder_sovereign.json';
import { CONTENT } from '../../src/data/content';
import { compileContent, validateContentData } from '../../src/data/validate/content';

type RawRecord = Record<string, unknown>;
interface RawBundle {
  tuning: RawRecord;
  enemies: RawRecord[];
  stages: Array<RawRecord & { enemyPool: string[] }>;
  difficulty: Record<string, RawRecord>;
  upgrades: RawRecord[];
  waves: RawRecord[];
  powerups: RawRecord[];
  bosses: Array<RawRecord & { patterns: RawRecord[] }>;
}

function cloneBundle(): RawBundle {
  return JSON.parse(
    JSON.stringify({
      tuning: tuningRaw,
      enemies: enemiesRaw,
      stages: stagesRaw,
      difficulty: difficultyRaw,
      upgrades: upgradesRaw,
      waves: wavesRaw,
      powerups: powerupsRaw,
      bosses: [
        wardenRaw,
        wardenGen2Raw,
        forgeheartRaw,
        slagmawRaw,
        obsidianSeraphRaw,
        cinderSovereignRaw,
      ],
    }),
  ) as RawBundle;
}

function errorsFor(mutate: (bundle: RawBundle) => void): string[] {
  const bundle = cloneBundle();
  mutate(bundle);
  const result = validateContentData(bundle);
  expect(result.ok).toBe(false);
  expect(result.content).toBeNull();
  return result.errors;
}

describe('authored content compilation', () => {
  it('accepts and freezes the shipped content tables', () => {
    const result = validateContentData();
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.content).not.toBeNull();
    expect(compileContent()).toBeTruthy();
    expect(Object.isFrozen(CONTENT)).toBe(true);
    expect(Object.isFrozen(CONTENT.tuning)).toBe(true);
    expect(Object.isFrozen(CONTENT.enemies)).toBe(true);
    expect(CONTENT.stages).toHaveLength(5);
    expect(CONTENT.bosses).toHaveLength(6);
  });

  it('rejects invalid tuning fields', () => {
    expect(errorsFor((bundle) => (bundle.tuning.tickRateHz = 0))).toContain(
      'tuning.tickRateHz must be a finite number >= 1.',
    );
  });

  it('rejects invalid enemy stats and duplicate enemy ids', () => {
    const errors = errorsFor((bundle) => {
      bundle.enemies[0].hp = -5;
      bundle.enemies[0].common = 'yes';
      bundle.enemies.push({ ...bundle.enemies[1] });
    });
    expect(errors).toContain('enemies[0].hp must be a finite number >= 0.');
    expect(errors).toContain('enemies[0].common must be a boolean.');
    expect(errors).toContain('Duplicate enemy id "runner".');
  });

  it('rejects invalid stage pools and missing boss waves', () => {
    const errors = errorsFor((bundle) => {
      bundle.stages[0].enemyPool.push('ghost');
      bundle.stages[0].waveCount = 0;
      bundle.stages[1].bossId = 'unknown_boss';
    });
    expect(errors).toContain('stages[0].enemyPool[10] references unknown enemy "ghost".');
    expect(errors).toContain('stages[0].waveCount must be a finite number >= 1.');
    expect(errors).toContain('Stage "forgeheart" references unknown boss "unknown_boss".');
    expect(errors).toContain('Stage "forgeheart" is missing boss wave "wave_boss_unknown_boss".');
  });

  it('rejects invalid difficulty modifiers', () => {
    expect(errorsFor((bundle) => (bundle.difficulty.normal.enemyHpMul = 'one'))).toContain(
      'difficulty.normal.enemyHpMul must be a finite number >= 0.',
    );
  });

  it('rejects duplicate upgrade axes and negative costs', () => {
    const errors = errorsFor((bundle) => {
      bundle.upgrades[0].cost = -1;
      bundle.upgrades[1].axis = 'speed';
    });
    expect(errors).toContain('upgrades[0].cost must be a finite number >= 0.');
    expect(errors).toContain('Duplicate upgrade axis "speed".');
  });

  it('rejects invalid waves and duplicate wave ids', () => {
    const errors = errorsFor((bundle) => {
      bundle.waves[0].threatBudget = -1;
      bundle.waves[1].id = bundle.waves[0].id;
    });
    expect(errors).toContain('waves[0].threatBudget must be a finite number >= 0.');
    expect(errors).toContain('Duplicate wave id "wave_01".');
  });

  it('rejects power-ups with unknown axes or duplicate types', () => {
    const errors = errorsFor((bundle) => {
      bundle.powerups[0].axis = 'teleport';
      bundle.powerups[1].type = bundle.powerups[0].type;
    });
    expect(errors).toContain('powerups[0].axis must be null or a known upgrade axis.');
    expect(errors).toContain('Duplicate power-up type "missile".');
  });

  it('rejects malformed bosses, duplicate ids, and duplicate patterns', () => {
    const errors = errorsFor((bundle) => {
      bundle.bosses[0].generation = 3;
      bundle.bosses[1].patterns.push({ ...bundle.bosses[1].patterns[0] });
      bundle.bosses.push({ ...bundle.bosses[2] });
    });
    expect(errors).toContain('bosses[0].generation must be 1 or 2.');
    expect(errors).toContain('boss "warden" gen2 has duplicate pattern ids.');
    expect(errors).toContain('Duplicate boss id/generation "forgeheart:2".');
  });
});
