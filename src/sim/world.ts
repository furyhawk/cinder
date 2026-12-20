import type { SimEvent } from './events';
import { createRng } from './rng';
import { TICK_MS } from './tick';
import { clamp, normalize } from './math';
import {
  CRUCIBLE_ENEMY_TYPES,
  FOUNDRY_ENEMY_TYPES,
  FORGE_CORE_ENEMY_TYPES,
  OBSIDIAN_VAULT_ENEMY_TYPES,
  SLAG_WORKS_ENEMY_TYPES,
  type EnemyType,
} from './enemy-types';
import { createMutationState, type MutationState } from './arena/mutate';
import { foundryLayouts } from './arena/layouts';
import { polygonBounds, type ArenaLayout, type Point } from './arena/geometry';
import {
  findSafeInteriorPoint,
  isPositionSafe,
  pointInPolygon,
  polygonCentroid,
} from './arena/validate';
import { stepEnemyBehaviour } from './entities/enemy';
import { ENEMY_ARCHETYPES, type EnemyAttackSpec } from './enemy-archetypes';
import { planWaveSpawns } from './systems/director';
import { stepProjectilePhase, type ProjectilePhaseDeps } from './systems/projectiles';
import { stepEnemyPhase, type EnemyPhaseDeps } from './systems/enemies';
import { stepPickupPhase, type PickupPhaseDeps } from './systems/pickups';
import { stepProgressPhase, type ProgressPhaseDeps } from './systems/progress';
import { stepPlayerPhase, type PlayerPhaseDeps } from './systems/player';
import { stepWaveBreakPhase, type WaveBreakPhaseDeps } from './systems/wave-break';
import { createChainState, onDamageTaken, stepChain, type ChainState } from './systems/chain';
import {
  normalizePowerUpType,
  powerUpDefinition,
  powerUpDropForKill,
  POWER_UP_LIFETIME_MS,
  POWER_UP_MAGNET_RADIUS,
  POWER_UP_MAGNET_SPEED,
  type PowerUpSpawnType,
  type PowerUpType,
} from './powerups';
import { createBossRuntime, type BossRuntimeState, type BossSpec } from './boss';
import { BOSSES, DIFFICULTY, STAGES, TUNING, UPGRADES, WAVES } from '../data/content';
import {
  DIFFICULTY_OPTIONS,
  UPGRADE_AXES,
  type Difficulty,
  type UpgradeAxis,
  type UpgradeId,
} from './contracts';

export { DIFFICULTY_OPTIONS, UPGRADE_AXES };
export type { Difficulty, UpgradeAxis, UpgradeId };

export interface StageDefinition {
  id: string;
  name: string;
  waveCount: number;
  bossId: string;
  bossName: string;
  /** Enemy archetypes the stage's spawn director may field. */
  enemyPool?: EnemyType[];
}

export const STAGE_DEFINITIONS: readonly StageDefinition[] = STAGES;
export const STAGE_COUNT = STAGE_DEFINITIONS.length;
/** Intermission between a cleared stage and the next stage's first wave. */
export const STAGE_TRANSITION_MS = 3500;

export interface UpgradeAxisDefinition {
  axis: UpgradeAxis;
  label: string;
  description: string;
}

const UPGRADE_AXES_DATA = UPGRADES;

export const UPGRADE_AXIS_DEFINITIONS: readonly UpgradeAxisDefinition[] = UPGRADE_AXES_DATA.map(
  (upgrade) => ({
    axis: upgrade.axis,
    label: upgrade.label.toUpperCase(),
    description: upgrade.description,
  }),
);

const UPGRADE_AXIS_COST: Record<UpgradeAxis, { base: number; step: number }> = Object.fromEntries(
  UPGRADE_AXES_DATA.map((upgrade) => [
    upgrade.axis,
    { base: upgrade.cost, step: upgrade.costStep },
  ]),
) as Record<UpgradeAxis, { base: number; step: number }>;

export function upgradeAxisCost(axis: UpgradeAxis, level: number): number {
  const cost = UPGRADE_AXIS_COST[axis];
  return cost.base + Math.max(0, level) * cost.step;
}

/** Number of missiles fired per volley at a given Missiles axis level. */
export function missileVolleySize(level: number): number {
  return Math.max(0, Math.floor(level));
}

export {
  CRUCIBLE_ENEMY_TYPES,
  FOUNDRY_ENEMY_TYPES,
  FORGE_CORE_ENEMY_TYPES,
  OBSIDIAN_VAULT_ENEMY_TYPES,
  SLAG_WORKS_ENEMY_TYPES,
};
export type { EnemyType };
const ENEMY_TYPE_SET: ReadonlySet<string> = new Set(CRUCIBLE_ENEMY_TYPES);
export interface InputFrame {
  tick: number;
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  fire: boolean;
  surge: boolean;
}

export type { SimEvent } from './events';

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
  activeWave?: number;
  /** 1-based index of the mini-wave currently being fought. */
  miniWave?: number;
  /** Number of mini-waves that make up the active main wave. */
  miniWaveTotal?: number;
  /** Remaining pause between mini-waves; null when not between groups. */
  miniWaveBreakMs?: number | null;
  /** Full duration of the current mini-wave pause, for progress display. */
  miniWaveBreakTotalMs?: number;
  /** Threat budgets still queued for the active main wave. */
  miniWaveBudgets?: number[];
  /** Remaining inter-wave breathing room; null when the next wave is not in a break. */
  waveBreakMs: number | null;
  /** Full duration of the current inter-wave break, for progress display. */
  waveBreakTotalMs: number;
  /** Remaining time before the announced boss arrives; zero when inactive. */
  bossWarningMs: number;
  /** Full duration of the active boss announcement, for progress display. */
  bossWarningTotalMs: number;
  boss: BossState | null;
  /** 1-based campaign stage. Optional for save/replay compatibility. */
  stage?: number;
  /** Player-facing stage name, e.g. FOUNDRY or FORGEHEART. */
  stageName?: string;
  /** 1-based wave within the current stage. */
  stageWave?: number;
  /** Number of standard waves in the current stage. */
  stageWaveTotal?: number;
  /** Remaining inter-stage transition; zero when waves may spawn. */
  stageTransitionMs?: number;
  /** Full duration of the current inter-stage transition. */
  stageTransitionTotalMs?: number;
  /** Total bosses defeated in this run. */
  bossesDefeated?: number;
  /** True while an inter-stage transition is waiting to start its first wave. */
  stageAwaitingFirstWave?: boolean;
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

