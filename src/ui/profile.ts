import { STAGE_COUNT, type Difficulty } from '../sim/world';
import { formatRunTime, type RunSummary } from './run-summary';
import { DIFFICULTY_OPTIONS } from './title-screen';
import {
  ONBOARDING_HINT_IDS,
  type OnboardingHintId,
} from './onboarding';

export const PROFILE_STORAGE_KEY = 'cinder.profile.v1';
export const PROFILE_VERSION = 1;

export interface ProfileStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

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

export interface RunRecordResult {
  profile: CinderProfile;
  newBestScore: boolean;
  newBestStage: boolean;
  newFastestVictory: boolean;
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
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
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

function parseProfile(raw: unknown): CinderProfile {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const bestsSource =
    typeof source.bests === 'object' && source.bests !== null
      ? (source.bests as Record<string, unknown>)
      : {};
  const settingsSource =
    typeof source.settings === 'object' && source.settings !== null
      ? (source.settings as Record<string, unknown>)
      : {};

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

function browserStorage(): ProfileStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadProfile(storage: ProfileStorage | null = browserStorage()): CinderProfile {
  if (!storage) return createDefaultProfile();
  try {
    const stored = storage.getItem(PROFILE_STORAGE_KEY);
    if (!stored) return createDefaultProfile();
    return parseProfile(JSON.parse(stored) as unknown);
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(
  profile: CinderProfile,
  storage: ProfileStorage | null = browserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Storage can be unavailable or full in private browsing; the run still works.
  }
}

export function recordRun(profile: CinderProfile, summary: RunSummary): RunRecordResult {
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
