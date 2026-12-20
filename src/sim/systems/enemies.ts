import type { Point } from '../arena/geometry';
import type { EnemyType } from '../enemy-types';
import type { SimEvent } from '../events';
import type { EnemyStepInput, EnemyStepOutput } from '../entities/enemy';
import type { EnemyAttackSpec, EnemyArchetype } from '../enemy-archetypes';
import type { EnemyState, WorldState } from '../state';

export interface EnemyPhaseDeps {
  tickMs: number;
  ENEMY_ARCHETYPES: Readonly<Record<EnemyType, EnemyArchetype>>;
  stepEnemyBehaviour: (input: EnemyStepInput) => EnemyStepOutput;
  resolveEnemyArenaStep: (
    enemy: EnemyState,
    polygon: Point[],
    velocityX: number,
    velocityY: number,
  ) => { x: number; y: number };
  fireEnemyPattern: (
    state: WorldState,
    enemy: EnemyState,
    aimAngle: number,
    pattern: EnemyAttackSpec['pattern'],
    tick: number,
    attack: EnemyAttackSpec,
  ) => void;
  applyPlayerDamage: (
    state: WorldState,
    events: SimEvent[],
    rawDamage: number,
    source: 'projectile' | 'contact',
    kind: string,
    invulnerabilityMs: number,
  ) => void;
}

export function stepEnemyPhase(
  state: WorldState,
  arenaPolygon: Point[],
  events: SimEvent[],
  deps: EnemyPhaseDeps,
): void {
  const player = state.player;
  for (let index = 0; index < state.enemies.length; index += 1) {
    const enemy = state.enemies[index];
    if ((enemy.spawnWarningMs ?? 0) > 0) {
      enemy.spawnWarningMs = Math.max(0, (enemy.spawnWarningMs ?? 0) - deps.tickMs);
      continue;
    }

    const behaviour = deps.stepEnemyBehaviour({
      movement: deps.ENEMY_ARCHETYPES[enemy.kind].movement,
      x: enemy.x,
      y: enemy.y,
      speed: enemy.speed,
      seed: enemy.seed,
      tick: state.tick,
      playerX: player.x,
      playerY: player.y,
    });
    const enemyPosition = deps.resolveEnemyArenaStep(
      enemy,
      arenaPolygon,
      behaviour.vx,
      behaviour.vy,
    );
    enemy.x = enemyPosition.x;
    enemy.y = enemyPosition.y;

    // All attack and contact decisions use the resolved post-movement position.
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy) || 1;
    const aimAngle = Math.atan2(dy, dx);
    const attack = deps.ENEMY_ARCHETYPES[enemy.kind].attack;
    if (attack) {
      enemy.fireCooldown -= deps.tickMs;
      if (enemy.fireCooldown <= 0 && distance < attack.range) {
        deps.fireEnemyPattern(state, enemy, aimAngle, attack.pattern, state.tick, attack);
        enemy.fireCooldown = attack.cooldownMs;
      }
    }

    if (player.invuln <= 0 && distance < (enemy.radius + player.radius + 2)) {
      deps.applyPlayerDamage(state, events, enemy.contactDamage, 'contact', enemy.kind, 100);
    }
  }
}