const ARENA_WIDTH = 1280;
const ARENA_HEIGHT = 720;
export const BOSS_SPAWN_X = ARENA_WIDTH / 2;
export const BOSS_SPAWN_Y = 210;
export const BOSS_WARNING_DURATION_MS = 5000;
export const WAVE_BREATHING_ROOM_MS = 4500;
/** Standard waves are split into this many smaller spawn groups. */
export const MINI_WAVES_PER_WAVE = 3;
/** Short beat between mini-waves so each new group gets a readable entrance. */
export const MINI_WAVE_BREAK_MS = 300;
/** Extra clearance beyond the collision hull that counts as a near miss. */
export const GRAZE_MARGIN_PX = 18;
/** Surge cooldown removed by one vulnerable, once-per-projectile near miss. */
export const GRAZE_SURGE_REFUND_MS = 90;
const DEFAULT_ARENA_INTERVAL_MS = TUNING.arenaMutationIntervalSeconds * 1000;
const DEFAULT_ARENA_TELEGRAPH_MS = TUNING.arenaMutationTelegraphMs;
const DEFAULT_ARENA_MIN_RADIUS = 160;
const RELOCATION_IFRAME_MS = 45;
const MAX_ENEMIES = TUNING.maxLiveEntities;
const MAX_PROJECTILES = 1800;
const PROJECTILE_LIFE_MS = 2400;
export const ENEMY_SPAWN_WARNING_MS = 600;

function requiredBossSpec(id: string, generation: 1 | 2): BossSpec {
  const spec = BOSSES.find((boss) => boss.id === id && boss.generation === generation);
  if (!spec) {
    throw new Error(`Missing boss specification: ${id} gen${generation}`);
  }
  return spec;
}

const WARDEN_SPECS: Record<1 | 2, BossSpec> = {
  1: requiredBossSpec('warden', 1),
  2: requiredBossSpec('warden', 2),
};
const BOSS_SPECS_BY_ID: Record<string, BossSpec> = {
  forgeheart: requiredBossSpec('forgeheart', 2),
  slagmaw: requiredBossSpec('slagmaw', 2),
  obsidian_seraph: requiredBossSpec('obsidian_seraph', 2),
  cinder_sovereign: requiredBossSpec('cinder_sovereign', 2),
};

export interface DifficultyModifiers {
  enemyHpMul: number;
  enemyProjectileSpeedMul: number;
  enemySpawnBudgetMul: number;
  telegraphMul: number;
  enemySpeedMul: number;
}

/** Authored difficulty multipliers shared by runtime scaling and tests. */
export const DIFFICULTY_MODIFIERS: Readonly<Record<Difficulty, DifficultyModifiers>> = DIFFICULTY;

export function difficultyModifiersFor(difficulty: Difficulty): DifficultyModifiers {
  return { ...DIFFICULTY_MODIFIERS[difficulty] };
}

const WAVE_DATA = WAVES.filter((wave) => !wave.id.includes('boss'));


export function createInputFrame(
  tick: number,
  overrides: Partial<InputFrame> = {},
): InputFrame {
  return {
    tick,
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    fire: false,
    surge: false,
    ...overrides,
  };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (value && typeof value === 'object') {
    const sortedKeys = Object.keys(value as Record<string, unknown>).sort();
    const body = sortedKeys
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
      .join(',');
    return `{${body}}`;
  }

  return JSON.stringify(value);
}

function createInitialState(seed: string, difficulty: Difficulty, layouts: ArenaLayout[]): WorldState {
  return {
    tick: 0,
    seed,
    difficulty,
    status: 'playing',
    wave: 1,
    waveTimer: 0,
    activeWave: 0,
    miniWave: 0,
    miniWaveTotal: 0,
    miniWaveBreakMs: null,
    miniWaveBreakTotalMs: 0,
    miniWaveBudgets: [],
    waveBreakMs: null,
    waveBreakTotalMs: 0,
    bossWarningMs: 0,
    bossWarningTotalMs: 0,
    boss: null,
    stage: 1,
    stageName: STAGE_DEFINITIONS[0]?.name ?? 'FOUNDRY',
    stageWave: 1,
    stageWaveTotal: STAGE_DEFINITIONS[0]?.waveCount ?? 5,
    stageTransitionMs: 0,
    stageTransitionTotalMs: 0,
    bossesDefeated: 0,
    stageAwaitingFirstWave: false,
    player: {
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT / 2,
      vx: 0,
      vy: 0,
      radius: TUNING.playerRadius,
      hp: 100,
      maxHp: 100,
      moveSpeed: TUNING.playerMoveSpeed,
      fireCooldown: 0,
      shotRate: TUNING.primaryFireRate,
      projectileSpeed: TUNING.playerProjectileSpeed,
      projectileDamage: 22,
      aimX: 1,
      aimY: 0,
      invuln: 0,
      surgeCooldown: 0,
      surgeTimer: 0,
      surgeDamage: TUNING.surgeDamage,
      surgeDistance: 110,
      shield: 0,
      fireBufferMs: 0,
      surgeBufferMs: 0,
      missileDamage: 0,
      missileCooldown: 0,
    },
    enemies: [],
    projectiles: [],
    pickups: [],
    powerUps: [],
    xp: 0,
    axisLevels: {
      speed: 0,
      shields: 0,
      missiles: 0,
      blaster: 0,
      surge: 0,
    },
    killCount: 0,
    score: 0,
    grazeCount: 0,
    rng: 0,
    arena: createMutationState(layouts[0]?.id ?? 'foundry_ring'),
    chain: createChainState(),
  };
}

