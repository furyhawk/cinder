import type { SimEvent } from '../events';
import type { WorldState } from '../state';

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
  state.miniWaveBreakMs === null &&
  state.stageTransitionMs <= 0 &&
  !state.stageAwaitingFirstWave &&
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
        wave: state.activeWave,
        miniWave: state.miniWave,
        nextMiniWave: state.miniWave + 1,
        total: state.miniWaveTotal,
        durationMs: deps.miniWaveBreakDurationMs,
      },
    });
  } else {
    const breakDuration =
      deps.waveBreakOverrideMs ?? deps.authoredWaveRestAfterMs(state.activeWave);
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
