import { ENEMIES } from '../data/content';
import type { EnemyData } from '../data/types';
import {
  ENEMY_ATTACK_PATTERNS,
  ENEMY_MOVEMENT_IDS,
  type EnemyAttackPatternId,
  type EnemyMovementId,
  type EnemyRenderId,
} from './contracts';
import type { EnemyType } from './enemy-types';

export interface EnemyAttackSpec {
  pattern: EnemyAttackPatternId;
  range: number;
  intervalMs: number;
  cooldownMs: number;
  projectileSpeed: number;
  projectileDamage: number;
  projectileRadius: number;
  telegraphMs: number;
}

export interface EnemyOnDeathSpec {
  type: 'split';
  child: EnemyType;
  count: number;
  radiusOffset: number;
  angleTickRate: number;
}

export interface EnemyArchetype {
  id: EnemyType;
  stats: EnemyData;
  movement: EnemyMovementId;
  attack: EnemyAttackSpec | null;
  onDeath: EnemyOnDeathSpec | null;
  spawnOrder: number;
  render: EnemyRenderId;
  common: boolean;
}

function assertMovement(value: string): EnemyMovementId {
  if (!(ENEMY_MOVEMENT_IDS as readonly string[]).includes(value)) {
    throw new Error(`Unknown enemy movement strategy: ${value}`);
  }
  return value as EnemyMovementId;
}

function assertAttackPattern(value: string): EnemyAttackPatternId {
  if (!(ENEMY_ATTACK_PATTERNS as readonly string[]).includes(value)) {
    throw new Error(`Unknown enemy attack pattern: ${value}`);
  }
  return value as EnemyAttackPatternId;
}

function buildArchetypes(): Record<EnemyType, EnemyArchetype> {
  const archetypes = {} as Record<EnemyType, EnemyArchetype>;
  for (const enemy of ENEMIES) {
    const fire = enemy.fire;
    archetypes[enemy.id] = {
      id: enemy.id,
      stats: enemy,
      movement: assertMovement(enemy.movement),
      attack: fire
        ? {
            pattern: assertAttackPattern(fire.pattern),
            range: fire.range,
            intervalMs: fire.intervalMs,
            cooldownMs: fire.intervalMs,
            projectileSpeed: fire.projectileSpeed,
            projectileDamage: fire.projectileDamage,
            projectileRadius: fire.projectileRadius,
            telegraphMs: fire.telegraphMs,
          }
        : null,
      onDeath: enemy.onDeath
        ? {
            type: 'split',
            child: enemy.onDeath.child as EnemyType,
            count: enemy.onDeath.count,
            radiusOffset: enemy.onDeath.radiusOffset,
            angleTickRate: enemy.onDeath.angleTickRate,
          }
        : null,
      spawnOrder: enemy.spawnOrder,
      render: enemy.id,
      common: enemy.common,
    };
  }
  return archetypes;
}

export const ENEMY_ARCHETYPES: Readonly<Record<EnemyType, EnemyArchetype>> =
  buildArchetypes();

export const ENEMY_ARCHETYPE_LIST: readonly EnemyArchetype[] = Object.values(ENEMY_ARCHETYPES);

/** Spawn priority, strongest campaign specialists first. */
export const ENEMY_SPAWN_ORDER: readonly EnemyType[] = [...ENEMY_ARCHETYPE_LIST]
  .sort((a, b) => a.spawnOrder - b.spawnOrder)
  .map((archetype) => archetype.id);

/** Low-tier common enemies used to build swarm groups. */
export const COMMON_ENEMY_TYPES: readonly EnemyType[] = ENEMY_ARCHETYPE_LIST.filter(
  (archetype) => archetype.common,
).map((archetype) => archetype.id);
