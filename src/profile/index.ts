import { DIFFICULTY_OPTIONS, type Difficulty, type UpgradeAxis } from '../sim/contracts';
import { STAGE_COUNT } from '../data/content';
import { formatRunTime } from '../format';
import { ONBOARDING_HINT_IDS, type OnboardingHintId } from '../onboarding';
import { getBrowserStorage, readStorage, writeStorage, type KeyValueStorage } from '../storage';

export const PROFILE_STORAGE_KEY = 'cinder.profile.v1';
export const PROFILE_BACKUP_KEY = `${PROFILE_STORAGE_KEY}.backup`;
export const PROFILE_VERSION = 1;

export type ProfileStorage = KeyValueStorage;

export interface RunBest {
  runs: number;
  victories: number;
  bestScore: number;
  bestStage: number;
  bestBossesDefeated: number;
  fastestVictoryMs: number | null;
}

export interface ProfileSettings {
  reducedMotion: boolean;
  muted: boolean;
}

export interface CinderProfile {
  version: typeof PROFILE_VERSION;
  lastDifficulty: Difficulty | null;
  bests: Record<Difficulty, RunBest>;
  settings: ProfileSettings;
  seenHints: OnboardingHintId[];
}

export interface ProfileRunSummary {
  outcome: 'victory' | 'defeat';
  difficulty: Difficulty;
  stage: number;
  stageCount: number;
  bossesDefeated: number;
  score: number;
  kills: number;
  bestChain: number;
  grazes: number;
  timeMs: number;
  axisLevels: Record<UpgradeAxis, number>;
}

export interface RunRecordResult {
  profile: CinderProfile;
  newBestScore: boolean;
  newBestStage: boolean;
  newFastestVictory: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createEmptyRunBest(): RunBest {
  return {
    runs: 0,
    victories: 0,
    bestScore: 0,
    bestStage: 0,
    bestBossesDefeated: 0,
    fastestVictoryMs: null,
  };
}

export function createDefaultProfile(): CinderProfile {
  return {
    version: PROFILE_VERSION,
    lastDifficulty: null,
    bests: {
      easy: createEmptyRunBest(),
      normal: createEmptyRunBest(),
      hard: createEmptyRunBest(),
    },
    settings: { reducedMotion: false, muted: false },
    seenHints: [],
  };
}

function sanitizeCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function sanitizeFastestVictory(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.floor(value);
}

function sanitizeRunBest(value: unknown): RunBest {
  const raw = isRecord(value) ? value : {};
  return {
    runs: sanitizeCount(raw.runs),
    victories: sanitizeCount(raw.victories),
    bestScore: sanitizeCount(raw.bestScore),
    bestStage: sanitizeCount(raw.bestStage),
    bestBossesDefeated: sanitizeCount(raw.bestBossesDefeated),
    fastestVictoryMs: sanitizeFastestVictory(raw.fastestVictoryMs),
  };
}

function sanitizeDifficulty(value: unknown): Difficulty | null {
  return DIFFICULTY_OPTIONS.includes(value as Difficulty) ? (value as Difficulty) : null;
}

function sanitizeSeenHints(value: unknown): OnboardingHintId[] {
  if (!Array.isArray(value)) return [];
  const seen: OnboardingHintId[] = [];
  for (const entry of value) {
    if (
      ONBOARDING_HINT_IDS.includes(entry as OnboardingHintId) &&
      !seen.includes(entry as OnboardingHintId)
    ) {
      seen.push(entry as OnboardingHintId);
    }
  }
  return seen;
}

function sanitizeProfileFields(source: Record<string, unknown>): CinderProfile {
  const bestsSource = isRecord(source.bests) ? source.bests : {};
  const settingsSource = isRecord(source.settings) ? source.settings : {};

  const bests = {} as Record<Difficulty, RunBest>;
  for (const difficulty of DIFFICULTY_OPTIONS) {
    bests[difficulty] = sanitizeRunBest(bestsSource[difficulty]);
  }

  return {
    version: PROFILE_VERSION,
    lastDifficulty: sanitizeDifficulty(source.lastDifficulty),
    bests,
    settings: {
      reducedMotion: settingsSource.reducedMotion === true,
      muted: settingsSource.muted === true,
    },
    seenHints: sanitizeSeenHints(source.seenHints),
  };
}

function migrateV0ToV1(source: Record<string, unknown>): Record<string, unknown> {
  return { ...source, version: PROFILE_VERSION };
}

/** Pure versioned migration; unknown future or malformed versions reset safely. */
export function migrateProfile(raw: unknown): CinderProfile {
  if (!isRecord(raw)) return createDefaultProfile();
  const version = raw.version;
  if (version === undefined || version === 0) {
    return sanitizeProfileFields(migrateV0ToV1(raw));
  }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    return createDefaultProfile();
  }
  if (version > PROFILE_VERSION) {
    return createDefaultProfile();
  }
  return sanitizeProfileFields(raw);
}

