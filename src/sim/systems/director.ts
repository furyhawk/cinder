import type { EnemyType } from '../enemy-types';
import { ENEMY_ARCHETYPES, ENEMY_SPAWN_ORDER } from '../enemy-archetypes';

export interface SpawnPoint {
  x: number;
  y: number;
}

export interface SpawnPlanEntry {
  type: EnemyType;
  delayMs: number;
  point: SpawnPoint;
  threat: number;
}

export interface SwarmSpawnOptions {
  count: number;
  types: readonly EnemyType[];
}

export { ENEMY_SPAWN_ORDER };

export const ENEMY_THREAT_COST: Record<EnemyType, number> = {
  drone: ENEMY_ARCHETYPES.drone.stats.threat,
  runner: ENEMY_ARCHETYPES.runner.stats.threat,
  orbiter: ENEMY_ARCHETYPES.orbiter.stats.threat,
  charger: ENEMY_ARCHETYPES.charger.stats.threat,
  turret: ENEMY_ARCHETYPES.turret.stats.threat,
  spinner: ENEMY_ARCHETYPES.spinner.stats.threat,
  splitter: ENEMY_ARCHETYPES.splitter.stats.threat,
  lancer: ENEMY_ARCHETYPES.lancer.stats.threat,
  weaver: ENEMY_ARCHETYPES.weaver.stats.threat,
  bomber: ENEMY_ARCHETYPES.bomber.stats.threat,
  sentinel: ENEMY_ARCHETYPES.sentinel.stats.threat,
  mortar: ENEMY_ARCHETYPES.mortar.stats.threat,
  juggernaut: ENEMY_ARCHETYPES.juggernaut.stats.threat,
  brute: ENEMY_ARCHETYPES.brute.stats.threat,
  archer: ENEMY_ARCHETYPES.archer.stats.threat,
  shade: ENEMY_ARCHETYPES.shade.stats.threat,
  prism: ENEMY_ARCHETYPES.prism.stats.threat,
  marauder: ENEMY_ARCHETYPES.marauder.stats.threat,
  voidling: ENEMY_ARCHETYPES.voidling.stats.threat,
};

function distanceSquared(a: SpawnPoint, b: SpawnPoint): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function nearestValid(points: SpawnPoint[], player: SpawnPoint): SpawnPoint[] {
  return points.filter((point) => distanceSquared(point, player) >= 120 * 120);
}

function selectSpreadPoint(
  points: SpawnPoint[],
  player: SpawnPoint,
  selected: SpawnPoint[],
): SpawnPoint {
  if (selected.length === 0) {
    let best = points[0];
    let bestDistance = -1;
    for (const point of points) {
      const candidateDistance = distanceSquared(point, player);
      if (candidateDistance > bestDistance) {
        best = point;
        bestDistance = candidateDistance;
      }
    }
    return best;
  }

  let best = points[0];
  let bestSeparation = -1;
  for (const point of points) {
    let nearestSelected = Number.POSITIVE_INFINITY;
    for (const chosen of selected) {
      nearestSelected = Math.min(nearestSelected, distanceSquared(point, chosen));
    }
    if (nearestSelected > bestSeparation) {
      best = point;
      bestSeparation = nearestSelected;
    }
  }
  return best;
}

function takeSpawnPoint(
  available: SpawnPoint[],
  usablePoints: SpawnPoint[],
  player: SpawnPoint,
  selected: SpawnPoint[],
): SpawnPoint {
  if (available.length === 0) {
    available.push(...usablePoints);
  }
  const point = selectSpreadPoint(available, player, selected);
  available.splice(available.indexOf(point), 1);
  selected.push(point);
  return point;
}

export function planWaveSpawns(
  threatBudget: number,
  points: SpawnPoint[],
  player: SpawnPoint,
  minimumSpawnsOrAllowedTypes: number | readonly EnemyType[] = 1,
  allowedTypes: readonly EnemyType[] = ENEMY_SPAWN_ORDER,
  swarm?: SwarmSpawnOptions,
): SpawnPlanEntry[] {
  const validPoints = nearestValid(points, player);
  const usablePoints = validPoints.length > 0 ? validPoints : points;
  const result: SpawnPlanEntry[] = [];
  const selected: SpawnPoint[] = [];
  const available = [...usablePoints];
  const minimumSpawns =
    typeof minimumSpawnsOrAllowedTypes === 'number' ? minimumSpawnsOrAllowedTypes : 1;
  const typePool =
    typeof minimumSpawnsOrAllowedTypes === 'number'
      ? allowedTypes
      : minimumSpawnsOrAllowedTypes;
  const minSpawns = Math.max(1, Math.floor(minimumSpawns));
  const allowed = new Set(typePool);
  const spawnOrder = ENEMY_SPAWN_ORDER.filter((type) => allowed.has(type));
  if (spawnOrder.length === 0) return result;
  let remaining = threatBudget;

  while (remaining > 0) {
    // Reserve one threat for each still-required spawn so a mini-wave can
    // never collapse into a single expensive enemy when it was meant to feel
    // like a group. Once the minimum is met, keep the original high-threat
    // first ordering for wave variety.
    const spawnsStillRequired = Math.max(0, minSpawns - result.length);
    const spendable = remaining - Math.max(0, spawnsStillRequired - 1);
    const nextType =
      spawnOrder.find((type) => ENEMY_THREAT_COST[type] <= spendable) ??
      spawnOrder.find((type) => ENEMY_THREAT_COST[type] <= remaining);
    if (!nextType) break;

    const point = takeSpawnPoint(available, usablePoints, player, selected);
    result.push({
      type: nextType,
      delayMs: 600,
      point,
      threat: ENEMY_THREAT_COST[nextType],
    });
    remaining -= ENEMY_THREAT_COST[nextType];
  }

  if (swarm) {
    // Swarm fodder rides on top of the threat budget so waves stay readable
    // while fielding a much larger pack of common enemies.
    const swarmCount = Math.max(0, Math.floor(swarm.count));
    const swarmTypes = swarm.types.filter((type) => allowed.has(type));
    for (let index = 0; index < swarmCount && swarmTypes.length > 0; index += 1) {
      const type = swarmTypes[index % swarmTypes.length];
      result.push({
        type,
        delayMs: 600,
        point: takeSpawnPoint(available, usablePoints, player, selected),
        threat: 0,
      });
    }
  }

  return result;
}

