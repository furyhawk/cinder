# Agent Workflow Guide

This guide is for future coding agents working on Cinder. Read it before making
changes, then read the specific docs and tests for the subsystem you are
touching.

## Project Snapshot

Cinder is a browser-based twin-stick shooter built with TypeScript, Vite, Bun,
and the Canvas 2D API. The simulation is deterministic and runs at a fixed 60 Hz.
Keep simulation code renderer-free.

Primary references:

- `README.md` - player-facing controls and project overview.
- `docs/cinder-implementation-plan.md` - product scope and milestones.
- `docs/sektori-competitive-design-reference.md` - design research.
- `.github/instructions/deterministic-sim.instructions.md` - mandatory
  simulation rules.
- `CHANGELOG.md` - user-visible changes and released versions.
- `.github/workflows/ci.yml` - parallel CI gates, container checks, and
  release automation.

## First Checks

Use Bun 1.4+ and work from the repository root.

```bash
bun install
bun run test
bun run typecheck
bun run lint
```

For a full pre-submit gate:

```bash
bun run verify
```

`verify` runs lint, typecheck, all tests, deterministic replay, soak,
restart-latency, and a production build. A change that affects the simulation is
not complete until this gate passes.

For UI, input, or presentation changes, also run the production browser smoke
test. Install Chromium once, then build and test:

```bash
bunx playwright install chromium
bun run build
bun run test:browser
```

Useful focused commands:

```bash
bun run test:unit
bun run test:sim
bun run sim:replay --ticks 2000
bun run sim:soak --ticks 1000 --entities 120
bun run restart:latency --iterations 200
bun run report:build
bun run test:browser
bun run smoke:container cinder:ci
bun run release:check vX.Y.Z
```

Run the app with:

```bash
bun run dev
```

The development server normally uses `http://localhost:4173/`.

Production container validation:

```bash
docker compose config
docker compose up --build -d
docker compose down
```

The Compose deployment serves the built app through Nginx on port `8787` by
default (`CINDER_PORT` overrides the host port).

## Repository Map

- `src/main.ts` - thin composition root: canvas setup, `GameApp`, input binding,
  and the animation frame loop.
- `src/app/game-app.ts` - session controller: game loop, run lifecycle,
  telemetry/profile wiring, and render-scene assembly.
- `src/app/game-input.ts` - keyboard, pointer, and gamepad translation into
  queued intents and `InputFrame`s.
- `src/app/game-state.ts` - runtime state types and factory.
- `src/app/feedback.ts` - pure `feedbackForSimEvent` presentation catalog.
- `src/app/run-session.ts` - pure upgrade-affordability, onboarding-trigger, and
  run-finalization helpers.
- `src/app/input-bindings.ts` - DOM event listener wiring for the input
  controller.
- `src/profile/index.ts` - profile model, versioned migration/quarantine, and
  storage.
- `src/onboarding.ts` - first-run coaching hint definitions and selection.
- `src/sim/world.ts` - authoritative world factory and fixed-step orchestration;
  phase logic delegates to extracted systems.
- `src/sim/state.ts` - canonical `WorldState`, entity state, input, and world
  interface contracts shared by the simulation phases.
- `src/sim/contracts.ts` - shared difficulty, upgrade, power-up, and enemy
  strategy contracts.
- `src/sim/events.ts` - discriminated `SimEvent` union.
- `src/sim/enemy-types.ts` - shared enemy archetype lists and `EnemyType`.
- `src/sim/enemy-archetypes.ts` - validated enemy registry (stats, movement,
  attack, on-death, spawn order, render id).
- `src/sim/tick.ts` - shared tick-rate constants and tick-to-ms conversion.
- `src/sim/math.ts` - deterministic geometry helpers.
- `src/sim/systems/` - director, chain, collision, damage, and extracted world
  phases (player, progress, projectile, enemy, pickup, wave-break).
- `src/sim/entities/` - enemy movement behavior strategies.
- `src/sim/arena/` - arena geometry, layout data, mutation, and safety checks.
- `src/sim/boss.ts` - data-driven boss runtime.
- `src/sim/loop.ts` - fixed-step accumulator.
- `src/render/` - frame renderer, draw modules, layout, enemy silhouette
  lookup, and render-adjacent helpers.
