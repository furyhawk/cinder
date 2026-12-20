import './style.css';
import {
  BOSS_SPAWN_X,
  BOSS_SPAWN_Y,
  createInputFrame,
  createWorld,
  ENEMY_SPAWN_WARNING_MS,
  stageDefinitionFor,
  UPGRADE_AXES,
  UPGRADE_AXIS_DEFINITIONS,
  upgradeAxisCost,
  type Difficulty,
  type UpgradeAxis,
} from './sim/world';
import { createFixedStepLoopState, updateFixedStepLoop } from './sim/loop';
import { TelemetrySession } from './telemetry';
import { createRunId } from './telemetry/run-id';
import { addTrauma, createCameraState, stepCamera } from './render/camera';
import { computeTelegraphCue } from './render/telegraph';
import { ParticlePool } from './render/particles';
import { cameraTraumaForSimEvent, particlesForSimEvent } from './render/effects';
import { foundryLayouts } from './sim/arena/layouts';
import {
  UPGRADE_AXIS_LAYOUT,
  aimVectorFromPlayerToPointer,
  canvasPointFromClient,
  DIFFICULTY_SELECTOR_LAYOUT,
  difficultyOptionIndexAt,
  upgradeAxisIndexAt,
} from './ui/pointer';
import { EMPTY_GAMEPAD_INPUT, mapGamepad, type GamepadInput } from './ui/gamepad';
import {
  cycleDifficulty,
  createTitleScreenState,
  DIFFICULTY_DETAILS,
  DIFFICULTY_LABELS,
  DIFFICULTY_OPTIONS,
  difficultyFromTitleKey,
  difficultyStepForKey,
  isTitleStartGamepadInput,
  isTitleStartKey,
  returnToTitle,
  startGameFromTitle,
} from './ui/title-screen';
import { createRunSummary, formatRunTime } from './ui/run-summary';
import {
  hintForTrigger,
  hintTextFor,
  onboardingHintById,
  type OnboardingHintId,
  type OnboardingTrigger,
} from './ui/onboarding';
import {
  formatBestLine,
  loadProfile,
  markHintSeen,
  recordRun,
  saveProfile,
  setLastDifficulty,
  setProfileSettings,
  type CinderProfile,
  type RunRecordResult,
} from './ui/profile';
import { AudioEngine } from './audio/sfx';
import { soundForSimEvent } from './audio/event-map';
import { MUSIC_BPM } from './audio/music';
import { powerUpDefinition } from './sim/powerups';
import { BUILD_INFO, formatBuildLabel } from './build-info';
import tuningData from './data/tuning.json';
import {
  ENEMY_COLORS,
  NEON,
  POWER_UP_COLORS,
  PROJECTILE_COLORS,
  withAlpha,
} from './render/theme';

const canvas = document.createElement('canvas');
canvas.width = 1280;
canvas.height = 720;
const rawContext = canvas.getContext('2d');
if (!rawContext) {
  throw new Error('Unable to create 2D context for canvas.');
}
const context: CanvasRenderingContext2D = rawContext;

document.body.appendChild(canvas);
const debugMode = new URLSearchParams(window.location.search).has('debug');
const TUNING = tuningData as unknown as {
  tickRateHz: number;
  particleBudget: number;
  hitStopOnKillMs: number;
};
let fpsWindowStartedAt = 0;
let fpsWindowFrames = 0;
let displayedFps = 0;

const rootStyle = document.documentElement.style;
rootStyle.setProperty('--cinder-void', NEON.void);
rootStyle.setProperty('--cinder-phosphor', NEON.phosphor);
rootStyle.setProperty('--cinder-cyan', NEON.cyan);
rootStyle.setProperty('--cinder-purple', NEON.purple);
rootStyle.setProperty('--cinder-pink', NEON.pink);
rootStyle.setProperty('--cinder-amber', NEON.amber);

let world = createWorld('cinder', 'normal');
let telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
const audio = new AudioEngine();
let profile: CinderProfile = loadProfile();
audio.setMuted(profile.settings.muted);

const pressed = {
  w: false,
  a: false,
  s: false,
  d: false,
};

const mouse = {
  x: 640,
  y: 360,
  down: false,
};

const state = {
  screen: createTitleScreenState(profile.lastDifficulty ?? 'normal'),
  loop: createFixedStepLoopState(),
  paused: false,
  queuedSurge: false,
  gamepadSurgeQueued: false,
  gamepad: EMPTY_GAMEPAD_INPUT,
  queuedUpgrades: [] as number[],
  queuedRestart: false,
  lastActiveWave: world.state.activeWave ?? 0,
  bestChain: 0,
  endedAtMs: 0,
  hitStopMs: 0,
  camera: { ...createCameraState(), reducedMotion: profile.settings.reducedMotion },
  particles: new ParticlePool(TUNING.particleBudget),
  damageFlashMs: 0,
  powerUpFlashMs: 0,
  shieldFlashMs: 0,
  grazeFlashMs: 0,
  showFps: debugMode,
  upgradeSelection: 0,
  hint: null as { id: OnboardingHintId; remainingMs: number } | null,
  queuedHints: [] as OnboardingHintId[],
  runRecord: null as RunRecordResult | null,
};

type CinderDebugBridge = {
  world: typeof world;
  runtime: typeof state;
  mouse: typeof mouse;
  audio: typeof audio;
};

function publishDebugBridge(): void {
  if (!debugMode) return;
  (
    window as typeof window & {
      __cinderDebug?: CinderDebugBridge;
    }
  ).__cinderDebug = { world, runtime: state, mouse, audio };
}

publishDebugBridge();

function clampInput(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

function readGamepadInput(): GamepadInput {
  const gamepads = navigator.getGamepads?.() ?? [];
  const active = Array.from(gamepads).find(
    (candidate): candidate is Gamepad => candidate !== null && candidate.connected,
  );
  return mapGamepad(active);
}

function getInput(tick: number): ReturnType<typeof createInputFrame> {
  const keyboardMoveX = (pressed.d ? 1 : 0) - (pressed.a ? 1 : 0);
  const keyboardMoveY = (pressed.s ? 1 : 0) - (pressed.w ? 1 : 0);
  const player = world.state.player;
  const aim = state.gamepad.hasAim
    ? { x: state.gamepad.aimX, y: state.gamepad.aimY }
    : aimVectorFromPlayerToPointer(
        { x: player.x, y: player.y },
        { x: mouse.x, y: mouse.y },
      );

  return createInputFrame(tick, {
    moveX: clampInput(keyboardMoveX + state.gamepad.moveX),
    moveY: clampInput(keyboardMoveY + state.gamepad.moveY),
    aimX: aim.x,
    aimY: aim.y,
    fire: mouse.down || state.gamepad.fire,
    surge: state.queuedSurge || state.gamepadSurgeQueued,
  });
}

let arenaBackgroundGradient: CanvasGradient | null = null;
let titleBackgroundGradient: CanvasGradient | null = null;
let crtOverlayCanvas: HTMLCanvasElement | null = null;

function getArenaBackgroundGradient(): CanvasGradient {
  if (!arenaBackgroundGradient) {
    arenaBackgroundGradient = context.createRadialGradient(640, 340, 40, 640, 360, 780);
    arenaBackgroundGradient.addColorStop(0, withAlpha(NEON.cyan, 0.12));
    arenaBackgroundGradient.addColorStop(0.32, '#091a2e');
    arenaBackgroundGradient.addColorStop(0.68, '#050d1a');
    arenaBackgroundGradient.addColorStop(1, NEON.void);
  }
  return arenaBackgroundGradient;
}

function getTitleBackgroundGradient(): CanvasGradient {
  if (!titleBackgroundGradient) {
    titleBackgroundGradient = context.createRadialGradient(640, 308, 20, 640, 360, 760);
    titleBackgroundGradient.addColorStop(0, withAlpha(NEON.purple, 0.22));
    titleBackgroundGradient.addColorStop(0.34, '#0b1a31');
    titleBackgroundGradient.addColorStop(0.7, NEON.phosphor);
    titleBackgroundGradient.addColorStop(1, NEON.void);
  }
  return titleBackgroundGradient;
}

function getCrtOverlayCanvas(): HTMLCanvasElement {
  if (crtOverlayCanvas) return crtOverlayCanvas;

  crtOverlayCanvas = document.createElement('canvas');
  crtOverlayCanvas.width = canvas.width;
  crtOverlayCanvas.height = canvas.height;
  const overlayContext = crtOverlayCanvas.getContext('2d');
  if (!overlayContext) return crtOverlayCanvas;

  // The mild always-on falloff stays outside the central readability zone.
  const vignette = overlayContext.createRadialGradient(640, 360, 210, 640, 360, 760);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.62, 'rgba(0, 0, 0, 0.06)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.44)');
  overlayContext.fillStyle = vignette;
  overlayContext.fillRect(0, 0, canvas.width, canvas.height);

  // Bake the scanlines into the same cached layer so the frame incurs one
  // full-screen blit instead of a gradient pass plus a repeated pattern fill.
  overlayContext.fillStyle = 'rgba(0, 0, 0, 0.13)';
  for (let y = 0; y < canvas.height; y += 4) {
    overlayContext.fillRect(0, y, canvas.width, 1);
  }
  return crtOverlayCanvas;
}

function tracePolygon(points: readonly (readonly [number, number])[]): void {
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
}

