import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateBossArc, type BossSpec } from '../../src/data/validate/bossArc';

function readBoss(): BossSpec {
  return JSON.parse(readFileSync(join(process.cwd(), 'src/data/boss.warden.json'), 'utf8')) as BossSpec;
}

describe('boss arc validator', () => {
  it('passes current warden data', () => {
    const result = validateBossArc(readBoss());
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('fails deliberately broken fixture', () => {
    const broken: BossSpec = {
      generation: 1,
      modules: [{ id: 'core', exposesDuringPattern: 'only' }],
      patterns: [
        {
          id: 'only',
          durationMs: 2000,
          telegraphMs: 150,
          vulnerableWindowMs: 200,
        },
      ],
    };

    const result = validateBossArc(broken);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('boss weak-point validation', () => {
  it('rejects a boss whose only module is the core', () => {
    const coreOnly: BossSpec = {
      generation: 1,
      modules: [{ id: 'core', hp: 1000, exposesDuringPattern: 'only' }],
      patterns: [
        {
          id: 'only',
          durationMs: 2200,
          telegraphMs: 900,
          vulnerableWindowMs: 800,
        },
      ],
    };

    const result = validateBossArc(coreOnly);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((error) => error.includes('no exposed non-core module')),
    ).toBe(true);
  });
});
