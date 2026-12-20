import tuningRaw from '../tuning.json';
import enemiesRaw from '../enemies.json';
import stagesRaw from '../stages.json';
import difficultyRaw from '../difficulty.json';
import upgradesRaw from '../upgrades.json';
import wavesRaw from '../waves.foundry.json';
import powerupsRaw from '../powerups.json';
import wardenGen1Raw from '../boss.warden.json';
import wardenGen2Raw from '../boss.warden.gen2.json';
import forgeheartRaw from '../boss.forgeheart.json';
import slagmawRaw from '../boss.slagmaw.json';
import obsidianSeraphRaw from '../boss.obsidian_seraph.json';
import cinderSovereignRaw from '../boss.cinder_sovereign.json';
import {
  DIFFICULTY_OPTIONS,
  ENEMY_ATTACK_PATTERNS,
  ENEMY_MOVEMENT_IDS,
  ENEMY_ON_DEATH_TYPES,
  POWER_UP_TYPES,
  UPGRADE_AXES,
  type Difficulty,
} from '../../sim/contracts';
import { CRUCIBLE_ENEMY_TYPES } from '../../sim/enemy-types';
import type {
  BossData,
  BossPatternData,
  BossProjectileGroupData,
  ContentData,
  DifficultyData,
  EnemyData,
  EnemyFireData,
  PowerUpData,
  StageData,
  TuningData,
  UpgradeData,
  WaveData,
} from '../types';

export const DEFAULT_RAW_BUNDLE: unknown = {
  tuning: tuningRaw,
  enemies: enemiesRaw,
  stages: stagesRaw,
  difficulty: difficultyRaw,
  upgrades: upgradesRaw,
  waves: wavesRaw,
  powerups: powerupsRaw,
  bosses: [
    wardenGen1Raw,
    wardenGen2Raw,
    forgeheartRaw,
    slagmawRaw,
    obsidianSeraphRaw,
    cinderSovereignRaw,
  ],
};

