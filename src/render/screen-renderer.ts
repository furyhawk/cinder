import { DIFFICULTY_OPTIONS } from '../sim/world';
import { ticksToMs } from '../sim/tick';
import { DIFFICULTY_DETAILS, DIFFICULTY_LABELS } from '../ui/title-screen';
import { formatRunTime } from '../ui/run-summary';
import { UPGRADE_AXIS_DEFINITIONS } from '../sim/world';
import { formatBuildLabel } from '../build-info';
import { DIFFICULTY_SELECTOR_LAYOUT, UPGRADE_AXIS_LAYOUT } from '../ui/layout';
import type { RenderScene } from './render-scene';
import { NEON, withAlpha } from './theme';

let titleBackgroundGradient: CanvasGradient | null = null;
let crtOverlayCanvas: HTMLCanvasElement | null = null;

function getTitleBackgroundGradient(context: CanvasRenderingContext2D): CanvasGradient {
  if (!titleBackgroundGradient) {
    titleBackgroundGradient = context.createRadialGradient(640, 308, 20, 640, 360, 760);
    titleBackgroundGradient.addColorStop(0, withAlpha(NEON.purple, 0.22));
    titleBackgroundGradient.addColorStop(0.34, '#0b1a31');
    titleBackgroundGradient.addColorStop(0.7, NEON.phosphor);
    titleBackgroundGradient.addColorStop(1, NEON.void);
  }
  return titleBackgroundGradient;
}


function getCrtOverlayCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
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


export function drawScreenEffects(scene: RenderScene): void {
  const { context, world, runtime: state, canvas } = scene;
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
  context.drawImage(getCrtOverlayCanvas(canvas), 0, 0);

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


export function drawStatus(scene: RenderScene): void {
  const summary = scene.recap.summary;
  if (!summary) return;
  const { context, canvas } = scene;
  const won = summary.outcome === 'victory';
  const accent = won ? NEON.cyanBright : NEON.pinkBright;
  const accentBase = won ? NEON.cyan : NEON.pink;
  const newRecord = scene.recap.newRecord;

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
    `${newRecord ? 'NEW RECORD · ' : ''}${DIFFICULTY_LABELS[summary.difficulty]} · ${scene.recap.bestLine}`,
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


export function drawPauseOverlay(scene: RenderScene): void {
  const { context, world, runtime: state, canvas, audioMuted } = scene;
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
    ['TIME', formatRunTime(ticksToMs(world.state.tick))],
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
    ['N', `SOUND ${audioMuted ? 'OFF' : 'ON'}`],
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


export function drawTitleScreen(scene: RenderScene): void {
  const { context, canvas, runtime: state } = scene;
  context.fillStyle = getTitleBackgroundGradient(context);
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
  context.fillStyle = scene.titleBestHasRuns ? NEON.amberBright : NEON.textDim;
  context.font = 'bold 11px monospace';
  context.fillText(scene.titleBestLine, canvas.width / 2, 650);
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


export function drawDebugFps(scene: RenderScene): void {
  const { context, runtime: state } = scene;
  if (!scene.debugMode || !state.showFps) return;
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
  context.fillText(`FPS ${scene.displayedFps}`, 1190, 90);
  context.restore();
}

