import type { EnemyType } from './enemy-types';
import type { PowerUpType } from './contracts';

interface SimEventBase {
  tick: number;
  x?: number;
  y?: number;
}

type Augment = 'player' | 'enemy' | 'boss';
type DamageSource = 'projectile' | 'contact';

export type SimEvent =
  | (SimEventBase & { type: 'player_fire' })
  | (SimEventBase & { type: 'missile_fire'; data: { count: number } })
  | (SimEventBase & { type: 'enemy_hit'; data: { kind: EnemyType } })
  | (SimEventBase & { type: 'enemy_died'; data: { kind: EnemyType } })
  | (SimEventBase & {
      type: 'player_hit';
      data: { hp: number; source: DamageSource; kind: string };
    })
  | (SimEventBase & {
      type: 'shield_absorbed';
      data: { remaining: number; source: DamageSource; kind: string };
    })
  | (SimEventBase & { type: 'graze'; data: { refundMs: number; count: number; kind: Augment } })
  | (SimEventBase & { type: 'surge_used'; data: { damage: number } })
  | (SimEventBase & { type: 'pickup'; data: { value: number } })
  | (SimEventBase & { type: 'boss_phase'; data: { phase: number; hpFraction: number } })
  | (SimEventBase & {
      type: 'boss_pattern';
      data: { patternId: string; phase: 'telegraph' | 'active' | 'vulnerable' };
    })
  | (SimEventBase & { type: 'boss_hit'; data: { dealt: number; target: string } })
  | (SimEventBase & { type: 'boss_module_exposed'; data: { moduleId: string; exposed: number } })
  | (SimEventBase & { type: 'boss_module_destroyed'; data: { moduleId: string } })
  | (SimEventBase & {
      type: 'boss_warning';
      data: {
        phase: 'warning' | 'spawned';
        durationMs?: number;
        generation: number;
        bossId: string;
        bossName: string;
        stage: number;
      };
    })
  | (SimEventBase & {
      type: 'stage_clear';
      data: { stage: number; stageName: string; bossId: string; bossesDefeated: number };
    })
  | (SimEventBase & {
      type: 'stage_transition';
      data: {
        phase: 'started' | 'complete';
        fromStage?: number;
        stage: number;
        stageName: string;
        durationMs?: number;
      };
    })
  | (SimEventBase & {
      type: 'wave_break';
      data: { phase: 'started'; durationMs: number; nextWave: number };
    })
  | (SimEventBase & {
      type: 'mini_wave';
      data: {
        phase: 'started' | 'break_started';
        wave: number;
        miniWave: number;
        nextMiniWave?: number;
        total: number;
        threatBudget?: number;
        durationMs?: number;
      };
    })
  | (SimEventBase & {
      type: 'arena_mutate';
      data: {
        phase: 'telegraph' | 'blocked' | 'mutated' | 'relocated';
        next?: string;
        telegraphMs?: number;
        cue?: string;
        layout?: string;
        reason?: string;
        relocated?: number;
        entity?: string;
      };
    })
  | (SimEventBase & {
      type: 'run_ended';
      data: { outcome: 'victory' | 'defeat'; stage?: number; bossesDefeated?: number };
    })
  | (SimEventBase & { type: 'powerup_dropped'; data: { powerUp: PowerUpType } })
  | (SimEventBase & { type: 'powerup_collected'; data: { powerUp: PowerUpType } });