function drawArena() {
  // Layered backdrop: a broad phosphor bloom over a deep void gradient.
  context.fillStyle = NEON.void;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = getArenaBackgroundGradient();
  context.fillRect(0, 0, canvas.width, canvas.height);

  // The playfield itself is slightly darker than the ambient bloom so sprites
  // retain a strong silhouette against the grid.
  context.fillStyle = NEON.arena;
  context.fillRect(40, 40, 1200, 640);

  // Neon vector grid. Dim guidelines establish the space; brighter major
  // lines and the centre axes add depth without competing with actors.
  context.save();
  context.beginPath();
  context.rect(40, 40, 1200, 640);
  context.clip();

  context.strokeStyle = withAlpha(NEON.gridDim, 0.55);
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 40; x <= 1240; x += 40) {
    context.moveTo(x, 40);
    context.lineTo(x, 680);
  }
  for (let y = 40; y <= 680; y += 40) {
    context.moveTo(40, y);
    context.lineTo(1240, y);
  }
  context.stroke();

  context.strokeStyle = withAlpha(NEON.cyan, 0.12);
  context.lineWidth = 1.5;
  context.beginPath();
  for (let x = 80; x < 1240; x += 160) {
    context.moveTo(x, 40);
    context.lineTo(x, 680);
  }
  for (let y = 80; y < 680; y += 160) {
    context.moveTo(40, y);
    context.lineTo(1240, y);
  }
  context.stroke();

  context.strokeStyle = withAlpha(NEON.purple, 0.14);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(640, 40);
  context.lineTo(640, 680);
  context.moveTo(40, 360);
  context.lineTo(1240, 360);
  context.stroke();
  context.restore();

  const current = foundryLayouts.find((layout) => layout.id === world.state.arena.currentLayoutId);
  if (current) {
    const layoutFill = context.createLinearGradient(0, 72, 0, 648);
    layoutFill.addColorStop(0, withAlpha(NEON.panelRaised, 0.86));
    layoutFill.addColorStop(0.52, withAlpha(NEON.panel, 0.9));
    layoutFill.addColorStop(1, withAlpha(NEON.arenaDeep, 0.94));

    context.save();
    context.beginPath();
    tracePolygon(current.polygon);
    context.fillStyle = layoutFill;
    context.fill();

    // Layered strokes emulate a soft vector glow without allocating a large
    // blurred shadow surface every frame.
    context.strokeStyle = withAlpha(NEON.purple, 0.12);
    context.lineWidth = 10;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.purple, 0.38);
    context.lineWidth = 5;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.purple, 0.82);
    context.lineWidth = 2.5;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.cyan, 0.42);
    context.lineWidth = 1;
    context.stroke();

    context.fillStyle = withAlpha(NEON.cyanBright, 0.85);
    for (const [x, y] of current.polygon) {
      context.beginPath();
      context.arc(x, y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  // Glowing outer frame with a crisp, bright inner edge. Multiple strokes are
  // cheaper than a large shadow pass and hold up at the fixed 1280x720 size.
  context.save();
  context.strokeStyle = withAlpha(NEON.cyan, 0.07);
  context.lineWidth = 18;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = withAlpha(NEON.cyan, 0.2);
  context.lineWidth = 7;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = withAlpha(NEON.cyan, 0.68);
  context.lineWidth = 2;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = NEON.cyanBright;
  context.lineWidth = 1;
  context.strokeRect(45.5, 45.5, 1189, 629);

  context.strokeStyle = withAlpha(NEON.pink, 0.62);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(28, 72);
  context.lineTo(28, 28);
  context.lineTo(72, 28);
  context.moveTo(1208, 28);
  context.lineTo(1252, 28);
  context.lineTo(1252, 72);
  context.moveTo(1252, 648);
  context.lineTo(1252, 692);
  context.lineTo(1208, 692);
  context.moveTo(72, 692);
  context.lineTo(28, 692);
  context.lineTo(28, 648);
  context.stroke();
  context.restore();

  if (world.state.arena.nextLayoutId && world.state.arena.telegraphMsRemaining > 0) {
    const next = foundryLayouts.find((layout) => layout.id === world.state.arena.nextLayoutId);
    if (next) {
      const cue = computeTelegraphCue(world.state.arena.telegraphMsRemaining);
      context.save();

      // Cue 3: incoming footprint fill.
      context.globalAlpha = cue.hatchAlpha;
      context.fillStyle = NEON.amber;
      context.beginPath();
      tracePolygon(next.polygon);
      context.fill();

      // Cue 1: pulsing edge of the incoming shape.
      context.globalAlpha = cue.edgeAlpha;
      context.setLineDash([10, 8]);
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = cue.edgeWidth;
      context.beginPath();
      tracePolygon(next.polygon);
      context.stroke();

      // Cue 2: expanding decal ring centred on the arena.
      context.setLineDash([]);
      context.globalAlpha = cue.decalAlpha;
      context.strokeStyle = NEON.pinkBright;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(640, 360, cue.decalRadius, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
  }
}

function drawPlayer() {
  const p = world.state.player;
  context.save();
  context.translate(p.x, p.y);
  const aimAngle = Math.atan2(p.aimY, p.aimX);
  context.rotate(aimAngle);

  // A compact arrowhead silhouette makes facing direction legible at a glance.
  // The rear fins and cockpit keep the player distinct from circular pickups.
  context.shadowColor = withAlpha(NEON.cyan, 0.9);
  context.shadowBlur = 16;
  context.fillStyle = withAlpha(NEON.cyan, 0.22);
  context.beginPath();
  context.moveTo(p.radius + 10, 0);
  context.lineTo(-p.radius - 5, -p.radius * 0.82);
  context.lineTo(-p.radius * 0.5, 0);
  context.lineTo(-p.radius - 5, p.radius * 0.82);
  context.closePath();
  context.fill();

  context.shadowBlur = 0;
  context.fillStyle = NEON.purpleBright;
  context.strokeStyle = NEON.cyanBright;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(p.radius + 8, 0);
  context.lineTo(-p.radius - 4, -p.radius * 0.7);
  context.lineTo(-p.radius * 1.8, 0);
  context.lineTo(-p.radius - 4, p.radius * 0.7);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = NEON.white;
  context.beginPath();
  context.ellipse(p.radius * 0.15, 0, p.radius * 0.38, p.radius * 0.24, 0, 0, Math.PI * 2);
  context.fill();

  const thrust = 0.72 + Math.sin(world.state.tick * 0.55) * 0.22;
  context.globalAlpha = thrust;
  context.strokeStyle = NEON.amberBright;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-p.radius * 1.65, 0);
  context.lineTo(-p.radius * (2.2 + thrust * 0.65), 0);
  context.stroke();
  context.globalAlpha = 1;

  if (p.surgeTimer > 0) {
    context.globalAlpha = Math.min(1, p.surgeTimer / 140);
    context.shadowColor = withAlpha(NEON.cyanBright, 0.9);
    context.shadowBlur = 12;
    context.strokeStyle = NEON.cyanBright;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, p.radius + 9, 0, Math.PI * 2);
    context.stroke();
    context.shadowBlur = 0;
    context.globalAlpha = 1;
  }

  if (p.shield > 0) {
    context.save();
    context.globalAlpha = 0.62 + Math.sin(world.state.tick * 0.12) * 0.12;
    context.strokeStyle = NEON.green;
    context.shadowColor = withAlpha(NEON.green, 0.9);
    context.shadowBlur = 8;
    context.lineWidth = 2;
    context.setLineDash([6, 5]);
    context.lineDashOffset = -world.state.tick * 0.35;
    context.beginPath();
    context.arc(0, 0, p.radius + 11, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  if (p.invuln > 0 && p.surgeTimer <= 0) {
    context.save();
    context.globalAlpha = 0.3 + Math.abs(Math.sin(world.state.tick * 0.65)) * 0.35;
    context.strokeStyle = NEON.pinkBright;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  context.restore();

  if (state.grazeFlashMs > 0) {
    const progress = 1 - state.grazeFlashMs / 190;
    context.save();
    context.globalAlpha = Math.max(0, 0.65 * (1 - progress));
    context.strokeStyle = NEON.cyanBright;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(p.x, p.y, p.radius + 8 + progress * 28, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
}

function drawProjectiles() {
  for (const projectile of world.state.projectiles) {
    if (projectile.owner === 'player' && projectile.kind === 'missile') {
      context.fillStyle = NEON.amber;
      context.save();
      context.translate(projectile.x, projectile.y);
      context.rotate(Math.atan2(projectile.vy, projectile.vx));
      context.beginPath();
      context.moveTo(projectile.radius + 4, 0);
      context.lineTo(-projectile.radius, projectile.radius);
      context.lineTo(-projectile.radius, -projectile.radius);
      context.closePath();
      context.fill();
      context.strokeStyle = withAlpha(NEON.amberBright, 0.88);
      context.lineWidth = 1;
      context.stroke();
      context.restore();
      continue;
    }

    const color =
      projectile.owner === 'player'
        ? PROJECTILE_COLORS.player
        : projectile.owner === 'boss'
          ? PROJECTILE_COLORS.boss
          : PROJECTILE_COLORS.enemy;
    const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
    const trailLength = projectile.owner === 'player' ? 13 : 8;
    context.save();
    context.strokeStyle = withAlpha(color, projectile.owner === 'player' ? 0.55 : 0.38);
    context.lineWidth = Math.max(1, projectile.radius * 0.8);
    context.beginPath();
    context.moveTo(projectile.x, projectile.y);
    context.lineTo(
      projectile.x - (projectile.vx / speed) * trailLength,
      projectile.y - (projectile.vy / speed) * trailLength,
    );
    context.stroke();
    context.shadowColor = color;
    context.shadowBlur = projectile.owner === 'player' ? 9 : 5;
    context.fillStyle = color;
    context.beginPath();
    context.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawAimReticle() {
  if (state.paused || world.state.status !== 'playing') return;

  const player = world.state.player;
  const usingGamepad = state.gamepad.hasAim;
  const targetX = usingGamepad
    ? player.x + state.camera.x + state.gamepad.aimX * 78
    : mouse.x;
  const targetY = usingGamepad
    ? player.y + state.camera.y + state.gamepad.aimY * 78
    : mouse.y;
  const radius = 7 + Math.sin(world.state.tick * 0.16) * 1.2;

  context.save();
  context.globalAlpha = 0.88;
  context.strokeStyle = NEON.cyanBright;
  context.fillStyle = NEON.cyanBright;
  context.shadowColor = withAlpha(NEON.cyan, 0.95);
  context.shadowBlur = 8;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(targetX, targetY, radius, 0, Math.PI * 2);
  context.stroke();

  context.shadowBlur = 0;
  context.beginPath();
  for (let tick = 0; tick < 4; tick += 1) {
    const angle = (Math.PI * 2 * tick) / 4;
    const deltaX = Math.cos(angle);
    const deltaY = Math.sin(angle);
    context.moveTo(targetX + deltaX * (radius + 4), targetY + deltaY * (radius + 4));
    context.lineTo(targetX + deltaX * (radius + 9), targetY + deltaY * (radius + 9));
  }
  context.stroke();
  context.beginPath();
  context.arc(targetX, targetY, 1.7, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function enemyColor(kind: string): string {
  return ENEMY_COLORS[kind] ?? NEON.red;
}

function drawEnemies() {
  for (const enemy of world.state.enemies) {
    const spawnWarningMs = enemy.spawnWarningMs ?? 0;
    const isSpawning = spawnWarningMs > 0;
    const warningProgress = isSpawning
      ? Math.min(1, Math.max(0, 1 - spawnWarningMs / ENEMY_SPAWN_WARNING_MS))
      : 1;

    if (isSpawning) {
      const pulse = 0.55 + 0.45 * Math.sin(warningProgress * Math.PI * 6);
      context.save();
      context.globalAlpha = 0.45 + 0.35 * pulse;
      context.strokeStyle = NEON.pink;
      context.lineWidth = 3;
      context.setLineDash([7, 5]);
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius + 16, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.restore();
    }

    context.save();
    context.globalAlpha = isSpawning ? 0.25 + warningProgress * 0.55 : 1;
    context.fillStyle = enemyColor(enemy.kind);
    context.strokeStyle = withAlpha(NEON.amberBright, 0.85);
    context.lineWidth = 2;
    const toPlayerAngle = Math.atan2(
      world.state.player.y - enemy.y,
      world.state.player.x - enemy.x,
    );

    if (enemy.kind === 'drone') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(toPlayerAngle);
      context.beginPath();
      context.moveTo(enemy.radius * 1.05, 0);
      context.lineTo(-enemy.radius * 0.72, -enemy.radius * 0.86);
      context.lineTo(-enemy.radius * 0.32, 0);
      context.lineTo(-enemy.radius * 0.72, enemy.radius * 0.86);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = withAlpha(NEON.void, 0.72);
      context.beginPath();
      context.arc(enemy.radius * 0.18, 0, enemy.radius * 0.22, 0, Math.PI * 2);
      context.fill();
      context.restore();
    } else if (enemy.kind === 'runner') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(toPlayerAngle);
      context.beginPath();
      context.moveTo(enemy.radius * 1.25, 0);
      context.lineTo(-enemy.radius * 0.75, -enemy.radius * 0.62);
      context.lineTo(-enemy.radius * 0.25, 0);
      context.lineTo(-enemy.radius * 0.75, enemy.radius * 0.62);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'orbiter') {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeStyle = withAlpha(NEON.cyanBright, 0.72);
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius * 0.58, 0, Math.PI * 2);
      context.stroke();
      const orbitAngle = world.state.tick * 0.05 + enemy.seed * 1.73;
      context.fillStyle = NEON.white;
      context.beginPath();
      context.arc(
        enemy.x + Math.cos(orbitAngle) * enemy.radius * 0.78,
        enemy.y + Math.sin(orbitAngle) * enemy.radius * 0.78,
        2.2,
        0,
        Math.PI * 2,
      );
      context.fill();
    } else if (enemy.kind === 'charger') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(toPlayerAngle);
      context.beginPath();
      context.moveTo(enemy.radius * 1.2, 0);
      context.lineTo(-enemy.radius * 0.2, -enemy.radius * 0.95);
      context.lineTo(-enemy.radius * 0.65, -enemy.radius * 0.34);
      context.lineTo(-enemy.radius * 0.42, 0);
      context.lineTo(-enemy.radius * 0.65, enemy.radius * 0.34);
      context.lineTo(-enemy.radius * 0.2, enemy.radius * 0.95);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'turret') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(toPlayerAngle);
      context.fillRect(
        -enemy.radius * 0.85,
        -enemy.radius * 0.85,
        enemy.radius * 1.7,
        enemy.radius * 1.7,
      );
      context.strokeRect(
        -enemy.radius * 0.85,
        -enemy.radius * 0.85,
        enemy.radius * 1.7,
        enemy.radius * 1.7,
      );
      context.fillStyle = NEON.amberBright;
      context.fillRect(0, -enemy.radius * 0.25, enemy.radius * 1.35, enemy.radius * 0.5);
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.34, 0, Math.PI * 2);
      context.fill();
      context.restore();
    } else if (enemy.kind === 'spinner') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(world.state.tick * 0.045 + enemy.seed * 0.2);
      for (let petal = 0; petal < 4; petal += 1) {
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(enemy.radius * 0.36, -enemy.radius * 0.32);
        context.lineTo(enemy.radius * 1.12, 0);
        context.lineTo(enemy.radius * 0.36, enemy.radius * 0.32);
        context.closePath();
        context.fill();
        context.stroke();
        context.rotate(Math.PI / 2);
      }
      context.fillStyle = NEON.amberBright;
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.28, 0, Math.PI * 2);
      context.fill();
      context.restore();
    } else if (enemy.kind === 'splitter') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      for (let vertex = 0; vertex < 6; vertex += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * vertex) / 6;
        const x = Math.cos(angle) * enemy.radius;
        const y = Math.sin(angle) * enemy.radius;
        if (vertex === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = 1.5;
      context.beginPath();
      for (let split = 0; split < 3; split += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * split) / 3;
        context.moveTo(0, 0);
        context.lineTo(
          Math.cos(angle) * enemy.radius * 0.78,
          Math.sin(angle) * enemy.radius * 0.78,
        );
      }
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'lancer') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(toPlayerAngle);
      context.beginPath();
      context.moveTo(enemy.radius * 1.5, 0);
      context.lineTo(0, -enemy.radius * 0.55);
      context.lineTo(-enemy.radius * 0.9, 0);
      context.lineTo(0, enemy.radius * 0.55);
      context.closePath();
      context.fill();
      context.stroke();
      context.strokeStyle = withAlpha(NEON.white, 0.72);
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(enemy.radius * 1.28, 0);
      context.lineTo(enemy.radius * 0.34, 0);
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'bomber') {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeStyle = NEON.amberBright;
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius * 0.58, 0, Math.PI * 2);
      context.stroke();
    } else if (enemy.kind === 'sentinel') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      for (let vertex = 0; vertex < 3; vertex += 1) {
        const angle = -Math.PI / 2 + (Math.PI * 2 * vertex) / 3;
        const x = Math.cos(angle) * enemy.radius;
        const y = Math.sin(angle) * enemy.radius;
        if (vertex === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'mortar') {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(enemy.x - enemy.radius * 0.62, enemy.y);
      context.lineTo(enemy.x + enemy.radius * 0.62, enemy.y);
      context.moveTo(enemy.x, enemy.y - enemy.radius * 0.62);
      context.lineTo(enemy.x, enemy.y + enemy.radius * 0.62);
      context.stroke();
    } else if (enemy.kind === 'juggernaut') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.fillRect(-enemy.radius * 0.78, -enemy.radius * 0.78, enemy.radius * 1.56, enemy.radius * 1.56);
      context.strokeRect(-enemy.radius * 0.78, -enemy.radius * 0.78, enemy.radius * 1.56, enemy.radius * 1.56);
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = 3;
      context.strokeRect(-enemy.radius * 0.38, -enemy.radius * 0.38, enemy.radius * 0.76, enemy.radius * 0.76);
      context.restore();
    } else if (enemy.kind === 'brute') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      for (let vertex = 0; vertex < 6; vertex += 1) {
        const angle = (Math.PI * 2 * vertex) / 6;
        const x = Math.cos(angle) * enemy.radius;
        const y = Math.sin(angle) * enemy.radius;
        if (vertex === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
      context.stroke();
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.48, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'archer') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(Math.PI / 4);
      context.fillRect(-enemy.radius * 0.72, -enemy.radius * 0.72, enemy.radius * 1.44, enemy.radius * 1.44);
      context.strokeRect(-enemy.radius * 0.72, -enemy.radius * 0.72, enemy.radius * 1.44, enemy.radius * 1.44);
      context.restore();
    } else if (enemy.kind === 'shade') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      context.moveTo(0, -enemy.radius);
      context.lineTo(enemy.radius, enemy.radius * 0.8);
      context.lineTo(-enemy.radius, enemy.radius * 0.8);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'prism') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(world.state.tick * 0.015);
      for (let spoke = 0; spoke < 4; spoke += 1) {
        context.rotate(Math.PI / 2);
        context.fillRect(-enemy.radius * 0.16, -enemy.radius, enemy.radius * 0.32, enemy.radius * 0.72);
      }
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.38, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'marauder') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.beginPath();
      context.moveTo(0, -enemy.radius);
      context.lineTo(enemy.radius, enemy.radius * 0.68);
      context.lineTo(0, enemy.radius * 0.3);
      context.lineTo(-enemy.radius, enemy.radius * 0.68);
      context.closePath();
      context.fill();
      context.stroke();
      context.restore();
    } else if (enemy.kind === 'voidling') {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeStyle = NEON.cyanBright;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius * 0.55, 0, Math.PI * 2);
      context.stroke();
    } else if (enemy.kind === 'weaver') {
      context.save();
      context.translate(enemy.x, enemy.y);
      context.rotate(Math.PI / 4);
      context.fillRect(-enemy.radius * 0.7, -enemy.radius * 0.7, enemy.radius * 1.4, enemy.radius * 1.4);
      context.strokeRect(-enemy.radius * 0.7, -enemy.radius * 0.7, enemy.radius * 1.4, enemy.radius * 1.4);
      context.restore();
    } else {
      context.beginPath();
      context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
    context.restore();

    if (isSpawning) {
      context.save();
      context.fillStyle = NEON.pinkBright;
      context.font = 'bold 18px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('!', enemy.x, enemy.y);
      context.restore();
      continue;
    }

    if (enemy.hp < enemy.maxHp) {
      context.fillStyle = withAlpha(NEON.void, 0.82);
      context.fillRect(enemy.x - 19, enemy.y - enemy.radius - 13, 38, 6);
      context.fillStyle = NEON.green;
      context.fillRect(
        enemy.x - 18,
        enemy.y - enemy.radius - 12,
        (enemy.hp / enemy.maxHp) * 36,
        4,
      );
    }
  }
}

