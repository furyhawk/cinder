import { AudioEngine } from '../audio/sfx';
import { BUILD_INFO } from '../build-info';
import { createGameInputState, createGameState, type GameInputState, type GameState } from './game-state';
import { GameInputController } from './game-input';
import { feedbackForSimEvent } from './feedback';
import type { SimEvent } from '../sim/events';
import { finalizeRun, onboardingTriggersForStep } from './run-session';
import { createWorld, UPGRADE_AXES, upgradeAxisCost } from '../sim/world';
import type { Difficulty, UpgradeAxis } from '../sim/contracts';
import type { World } from '../sim/state';
import { createFixedStepLoopState, updateFixedStepLoop } from '../sim/loop';
import { ticksToMs } from '../sim/tick';
import { addTrauma, createCameraState, stepCamera } from '../render/camera';
import { renderFrame } from '../render/frame-renderer';
import type { RenderScene } from '../render/render-scene';
import { TelemetrySession } from '../telemetry';
import { createRunId } from '../telemetry/run-id';
import {
  cycleDifficulty,
  isTitleStartGamepadInput,
  returnToTitle,
  startGameFromTitle,
} from '../ui/title-screen';
import { createRunSummary } from '../ui/run-summary';
import {
  hintForTrigger,
  hintTextFor,
  onboardingHintById,
  type OnboardingHintId,
  type OnboardingTrigger,
} from '../onboarding';
import {
  formatBestLine,
  loadProfile,
  markHintSeen,
  saveProfile,
  setLastDifficulty,
  setProfileSettings,
  type CinderProfile,
} from '../profile';
import { TUNING } from '../data/content';

type CinderDebugBridge = {
  world: World;
  runtime: GameState;
  mouse: GameInputState['mouse'];
  audio: AudioEngine;
};

export interface GameAppOptions {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  debugMode: boolean;
}

export class GameApp {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly debugMode: boolean;
  world: World;
  telemetry: TelemetrySession;
  readonly audio: AudioEngine;
  profile: CinderProfile;
  readonly state: GameState;
  readonly input: GameInputState;
  readonly inputController: GameInputController;

  private fpsWindowStartedAt = 0;
  private fpsWindowFrames = 0;
  private displayedFps = 0;
  private profileDirty = false;

  constructor(options: GameAppOptions) {
    this.canvas = options.canvas;
    this.context = options.context;
    this.debugMode = options.debugMode;
    this.world = createWorld('cinder', 'normal');
    this.telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
    this.audio = new AudioEngine();
    this.profile = loadProfile();
    this.audio.setMuted(this.profile.settings.muted);
    this.state = createGameState(this.profile, {
      showFps: options.debugMode,
      particleBudget: TUNING.particleBudget,
      initialWave: this.world.state.activeWave,
    });
    this.input = createGameInputState();
    this.inputController = new GameInputController(this);
    this.publishDebugBridge();
  }

  private publishDebugBridge(): void {
    if (!this.debugMode) return;
    (
      window as typeof window & {
        __cinderDebug?: CinderDebugBridge;
      }
    ).__cinderDebug = {
      world: this.world,
      runtime: this.state,
      mouse: this.input.mouse,
      audio: this.audio,
    };
  }

  startGame(): void {
    if (!startGameFromTitle(this.state.screen)) return;

    this.updateProfile(setLastDifficulty(this.profile, this.state.screen.difficulty));
    this.world = createWorld('cinder', this.state.screen.difficulty);
    this.publishDebugBridge();
    this.resetTransientRunState();
    this.telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
    this.telemetry.emitRunStart(this.world.state);
    this.triggerOnboardingHint('run_start');
  }

  /** Resets frame/presentation state without changing the player's settings. */
  private resetTransientRunState(): void {
    const reducedMotion = this.state.camera.reducedMotion;
    this.state.loop = createFixedStepLoopState();
    this.state.paused = false;
    this.state.queuedSurge = false;
    this.state.gamepadSurgeQueued = false;
    this.state.queuedUpgrades.length = 0;
    this.state.queuedRestart = false;
    this.state.lastActiveWave = this.world.state.activeWave;
    this.state.bestChain = 0;
    this.state.endedAtMs = 0;
    this.state.hitStopMs = 0;
    this.state.camera = { ...createCameraState(), reducedMotion };
    this.state.particles.clear();
    this.state.damageFlashMs = 0;
    this.state.powerUpFlashMs = 0;
    this.state.shieldFlashMs = 0;
    this.state.grazeFlashMs = 0;
    this.state.upgradeSelection = 0;
    this.state.hint = null;
    this.state.queuedHints.length = 0;
    this.state.runRecord = null;
    this.input.mouse.down = false;
    this.input.pressed.w = false;
    this.input.pressed.a = false;
    this.input.pressed.s = false;
    this.input.pressed.d = false;
  }

