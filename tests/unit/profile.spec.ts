import { describe, expect, it } from 'vitest';
import type { RunSummary } from '../../src/ui/run-summary';
import {
  createDefaultProfile,
  formatBestLine,
  loadProfile,
  markHintSeen,
  PROFILE_BACKUP_KEY,
  PROFILE_STORAGE_KEY,
  recordRun,
  saveProfile,
  setLastDifficulty,
  setProfileSettings,
  type ProfileStorage,
} from '../../src/profile';

class MemoryStorage implements ProfileStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

function summary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    outcome: 'defeat',
    difficulty: 'normal',
    stage: 2,
    stageCount: 5,
    bossesDefeated: 1,
    score: 500,
    kills: 12,
    bestChain: 5,
    grazes: 3,
    timeMs: 60_000,
    axisLevels: { speed: 1, shields: 0, missiles: 0, blaster: 0, surge: 0 },
    ...overrides,
  };
}

describe('local profile', () => {
  it('returns defaults when storage is missing, empty, or corrupt', () => {
    expect(loadProfile(null)).toEqual(createDefaultProfile());

    const storage = new MemoryStorage();
    expect(loadProfile(storage)).toEqual(createDefaultProfile());

    storage.setItem(PROFILE_STORAGE_KEY, '{not-json');
    expect(loadProfile(storage)).toEqual(createDefaultProfile());
  });

  it('round-trips bests, difficulty, settings, and seen hints', () => {
    const storage = new MemoryStorage();
    let profile = createDefaultProfile();
    profile = setLastDifficulty(profile, 'hard');
    profile = setProfileSettings(profile, { reducedMotion: true, muted: true });
    profile = markHintSeen(profile, 'controls');
    profile = recordRun(
      profile,
      summary({ difficulty: 'hard', outcome: 'victory', score: 9000, stage: 5, timeMs: 180_000 }),
    ).profile;

    saveProfile(profile, storage);
    expect(loadProfile(storage)).toEqual(profile);
  });

  it('sanitizes malformed v1 fields and migrates legacy profiles without a version', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        lastDifficulty: 'nightmare',
        bests: {
          easy: { runs: -3, bestScore: 'lots', bestStage: 2.9, fastestVictoryMs: -1 },
          normal: null,
        },
        settings: { reducedMotion: 'yes', muted: true },
        seenHints: ['controls', 'bogus', 'controls'],
      }),
    );

    const profile = loadProfile(storage);
    expect(profile.version).toBe(1);
    expect(profile.lastDifficulty).toBeNull();
    expect(profile.bests.easy).toEqual({
      runs: 0,
      victories: 0,
      bestScore: 0,
      bestStage: 2,
      bestBossesDefeated: 0,
      fastestVictoryMs: null,
    });
    expect(profile.bests.normal.runs).toBe(0);
    expect(profile.bests.hard.runs).toBe(0);
    expect(profile.settings).toEqual({ reducedMotion: false, muted: true });
    expect(profile.seenHints).toEqual(['controls']);

    const legacyStorage = new MemoryStorage();
    legacyStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({ lastDifficulty: 'hard', seenHints: ['graze'] }),
    );
    const migrated = loadProfile(legacyStorage);
    expect(migrated.version).toBe(1);
    expect(migrated.lastDifficulty).toBe('hard');
    expect(migrated.seenHints).toEqual(['graze']);
  });

  it('quarantines unknown future profile versions instead of trusting them', () => {
    const storage = new MemoryStorage();
    const raw = JSON.stringify({ version: 99, settings: { muted: true } });
    storage.setItem(PROFILE_STORAGE_KEY, raw);

    const profile = loadProfile(storage);
    expect(profile).toEqual(createDefaultProfile());
    expect(storage.getItem(PROFILE_BACKUP_KEY)).toBe(raw);
  });

  it('does not write when storage throws', () => {
    const storage: ProfileStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveProfile(createDefaultProfile(), storage)).not.toThrow();
  });

  it('records per-difficulty bests and reports new records', () => {
    const first = recordRun(createDefaultProfile(), summary({ difficulty: 'easy' }));
    expect(first.newBestScore).toBe(true);
    expect(first.newBestStage).toBe(true);
    expect(first.newFastestVictory).toBe(false);
    expect(first.profile.bests.easy).toMatchObject({
      runs: 1,
      victories: 0,
      bestScore: 500,
      bestStage: 2,
      bestBossesDefeated: 1,
      fastestVictoryMs: null,
    });
    expect(first.profile.bests.normal.runs).toBe(0);

    const second = recordRun(
      first.profile,
      summary({ difficulty: 'easy', outcome: 'victory', stage: 5, score: 300, timeMs: 300_000 }),
    );
    expect(second.newBestScore).toBe(false);
    expect(second.newBestStage).toBe(true);
    expect(second.newFastestVictory).toBe(true);
    expect(second.profile.bests.easy).toEqual({
      runs: 2,
      victories: 1,
      bestScore: 500,
      bestStage: 5,
      bestBossesDefeated: 1,
      fastestVictoryMs: 300_000,
    });

    const third = recordRun(
      second.profile,
      summary({ difficulty: 'easy', outcome: 'victory', stage: 5, score: 400, timeMs: 400_000 }),
    );
    expect(third.newBestScore).toBe(false);
    expect(third.newBestStage).toBe(false);
    expect(third.newFastestVictory).toBe(false);
    expect(third.profile.bests.easy.fastestVictoryMs).toBe(300_000);
    expect(third.profile.bests.easy.victories).toBe(2);
  });

  it('keeps unchanged profile references stable', () => {
    const profile = setLastDifficulty(createDefaultProfile(), 'normal');
    expect(setLastDifficulty(profile, 'normal')).toBe(profile);
    expect(setProfileSettings(profile, { muted: false })).toBe(profile);
    expect(markHintSeen(profile, 'controls')).not.toBe(profile);
    const seen = markHintSeen(profile, 'controls');
    expect(markHintSeen(seen, 'controls')).toBe(seen);
  });

  it('formats a readable best line', () => {
    expect(formatBestLine(createDefaultProfile().bests.normal)).toBe(
      'NO RUNS YET · SET THE FIRST SHIFT',
    );
    expect(
      formatBestLine({
        runs: 2,
        victories: 0,
        bestScore: 12345,
        bestStage: 3,
        bestBossesDefeated: 2,
        fastestVictoryMs: null,
      }),
    ).toBe('BEST 12,345 · STAGE 3/5');
    expect(
      formatBestLine({
        runs: 2,
        victories: 1,
        bestScore: 12345,
        bestStage: 5,
        bestBossesDefeated: 5,
        fastestVictoryMs: 572_000,
      }),
    ).toBe('BEST 12,345 · STAGE 5/5 · WIN 09:32');
  });
});