function drawBossWarning() {
  const remainingMs = world.state.bossWarningMs;
  if (remainingMs <= 0 || world.state.boss) return;

  const totalMs = Math.max(1, world.state.bossWarningTotalMs);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs));
  const pulse = 0.55 + Math.sin(world.state.tick * 0.2) * 0.25;

  context.save();
  context.translate(BOSS_SPAWN_X, BOSS_SPAWN_Y);

  // Arena-space arrival marker: three concentric warning rings plus rotating
  // crosshairs ensure the announcement is readable without relying on HUD text.
  context.globalAlpha = 0.12 + progress * 0.12;
  context.fillStyle = NEON.red;
  context.beginPath();
  context.arc(0, 0, 150, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;

  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 48 + ring * 30 + progress * 18;
    context.globalAlpha = Math.max(0.12, pulse - ring * 0.12);
    context.strokeStyle = ring === 1 ? NEON.amber : NEON.red;
    context.lineWidth = ring === 0 ? 4 : 2;
    context.setLineDash(ring === 1 ? [10, 8] : []);
    context.beginPath();
    context.arc(0, 0, radius, world.state.tick * 0.02 + ring, Math.PI * 2 + world.state.tick * 0.02 + ring);
    context.stroke();
  }
  context.setLineDash([]);
  context.globalAlpha = 1;

  context.strokeStyle = NEON.pinkBright;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-18, 0);
  context.lineTo(18, 0);
  context.moveTo(0, -18);
  context.lineTo(0, 18);
  context.stroke();

  context.fillStyle = NEON.white;
  context.font = 'bold 22px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('!', 0, 1);
  context.restore();
}

function drawWaveBreakHud() {
  const miniBreakMs = world.state.miniWaveBreakMs ?? null;
  const breakMs = world.state.waveBreakMs;
  const isMiniBreak = miniBreakMs !== null && miniBreakMs > 0;
  if (!isMiniBreak && (breakMs === null || breakMs <= 0)) return;

  const remainingMs = isMiniBreak ? miniBreakMs : breakMs!;
  const totalMs = Math.max(
    1,
    isMiniBreak ? world.state.miniWaveBreakTotalMs ?? 1 : world.state.waveBreakTotalMs,
  );
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs));
  const width = 340;
  const x = (canvas.width - width) / 2;
  const y = 104;
  const activeWave = world.state.activeWave ?? world.state.wave;
  const miniWave = world.state.miniWave ?? 0;
  const miniWaveTotal = world.state.miniWaveTotal ?? 0;

  context.save();
  context.fillStyle = withAlpha(NEON.phosphor, 0.9);
  context.fillRect(x, y, width, 48);
  context.strokeStyle = isMiniBreak ? NEON.purple : NEON.green;
  context.lineWidth = 1;
  context.strokeRect(x, y, width, 48);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = NEON.cyanBright;
  context.font = 'bold 18px sans-serif';
  context.fillText(
    isMiniBreak
      ? `WAVE ${activeWave} · MINI WAVE ${Math.min(miniWave + 1, miniWaveTotal)}/${miniWaveTotal} IN ${Math.max(0, Math.ceil(remainingMs / 1000))}s`
      : `WAVE CLEAR · NEXT IN ${Math.max(0, Math.ceil(remainingMs / 1000))}s`,
    canvas.width / 2,
    y + 18,
  );
  context.fillStyle = withAlpha(isMiniBreak ? NEON.purple : NEON.green, 0.16);
  context.fillRect(x + 18, y + 36, width - 36, 4);
  context.fillStyle = isMiniBreak ? NEON.purple : NEON.green;
  context.fillRect(x + 18, y + 36, (width - 36) * progress, 4);
  context.restore();
}

