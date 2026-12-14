# Cinder Code Review

Reviewed on 2026-12-14. This document records the review findings and an action
plan for follow-up work.

## Baseline verification

- `bun run typecheck` — passed
- `bun run lint` — passed
- `bun run test` — 47 files / 144 tests passed

Not run during the review: full `bun run verify` and a live browser session.
Targeted simulation probes were used to confirm the issues marked **Confirmed**.

## Summary

The architecture is generally strong: the simulation is renderer-free, fixed-step
and seeded, boss/content data is mostly authored cleanly, and simulation/unit
coverage is broad and fast. The highest-risk issues are a reproducible
simulation hang in projectile collision handling, broken difficulty scaling,
campaign wave off-by-one behaviour, duplicate charger movement, and ineffective
determinism/validation guardrails.

## Findings and action plan

### P0 — Critical

- [x] **Fix projectile hit-on-expiry infinite loop** — **Confirmed**
  - Location: [src/sim/world.ts](../src/sim/world.ts:1716), [src/sim/world.ts](../src/sim/world.ts:1779)
  - Issue: When a player projectile hits an enemy it splices itself and decrements
    `index` but does not `continue`. If `projectile.life <= 0` on the same tick,
    the expiry block splices again. At index `0` this drives `index` negative and
    the `if (!projectile)` recovery loops forever; at higher indices it deletes
    an unrelated earlier projectile.
  - Evidence: A projectile with `life = 10` hitting an enemy freezes `world.step()`.
  - Action: Skip the expiry check after a hit (mirror the boss-hit branch with
    `continue`/a removal flag), or restructure removal so each projectile is
    removed exactly once.
  - Test: Add a regression test with a short-lived projectile hitting an enemy on
    its expiry tick.

### P1 — High

- [x] **Fix difficulty scaling and wire `difficulty.json`**
  - Location: [src/sim/world.ts](../src/sim/world.ts:395), [src/sim/world.ts](../src/sim/world.ts:506), [src/sim/world.ts](../src/sim/world.ts:635), [src/sim/world.ts](../src/sim/world.ts:1509), [src/data/difficulty.json](../src/data/difficulty.json)
  - Issue: `hp` is applied to both player and enemy HP (easy enemies get 1.1x HP).
    `spawnRate` is divided into the spawn interval, so easy and hard spawn faster
    than normal. Authored `difficulty.json` multipliers are unused.
  - Action: Separate player/enemy modifiers, make spawn rate direction explicit,
    and source difficulty values from `difficulty.json` (or remove the unused
    file).
  - Test: Add easy/normal/hard assertions for player HP, enemy HP, speed, spawn
    cadence and boss scaling.

- [x] **Resolve stage/wave off-by-one and stage 1 missing wave 5**
  - Location: [src/sim/world.ts](../src/sim/world.ts:1549), [src/sim/world.ts](../src/sim/world.ts:1556), [src/main.ts](../src/main.ts:1133), [src/main.ts](../src/main.ts:1569)
  - Issue: `state.stageWave` is incremented after `beginWave`, so the HUD shows
    `W2/5` during the first wave and `W6/5` during the last wave of stages 2–5.
    The `legacyStageOneBossReady` check starts the stage-1 boss after wave 4
    because `state.wave` has already advanced to `5`. Natural progression plays
    only waves 1–4 in stage 1, contradicting the five-wave definition and README.
  - Evidence: Natural trace produced stage 1 `activeWave` 1–4 then boss warning;
    stage 2 `activeWave` 6–10 with `stageWave` 2–6.
  - Action: Decide whether stage 1 must have five waves (remove/adjust the legacy
    condition and update tests that force `state.wave = 5`) or document four
    waves; make `stageWave` represent the active wave.
  - Related: `wave_start` telemetry in [src/main.ts](../src/main.ts:1569) emits
    `wave_02` for the first wave and may emit a stage-jump wave event at boss
    death.

