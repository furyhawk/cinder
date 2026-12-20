# Changelog

All notable changes to Cinder are documented here.

## [0.13.0] - 2026-12-20

### Fixed

- Fixed directional enemy silhouettes (drone, runner, charger, turret, and
  lancer) that received the simulation tick as their rotation argument and
  therefore spun wildly instead of facing the player.

### Changed

- Every mini-wave now includes an additional swarm of common enemies (drones,
  runners, orbiters, chargers, and weavers) on top of the threat-budget group.
  The swarm grows with wave depth, is scaled by difficulty, and is driven by a
  new `common` flag in the enemy data.

## [0.12.0] - 2026-12-20

### Added

- Added a local profile (`cinder.profile.v1` in browser storage) that records
  per-difficulty best score, furthest stage, and fastest victory; the last
  selected difficulty; reduced-motion and sound settings; and seen coaching
  hints. Unknown future profile versions are quarantined to
  `cinder.profile.v1.backup` and reset safely, and profile writes are flushed
  outside the fixed-step loop.
- Added best-run lines to the title screen and a `NEW RECORD` marker plus the
  profile best line on the victory/defeat recap.
- Added one-time, non-pausing first-run coaching tips covering controls, axis
  leveling, Surge invulnerability/cooldown refunds, graze rewards, shield
  absorption, and arena shifts.
- Added a compiled, validated content boundary (`src/data/content.ts`) that
  checks field types, ranges, enum membership, uniqueness, stage boss/enemy
  references, and boss waves for every authored data family.
- Added an enemy archetype registry (`src/sim/enemy-archetypes.ts`) and
  authored movement, spawn-order, attack range/radius, and splitter on-death
  data so enemy behavior, rendering, and director priority come from one
  registry.
- Added a discriminated `SimEvent` union (`src/sim/events.ts`), a pure
  `feedbackForSimEvent` presentation catalog, replay hash fixture tests, and
  architecture import-cycle/boundary tests.

### Changed

- Reduced-motion and sound toggles now persist across reloads, and the title
  screen restores the last selected difficulty.
- Added `AudioEngine.setMuted` so a saved mute preference can be applied without
  toggling audio state.
- Split the presentation and session shell: `src/main.ts` is now a thin
  composition root, rendering lives under `src/render/` (arena, gameplay, HUD,
  screen overlays, enemy silhouettes, and frame orchestration), and the game
  loop/session live in `GameApp` with input in `src/app/game-input.ts`.
- Extracted player, progress, projectile, enemy, pickup, and wave-break phases
  from `createWorld` into independently testable systems under
  `src/sim/systems/`.
- Moved profile ownership to `src/profile/`, shared formatting to
  `src/format.ts`, pointer layout constants to `src/ui/layout.ts`, and shared
  contracts/timing/math into `src/sim/contracts.ts`, `src/sim/tick.ts`, and
  `src/sim/math.ts`.
- Removed the shelved card/deck compatibility contract and state (`setDeck`,
  `cardEffects`, `cardsOwned`, `pendingUpgrades`, `reviveUsed`, and unused card
  events/sounds).
- Replaced hard-coded tick divisions with shared tick-duration helpers.

### Fixed

- Fixed arena mutation timing by reading the authored
  `arenaMutationTelegraphMs` tuning key (the previous mismatched key left the
  default telegraph duration undefined so normal runs never shifted layouts).

## [0.11.0] - 2026-12-14

### Added

- Made the Shields axis functional: each level now adds a charge that absorbs
  one projectile or contact hit before HP is reduced, with shield-break audio,
  particles, screen feedback, a player bubble, and an `SHD` HUD readout.
- Added a graze mechanic: near-miss enemy and boss shots grant 1 XP and refund
  90 ms of Surge cooldown once per projectile while vulnerable, with a HUD
  counter, run-recap stat, sound, particles, and an expanding player pulse.
- Added a dynamic aim reticle and arena cursor treatment, an invulnerability
  halo, distinct vector silhouettes for every core enemy archetype,
  damaged-only enemy health bars, and distinct boss-projectile coloring.