function drawStageTransitionHud() {
  const remainingMs = world.state.stageTransitionMs ?? 0;
  if (remainingMs <= 0) return;

  const totalMs = Math.max(1, world.state.stageTransitionTotalMs ?? remainingMs);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs));
  const stage = world.state.stage ?? 1;
  const stageName = world.state.stageName ?? stageDefinitionFor(stage).name;
  const width = 430;
  const x = (canvas.width - width) / 2;
  const y = 166;

  context.save();
  context.fillStyle = withAlpha(NEON.void, 0.9);
  context.fillRect(x, y, width, 70);
  context.strokeStyle = withAlpha(NEON.cyan, 0.75);
  context.lineWidth = 2;
  context.strokeRect(x, y, width, 70);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = NEON.cyanBright;
  context.font = 'bold 22px monospace';
  context.fillText(`STAGE ${stage} · ${stageName}`, canvas.width / 2, y + 25);
  context.fillStyle = NEON.amber;
  context.font = '13px monospace';
  context.fillText(
    `NEXT ASSAULT IN ${Math.max(0, Math.ceil(remainingMs / 1000))}s`,
    canvas.width / 2,
    y + 49,
  );
  context.fillStyle = withAlpha(NEON.cyan, 0.18);
  context.fillRect(x + 20, y + 61, width - 40, 3);
  context.fillStyle = NEON.cyan;
  context.fillRect(x + 20, y + 61, (width - 40) * progress, 3);
  context.restore();
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

function drawBossWarningHud() {
  const remainingMs = world.state.bossWarningMs;
  if (remainingMs <= 0 || world.state.boss) return;

  const totalMs = Math.max(1, world.state.bossWarningTotalMs);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / totalMs));
  const width = 460;
  const x = (canvas.width - width) / 2;
  const y = 92;
  const pulse = 0.72 + Math.sin(world.state.tick * 0.22) * 0.28;

  context.save();
  context.fillStyle = withAlpha(NEON.phosphor, 0.92);
  context.fillRect(x, y, width, 72);
  context.strokeStyle = NEON.red;
  context.lineWidth = 2;
  context.strokeRect(x, y, width, 72);

  const stageDefinition = stageDefinitionFor(world.state.stage ?? 1);
  const incomingBossName = stageDefinition.bossName;
  context.globalAlpha = pulse;
  context.fillStyle = NEON.pinkBright;
  context.font = 'bold 24px sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(`${incomingBossName} INCOMING`, canvas.width / 2, y + 27);
  context.globalAlpha = 1;

  context.fillStyle = NEON.pink;
  context.font = '14px monospace';
  context.fillText(
    `BOSS SIGNATURE DETECTED · ${Math.max(0, Math.ceil(remainingMs / 1000))}s`,
    canvas.width / 2,
    y + 51,
  );

  context.fillStyle = withAlpha(NEON.red, 0.18);
  context.fillRect(x + 18, y + 62, width - 36, 4);
  context.fillStyle = NEON.red;
  context.fillRect(x + 18, y + 62, (width - 36) * progress, 4);
  context.restore();
}