- [x] **Remove duplicate charger movement and use post-movement distances**
  - Location: [src/sim/entities/enemy.ts](../src/sim/entities/enemy.ts:37), [src/sim/world.ts](../src/sim/world.ts:2031)
  - Issue: The behaviour step already returns `speed * 1.5` for chargers; the
    extra block adds another `speed * 1.5 * dt` after arena resolution. Verified
    5.00 px/tick at speed 100 inside 220 px versus 2.50 px expected. The second
    move can bypass wall resolution. Contact checks and several firing checks use
    pre-movement `distance`/`dx`/`dy`.
  - Action: Remove the extra charger block or move intended acceleration into the
    behaviour step before collision. Recompute distances after movement for
    contact and firing decisions.
  - Test: Assert charger displacement at close range and arena containment.

- [x] **Make boss weak-point validation meaningful and clarify module hit routing**
  - Location: [src/data/validate/bossArc.ts](../src/data/validate/bossArc.ts:75), [src/sim/boss.ts](../src/sim/boss.ts:365), [src/sim/world.ts](../src/sim/world.ts:1648)
  - Issue: `validateModuleTargetability` treats modules with no
    `exposesDuringPattern` as always targetable. Every boss includes a `core`
    module with no exposure pattern, so the check always passes despite real
    exposure gaps. It also validates static durations rather than the runtime
    telegraph/active/vulnerable cycle. `damageBossRuntime` picks the nearest
    exposed module using `impactX/impactY`, but world collision only tests the
    boss core circle, so module offsets/radii are effectively decorative.
  - Action: Validate only non-core modules that are actually exposed during real
    runtime windows; simulate/loop the runtime timeline. Either implement
    module-level collision or document intentional core-hit routing.
  - Test: Add a fixture with no valid exposed module and assert validation fails;
    test actual runtime exposure coverage.

- [x] **Implement spinner attack or remove unsupported content**
  - Location: [src/sim/world.ts](../src/sim/world.ts:406), [src/data/enemies.json](../src/data/enemies.json), [README.md](../README.md)
  - Issue: `spinner` has `fireRate: 1.6` and an authored `ring8` attack, and the
    README describes a ring-burst enemy, but the enemy update loop has no spinner
    firing branch.
  - Action: Implement the ring burst or remove the data/README claim. Also reconcile
    `enemies.json` stats with the hardcoded `enemyDefinitions` table (drone HP 12
    vs 18, runner HP 10 vs 15, multiple speed differences).
  - Test: Extend ranged-attack coverage to include spinner.

- [x] **Fix determinism lint and eliminate out-of-band simulation mutations**
  - Location: [eslint.config.js](../eslint.config.js:33), [src/sim/metrics/restart-latency.ts](../src/sim/metrics/restart-latency.ts:22), [src/main.ts](../src/main.ts:1593), [src/main.ts](../src/main.ts:1689)
  - Issue: `no-restricted-globals` with dotted names does not match member
    expressions; a `src/sim` probe using `Math.random()`, `Date.now()` and
    `performance.now()` passed lint. `restart-latency.ts` uses `performance.now()`
    inside `src/sim`. `main.ts` calls `world.applyUpgrade()` and
    `world.restart()` directly from DOM/gamepad handlers, contrary to the
    repository rule to queue one-shot intents and consume them on simulation ticks.
  - Action: Replace the lint rule with `no-restricted-properties` /
    `no-restricted-syntax` selectors (and document an exception for `src/sim/metrics`
    if needed). Queue upgrade and restart intents and apply them inside the
    fixed-step loop.

### P2 — Medium

- [x] **Fix `applyUpgrade` validation order**
  - Location: [src/sim/world.ts](../src/sim/world.ts:1268)
  - Issue: `upgradeAxisCost(id, state.axisLevels[id])` runs before
    `UPGRADE_AXES.includes(id)`. Invalid ids throw instead of returning.
  - Action: Check membership first; add negative test.