  private buildRenderScene(): RenderScene {
    const summary = createRunSummary(this.world.state, this.state.bestChain);
    const selectedDifficulty = this.state.screen.difficulty;
    const titleBest = this.profile.bests[selectedDifficulty];
    const recapBest = summary ? this.profile.bests[summary.difficulty] : null;
    const record = this.state.runRecord;
    const onboardingHintText = this.state.hint
      ? hintTextFor(this.state.hint.id, this.state.gamepad.connected)
      : null;

    return {
      context: this.context,
      canvas: this.canvas,
      world: this.world,
      runtime: this.state,
      audioMuted: this.audio.muted,
      mouse: this.input.mouse,
      displayedFps: this.displayedFps,
      debugMode: this.debugMode,
      titleBestLine: formatBestLine(titleBest),
      titleBestHasRuns: titleBest.runs > 0,
      recap: {
        summary,
        bestLine: recapBest ? formatBestLine(recapBest) : '',
        newRecord:
          record !== null &&
          (record.newBestScore || record.newBestStage || record.newFastestVictory),
      },
      onboardingHintText,
    };
  }

  render(): void {
    renderFrame(this.buildRenderScene());
  }

  runFrame(timestamp: number): void {
    try {
      this.runFrameInternal(timestamp);
    } finally {
      this.flushProfileSave();
    }
  }