function drawBoss() {
  const boss = world.state.boss;
  if (!boss || !boss.active) return;

  const tick = world.state.tick;
  const pattern = boss.patternId;
  const phasePulse = 0.5 + Math.sin(tick * (boss.patternPhase === 'active' ? 0.22 : 0.1)) * 0.5;
  const phaseColor = boss.patternPhase === 'vulnerable' ? NEON.green : NEON.purpleBright;
  const telegraphProgress = Math.max(0, Math.min(1, 1 - boss.phaseRemainingMs / 950));

  context.save();
  context.translate(boss.x, boss.y);

  if (boss.patternPhase === 'telegraph') {
    const pulse = 0.45 + phasePulse * 0.45;
    context.globalAlpha = pulse;
    context.strokeStyle = pattern === 'arena_slam' ? NEON.red : NEON.amberBright;
    context.lineWidth = 2 + telegraphProgress * 3;
    context.setLineDash(pattern === 'aimed_volley' ? [4, 5] : [9, 6]);
    context.beginPath();
    const tellRadius = boss.radius + 26 + telegraphProgress * 24;
    context.arc(0, 0, tellRadius, -tick * 0.02, Math.PI * 1.72 - tick * 0.02);
    context.stroke();
    context.setLineDash([]);

    // Attack-specific tell shapes make the upcoming pattern recognizable.
    context.globalAlpha = 0.18 + telegraphProgress * 0.25;
    context.lineWidth = 2;
    if (pattern === 'sweep_fan') {
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, boss.radius + 150, -Math.PI * 0.65, -Math.PI * 0.12);
      context.closePath();
      context.fillStyle = NEON.amber;
      context.fill();
      context.stroke();
    } else if (pattern === 'ring_burst' || pattern === 'arena_slam') {
      for (let ring = 1; ring <= 3; ring += 1) {
        context.beginPath();
        context.arc(0, 0, boss.radius + ring * 28 + (tick % 18), 0, Math.PI * 2);
        context.stroke();
      }
    } else if (pattern === 'spiral_arm') {
      context.beginPath();
      for (let point = 0; point <= 48; point += 1) {
        const angle = point * 0.16 - tick * 0.045;
        const radius = 12 + point * 2.2;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (point === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    } else if (pattern === 'aimed_volley') {
      const aimAngle = Math.atan2(world.state.player.y - boss.y, world.state.player.x - boss.x);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(Math.cos(aimAngle) * 230, Math.sin(aimAngle) * 230);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  // Rotating segmented halo and four hard points give the Warden a strong
  // silhouette even when its core is partly hidden by projectiles.
  context.save();
  context.rotate(tick * (pattern === 'spiral_arm' ? 0.025 : 0.009));
  context.globalAlpha = boss.patternPhase === 'vulnerable' ? 0.78 : 0.42;
  context.strokeStyle = phaseColor;
  context.lineWidth = 3;
  for (let segment = 0; segment < 4; segment += 1) {
    const start = segment * Math.PI / 2 + 0.12;
    context.beginPath();
    context.arc(0, 0, boss.radius + 17, start, start + 0.92);
    context.stroke();
  }
  context.restore();

  context.fillStyle = NEON.arenaDeep;
  context.strokeStyle = withAlpha(NEON.purpleBright, 0.9);
  context.lineWidth = 3;
  context.beginPath();
  for (let vertex = 0; vertex < 8; vertex += 1) {
    const angle = -Math.PI / 8 + vertex * Math.PI / 4;
    const radius = vertex % 2 === 0 ? boss.radius + 5 : boss.radius * 0.78;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (vertex === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
  context.stroke();

  const coreGlow = context.createRadialGradient(-10, -12, 4, 0, 0, boss.radius * 0.8);
  coreGlow.addColorStop(0, withAlpha(phaseColor, 0.9));
  coreGlow.addColorStop(0.42, withAlpha(NEON.purple, 0.86));
  coreGlow.addColorStop(1, withAlpha(NEON.purple, 0.12));
  context.fillStyle = coreGlow;
  context.beginPath();
  context.arc(0, 0, boss.radius * (0.69 + phasePulse * 0.035), 0, Math.PI * 2);
  context.fill();

  context.save();
  context.rotate(-tick * 0.035);
  context.strokeStyle = withAlpha(NEON.cyanBright, 0.76);
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, boss.radius * 0.48, 0.2, Math.PI * 1.65);
  context.stroke();
  context.fillStyle = NEON.white;
  context.beginPath();
  context.arc(boss.radius * 0.48, 0, 3 + phasePulse * 2, 0, Math.PI * 2);
  context.fill();
  context.restore();

  // Mechanical struts connect the core to the independently animated modules.
  for (const module of boss.modules) {
    if (module.destroyed) continue;
    const moduleX = module.offsetX;
    const moduleY = module.offsetY;
    context.strokeStyle = withAlpha(module.exposed ? NEON.amberBright : NEON.cyan, module.exposed ? 0.9 : 0.48);
    context.lineWidth = module.exposed ? 4 : 3;
    context.beginPath();
    context.moveTo(Math.sign(moduleX || 1) * boss.radius * 0.48, Math.sign(moduleY || 1) * boss.radius * 0.32);
    context.lineTo(moduleX, moduleY);
    context.stroke();
    context.fillStyle = withAlpha(NEON.cyanBright, 0.75);
    context.beginPath();
    context.arc((moduleX + Math.sign(moduleX || 1) * boss.radius * 0.48) / 2, (moduleY + Math.sign(moduleY || 1) * boss.radius * 0.32) / 2, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  context.fillStyle = NEON.purple;
  context.beginPath();
  context.arc(0, 0, boss.radius * 0.12, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = NEON.purpleBright;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, boss.radius * 0.12, 0, Math.PI * 2);
  context.stroke();

  for (const module of boss.modules) {
    if (module.destroyed) continue;
    const moduleX = module.offsetX;
    const moduleY = module.offsetY;
    context.shadowColor = module.exposed ? NEON.amber : NEON.purpleBright;
    context.shadowBlur = module.exposed ? 18 : 8;
    context.beginPath();
    context.arc(moduleX, moduleY, module.radius, 0, Math.PI * 2);
    context.fillStyle = module.exposed
      ? withAlpha(NEON.amberBright, 0.72 + phasePulse * 0.22)
      : withAlpha(NEON.purple, 0.55);
    context.fill();
    context.strokeStyle = module.exposed ? NEON.amberBright : NEON.purple;
    context.lineWidth = module.exposed ? 3 : 2;
    context.stroke();
    context.shadowBlur = 0;

    context.strokeStyle = withAlpha(NEON.white, module.exposed ? 0.88 : 0.42);
    context.lineWidth = 1;
    context.beginPath();
    context.arc(moduleX, moduleY, module.radius * 0.55, tick * 0.03, tick * 0.03 + Math.PI * 1.35);
    context.stroke();

    context.fillStyle = NEON.void;
    context.fillRect(moduleX - module.radius, moduleY - module.radius - 7, module.radius * 2, 3);
    context.fillStyle = NEON.amber;
    context.fillRect(moduleX - module.radius, moduleY - module.radius - 7, module.radius * 2 * (module.hp / module.maxHp), 3);
  }

  context.restore();
}

function drawBossHud() {
  const boss = world.state.boss;
  if (!boss || !boss.active) return;

  // Screen-space boss bar sits between the top-left and top-right HUD plates.
  const x = 470;
  const y = 20;
  const width = 520;
  const height = 16;
  context.fillStyle = withAlpha(NEON.textDim, 0.55);
  context.fillRect(x, y, width, height);
  context.fillStyle = withAlpha(NEON.purple, 0.3);
  context.fillRect(x, y, width, height);
  const healthGradient = context.createLinearGradient(x, 0, x + width, 0);
  healthGradient.addColorStop(0, NEON.pink);
  healthGradient.addColorStop(0.55, NEON.purpleBright);
  healthGradient.addColorStop(1, NEON.cyanBright);
  context.fillStyle = healthGradient;
  context.fillRect(x, y, (boss.hp / boss.maxHp) * width, height);
  context.strokeStyle = withAlpha(NEON.white, 0.65);
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);

  const exposedModules = boss.modules.filter((module) => module.exposed && !module.destroyed);
  context.fillStyle = exposedModules.length > 0 ? NEON.amber : NEON.purpleBright;
  context.font = '12px monospace';
  context.textAlign = 'center';
  context.fillText(
    exposedModules.length > 0
      ? `WEAK POINT: ${exposedModules.map((module) => module.id).join(', ')}`
      : `${boss.displayName ?? boss.specId.toUpperCase()} GEN${boss.generation} · ${boss.patternId}`,
    x + width / 2,
    y + height + 16,
  );
  context.textAlign = 'left';
}

function drawPowerUps() {
  for (const powerUp of world.state.powerUps) {
    const definition = powerUpDefinition(powerUp.type);
    const pulse = 0.8 + Math.sin((world.state.tick + powerUp.id) * 0.12) * 0.2;
    context.save();
    context.translate(powerUp.x, powerUp.y);
    context.globalAlpha = pulse;
    context.fillStyle = POWER_UP_COLORS[powerUp.type] ?? definition.color;
    context.strokeStyle = NEON.white;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -powerUp.radius - 4);
    context.lineTo(powerUp.radius + 4, 0);
    context.lineTo(0, powerUp.radius + 4);
    context.lineTo(-powerUp.radius - 4, 0);
    context.closePath();
    context.fill();
    context.stroke();
    context.globalAlpha = 1;
    context.fillStyle = NEON.phosphor;
    context.font = 'bold 9px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(definition.label.slice(0, 1), 0, 1);
    context.restore();
  }
}

function drawPickups() {
  for (const pickup of world.state.pickups) {
    const pulse = 0.85 + Math.sin((world.state.tick + pickup.id) * 0.12) * 0.15;
    context.save();
    context.translate(pickup.x, pickup.y);
    context.rotate(world.state.tick * 0.008 + pickup.id);
    context.globalAlpha = pulse;
    context.shadowColor = NEON.green;
    context.shadowBlur = 12;
    context.fillStyle = withAlpha(NEON.green, 0.32);
    context.strokeStyle = NEON.green;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(0, -pickup.radius - 3);
    context.lineTo(pickup.radius + 3, 0);
    context.lineTo(0, pickup.radius + 3);
    context.lineTo(-pickup.radius - 3, 0);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.stroke();
    context.fillStyle = NEON.white;
    context.beginPath();
    context.arc(0, 0, Math.max(2, pickup.radius * 0.28), 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawHud() {
  const p = world.state.player;

  // Dark phosphor plates keep telemetry legible where the vector grid meets
  // the HUD without adding large opaque rectangles to the playfield.
  context.fillStyle = withAlpha(NEON.void, 0.68);
  context.fillRect(52, 10, 390, 98);
  context.strokeStyle = withAlpha(NEON.cyan, 0.22);
  context.lineWidth = 1;
  context.strokeRect(52, 10, 390, 98);

  context.save();
  context.shadowColor = withAlpha(NEON.cyan, 0.5);
  context.shadowBlur = 6;
  context.font = 'bold 15px monospace';
  context.fillStyle = NEON.cyanBright;
  context.fillText(`HP ${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}`, 64, 30);
  context.fillStyle = p.shield > 0 ? NEON.green : NEON.textDim;
  context.fillText(`SHD ${p.shield}/${world.state.axisLevels.shields}`, 224, 30);
  context.fillStyle = NEON.amber;
  context.fillText(`XP ${world.state.xp}`, 64, 52);
  context.fillStyle = NEON.purpleBright;
  context.fillText(`CHAIN x${world.state.chain.multiplier} (${world.state.chain.count})`, 64, 74);
  context.fillStyle = NEON.textMuted;
  context.font = '12px monospace';
  context.fillText(
    `GRAZE ${world.state.grazeCount} · SOUND ${audio.muted ? 'OFF' : 'ON'} (N) · ${MUSIC_BPM} BPM`,
    64,
    96,
  );
  context.restore();

  context.font = '10px monospace';
  context.fillStyle = NEON.textDim;
  context.textAlign = 'right';
  context.fillText(formatBuildLabel(), 430, 30);
  context.textAlign = 'left';

  context.fillStyle = withAlpha(NEON.void, 0.68);
  context.fillRect(1044, 10, 186, 54);
  context.strokeStyle = withAlpha(NEON.cyan, 0.22);
  context.strokeRect(1044, 10, 186, 54);
  context.save();
  context.shadowColor = withAlpha(NEON.amber, 0.45);
  context.shadowBlur = 6;
  context.font = 'bold 13px monospace';
  context.textAlign = 'right';
  context.fillStyle = NEON.amber;
  const stage = world.state.stage ?? 1;
  const stageWave = world.state.stageWave ?? 1;
  const stageWaveTotal = world.state.stageWaveTotal ?? 5;
  const miniWave = world.state.miniWave ?? 0;
  const miniWaveTotal = world.state.miniWaveTotal ?? 0;
  const waveLabel =
    miniWaveTotal > 1 && miniWave > 0
      ? `STAGE ${stage} · W${stageWave}/${stageWaveTotal} · ${miniWave}/${miniWaveTotal}`
      : `STAGE ${stage} · WAVE ${stageWave}/${stageWaveTotal}`;
  context.fillText(waveLabel, 1218, 30);
  context.fillStyle = p.surgeCooldown <= 0 ? NEON.cyanBright : NEON.textMuted;
  context.fillText(
    `SURGE ${p.surgeCooldown <= 0 ? 'READY' : `${Math.ceil(p.surgeCooldown)}ms`}`,
    1218,
    52,
  );
  context.restore();
  context.textAlign = 'left';

  const panelX = UPGRADE_AXIS_LAYOUT.panelX;
  const panelY = UPGRADE_AXIS_LAYOUT.panelY;
  context.fillStyle = withAlpha(NEON.panel, 0.94);
  context.fillRect(panelX, panelY, UPGRADE_AXIS_LAYOUT.panelWidth, UPGRADE_AXIS_LAYOUT.panelHeight);
  context.strokeStyle = withAlpha(NEON.cyan, 0.3);
  context.lineWidth = 1;
  context.strokeRect(panelX, panelY, UPGRADE_AXIS_LAYOUT.panelWidth, UPGRADE_AXIS_LAYOUT.panelHeight);

  // Compact legend instead of a full-width header. This lets the strip live
  // below the playable arena while keeping the upgrade controls discoverable.
  context.textAlign = 'left';
  context.font = 'bold 10px monospace';
  context.fillStyle = NEON.cyan;
  context.fillText('AXES', panelX + 14, panelY + 18);
  context.fillStyle = NEON.amber;
  context.fillText(`XP ${world.state.xp}`, panelX + 14, panelY + 34);
  context.font = '8px monospace';
  context.fillStyle = NEON.textMuted;
  context.fillText(
    state.gamepad.connected ? 'D-PAD · A' : 'Q/E · ENTER',
    panelX + 14,
    panelY + 48,
  );

  UPGRADE_AXIS_DEFINITIONS.forEach((definition, index) => {
    const x = UPGRADE_AXIS_LAYOUT.firstCardX + index * UPGRADE_AXIS_LAYOUT.cardStepX;
    const y = UPGRADE_AXIS_LAYOUT.firstCardY;
    const selected = index === state.upgradeSelection;
    const cost = upgradeAxisCost(definition.axis, world.state.axisLevels[definition.axis]);
    const affordable = world.state.xp >= cost;
    context.fillStyle = selected ? NEON.panelRaised : NEON.phosphor;
    context.fillRect(x, y, UPGRADE_AXIS_LAYOUT.cardWidth, UPGRADE_AXIS_LAYOUT.cardHeight);
    context.strokeStyle = selected ? NEON.amber : withAlpha(NEON.cyan, 0.22);
    context.lineWidth = selected ? 3 : 1;
    if (selected) {
      context.save();
      context.shadowColor = withAlpha(NEON.amber, 0.7);
      context.shadowBlur = 12;
      context.strokeRect(x, y, UPGRADE_AXIS_LAYOUT.cardWidth, UPGRADE_AXIS_LAYOUT.cardHeight);
      context.restore();
    } else {
      context.strokeRect(x, y, UPGRADE_AXIS_LAYOUT.cardWidth, UPGRADE_AXIS_LAYOUT.cardHeight);
    }
    context.lineWidth = 1;

    context.fillStyle = selected ? NEON.amberBright : NEON.text;
    context.font = 'bold 14px monospace';
    context.fillText(definition.label, x + 12, y + 21);
    context.font = '12px monospace';
    context.fillStyle = NEON.textMuted;
    context.fillText(`LV ${world.state.axisLevels[definition.axis]}`, x + 12, y + 42);
    context.textAlign = 'right';
    context.fillStyle = affordable ? NEON.green : NEON.textDim;
    context.fillText(`${cost} XP`, x + UPGRADE_AXIS_LAYOUT.cardWidth - 12, y + 42);
    context.textAlign = 'left';
  });
}

function drawParticles() {
  for (const particle of state.particles.getParticles()) {
    const alpha = Math.max(0, Math.min(1, particle.life / Math.max(1, particle.maxLife ?? particle.life)));
    context.globalAlpha = alpha;
    context.fillStyle = particle.color ?? NEON.white;
    context.beginPath();
    context.arc(particle.x, particle.y, particle.size ?? 2, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function drawScreenEffects() {
  const player = world.state.player;
  const healthFraction = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp)));

  if (state.damageFlashMs > 0) {
    context.fillStyle = withAlpha(
      NEON.red,
      0.2 * Math.min(1, state.damageFlashMs / 140),
    );
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (state.powerUpFlashMs > 0) {
    context.fillStyle = withAlpha(
      NEON.green,
      0.12 * Math.min(1, state.powerUpFlashMs / 180),
    );
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (state.shieldFlashMs > 0) {
    const strength = Math.min(1, state.shieldFlashMs / 240);
    context.fillStyle = withAlpha(NEON.green, 0.1 * strength);
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = withAlpha(NEON.green, 0.55 * strength);
    context.lineWidth = 5;
    context.strokeRect(2.5, 2.5, canvas.width - 5, canvas.height - 5);
  }

  if (healthFraction < 0.25 && world.state.status === 'playing') {
    const pulse = 0.5 + Math.sin(world.state.tick * 0.16) * 0.5;
    const healthVignette = context.createRadialGradient(640, 360, 160, 640, 360, 620);
    healthVignette.addColorStop(0, withAlpha(NEON.red, 0));
    healthVignette.addColorStop(1, withAlpha(NEON.red, 0.12 + pulse * 0.14));
    context.fillStyle = healthVignette;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Cached vignette + scanline layer: one blit keeps the always-on CRT
  // treatment cheap enough to leave ample frame budget for gameplay.
  context.drawImage(getCrtOverlayCanvas(), 0, 0);

  // Restrained chromatic split around the selected axis card. The offset is a
  // single pixel so it reads as CRT convergence rather than a second border.
  if (state.screen.phase === 'playing' && world.state.status === 'playing') {
    const selectedX =
      UPGRADE_AXIS_LAYOUT.firstCardX + state.upgradeSelection * UPGRADE_AXIS_LAYOUT.cardStepX;
    const selectedY = UPGRADE_AXIS_LAYOUT.firstCardY;
    const accentPulse = 0.16 + (0.5 + Math.sin(world.state.tick * 0.09) * 0.5) * 0.1;
    context.save();
    context.globalCompositeOperation = 'screen';
    context.globalAlpha = accentPulse;
    context.lineWidth = 1;
    context.strokeStyle = NEON.cyan;
    context.strokeRect(
      selectedX - 1,
      selectedY - 1,
      UPGRADE_AXIS_LAYOUT.cardWidth + 2,
      UPGRADE_AXIS_LAYOUT.cardHeight + 2,
    );
    context.strokeStyle = NEON.pink;
    context.strokeRect(
      selectedX + 1,
      selectedY + 1,
      UPGRADE_AXIS_LAYOUT.cardWidth - 2,
      UPGRADE_AXIS_LAYOUT.cardHeight - 2,
    );
    context.restore();
  }

}

function drawOnboardingHint() {
  const hint = state.hint;
  if (!hint) return;
  if (state.screen.phase !== 'playing' || state.paused || world.state.status !== 'playing') return;
  const definition = onboardingHintById(hint.id);
  if (!definition) return;

  const text = hintTextFor(hint.id, state.gamepad.connected);
  if (text.length === 0) return;
  const width = Math.max(360, Math.min(960, text.length * 8 + 104));
  const x = (canvas.width - width) / 2;
  const y = 604;
  const fade = Math.min(1, Math.max(0, hint.remainingMs / 400));

  context.save();
  context.globalAlpha = fade;
  context.fillStyle = withAlpha(NEON.phosphor, 0.94);
  context.fillRect(x, y, width, 34);
  context.strokeStyle = withAlpha(NEON.amber, 0.72);
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, 33);
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillStyle = NEON.amber;
  context.font = 'bold 10px monospace';
  context.fillText('TIP', x + 16, y + 18);
  context.fillStyle = NEON.text;
  context.font = 'bold 13px monospace';
  context.fillText(text, x + 56, y + 18);
  context.restore();
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
}

function drawStatus() {
  const summary = createRunSummary(world.state, state.bestChain);
  if (!summary) return;
  const won = summary.outcome === 'victory';
  const accent = won ? NEON.cyanBright : NEON.pinkBright;
  const accentBase = won ? NEON.cyan : NEON.pink;
  const best = profile.bests[summary.difficulty];
  const record = state.runRecord;
  const newRecord =
    record !== null &&
    (record.newBestScore || record.newBestStage || record.newFastestVictory);

  context.save();
  context.fillStyle = withAlpha(NEON.void, 0.74);
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = withAlpha(NEON.panel, 0.98);
  context.fillRect(280, 86, 720, 470);
  context.strokeStyle = withAlpha(accentBase, 0.68);
  context.lineWidth = 1.5;
  context.strokeRect(280.5, 86.5, 719, 469);

  context.textAlign = 'center';
  context.shadowColor = withAlpha(accentBase, 0.8);
  context.shadowBlur = 20;
  context.fillStyle = accent;
  context.font = 'bold 48px monospace';
  context.fillText(won ? 'VICTORY' : 'DEFEAT', 640, 154);
  context.shadowBlur = 0;

  context.fillStyle = NEON.textMuted;
  context.font = '12px monospace';
  context.fillText(
    `${DIFFICULTY_LABELS[summary.difficulty]} RUN  ·  STAGE ${summary.stage}/${summary.stageCount}  ·  BOSSES ${summary.bossesDefeated}`,
    640,
    184,
  );

  context.strokeStyle = withAlpha(accentBase, 0.35);
  context.beginPath();
  context.moveTo(326, 203);
  context.lineTo(954, 203);
  context.stroke();

  const stats = [
    ['SCORE', summary.score.toLocaleString('en-US')],
    ['TIME', formatRunTime(summary.timeMs)],
    ['KILLS', summary.kills.toLocaleString('en-US')],
    ['BEST CHAIN', String(summary.bestChain)],
    ['GRAZES', summary.grazes.toLocaleString('en-US')],
  ];
  stats.forEach(([label, value], index) => {
    const x = 334 + index * 124;
    context.fillStyle = withAlpha(NEON.phosphor, 0.9);
    context.fillRect(x, 222, 116, 73);
    context.strokeStyle = withAlpha(NEON.cyan, 0.2);
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, 222.5, 115, 72);
    context.fillStyle = NEON.textDim;
    context.font = 'bold 10px monospace';
    context.fillText(label, x + 58, 243);
    context.fillStyle = NEON.text;
    context.font = 'bold 21px monospace';
    context.fillText(value, x + 58, 278);
  });

  context.fillStyle = NEON.cyan;
  context.font = 'bold 10px monospace';
  context.fillText('FINAL BUILD', 640, 320);
  UPGRADE_AXIS_DEFINITIONS.forEach((definition, index) => {
    const x = 329 + index * 126;
    const level = summary.axisLevels[definition.axis];
    context.fillStyle = withAlpha(NEON.phosphor, 0.9);
    context.fillRect(x, 332, 118, 54);
    context.strokeStyle = withAlpha(NEON.cyan, level > 0 ? 0.36 : 0.14);
    context.strokeRect(x + 0.5, 332.5, 117, 53);
    context.fillStyle = NEON.textMuted;
    context.font = '10px monospace';
    context.fillText(definition.label, x + 59, 352);
    context.fillStyle = level > 0 ? NEON.amber : NEON.textDim;
    context.font = 'bold 16px monospace';
    context.fillText(`LV ${level}`, x + 59, 374);
  });

  context.strokeStyle = withAlpha(accentBase, 0.3);
  context.beginPath();
  context.moveTo(326, 407);
  context.lineTo(954, 407);
  context.stroke();

  context.fillStyle = newRecord ? NEON.amberBright : NEON.textMuted;
  context.font = 'bold 11px monospace';
  context.fillText(
    `${newRecord ? 'NEW RECORD · ' : ''}${DIFFICULTY_LABELS[summary.difficulty]} · ${formatBestLine(best)}`,
    640,
    430,
  );

  context.fillStyle = NEON.text;
  context.font = 'bold 15px monospace';
  context.fillText('R / START  RETRY THE SHIFT', 640, 458);
  context.fillStyle = NEON.textMuted;
  context.font = '13px monospace';
  context.fillText('ENTER / CLICK  RETURN TO TITLE', 640, 486);
  context.fillStyle = NEON.textDim;
  context.font = '10px monospace';
  context.fillText('CHOOSE A NEW DIFFICULTY ON THE TITLE SCREEN', 640, 516);
  context.restore();
  context.textAlign = 'left';
}

function drawPauseOverlay() {
  const p = world.state.player;
  const stage = world.state.stage ?? 1;
  const wave = world.state.stageWave ?? 1;

  context.save();
  context.fillStyle = withAlpha(NEON.void, 0.76);
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = withAlpha(NEON.panel, 0.98);
  context.fillRect(330, 128, 620, 464);
  context.strokeStyle = withAlpha(NEON.cyan, 0.58);
  context.lineWidth = 1.5;
  context.strokeRect(330.5, 128.5, 619, 463);

  context.textAlign = 'center';
  context.shadowColor = withAlpha(NEON.cyan, 0.8);
  context.shadowBlur = 18;
  context.fillStyle = NEON.cyanBright;
  context.font = 'bold 46px monospace';
  context.fillText('PAUSED', 640, 194);
  context.shadowBlur = 0;
  context.fillStyle = NEON.textMuted;
  context.font = '12px monospace';
  context.fillText(
    `SIMULATION FROZEN  ·  ${DIFFICULTY_LABELS[world.state.difficulty]}  ·  STAGE ${stage}  ·  WAVE ${wave}`,
    640,
    222,
  );

  context.strokeStyle = withAlpha(NEON.cyan, 0.3);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(368, 242);
  context.lineTo(912, 242);
  context.stroke();

  const stats = [
    ['SCORE', world.state.score.toLocaleString('en-US')],
    ['TIME', formatRunTime((world.state.tick / TUNING.tickRateHz) * 1000)],
    ['KILLS', world.state.killCount.toLocaleString('en-US')],
  ];
  stats.forEach(([label, value], index) => {
    const x = 362 + index * 190;
    context.fillStyle = withAlpha(NEON.phosphor, 0.92);
    context.fillRect(x, 260, 176, 72);
    context.strokeStyle = withAlpha(NEON.cyan, 0.22);
    context.strokeRect(x + 0.5, 260.5, 175, 71);
    context.fillStyle = NEON.textDim;
    context.font = 'bold 10px monospace';
    context.fillText(label, x + 88, 281);
    context.fillStyle = NEON.text;
    context.font = 'bold 22px monospace';
    context.fillText(value, x + 88, 312);
  });

  const controls: [string, string][] = [
    ['P / ESC / START', 'RESUME'],
    ['CLICK', 'RESUME'],
    ['F', 'FULLSCREEN'],
    ['M', `REDUCED MOTION ${state.camera.reducedMotion ? 'ON' : 'OFF'}`],
    ['N', `SOUND ${audio.muted ? 'OFF' : 'ON'}`],
  ];
  controls.forEach(([keyLabel, action], index) => {
    const y = 382 + index * 33;
    context.textAlign = 'left';
    context.fillStyle = NEON.amber;
    context.font = 'bold 13px monospace';
    context.fillText(keyLabel, 380, y);
    context.textAlign = 'right';
    context.fillStyle = index < 2 ? NEON.cyanBright : NEON.textMuted;
    context.font = '13px monospace';
    context.fillText(action, 900, y);
  });

  context.textAlign = 'center';
  context.fillStyle = NEON.textDim;
  context.font = '10px monospace';
  context.fillText(`HP ${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}  ·  INPUTS RELEASE AUTOMATICALLY WHEN PAUSED`, 640, 562);
  context.restore();
  context.textAlign = 'left';
}

function drawTitleScreen() {
  context.fillStyle = getTitleBackgroundGradient();
  context.fillRect(0, 0, canvas.width, canvas.height);

  // Perspective vector floor: a low-cost retro grid that frames the title
  // without obscuring the instructions.
  context.save();
  context.beginPath();
  context.rect(0, 0, canvas.width, canvas.height);
  context.clip();
  const horizonY = 365;
  context.strokeStyle = withAlpha(NEON.cyan, 0.1);
  context.lineWidth = 1;
  context.beginPath();
  for (let index = 0; index < 15; index += 1) {
    const y = horizonY + Math.pow(index / 14, 1.65) * 355;
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
  }
  for (let index = -12; index <= 12; index += 1) {
    context.moveTo(640 + index * 7, horizonY);
    context.lineTo(640 + index * 138, canvas.height);
  }
  context.stroke();

  context.shadowColor = withAlpha(NEON.purple, 0.8);
  context.shadowBlur = 15;
  context.strokeStyle = withAlpha(NEON.purple, 0.5);
  context.beginPath();
  context.moveTo(120, horizonY);
  context.lineTo(1160, horizonY);
  context.stroke();
  context.restore();

  const pulse = 0.65 + Math.sin(performance.now() / 420) * 0.35;
  context.textAlign = 'center';

  context.fillStyle = NEON.textDim;
  context.font = '12px monospace';
  context.fillText('FOUNDRY VECTOR SYSTEM // CRT-07', canvas.width / 2, 112);

  // Chromatic ghosting plus a cyan bloom gives the wordmark a vector-monitor
  // feel while retaining a solid high-contrast core for readability.
  context.save();
  context.globalCompositeOperation = 'screen';
  context.globalAlpha = 0.34;
  context.font = 'bold 94px monospace';
  context.fillStyle = NEON.pink;
  context.fillText('CINDER', 646, 246);
  context.fillStyle = NEON.purple;
  context.fillText('CINDER', 634, 246);
  context.restore();

  context.save();
  context.shadowColor = withAlpha(NEON.cyan, 0.9);
  context.shadowBlur = 30;
  context.fillStyle = NEON.cyanBright;
  context.font = 'bold 94px monospace';
  context.fillText('CINDER', 640, 246);
  context.restore();

  const titleRule = context.createLinearGradient(430, 0, 850, 0);
  titleRule.addColorStop(0, withAlpha(NEON.pink, 0));
  titleRule.addColorStop(0.5, withAlpha(NEON.cyan, 0.7));
  titleRule.addColorStop(1, withAlpha(NEON.pink, 0));
  context.strokeStyle = titleRule;
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(430, 270);
  context.lineTo(850, 270);
  context.stroke();

  context.fillStyle = NEON.textMuted;
  context.font = '16px monospace';
  context.fillText(
    'SURVIVE THE SHIFTING ARENA. AIM TRUE. SURGE THROUGH THE FIRE.',
    canvas.width / 2,
    306,
  );

  context.fillStyle = withAlpha(NEON.panel, 0.76);
  context.fillRect(310, 382, 660, 104);
  context.strokeStyle = withAlpha(NEON.cyan, 0.28);
  context.lineWidth = 1;
  context.strokeRect(310, 382, 660, 104);

  context.fillStyle = NEON.textMuted;
  context.font = '15px monospace';
  context.fillText('WASD / ARROWS MOVE  ·  MOUSE AIMS + FIRES  ·  SPACE SURGES', canvas.width / 2, 418);
  context.fillText(
    'CONTROLLER: LEFT STICK MOVE  ·  RIGHT STICK AIM + FIRE  ·  B/RB SURGE',
    canvas.width / 2,
    450,
  );

  context.save();
  context.globalAlpha = pulse;
  context.shadowColor = withAlpha(NEON.amber, 0.95);
  context.shadowBlur = 18;
  context.fillStyle = NEON.amberBright;
  context.font = 'bold 22px monospace';
  context.fillText('PRESS ENTER, CLICK, OR PRESS A/START TO BEGIN', canvas.width / 2, 536);
  context.restore();

  const selectedDifficulty = state.screen.difficulty;
  context.fillStyle = NEON.cyan;
  context.font = 'bold 11px monospace';
  context.fillText('DIFFICULTY  ·  1-3, A/D, OR D-PAD TO CHOOSE', canvas.width / 2, 566);
  context.save();
  context.textBaseline = 'middle';
  DIFFICULTY_OPTIONS.forEach((option, index) => {
    const x =
      DIFFICULTY_SELECTOR_LAYOUT.firstX +
      index * (DIFFICULTY_SELECTOR_LAYOUT.width + DIFFICULTY_SELECTOR_LAYOUT.gap);
    const y = DIFFICULTY_SELECTOR_LAYOUT.y;
    const selected = option === selectedDifficulty;
    context.fillStyle = selected ? NEON.amber : withAlpha(NEON.panel, 0.9);
    context.fillRect(x, y, DIFFICULTY_SELECTOR_LAYOUT.width, DIFFICULTY_SELECTOR_LAYOUT.height);
    context.strokeStyle = selected ? NEON.amberBright : withAlpha(NEON.cyan, 0.28);
    context.lineWidth = selected ? 2 : 1;
    context.strokeRect(x, y, DIFFICULTY_SELECTOR_LAYOUT.width, DIFFICULTY_SELECTOR_LAYOUT.height);
    context.fillStyle = selected ? NEON.void : NEON.textMuted;
    context.font = `bold 13px monospace`;
    context.fillText(
      DIFFICULTY_LABELS[option],
      x + DIFFICULTY_SELECTOR_LAYOUT.width / 2,
      y + DIFFICULTY_SELECTOR_LAYOUT.height / 2 + 1,
    );
  });
  context.restore();

  context.fillStyle = NEON.textMuted;
  context.font = '11px monospace';
  context.fillText(
    `${DIFFICULTY_LABELS[selectedDifficulty]}  ·  ${DIFFICULTY_DETAILS[selectedDifficulty]}`,
    canvas.width / 2,
    630,
  );
  const selectedBest = profile.bests[selectedDifficulty];
  context.fillStyle = selectedBest.runs > 0 ? NEON.amberBright : NEON.textDim;
  context.font = 'bold 11px monospace';
  context.fillText(formatBestLine(selectedBest), canvas.width / 2, 650);
  context.fillStyle = NEON.textDim;
  context.font = '11px monospace';
  context.fillText(
    'P PAUSE  ·  F FULLSCREEN  ·  M REDUCED MOTION  ·  N SOUND',
    canvas.width / 2,
    670,
  );

  context.fillStyle = NEON.textDim;
  context.font = '12px monospace';
  context.fillText(formatBuildLabel(), canvas.width / 2, 692);
  context.textAlign = 'left';
}

function startGame(): void {
  if (!startGameFromTitle(state.screen)) return;

  updateProfile(setLastDifficulty(profile, state.screen.difficulty));
  world = createWorld('cinder', state.screen.difficulty);
  publishDebugBridge();
  resetTransientRunState();
  telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
  telemetry.emitRunStart(world.state);
  triggerOnboardingHint('run_start');
}

/** Resets frame/presentation state without changing the player's settings. */
function resetTransientRunState(): void {
  const reducedMotion = state.camera.reducedMotion;
  state.loop = createFixedStepLoopState();
  state.paused = false;
  state.queuedSurge = false;
  state.gamepadSurgeQueued = false;
  state.queuedUpgrades.length = 0;
  state.queuedRestart = false;
  state.lastActiveWave = world.state.activeWave ?? 0;
  state.bestChain = 0;
  state.endedAtMs = 0;
  state.hitStopMs = 0;
  state.camera = { ...createCameraState(), reducedMotion };
  state.particles.clear();
  state.damageFlashMs = 0;
  state.powerUpFlashMs = 0;
  state.shieldFlashMs = 0;
  state.grazeFlashMs = 0;
  state.upgradeSelection = 0;
  state.hint = null;
  state.queuedHints.length = 0;
  state.runRecord = null;
  mouse.down = false;
  pressed.w = false;
  pressed.a = false;
  pressed.s = false;
  pressed.d = false;
}

function render() {
  const activeCombat =
    state.screen.phase === 'playing' && !state.paused && world.state.status === 'playing';
  const pointerInCombatField =
    mouse.x >= 40 &&
    mouse.x <= 1240 &&
    mouse.y >= 112 &&
    mouse.y <= 640;
  const cursor = activeCombat && !state.gamepad.hasAim && pointerInCombatField ? 'none' : 'default';
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;

  if (state.screen.phase === 'title') {
    drawTitleScreen();
    drawScreenEffects();
    drawDebugFps();
    return;
  }

  context.save();
  context.translate(state.camera.x, state.camera.y);
  drawArena();
  drawProjectiles();
  drawPowerUps();
  drawPickups();
  drawBossWarning();
  drawBoss();
  drawEnemies();
  drawParticles();
  drawPlayer();
  context.restore();
  if (!state.paused) drawAimReticle();
  drawHud();
  drawBossHud();
  drawWaveBreakHud();
  drawStageTransitionHud();
  drawBossWarningHud();
  drawOnboardingHint();
  drawStatus();
  drawScreenEffects();
  if (state.paused) drawPauseOverlay();
  drawDebugFps();
}

function drawDebugFps(): void {
  if (!debugMode || !state.showFps) return;
  context.save();
  context.fillStyle = 'rgba(2, 4, 10, 0.82)';
  context.fillRect(1152, 76, 76, 28);
  context.strokeStyle = withAlpha(NEON.green, 0.72);
  context.lineWidth = 1;
  context.strokeRect(1152.5, 76.5, 75, 27);
  context.fillStyle = NEON.green;
  context.font = 'bold 13px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(`FPS ${displayedFps}`, 1190, 90);
  context.restore();
}

function runGameLoop(timestamp: number) {
  if (fpsWindowStartedAt === 0) fpsWindowStartedAt = timestamp;
  fpsWindowFrames += 1;
  const fpsElapsed = timestamp - fpsWindowStartedAt;
  if (fpsElapsed >= 250) {
    displayedFps = Math.round((fpsWindowFrames * 1000) / fpsElapsed);
    fpsWindowFrames = 0;
    fpsWindowStartedAt = timestamp;
  }

  const previousGamepad = state.gamepad;
  const currentGamepad = readGamepadInput();

  if (state.screen.phase === 'title') {
    state.gamepad = currentGamepad;
    if (isTitleStartGamepadInput(previousGamepad, currentGamepad)) {
      audio.unlock();
      startGame();
    } else if (currentGamepad.menuNext && !previousGamepad.menuNext) {
      setTitleDifficulty(cycleDifficulty(state.screen.difficulty, 1));
    } else if (currentGamepad.menuPrevious && !previousGamepad.menuPrevious) {
      setTitleDifficulty(cycleDifficulty(state.screen.difficulty, -1));
    }
    render();
    requestAnimationFrame(runGameLoop);
    return;
  }

  if (state.paused) {
    handleGamepadUi(previousGamepad, currentGamepad);
    state.gamepad = currentGamepad;
    audio.updateMusic(
      world.state.tick,
      world.state.boss?.active ?? false,
      true,
      world.state.activeWave ?? world.state.wave,
    );
    render();
    requestAnimationFrame(runGameLoop);
    return;
  }

  const loopResult = updateFixedStepLoop(state.loop, timestamp, {
    tickRateHz: TUNING.tickRateHz,
    maxCatchUpSteps: 5,
  });
  state.loop = loopResult.state;
  state.camera = stepCamera(state.camera, loopResult.stepDtMs, world.state.tick);
  state.particles.step(loopResult.stepDtMs);
  state.damageFlashMs = Math.max(0, state.damageFlashMs - loopResult.stepDtMs);
  state.powerUpFlashMs = Math.max(0, state.powerUpFlashMs - loopResult.stepDtMs);
  state.shieldFlashMs = Math.max(0, state.shieldFlashMs - loopResult.stepDtMs);
  state.grazeFlashMs = Math.max(0, state.grazeFlashMs - loopResult.stepDtMs);
  stepOnboardingHint(loopResult.steps * (1000 / TUNING.tickRateHz));

  handleGamepadUi(previousGamepad, currentGamepad);
  state.gamepad = currentGamepad;
  if (currentGamepad.surge && !previousGamepad.surge) {
    state.gamepadSurgeQueued = true;
  }

  audio.updateMusic(
    world.state.tick,
    world.state.boss?.active ?? false,
    world.state.status !== 'playing',
    world.state.activeWave ?? world.state.wave,
  );

  if (state.hitStopMs > 0) {
    state.hitStopMs = Math.max(0, state.hitStopMs - loopResult.stepDtMs);
    render();
    requestAnimationFrame(runGameLoop);
    return;
  }

  for (let step = 0; step < loopResult.steps; step += 1) {
    consumeQueuedIntents();
    const tick = world.state.tick;
    const input = getInput(tick);
    state.queuedSurge = false;
    state.gamepadSurgeQueued = false;
    if (world.state.status === 'playing') {
      const events = world.step(input);
      telemetry.emitSimEvents(world.state, events);
      state.bestChain = Math.max(state.bestChain, world.state.chain.count);
      for (const event of events) {
        const sound = soundForSimEvent(event);
        if (sound) audio.playEffect(sound);
        for (const particle of particlesForSimEvent(event)) {
          state.particles.add(particle);
        }
        const trauma = cameraTraumaForSimEvent(event);
        if (trauma > 0) state.camera = addTrauma(state.camera, trauma);

        if (event.type === 'player_hit') {
          state.damageFlashMs = Math.max(state.damageFlashMs, 160);
        }
        if (event.type === 'powerup_collected') {
          state.powerUpFlashMs = Math.max(state.powerUpFlashMs, 190);
        }
        if (event.type === 'shield_absorbed') {
          state.shieldFlashMs = Math.max(state.shieldFlashMs, 240);
        }
        if (event.type === 'graze') {
          state.grazeFlashMs = Math.max(state.grazeFlashMs, 190);
        }
      }
      if (events.some((event) => event.type === 'enemy_died')) {
        state.hitStopMs = Math.max(state.hitStopMs, TUNING.hitStopOnKillMs);
      }
      if (events.some((event) => event.type === 'player_hit')) {
        state.hitStopMs = Math.max(state.hitStopMs, 60);
      }
      if (events.some((event) => event.type === 'boss_module_destroyed')) {
        state.hitStopMs = Math.max(state.hitStopMs, 45);
      }

      if (events.some((event) => event.type === 'surge_used')) triggerOnboardingHint('surge_used');
      if (events.some((event) => event.type === 'graze')) triggerOnboardingHint('graze');
      if (events.some((event) => event.type === 'arena_mutate')) {
        triggerOnboardingHint('arena_mutate');
      }
      if (world.state.axisLevels.shields > 0) triggerOnboardingHint('shield_gained');
      if (canAffordAnyUpgrade()) triggerOnboardingHint('upgrade_available');

      const activeWave = world.state.activeWave ?? 0;
      if (activeWave !== state.lastActiveWave) {
        if (activeWave > 0) {
          telemetry.emit('wave_start', {
            waveId: `wave_${String(activeWave).padStart(2, '0')}`,
            threatSpent: world.state.enemies.length,
            durationMs: world.state.waveTimer,
          });
          audio.playEffect('wave_start');
        }
        state.lastActiveWave = activeWave;
      }

      const runEnded = events.find((event) => event.type === 'run_ended');
      if (runEnded && state.runRecord === null) {
        const outcome = (runEnded.data?.outcome as 'victory' | 'defeat' | undefined) ?? 'defeat';
        telemetry.emitRunEnd(world.state, outcome);
        telemetry.flush();
        state.endedAtMs = performance.now();
        const summary = createRunSummary(world.state, state.bestChain);
        if (summary) {
          const result = recordRun(profile, summary);
          profile = result.profile;
          saveProfile(profile);
          state.runRecord = result;
        }
      }
    }
  }

  render();
  requestAnimationFrame(runGameLoop);
}

function updateProfile(next: CinderProfile): void {
  if (next === profile) return;
  profile = next;
  saveProfile(profile);
}

function canAffordAnyUpgrade(): boolean {
  return UPGRADE_AXES.some(
    (axis) => world.state.xp >= upgradeAxisCost(axis, world.state.axisLevels[axis]),
  );
}

function showOnboardingHint(id: OnboardingHintId): void {
  const definition = onboardingHintById(id);
  if (!definition) return;
  state.hint = { id, remainingMs: definition.durationMs };
}

function triggerOnboardingHint(trigger: OnboardingTrigger): void {
  if (state.screen.phase !== 'playing' || state.paused) return;
  if (world.state.status !== 'playing') return;
  const hint = hintForTrigger(trigger, profile.seenHints);
  if (!hint) return;
  updateProfile(markHintSeen(profile, hint.id));
  if (state.hint) {
    state.queuedHints.push(hint.id);
  } else {
    showOnboardingHint(hint.id);
  }
}

function stepOnboardingHint(dtMs: number): void {
  if (!state.hint) {
    const nextHint = state.queuedHints.shift();
    if (nextHint) showOnboardingHint(nextHint);
    return;
  }
  state.hint.remainingMs -= dtMs;
  if (state.hint.remainingMs <= 0) {
    state.hint = null;
    const nextHint = state.queuedHints.shift();
    if (nextHint) showOnboardingHint(nextHint);
  }
}

function requestLevelAxis(index: number): void {
  if (!UPGRADE_AXES[index]) return;
  state.queuedUpgrades.push(index);
}

function performLevelAxis(index: number): boolean {
  const axis: UpgradeAxis | undefined = UPGRADE_AXES[index];
  if (!axis) return false;

  const cost = upgradeAxisCost(axis, world.state.axisLevels[axis]);
  if (world.state.xp < cost) return false;

  world.applyUpgrade(axis);
  state.upgradeSelection = index;
  audio.playEffect('upgrade');
  telemetry.emit('upgrade_bought', {
    nodeId: axis,
    axis,
    tokensSpent: cost,
  });
  return true;
}

function requestRestart(): void {
  state.queuedRestart = true;
}

function performRestart(): void {
  if (state.endedAtMs > 0) {
    telemetry.emitRestart(Math.max(0, Math.floor(performance.now() - state.endedAtMs)));
  }
  telemetry.flush();
  world.restart();
  audio.playEffect('restart');
  resetTransientRunState();
  telemetry = new TelemetrySession(createRunId(), BUILD_INFO.commit);
  telemetry.emitRunStart(world.state);
  triggerOnboardingHint('run_start');
}

/** One-shot DOM/gamepad intents are consumed only inside fixed simulation steps. */
function consumeQueuedIntents(): void {
  if (state.queuedRestart) {
    performRestart();
  }
  while (state.queuedUpgrades.length > 0) {
    const index = state.queuedUpgrades.shift()!;
    performLevelAxis(index);
  }
}

function clearHeldInputs(): void {
  mouse.down = false;
  pressed.w = false;
  pressed.a = false;
  pressed.s = false;
  pressed.d = false;
  state.queuedSurge = false;
  state.gamepadSurgeQueued = false;
}

function setPaused(paused: boolean): void {
  if (state.screen.phase !== 'playing' || world.state.status !== 'playing') return;
  if (state.paused === paused) return;
  state.paused = paused;
  // A fresh loop clock prevents a long pause from being replayed as catch-up
  // simulation steps when play resumes.
  state.loop = createFixedStepLoopState();
  state.hitStopMs = 0;
  state.queuedUpgrades.length = 0;
  clearHeldInputs();
  audio.playEffect(paused ? 'menu_move' : 'menu_confirm');
}

function returnToTitleFromRun(): void {
  if (!returnToTitle(state.screen)) return;
  resetTransientRunState();
  audio.playEffect('menu_move');
}

function setTitleDifficulty(difficulty: Difficulty): void {
  if (state.screen.phase !== 'title' || state.screen.difficulty === difficulty) return;
  state.screen.difficulty = difficulty;
  updateProfile(setLastDifficulty(profile, difficulty));
  audio.playEffect('menu_move');
}

async function toggleFullscreen(): Promise<void> {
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

function handleGamepadUi(previous: GamepadInput, current: GamepadInput): void {
  if (
    current.connected &&
    (current.fire || current.surge || current.confirm || current.start)
  ) {
    audio.unlock();
  }

  if (current.start && !previous.start && !current.confirm) {
    if (world.state.status === 'playing') {
      setPaused(!state.paused);
    } else {
      requestRestart();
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
    requestLevelAxis(state.upgradeSelection);
  }
}

function handleKey(event: KeyboardEvent, isPressed: boolean) {
  if (isPressed && event.repeat) return;
  const key = event.key.toLowerCase();

  if (isPressed && (key === 'p' || key === 'escape')) {
    if (state.screen.phase === 'playing' && world.state.status === 'playing') {
      event.preventDefault();
      setPaused(!state.paused);
    }
    return;
  }

  if (!state.paused) {
    if (key === 'w' || key === 'arrowup') pressed.w = isPressed;
    if (key === 'a' || key === 'arrowleft') pressed.a = isPressed;
    if (key === 's' || key === 'arrowdown') pressed.s = isPressed;
    if (key === 'd' || key === 'arrowright') pressed.d = isPressed;
  }
  if (state.paused) return;

  if (world.state.status !== 'playing') {
    if (!isPressed) return;
    if (key === 'r') requestRestart();
    if (key === 'enter') returnToTitleFromRun();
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
    requestLevelAxis(state.upgradeSelection);
  }
  if (isPressed && /^[1-5]$/.test(key)) {
    requestLevelAxis(Number(key) - 1);
  }

  if (key === ' ') {
    state.queuedSurge = true;
  }
  if (key === 'r') {
    requestRestart();
  }
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (event.repeat) return;
  const key = event.key.toLowerCase();

  if (key === 'f') {
    event.preventDefault();
    void toggleFullscreen();
    return;
  }
  if (key === 'm') {
    state.camera = { ...state.camera, reducedMotion: !state.camera.reducedMotion };
    updateProfile(setProfileSettings(profile, { reducedMotion: state.camera.reducedMotion }));
    return;
  }
  if (key === 'n') {
    audio.toggleMuted();
    updateProfile(setProfileSettings(profile, { muted: audio.muted }));
    return;
  }

  if (state.screen.phase === 'title') {
    if (isTitleStartKey(event.key)) {
      event.preventDefault();
      startGame();
      return;
    }
    const directDifficulty = difficultyFromTitleKey(key);
    if (directDifficulty) {
      event.preventDefault();
      setTitleDifficulty(directDifficulty);
      return;
    }
    const difficultyStep = difficultyStepForKey(key);
    if (difficultyStep !== 0) {
      event.preventDefault();
      setTitleDifficulty(cycleDifficulty(state.screen.difficulty, difficultyStep));
    }
    return;
  }
  handleKey(event, true);
});
window.addEventListener('keyup', (event) => handleKey(event, false));
window.addEventListener('mousemove', (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
  mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
});
function canvasPointAtClient(clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  return canvasPointFromClient(
    clientX,
    clientY,
    rect,
    canvas.width,
    canvas.height,
  );
}
function levelAxisAt(clientX: number, clientY: number): boolean {
  const point = canvasPointAtClient(clientX, clientY);
  const index = upgradeAxisIndexAt(point, UPGRADE_AXES.length);
  if (index < 0) return false;
  state.upgradeSelection = index;
  requestLevelAxis(index);
  return true;
}

window.addEventListener('pointerdown', (event) => {
  audio.unlock();
  if (state.screen.phase === 'title') {
    const point = canvasPointAtClient(event.clientX, event.clientY);
    const difficultyIndex = difficultyOptionIndexAt(point, DIFFICULTY_OPTIONS.length);
    if (difficultyIndex >= 0) {
      event.preventDefault();
      setTitleDifficulty(DIFFICULTY_OPTIONS[difficultyIndex]);
      return;
    }
    event.preventDefault();
    startGame();
    return;
  }
  if (state.paused) {
    event.preventDefault();
    setPaused(false);
    return;
  }
  if (world.state.status !== 'playing') {
    event.preventDefault();
    returnToTitleFromRun();
    return;
  }
  if (levelAxisAt(event.clientX, event.clientY)) {
    event.preventDefault();
    mouse.down = false;
    return;
  }
  mouse.down = true;
});
window.addEventListener('pointerup', () => {
  mouse.down = false;
});
window.addEventListener('pointercancel', () => {
  mouse.down = false;
});
window.addEventListener('blur', () => {
  clearHeldInputs();
  setPaused(true);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  clearHeldInputs();
  setPaused(true);
});

requestAnimationFrame(runGameLoop);
