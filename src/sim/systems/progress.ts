import type { ArenaLayout, Point } from '../arena/geometry';
import { stepArenaMutation } from '../arena/mutate';
import { isMutationSafe } from '../arena/validate';
import { stepBossRuntime, type BossRuntimeState, type BossSpec } from '../boss';
import type { Difficulty, StageDefinition } from '../world';
import type { SimEvent } from '../events';
import type { ProjectileState, WorldState } from '../world';

export interface ProgressPhaseDeps {
  tickMs: number;
  bossSpawnX: number;
  bossSpawnY: number;
  arenaIntervalMs: number;
  arenaTelegraphMs: number;
  arenaMinRadius: number;
  bossWarningDurationMs: number;
  miniWavesPerWave: number;
  layouts: ArenaLayout[];
  enemySpawnIntervalMsFor: (wave: number, difficulty: Difficulty) => number;
  stageDefinitionFor: (stage: number) => StageDefinition;
  firstWaveForStage: (stage: number) => number;
  spawnNextMiniWave: (state: WorldState, polygon: Point[], events: SimEvent[]) => void;
  hasPendingMiniWaves: (state: WorldState) => boolean;
  beginBossWarning: (state: WorldState, durationMs: number, events: SimEvent[]) => void;
  beginWave: (
    state: WorldState,
    waveNumber: number,
    polygon: Point[],
    miniWavesPerWave: number,
    events: SimEvent[],
  ) => void;
  launchBoss: (state: WorldState) => void;
  currentArenaPolygon: (state: WorldState, layouts: ArenaLayout[]) => Point[];
  relocateOutsideEntities: (state: WorldState, polygon: Point[], events: SimEvent[]) => number;
  bossSpecForRuntime: (boss: BossRuntimeState) => BossSpec;
  spawnProjectile: (
    state: WorldState,
    x: number,
    y: number,
    directionX: number,
    directionY: number,
    speed: number,
    damage: number,
    owner: ProjectileState['owner'],
    radius?: number,
    kind?: ProjectileState['kind'],
  ) => void;
}

export interface ProgressPhaseTimers {
  waveBreakFinished: boolean;
  miniWaveBreakFinished: boolean;
}

