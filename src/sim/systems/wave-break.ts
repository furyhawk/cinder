import type { SimEvent } from '../events';
import type { WorldState } from '../world';

export interface WaveBreakPhaseDeps {
  miniWaveBreakDurationMs: number;
  waveBreakOverrideMs: number | undefined;
  authoredWaveRestAfterMs: (waveNumber: number) => number;
  hasPendingMiniWaves: (state: WorldState) => boolean;
}

export function stepWaveBreakPhase(
  state: WorldState,
  events: SimEvent[],
  deps: WaveBreakPhaseDeps,
): void {
if (
  state.status === 'playing' &&
  state.enemies.length === 0 &&
  state.boss === null &&
  state.bossWarningMs <= 0 &&
  state.waveBreakMs === null &&
  (state.miniWaveBreakMs ?? null) === null &&
  (state.stageTransitionMs ?? 0) <= 0 &&
  !(state.stageAwaitingFirstWave ?? false) &&
  state.wave > 1
) {
  if (deps.hasPendingMiniWaves(state)) {
    state.miniWaveBreakMs = deps.miniWaveBreakDurationMs;
    state.miniWaveBreakTotalMs = deps.miniWaveBreakDurationMs;
    state.waveTimer = 0;
    events.push({
      type: 'mini_wave',
      tick: state.tick,
      data: {
        phase: 'break_started',
        wave: state.activeWave ?? state.wave,
        miniWave: state.miniWave ?? 0,
        nextMiniWave: (state.miniWave ?? 0) + 1,
        total: state.miniWaveTotal ?? 0,
        durationMs: deps.miniWaveBreakDurationMs,
      },
    });
  } else {
    const breakDuration =
      deps.waveBreakOverrideMs ?? deps.authoredWaveRestAfterMs(state.activeWave ?? state.wave);
    state.waveBreakMs = breakDuration;
    state.waveBreakTotalMs = breakDuration;
    state.waveTimer = 0;
    events.push({
      type: 'wave_break',
      tick: state.tick,
      data: { phase: 'started', durationMs: breakDuration, nextWave: state.wave },
    });
  }
}

}