function spawnProjectile(
  state: WorldState,
  x: number,
  y: number,
  directionX: number,
  directionY: number,
  speed: number,
  damage: number,
  owner: 'player' | 'enemy' | 'boss',
  radius = 4,
  kind: ProjectileState['kind'] = 'blaster',
): void {
  if (state.projectiles.length >= MAX_PROJECTILES) {
    state.projectiles.splice(0, state.projectiles.length - MAX_PROJECTILES + 1);
  }
  const length = Math.hypot(directionX, directionY) || 1;
  const speedMultiplier =
    owner === 'player' ? 1 : DIFFICULTY_MODIFIERS[state.difficulty].enemyProjectileSpeedMul;
  const scaledSpeed = speed * speedMultiplier;
  state.projectiles.push({
    x,
    y,
    vx: (directionX / length) * scaledSpeed,
    vy: (directionY / length) * scaledSpeed,
    radius,
    damage,
    life: PROJECTILE_LIFE_MS,
    owner,
    kind,
  });
}

function fireEnemyProjectile(
  state: WorldState,
  enemy: EnemyState,
  angle: number,
  attack: EnemyAttackSpec,
): void {
  spawnProjectile(
    state,
    enemy.x,
    enemy.y,
    Math.cos(angle),
    Math.sin(angle),
    attack.projectileSpeed,
    attack.projectileDamage,
    'enemy',
    attack.projectileRadius,
  );
}

function fireEnemyPattern(
  state: WorldState,
  enemy: EnemyState,
  aimAngle: number,
  pattern: EnemyAttackSpec['pattern'],
  tick: number,
  attack: EnemyAttackSpec,
): void {
  if (pattern === 'single') {
    fireEnemyProjectile(state, enemy, aimAngle, attack);
    return;
  }
  if (pattern === 'pair') {
    for (let spread = -1; spread <= 1; spread += 2) {
      fireEnemyProjectile(state, enemy, aimAngle + spread * 0.035, attack);
    }
    return;
  }
  if (pattern === 'spread3') {
    for (let spread = -1; spread <= 1; spread += 1) {
      fireEnemyProjectile(state, enemy, aimAngle + spread * 0.14, attack);
    }
    return;
  }
  if (pattern === 'fan3') {
    for (let spread = -1; spread <= 1; spread += 1) {
      fireEnemyProjectile(state, enemy, aimAngle + spread * 0.2, attack);
    }
    return;
  }
  if (pattern === 'fan5') {
    for (let spread = -2; spread <= 2; spread += 1) {
      fireEnemyProjectile(state, enemy, aimAngle + spread * 0.11, attack);
    }
    return;
  }
  if (pattern === 'cross4') {
    const baseAngle = aimAngle + tick * 0.01;
    for (let burst = 0; burst < 4; burst += 1) {
      fireEnemyProjectile(state, enemy, baseAngle + (Math.PI * 2 * burst) / 4, attack);
    }
    return;
  }
  const counts: Record<'ring6' | 'ring8' | 'ring10' | 'ring12', { count: number; rate: number }> = {
    ring6: { count: 6, rate: 0.018 },
    ring8: { count: 8, rate: 0.02 },
    ring10: { count: 10, rate: 0.015 },
    ring12: { count: 12, rate: 0.012 },
  };
  const ring = counts[pattern];
  for (let burst = 0; burst < ring.count; burst += 1) {
    const angle = (Math.PI * 2 * burst) / ring.count + tick * ring.rate;
    fireEnemyProjectile(state, enemy, angle, attack);
  }
}

function createEnemy(
  state: WorldState,
  type: EnemyType,
  x: number,
  y: number,
  spawnWarningMs = 0,
): EnemyState {
  const spawnIndex = state.enemies.length;
  const rng = createRng(
    `${state.seed}:${state.wave}:${state.tick}:${spawnIndex}`,
    'spawn',
  );
  const stats = ENEMY_ARCHETYPES[type].stats;
  const modifiers = DIFFICULTY_MODIFIERS[state.difficulty];
  const scaledHp = stats.hp * modifiers.enemyHpMul;
  return {
    id: state.tick * 100 + spawnIndex + 1,
    kind: type,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: stats.radius,
    hp: scaledHp,
    maxHp: scaledHp,
    speed: stats.speed * modifiers.enemySpeedMul,
    contactDamage: stats.contactDamage,
    fireCooldown: rng.nextInt(0, 120),
    seed: rng.nextInt(0, 999999),
    spawnWarningMs,
  };
}

function interiorSpawnPoints(polygon: Point[], clearance: number): Array<{ x: number; y: number }> {
  const bounds = polygonBounds(polygon);
  const points: Array<{ x: number; y: number }> = [];
  const step = 100;
  const inset = clearance + 8;

  for (let y = bounds.minY + inset; y <= bounds.maxY - inset; y += step) {
    for (let x = bounds.minX + inset; x <= bounds.maxX - inset; x += step) {
      if (isPositionSafe([x, y], polygon, clearance)) {
        points.push({ x, y });
      }
    }
  }

  if (points.length > 0) return points;

  const centroid = polygonCentroid(polygon);
  const fallback = findSafeInteriorPoint(polygon, centroid, clearance);
  return [{ x: fallback[0], y: fallback[1] }];
}

