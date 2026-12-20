import { powerUpDefinition } from '../sim/powerups';
import { BOSS_SPAWN_X, BOSS_SPAWN_Y, ENEMY_SPAWN_WARNING_MS } from '../sim/world';
import { ENEMY_SILHOUETTES } from './enemy-silhouettes';
import type { RenderScene } from './render-scene';
import {
  ENEMY_COLORS,
  NEON,
  POWER_UP_COLORS,
  PROJECTILE_COLORS,
  withAlpha,
} from './theme';

export function drawPlayer(scene: RenderScene): void {
  const { context, world, runtime: state } = scene;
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


export function drawProjectiles(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawAimReticle(scene: RenderScene): void {
  const { context, world, runtime: state, mouse } = scene;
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


export function enemyColor(kind: string): string {
  return ENEMY_COLORS[kind] ?? NEON.red;
}


export function drawEnemies(scene: RenderScene): void {
  const { context, world } = scene;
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

    ENEMY_SILHOUETTES[enemy.kind](context, enemy, world.state.tick, toPlayerAngle);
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


export function drawBossWarning(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawBoss(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawPowerUps(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawPickups(scene: RenderScene): void {
  const { context, world } = scene;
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


export function drawParticles(scene: RenderScene): void {
  const { context, runtime: state } = scene;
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

