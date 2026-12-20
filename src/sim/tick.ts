import { TUNING } from '../data/content';

export const TICK_RATE_HZ = TUNING.tickRateHz;
export const TICK_MS = 1000 / TICK_RATE_HZ;

/** Converts simulation ticks to elapsed milliseconds using the tuned tick rate. */
export function ticksToMs(ticks: number): number {
  return Math.max(0, ticks) * TICK_MS;
}
