import type { Point } from '../arena/geometry';
import type { SimEvent } from '../events';
import { clamp, distanceSquared, distanceSquaredToSegment, normalize } from '../math';
import { onKill } from './chain';
import type { InputFrame, PlayerState, ProjectileState, WorldState } from '../world';

export interface PlayerPhaseDeps {
  tickMs: number;
  arenaWidth: number;
  arenaHeight: number;
  surgeDurationMs: number;
  surgeCooldownMs: number;
  surgeIFramesMs: number;
  missileVolleySize: (level: number) => number;
  resolveArenaPosition: (
    polygon: Point[],
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ) => { x: number; y: number };
  spawnProjectile: (
    state: WorldState,
    x: number,
    y: number,
    directionX: number,
    directionY: number,
    speed: number,
    damage: number,
    owner: ProjectileState['owner'],
    radius?: number,
    kind?: ProjectileState['kind'],
  ) => void;
  spawnXpPickup: (state: WorldState, x: number, y: number) => void;
  maybeDropPowerUp: (state: WorldState, x: number, y: number, events: SimEvent[]) => void;
  addKillScore: (state: WorldState, baseScore: number) => void;
}

export function stepPlayerPhase(
  state: WorldState,
  arenaPolygon: Point[],
  input: InputFrame,
  events: SimEvent[],
  deps: PlayerPhaseDeps,
): void {
  const player: PlayerState = state.player;
player.fireCooldown = Math.max(0, player.fireCooldown - deps.tickMs);
player.invuln = Math.max(0, player.invuln - deps.tickMs);
player.surgeCooldown = Math.max(0, player.surgeCooldown - deps.tickMs);
player.surgeTimer = Math.max(0, player.surgeTimer - deps.tickMs);
player.fireBufferMs = Math.max(0, player.fireBufferMs - deps.tickMs);
player.surgeBufferMs = Math.max(0, player.surgeBufferMs - deps.tickMs);

if (input.fire) {
  player.fireBufferMs = 100;
}
if (input.surge) {
  player.surgeBufferMs = 100;
}

const moveX = clamp(input.moveX, -1, 1);
const moveY = clamp(input.moveY, -1, 1);
const moveVector = normalize(moveX, moveY);
const moveSpeed = player.moveSpeed;
const accel = 2800;
const friction = 10;
player.vx += moveVector.x * accel * (deps.tickMs / 1000);
player.vy += moveVector.y * accel * (deps.tickMs / 1000);
player.vx *= Math.max(0, 1 - friction * (deps.tickMs / 1000));
player.vy *= Math.max(0, 1 - friction * (deps.tickMs / 1000));
const speed = Math.hypot(player.vx, player.vy);
if (speed > moveSpeed) {
  const scale = moveSpeed / speed;
  player.vx *= scale;
  player.vy *= scale;
}
const nextPlayerX = clamp(player.x + player.vx * (deps.tickMs / 1000), 16, deps.arenaWidth - 16);
const nextPlayerY = clamp(player.y + player.vy * (deps.tickMs / 1000), 16, deps.arenaHeight - 16);
const playerPosition = deps.resolveArenaPosition(arenaPolygon, player.x, player.y, nextPlayerX, nextPlayerY);
if (playerPosition.x === player.x) {
  player.vx = 0;
}
if (playerPosition.y === player.y) {
  player.vy = 0;
}
player.x = playerPosition.x;
player.y = playerPosition.y;

if (input.aimX !== 0 || input.aimY !== 0) {
  const target = normalize(input.aimX, input.aimY);
  player.aimX = target.x;
  player.aimY = target.y;
}

if (player.surgeBufferMs > 0 && player.surgeCooldown <= 0) {
  const surgeDamage = player.surgeDamage;
  const surgeDirection = normalize(player.aimX, player.aimY);
  const surgeStartX = player.x;
  const surgeStartY = player.y;
  const dashSteps = Math.max(1, Math.ceil(player.surgeDistance / 16));
  const dashStepDistance = player.surgeDistance / dashSteps;

  for (let dashStep = 0; dashStep < dashSteps; dashStep += 1) {
    const nextX = player.x + surgeDirection.x * dashStepDistance;
    const nextY = player.y + surgeDirection.y * dashStepDistance;
    const dashPosition = deps.resolveArenaPosition(arenaPolygon, player.x, player.y, nextX, nextY);
    if (dashPosition.x === player.x && dashPosition.y === player.y) break;
    player.x = dashPosition.x;
    player.y = dashPosition.y;
  }
  player.vx = 0;
  player.vy = 0;

  player.surgeTimer = deps.surgeDurationMs;
  player.surgeCooldown = Math.max(120, deps.surgeCooldownMs);
  player.invuln = deps.surgeIFramesMs;
  player.surgeBufferMs = 0;
  events.push({ type: 'surge_used', tick: state.tick, x: player.x, y: player.y, data: { damage: surgeDamage } });

  let surgeKillCount = 0;
for (let index = 0; index < state.enemies.length; index += 1) {
    const enemy = state.enemies[index];
    const hitDistance = distanceSquaredToSegment(
      enemy.x,
      enemy.y,
      surgeStartX,
      surgeStartY,
      player.x,
      player.y,
    );
    if (hitDistance <= (player.radius + enemy.radius + 26) ** 2) {
      enemy.hp -= surgeDamage;
      if (enemy.hp <= 0) {
        state.chain = onKill(state.chain);
        deps.addKillScore(state, 20);
        state.killCount += 1;
        state.xp += 10;
        surgeKillCount += 1;
        deps.spawnXpPickup(state, enemy.x, enemy.y);
        deps.maybeDropPowerUp(state, enemy.x, enemy.y, events);
        state.enemies.splice(index, 1);
        events.push({ type: 'enemy_died', tick: state.tick, x: enemy.x, y: enemy.y, data: { kind: enemy.kind } });
        index -= 1;
      }
    }
  }
  if (surgeKillCount > 0) {
    player.surgeCooldown *= 0.6;
  }
}

if (player.fireBufferMs > 0 && player.fireCooldown <= 0) {
  const aimX = player.aimX || 1;
  const aimY = player.aimY || 0;
  const shotX = player.x + aimX * 18;
  const shotY = player.y + aimY * 18;
  deps.spawnProjectile(state, shotX, shotY, aimX, aimY, player.projectileSpeed, player.projectileDamage, 'player', 4);
  player.fireCooldown = 1000 / player.shotRate;
  player.fireBufferMs = 0;
  events.push({ type: 'player_fire', tick: state.tick, x: shotX, y: shotY });
}

player.missileCooldown = Math.max(0, player.missileCooldown - deps.tickMs);
if (player.missileDamage > 0 && player.missileCooldown <= 0) {
  const targets: Array<{ x: number; y: number; distanceSq: number }> = [];

  for (const enemy of state.enemies) {
    if ((enemy.spawnWarningMs ?? 0) > 0) continue;
    targets.push({
      x: enemy.x,
      y: enemy.y,
      distanceSq: distanceSquared(player.x, player.y, enemy.x, enemy.y),
    });
  }

  if (state.boss && state.boss.active) {
    targets.push({
      x: state.boss.x,
      y: state.boss.y,
      distanceSq: distanceSquared(player.x, player.y, state.boss.x, state.boss.y),
    });
  }

  targets.sort((a, b) => a.distanceSq - b.distanceSq);
  const axisVolleySize = deps.missileVolleySize(state.axisLevels.missiles);
  // Support direct state tweaks/tests that set damage without raising the
  // axis, while higher axis levels scale the volley count one-for-one.
  const volleySize = Math.max(axisVolleySize, 1);

  if (targets.length > 0) {
    for (let missileIndex = 0; missileIndex < volleySize; missileIndex += 1) {
      const target = targets[Math.min(missileIndex, targets.length - 1)];
      const baseDirection = normalize(target.x - player.x, target.y - player.y);
      const spreadIndex = missileIndex - (volleySize - 1) / 2;
      const spreadAngle = spreadIndex * 0.08;
      const cos = Math.cos(spreadAngle);
      const sin = Math.sin(spreadAngle);
      const missileDirection = {
        x: baseDirection.x * cos - baseDirection.y * sin,
        y: baseDirection.x * sin + baseDirection.y * cos,
      };
      const lateralOffset = spreadIndex * 7;
      const perpendicular = { x: -missileDirection.y, y: missileDirection.x };

      deps.spawnProjectile(
        state,
        player.x + missileDirection.x * 16 + perpendicular.x * lateralOffset,
        player.y + missileDirection.y * 16 + perpendicular.y * lateralOffset,
        missileDirection.x,
        missileDirection.y,
        620,
        player.missileDamage,
        'player',
        5,
        'missile',
      );
    }
    player.missileCooldown = 1200;
    events.push({
      type: 'missile_fire',
      tick: state.tick,
      x: player.x,
      y: player.y,
      data: { count: volleySize },
    });
  }
}

}