export function stepProgressPhase(
  state: WorldState,
  arenaPolygon: Point[],
  events: SimEvent[],
  timers: ProgressPhaseTimers,
  deps: ProgressPhaseDeps,
): void {
  const player = state.player;
  const { waveBreakFinished, miniWaveBreakFinished } = timers;
const spawnEveryMs = deps.enemySpawnIntervalMsFor(state.wave, state.difficulty);
if (state.bossWarningMs > 0) {
  state.bossWarningMs = Math.max(0, state.bossWarningMs - deps.tickMs);
  if (state.bossWarningMs <= 0) {
    deps.launchBoss(state);
    state.waveTimer = 0;
    events.push({
      type: 'boss_warning',
      tick: state.tick,
      x: deps.bossSpawnX,
      y: deps.bossSpawnY,
      data: {
        phase: 'spawned',
        generation: state.boss?.generation ?? 1,
        bossId: state.boss?.specId ?? deps.stageDefinitionFor(state.stage ?? 1).bossId,
        bossName: state.boss?.displayName ?? deps.stageDefinitionFor(state.stage ?? 1).bossName,
        stage: state.stage ?? 1,
      },
    });
  }
} else if (miniWaveBreakFinished) {
  // The next mini-wave was queued when the previous group was cleared.
  deps.spawnNextMiniWave(state, arenaPolygon, events);
} else if (
  state.enemies.length === 0 &&
  state.boss === null &&
  state.waveBreakMs === null &&
  (state.miniWaveBreakMs ?? null) === null &&
  (state.stageTransitionMs ?? 0) <= 0 &&
  (waveBreakFinished || state.waveTimer > spawnEveryMs * 1.4)
) {
  if (deps.hasPendingMiniWaves(state)) {
    // Safety fallback for externally manipulated state: never skip a
    // queued mini-wave even if its pause was cleared manually.
    deps.spawnNextMiniWave(state, arenaPolygon, events);
  } else {
    const stage = state.stage ?? 1;
    const definition = deps.stageDefinitionFor(stage);
    const stageFirstWave = deps.firstWaveForStage(stage);
    const nextStageWave = state.wave - stageFirstWave + 1;
    const forcedBossReady = (state.stageWave ?? 0) > definition.waveCount;
    if (nextStageWave > definition.waveCount || forcedBossReady) {
      deps.beginBossWarning(state, deps.bossWarningDurationMs, events);
      state.waveTimer = 0;
    } else {
      deps.beginWave(state, state.wave, arenaPolygon, deps.miniWavesPerWave, events);
      state.wave += 1;
      state.stageWaveTotal = definition.waveCount;
      state.waveTimer = 0;
      state.waveBreakTotalMs = 0;
    }
  }
}

const arenaStep = stepArenaMutation(state.arena, {
  dtMs: deps.tickMs,
  intervalMs: deps.arenaIntervalMs,
  telegraphMs: deps.arenaTelegraphMs,
  bossPatternActive: state.boss?.active ?? false,
  layouts: deps.layouts,
  isLayoutSafe: (layout) => isMutationSafe(layout.polygon, deps.arenaMinRadius),
});
state.arena = arenaStep.state;
if (arenaStep.didTelegraph) {
  events.push({
    type: 'arena_mutate',
    tick: state.tick,
    data: {
      phase: 'telegraph',
      next: state.arena.nextLayoutId ?? '',
      telegraphMs: deps.arenaTelegraphMs,
      cue: 'edge_pulse+decal+audio',
    },
  });
}
if (arenaStep.didBlock) {
  events.push({
    type: 'arena_mutate',
    tick: state.tick,
    data: { phase: 'blocked', layout: state.arena.currentLayoutId, reason: 'unsafe' },
  });
}
if (arenaStep.didMutate) {
  const newPolygon = deps.currentArenaPolygon(state, deps.layouts);
  const relocated = deps.relocateOutsideEntities(state, newPolygon, events);
  events.push({
    type: 'arena_mutate',
    tick: state.tick,
    data: {
      phase: 'mutated',
      layout: state.arena.currentLayoutId,
      relocated,
    },
  });
}

if (state.boss && state.boss.active) {
  const bossStep = stepBossRuntime(state.boss, deps.bossSpecForRuntime(state.boss), {
    dtMs: deps.tickMs,
    tick: state.tick,
    playerX: player.x,
    playerY: player.y,
  });
  state.boss = { active: true, ...bossStep.state };

  for (const shot of bossStep.shots) {
    deps.spawnProjectile(
      state,
      shot.x,
      shot.y,
      shot.directionX,
      shot.directionY,
      shot.speed,
      shot.damage,
      'boss',
      shot.radius,
    );
  }

  for (const runtimeEvent of bossStep.events) {
    if (runtimeEvent.type === 'boss_phase') {
      events.push({
        type: 'boss_phase',
        tick: state.tick,
        x: state.boss.x,
        y: state.boss.y,
        data: { phase: runtimeEvent.phase, hpFraction: runtimeEvent.hpFraction },
      });
    } else if (runtimeEvent.type === 'boss_pattern') {
      events.push({
        type: 'boss_pattern',
        tick: state.tick,
        x: state.boss.x,
        y: state.boss.y,
        data: { patternId: runtimeEvent.patternId, phase: runtimeEvent.phase },
      });
    } else if (runtimeEvent.type === 'boss_module_exposed') {
      events.push({
        type: 'boss_module_exposed',
        tick: state.tick,
        x: state.boss.x,
        y: state.boss.y,
        data: { moduleId: runtimeEvent.moduleId, exposed: runtimeEvent.exposed ? 1 : 0 },
      });
    }
  }
}

}
