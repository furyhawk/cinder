import type { EnemyMovementId } from '../contracts';
import type { EnemyType } from '../enemy-types';
import { ENEMY_ARCHETYPES } from '../enemy-archetypes';

export interface EnemyStepInput {
  kind?: EnemyType;
  movement?: EnemyMovementId;
  x: number;
  y: number;
  speed: number;
  seed: number;
  tick: number;
  playerX: number;
  playerY: number;
}

export interface EnemyStepOutput {
  vx: number;
  vy: number;
}

interface MovementContext {
  input: EnemyStepInput;
  toPlayer: { x: number; y: number };
  distance: number;
  dx: number;
  dy: number;
}

type MovementStrategy = (context: MovementContext) => EnemyStepOutput;

function normalize(x: number, y: number): { x: number; y: number } {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
}

const MOVEMENT_STRATEGIES: Record<EnemyMovementId, MovementStrategy> = {
  chaser: ({ input, toPlayer }) => ({
    vx: toPlayer.x * input.speed,
    vy: toPlayer.y * input.speed,
  }),
  fastChaser: ({ input, toPlayer }) => ({
    vx: toPlayer.x * input.speed * 1.3,
    vy: toPlayer.y * input.speed * 1.3,
  }),
  orbiter: ({ input }) => {
    const angle = input.tick * 0.04 + input.seed * 0.00001;
    const targetX = input.playerX + Math.cos(angle) * 160;
    const targetY = input.playerY + Math.sin(angle) * 160;
    const toOrbit = normalize(targetX - input.x, targetY - input.y);
    return { vx: toOrbit.x * input.speed, vy: toOrbit.y * input.speed };
  },
  charger: ({ input, toPlayer }) => ({
    vx: toPlayer.x * input.speed * 1.5,
    vy: toPlayer.y * input.speed * 1.5,
  }),
  drift: ({ input }) => ({
    vx: Math.cos(input.tick * 0.05 + input.seed) * 90,
    vy: Math.sin(input.tick * 0.05 + input.seed) * 90,
  }),
  slowChaser: ({ input, toPlayer }) => ({
    vx: toPlayer.x * input.speed * 0.85,
    vy: toPlayer.y * input.speed * 0.85,
  }),
  weaver: ({ input, toPlayer }) => {
    const weave = Math.sin(input.tick * 0.075 + input.seed * 0.001);
    const sideX = -toPlayer.y;
    const sideY = toPlayer.x;
    return {
      vx: toPlayer.x * input.speed * 0.58 + sideX * input.speed * weave * 0.82,
      vy: toPlayer.y * input.speed * 0.58 + sideY * input.speed * weave * 0.82,
    };
  },
  pulseChaser: ({ input, toPlayer }) => {
    const pulse = 0.72 + Math.sin(input.tick * 0.045 + input.seed * 0.002) * 0.28;
    return {
      vx: toPlayer.x * input.speed * pulse,
      vy: toPlayer.y * input.speed * pulse,
    };
  },
  sentinel: ({ input, toPlayer, distance }) => {
    // Advance at a deliberate pace, then hold a mid-range firing line.
    const advance = distance > 240 ? 1 : 0.16;
    return {
      vx: toPlayer.x * input.speed * advance,
      vy: toPlayer.y * input.speed * advance,
    };
  },
  mortar: ({ input, toPlayer, distance, dx, dy }) => {
    // Keep artillery at range: back off when crowded and strafe at its ideal
    // firing distance.
    if (distance < 300) {
      return { vx: (-dx / distance) * input.speed, vy: (-dy / distance) * input.speed };
    }
    if (distance > 440) {
      return { vx: toPlayer.x * input.speed, vy: toPlayer.y * input.speed };
    }
    const strafeDirection = Math.sin(input.tick * 0.02 + input.seed * 0.001) >= 0 ? 1 : -1;
    return {
      vx: -toPlayer.y * input.speed * 0.65 * strafeDirection,
      vy: toPlayer.x * input.speed * 0.65 * strafeDirection,
    };
  },
  juggernaut: ({ input, toPlayer, distance }) => {
    // A heavy bruiser that accelerates into close-range contact.
    const pressure = distance < 260 ? 1.45 : 0.9;
    return {
      vx: toPlayer.x * input.speed * pressure,
      vy: toPlayer.y * input.speed * pressure,
    };
  },
  brute: ({ input, toPlayer, distance }) => {
    // Relentless, slow pressure; speeds up for a short stomp when close.
    const pressure = distance < 180 ? 1.25 : 0.82;
    return {
      vx: toPlayer.x * input.speed * pressure,
      vy: toPlayer.y * input.speed * pressure,
    };
  },
  archer: ({ input, toPlayer, distance }) => {
    // Hold a precise firing lane at medium range and strafe while reloading.
    const side = Math.sin(input.tick * 0.028 + input.seed * 0.001) >= 0 ? 1 : -1;
    const advance = distance > 390 ? 1 : distance < 250 ? -0.75 : 0;
    return {
      vx: toPlayer.x * input.speed * advance - toPlayer.y * input.speed * 0.42 * side,
      vy: toPlayer.y * input.speed * advance + toPlayer.x * input.speed * 0.42 * side,
    };
  },
  shade: ({ input, toPlayer }) => {
    // A fast flanker that oscillates across the player's facing direction.
    const weave = Math.sin(input.tick * 0.095 + input.seed * 0.002);
    const sideX = -toPlayer.y;
    const sideY = toPlayer.x;
    return {
      vx: toPlayer.x * input.speed * 0.72 + sideX * input.speed * weave * 0.95,
      vy: toPlayer.y * input.speed * 0.72 + sideY * input.speed * weave * 0.95,
    };
  },
  prism: ({ input, toPlayer }) => {
    // A slow ranged platform that drifts sideways but never closes in.
    const side = Math.sin(input.tick * 0.018 + input.seed * 0.001) >= 0 ? 1 : -1;
    return {
      vx: -toPlayer.y * input.speed * side,
      vy: toPlayer.x * input.speed * side,
    };
  },
  marauder: ({ input, toPlayer, distance }) => {
    // Aggressive strafing skirmisher with a close-range shotgun.
    const side = Math.sin(input.tick * 0.04 + input.seed * 0.001) >= 0 ? 1 : -1;
    const advance = distance > 250 ? 1 : 0.2;
    return {
      vx: toPlayer.x * input.speed * advance - toPlayer.y * input.speed * 0.48 * side,
      vy: toPlayer.y * input.speed * advance + toPlayer.x * input.speed * 0.48 * side,
    };
  },
  voidling: ({ input }) => {
    // A patient caster that circles at a safe distance.
    const orbit = input.tick * 0.025 + input.seed * 0.001;
    const targetX = input.playerX + Math.cos(orbit) * 270;
    const targetY = input.playerY + Math.sin(orbit) * 270;
    const toOrbit = normalize(targetX - input.x, targetY - input.y);
    return { vx: toOrbit.x * input.speed, vy: toOrbit.y * input.speed };
  },
  stationary: () => ({ vx: 0, vy: 0 }),
};

export function stepEnemyBehaviour(input: EnemyStepInput): EnemyStepOutput {
  const dx = input.playerX - input.x;
  const dy = input.playerY - input.y;
  const toPlayer = normalize(dx, dy);
  const distance = Math.hypot(dx, dy) || 1;
  const movement = input.movement ?? ENEMY_ARCHETYPES[input.kind ?? 'drone'].movement;
  return MOVEMENT_STRATEGIES[movement]({ input, toPlayer, distance, dx, dy });
}
