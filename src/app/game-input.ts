import type { AudioEngine } from '../audio/sfx';
import { createInputFrame } from '../sim/world';
import { DIFFICULTY_OPTIONS, UPGRADE_AXES, type Difficulty } from '../sim/contracts';
import type { World } from '../sim/state';
import {
  aimVectorFromPlayerToPointer,
  canvasPointFromClient,
  difficultyOptionIndexAt,
  upgradeAxisIndexAt,
} from '../ui/pointer';
import { mapGamepad, type GamepadInput } from '../ui/gamepad';
import {
  cycleDifficulty,
  difficultyFromTitleKey,
  difficultyStepForKey,
  isTitleStartKey,
} from '../ui/title-screen';
import type { GameInputState, GameState } from './game-state';

export interface GameInputHost {
  readonly canvas: HTMLCanvasElement;
  readonly state: GameState;
  readonly input: GameInputState;
  readonly world: World;
  readonly audio: AudioEngine;
  startGame(): void;
  setPaused(paused: boolean): void;
  setTitleDifficulty(difficulty: Difficulty): void;
  requestLevelAxis(index: number): void;
  requestRestart(): void;
  returnToTitleFromRun(): void;
  toggleFullscreen(): Promise<void>;
  setReducedMotion(reducedMotion: boolean): void;
  toggleMuted(): void;
  clearHeldInputs(): void;
}

export class GameInputController {
  constructor(private readonly host: GameInputHost) {}

  readGamepadInput(): GamepadInput {
    const gamepads = navigator.getGamepads?.() ?? [];
    const active = Array.from(gamepads).find(
      (candidate): candidate is Gamepad => candidate !== null && candidate.connected,
    );
    return mapGamepad(active);
  }

  buildInputFrame(
    tick: number,
    player: { x: number; y: number },
    gamepad: GamepadInput,
    surge: boolean,
  ): ReturnType<typeof createInputFrame> {
    const { pressed, mouse } = this.host.input;
    const keyboardMoveX = (pressed.d ? 1 : 0) - (pressed.a ? 1 : 0);
    const keyboardMoveY = (pressed.s ? 1 : 0) - (pressed.w ? 1 : 0);
    const aim = gamepad.hasAim
      ? { x: gamepad.aimX, y: gamepad.aimY }
      : aimVectorFromPlayerToPointer(
          { x: player.x, y: player.y },
          { x: mouse.x, y: mouse.y },
        );

    return createInputFrame(tick, {
      moveX: clampInput(keyboardMoveX + gamepad.moveX),
      moveY: clampInput(keyboardMoveY + gamepad.moveY),
      aimX: aim.x,
      aimY: aim.y,
      fire: mouse.down || gamepad.fire,
      surge,
    });
  }

  handleGamepadUi(previous: GamepadInput, current: GamepadInput): void {
    const { audio, state, world } = this.host;
    if (
      current.connected &&
      (current.fire || current.surge || current.confirm || current.start)
    ) {
      audio.unlock();
    }

    if (current.start && !previous.start && !current.confirm) {
      if (world.state.status === 'playing') {
        this.host.setPaused(!state.paused);
      } else {
        this.host.requestRestart();
      }
      return;
    }

    if (state.paused || world.state.status !== 'playing') return;

    if (current.menuNext && !previous.menuNext) {
      state.upgradeSelection = (state.upgradeSelection + 1) % UPGRADE_AXES.length;
      audio.playEffect('menu_move');
    }
    if (current.menuPrevious && !previous.menuPrevious) {
      state.upgradeSelection =
        (state.upgradeSelection - 1 + UPGRADE_AXES.length) % UPGRADE_AXES.length;
      audio.playEffect('menu_move');
    }
    if (current.confirm && !previous.confirm) {
      this.host.requestLevelAxis(state.upgradeSelection);
    }
  }

