import tuningData from '../tuning.json';

export interface BossModule {
  id: string;
  hp?: number;
  exposesDuringPattern?: string;
}

export interface BossPattern {
  id: string;
  durationMs: number;
  telegraphMs: number;
  vulnerableWindowMs: number;
}

export interface BossSpec {
  generation: 1 | 2;
  modules: BossModule[];
  patterns: BossPattern[];
}

export interface BossValidationResult {
  ok: boolean;
  errors: string[];
}

function validateVulnerableWindows(spec: BossSpec, errors: string[]): void {
  for (const pattern of spec.patterns) {
    if (pattern.vulnerableWindowMs < 600) {
      errors.push(`Pattern ${pattern.id} vulnerableWindowMs < 600.`);
    }
  }
}

const GEN1_TELEGRAPH_FLOOR_MS = (tuningData as unknown as { bossTelegraphFloorMsGen1: number })
  .bossTelegraphFloorMsGen1;

function validateTelegraphFloor(spec: BossSpec, errors: string[]): void {
  const floor = spec.generation === 1 ? GEN1_TELEGRAPH_FLOOR_MS : 300;
  for (const pattern of spec.patterns) {
    if (pattern.telegraphMs < floor) {
      errors.push(`Pattern ${pattern.id} telegraphMs below ${floor}.`);
    }
  }
}

function validateTelegraphDensity(spec: BossSpec, errors: string[]): void {
  const totalDurationMs = spec.patterns.reduce((sum, pattern) => sum + pattern.durationMs, 0);
  const telegraphMs = spec.patterns.reduce((sum, pattern) => sum + pattern.telegraphMs, 0);
  const densityPer10s = totalDurationMs > 0 ? (telegraphMs / totalDurationMs) * 10000 : 0;
  if (densityPer10s < 4000) {
    errors.push('Total telegraph time per 10s is below 4s.');
  }
}

function validateRecoveryGap(spec: BossSpec, errors: string[]): void {
  for (const pattern of spec.patterns) {
    const recoveryMs = pattern.durationMs - pattern.telegraphMs - pattern.vulnerableWindowMs;
    if (recoveryMs < 250) {
      errors.push(`Pattern ${pattern.id} recovery gap below 250ms.`);
    }
  }
}

function validateModuleTargetability(spec: BossSpec, errors: string[]): void {
  if (spec.patterns.length === 0) {
    errors.push('Boss has no attack patterns.');
    return;
  }

  const targetableModules = spec.modules.filter(
    (module) => module.id !== 'core' && (module.hp === undefined || module.hp > 0),
  );

  // Mirror the runtime cycle: each pattern's vulnerable window starts after
  // telegraph + active time (durationMs) and lasts vulnerableWindowMs. The
  // core is intentionally excluded here; it is armoured, not a weak point.
  const exposureIntervals: Array<{ startMs: number; endMs: number }> = [];
  let elapsedMs = 0;

  for (const pattern of spec.patterns) {
    const exposedForPattern = targetableModules.filter(
      (module) => module.exposesDuringPattern === pattern.id,
    );
    if (exposedForPattern.length === 0) {
      errors.push(`Pattern ${pattern.id} has no exposed non-core module during its vulnerable window.`);
    }

    const vulnerableStartMs = elapsedMs + pattern.durationMs;
    const vulnerableEndMs = vulnerableStartMs + pattern.vulnerableWindowMs;
    if (exposedForPattern.length > 0 && pattern.vulnerableWindowMs > 0) {
      exposureIntervals.push({ startMs: vulnerableStartMs, endMs: vulnerableEndMs });
    }
    elapsedMs = vulnerableEndMs;
  }

  if (exposureIntervals.length === 0) {
    errors.push('Boss has no targetable non-core module exposure windows.');
    return;
  }

  const cycleMs = elapsedMs;
  const windowMs = 3000;
  const intervalMs = 500;
  for (let windowStart = 0; windowStart < cycleMs; windowStart += intervalMs) {
    const windowEnd = windowStart + windowMs;
    const covered = exposureIntervals.some(
      (interval) => interval.startMs < windowEnd && interval.endMs > windowStart,
    );
    if (!covered) {
      errors.push(`No exposed non-core module in 3s window starting at ${windowStart}ms.`);
      return;
    }
  }
}

export function validateBossArc(spec: BossSpec): BossValidationResult {
  const errors: string[] = [];
  validateVulnerableWindows(spec, errors);
  validateTelegraphFloor(spec, errors);
  validateTelegraphDensity(spec, errors);
  validateRecoveryGap(spec, errors);
  validateModuleTargetability(spec, errors);
  return { ok: errors.length === 0, errors };
}
