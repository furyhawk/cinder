import { drawArena } from './arena-renderer';
import {
  drawAimReticle,
  drawBoss,
  drawBossWarning,
  drawEnemies,
  drawParticles,
  drawPickups,
  drawPlayer,
  drawPowerUps,
  drawProjectiles,
} from './gameplay-renderer';
import {
  drawBossHud,
  drawBossWarningHud,
  drawHud,
  drawOnboardingHint,
  drawStageTransitionHud,
  drawWaveBreakHud,
} from './hud-renderer';
import type { RenderScene } from './render-scene';
import {
  drawDebugFps,
  drawPauseOverlay,
  drawScreenEffects,
  drawStatus,
  drawTitleScreen,
} from './screen-renderer';

export function renderFrame(scene: RenderScene): void {
  const { context, canvas, world, runtime: state, mouse } = scene;
  const activeCombat =
    state.screen.phase === 'playing' && !state.paused && world.state.status === 'playing';
  const pointerInCombatField =
    mouse.x >= 40 && mouse.x <= 1240 && mouse.y >= 112 && mouse.y <= 640;
  const cursor = activeCombat && !state.gamepad.hasAim && pointerInCombatField ? 'none' : 'default';
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;

  if (state.screen.phase === 'title') {
    drawTitleScreen(scene);
    drawScreenEffects(scene);
    drawDebugFps(scene);
    return;
  }

  context.save();
  context.translate(state.camera.x, state.camera.y);
  drawArena(scene);
  drawProjectiles(scene);
  drawPowerUps(scene);
  drawPickups(scene);
  drawBossWarning(scene);
  drawBoss(scene);
  drawEnemies(scene);
  drawParticles(scene);
  drawPlayer(scene);
  context.restore();
  if (!state.paused) drawAimReticle(scene);
  drawHud(scene);
  drawBossHud(scene);
  drawWaveBreakHud(scene);
  drawStageTransitionHud(scene);
  drawBossWarningHud(scene);
  drawOnboardingHint(scene);
  drawStatus(scene);
  drawScreenEffects(scene);
  if (state.paused) drawPauseOverlay(scene);
  drawDebugFps(scene);
}
