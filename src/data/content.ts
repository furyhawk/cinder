import { compileContent } from './validate/content';
import type { ContentData } from './types';

function deepFreeze<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value;
  for (const child of Object.values(value as Record<string, unknown>)) {
    deepFreeze(child);
  }
  return Object.freeze(value);
}

export const CONTENT: Readonly<ContentData> = deepFreeze(compileContent());

export const TUNING = CONTENT.tuning;
export const ENEMIES = CONTENT.enemies;
export const STAGES = CONTENT.stages;
export const STAGE_COUNT = STAGES.length;
export const DIFFICULTY = CONTENT.difficulty;
export const UPGRADES = CONTENT.upgrades;
export const WAVES = CONTENT.waves;
export const POWERUPS = CONTENT.powerups;
export const BOSSES = CONTENT.bosses;