- Added a title-screen difficulty selector for Easy, Normal, and Hard runs,
  with keyboard, D-pad, and clickable-pill controls; the chosen tier now
  applies to newly started runs and Hard uses the Generation 2 Warden.
- Added pause/resume (`P`, `Escape`, controller `Start`, or click) with a
  frozen-simulation pause panel showing the current run's stage, score, time,
  kills, and display controls. Games auto-pause on window blur or tab hide.
- Added a detailed victory/defeat run recap with score, time, kills, best
  chain, bosses defeated, difficulty, final axis build, retry, and
  return-to-title actions.
- Added fullscreen support (`F`) with a fit-to-display 16:9 canvas treatment.
- Added parallel CI gates for lint/typecheck, tests, deterministic replay, soak,
  restart latency, production build, Playwright browser smoke, and Docker
  container smoke, with one aggregate `Verify` check.
- Added a production-bundle Playwright smoke test covering title-screen pause,
  Enter-to-start, simulation progress, and console/HTTP failures.
- Added a container smoke test for the served app, build metadata, asset
  caching, and security headers.

### Changed

- Raised the health of all standard (non-boss) enemy archetypes by 25% for a
  tougher Normal-difficulty baseline; boss health is unchanged.
- Migrated linting to ESLint's flat config (`eslint.config.js`), updated the
  Vitest config import for Vite 8, and kept TypeScript on the
  typescript-eslint-supported 6.0 release.
- Pausing resets the fixed-step loop clock and clears held movement/aim/Surge
  input, preventing a catch-up burst or stuck input after a pause.
- The title screen now advertises difficulty and utility shortcuts, and the
  browser smoke test covers difficulty selection, pause/resume, focus-loss
  auto-pause, and returning to the title for a fresh run.
- CI now uses the Bun version pinned in `package.json`, caches tool downloads,
  cancels superseded pull-request runs, and applies per-job timeouts and
  read-only permissions by default.
- Docker builds on every push and pull request; only `v*` tags publish to Docker
  Hub after a version/changelog preflight. Published images embed commit and CI
  run metadata, include provenance and SBOM attestations, and the GitHub Release
  is generated automatically from the matching `CHANGELOG.md` section.
- Added Dependabot version update groups for GitHub Actions and Bun packages.

### Verification

- `bun run verify`, the Playwright browser smoke test, and the release-check
  unit tests pass locally.

## [0.10.0] - 2026-12-14

### Added

- Implemented the Spinner's authored eight-projectile ring burst.
- Added non-core exposed weak-point modules for every boss attack pattern and
  wired projectile collisions to exposed module circles, with armoured core
  hits routed explicitly.
- Wired authored difficulty, enemy, upgrade, wave, tuning, and boss data from
  `src/data/` into the runtime, including difficulty-scaled enemy stats,
  projectile speeds, spawn budgets/cadence, boss health, and telegraph timing.
- Added per-run telemetry retention with local-only NDJSON flushing to
  `localStorage` (`cinder.telemetry.lastRun`) and console summaries.
- Added regression coverage for difficulty tiers, projectile-expiry hits,
  charger movement/contact, spinner attacks, natural five-wave progression,
  boss exposure coverage, boss module routing, upgrade validation, deck
  idempotence, and telemetry retention.
- Enforced the soak tool's `--entities` target with deterministic load seeding
  and a peak-load assertion.

### Changed

- Stage one now plays all five authored waves before the Warden announcement;
  `stageWave` reflects the active wave and `wave_start` telemetry uses active
  wave IDs.
- Charger acceleration is applied once per tick, and enemy contact and ranged
  attack decisions use post-movement distances.
- Boss health scales from difficulty data and hard runs retain the Generation 2
  Warden; arena and boss warning telegraphs scale with difficulty.
- Upgrade purchases and restarts are queued from DOM/gamepad handlers and
  consumed inside fixed simulation steps. Repeated keydown events are ignored
  for one-shot actions, and pointer/capture focus loss clears held inputs.
- Moved the boss health bar into screen space and relocated the build label
  inside the top-left HUD plate to remove overlaps.