- [x] **Make `setDeck` idempotent or remove dead deck/card state**
  - Location: [src/sim/world.ts](../src/sim/world.ts:2208)
  - Issue: Every call stacks `+20 maxHp` + full heal or `+1.5 shotRate`. Deck,
    `cardsOwned`, `pendingUpgrades`, `cardEffects` and `upgrade_offered` /
    `card_offered` events are otherwise unused by the live game.
  - Action: Guard once-only application or remove shelved card/deck remnants, and
    decide whether to keep card effect hooks.

- [x] **Close telemetry loop and fix telemetry retention**
  - Location: [src/telemetry/index.ts](../src/telemetry/index.ts)
  - Issue: `exportNdjson()` is only called in tests; the live game logs only a
    summary count at run end. The single session accumulates records across
    restarts and `startedAt` is page-load time.
  - Action: Flush/export telemetry to the intended sink, or clear records per run
    and document the local-only behavior. Align `wave_start` IDs with the fixed
    wave numbering.

- [x] **Reduce data/runtime drift**
  - Locations: [src/sim/systems/damage.ts](../src/sim/systems/damage.ts),
    [src/sim/systems/collision.ts](../src/sim/systems/collision.ts),
    [src/data/tuning.json](../src/data/tuning.json),
    [src/data/upgrades.json](../src/data/upgrades.json),
    [src/data/waves.foundry.json](../src/data/waves.foundry.json),
    [src/data/cards.json](../src/data/cards.json), [assets/manifest.json](../assets/manifest.json)
  - Issue: Damage/collision modules are tested but unused by `world.ts`; tuning,
    upgrades, wave modifiers/rest durations, cards, `arenaLock`, and manifest
    assets are not consumed at runtime. This conflicts with the README's
    "authored in `src/data/`" claim and risks silent drift.
  - Action: Either wire data into runtime or remove/archive dead modules/files and
    update docs. If damage/collision are wired later, note `damage()` sets
    `invulnerableTicks = 1` and nothing decrements it.

- [x] **Fix soak tool `--entities` handling**
  - Location: [tools/soak.ts](../tools/soak.ts:44)
  - Issue: `entities` is parsed into config but never used by `runSoak`; `perf:soak
    --entities 900` does not actually create/stress 900 entities.
  - Action: Use the configured entity target (seed entities or assert peak load),
    and add a smoke assertion that the requested load is reached.

- [x] **Handle keyboard auto-repeat and lost pointer focus**
  - Location: [src/main.ts](../src/main.ts:1648), [src/main.ts](../src/main.ts:1672), [src/main.ts](../src/main.ts:1720)
  - Issue: `handleKey` does not check `event.repeat`, so holding Enter/1–5 can buy
    multiple upgrades, holding Q/E cycles selection, and holding R restarts
    repeatedly. `mouse.down` can remain true if pointerup is missed (window blur).
  - Action: Ignore repeat events for one-shot actions; reset `mouse.down` on
    blur/pointercancel. Consider whether title pointerdown should also start firing.

- [x] **Fix HUD overlaps and camera-space boss bar**
  - Location: [src/main.ts](../src/main.ts:1012), [src/main.ts](../src/main.ts:1211), [src/ui/pointer.ts](../src/ui/pointer.ts)
  - Issue: Build label at `(1220, 690)` overlaps the fifth axis card
    (`x=1020..1228`, `y=658..706`). The boss health bar is drawn inside the
    camera-translated world and overlaps the top-left HUD panel (`x=52..442`,
    `y=10..108`) that is drawn afterward.
  - Action: Move the build label (and/or shrink cards), draw HUD in screen space
    after restoring the camera transform, and avoid overlapping panels.