function waveThreatBudget(waveNumber: number, difficulty: Difficulty): number {
  const authored = WAVE_DATA[Math.max(0, waveNumber - 1)]?.threatBudget;
  const base = authored ?? clamp(2 + waveNumber * 4, 6, 34);
  const multiplier = DIFFICULTY_MODIFIERS[difficulty].enemySpawnBudgetMul;
  return Math.max(1, Math.round(base * multiplier));
}

/** Authored threat budget for a global wave on a given difficulty. */
export function waveThreatBudgetForDifficulty(
  waveNumber: number,
  difficulty: Difficulty = 'normal',
): number {
  return waveThreatBudget(waveNumber, difficulty);
}

/** Delay between wave-start checks; scales directly with the spawn budget. */
export function enemySpawnIntervalMsFor(
  waveNumber: number,
  difficulty: Difficulty = 'normal',
): number {
  const base = 1000 / (waveNumber * 0.55 + 1.2);
  const multiplier = Math.max(0.1, DIFFICULTY_MODIFIERS[difficulty].enemySpawnBudgetMul);
  return base / multiplier;
}

function authoredWaveRestAfterMs(waveNumber: number): number {
  return WAVE_DATA[Math.max(0, waveNumber - 1)]?.restAfterMs ?? WAVE_BREATHING_ROOM_MS;
}

/**
 * Split a wave's threat budget into deterministic, nearly equal mini-wave
 * shares. The returned entries always sum to totalBudget (integer input) and
 * no share is zero when the budget can support the requested group count.
 */
export function splitWaveThreatBudget(
  totalBudget: number,
  groupCount: number,
): number[] {
  const total = Number.isFinite(totalBudget)
    ? Math.max(0, Math.floor(totalBudget))
    : 0;
  const desiredGroups = Number.isFinite(groupCount)
    ? Math.max(1, Math.floor(groupCount))
    : 1;
  const groups = Math.max(1, Math.min(desiredGroups, Math.max(1, total)));
  const base = Math.floor(total / groups);
  const remainder = total % groups;
  return Array.from({ length: groups }, (_, index) => base + (index < remainder ? 1 : 0));
}

function spawnMiniWave(
  state: WorldState,
  waveNumber: number,
  threatBudget: number,
  miniWaveIndex: number,
  miniWaveTotal: number,
  polygon: Point[],
  events: SimEvent[],
  minimumSpawns: number,
  enemyTypes: readonly EnemyType[],
): void {
  if (threatBudget <= 0) return;

  const spawnPoints = interiorSpawnPoints(polygon, 28);
  const plan = planWaveSpawns(
    threatBudget,
    spawnPoints,
    { x: state.player.x, y: state.player.y },
    minimumSpawns,
    enemyTypes,
  );

  for (const entry of plan) {
    if (state.enemies.length >= MAX_ENEMIES) break;
    state.enemies.push(
      createEnemy(
        state,
        entry.type,
        entry.point.x,
        entry.point.y,
        entry.delayMs,
      ),
    );
  }

  events.push({
    type: 'mini_wave',
    tick: state.tick,
    data: {
      phase: 'started',
      wave: waveNumber,
      miniWave: miniWaveIndex,
      total: miniWaveTotal,
      threatBudget,
    },
  });
}

function beginWave(
  state: WorldState,
  waveNumber: number,
  polygon: Point[],
  miniWavesPerWave: number,
  events: SimEvent[],
): void {
  const budgets = splitWaveThreatBudget(
    waveThreatBudget(waveNumber, state.difficulty),
    miniWavesPerWave,
  );
  const stage = state.stage ?? 1;
  state.activeWave = waveNumber;
  state.stageWave = waveNumber - firstWaveForStage(stage) + 1;
  state.stageWaveTotal = stageDefinitionFor(stage).waveCount;
  state.stageAwaitingFirstWave = false;
  state.miniWave = 1;
  state.miniWaveTotal = budgets.length;
  state.miniWaveBudgets = budgets.slice(1);
  state.miniWaveBreakMs = null;
  state.miniWaveBreakTotalMs = 0;
  const minimumSpawns = budgets.length > 1 ? 2 : 1;
  spawnMiniWave(
    state,
    waveNumber,
    budgets[0] ?? 0,
    1,
    budgets.length,
    polygon,
    events,
    minimumSpawns,
    enemyTypesForStage(state.stage ?? 1),
  );
}

function hasPendingMiniWaves(state: WorldState): boolean {
  return (state.miniWaveBudgets?.length ?? 0) > 0;
}

function spawnNextMiniWave(
  state: WorldState,
  polygon: Point[],
  events: SimEvent[],
): boolean {
  if (!hasPendingMiniWaves(state)) return false;

  const nextBudget = state.miniWaveBudgets!.shift()!;
  state.miniWave = (state.miniWave ?? 0) + 1;
  spawnMiniWave(
    state,
    state.activeWave ?? state.wave,
    nextBudget,
    state.miniWave,
    state.miniWaveTotal ?? state.miniWave,
    polygon,
    events,
    (state.miniWaveTotal ?? 1) > 1 ? 2 : 1,
    enemyTypesForStage(state.stage ?? 1),
  );
  return true;
}

function spawnXpPickup(state: WorldState, x: number, y: number): void {
  state.pickups.push({
    id: state.tick * 1000 + state.pickups.length + 1,
    x,
    y,
    value: 4,
    radius: 7,
    lifeMs: 12000,
  });
}

