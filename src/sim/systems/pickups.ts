import type { Point } from '../arena/geometry';
import type { PowerUpType } from '../contracts';
import type { SimEvent } from '../events';
import { distanceSquared, normalize } from '../math';
import type { WorldState } from '../world';

export interface PickupPhaseDeps {
  tickMs: number;
  maxEnemies: number;
  maxProjectiles: number;
  powerUpMagnetRadius: number;
  powerUpMagnetSpeed: number;
  resolveArenaPosition: (
    polygon: Point[],
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ) => { x: number; y: number };
  applyPowerUpEffect: (state: WorldState, type: PowerUpType) => void;
}

export function stepPickupPhase(
  state: WorldState,
  arenaPolygon: Point[],
  events: SimEvent[],
  deps: PickupPhaseDeps,
): void {
  const player = state.player;
if (state.pickups.length > 0) {
  for (let pickupIndex = state.pickups.length - 1; pickupIndex >= 0; pickupIndex -= 1) {
    const pickup = state.pickups[pickupIndex];
    pickup.lifeMs -= deps.tickMs;
    const magnetRadius = 100;
    const pickDistance = distanceSquared(player.x, player.y, pickup.x, pickup.y);
    if (pickDistance <= magnetRadius * magnetRadius) {
      const toward = normalize(player.x - pickup.x, player.y - pickup.y);
      const nextPickupX = pickup.x + toward.x * 240 * (deps.tickMs / 1000);
      const nextPickupY = pickup.y + toward.y * 240 * (deps.tickMs / 1000);
      const pickupPosition = deps.resolveArenaPosition(arenaPolygon, pickup.x, pickup.y, nextPickupX, nextPickupY);
      pickup.x = pickupPosition.x;
      pickup.y = pickupPosition.y;
    }

    if (state.enemies.length > deps.maxEnemies) {
      state.enemies.splice(deps.maxEnemies);
    }
    if (state.projectiles.length > deps.maxProjectiles) {
      state.projectiles.splice(0, state.projectiles.length - deps.maxProjectiles);
    }
    if (pickDistance <= (player.radius + pickup.radius) ** 2) {
      state.xp += pickup.value;
      state.pickups.splice(pickupIndex, 1);
      events.push({ type: 'pickup', tick: state.tick, x: pickup.x, y: pickup.y, data: { value: pickup.value } });
    } else if (pickup.lifeMs <= 0) {
      state.pickups.splice(pickupIndex, 1);
    }
  }
}

if (state.powerUps.length > 0) {
  for (let powerUpIndex = state.powerUps.length - 1; powerUpIndex >= 0; powerUpIndex -= 1) {
    const powerUp = state.powerUps[powerUpIndex];
    powerUp.lifeMs -= deps.tickMs;
    const powerUpDistance = distanceSquared(player.x, player.y, powerUp.x, powerUp.y);

    if (powerUpDistance <= deps.powerUpMagnetRadius * deps.powerUpMagnetRadius) {
      const toward = normalize(player.x - powerUp.x, player.y - powerUp.y);
      const nextPowerUpX = powerUp.x + toward.x * deps.powerUpMagnetSpeed * (deps.tickMs / 1000);
      const nextPowerUpY = powerUp.y + toward.y * deps.powerUpMagnetSpeed * (deps.tickMs / 1000);
      const powerUpPosition = deps.resolveArenaPosition(arenaPolygon, powerUp.x, powerUp.y, nextPowerUpX, nextPowerUpY);
      powerUp.x = powerUpPosition.x;
      powerUp.y = powerUpPosition.y;
    }

    if (powerUpDistance <= (player.radius + powerUp.radius) ** 2) {
      deps.applyPowerUpEffect(state, powerUp.type);
      state.powerUps.splice(powerUpIndex, 1);
      events.push({
        type: 'powerup_collected',
        tick: state.tick,
        x: powerUp.x,
        y: powerUp.y,
        data: { powerUp: powerUp.type },
      });
    } else if (powerUp.lifeMs <= 0) {
      state.powerUps.splice(powerUpIndex, 1);
    }
  }
}

}