- `src/audio/` - synthesized sound effects, music, and sim-event mapping.
- `src/ui/` - pointer hitboxes, title-screen state, layout, run summary, and
  gamepad mapping.
- `src/storage.ts` - safe browser storage adapter shared by profile and
  telemetry.
- `src/format.ts` - shared run-time formatting.
- `src/telemetry/` - NDJSON telemetry and run IDs.
- `src/data/` - tuning and content JSON, compiled typed content
  (`content.ts`), content types (`types.ts`), and content-contract validators
  under `src/data/validate/`.
- `tests/unit/` - pure helpers, architecture guardrails, and UI mapping tests.
- `tests/sim/` - deterministic simulation, replay fixtures, and content-contract
  tests.
- `tests/browser/` - production bundle smoke tests.
- `tests/e2e/` - feel and integration invariants.
- `tools/` - replay, soak, balance, performance, and reporting scripts.

Do not edit `node_modules/` or generated `dist/` output. `dist/` is ignored by
Git.

## Deterministic Simulation Rules

- Call `world.step()` only from the fixed-step game loop. Never step the world
  directly from a DOM/input event handler.
- Queue one-shot player intents and consume them on simulation ticks.
- All simulation behavior must be deterministic for the same seed and inputs.
- Do not use `Math.random`, `Date.now`, or `performance.now` inside `src/sim/`.
  Use the seeded RNG in `src/sim/rng.ts`.
- When iterating mutable entity arrays, handle splices safely by decrementing
  the loop index when an entry is removed.
- Read current state immediately before using it; stale references after
  splices are a known source of crashes.
- Preserve numeric behavior carefully. Floating point changes can alter replay
  hashes and balance.

## Current Gameplay Architecture

- The game opens on a title screen. Simulation stays paused until the player
  starts with Enter/Space, pointer input, or controller A/Start.
- The title screen selects Easy, Normal, or Hard before a run starts. Starting
  a run recreates the world with that difficulty; `performRestart` keeps the
  current run's difficulty, while returning to the title allows a new choice.
- `P`/`Escape` and controller Start toggle a presentation-level pause. Pausing
  never calls `world.step`; it freezes simulation, particles, and music,
  clears held inputs, and resets the fixed-step loop clock so resuming cannot
  replay elapsed wall-clock time. Window blur and tab hide auto-pause.
- Victory/defeat overlays use `createRunSummary` from `src/ui/run-summary.ts`
  for score, time, kills, best chain, bosses, difficulty, and final axis
  levels. `Enter`/click returns to the title; `R`/controller Start retries.
- Fullscreen (`F`) uses the root element and the fullscreen CSS canvas sizing
  rules in `src/style.css`.
- Gamepad right-stick aiming auto-fires. Controller A is confirm/UI input.
- Surge dashes along the aim direction, grants temporary invulnerability, and
  damages enemies along the path.
- Shields are spent as blocking charges before health: each Shields level
  grants one charge and 25 max HP. A blocked hit resets the chain and starts
  the normal short invulnerability window, so one burst cannot drain every
  charge at once. Shield absorption emits `shield_absorbed`.
- Enemy and boss projectiles that pass outside the collision hull but inside
  `player.radius + projectile.radius + GRAZE_MARGIN_PX` produce one `graze`
  per projectile when the player is vulnerable. A graze grants 1 XP and
  subtracts `GRAZE_SURGE_REFUND_MS` (90 ms) from Surge cooldown, floored at
  zero. `WorldState.grazeCount` feeds the HUD and run recap.
- Enemy waves spawn inside the active arena after a visible 600 ms warning. The
  warning suppresses movement and contact damage. Spawn points are distributed
  with deterministic farthest-point sampling.
- Each standard wave is split into three mini-waves. Clearing the current
  mini-wave queues the next group after a 300 ms beat; only clearing the final
  mini-wave starts the normal inter-wave break. Mini-wave state is kept in
  `WorldState` so replay hashes remain deterministic.
- Progression uses five fixed axes: Speed, Shields, Missiles, Blaster, and
  Surge. Axis costs scale by level and are ordered Speed (cheapest) through
  Surge (most expensive).
