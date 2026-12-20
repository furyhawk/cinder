import { describe, expect, it } from 'vitest';
import {
  hintForTrigger,
  hintTextFor,
  ONBOARDING_HINTS,
  onboardingHintById,
} from '../../src/ui/onboarding';

describe('first-run onboarding hints', () => {
  it('offers each trigger once until the hint is marked seen', () => {
    expect(hintForTrigger('run_start', [])?.id).toBe('controls');
    expect(hintForTrigger('run_start', ['controls'])).toBeNull();
    expect(hintForTrigger('graze', [])?.id).toBe('graze');
    expect(hintForTrigger('graze', ['controls', 'graze'])).toBeNull();
    expect(hintForTrigger('arena_mutate', [])?.id).toBe('arena');
  });

  it('covers every trigger and uses unique ids', () => {
    const ids = ONBOARDING_HINTS.map((hint) => hint.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const hint of ONBOARDING_HINTS) {
      expect(hint.durationMs).toBeGreaterThan(0);
      expect(hint.keyboard.length).toBeGreaterThan(0);
      expect(hint.gamepad.length).toBeGreaterThan(0);
    }
    expect(hintForTrigger('upgrade_available', [])?.id).toBe('upgrade');
    expect(hintForTrigger('surge_used', [])?.id).toBe('surge');
    expect(hintForTrigger('shield_gained', [])?.id).toBe('shield');
  });

  it('selects keyboard or gamepad copy and resolves by id', () => {
    const controls = onboardingHintById('controls');
    expect(controls).not.toBeNull();
    expect(hintTextFor('controls', false)).toBe(controls?.keyboard);
    expect(hintTextFor('controls', true)).toBe(controls?.gamepad);
    expect(hintTextFor('controls', false)).toContain('WASD');
    expect(hintTextFor('controls', true)).toContain('LEFT STICK');
    expect(onboardingHintById('missing' as never)).toBeNull();
    expect(hintTextFor('missing' as never, false)).toBe('');
  });
});