  private handleKey(event: KeyboardEvent, isPressed: boolean): void {
    const { state, world, input, audio } = this.host;
    if (isPressed && event.repeat) return;
    const key = event.key.toLowerCase();

    if (isPressed && (key === 'p' || key === 'escape')) {
      if (state.screen.phase === 'playing' && world.state.status === 'playing') {
        event.preventDefault();
        this.host.setPaused(!state.paused);
      }
      return;
    }

    if (!state.paused) {
      if (key === 'w' || key === 'arrowup') input.pressed.w = isPressed;
      if (key === 'a' || key === 'arrowleft') input.pressed.a = isPressed;
      if (key === 's' || key === 'arrowdown') input.pressed.s = isPressed;
      if (key === 'd' || key === 'arrowright') input.pressed.d = isPressed;
    }
    if (state.paused) return;

    if (world.state.status !== 'playing') {
      if (!isPressed) return;
      if (key === 'r') this.host.requestRestart();
      if (key === 'enter') this.host.returnToTitleFromRun();
      return;
    }
    if (!isPressed) return;

    if (isPressed && key === 'q') {
      state.upgradeSelection = (state.upgradeSelection - 1 + UPGRADE_AXES.length) % UPGRADE_AXES.length;
      audio.playEffect('menu_move');
    }
    if (isPressed && key === 'e') {
      state.upgradeSelection = (state.upgradeSelection + 1) % UPGRADE_AXES.length;
      audio.playEffect('menu_move');
    }
    if (isPressed && key === 'enter') {
      this.host.requestLevelAxis(state.upgradeSelection);
    }
    if (isPressed && /^[1-5]$/.test(key)) {
      this.host.requestLevelAxis(Number(key) - 1);
    }

    if (key === ' ') {
      state.queuedSurge = true;
    }
    if (key === 'r') {
      this.host.requestRestart();
    }
  }

  onKeyDown(event: KeyboardEvent): void {
    const { state, audio } = this.host;
    audio.unlock();
    if (event.repeat) return;
    const key = event.key.toLowerCase();

    if (key === 'f') {
      event.preventDefault();
      void this.host.toggleFullscreen();
      return;
    }
    if (key === 'm') {
      this.host.setReducedMotion(!state.camera.reducedMotion);
      return;
    }
    if (key === 'n') {
      this.host.toggleMuted();
      return;
    }

    if (state.screen.phase === 'title') {
      if (isTitleStartKey(event.key)) {
        event.preventDefault();
        this.host.startGame();
        return;
      }
      const directDifficulty = difficultyFromTitleKey(key);
      if (directDifficulty) {
        event.preventDefault();
        this.host.setTitleDifficulty(directDifficulty);
        return;
      }
      const difficultyStep = difficultyStepForKey(key);
      if (difficultyStep !== 0) {
        event.preventDefault();
        this.host.setTitleDifficulty(cycleDifficulty(state.screen.difficulty, difficultyStep));
      }
      return;
    }
    this.handleKey(event, true);
  }

  onKeyUp(event: KeyboardEvent): void {
    this.handleKey(event, false);
  }

  onMouseMove(clientX: number, clientY: number): void {
    const { canvas, input } = this.host;
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((clientY - rect.top) / rect.height) * canvas.height;
  }

  private canvasPointAtClient(clientX: number, clientY: number) {
    const rect = this.host.canvas.getBoundingClientRect();
    return canvasPointFromClient(
      clientX,
      clientY,
      rect,
      this.host.canvas.width,
      this.host.canvas.height,
    );
  }

  private levelAxisAt(clientX: number, clientY: number): boolean {
    const point = this.canvasPointAtClient(clientX, clientY);
    const index = upgradeAxisIndexAt(point, UPGRADE_AXES.length);
    if (index < 0) return false;
    this.host.state.upgradeSelection = index;
    this.host.requestLevelAxis(index);
    return true;
  }

  onPointerDown(event: PointerEvent): void {
    const { state, world, input, audio } = this.host;
    audio.unlock();
    if (state.screen.phase === 'title') {
      const point = this.canvasPointAtClient(event.clientX, event.clientY);
      const difficultyIndex = difficultyOptionIndexAt(point, DIFFICULTY_OPTIONS.length);
      if (difficultyIndex >= 0) {
        event.preventDefault();
        this.host.setTitleDifficulty(DIFFICULTY_OPTIONS[difficultyIndex]);
        return;
      }
      event.preventDefault();
      this.host.startGame();
      return;
    }
    if (state.paused) {
      event.preventDefault();
      this.host.setPaused(false);
      return;
    }
    if (world.state.status !== 'playing') {
      event.preventDefault();
      this.host.returnToTitleFromRun();
      return;
    }
    if (this.levelAxisAt(event.clientX, event.clientY)) {
      event.preventDefault();
      input.mouse.down = false;
      return;
    }
    input.mouse.down = true;
  }

  onPointerUp(): void {
    this.host.input.mouse.down = false;
  }

  onPointerCancel(): void {
    this.host.input.mouse.down = false;
  }

  onBlur(): void {
    this.host.clearHeldInputs();
    this.host.setPaused(true);
  }

  onVisibilityChange(hidden: boolean): void {
    if (!hidden) return;
    this.host.clearHeldInputs();
    this.host.setPaused(true);
  }
}

function clampInput(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