  private runFrameInternal(timestamp: number): void {
    if (this.fpsWindowStartedAt === 0) this.fpsWindowStartedAt = timestamp;
    this.fpsWindowFrames += 1;
    const fpsElapsed = timestamp - this.fpsWindowStartedAt;
    if (fpsElapsed >= 250) {
      this.displayedFps = Math.round((this.fpsWindowFrames * 1000) / fpsElapsed);
      this.fpsWindowFrames = 0;
      this.fpsWindowStartedAt = timestamp;
    }

    const previousGamepad = this.state.gamepad;
    const currentGamepad = this.inputController.readGamepadInput();

    if (this.state.screen.phase === 'title') {
      this.state.gamepad = currentGamepad;
      if (isTitleStartGamepadInput(previousGamepad, currentGamepad)) {
        this.audio.unlock();
        this.startGame();
      } else if (currentGamepad.menuNext && !previousGamepad.menuNext) {
        this.setTitleDifficulty(cycleDifficulty(this.state.screen.difficulty, 1));
      } else if (currentGamepad.menuPrevious && !previousGamepad.menuPrevious) {
        this.setTitleDifficulty(cycleDifficulty(this.state.screen.difficulty, -1));
      }
      this.render();
      return;
    }

    if (this.state.paused) {
      this.inputController.handleGamepadUi(previousGamepad, currentGamepad);
      this.state.gamepad = currentGamepad;
      this.audio.updateMusic(
        this.world.state.tick,
        this.world.state.boss?.active ?? false,
        true,
        this.world.state.activeWave,
      );
      this.render();
      return;
    }

    const loopResult = updateFixedStepLoop(this.state.loop, timestamp, {
      tickRateHz: TUNING.tickRateHz,
      maxCatchUpSteps: 5,
    });
    this.state.loop = loopResult.state;
    this.state.camera = stepCamera(this.state.camera, loopResult.stepDtMs, this.world.state.tick);
    this.state.particles.step(loopResult.stepDtMs);
    this.state.damageFlashMs = Math.max(0, this.state.damageFlashMs - loopResult.stepDtMs);
    this.state.powerUpFlashMs = Math.max(0, this.state.powerUpFlashMs - loopResult.stepDtMs);
    this.state.shieldFlashMs = Math.max(0, this.state.shieldFlashMs - loopResult.stepDtMs);
    this.state.grazeFlashMs = Math.max(0, this.state.grazeFlashMs - loopResult.stepDtMs);
    this.stepOnboardingHint(ticksToMs(loopResult.steps));

    this.inputController.handleGamepadUi(previousGamepad, currentGamepad);
    this.state.gamepad = currentGamepad;
    if (currentGamepad.surge && !previousGamepad.surge) {
      this.state.gamepadSurgeQueued = true;
    }

    this.audio.updateMusic(
      this.world.state.tick,
      this.world.state.boss?.active ?? false,
      this.world.state.status !== 'playing',
      this.world.state.activeWave,
    );

    if (this.state.hitStopMs > 0) {
      this.state.hitStopMs = Math.max(0, this.state.hitStopMs - loopResult.stepDtMs);
      this.render();
      return;
    }

    for (let step = 0; step < loopResult.steps; step += 1) {
      this.consumeQueuedIntents();
      const tick = this.world.state.tick;
      const input = this.inputController.buildInputFrame(
        tick,
        this.world.state.player,
        this.state.gamepad,
        this.state.queuedSurge || this.state.gamepadSurgeQueued,
      );
      this.state.queuedSurge = false;
      this.state.gamepadSurgeQueued = false;
      if (this.world.state.status === 'playing') {
        const events = this.world.step(input);
        this.telemetry.emitSimEvents(this.world.state, events);
        this.state.bestChain = Math.max(this.state.bestChain, this.world.state.chain.count);
        for (const event of events) {
          const feedback = feedbackForSimEvent(event, TUNING.hitStopOnKillMs);
          if (feedback.sound) this.audio.playEffect(feedback.sound);
          for (const particle of feedback.particles) {
            this.state.particles.add(particle);
          }
          if (feedback.trauma > 0) {
            this.state.camera = addTrauma(this.state.camera, feedback.trauma);
          }
          this.state.damageFlashMs = Math.max(this.state.damageFlashMs, feedback.damageFlashMs);
          this.state.powerUpFlashMs = Math.max(this.state.powerUpFlashMs, feedback.powerUpFlashMs);
          this.state.shieldFlashMs = Math.max(this.state.shieldFlashMs, feedback.shieldFlashMs);
          this.state.grazeFlashMs = Math.max(this.state.grazeFlashMs, feedback.grazeFlashMs);
          this.state.hitStopMs = Math.max(this.state.hitStopMs, feedback.hitStopMs);
        }

        for (const trigger of onboardingTriggersForStep(events, this.world.state)) {
          this.triggerOnboardingHint(trigger);
        }

        const activeWave = this.world.state.activeWave;
        if (activeWave !== this.state.lastActiveWave) {
          if (activeWave > 0) {
            this.telemetry.emit('wave_start', {
              waveId: `wave_${String(activeWave).padStart(2, '0')}`,
              threatSpent: this.world.state.enemies.length,
              durationMs: this.world.state.waveTimer,
            });
            this.audio.playEffect('wave_start');
          }
          this.state.lastActiveWave = activeWave;
        }

        const runEnded = events.find(
          (event): event is Extract<SimEvent, { type: 'run_ended' }> =>
            event.type === 'run_ended',
        );
        if (runEnded && this.state.runRecord === null) {
          const outcome = runEnded.data.outcome;
          this.telemetry.emitRunEnd(this.world.state, outcome);
          this.telemetry.flush();
          this.state.endedAtMs = performance.now();
          const finalized = finalizeRun(this.profile, this.world.state, this.state.bestChain);
          if (finalized) {
            this.updateProfile(finalized.profile);
            this.state.runRecord = finalized.record;
          }
        }
      }
    }

    this.render();
  }

  private updateProfile(next: CinderProfile): void {
    if (next === this.profile) return;
    this.profile = next;
    this.profileDirty = true;
  }

  private flushProfileSave(): void {
    if (!this.profileDirty) return;
    this.profileDirty = false;
    saveProfile(this.profile);
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.state.camera = { ...this.state.camera, reducedMotion };
    this.updateProfile(setProfileSettings(this.profile, { reducedMotion }));
  }

  toggleMuted(): void {
    this.audio.toggleMuted();
    this.updateProfile(setProfileSettings(this.profile, { muted: this.audio.muted }));
  }