- [x] **Preserve nginx security headers in nested locations**
  - Location: [nginx.conf](../nginx.conf)
  - Issue: `add_header` in `/assets/` and `/build-info.json` replaces inherited
    server-level `add_header` directives, dropping security headers for those
    locations.
  - Action: Repeat the security headers in those blocks or hoist them using a
    snippet/`include`.

- [x] **Add missing regression and browser coverage; refresh stale docs**
  - Tests: natural campaign wave/HUD progression, difficulty tiers, spinner
    behavior, projectile-expiry hit, real browser E2E (`tests/e2e/feel.spec.ts`
    is currently pure simulation).
  - Docs: [docs/CONTRACT.md](./CONTRACT.md), [status.json](../status.json),
    [docs/BUILD_REPORT.md](./BUILD_REPORT.md), and handoff docs still reflect
    older scope/status; README HUD examples (`WAVE 3 · 2/3`) and "five-wave
    block" differ from current output.

## Strengths worth preserving

- Renderer-free deterministic simulation boundary with working import-blocking
  lint for `src/sim`.
- Fixed-step loop, seeded RNG streams, stable state hashing, and replay/soak
  tooling give a solid base for regression testing.
- Event-driven audio/particle/camera presentation and synthesized audio require no
  external assets.
- Strong unit/simulation test breadth (144 passing tests) and clean
  Docker/CI/build-metadata setup.

## Suggested execution order

1. Fix and test the projectile infinite-loop bug (P0).
2. Fix charger duplicate movement and contact distance correctness.
3. Fix difficulty scaling and stage/wave progression semantics, updating tests.
4. Fix determinism lint and queue out-of-band intents.
5. Fix boss validation/module routing; implement spinner or align content.
6. Address telemetry/data drift, HUD overlaps, input repeat, soak tool, and docs.
7. Run `bun run verify` and a live browser smoke check before closing the work.

## Execution summary (2026-12-14)

All findings above were addressed:

- Projectile hits now remove the projectile once and skip expiry processing.
- Difficulty values come from `src/data/difficulty.json`; player HP is
  difficulty-independent and enemy/boss HP, movement, projectile speed, spawn
  budget/cadence, and telegraphs scale explicitly.
- Stage progression now plays all five waves in every stage, `stageWave`
  represents the active wave, and `wave_start` telemetry uses active wave IDs.
- Charger duplicate movement is removed; attacks and contact checks use
  post-movement distances.
- Boss validation checks non-core modules against the runtime
  telegraph/active/vulnerable timeline, and every pattern has an exposed
  weak-point module. Projectile collisions route to exposed module circles or
  the armoured core.
- The spinner fires its authored eight-projectile ring. Enemy runtime stats,
  threat costs, upgrades, wave budgets/rests, tuning values, and difficulty
  data are consumed from `src/data/`.
- Determinism lint targets `Math.random`, `Date.now`, and `performance.now`
  member expressions; upgrade/restart intents are queued and consumed on fixed
  simulation steps.
- `applyUpgrade` validates membership first, `setDeck` is idempotent, telemetry
  resets per run and flushes locally, soak load is asserted, HUD overlaps and
  camera-space boss bar are fixed, and nginx nested locations preserve security
  headers.
- Authored data is now consumed at runtime for difficulty, enemies, upgrades,
  waves, tuning, stages, power-ups, and bosses. Unsupported card offers, wave
  modifiers, and `arenaLock` fields were removed; the empty asset manifest and
  standalone damage/collision helpers are documented as intentional.
- Regression coverage was added for every simulation finding; docs and status
  artifacts were refreshed.

Verification: `bun run verify` passed (lint, typecheck, 49 test files / 161
tests, deterministic replay, soak, restart latency, production build), the
900-entity soak smoke passed, and a headless-Chrome smoke check confirmed the
1280x720 title canvas, Enter-to-start gameplay, advancing simulation state, and
zero console errors. Automated real-browser E2E tooling is not installed as a
repository dependency, so that smoke check is not part of `bun run verify`.