- Replaced ineffective determinism globals lint with property-level restrictions
  for `Math.random`, `Date.now`, and `performance.now`.
- Removed the shelved card content data and unsupported wave modifier and
  `arenaLock` fields; documented remaining standalone helper modules.

### Fixed

- Fixed the projectile hit-on-expiry double-removal infinite loop that could
  hang `world.step()` or delete unrelated projectiles.
- Fixed difficulty scaling so easy enemies no longer receive extra health and
  spawn cadence scales in the intended direction.
- Fixed `applyUpgrade` throwing on unknown axis IDs before validation.
- Made `setDeck` idempotent so repeated calls no longer stack bonuses.
- Preserved nginx security headers in `/build-info.json` and `/assets/`.
- Refreshed README, contract, status, build report, and handoff documentation.

### Verification

- `bun run verify`: lint, typecheck, 49 test files / 161 tests, deterministic
  replay, soak, restart latency, and production build all passing.
- `bun run sim:soak --ticks 20 --entities 900`: requested 900-entity load
  reached (peak 901).
- Headless Chrome smoke check: 1280x720 title canvas, Enter-to-start gameplay,
  advancing simulation state, and no console errors.

## [0.9.0] - 2026-11-16

### Added

- Extended the campaign from two stages to five. Boss clears now advance through
  **SLAG WORKS**, **OBSIDIAN VAULT**, and **CRUCIBLE SPIRE**, with victory
  awarded only after the Cinder Sovereign falls.
- Added three fairness-validated boss data files: **Slagmaw**, **Obsidian
  Seraph**, and **Cinder Sovereign**, each with five patterns and exposed weak
  points.
- Added six stage-exclusive enemy archetypes: Brute and Archer in stage three,
  Shade and Prism in stage four, and Marauder and Voidling in stage five. The
  director prioritises each stage's new specialists while preserving the older
  roster.
- Added distinct enemy silhouettes, colors, movement behavior, and ranged attack
  patterns for every new archetype.

### Verification

- `bun run verify`: lint, typecheck, 144 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.8.0] - 2026-11-15

### Added

- Added three Forge Core enemy archetypes for stage two: the aimed-burst
  **Sentinel**, the ranged **Mortar**, and the heavy **Juggernaut**. Stage enemy
  pools are authored in `src/data/stages.json`, and the spawn director only
  fields archetypes allowed by the active stage.
- Added a second campaign stage with a five-wave lead-in and a distinct
  Forgeheart boss encounter. Defeating the first Warden now transitions into
  stage two instead of ending the run; victory is awarded only after both
  bosses are defeated.
- Added stage-aware HUD labels, a stage-transition countdown, dynamic boss
  names, `stage_clear` / `stage_transition` simulation events, and stage-aware
  telemetry for boss kills.
- Added `src/data/stages.json` and `src/data/boss.forgeheart.json`, including
  fairness-validated patterns and exposed weak-point modules.

### Changed

- Stage one retains the existing difficulty-based Warden generation selection;
  stage two always fields the dedicated Generation 2 Forgeheart encounter.

### Verification

- `bun run verify`: lint, typecheck, 135 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.7.0] - 2026-11-14

### Added

- Standard waves are now composed of three sequential mini-waves. Clearing a
  group queues the next with a short inter-group beat, and the full wave clears
  only after the final group is defeated.
- Added a HUD indicator for mini-wave progress and inter-group countdowns,
  along with `mini_wave` simulation events and an audio cue for later groups.

### Changed

- The spawn director now reserves enough threat for each mini-wave to contain
  multiple enemies, keeping groups readable instead of collapsing into a single
  expensive enemy.
- Increased Warden core and module health by 10x across both generations for a
  substantially longer boss encounter.

### Verification

- `bun run verify`: lint, typecheck, 128 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.6.0] - 2026-11-14

### Added

- Added a GitHub Actions Docker Hub publish stage that runs after the full
  verification job succeeds on `main` or `v*` tags, using cached Buildx layer
  builds and branch, SHA, semantic-version, and `latest` image tags.