  private showOnboardingHint(id: OnboardingHintId): void {
    const definition = onboardingHintById(id);
    if (!definition) return;
    this.state.hint = { id, remainingMs: definition.durationMs };
  }

  private triggerOnboardingHint(trigger: OnboardingTrigger): void {
    if (this.state.screen.phase !== 'playing' || this.state.paused) return;
    if (this.world.state.status !== 'playing') return;
    const hint = hintForTrigger(trigger, this.profile.seenHints);
    if (!hint) return;
    this.updateProfile(markHintSeen(this.profile, hint.id));
    if (this.state.hint) {
      this.state.queuedHints.push(hint.id);
    } else {
      this.showOnboardingHint(hint.id);
    }
  }

  private stepOnboardingHint(dtMs: number): void {
    if (!this.state.hint) {
      const nextHint = this.state.queuedHints.shift();
      if (nextHint) this.showOnboardingHint(nextHint);
      return;
    }
    this.state.hint.remainingMs -= dtMs;
    if (this.state.hint.remainingMs <= 0) {
      this.state.hint = null;
      const nextHint = this.state.queuedHints.shift();
      if (nextHint) this.showOnboardingHint(nextHint);
    }
  }

  requestLevelAxis(index: number): void {
    if (!UPGRADE_AXES[index]) return;
    this.state.queuedUpgrades.push(index);
  }

  private performLevelAxis(index: number): boolean {
    const axis: UpgradeAxis | undefined = UPGRADE_AXES[index];
    if (!axis) return false;

    const cost = upgradeAxisCost(axis, this.world.state.axisLevels[axis]);
    if (this.world.state.xp < cost) return false;

    this.world.applyUpgrade(axis);
    this.state.upgradeSelection = index;
    this.audio.playEffect('upgrade');
    this.telemetry.emit('upgrade_bought', {
      nodeId: axis,
      axis,
      tokensSpent: cost,
    });
    return true;
  }

  requestRestart(): void {
    this.state.queuedRestart = true;
  }

  private performRestart(): void {
    if (this.state.endedAtMs > 0) {
      this.telemetry.emitRestart(
        Math.max(0, Math.floor(performance.now() - this.state.endedAtMs)),
      );
    }
    this.telemetry.flush();
    this.world.restart();
    this.audio.playEffect('restart');
    this.resetTransientRunState();
    this.telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
    this.telemetry.emitRunStart(this.world.state);
    this.triggerOnboardingHint('run_start');
  }

  /** One-shot DOM/gamepad intents are consumed only inside fixed simulation steps. */
  private consumeQueuedIntents(): void {
    if (this.state.queuedRestart) {
      this.performRestart();
    }
    while (this.state.queuedUpgrades.length > 0) {
      const index = this.state.queuedUpgrades.shift()!;
      this.performLevelAxis(index);
    }
  }

  clearHeldInputs(): void {
    this.input.mouse.down = false;
    this.input.pressed.w = false;
    this.input.pressed.a = false;
    this.input.pressed.s = false;
    this.input.pressed.d = false;
    this.state.queuedSurge = false;
    this.state.gamepadSurgeQueued = false;
  }

  setPaused(paused: boolean): void {
    if (this.state.screen.phase !== 'playing' || this.world.state.status !== 'playing') return;
    if (this.state.paused === paused) return;
    this.state.paused = paused;
    // A fresh loop clock prevents a long pause from being replayed as catch-up
    // simulation steps when play resumes.
    this.state.loop = createFixedStepLoopState();
    this.state.hitStopMs = 0;
    this.state.queuedUpgrades.length = 0;
    this.clearHeldInputs();
    this.audio.playEffect(paused ? 'menu_move' : 'menu_confirm');
  }

  returnToTitleFromRun(): void {
    if (!returnToTitle(this.state.screen)) return;
    this.resetTransientRunState();
    this.audio.playEffect('menu_move');
  }

  setTitleDifficulty(difficulty: Difficulty): void {
    if (this.state.screen.phase !== 'title' || this.state.screen.difficulty === difficulty) return;
    this.state.screen.difficulty = difficulty;
    this.updateProfile(setLastDifficulty(this.profile, difficulty));
    this.audio.playEffect('menu_move');
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fullscreen can be rejected in embedded frames or without a user gesture.
    }
  }

}
