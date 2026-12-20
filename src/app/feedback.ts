import { soundForSimEvent } from '../audio/event-map';
import type { SoundEffect } from '../audio/sfx';
import { cameraTraumaForSimEvent, particlesForSimEvent } from '../render/effects';
import type { Particle } from '../render/particles';
import type { SimEvent } from '../sim/events';

export interface SimEventFeedback {
  sound: SoundEffect | null;
  particles: Particle[];
  trauma: number;
  damageFlashMs: number;
  powerUpFlashMs: number;
  shieldFlashMs: number;
  grazeFlashMs: number;
  hitStopMs: number;
}

/** Pure event -> presentation instruction catalog for the application shell. */
export function feedbackForSimEvent(event: SimEvent, hitStopOnKillMs: number): SimEventFeedback {
  let damageFlashMs = 0;
  let powerUpFlashMs = 0;
  let shieldFlashMs = 0;
  let grazeFlashMs = 0;
  let hitStopMs = 0;

  switch (event.type) {
    case 'player_hit':
      damageFlashMs = 160;
      hitStopMs = 60;
      break;
    case 'powerup_collected':
      powerUpFlashMs = 190;
      break;
    case 'shield_absorbed':
      shieldFlashMs = 240;
      break;
    case 'graze':
      grazeFlashMs = 190;
      break;
    case 'enemy_died':
      hitStopMs = hitStopOnKillMs;
      break;
    case 'boss_module_destroyed':
      hitStopMs = 45;
      break;
    case 'player_fire':
    case 'missile_fire':
    case 'enemy_hit':
    case 'surge_used':
    case 'pickup':
    case 'boss_phase':
    case 'boss_pattern':
    case 'boss_hit':
    case 'boss_module_exposed':
    case 'boss_warning':
    case 'stage_clear':
    case 'stage_transition':
    case 'wave_break':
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

  return {
    sound: soundForSimEvent(event),
    particles: particlesForSimEvent(event),
    trauma: cameraTraumaForSimEvent(event),
    damageFlashMs,
    powerUpFlashMs,
    shieldFlashMs,
    grazeFlashMs,
    hitStopMs,
  };
}