- Added a shared neon vector CRT theme with cyan, purple, pink, and amber
  accents over a dark phosphor arena, including layered background gradients,
  dual-density vector grids, glowing layout outlines, and a polished title
  screen and HUD treatment.
- Added cached CRT scanline and vignette overlays plus restrained chromatic UI
  highlighting while preserving the gameplay frame budget.

### Changed

- Refreshed arena, HUD, title, particle, projectile, enemy, power-up, and boss
  presentation to use the shared theme palette consistently.

### Fixed

- The status panel and `PRESS R TO RESTART` prompt now appear only after a
  victory or defeat instead of remaining visible during normal play.
- Telemetry now records `player_death` only when a player-hit event is lethal,
  instead of treating every damage event as a death.

### Verification

- `bun run verify`: lint, typecheck, 122 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.5.0] - 2026-11-14

### Added

- Arena power-up pickups, including a guaranteed first-kill Missile drop and
  deterministic drops every fourth kill for Speed, Shields, Blaster, Surge, and
  Repair. Pickups level the matching fixed axis for free or restore health,
  magnetize toward the player, and expire after a short lifetime.
- Distinct diamond rendering for power-ups and a triangular missile projectile
  presentation.
- A five-second WARDEN INCOMING boss announcement with arena-space warning
  rings, a HUD countdown, and a progress bar. The boss now spawns only after the
  warning timer expires.
- A 4.5-second inter-wave breathing break with a `WAVE CLEAR · NEXT IN` HUD
  countdown and progress bar. The next wave now waits for the break to expire
  instead of starting as soon as the arena is clear.
- Higher Missiles axis levels now fire additional auto-targeting missiles per
  volley. Each level adds one missile, spreads the volley deterministically
  across nearby targets, and preserves the existing damage-per-missile value.
- Procedural music now varies by wave and boss encounter: wave numbers rotate
  bass progressions and add higher arpeggio layers, while boss music uses a
  separate driving bass cycle and lead phrasing.
- Comprehensive event-driven sound and visual effects: dedicated missile volley,
  power-up, wave transition, and boss-warning sounds; pooled particle bursts
  for combat, pickups, Surge, bosses, and arena mutations; plus camera trauma,
  damage/power-up flashes, and a low-health vignette.

### Changed

- Power-ups and XP pickups now share the same deterministic arena relocation
  and collection safety rules.
- Boss arrival is delayed by a configurable warning interval (`5000ms` by
  default), and the active warning blocks the normal wave-advance path.

### Verification

- `bun run verify`: lint, typecheck, 119 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.4.0] - 2026-11-14

### Added

- Fixed-axis progression with Speed, Shields, Missiles, Blaster, and Surge.
  XP banks directly into the selected axis and each level costs more XP, ordered
  from Speed (cheapest) to Surge (most expensive).
- Missiles axis with an auto-firing secondary projectile that targets the
  nearest active enemy or boss.
- Production Docker deployment with a multi-stage Bun/Nginx build,
  `docker-compose.yml`, health checks, and hardened static-file serving.
- Root-level `agent.md` workflow guide for future contributors and coding
  agents.

### Changed

- Enemy waves now spawn directly inside the active arena with a visible warning
  ring and a short delay before the enemies can move, attack, or deal contact
  damage.
- The card/deck progression system is shelved for now.
- Axis upgrades live in a compact bottom-of-screen bar and no longer pause the
  simulation. Controller `A` immediately levels the selected axis.

### Fixed

- Wave spawn points are now distributed across the arena instead of consuming
  adjacent candidate cells in a single corner.

### Verification

- `bun run verify`: lint, typecheck, 94 tests, deterministic replay, soak,
  restart latency, and production build all passing.

## [0.3.0] - 2026-11-14

### Added

- Title screen with game branding, control guidance, and start prompts before
  gameplay or simulation begins.
- Build metadata injection (version, Git commit, CI run number, build time) in
  the HUD and telemetry.
- Production build emits `dist/build-info.json`; CI publishes a build summary
  and uploads the versioned production artifact.