function spawnPowerUp(
  state: WorldState,
  type: PowerUpSpawnType,
  x: number,
  y: number,
): PowerUpState {
  const normalized = normalizePowerUpType(type);
  // Validate against content data so a typo can never create an inert pickup.
  powerUpDefinition(normalized);
  const powerUp: PowerUpState = {
    id: state.tick * 10000 + state.powerUps.length + 1,
    type: normalized,
    x,
    y,
    radius: 10,
    lifeMs: POWER_UP_LIFETIME_MS,
  };
  state.powerUps.push(powerUp);
  return powerUp;
}

function maybeDropPowerUp(
  state: WorldState,
  x: number,
  y: number,
  events: SimEvent[],
): void {
  const type = powerUpDropForKill(state.seed, state.tick, state.killCount);
  if (!type) return;

  const powerUp = spawnPowerUp(state, type, x, y);
  events.push({
    type: 'powerup_dropped',
    tick: state.tick,
    x,
    y,
    data: { powerUp: powerUp.type },
  });
}

function grantAxisLevel(state: WorldState, id: UpgradeAxis): void {
  const player = state.player;
  state.axisLevels[id] += 1;

  if (id === 'speed') {
    player.moveSpeed += 20;
  }
  if (id === 'shields') {
    player.maxHp += 25;
    player.hp = Math.min(player.maxHp, player.hp + 25);
    player.shield += 1;
  }
  if (id === 'missiles') {
    player.missileDamage += 10;
    player.missileCooldown = Math.min(player.missileCooldown, 250);
  }
  if (id === 'blaster') {
    player.shotRate += 1.25;
    player.projectileDamage += 6;
  }
  if (id === 'surge') {
    player.surgeDamage += 12;
    player.surgeDistance += 25;
    player.surgeCooldown = Math.max(0, player.surgeCooldown - 20);
  }
}

function applyPowerUpEffect(state: WorldState, type: PowerUpType): void {
  const definition = powerUpDefinition(type);

  if (definition.axis) {
    grantAxisLevel(state, definition.axis);
  }
  if (type === 'health') {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 30);
  }
  if (type === 'missile') {
    // Make the pickup immediately useful rather than waiting out a cooldown.
    state.player.missileCooldown = 0;
  }
  if (type === 'surge') {
    state.player.surgeCooldown = 0;
  }
}

function currentArenaPolygon(state: WorldState, layouts: ArenaLayout[]): Point[] {
  const fallback = layouts[0]?.polygon ?? foundryLayouts[0].polygon;
  return layouts.find((layout) => layout.id === state.arena.currentLayoutId)?.polygon ?? fallback;
}

function relocateOutsideEntities(
  state: WorldState,
  polygon: Point[],
  events: SimEvent[],
): number {
  let relocated = 0;
  const player = state.player;

  const reloc = (position: Point, clearance: number): Point =>
    findSafeInteriorPoint(polygon, position, clearance);

  if (!isPositionSafe([player.x, player.y], polygon, player.radius)) {
    const target = reloc([player.x, player.y], player.radius + 2);
    player.x = target[0];
    player.y = target[1];
    player.vx = 0;
    player.vy = 0;
    // Anti-cheap-death rule: relocation grants a short grace window.
    player.invuln = Math.max(player.invuln, RELOCATION_IFRAME_MS);
    relocated += 1;
    events.push({
      type: 'arena_mutate',
      tick: state.tick,
      x: target[0],
      y: target[1],
      data: { phase: 'relocated', entity: 'player' },
    });
  }

  for (const enemy of state.enemies) {
    if (isPositionSafe([enemy.x, enemy.y], polygon, enemy.radius)) continue;
    const target = reloc([enemy.x, enemy.y], enemy.radius + 2);
    enemy.x = target[0];
    enemy.y = target[1];
    enemy.vx = 0;
    enemy.vy = 0;
    relocated += 1;
  }

  for (const pickup of state.pickups) {
    if (isPositionSafe([pickup.x, pickup.y], polygon, pickup.radius)) continue;
    const target = reloc([pickup.x, pickup.y], pickup.radius + 2);
    pickup.x = target[0];
    pickup.y = target[1];
    relocated += 1;
  }

  for (const powerUp of state.powerUps) {
    if (isPositionSafe([powerUp.x, powerUp.y], polygon, powerUp.radius)) continue;
    const target = reloc([powerUp.x, powerUp.y], powerUp.radius + 2);
    powerUp.x = target[0];
    powerUp.y = target[1];
    relocated += 1;
  }

  return relocated;
}

function resolveArenaPosition(
  polygon: Array<[number, number]>,
  prevX: number,
  prevY: number,
  nextX: number,
  nextY: number,
): { x: number; y: number } {
  if (pointInPolygon([nextX, nextY], polygon)) {
    return { x: nextX, y: nextY };
  }

  // Axis-separated sliding. Never return a point known to be outside the
  // active polygon; this is the last line of defence against trap states.
  if (pointInPolygon([nextX, prevY], polygon)) {
    return { x: nextX, y: prevY };
  }
  if (pointInPolygon([prevX, nextY], polygon)) {
    return { x: prevX, y: nextY };
  }

  return { x: prevX, y: prevY };
}

/**
 * Moves an enemy toward the active arena if it spawned outside the polygon.
 * Once inside, normal collision sliding applies. Without this entry phase the
 * resolver would pin wave spawns to their off-screen spawn points forever.
 */
function resolveEnemyArenaStep(
  enemy: EnemyState,
  polygon: Array<[number, number]>,
  velocityX: number,
  velocityY: number,
): { x: number; y: number } {
  const prevX = enemy.x;
  const prevY = enemy.y;
  const stepX = velocityX * (TICK_MS / 1000);
  const stepY = velocityY * (TICK_MS / 1000);

  if (!isPositionSafe([prevX, prevY], polygon, enemy.radius + 2)) {
    const entry = findSafeInteriorPoint(polygon, [prevX, prevY], enemy.radius + 2);
    const direction = normalize(entry[0] - prevX, entry[1] - prevY);
    const entrySpeed = Math.max(enemy.speed, 160);
    return {
      x: prevX + direction.x * entrySpeed * (TICK_MS / 1000),
      y: prevY + direction.y * entrySpeed * (TICK_MS / 1000),
    };
  }

  return resolveArenaPosition(polygon, prevX, prevY, prevX + stepX, prevY + stepY);
}

