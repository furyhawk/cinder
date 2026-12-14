import type { Difficulty, UpgradeAxis, WorldState } from '../sim/world';
import { STAGE_COUNT } from '../sim/world';

export interface RunSummary {
  outcome: 'victory' | 'defeat';
  difficulty: Difficulty;
  stage: number;
  stageCount: number;
  bossesDefeated: number;
  score: number;
  kills: number;
  bestChain: number;
  grazes: number;
  timeMs: number;
  axisLevels: Record<UpgradeAxis, number>;
}

/**
 * Builds the post-run recap from authoritative world state. Returns null while
 * the run is still live so callers cannot present a premature summary.
 */
export function createRunSummary(worldState: WorldState, bestChain: number): RunSummary | null {
  if (worldState.status === 'playing') return null;

  return {
    outcome: worldState.status === 'won' ? 'victory' : 'defeat',
    difficulty: worldState.difficulty,
    stage: Math.max(1, Math.min(STAGE_COUNT, worldState.stage ?? 1)),
    stageCount: STAGE_COUNT,
    bossesDefeated: Math.max(0, worldState.bossesDefeated ?? 0),
    score: Math.max(0, worldState.score),
    kills: Math.max(0, worldState.killCount),
    bestChain: Math.max(0, Math.floor(bestChain)),
    grazes: Math.max(0, worldState.grazeCount ?? 0),
    timeMs: Math.max(0, worldState.tick) * (1000 / 60),
    axisLevels: { ...worldState.axisLevels },
  };
}

export function formatRunTime(timeMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(timeMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}