- Axis upgrades are shown in a compact bottom bar and do not pause the
  simulation. Controller A immediately buys the selected axis.
- Power-up pickups are separate from XP tokens: the first kill drops a Missile
  power-up, every fourth kill drops another deterministic type, and collecting
  one levels the matching axis for free (Repair restores HP).
- The boss does not appear immediately. A cue at the boss spawn point, a HUD
  countdown, and a `boss_warning` sim event announce the arrival; the default
  warning interval is five seconds and is test-overridable via
  `WorldOptions.bossWarningMs`.
- Clearing a non-boss wave starts a 4.5-second `waveBreakMs` intermission before
  the next encounter. It is test-overridable via `WorldOptions.waveBreakMs`.
- Missile volley count is one-for-one with the Missiles axis level via
  `missileVolleySize(level)`. Extra missiles target the nearest distinct enemies
  where available and use deterministic angular spread when targets overlap.
- Music uses `musicStepForTick(tick, bossActive, wave)` to vary wave bass loops,
  arpeggios, and percussion by wave number, and to switch to a distinct boss
  progression and lead phrase during the Warden encounter.
- Presentation-only effects are mapped from sim events through
  `src/render/effects.ts` into the capped `ParticlePool`; keep burst generation
  deterministic and renderer-code out of `src/sim/`.
- The old card/deck system is shelved. Do not reintroduce card offers without an
  explicit product request.

## Testing Expectations

- Bug fixes should include a regression test that fails before the fix.
- Pure logic belongs in unit tests. Deterministic world behavior belongs in
  `tests/sim/`.
- Keep test fixtures typed against exported interfaces when possible.
- For UI-only behavior, add a pure helper test if practical. Otherwise verify
  the live app in a browser.
- Canvas is fixed at 1280x720; HUD and axis-bar hitboxes must match their
  rendered coordinates.
- After gameplay changes, run `bun run verify`, not only `bun run test`.
- After UI, input, or presentation changes, run `bun run build && bun run
  test:browser`. CI runs the same Playwright smoke test against the production
  bundle.

## Browser Verification

For visual or input-flow changes, run the dev server and check the live canvas.
Headless Chrome can be used for screenshots and DevTools evaluation. The app
exposes `window.__cinderDebug` with `world`, `runtime`, `mouse`, and `audio` when
loaded with `?debug`. The automated Playwright smoke test lives in
`tests/browser/smoke.browser.ts`; extend it for new browser-visible features
rather than relying only on manual checks.

Check at minimum:

- The title screen appears and starts correctly.
- HUD and bottom axis bar are readable and inside the canvas.
- Keyboard and controller input still work.
- No console errors occur.

## Change Checklist

1. Read the relevant source and tests first.
2. Reproduce the bug or establish the current behavior.
3. Make the smallest coherent change that solves the request.
4. Add or update regression coverage.
5. Run focused tests while iterating.
6. Run `bun run verify` before submitting; add `bun run build && bun run
   test:browser` for browser-visible changes.
7. Update `README.md`, `CHANGELOG.md`, or data files when behavior or controls
   change.
8. Check `git status` and `git diff --check`; avoid unrelated edits.

## Release Workflow

Releases use semantic-ish versioning and annotated Git tags. For a release:

1. Update `package.json` and `CHANGELOG.md`.
2. Regenerate `docs/BUILD_REPORT.md` with `bun run report:build`.
3. Run `bun run verify` and `bun run release:check vX.Y.Z`.
4. Commit as `chore(release): vX.Y.Z`.
5. Create an annotated tag: `git tag -a vX.Y.Z -m "Cinder vX.Y.Z - ..."`.
6. Push the branch and tag.
7. Confirm the tag's CI run passes every gate. CI verifies that the tag matches
   `package.json` and `CHANGELOG.md`, publishes the Docker image, then creates
   the GitHub release from the matching changelog section. Do not create a
   duplicate release manually; fix a failed gate and rerun the workflow instead.

## Communication

Report what changed, what was verified, and any remaining caveats. Do not claim a
browser or gameplay check was performed unless it actually was.
