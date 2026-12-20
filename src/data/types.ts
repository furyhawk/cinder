import type { Difficulty, PowerUpType, UpgradeAxis } from '../sim/contracts';
import type { EnemyType } from '../sim/enemy-types';

export interface TuningData {
  tickRateHz: number;
  playerMoveSpeed: number;
  playerRadius: number;
  surgeDurationMs: number;
  surgeIFramesMs: number;
  surgeCooldownMs: number;
  surgeDamage: number;
  primaryFireRate: number;
  playerProjectileSpeed: number;
  hitStopOnKillMs: number;
  arenaMutationIntervalSeconds: number;
  arenaMutationTelegraphMs: number;
  bossTelegraphFloorMsGen1: number;
  maxLiveEntities: number;
  particleBudget: number;
}

export interface EnemyFireData {
  pattern: string;
  intervalMs: number;
  projectileSpeed: number;
  projectileDamage: number;
  projectileRadius: number;
  range: number;
  telegraphMs: number;
}

export interface EnemyOnDeathData {
  type: string;
  child: string;
  count: number;
  radiusOffset: number;
  angleTickRate: number;
}

export interface EnemyData {
  id: EnemyType;
  hp: number;
  radius: number;
  speed: number;
  contactDamage: number;
  behaviour: string;
  /** Low-tier fodder eligible for swarm spawns. */
  common: boolean;
  movement: string;
  fire?: EnemyFireData;
  onDeath?: EnemyOnDeathData;
  threat: number;
  silhouette: number;
  spawnOrder: number;
}

export interface StageData {
  id: string;
  name: string;
  waveCount: number;
  bossId: string;
  bossName: string;
  enemyPool: EnemyType[];
}

export interface DifficultyModifiersData {
  enemyHpMul: number;
  enemyProjectileSpeedMul: number;
  enemySpawnBudgetMul: number;
  telegraphMul: number;
  enemySpeedMul: number;
}

export type DifficultyData = Record<Difficulty, DifficultyModifiersData>;

export interface UpgradeData {
  id: string;
  axis: UpgradeAxis;
  label: string;
  description: string;
  cost: number;
  costStep: number;
}

export interface WaveData {
  id: string;
  threatBudget: number;
  restAfterMs?: number;
}

export interface PowerUpData {
  type: PowerUpType;
  axis: UpgradeAxis | null;
  label: string;
  description: string;
  color: string;
}

export interface BossModuleData {
  id: string;
  offset: [number, number];
  radius: number;
  hp: number;
  exposesDuringPattern?: string;
}

export interface BossProjectileGroupData {
  count: number;
  speed: number;
  spreadDeg: number;
  pattern: 'fan' | 'ring' | 'spiral' | 'aimed';
  damage: number;
}

export interface BossPatternData {
  id: string;
  durationMs: number;
  telegraphMs: number;
  vulnerableWindowMs: number;
  projectiles: BossProjectileGroupData[];
  movement: 'drift' | 'stationary' | 'reposition';
}

export interface BossData {
  id: string;
  generation: 1 | 2;
  displayName?: string;
  coreHp: number;
  modules: BossModuleData[];
  patterns: BossPatternData[];
  phaseThresholds: number[];
}

export interface ContentData {
  tuning: TuningData;
  enemies: EnemyData[];
  stages: StageData[];
  difficulty: DifficultyData;
  upgrades: UpgradeData[];
  waves: WaveData[];
  powerups: PowerUpData[];
  bosses: BossData[];
}
