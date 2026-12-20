import type { SimEvent } from '../sim/events';
import type { WorldState } from '../sim/state';
import { ticksToMs } from '../sim/tick';
import { writeStorage } from '../storage';

export type CauseKind = 'projectile' | 'contact' | 'arena' | 'boss_pattern' | 'self';

export interface TelemetryRecord {
  event: string;
  t: number;
  runId: string;
  buildHash: string;
  [key: string]: string | number | string[] | number[] | undefined;
}

function safeStringify(record: TelemetryRecord): string {
  return JSON.stringify(record);
}

function nowIso(): string {
  return new Date().toISOString();
}

export class TelemetrySession {
  private runId: string;
  private readonly buildHash: string;
  private startedAt = performance.now();
  private readonly records: TelemetryRecord[] = [];

  constructor(runId: string, buildHash: string) {
    this.runId = runId;
    this.buildHash = buildHash;
  }

  /** Clears prior-run records and starts a fresh timing/run-id window. */
  beginRun(runId: string = this.runId): void {
    this.runId = runId;
    this.records.length = 0;
    this.startedAt = performance.now();
  }

  emit(event: string, payload: Omit<TelemetryRecord, 'event' | 't' | 'runId' | 'buildHash'> = {}): void {
    const record: TelemetryRecord = {
      event,
      t: Math.floor(performance.now() - this.startedAt),
      runId: this.runId,
      buildHash: this.buildHash,
      ...payload,
    };
    this.records.push(record);
  }

  emitRunStart(world: WorldState): void {
    this.emit('run_start', {
      difficulty: world.difficulty,
      seed: world.seed,
      stage: world.stage,
    });
  }

  emitRunEnd(world: WorldState, outcome: 'victory' | 'defeat'): void {
    this.emit('run_end', {
      outcome,
      durationMs: ticksToMs(world.tick),
      bossKills: world.bossesDefeated,
      stage: world.stage,
      grazes: world.grazeCount,
    });
  }

  emitRestart(deathToInputMs: number): void {
    this.emit('restart', {
      deathToInputMs,
    });
  }

  emitSimEvents(world: WorldState, events: SimEvent[]): void {
    const waveId = `wave_${String(world.activeWave).padStart(2, '0')}`;
    for (const event of events) {
      switch (event.type) {
        case 'player_hit': {
          // A player_hit event is emitted for every damage instance. Only record
          // a death record when the post-hit HP confirms the hit was lethal.
          if (Number.isFinite(event.data.hp) && event.data.hp <= 0) {
            this.emit('player_death', {
              waveId,
              causeEntity: event.data.kind,
              causeKind: event.data.source,
              hpAtDeath: event.data.hp,
              surgesAvailable: world.player.surgeCooldown <= 0 ? 1 : 0,
            });
          }
          break;
        }
        case 'wave_break':
          this.emit('wave_break', {
            phase: event.data.phase,
            durationMs: event.data.durationMs,
            nextWave: event.data.nextWave,
          });
          break;
        case 'boss_warning':
          this.emit('boss_warning', {
            phase: event.data.phase,
            durationMs: event.data.durationMs ?? 0,
            generation: event.data.generation,
            bossId: event.data.bossId,
            stage: event.data.stage,
          });
          break;
        case 'stage_clear':
          this.emit('stage_clear', {
            stage: event.data.stage,
            bossId: event.data.bossId,
            bossesDefeated: event.data.bossesDefeated,
          });
          break;
        case 'stage_transition':
          this.emit('stage_transition', {
            phase: event.data.phase,
            stage: event.data.stage,
            durationMs: event.data.durationMs ?? 0,
          });
          break;
        case 'boss_phase':
          this.emit('boss_phase', {
            phase: event.data.phase,
            hpFraction: event.data.hpFraction,
            attemptIndex: 1,
          });
          break;
        case 'powerup_collected':
          this.emit('powerup_collected', {
            powerUp: event.data.powerUp,
            waveId,
          });
          break;
        case 'player_fire':
        case 'missile_fire':
        case 'enemy_hit':
        case 'enemy_died':
        case 'shield_absorbed':
        case 'graze':
        case 'surge_used':
        case 'pickup':
        case 'boss_pattern':
        case 'boss_hit':
        case 'boss_module_exposed':
        case 'boss_module_destroyed':
        case 'mini_wave':
        case 'arena_mutate':
        case 'run_ended':
        case 'powerup_dropped':
          break;
        default: {
          const exhaustive: never = event;
          return exhaustive;
        }
      }
    }
  }

  exportNdjson(): string {
    return this.records.map((record) => safeStringify(record)).join('\n');
  }

  createSummary(): {
    emittedAt: string;
    runId: string;
    buildHash: string;
    eventCount: number;
  } {
    return {
      emittedAt: nowIso(),
      runId: this.runId,
      buildHash: this.buildHash,
      eventCount: this.records.length,
    };
  }

  /**
   * Local-only telemetry close-out: logs a summary and writes the run's NDJSON
   * to localStorage when a browser storage sink is available.
   */
  flush(): void {
    console.info('[telemetry]', this.createSummary());
    writeStorage('cinder.telemetry.lastRun', this.exportNdjson());
  }

  flushToConsoleSummary(): void {
    console.info('[telemetry]', this.createSummary());
  }
}
