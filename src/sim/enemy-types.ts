/**
 * Foundry archetypes available from the start of the campaign. Stage two adds
 * Forge Core specialists on top of this pool.
 */
export const FOUNDRY_ENEMY_TYPES = [
  'drone',
  'runner',
  'orbiter',
  'turret',
  'spinner',
  'charger',
  'splitter',
  'lancer',
  'weaver',
  'bomber',
] as const;
export const FORGE_CORE_ENEMY_TYPES = [
  ...FOUNDRY_ENEMY_TYPES,
  'sentinel',
  'mortar',
  'juggernaut',
] as const;
export const SLAG_WORKS_ENEMY_TYPES = [
  ...FORGE_CORE_ENEMY_TYPES,
  'brute',
  'archer',
] as const;
export const OBSIDIAN_VAULT_ENEMY_TYPES = [
  ...SLAG_WORKS_ENEMY_TYPES,
  'shade',
  'prism',
] as const;
export const CRUCIBLE_ENEMY_TYPES = [
  ...OBSIDIAN_VAULT_ENEMY_TYPES,
  'marauder',
  'voidling',
] as const;

export type EnemyType = (typeof CRUCIBLE_ENEMY_TYPES)[number];