### Changed

- Controller aiming now fires automatically from the right stick; the right
  trigger and controller `A` are no longer fire inputs.
- Surge now dashes the player forward by its configured distance, grants a
  temporary invincible shield, and damages enemies along the dash path.

### Fixed

- Surge movement is resolved against arena boundaries so the dash cannot leave
  the safe play area.
- Title-screen integration now keeps the simulation paused until the player
  starts a run.

## [0.2.0] - 2026-11-14

### Added

- Synthesized Web Audio sound effects for firing, hits, enemy deaths, Surge,
  pickups, boss phase/pattern/module events, arena mutations, upgrades, menus,
  victory/defeat, and restart.
- `N` mute toggle and an audio status indicator in the HUD.
- Procedural 120 BPM background music synchronized to the 60 Hz simulation
  tick, with kick, snare, hi-hat, bass, and an added boss lead layer. Music
  pauses and resumes with simulation decision points.

## [0.1.0] - 2026-11-14

First playable vertical slice.

### Added

- Deterministic 60 Hz simulation with replay hashing, seeded RNG streams, and
  headless soak/performance tooling.
- Twin-stick keyboard/mouse controls plus standard-mapping gamepad support:
  left-stick/D-pad movement, right-stick aim, trigger/`A` fire, `B`/bumper
  Surge, D-pad upgrade selection with `A` confirm, and `Start` restart.
- Player movement, primary fire, Surge dash with i-frames and cooldown refund,
  input buffering, camera shake, hit-stop, and reduced-motion mode.
- Ten enemy archetypes: drone, runner, orbiter, charger, turret, spinner,
  splitter, lancer, weaver, and bomber. Weaver adds zig-zag pursuit; bomber adds
  an armoured radial burst.
- Threat-budget wave director, Foundry wave pacing, and eight enemy behavior
  classes with silhouette/readability invariants.
- Mutating arena with three layouts, three-cue telegraphs, safe-layout gating,
  and deterministic entity relocation.
- Data-driven Warden boss runtime with five patterns, exposed-module weak
  points, core armour, event streams, Generation 2 hard-mode scaling, and a
  fairness validator.
- XP upgrade offers, two eight-card decks, card runtime hooks, chain multipliers,
  deterministic card application, and a paused upgrade-selection flow.
- Telemetry session framework, difficulty tiers, restart-latency measurement,
  and generated build reports.
- Player-facing README and unit/simulation/e2e coverage for core invariants.

### Fixed

- Off-screen enemy spawns now move through an entry phase into arena-safe
  positions instead of freezing behind the wall.
- Projectile lifetime is measured in milliseconds, allowing ranged combat
  across the arena instead of expiring after roughly 75 px.
- Aim is calculated from the player's current position rather than the fixed
  canvas center.
- Upgrade selection closes immediately and spends the full XP threshold;
  simulation pauses while the upgrade overlay is open.
- LAN/dev-server startup no longer depends on secure-context-only
  `crypto.randomUUID`.

### Verification

- `bun run verify`: lint, typecheck, 72 tests, deterministic replay, soak,
  restart latency, and production build all passing.

[0.1.0]: https://github.com/furyhawk/cinder/releases/tag/v0.1.0
[0.2.0]: https://github.com/furyhawk/cinder/releases/tag/v0.2.0
[0.3.0]: https://github.com/furyhawk/cinder/releases/tag/v0.3.0
[0.4.0]: https://github.com/furyhawk/cinder/releases/tag/v0.4.0
[0.5.0]: https://github.com/furyhawk/cinder/releases/tag/v0.5.0
[0.6.0]: https://github.com/furyhawk/cinder/releases/tag/v0.6.0
[0.7.0]: https://github.com/furyhawk/cinder/releases/tag/v0.7.0
[0.8.0]: https://github.com/furyhawk/cinder/releases/tag/v0.8.0
[0.10.0]: https://github.com/furyhawk/cinder/releases/tag/v0.10.0
[0.9.0]: https://github.com/furyhawk/cinder/releases/tag/v0.9.0