export function loadProfile(storage: ProfileStorage | null = getBrowserStorage()): CinderProfile {
  if (!storage) return createDefaultProfile();
  const stored = readStorage(PROFILE_STORAGE_KEY, storage);
  if (!stored) return createDefaultProfile();
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored) as unknown;
  } catch {
    return createDefaultProfile();
  }
  if (isRecord(parsed) && typeof parsed.version === 'number' && parsed.version > PROFILE_VERSION) {
    writeStorage(PROFILE_BACKUP_KEY, stored, storage);
    return createDefaultProfile();
  }
  return migrateProfile(parsed);
}

export function saveProfile(
  profile: CinderProfile,
  storage: ProfileStorage | null = getBrowserStorage(),
): void {
  if (!storage) return;
  writeStorage(PROFILE_STORAGE_KEY, JSON.stringify(profile), storage);
}

export function recordRun(profile: CinderProfile, summary: ProfileRunSummary): RunRecordResult {
  const previous = profile.bests[summary.difficulty];
  const newBestScore = summary.score > previous.bestScore;
  const newBestStage = summary.stage > previous.bestStage;
  const newFastestVictory =
    summary.outcome === 'victory' &&
    (previous.fastestVictoryMs === null || summary.timeMs < previous.fastestVictoryMs);

  const nextBest: RunBest = {
    runs: previous.runs + 1,
    victories: previous.victories + (summary.outcome === 'victory' ? 1 : 0),
    bestScore: Math.max(previous.bestScore, summary.score),
    bestStage: Math.max(previous.bestStage, summary.stage),
    bestBossesDefeated: Math.max(previous.bestBossesDefeated, summary.bossesDefeated),
    fastestVictoryMs: newFastestVictory ? summary.timeMs : previous.fastestVictoryMs,
  };

  return {
    profile: {
      ...profile,
      bests: { ...profile.bests, [summary.difficulty]: nextBest },
    },
    newBestScore,
    newBestStage,
    newFastestVictory,
  };
}

export function setLastDifficulty(
  profile: CinderProfile,
  difficulty: Difficulty,
): CinderProfile {
  if (profile.lastDifficulty === difficulty) return profile;
  return { ...profile, lastDifficulty: difficulty };
}

export function setProfileSettings(
  profile: CinderProfile,
  patch: Partial<ProfileSettings>,
): CinderProfile {
  const settings: ProfileSettings = { ...profile.settings, ...patch };
  if (
    settings.reducedMotion === profile.settings.reducedMotion &&
    settings.muted === profile.settings.muted
  ) {
    return profile;
  }
  return { ...profile, settings };
}

export function markHintSeen(
  profile: CinderProfile,
  hint: OnboardingHintId,
): CinderProfile {
  if (profile.seenHints.includes(hint)) return profile;
  return { ...profile, seenHints: [...profile.seenHints, hint] };
}

export function formatBestLine(best: RunBest): string {
  if (best.runs <= 0) return 'NO RUNS YET · SET THE FIRST SHIFT';
  const parts = [
    `BEST ${best.bestScore.toLocaleString('en-US')}`,
    `STAGE ${best.bestStage}/${STAGE_COUNT}`,
  ];
  if (best.fastestVictoryMs !== null) {
    parts.push(`WIN ${formatRunTime(best.fastestVictoryMs)}`);
  }
  return parts.join(' · ');
}
