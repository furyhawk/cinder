import type { ArenaLayout } from './arena/geometry';
import type { MutationState } from './arena/mutate';
import type { BossRuntimeState } from './boss';
import type { Difficulty, PowerUpSpawnType, PowerUpType, UpgradeAxis } from './contracts';
import type { EnemyType } from './enemy-types';
import type { SimEvent } from './events';
import type { ChainState } from './systems/chain';

export interface StageDefinition {
  id: string;
  name: string;
  waveCount: number;
  bossId: string;
  bossName: string;
  /** Enemy archetypes the stage's spawn director may field. */
  enemyPool?: EnemyType[];
}

export interface InputFrame {
  tick: number;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  fire: boolean;
  surge: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  moveSpeed: number;
  fireCooldown: number;
  shotRate: number;
  projectileSpeed: number;
  projectileDamage: number;
  aimX: number;
  aimY: number;
  invuln: number;
  surgeCooldown: number;
  surgeTimer: number;
  surgeDamage: number;
  surgeDistance: number;
  shield: number;
  fireBufferMs: number;
  surgeBufferMs: number;
  missileDamage: number;
  missileCooldown: number;
}

export interface ProjectileState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  owner: 'player' | 'enemy' | 'boss';
  /** Presentation hint; never used for simulation decisions. */
  kind?: 'blaster' | 'missile' | 'enemy' | 'boss';
  /** A near miss is rewarded only once for each projectile. */
  grazed?: boolean;
}

export interface EnemyState {
  id: number;
  kind: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  fireCooldown: number;
  seed: number;
  /** Remaining warning time before the enemy becomes active and dangerous. */
  spawnWarningMs?: number;
}

export type BossState = BossRuntimeState & { active: boolean };

export interface PickupState {
  id: number;
  x: number;
  y: number;
  value: number;
  radius: number;
  lifeMs: number;
}

export interface PowerUpState {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
}

export interface WorldState {
  tick: number;
  seed: string;
  difficulty: Difficulty;
  status: 'playing' | 'won' | 'lost';
  /** Next standard wave number, preserved for save/replay compatibility. */
  wave: number;
  waveTimer: number;
  /** Main wave currently being fought, or 0 before the first wave starts. */
  activeWave: number;
  /** 1-based index of the mini-wave currently being fought. */
  miniWave: number;
  /** Number of mini-waves that make up the active main wave. */
  miniWaveTotal: number;
  /** Remaining pause between mini-waves; null when not between groups. */
  miniWaveBreakMs: number | null;
  /** Full duration of the current mini-wave pause, for progress display. */
  miniWaveBreakTotalMs: number;
  /** Threat budgets still queued for the active main wave. */
  miniWaveBudgets: number[];
  /** Remaining inter-wave breathing room; null when the next wave is not in a break. */
  waveBreakMs: number | null;
  /** Full duration of the current inter-wave break, for progress display. */
  waveBreakTotalMs: number;
  /** Remaining time before the announced boss arrives; zero when inactive. */
  bossWarningMs: number;
  /** Full duration of the active boss announcement, for progress display. */
  bossWarningTotalMs: number;
  boss: BossState | null;
  /** 1-based campaign stage. */
  stage: number;
  /** Player-facing stage name, e.g. FOUNDRY or FORGEHEART. */
  stageName: string;
  /** 1-based wave within the current stage. */
  stageWave: number;
  /** Number of standard waves in the current stage. */
  stageWaveTotal: number;
  /** Remaining inter-stage transition; zero when waves may spawn. */
  stageTransitionMs: number;
  /** Full duration of the current inter-stage transition, for progress display. */
  stageTransitionTotalMs: number;
  /** Total bosses defeated in this run. */
  bossesDefeated: number;
  /** True while an inter-stage transition is waiting to start its first wave. */
  stageAwaitingFirstWave: boolean;
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: ProjectileState[];
  pickups: PickupState[];
  powerUps: PowerUpState[];
  xp: number;
  axisLevels: Record<UpgradeAxis, number>;
  killCount: number;
  score: number;
  /** Near-miss enemy shots that refunded Surge cooldown this run. */
  grazeCount: number;
  rng: number;
  arena: MutationState;
  chain: ChainState;
}

export interface WorldOptions {
  /** Test/tuning override for the arena mutation cadence. */
  arenaIntervalMs?: number;
  /** Test/tuning override for the telegraph lead time. */
  arenaTelegraphMs?: number;
  /** Minimum reachable radius a layout must have to be applied. */
  arenaMinRadius?: number;
  /** Alternate layout catalog (used by trap-state tests). */
  layouts?: ArenaLayout[];
  /** Test/tuning override for the boss arrival announcement duration. */
  bossWarningMs?: number;
  /** Test/tuning override for the inter-wave breathing room. */
  waveBreakMs?: number;
  /** Test/tuning override for the pause between mini-waves. */
  miniWaveBreakMs?: number;
  /** Number of mini-waves that make up each standard wave. */
  miniWavesPerWave?: number;
  /** Test/tuning override for the inter-stage transition. */
  stageTransitionMs?: number;
}

export interface World {
  state: WorldState;
  step(input: InputFrame): SimEvent[];
  hash(): string;
  applyUpgrade(id: UpgradeAxis): void;
  spawnPowerUp(type: PowerUpSpawnType, x: number, y: number): PowerUpState;
  collectPowerUp(index: number): boolean;
  restart(): void;
}
