import { describe, expect, it } from 'vitest';
import {
  canAffordAnyUpgrade,
  finalizeRun,
  onboardingTriggersForStep,
} from '../../src/app/run-session';
import type { SimEvent } from '../../src/sim/events';
import { createWorld } from '../../src/sim/world';
import { createDefaultProfile } from '../../src/profile';

function simEvent(type: SimEvent['type']): SimEvent {
  return { type, tick: 1 } as SimEvent;
}

describe('run session helpers', () => {
  it('detects whether any upgrade axis is affordable', () => {
    const world = createWorld('run-session-upgrades', 'normal');
    expect(canAffordAnyUpgrade(world.state)).toBe(false);

    world.state.xp = 6;
    expect(canAffordAnyUpgrade(world.state)).toBe(true);

    world.state.axisLevels.speed = 1;
    expect(canAffordAnyUpgrade(world.state)).toBe(false);

    world.state.xp = 8;
    expect(canAffordAnyUpgrade(world.state)).toBe(true);
  });

  it('derives onboarding triggers in stable order and ignores unrelated events', () => {
    const world = createWorld('run-session-onboarding', 'normal');
    world.state.xp = 6;
    world.state.axisLevels.shields = 1;

    expect(onboardingTriggersForStep([], world.state)).toEqual([
      'shield_gained',
      'upgrade_available',
    ]);

    const events = [
      simEvent('graze'),
      simEvent('surge_used'),
      simEvent('arena_mutate'),
    ];
    expect(onboardingTriggersForStep(events, world.state)).toEqual([
      'surge_used',
      'graze',
      'arena_mutate',
      'shield_gained',
      'upgrade_available',
    ]);

    world.state.xp = 0;
    world.state.axisLevels.shields = 0;
    expect(onboardingTriggersForStep([simEvent('pickup')], world.state)).toEqual([]);
  });

  it('finalizes a terminal run into profile records only when the run has ended', () => {
    const world = createWorld('run-session-finalize', 'normal');
    expect(finalizeRun(createDefaultProfile(), world.state, 0)).toBeNull();

    Object.assign(world.state, {
      status: 'lost',
      stage: 3,
      bossesDefeated: 2,
      score: 1200,
      killCount: 20,
      grazeCount: 4,
      tick: 600,
    });

    const first = finalizeRun(createDefaultProfile(), world.state, 7);
    expect(first).not.toBeNull();
    expect(first?.summary).toMatchObject({
      outcome: 'defeat',
      difficulty: 'normal',
      stage: 3,
      bossesDefeated: 2,
      score: 1200,
      bestChain: 7,
    });
    expect(first?.record.newBestScore).toBe(true);
    expect(first?.record.newBestStage).toBe(true);
    expect(first?.profile.bests.normal.bestScore).toBe(1200);

    const second = finalizeRun(first!.profile, world.state, 7);
    expect(second?.record.newBestScore).toBe(false);
    expect(second?.record.newBestStage).toBe(false);
    expect(second?.profile.bests.normal.runs).toBe(2);
  });
});
