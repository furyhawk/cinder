import { describe, expect, it } from 'vitest';
import { createWorld } from '../../src/sim/world';
import { createRunSummary, formatRunTime } from '../../src/ui/run-summary';

describe('run summary', () => {
  it('stays hidden while the run is live', () => {
    const world = createWorld('summary-live', 'normal');
    expect(createRunSummary(world.state, 7)).toBeNull();
  });

  it('captures the end-of-run recap from authoritative state', () => {
    const world = createWorld('summary-won', 'hard');
    Object.assign(world.state, {
      status: 'won',
      tick: 6000,
      stage: 4,
      bossesDefeated: 4,
      score: 12345,
      killCount: 87,
      grazeCount: 23,
    });
    world.state.axisLevels.speed = 2;
    world.state.axisLevels.blaster = 4;

    const summary = createRunSummary(world.state, 19);
    expect(summary).toEqual({
      outcome: 'victory',
      difficulty: 'hard',
      stage: 4,
      stageCount: 5,
      bossesDefeated: 4,
      score: 12345,
      kills: 87,
      bestChain: 19,
      grazes: 23,
      timeMs: 100000,
      axisLevels: {
        speed: 2,
        shields: 0,
        missiles: 0,
        blaster: 4,
        surge: 0,
      },
    });
  });

  it('maps any non-victory state to defeat and clamps display values', () => {
    const world = createWorld('summary-lost', 'easy');
    Object.assign(world.state, {
      status: 'lost',
      stage: 99,
      bossesDefeated: -2,
      score: -15,
      killCount: -1,
      tick: -20,
    });

    const summary = createRunSummary(world.state, -4);
    expect(summary).toMatchObject({
      outcome: 'defeat',
      difficulty: 'easy',
      stage: 5,
      bossesDefeated: 0,
      score: 0,
      kills: 0,
      bestChain: 0,
      grazes: 0,
      timeMs: 0,
    });
  });

  it('formats short and hour-long runs as a stable clock', () => {
    expect(formatRunTime(0)).toBe('00:00');
    expect(formatRunTime(61_999)).toBe('01:01');
    expect(formatRunTime(3_600_000)).toBe('1:00:00');
    expect(formatRunTime(3_661_000)).toBe('1:01:01');
    expect(formatRunTime(-1)).toBe('00:00');
  });
});
