import type { EnemyType } from './enemy-types';

export const DIFFICULTY_OPTIONS = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTY_OPTIONS)[number];

export const UPGRADE_AXES = ['speed', 'shields', 'missiles', 'blaster', 'surge'] as const;
export type UpgradeAxis = (typeof UPGRADE_AXES)[number];
export type UpgradeId = UpgradeAxis;

export const POWER_UP_TYPES = [
  'missile',
  'speed',
  'shield',
  'blaster',
  'surge',
  'health',
] as const;
export type PowerUpType = (typeof POWER_UP_TYPES)[number];
export type PowerUpSpawnType = PowerUpType | 'missiles' | 'shields';
export type PowerUpAxis = UpgradeAxis;

export const ENEMY_MOVEMENT_IDS = [
  'chaser',
  'fastChaser',
  'orbiter',
  'charger',
  'drift',
  'slowChaser',
  'weaver',
  'pulseChaser',
  'sentinel',
  'mortar',
  'juggernaut',
  'brute',
  'archer',
  'shade',
  'prism',
  'marauder',
  'voidling',
  'stationary',
] as const;
export type EnemyMovementId = (typeof ENEMY_MOVEMENT_IDS)[number];

export const ENEMY_ATTACK_PATTERNS = [
  'single',
  'pair',
  'spread3',
  'fan3',
  'fan5',
  'ring6',
  'ring8',
  'ring10',
  'ring12',
  'cross4',
] as const;
export type EnemyAttackPatternId = (typeof ENEMY_ATTACK_PATTERNS)[number];

export const ENEMY_ON_DEATH_TYPES = ['split'] as const;
export type EnemyOnDeathType = (typeof ENEMY_ON_DEATH_TYPES)[number];

export type EnemyRenderId = EnemyType;
