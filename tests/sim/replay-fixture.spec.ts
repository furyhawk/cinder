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
  'fixture-a': 'c23db5dbd1aee28403bcca2aeffd3f1e8221b6f8b71fb8c197e8a3bb0303571f',
  'fixture-b': '973d9e3c38aeb48b0e85b7554be02d5e6c82ab126dd0a15bdd360fb4304751c4',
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
