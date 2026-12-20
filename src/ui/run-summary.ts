import { STAGE_COUNT } from '../data/content';
import type { Difficulty, UpgradeAxis } from '../sim/contracts';
import type { WorldState } from '../sim/state';
import { ticksToMs } from '../sim/tick';
import { formatRunTime } from '../format';

export { formatRunTime };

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
    stage: Math.max(1, Math.min(STAGE_COUNT, worldState.stage)),
    stageCount: STAGE_COUNT,
    bossesDefeated: Math.max(0, worldState.bossesDefeated),
    score: Math.max(0, worldState.score),
    kills: Math.max(0, worldState.killCount),
    bestChain: Math.max(0, Math.floor(bestChain)),
    grazes: Math.max(0, worldState.grazeCount),
    timeMs: ticksToMs(worldState.tick),
    axisLevels: { ...worldState.axisLevels },
  };
}