function addKillScore(state: WorldState, baseScore: number): void {
  state.score += baseScore * state.chain.multiplier;
}

/**
 * Routes a confirmed, vulnerable player hit through shield charges first and
 * health second. Callers check player invulnerability and remove any consumed
 * projectile or contact source around this call.
 */
function applyPlayerDamage(
  state: WorldState,
  events: SimEvent[],
  rawDamage: number,
  source: 'projectile' | 'contact',
  kind: string,
  invulnerabilityMs: number,
): void {
  const player = state.player;
  state.chain = onDamageTaken();
  player.invuln = invulnerabilityMs;

  if (player.shield > 0) {
    player.shield -= 1;
    events.push({
      type: 'shield_absorbed',
      tick: state.tick,
      x: player.x,
      y: player.y,
      data: { remaining: player.shield, source, kind },
    });
    return;
  }

  player.hp -= rawDamage;
  events.push({
    type: 'player_hit',
    tick: state.tick,
    x: player.x,
    y: player.y,
    data: { hp: player.hp, source, kind },
  });
  if (player.hp <= 0) {
    state.status = 'lost';
    events.push({
      type: 'run_ended',
      tick: state.tick,
      x: player.x,
      y: player.y,
      data: { outcome: 'defeat' },
    });
  }
}

export function bossGenerationForRun(difficulty: Difficulty, wave: number): 1 | 2 {
  // Generation scaling is a data-only choice; wave is part of the contract so
  // future data can gate generation without changing callers.
  void wave;
  return difficulty === 'hard' ? 2 : 1;
}

export function stageDefinitionFor(stage: number): StageDefinition {
  const index = Math.max(0, Math.min(STAGE_COUNT - 1, Math.floor(stage) - 1));
  return STAGE_DEFINITIONS[index] ?? {
    id: 'foundry',
    name: 'FOUNDRY',
    waveCount: 5,
    bossId: 'warden',
    bossName: 'WARDEN',
    enemyPool: [...FOUNDRY_ENEMY_TYPES],
  };
}

/**
 * Returns the authored enemy pool for a campaign stage. Stage one keeps the
 * original Foundry roster; stage two adds Forge Core specialists. Unknown or
 * empty pools fall back to a stage-appropriate safe default so malformed data
 * can never stop wave spawning.
 */
export function enemyTypesForStage(stage: number): readonly EnemyType[] {
  const definition = stageDefinitionFor(stage);
  const authored = definition.enemyPool?.filter(
    (kind): kind is EnemyType => ENEMY_TYPE_SET.has(kind),
  );
  if (authored && authored.length > 0) return authored;
  if (stage >= 5) return CRUCIBLE_ENEMY_TYPES.slice();
  if (stage >= 4) return OBSIDIAN_VAULT_ENEMY_TYPES.slice();
  if (stage >= 3) return SLAG_WORKS_ENEMY_TYPES.slice();
  return (stage >= 2 ? FORGE_CORE_ENEMY_TYPES : FOUNDRY_ENEMY_TYPES).slice();
}

/** Global wave number for the first wave of a stage. */
export function firstWaveForStage(stage: number): number {
  let wave = 1;
  for (let index = 0; index < Math.max(0, stage - 1); index += 1) {
    wave += STAGE_DEFINITIONS[index]?.waveCount ?? 5;
  }
  return wave;
}

/**
 * Selects the boss data for a campaign stage. Stage 1 preserves the original
 * difficulty-based Warden generation contract; stage 2 always fields the
 * dedicated Forgeheart encounter.
 */
export function bossSpecForStage(
  stage: number,
  difficulty: Difficulty,
  wave: number,
): BossSpec {
  const definition = stageDefinitionFor(stage);
  if (definition.bossId === 'warden') {
    return WARDEN_SPECS[bossGenerationForRun(difficulty, wave)];
  }
  return BOSS_SPECS_BY_ID[definition.bossId] ?? WARDEN_SPECS[1];
}

function bossSpecForRuntime(boss: BossRuntimeState): BossSpec {
  if (boss.specId === 'warden') {
    return WARDEN_SPECS[boss.generation];
  }
  return BOSS_SPECS_BY_ID[boss.specId] ?? WARDEN_SPECS[1];
}

function launchBoss(state: WorldState): void {
  const stage = state.stage ?? 1;
  const spec = bossSpecForStage(stage, state.difficulty, state.wave);
  const difficulty = DIFFICULTY_MODIFIERS[state.difficulty];
  const hpScale =
    (1 + Math.max(0, stage - 1) * 0.25) * difficulty.enemyHpMul;
  const runtime = createBossRuntime(spec, {
    x: BOSS_SPAWN_X,
    y: BOSS_SPAWN_Y,
    hpScale,
  });
  state.boss = { active: true, ...runtime };
}

