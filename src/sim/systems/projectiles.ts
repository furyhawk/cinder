import { findSafeInteriorPoint } from '../arena/validate';
import type { Point } from '../arena/geometry';
import { damageBossRuntime } from '../boss';
import { ENEMY_ARCHETYPES } from '../enemy-archetypes';
import type { SimEvent } from '../events';
import { distanceSquared } from '../math';
import { onKill } from './chain';
import type { EnemyState, WorldState } from '../state';

export interface ProjectilePhaseDeps {
  tickMs: number;
  grazeMarginPx: number;
  grazeSurgeRefundMs: number;
  maxEnemies: number;
  enemySpawnWarningMs: number;
  stageTransitionDurationMs: number;
  addKillScore: (state: WorldState, baseScore: number) => void;
  spawnXpPickup: (state: WorldState, x: number, y: number) => void;
  maybeDropPowerUp: (state: WorldState, x: number, y: number, events: SimEvent[]) => void;
  applyPlayerDamage: (
    state: WorldState,
    events: SimEvent[],
    rawDamage: number,
    source: 'projectile' | 'contact',
    kind: string,
    invulnerabilityMs: number,
  ) => void;
  createEnemy: (
    state: WorldState,
    type: EnemyState['kind'],
    x: number,
    y: number,
    spawnWarningMs?: number,
  ) => EnemyState;
  completeBossDefeat: (state: WorldState, stageTransitionDurationMs: number, events: SimEvent[]) => void;
}

export function stepProjectilePhase(
  state: WorldState,
  arenaPolygon: Point[],
  events: SimEvent[],
  deps: ProjectilePhaseDeps,
): void {
  const player = state.player;
for (let index = 0; index < state.projectiles.length; index += 1) {
  const projectile = state.projectiles[index];
  if (!projectile) {
    state.projectiles.splice(index, 1);
    index -= 1;
    continue;
  }
  projectile.x += projectile.vx * (deps.tickMs / 1000);
  projectile.y += projectile.vy * (deps.tickMs / 1000);
  projectile.life -= deps.tickMs;

  let bossTargetModuleId: string | null | undefined;
  if (projectile.owner === 'player' && state.boss && state.boss.active) {
    for (const module of state.boss.modules) {
      if (!module.exposed || module.destroyed) continue;
      const moduleX = state.boss.x + module.offsetX;
      const moduleY = state.boss.y + module.offsetY;
      if (
        distanceSquared(projectile.x, projectile.y, moduleX, moduleY) <=
        (projectile.radius + module.radius) ** 2
      ) {
        bossTargetModuleId = module.id;
        break;
      }
    }
    if (bossTargetModuleId === undefined) {
      if (
        distanceSquared(projectile.x, projectile.y, state.boss.x, state.boss.y) <=
        (projectile.radius + state.boss.radius) ** 2
      ) {
        // Explicit core hit: never silently redirect to a distant exposed module.
        bossTargetModuleId = null;
      }
    }
  }

  if (bossTargetModuleId !== undefined && state.boss) {
    const bossHit = damageBossRuntime(
      state.boss,
      projectile.damage,
      projectile.x,
      projectile.y,
      { targetModuleId: bossTargetModuleId },
    );
    state.boss = { active: true, ...bossHit.state };
    state.projectiles.splice(index, 1);
    events.push({
      type: 'boss_hit',
      tick: state.tick,
      x: projectile.x,
      y: projectile.y,
      data: {
        dealt: bossHit.dealt,
        target: bossHit.targetModuleId ?? 'core',
      },
    });

    if (bossHit.destroyedModuleId) {
      events.push({
        type: 'boss_module_destroyed',
        tick: state.tick,
        x: state.boss.x,
        y: state.boss.y,
        data: { moduleId: bossHit.destroyedModuleId },
      });
    }

    if (bossHit.defeated) {
      deps.completeBossDefeat(state, deps.stageTransitionDurationMs, events);
    }
    index -= 1;
    continue;
  }

  if (projectile.owner === 'player') {
    let projectileHitEnemy = false;
    for (let enemyIndex = 0; enemyIndex < state.enemies.length; enemyIndex += 1) {
      const enemy = state.enemies[enemyIndex];
      if (distanceSquared(projectile.x, projectile.y, enemy.x, enemy.y) <= (projectile.radius + enemy.radius) ** 2) {
        enemy.hp -= projectile.damage;
        state.projectiles.splice(index, 1);
        events.push({ type: 'enemy_hit', tick: state.tick, x: enemy.x, y: enemy.y, data: { kind: enemy.kind } });
        if (enemy.hp <= 0) {
          state.chain = onKill(state.chain);
          deps.addKillScore(state, 40);
          state.killCount += 1;
          state.xp += 12;
          deps.spawnXpPickup(state, enemy.x, enemy.y);
          deps.maybeDropPowerUp(state, enemy.x, enemy.y, events);
          state.enemies.splice(enemyIndex, 1);
          events.push({ type: 'enemy_died', tick: state.tick, x: enemy.x, y: enemy.y, data: { kind: enemy.kind } });
          const onDeath = ENEMY_ARCHETYPES[enemy.kind].onDeath;
          if (onDeath?.type === 'split') {
            for (let split = 0; split < onDeath.count; split += 1) {
              const angle =
                (Math.PI * 2 * split) / onDeath.count + state.tick * onDeath.angleTickRate;
              const desired: Point = [
                enemy.x + Math.cos(angle) * (enemy.radius + onDeath.radiusOffset),
                enemy.y + Math.sin(angle) * (enemy.radius + onDeath.radiusOffset),
              ];
              const spawnPoint = findSafeInteriorPoint(arenaPolygon, desired, 24);
              const child = deps.createEnemy(
                state,
                onDeath.child,
                spawnPoint[0],
                spawnPoint[1],
                deps.enemySpawnWarningMs,
              );
              if (state.enemies.length < deps.maxEnemies) {
                state.enemies.push(child);
              }
            }
          }
        }
        projectileHitEnemy = true;
        break;
      }
    }
    if (projectileHitEnemy) {
      // The projectile was removed by the hit; do not run expiry removal.
      index -= 1;
      continue;
    }
  } else if (
    player.invuln <= 0 &&
    distanceSquared(projectile.x, projectile.y, player.x, player.y) <= (projectile.radius + player.radius) ** 2
  ) {
    deps.applyPlayerDamage(state, events, projectile.damage, 'projectile', projectile.owner, 80);
    state.projectiles.splice(index, 1);
    index -= 1;
    continue;
  }

  if (projectile.owner !== 'player' && !projectile.grazed && player.invuln <= 0) {
    const hullRange = projectile.radius + player.radius;
    const grazeRange = hullRange + deps.grazeMarginPx;
    const projectileDistanceSq = distanceSquared(
      projectile.x,
      projectile.y,
      player.x,
      player.y,
    );
    if (
      projectileDistanceSq > hullRange * hullRange &&
      projectileDistanceSq <= grazeRange * grazeRange
    ) {
      projectile.grazed = true;
      state.grazeCount += 1;
      state.xp += 1;
      const cooldownBefore = player.surgeCooldown;
      player.surgeCooldown = Math.max(0, player.surgeCooldown - deps.grazeSurgeRefundMs);
      events.push({
        type: 'graze',
        tick: state.tick,
        x: player.x,
        y: player.y,
        data: {
          refundMs: cooldownBefore - player.surgeCooldown,
          count: state.grazeCount,
          kind: projectile.owner,
        },
      });
    }
  }

  if (projectile.life <= 0) {
    state.projectiles.splice(index, 1);
    index -= 1;
  }
}

}
