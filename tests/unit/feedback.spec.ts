import { describe, expect, it } from 'vitest';
import { feedbackForSimEvent } from '../../src/app/feedback';
import type { SimEvent } from '../../src/sim/events';

function event(partial: SimEvent): SimEvent {
  return partial;
}

describe('feedback catalog', () => {
  it('returns sound, particles, trauma, flashes, and hit-stop for one event', () => {
    const hit = feedbackForSimEvent(
      event({
        type: 'player_hit',
        tick: 3,
        x: 40,
        y: 50,
        data: { hp: 80, source: 'contact', kind: 'drone' },
      }),
      28,
    );
    expect(hit.sound).toBe('player_hit');
    expect(hit.particles.length).toBeGreaterThan(0);
    expect(hit.trauma).toBeGreaterThan(0);
    expect(hit.damageFlashMs).toBe(160);
    expect(hit.hitStopMs).toBe(60);

    const death = feedbackForSimEvent(
      event({ type: 'enemy_died', tick: 4, x: 10, y: 20, data: { kind: 'bomber' } }),
      28,
    );
    expect(death.sound).toBe('enemy_died');
    expect(death.hitStopMs).toBe(28);
    expect(death.trauma).toBe(0.45);

    const graze = feedbackForSimEvent(
      event({
        type: 'graze',
        tick: 5,
        x: 10,
        y: 20,
        data: { refundMs: 90, count: 1, kind: 'enemy' },
      }),
      28,
    );
    expect(graze.sound).toBe('graze');
    expect(graze.grazeFlashMs).toBe(190);
    expect(graze.hitStopMs).toBe(0);
  });

  it('returns neutral feedback for events without extra presentation instructions', () => {
    const fire = feedbackForSimEvent(
      event({ type: 'player_fire', tick: 1, x: 10, y: 20 }),
      28,
    );
    expect(fire.sound).toBe('player_fire');
    expect(fire.hitStopMs).toBe(0);
    expect(fire.damageFlashMs).toBe(0);
    expect(fire.powerUpFlashMs).toBe(0);
    expect(fire.shieldFlashMs).toBe(0);
    expect(fire.grazeFlashMs).toBe(0);
  });
});