function beginBossWarning(
  state: WorldState,
  durationMs: number,
  events: SimEvent[],
): void {
  if (state.boss !== null || state.bossWarningMs > 0) return;

  const stage = state.stage ?? 1;
  const spec = bossSpecForStage(stage, state.difficulty, state.wave);
  const warningData = {
    generation: spec.generation,
    bossId: spec.id,
    bossName: spec.displayName ?? stageDefinitionFor(stage).bossName,
    stage,
  };

  if (durationMs <= 0) {
    launchBoss(state);
    events.push({
      type: 'boss_warning',
      tick: state.tick,
      x: BOSS_SPAWN_X,
      y: BOSS_SPAWN_Y,
      data: {
        phase: 'spawned',
        ...warningData,
      },
    });
    return;
  }

  state.bossWarningMs = durationMs;
  state.bossWarningTotalMs = durationMs;
  events.push({
    type: 'boss_warning',
    tick: state.tick,
    x: BOSS_SPAWN_X,
    y: BOSS_SPAWN_Y,
    data: {
      phase: 'warning',
      durationMs,
      ...warningData,
    },
  });
}

/**
 * Handles a boss reaching zero HP. Intermediate stages hand off to the next
 * campaign stage after a transition; only the final stage ends the run.
 */
function completeBossDefeat(
  state: WorldState,
  stageTransitionDurationMs: number,
  events: SimEvent[],
): void {
  const defeatedStage = state.stage ?? 1;
  const defeatedDefinition = stageDefinitionFor(defeatedStage);
  const bossId = state.boss?.specId ?? defeatedDefinition.bossId;
  state.bossesDefeated = (state.bossesDefeated ?? 0) + 1;

  events.push({
    type: 'stage_clear',
    tick: state.tick,
    x: state.boss?.x,
    y: state.boss?.y,
    data: {
      stage: defeatedStage,
      stageName: defeatedDefinition.name,
      bossId,
      bossesDefeated: state.bossesDefeated,
    },
  });

  if (defeatedStage >= STAGE_COUNT) {
    // Preserve the original end-of-run representation: the defeated boss is
    // still available for presentation, but it is inactive and the run is won.
    if (state.boss) state.boss.active = false;
    state.status = 'won';
    events.push({
      type: 'run_ended',
      tick: state.tick,
      x: state.boss?.x,
      y: state.boss?.y,
      data: { outcome: 'victory', stage: defeatedStage, bossesDefeated: state.bossesDefeated },
    });
    return;
  }

  const nextStage = defeatedStage + 1;
  const nextDefinition = stageDefinitionFor(nextStage);
  state.boss = null;
  state.bossWarningMs = 0;
  state.bossWarningTotalMs = 0;
  state.stage = nextStage;
  state.stageName = nextDefinition.name;
  state.stageWave = 1;
  state.stageWaveTotal = nextDefinition.waveCount;
  state.activeWave = 0;
  state.miniWave = 0;
  state.miniWaveTotal = 0;
  state.miniWaveBudgets = [];
  state.miniWaveBreakMs = null;
  state.miniWaveBreakTotalMs = 0;
  state.waveBreakMs = null;
  state.waveBreakTotalMs = 0;
  state.wave = firstWaveForStage(nextStage);
  state.waveTimer = 0;
  state.stageTransitionMs = Math.max(0, stageTransitionDurationMs);
  state.stageTransitionTotalMs = Math.max(0, stageTransitionDurationMs);
  state.stageAwaitingFirstWave = true;

  events.push({
    type: 'stage_transition',
    tick: state.tick,
    data: {
      phase: 'started',
      fromStage: defeatedStage,
      stage: nextStage,
      stageName: nextDefinition.name,
      durationMs: state.stageTransitionMs,
    },
  });
}

