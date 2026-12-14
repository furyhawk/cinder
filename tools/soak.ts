import { createInputFrame, createWorld, type World } from '../src/sim/world';

export interface SoakConfig {
  ticks: number;
  entities: number;
  seed: string;
}

function parseNumberArg(name: string, fallback: number): number {
  const prefixed = `--${name}=`;
  const fromEquals = process.argv.find((arg) => arg.startsWith(prefixed));
  if (fromEquals) {
    const value = Number(fromEquals.slice(prefixed.length));
    return Number.isFinite(value) ? value : fallback;
  }

  const flagIndex = process.argv.findIndex((arg) => arg === `--${name}`);
  if (flagIndex >= 0) {
    const next = Number(process.argv[flagIndex + 1]);
    return Number.isFinite(next) ? next : fallback;
  }

  return fallback;
}

function parseStringArg(name: string, fallback: string): string {
  const prefixed = `--${name}=`;
  const fromEquals = process.argv.find((arg) => arg.startsWith(prefixed));
  if (fromEquals) {
    return fromEquals.slice(prefixed.length) || fallback;
  }

  const flagIndex = process.argv.findIndex((arg) => arg === `--${name}`);
  if (flagIndex >= 0) {
    return process.argv[flagIndex + 1] || fallback;
  }

  return fallback;
}

function buildConfig(): SoakConfig {
  return {
    ticks: Math.max(1, parseNumberArg('ticks', 10000)),
    entities: Math.max(1, parseNumberArg('entities', 900)),
    seed: parseStringArg('seed', 'soak-seed'),
  };
}

function buildInput(tick: number) {
  const phase = tick / 60;
  return createInputFrame(tick, {
    moveX: Math.sin(phase),
    moveY: Math.cos(phase * 0.8),
    aimX: Math.cos(phase * 1.4),
    aimY: Math.sin(phase * 1.1),
    fire: tick % 2 === 0,
    surge: tick % 120 === 0,
  });
}

function assertFinite(world: ReturnType<typeof createWorld>): void {
  const player = world.state.player;
  const finiteValues = [player.x, player.y, player.hp, world.state.xp, world.state.score];
  if (finiteValues.some((value) => !Number.isFinite(value))) {
    throw new Error('NaN or infinite value detected in player or score state.');
  }
}

function seedEntityLoad(world: World, targetEntities: number): void {
  const player = world.state.player;
  player.hp = 1_000_000_000;
  player.maxHp = 1_000_000_000;

  const targetEnemies = Math.max(0, targetEntities - 1);
  const columns = Math.max(1, Math.ceil(Math.sqrt(targetEnemies)));
  for (let index = 0; index < targetEnemies; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const rows = Math.max(1, Math.ceil(targetEnemies / columns));
    world.state.enemies.push({
      id: 100_000 + index,
      kind: 'drone',
      x: 120 + (column / Math.max(1, columns - 1)) * 1040,
      y: 120 + (row / Math.max(1, rows - 1)) * 480,
      vx: 0,
      vy: 0,
      radius: 10,
      hp: 1_000_000_000,
      maxHp: 1_000_000_000,
      speed: 0,
      contactDamage: 0,
      fireCooldown: 999_999,
      seed: index + 1,
      spawnWarningMs: 0,
    });
  }
}

export function runSoak(config: SoakConfig) {
  const world = createWorld(config.seed, 'normal');
  seedEntityLoad(world, config.entities);

  const startedAt = performance.now();
  let peakEntities = 0;
  let totalEntities = 0;

  for (let tick = 0; tick < config.ticks; tick += 1) {
    const events = world.step(buildInput(tick));
    const entityCount = world.state.enemies.length + world.state.projectiles.length + 1;

    if (entityCount > peakEntities) peakEntities = entityCount;
    totalEntities += entityCount;
    assertFinite(world);

    if (events.some((event) => event.type === 'run_ended')) {
      world.restart();
    }

    if (tick > 0 && tick % 180 === 0) {
      world.restart();
    }
  }

  const elapsedMs = performance.now() - startedAt;
  const msPerTick = elapsedMs / config.ticks;

  if (peakEntities < config.entities) {
    throw new Error(
      `Soak requested ${config.entities} live entities but peak load was only ${peakEntities}.`,
    );
  }

  return {
    ticks: config.ticks,
    elapsedMs,
    msPerTick,
    peakEntities,
    avgEntities: totalEntities / config.ticks,
    targetEntities: config.entities,
  };
}

export function main() {
  const config = buildConfig();
  const result = runSoak(config);
  console.log(
    JSON.stringify(
      {
        type: 'soak_result',
        ticks: result.ticks,
        elapsedMs: Number(result.elapsedMs.toFixed(3)),
        msPerTick: Number(result.msPerTick.toFixed(6)),
        targetEntities: result.targetEntities,
        peakEntities: result.peakEntities,
        avgEntities: Number(result.avgEntities.toFixed(2)),
      },
      null,
      2,
    ),
  );
}

main();
