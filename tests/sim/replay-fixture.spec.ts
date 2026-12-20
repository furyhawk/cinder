import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createReplaySeed } from '../../src/sim/world';
import { recordReplay } from '../../src/sim/replay';

/**
 * These digests are computed by the Node/Vitest runtime (the test runner).
 * Intentional simulation changes update them together with a fresh baseline;
 * accidental drift should fail here first.
 */
const FIXTURE_DIGESTS: Readonly<Record<string, string>> = {
  'fixture-a': 'a0a6d8560529231ef3176023a218e4f1c4b8725e23c382634fdba1306254722c',
  'fixture-b': '6d37744f73bc23501653cd8c732fa4ac012816e2dab3406b3172c7b14d9f932c',
};

describe('replay hash fixtures', () => {
  it('keeps deterministic hash digests stable for fixture seeds', () => {
    for (const [seed, expected] of Object.entries(FIXTURE_DIGESTS)) {
      const record = recordReplay(seed, createReplaySeed(seed, 180));
      const digest = createHash('sha256').update(record.hashes.join('|')).digest('hex');
      expect(digest).toBe(expected);
    }
  });
});
