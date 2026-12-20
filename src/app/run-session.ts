import { UPGRADE_AXES, upgradeAxisCost } from '../sim/world';
import type { SimEvent } from '../sim/events';
import type { WorldState } from '../sim/state';
import type { OnboardingTrigger } from '../onboarding';
import { recordRun, type CinderProfile, type RunRecordResult } from '../profile';
import { createRunSummary, type RunSummary } from '../ui/run-summary';

export interface FinalizedRun {
  profile: CinderProfile;
  summary: RunSummary;
  record: RunRecordResult;
}

export function canAffordAnyUpgrade(worldState: WorldState): boolean {
  return UPGRADE_AXES.some(
    (axis) => worldState.xp >= upgradeAxisCost(axis, worldState.axisLevels[axis]),
  );
}

/** Derives once-per-step onboarding triggers in the same order they are queued. */
export function onboardingTriggersForStep(
  events: readonly SimEvent[],
  worldState: WorldState,
): OnboardingTrigger[] {
  const triggers: OnboardingTrigger[] = [];
  if (events.some((event) => event.type === 'surge_used')) triggers.push('surge_used');
  if (events.some((event) => event.type === 'graze')) triggers.push('graze');
  if (events.some((event) => event.type === 'arena_mutate')) triggers.push('arena_mutate');
  if (worldState.axisLevels.shields > 0) triggers.push('shield_gained');
  if (canAffordAnyUpgrade(worldState)) triggers.push('upgrade_available');
  return triggers;
}

/** Records a finished run into the profile exactly once per terminal state. */
export function finalizeRun(
  profile: CinderProfile,
  worldState: WorldState,
  bestChain: number,
): FinalizedRun | null {
  const summary = createRunSummary(worldState, bestChain);
  if (!summary) return null;

  const record = recordRun(profile, summary);
  return { profile: record.profile, summary, record };
}
