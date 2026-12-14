import type { GamepadInput } from './gamepad';
import type { Difficulty } from '../sim/world';

export type GameScreenPhase = 'title' | 'playing';

export interface TitleScreenState {
  phase: GameScreenPhase;
  /** Difficulty used the next time a run is started from the title screen. */
  difficulty: Difficulty;
}

export const DIFFICULTY_OPTIONS: readonly Difficulty[] = ['easy', 'normal', 'hard'];

export const DIFFICULTY_LABELS: Readonly<Record<Difficulty, string>> = {
  easy: 'EASY',
  normal: 'NORMAL',
  hard: 'HARD',
};

export const DIFFICULTY_DETAILS: Readonly<Record<Difficulty, string>> = {
  easy: 'LIGHTER SWARMS · SLOWER SHOTS',
  normal: 'THE INTENDED SHIFT',
  hard: 'DENSER FIRE · GEN 2 WARDEN',
};

export function createTitleScreenState(difficulty: Difficulty = 'normal'): TitleScreenState {
  return { phase: 'title', difficulty };
}

export function startGameFromTitle(state: TitleScreenState): boolean {
  if (state.phase !== 'title') return false;
  state.phase = 'playing';
  return true;
}

export function returnToTitle(state: TitleScreenState): boolean {
  if (state.phase !== 'playing') return false;
  state.phase = 'title';
  return true;
}

export function isTitleStartKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized === 'enter' || normalized === ' ' || normalized === 'spacebar';
}

/** Horizontal title-menu navigation for both compact and extended keyboards. */
export function difficultyStepForKey(key: string): -1 | 0 | 1 {
  const normalized = key.toLowerCase();
  if (normalized === 'a' || normalized === 'arrowleft') return -1;
  if (normalized === 'd' || normalized === 'arrowright') return 1;
  return 0;
}

/** Number keys pick a difficulty directly while the title screen is open. */
export function difficultyFromTitleKey(key: string): Difficulty | null {
  const index = Number(key) - 1;
  if (!Number.isInteger(index) || index < 0 || index >= DIFFICULTY_OPTIONS.length) return null;
  return DIFFICULTY_OPTIONS[index];
}

export function cycleDifficulty(current: Difficulty, step: number): Difficulty {
  const index = DIFFICULTY_OPTIONS.indexOf(current);
  const safeIndex = index < 0 ? 0 : index;
  const nextIndex =
    (safeIndex + Math.max(-1, Math.min(1, Math.sign(step))) + DIFFICULTY_OPTIONS.length) %
    DIFFICULTY_OPTIONS.length;
  return DIFFICULTY_OPTIONS[nextIndex];
}

export function isTitleStartGamepadInput(
  previous: GamepadInput,
  current: GamepadInput,
): boolean {
  if (!current.connected) return false;
  return (
    (current.confirm && !previous.confirm) ||
    (current.start && !previous.start)
  );
}