export interface ContentValidationResult {
  ok: boolean;
  errors: string[];
  content: ContentData | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRecord(
  value: unknown,
  path: string,
  errors: string[],
): Record<string, unknown> | null {
  if (isRecord(value)) return value;
  errors.push(`${path} must be an object.`);
  return null;
}

function readArray(value: unknown, path: string, errors: string[]): unknown[] | null {
  if (Array.isArray(value)) return value;
  errors.push(`${path} must be an array.`);
  return null;
}

function readString(record: Record<string, unknown>, key: string, path: string, errors: string[]): string {
  const value = record[key];
  if (typeof value === 'string' && value.length > 0) return value;
  errors.push(`${path}.${key} must be a non-empty string.`);
  return '';
}

function readOptionalString(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): string | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (typeof value === 'string') return value;
  errors.push(`${path}.${key} must be a string when present.`);
  return undefined;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readNumber(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  minimum = Number.NEGATIVE_INFINITY,
): number {
  const value = record[key];
  if (isFiniteNumber(value) && value >= minimum) return value;
  errors.push(`${path}.${key} must be a finite number >= ${minimum}.`);
  return 0;
}

function readBoolean(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
): boolean {
  const value = record[key];
  if (typeof value === 'boolean') return value;
  errors.push(`${path}.${key} must be a boolean.`);
  return false;
}

function readOptionalNumber(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: string[],
  minimum = Number.NEGATIVE_INFINITY,
): number | undefined {
  const value = record[key];
  if (value === undefined) return undefined;
  if (isFiniteNumber(value) && value >= minimum) return value;
  errors.push(`${path}.${key} must be a finite number >= ${minimum} when present.`);
  return undefined;
}

function duplicateValues(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

function parseTuning(value: unknown, errors: string[]): TuningData {
  const path = 'tuning';
  const record = readRecord(value, path, errors) ?? {};
  return {
    tickRateHz: readNumber(record, 'tickRateHz', path, errors, 1),
    playerMoveSpeed: readNumber(record, 'playerMoveSpeed', path, errors, 0),
    playerRadius: readNumber(record, 'playerRadius', path, errors, 0),
    surgeDurationMs: readNumber(record, 'surgeDurationMs', path, errors, 0),
    surgeIFramesMs: readNumber(record, 'surgeIFramesMs', path, errors, 0),
    surgeCooldownMs: readNumber(record, 'surgeCooldownMs', path, errors, 0),
    surgeDamage: readNumber(record, 'surgeDamage', path, errors, 0),
    primaryFireRate: readNumber(record, 'primaryFireRate', path, errors, 0),
    playerProjectileSpeed: readNumber(record, 'playerProjectileSpeed', path, errors, 0),
    hitStopOnKillMs: readNumber(record, 'hitStopOnKillMs', path, errors, 0),
    arenaMutationIntervalSeconds: readNumber(record, 'arenaMutationIntervalSeconds', path, errors, 0),
    arenaMutationTelegraphMs: readNumber(record, 'arenaMutationTelegraphMs', path, errors, 0),
    bossTelegraphFloorMsGen1: readNumber(record, 'bossTelegraphFloorMsGen1', path, errors, 0),
    maxLiveEntities: readNumber(record, 'maxLiveEntities', path, errors, 1),
    particleBudget: readNumber(record, 'particleBudget', path, errors, 0),
  };
}

function parseEnemyFire(value: unknown, path: string, errors: string[]): EnemyFireData | undefined {
  if (value === undefined) return undefined;
  const record = readRecord(value, path, errors);
  if (!record) return undefined;
  const pattern = readString(record, 'pattern', path, errors);
  if (pattern && !(ENEMY_ATTACK_PATTERNS as readonly string[]).includes(pattern)) {
    errors.push(`${path}.pattern "${pattern}" is not a supported enemy attack pattern.`);
  }
  return {
    pattern,
    intervalMs: readNumber(record, 'intervalMs', path, errors, 1),
    projectileSpeed: readNumber(record, 'projectileSpeed', path, errors, 0),
    projectileDamage: readNumber(record, 'projectileDamage', path, errors, 0),
    projectileRadius: readNumber(record, 'projectileRadius', path, errors, 0),
    range: readNumber(record, 'range', path, errors, 0),
    telegraphMs: readNumber(record, 'telegraphMs', path, errors, 0),
  };
}

function parseEnemyOnDeath(
  value: unknown,
  path: string,
  errors: string[],
): EnemyData['onDeath'] {
  if (value === undefined) return undefined;
  const record = readRecord(value, path, errors);
  if (!record) return undefined;
  const type = readString(record, 'type', path, errors);
  if (type && !(ENEMY_ON_DEATH_TYPES as readonly string[]).includes(type)) {
    errors.push(`${path}.type "${type}" is not a supported on-death strategy.`);
  }
  const child = readString(record, 'child', path, errors);
  if (child && !(CRUCIBLE_ENEMY_TYPES as readonly string[]).includes(child)) {
    errors.push(`${path}.child "${child}" is not a known enemy type.`);
  }
  return {
    type,
    child,
    count: readNumber(record, 'count', path, errors, 0),
    radiusOffset: readNumber(record, 'radiusOffset', path, errors, 0),
    angleTickRate: readNumber(record, 'angleTickRate', path, errors, 0),
  };
}

function parseEnemies(value: unknown, errors: string[]): EnemyData[] {
  const items = readArray(value, 'enemies', errors) ?? [];
  const enemies = items.map((item, index) => {
    const path = `enemies[${index}]`;
    const record = readRecord(item, path, errors) ?? {};
    const id = readString(record, 'id', path, errors);
    if (id && !(CRUCIBLE_ENEMY_TYPES as readonly string[]).includes(id)) {
      errors.push(`${path}.id "${id}" is not a known enemy type.`);
    }
    const movement = readString(record, 'movement', path, errors);
    if (movement && !(ENEMY_MOVEMENT_IDS as readonly string[]).includes(movement)) {
      errors.push(`${path}.movement "${movement}" is not a supported enemy movement strategy.`);
    }
    return {
      id: id as EnemyData['id'],
      hp: readNumber(record, 'hp', path, errors, 0),
      radius: readNumber(record, 'radius', path, errors, 0),
      speed: readNumber(record, 'speed', path, errors, 0),
      contactDamage: readNumber(record, 'contactDamage', path, errors, 0),
      behaviour: readString(record, 'behaviour', path, errors),
      common: readBoolean(record, 'common', path, errors),
      movement,
      fire: parseEnemyFire(record.fire, `${path}.fire`, errors),
      onDeath: parseEnemyOnDeath(record.onDeath, `${path}.onDeath`, errors),
      threat: readNumber(record, 'threat', path, errors, 0),
      silhouette: readNumber(record, 'silhouette', path, errors, 0),
      spawnOrder: readNumber(record, 'spawnOrder', path, errors, 0),
    };
  });
  for (const duplicate of duplicateValues(enemies.map((enemy) => enemy.id))) {
    errors.push(`Duplicate enemy id "${duplicate}".`);
  }
  for (const duplicate of duplicateValues(enemies.map((enemy) => String(enemy.spawnOrder)))) {
    errors.push(`Duplicate enemy spawnOrder "${duplicate}".`);
  }
  return enemies;
}

function parseStages(value: unknown, enemyIds: ReadonlySet<string>, errors: string[]): StageData[] {
  const items = readArray(value, 'stages', errors) ?? [];
  const stages = items.map((item, index) => {
    const path = `stages[${index}]`;
    const record = readRecord(item, path, errors) ?? {};
    const poolItems = readArray(record.enemyPool, `${path}.enemyPool`, errors) ?? [];
    const enemyPool = poolItems.map((entry, poolIndex) => {
      if (typeof entry === 'string' && entry.length > 0) {
        if (!enemyIds.has(entry)) {
          errors.push(`${path}.enemyPool[${poolIndex}] references unknown enemy "${entry}".`);
        }
        return entry as StageData['enemyPool'][number];
      }
      errors.push(`${path}.enemyPool[${poolIndex}] must be a non-empty string.`);
      return '' as StageData['enemyPool'][number];
    });
    const waveCount = readNumber(record, 'waveCount', path, errors, 1);
    if (!Number.isInteger(waveCount)) {
      errors.push(`${path}.waveCount must be an integer.`);
    }
    return {
      id: readString(record, 'id', path, errors),
      name: readString(record, 'name', path, errors),
      waveCount,
      bossId: readString(record, 'bossId', path, errors),
      bossName: readString(record, 'bossName', path, errors),
      enemyPool,
    };
  });
  for (const duplicate of duplicateValues(stages.map((stage) => stage.id))) {
    errors.push(`Duplicate stage id "${duplicate}".`);
  }
  return stages;
}

function parseDifficulty(value: unknown, errors: string[]): DifficultyData {
  const record = readRecord(value, 'difficulty', errors) ?? {};
  const difficulty = {} as DifficultyData;
  for (const tier of DIFFICULTY_OPTIONS) {
    const path = `difficulty.${tier}`;
    const tierRecord = readRecord(record[tier], path, errors) ?? {};
    difficulty[tier as Difficulty] = {
      enemyHpMul: readNumber(tierRecord, 'enemyHpMul', path, errors, 0),
      enemyProjectileSpeedMul: readNumber(tierRecord, 'enemyProjectileSpeedMul', path, errors, 0),
      enemySpawnBudgetMul: readNumber(tierRecord, 'enemySpawnBudgetMul', path, errors, 0),
      telegraphMul: readNumber(tierRecord, 'telegraphMul', path, errors, 0),
      enemySpeedMul: readNumber(tierRecord, 'enemySpeedMul', path, errors, 0),
    };
  }
  return difficulty;
}

function parseUpgrades(value: unknown, errors: string[]): UpgradeData[] {
  const items = readArray(value, 'upgrades', errors) ?? [];
  const upgrades = items.map((item, index) => {
    const path = `upgrades[${index}]`;
    const record = readRecord(item, path, errors) ?? {};
    const axis = readString(record, 'axis', path, errors);
    if (axis && !(UPGRADE_AXES as readonly string[]).includes(axis)) {
      errors.push(`${path}.axis "${axis}" is not a known upgrade axis.`);
    }
    return {
      id: readString(record, 'id', path, errors),
      axis: axis as UpgradeData['axis'],
      label: readString(record, 'label', path, errors),
      description: readString(record, 'description', path, errors),
      cost: readNumber(record, 'cost', path, errors, 0),
      costStep: readNumber(record, 'costStep', path, errors, 0),
    };
  });
  for (const duplicate of duplicateValues(upgrades.map((upgrade) => upgrade.axis))) {
    errors.push(`Duplicate upgrade axis "${duplicate}".`);
  }
  return upgrades;
}

function parseWaves(value: unknown, errors: string[]): WaveData[] {
  const items = readArray(value, 'waves', errors) ?? [];
  const waves = items.map((item, index) => {
    const path = `waves[${index}]`;
    const record = readRecord(item, path, errors) ?? {};
    return {
      id: readString(record, 'id', path, errors),
      threatBudget: readNumber(record, 'threatBudget', path, errors, 0),
      restAfterMs: readOptionalNumber(record, 'restAfterMs', path, errors, 0),
    };
  });
  for (const duplicate of duplicateValues(waves.map((wave) => wave.id))) {
    errors.push(`Duplicate wave id "${duplicate}".`);
  }
  return waves;
}

function parsePowerUps(value: unknown, upgradeAxes: ReadonlySet<string>, errors: string[]): PowerUpData[] {
  const items = readArray(value, 'powerups', errors) ?? [];
  const powerups = items.map((item, index) => {
    const path = `powerups[${index}]`;
    const record = readRecord(item, path, errors) ?? {};
    const rawAxis = record.axis;
    let axis: UpgradeData['axis'] | null = null;
    if (rawAxis !== null && rawAxis !== undefined) {
      if (typeof rawAxis === 'string' && upgradeAxes.has(rawAxis)) {
        axis = rawAxis as UpgradeData['axis'];
      } else {
        errors.push(`${path}.axis must be null or a known upgrade axis.`);
      }
    }
    const type = readString(record, 'type', path, errors);
    if (type && !(POWER_UP_TYPES as readonly string[]).includes(type)) {
      errors.push(`${path}.type "${type}" is not a known power-up type.`);
    }
    return {
      type: type as PowerUpData['type'],
      axis,
      label: readString(record, 'label', path, errors),
      description: readString(record, 'description', path, errors),
      color: readString(record, 'color', path, errors),
    };
  });
  for (const duplicate of duplicateValues(powerups.map((powerup) => powerup.type))) {
    errors.push(`Duplicate power-up type "${duplicate}".`);
  }
  return powerups;
}

function parseBossProjectileGroup(
  value: unknown,
  path: string,
  errors: string[],
): BossProjectileGroupData {
  const record = readRecord(value, path, errors) ?? {};
  const pattern = readString(record, 'pattern', path, errors);
  if (pattern && !['fan', 'ring', 'spiral', 'aimed'].includes(pattern)) {
    errors.push(`${path}.pattern "${pattern}" is not supported.`);
  }
  return {
    count: readNumber(record, 'count', path, errors, 0),
    speed: readNumber(record, 'speed', path, errors, 0),
    spreadDeg: readNumber(record, 'spreadDeg', path, errors, 0),
    pattern: pattern as BossProjectileGroupData['pattern'],
    damage: readNumber(record, 'damage', path, errors, 0),
  };
}

function parseBossPattern(value: unknown, path: string, errors: string[]): BossPatternData {
  const record = readRecord(value, path, errors) ?? {};
  const projectilesRaw = readArray(record.projectiles, `${path}.projectiles`, errors) ?? [];
  const movement = readString(record, 'movement', path, errors);
  if (movement && !['drift', 'stationary', 'reposition'].includes(movement)) {
    errors.push(`${path}.movement "${movement}" is not supported.`);
  }
  return {
    id: readString(record, 'id', path, errors),
    durationMs: readNumber(record, 'durationMs', path, errors, 0),
    telegraphMs: readNumber(record, 'telegraphMs', path, errors, 0),
    vulnerableWindowMs: readNumber(record, 'vulnerableWindowMs', path, errors, 0),
    projectiles: projectilesRaw.map((group, index) =>
      parseBossProjectileGroup(group, `${path}.projectiles[${index}]`, errors),
    ),
    movement: movement as BossPatternData['movement'],
  };
}

function parseBoss(value: unknown, index: number, errors: string[]): BossData {
  const path = `bosses[${index}]`;
  const record = readRecord(value, path, errors) ?? {};
  const generation = readNumber(record, 'generation', path, errors, 1);
  if (generation !== 1 && generation !== 2) {
    errors.push(`${path}.generation must be 1 or 2.`);
  }
  const modulesRaw = readArray(record.modules, `${path}.modules`, errors) ?? [];
  const modules = modulesRaw.map((moduleValue, moduleIndex) => {
    const modulePath = `${path}.modules[${moduleIndex}]`;
    const moduleRecord = readRecord(moduleValue, modulePath, errors) ?? {};
    const offsetRaw = readArray(moduleRecord.offset, `${modulePath}.offset`, errors) ?? [];
    if (offsetRaw.length !== 2 || !offsetRaw.every(isFiniteNumber)) {
      errors.push(`${modulePath}.offset must be a [number, number] pair.`);
    }
    const offset: [number, number] = [
      isFiniteNumber(offsetRaw[0]) ? offsetRaw[0] : 0,
      isFiniteNumber(offsetRaw[1]) ? offsetRaw[1] : 0,
    ];
    const module = {
      id: readString(moduleRecord, 'id', modulePath, errors),
      offset,
      radius: readNumber(moduleRecord, 'radius', modulePath, errors, 0),
      hp: readNumber(moduleRecord, 'hp', modulePath, errors, 0),
    } as BossData['modules'][number];
    const exposes = readOptionalString(moduleRecord, 'exposesDuringPattern', modulePath, errors);
    if (exposes !== undefined) module.exposesDuringPattern = exposes;
    return module;
  });
  const patternsRaw = readArray(record.patterns, `${path}.patterns`, errors) ?? [];
  const patterns = patternsRaw.map((pattern, patternIndex) =>
    parseBossPattern(pattern, `${path}.patterns[${patternIndex}]`, errors),
  );
  const thresholdsRaw = readArray(record.phaseThresholds, `${path}.phaseThresholds`, errors) ?? [];
  const phaseThresholds = thresholdsRaw.map((threshold, thresholdIndex) => {
    if (!isFiniteNumber(threshold)) {
      errors.push(`${path}.phaseThresholds[${thresholdIndex}] must be a finite number.`);
      return 0;
    }
    return threshold;
  });
  const displayName = readOptionalString(record, 'displayName', path, errors);
  const boss: BossData = {
    id: readString(record, 'id', path, errors),
    generation: generation as BossData['generation'],
    coreHp: readNumber(record, 'coreHp', path, errors, 0),
    modules,
    patterns,
    phaseThresholds,
  };
  if (displayName !== undefined) boss.displayName = displayName;
  return boss;
}

function parseBosses(value: unknown, errors: string[]): BossData[] {
  const items = readArray(value, 'bosses', errors) ?? [];
  const bosses = items.map((boss, index) => parseBoss(boss, index, errors));
  for (const duplicate of duplicateValues(
    bosses.map((boss) => `${boss.id}:${boss.generation}`),
  )) {
    errors.push(`Duplicate boss id/generation "${duplicate}".`);
  }
  for (const boss of bosses) {
    const label = `boss "${boss.id}" gen${boss.generation}`;
    if (boss.modules.length === 0) errors.push(`${label} has no modules.`);
    if (boss.patterns.length === 0) errors.push(`${label} has no patterns.`);
    if (duplicateValues(boss.modules.map((module) => module.id)).length > 0) {
      errors.push(`${label} has duplicate module ids.`);
    }
    if (duplicateValues(boss.patterns.map((pattern) => pattern.id)).length > 0) {
      errors.push(`${label} has duplicate pattern ids.`);
    }
  }
  return bosses;
}

/** Parses, validates, and compiles all authored JSON content into typed data. */
export function validateContentData(bundle: unknown = DEFAULT_RAW_BUNDLE): ContentValidationResult {
  const errors: string[] = [];
  const root = readRecord(bundle, 'content', errors) ?? {};

  const tuning = parseTuning(root.tuning, errors);
  const enemies = parseEnemies(root.enemies, errors);
  const stages = parseStages(root.stages, new Set(enemies.map((enemy) => enemy.id)), errors);
  const difficulty = parseDifficulty(root.difficulty, errors);
  const upgrades = parseUpgrades(root.upgrades, errors);
  const waves = parseWaves(root.waves, errors);
  const upgradeAxes = new Set(upgrades.map((upgrade) => upgrade.axis));
  const powerups = parsePowerUps(root.powerups, upgradeAxes, errors);
  const bosses = parseBosses(root.bosses, errors);

  const bossIds = new Set(bosses.map((boss) => boss.id));
  const waveIds = new Set(waves.map((wave) => wave.id));
  for (const stage of stages) {
    if (stage.bossId && !bossIds.has(stage.bossId)) {
      errors.push(`Stage "${stage.id}" references unknown boss "${stage.bossId}".`);
    }
    if (stage.bossId && !waveIds.has(`wave_boss_${stage.bossId}`)) {
      errors.push(`Stage "${stage.id}" is missing boss wave "wave_boss_${stage.bossId}".`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, content: null };
  }

  const content: ContentData = {
    tuning,
    enemies,
    stages,
    difficulty,
    upgrades,
    waves,
    powerups,
    bosses,
  };
  return { ok: true, errors: [], content };
}

export function compileContent(bundle: unknown = DEFAULT_RAW_BUNDLE): ContentData {
  const result = validateContentData(bundle);
  if (!result.ok || !result.content) {
    throw new Error(`Invalid Cinder content data:\n${result.errors.join('\n')}`);
  }
  return result.content;
}
