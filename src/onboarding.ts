export const ONBOARDING_HINT_IDS = [
  'controls',
  'upgrade',
  'surge',
  'graze',
  'shield',
  'arena',
] as const;

export type OnboardingHintId = (typeof ONBOARDING_HINT_IDS)[number];

export type OnboardingTrigger =
  | 'run_start'
  | 'upgrade_available'
  | 'surge_used'
  | 'graze'
  | 'shield_gained'
  | 'arena_mutate';

export interface OnboardingHintDefinition {
  id: OnboardingHintId;
  trigger: OnboardingTrigger;
  durationMs: number;
  keyboard: string;
  gamepad: string;
}

export const ONBOARDING_HINTS: readonly OnboardingHintDefinition[] = [
  {
    id: 'controls',
    trigger: 'run_start',
    durationMs: 5200,
    keyboard: 'WASD MOVE · MOUSE AIM · HOLD CLICK TO FIRE · SPACE SURGE',
    gamepad: 'LEFT STICK MOVE · RIGHT STICK AIM + FIRE · B/RB SURGE',
  },
  {
    id: 'upgrade',
    trigger: 'upgrade_available',
    durationMs: 4600,
    keyboard: 'YOU CAN LEVEL UP: Q/E CHOOSE · ENTER OR 1-5 BUYS',
    gamepad: 'YOU CAN LEVEL UP: D-PAD CHOOSES · A BUYS',
  },
  {
    id: 'surge',
    trigger: 'surge_used',
    durationMs: 4200,
    keyboard: 'SURGE GRANTS I-FRAMES · KILLS REFUND ITS COOLDOWN',
    gamepad: 'SURGE GRANTS I-FRAMES · KILLS REFUND ITS COOLDOWN',
  },
  {
    id: 'graze',
    trigger: 'graze',
    durationMs: 4400,
    keyboard: 'GRAZE: NEAR MISSES GRANT +1 XP AND REFUND 90MS OF SURGE',
    gamepad: 'GRAZE: NEAR MISSES GRANT +1 XP AND REFUND 90MS OF SURGE',
  },
  {
    id: 'shield',
    trigger: 'shield_gained',
    durationMs: 4200,
    keyboard: 'SHIELD CHARGE ABSORBS ONE HIT BEFORE HP IS LOST',
    gamepad: 'SHIELD CHARGE ABSORBS ONE HIT BEFORE HP IS LOST',
  },
  {
    id: 'arena',
    trigger: 'arena_mutate',
    durationMs: 4200,
    keyboard: 'ARENA SHIFTING: MOVE INSIDE THE NEW OUTLINE',
    gamepad: 'ARENA SHIFTING: MOVE INSIDE THE NEW OUTLINE',
  },
];

export function onboardingHintById(id: OnboardingHintId): OnboardingHintDefinition | null {
  return ONBOARDING_HINTS.find((hint) => hint.id === id) ?? null;
}

export function hintForTrigger(
  trigger: OnboardingTrigger,
  seen: readonly OnboardingHintId[],
): OnboardingHintDefinition | null {
  return (
    ONBOARDING_HINTS.find((hint) => hint.trigger === trigger && !seen.includes(hint.id)) ??
    null
  );
}

export function hintTextFor(id: OnboardingHintId, gamepad: boolean): string {
  const hint = onboardingHintById(id);
  if (!hint) return '';
  return gamepad ? hint.gamepad : hint.keyboard;
}
