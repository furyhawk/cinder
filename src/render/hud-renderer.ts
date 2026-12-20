import { MUSIC_BPM } from '../audio/music';
import { formatBuildLabel } from '../build-info';
import {
  stageDefinitionFor,
  UPGRADE_AXIS_DEFINITIONS,
  upgradeAxisCost,
} from '../sim/world';
import { UPGRADE_AXIS_LAYOUT } from '../ui/layout';
import type { RenderScene } from './render-scene';
import { NEON, withAlpha } from './theme';

export function drawWaveBreakHud(scene: RenderScene): void {
  const { context, world, canvas } = scene;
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


export function drawStageTransitionHud(scene: RenderScene): void {
  const { context, world, canvas } = scene;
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


export function drawBossWarningHud(scene: RenderScene): void {
  const { context, world, canvas } = scene;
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


export function drawBossHud(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawHud(scene: RenderScene): void {
  const { context, world, runtime: state, audioMuted } = scene;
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
    `GRAZE ${world.state.grazeCount} · SOUND ${audioMuted ? 'OFF' : 'ON'} (N) · ${MUSIC_BPM} BPM`,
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


export function drawOnboardingHint(scene: RenderScene): void {
  const { context, world, runtime: state, canvas } = scene;
  const hint = state.hint;
  if (!hint) return;
  if (state.screen.phase !== 'playing' || state.paused || world.state.status !== 'playing') return;
  const text = scene.onboardingHintText;
  if (!text) return;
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

