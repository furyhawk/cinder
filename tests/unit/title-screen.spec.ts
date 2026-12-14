import { describe, expect, it } from 'vitest';
import { EMPTY_GAMEPAD_INPUT, type GamepadInput } from '../../src/ui/gamepad';
import {
  cycleDifficulty,
  createTitleScreenState,
  difficultyFromTitleKey,
  difficultyStepForKey,
  isTitleStartGamepadInput,
  isTitleStartKey,
  returnToTitle,
  startGameFromTitle,
} from '../../src/ui/title-screen';

function gamepad(overrides: Partial<GamepadInput> = {}): GamepadInput {
  return { ...EMPTY_GAMEPAD_INPUT, connected: true, ...overrides };
}

describe('title screen', () => {
  it('starts on the title screen and only transitions once', () => {
    const screen = createTitleScreenState();

    expect(screen.phase).toBe('title');
    expect(screen.difficulty).toBe('normal');
    expect(startGameFromTitle(screen)).toBe(true);
    expect(screen.phase).toBe('playing');
    expect(startGameFromTitle(screen)).toBe(false);
  });

  it('returns to the title without losing the chosen difficulty', () => {
    const screen = createTitleScreenState('hard');

    expect(returnToTitle(screen)).toBe(false);
    expect(startGameFromTitle(screen)).toBe(true);
    expect(returnToTitle(screen)).toBe(true);
    expect(screen.phase).toBe('title');
    expect(screen.difficulty).toBe('hard');
  });

  it('accepts keyboard and pointer start inputs', () => {
    expect(isTitleStartKey('Enter')).toBe(true);
    expect(isTitleStartKey(' ')).toBe(true);
    expect(isTitleStartKey('a')).toBe(false);
  });

  it('starts on a new gamepad confirm or start press', () => {
    expect(isTitleStartGamepadInput(EMPTY_GAMEPAD_INPUT, gamepad({ confirm: true }))).toBe(true);
    expect(isTitleStartGamepadInput(EMPTY_GAMEPAD_INPUT, gamepad({ start: true }))).toBe(true);
    expect(isTitleStartGamepadInput(gamepad({ confirm: true }), gamepad({ confirm: true }))).toBe(false);
  });

  it('navigates difficulty with horizontal keys and number shortcuts', () => {
    expect(difficultyStepForKey('a')).toBe(-1);
    expect(difficultyStepForKey('ArrowLeft')).toBe(-1);
    expect(difficultyStepForKey('d')).toBe(1);
    expect(difficultyStepForKey('ArrowRight')).toBe(1);
    expect(difficultyStepForKey('Enter')).toBe(0);

    expect(difficultyFromTitleKey('1')).toBe('easy');
    expect(difficultyFromTitleKey('2')).toBe('normal');
    expect(difficultyFromTitleKey('3')).toBe('hard');
    expect(difficultyFromTitleKey('4')).toBeNull();
    expect(difficultyFromTitleKey('a')).toBeNull();
  });

  it('cycles difficulty in both directions and wraps at the ends', () => {
    expect(cycleDifficulty('easy', -1)).toBe('hard');
    expect(cycleDifficulty('normal', -1)).toBe('easy');
    expect(cycleDifficulty('normal', 1)).toBe('hard');
    expect(cycleDifficulty('hard', 1)).toBe('easy');
    expect(cycleDifficulty('normal', 20)).toBe('hard');
  });
});