export function createWorld(
  seed = 'cinder',
  difficulty: Difficulty = 'normal',
  options: WorldOptions = {},
): World {
  const layouts = options.layouts && options.layouts.length > 0 ? options.layouts : foundryLayouts;
  const difficultyModifiers = DIFFICULTY_MODIFIERS[difficulty];
  const arenaIntervalMs = options.arenaIntervalMs ?? DEFAULT_ARENA_INTERVAL_MS;
  const arenaTelegraphMs =
    options.arenaTelegraphMs ?? DEFAULT_ARENA_TELEGRAPH_MS * difficultyModifiers.telegraphMul;
  const arenaMinRadius = options.arenaMinRadius ?? DEFAULT_ARENA_MIN_RADIUS;
  const bossWarningDurationMs =
    options.bossWarningMs ?? BOSS_WARNING_DURATION_MS * difficultyModifiers.telegraphMul;
  const waveBreakOverrideMs = options.waveBreakMs;
  const miniWaveBreakDurationMs = options.miniWaveBreakMs ?? MINI_WAVE_BREAK_MS;
  const stageTransitionDurationMs = Math.max(
    0,
    options.stageTransitionMs ?? STAGE_TRANSITION_MS,
  );
  const miniWavesPerWave = Math.max(
    1,
    Math.floor(options.miniWavesPerWave ?? MINI_WAVES_PER_WAVE),
  );
  const state = createInitialState(seed, difficulty, layouts);

  const applyUpgrade = (id: UpgradeAxis): void => {
    if (!UPGRADE_AXES.includes(id)) return;
    const cost = upgradeAxisCost(id, state.axisLevels[id]);
    if (state.xp < cost) return;

    state.xp = Math.max(0, state.xp - cost);
    grantAxisLevel(state, id);
  };

  const waveBreakPhaseDeps: WaveBreakPhaseDeps = {
    miniWaveBreakDurationMs,
    waveBreakOverrideMs,
    authoredWaveRestAfterMs,
    hasPendingMiniWaves,
  };

  const playerPhaseDeps: PlayerPhaseDeps = {
    tickMs: TICK_MS,
    arenaWidth: ARENA_WIDTH,
    arenaHeight: ARENA_HEIGHT,
    surgeDurationMs: TUNING.surgeDurationMs,
    surgeCooldownMs: TUNING.surgeCooldownMs,
    surgeIFramesMs: TUNING.surgeIFramesMs,
    missileVolleySize,
    resolveArenaPosition,
    spawnProjectile,
    spawnXpPickup,
    maybeDropPowerUp,
    addKillScore,
  };

  const enemyPhaseDeps: EnemyPhaseDeps = {
    tickMs: TICK_MS,
    ENEMY_ARCHETYPES,
    stepEnemyBehaviour,
    resolveEnemyArenaStep,
    fireEnemyPattern,
    applyPlayerDamage,
  };

  const progressPhaseDeps: ProgressPhaseDeps = {
    tickMs: TICK_MS,
    bossSpawnX: BOSS_SPAWN_X,
    bossSpawnY: BOSS_SPAWN_Y,
    arenaIntervalMs,
    arenaTelegraphMs,
    arenaMinRadius,
    bossWarningDurationMs,
    miniWavesPerWave,
    layouts,
    enemySpawnIntervalMsFor,
    stageDefinitionFor,
    firstWaveForStage,
    spawnNextMiniWave,
    hasPendingMiniWaves,
    beginBossWarning,
    beginWave,
    launchBoss,
    currentArenaPolygon,
    relocateOutsideEntities,
    bossSpecForRuntime,
    spawnProjectile,
  };

  const pickupPhaseDeps: PickupPhaseDeps = {
    tickMs: TICK_MS,
    maxEnemies: MAX_ENEMIES,
    maxProjectiles: MAX_PROJECTILES,
    powerUpMagnetRadius: POWER_UP_MAGNET_RADIUS,
    powerUpMagnetSpeed: POWER_UP_MAGNET_SPEED,
    resolveArenaPosition,
    applyPowerUpEffect,
  };

  const projectilePhaseDeps: ProjectilePhaseDeps = {
    tickMs: TICK_MS,
    grazeMarginPx: GRAZE_MARGIN_PX,
    grazeSurgeRefundMs: GRAZE_SURGE_REFUND_MS,
    maxEnemies: MAX_ENEMIES,
    enemySpawnWarningMs: ENEMY_SPAWN_WARNING_MS,
    stageTransitionDurationMs,
    addKillScore,
    spawnXpPickup,
    maybeDropPowerUp,
    applyPlayerDamage,
    createEnemy,
    completeBossDefeat,
  };

  const step = (input: InputFrame): SimEvent[] => {
    const events: SimEvent[] = [];
    if (state.status !== 'playing') {
      return events;
    }

    state.tick += 1;
    state.waveTimer += TICK_MS;
    let waveBreakFinished = false;
    if (state.waveBreakMs !== null) {
      waveBreakFinished = state.waveBreakMs <= TICK_MS;
      state.waveBreakMs = Math.max(0, state.waveBreakMs - TICK_MS);
      if (state.waveBreakMs <= 0) {
        state.waveBreakMs = null;
      }
    }

    let miniWaveBreakFinished = false;
    if ((state.miniWaveBreakMs ?? null) !== null) {
      miniWaveBreakFinished = state.miniWaveBreakMs! <= TICK_MS;
      state.miniWaveBreakMs = Math.max(0, state.miniWaveBreakMs! - TICK_MS);
      if (state.miniWaveBreakMs <= 0) {
        state.miniWaveBreakMs = null;
      }
    }

    if ((state.stageTransitionMs ?? 0) > 0) {
      state.stageTransitionMs = Math.max(0, state.stageTransitionMs! - TICK_MS);
      if (state.stageTransitionMs <= 0) {
        events.push({
          type: 'stage_transition',
          tick: state.tick,
          data: {
            phase: 'complete',
            stage: state.stage ?? 1,
            stageName: state.stageName ?? stageDefinitionFor(state.stage ?? 1).name,
          },
        });
      }
    }
    state.chain = stepChain(state.chain, TICK_MS);
    const arenaPolygon = currentArenaPolygon(state, layouts);

    stepPlayerPhase(state, arenaPolygon, input, events, playerPhaseDeps);
    stepProgressPhase(state, arenaPolygon, events, { waveBreakFinished, miniWaveBreakFinished }, progressPhaseDeps);
    stepProjectilePhase(state, arenaPolygon, events, projectilePhaseDeps);
    stepEnemyPhase(state, arenaPolygon, events, enemyPhaseDeps);

    if (state.status === 'playing' && state.player.hp <= 0) {
      state.status = 'lost';
    }


    stepPickupPhase(state, arenaPolygon, events, pickupPhaseDeps);

    stepWaveBreakPhase(state, events, waveBreakPhaseDeps);

    return events;
  };

  const restart = () => {
    const nextSeed = `${seed}:${state.tick || 0}:restart`;
    const fresh = createInitialState(nextSeed, difficulty, layouts);
    Object.assign(state, fresh);
    state.rng = 0;
  };

  return {
    state,
    step,
    hash(): string {
      return stableStringify(state);
    },
    applyUpgrade,
    spawnPowerUp(type: PowerUpSpawnType, x: number, y: number): PowerUpState {
      return spawnPowerUp(state, type, x, y);
    },
    collectPowerUp(index: number): boolean {
      const powerUp = state.powerUps[index];
      if (!powerUp) return false;
      applyPowerUpEffect(state, powerUp.type);
      state.powerUps.splice(index, 1);
      return true;
    },
    restart,
  };
}

export function createReplaySeed(seed: string, count: number): InputFrame[] {
  const frames: InputFrame[] = [];
  const rng = createRng(seed, 'cards');

  for (let tick = 0; tick < count; tick += 1) {
    frames.push(
      createInputFrame(tick, {
        moveX: rng.nextFloat() * 2 - 1,
        moveY: rng.nextFloat() * 2 - 1,
        aimX: rng.nextFloat() * 2 - 1,
        aimY: rng.nextFloat() * 2 - 1,
        fire: tick % 12 === 0,
        surge: tick % 90 === 0,
      }),
    );
  }

  return frames;
}
