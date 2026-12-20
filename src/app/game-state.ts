import { createCameraState, type CameraState } from '../render/camera';
import { ParticlePool } from '../render/particles';
import { createFixedStepLoopState, type FixedStepLoopState } from '../sim/loop';
import { EMPTY_GAMEPAD_INPUT, type GamepadInput } from '../ui/gamepad';
import { createTitleScreenState, type TitleScreenState } from '../ui/title-screen';
import type { OnboardingHintId } from '../onboarding';
import type { CinderProfile, RunRecordResult } from '../profile';

export interface ActiveOnboardingHint {
  id: OnboardingHintId;
  remainingMs: number;
}

export interface GameState {
  screen: TitleScreenState;
  loop: FixedStepLoopState;
  paused: boolean;
  queuedSurge: boolean;
  gamepadSurgeQueued: boolean;
  gamepad: GamepadInput;
  queuedUpgrades: number[];
  queuedRestart: boolean;
  lastActiveWave: number;
  bestChain: number;
  endedAtMs: number;
  hitStopMs: number;
  camera: CameraState;
  particles: ParticlePool;
  damageFlashMs: number;
  powerUpFlashMs: number;
  shieldFlashMs: number;
  grazeFlashMs: number;
  showFps: boolean;
  upgradeSelection: number;
  hint: ActiveOnboardingHint | null;
  queuedHints: OnboardingHintId[];
  runRecord: RunRecordResult | null;
}

export interface GameInputState {
  pressed: {
    w: boolean;
    a: boolean;
    s: boolean;
    d: boolean;
  };
  mouse: {
    x: number;
    y: number;
    down: boolean;
  };
}

export function createGameInputState(): GameInputState {
  return {
    pressed: { w: false, a: false, s: false, d: false },
    mouse: { x: 640, y: 360, down: false },
  };
}

export function createGameState(
  profile: CinderProfile,
  options: { showFps: boolean; particleBudget: number; initialWave: number },
): GameState {
  return {
    screen: createTitleScreenState(profile.lastDifficulty ?? 'normal'),
    loop: createFixedStepLoopState(),
    paused: false,
    queuedSurge: false,
    gamepadSurgeQueued: false,
    gamepad: { ...EMPTY_GAMEPAD_INPUT },
    queuedUpgrades: [],
    queuedRestart: false,
    lastActiveWave: options.initialWave,
    bestChain: 0,
    endedAtMs: 0,
    hitStopMs: 0,
    camera: { ...createCameraState(), reducedMotion: profile.settings.reducedMotion },
    particles: new ParticlePool(options.particleBudget),
    damageFlashMs: 0,
    powerUpFlashMs: 0,
    shieldFlashMs: 0,
    grazeFlashMs: 0,
    showFps: options.showFps,
    upgradeSelection: 0,
    hint: null,
    queuedHints: [],
    runRecord: null,
  };
}
