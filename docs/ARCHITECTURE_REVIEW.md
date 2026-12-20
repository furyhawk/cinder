# Cinder Game Architecture Review

Reviewed: 2026-12-20 against `e83abf5` (`feat: add onboarding hints and profile
management`). Methods and lenses: the `game-architect` skill, specifically
macro architecture, principles, project structure, evolution,
requirement-change strategy, action combat, effect/feedback, UI, and
performance optimization.

## Baseline and verdict

`bun run verify` passes: **55 test files / 190 tests**, lint, typecheck,
deterministic replay (2,000 ticks), soak (1,000 ticks, 120-entity target,
134 peak entities), restart latency, and production build. This review adds no
production code and does not claim a new browser/playtest run.

The architecture is a good fit for a small deterministic arcade game. It is a
**modular monolith with a plain serializable runtime state, a procedural domain
kernel, data-driven content, and an event-driven presentation layer**. The
simulation boundary is real: lint rules prevent `src/sim` from importing
rendering, audio, UI, or telemetry, and forbid wall-clock/non-seeded randomness
inside the simulation. Replay hashing and soak tests make that boundary
enforceable rather than aspirational.

Do **not** rewrite this into DDD entities, ECS, or a general event bus. The
single public `WorldState`, one mutable `world.step(input)`, and immutable
content data are valuable for determinism and should stay. The problem is
concentration of responsibilities, not the paradigm.

Overall assessment:

| Area | Assessment |
| --- | --- |
| Determinism and replayability | Strong |
| Core simulation isolation | Strong |
| Test depth and release gates | Strong |
| Content extensibility | Mixed; enemy behaviour is still code-scattered |
| Change isolation inside the domain | At risk; one ~900-line closure owns most rules |
| Presentation/application boundaries | Weak; most UI, input, persistence, and orchestration live in one file |
| Content contract safety | Weak; JSON is asserted into types rather than validated |

The source is 38 files in `src`. `main.ts` is 2,601 lines and
`src/sim/world.ts` is 2,351 lines; together they hold 4,952 source lines.

## Current architecture

```text
DOM / gamepad / pointer / keyboard adapters (src/ui/*)
                         |
                         | InputFrame + queued one-shot intents
                         v
main.ts: session flags, render loop, input, persistence, onboarding, HUD
     |                                      ^
     | world.step(input)                    | direct WorldState reads
     v                                      |
src/sim/world.ts: WorldState + fixed-step domain kernel
     |-- boss runtime, arena mutation, enemy movement, director, powerups
     |-- pure helpers + data JSON
     v
SimEvent[]
     |-- audio/event-map.ts
     |-- render/effects.ts
     |-- telemetry/index.ts
     `-- inline reactions in main.ts (flash, hit-stop, hints, run summary)

localStorage: cinder.telemetry.lastRun, cinder.profile.v1
```

The paradigm mix matches the skill's guidance:

- **Runtime state and rules:** plain data plus procedural systems. This favors
  replay hashing, deterministic ordering, and simple serialization.
- **Content:** JSON configuration for enemy stats, waves, stages, upgrades,
  difficulty, tuning, and boss arcs. This is appropriate data-driven design.
- **Presentation:** semantic simulation events drive audio/effects, while
  rendering reads a snapshot of the world. This keeps feedback optional and
  non-authoritative.
- **Application shell:** `main.ts` is currently the composition root, game
  session controller, input mapper, persistence coordinator, tutorial
  coordinator, HUD renderer, and most of the view layer. It is the main
  boundary that needs refinement.

## Findings

### ARCH-01 [P1] `createWorld` is a 900-line closure that owns nearly all domain rules

Evidence: `createWorld` spans
[world.ts:1428](../src/sim/world.ts#L1428)-[world.ts:2331](../src/sim/world.ts#L2331)
and contains the player update, Surge, firing, missiles, wave spawning, boss
dispatch, projectile collision, shield/graze handling, enemy attacks, pickups,
arena transitions, and run completion. `WorldState` has 14 optional fields
kept for "save/replay compatibility" ([world.ts:288](../src/sim/world.ts#L288)),
which spreads `??` fallbacks and invalid-combination handling throughout the
kernel. There are also two type-only import cycles back into the world hub:
`world.ts -> entities/enemy.ts -> world.ts` and
`world.ts -> systems/director.ts -> world.ts` (both for `EnemyType`).

Why it matters: every gameplay change reopens the same 2,350-line file, and
the ordering between movement, attack resolution, drops, and wave transitions
is implicit in one function body. That is the highest regression and
merge-conflict surface in the project. The deterministic order is valuable;
the readability and isolation cost is avoidable.

Recommended move: keep one `step()` entry point and one mutable `WorldState`,
but extract **pure phase functions** that accept explicit inputs and an output
event buffer. The existing `boss.ts`, `arena/mutate.ts`, `systems/chain.ts`,
and `entities/enemy.ts` show the pattern. Good first slices:

1. projectile advance/collision/damage (includes shield and graze);
2. enemy advance/attack resolution;
3. pickups and power-up collection;
4. wave/boss/stage spawning and transitions.

Avoid an ECS or command-bus rewrite. Keep the orchestrator's phase order
explicit, and preserve hash parity for replay seeds before/after each
extraction. Make canonical state fields required and, only if import
compatibility is still needed, put the migration DTO at a serialization
boundary instead of leaving optional fields in the live domain type.

Acceptance: `createWorld` becomes a short factory/orchestrator; each extracted
phase is independently testable; replay corpus hashes and the existing sim
suite stay unchanged per extraction.

### ARCH-02 [P1] Enemy archetypes are not actually data-driven end to end

Evidence: adding or changing one enemy currently touches at least five
independent registries:

- type/pool fallbacks in [world.ts:113](../src/sim/world.ts#L113)-[world.ts:146](../src/sim/world.ts#L146) and `src/data/stages.json`;
- movement branches in [entities/enemy.ts:24](../src/sim/entities/enemy.ts#L24)-[entities/enemy.ts:179](../src/sim/entities/enemy.ts#L179);
- firing branches in [world.ts:2053](../src/sim/world.ts#L2053)-[world.ts:2170](../src/sim/world.ts#L2170);
- silhouette branches in [main.ts:617](../src/main.ts#L617)-[main.ts:962](../src/main.ts#L962);
- spawn priority in [systems/director.ts:28](../src/sim/systems/director.ts#L28)-[systems/director.ts:48](../src/sim/systems/director.ts#L48).

`main.ts` and `world.ts` contain 32 `enemy.kind ===` branches. Values such as
fire patterns, projectile counts/spreads, and splitter children are therefore
split between JSON and code, while the data is force-cast into types
([world.ts:474](../src/sim/world.ts#L474)). A new enemy can compile after its
stats are added while silently falling back to a circle and no attack logic.

Why it matters: content growth is the most likely future change for this game,
and the current design turns each new archetype into a coordinated edit across
four files. This is the "variant explosion" the game-architect skill warns
against when if/else chains replace orthogonal strategies.

Recommended move: introduce one `EnemyArchetype` registry assembled from
validated data and typed strategy IDs, for example:

```ts
interface EnemyArchetype {
  id: EnemyType;
  stats: EnemyData;
  movement: EnemyMovementId;
  attack: EnemyAttackSpec | null;
  onDeath?: EnemyOnDeathSpec;
  spawnOrder: number;
  render: EnemyRenderId;
}
```

Movement, attack, and death strategies remain ordinary deterministic functions
or small tables. Use exhaustive `Record<EnemyType, ...>` maps where possible.
Splitter children, spread angles, burst counts, and projectile speeds should
be authored in the registry/data rather than repeated as code branches. Keep
render ids in a presentation-side lookup so simulation still does not import
canvas/UI code.

Acceptance: one list/data edit adds an archetype; a content smoke test proves
every enemy has movement, attack/on-death, render, spawn-order, and stage-pool
coverage.

### ARCH-03 [P1] JSON content is trusted through `as unknown as` instead of validated at a loader boundary

Evidence: 16 `as unknown as` assertions convert imported JSON into runtime
types, including stages, upgrades, bosses, difficulty, enemies, waves,
power-ups, and tuning. Examples are
[world.ts:57](../src/sim/world.ts#L57), [world.ts:424](../src/sim/world.ts#L424),
[world.ts:444](../src/sim/world.ts#L444), [world.ts:474](../src/sim/world.ts#L474),
[world.ts:496](../src/sim/world.ts#L496), and
[systems/director.ts:16](../src/sim/systems/director.ts#L16). The existing
boss-arc validator is a good exception; most content has no equivalent
load-time check.

Why it matters: malformed or renamed JSON fields are invisible to TypeScript.
They become `undefined` or defaults during simulation and only show up as
broken balance, a crash during a rare boss phase, or a replay divergence.
Tests that build fixtures statically do not protect the shipped data files.

Recommended move: create one typed data-loading/compilation boundary under
`src/data/` (for example `compileContent.ts`). Validate keys, value types,
ranges, enum membership, uniqueness, and cross-references (stage boss ids,
enemy pools, upgrade axes, wave counts) at module load or in a dedicated test
fixture. Return frozen typed objects. Reuse the existing boss validator for
arc semantics. In development, fail with a path-specific error; production can
fail closed on startup rather than run with partial data.

Acceptance: content tests add one intentionally bad fixture per data family
and assert a clear failure. No simulation or UI module force-casts raw JSON.

### ARCH-04 [P2] `SimEvent` is an untyped envelope and feedback mapping is spread across four sites

Evidence: `SimEvent` has 25 type literals but a single
`data?: Record<string, number | string>`
([world.ts:174](../src/sim/world.ts#L174)-[world.ts:205](../src/sim/world.ts#L205)).
Consumers recover values with `String(...)`, `Number(...)`, and fallback
defaults in 35 `event.data?.` reads across [audio/event-map.ts](../src/audio/event-map.ts),
[render/effects.ts](../src/render/effects.ts), [telemetry/index.ts](../src/telemetry/index.ts),
and `main.ts`. Inline feedback branches are at
[main.ts:2184](../src/main.ts#L2184)-[main.ts:2222](../src/main.ts#L2222);
sound, particles, camera trauma, and flash/hit-stop each have their own
mapper.

Why it matters: renaming `kind`, `phase`, or `powerUp` in one emitter produces
an `undefined`/`'unknown'` in a consumer with no type error. Adding an event
means editing several unrelated switch statements; a missed mapping degrades
silently. The effect-feedback guidance recommends one feedback routine per
semantic event, with gameplay emitting only the semantic fact.

Recommended move:

1. Replace the loose envelope with a discriminated union keyed by `type`, so
   payload fields are checked at the emitter and narrowed by the consumer.
2. Add exhaustive switch helpers (or `Record<SimEvent['type'], ...>`) for
   sound, particles, trauma, flash, and telemetry.
3. Introduce a pure `feedbackForSimEvent(event)` catalog that returns all
   presentation instructions in one place. Renderer-owned state stays in the
   presentation layer.

This also lets `main.ts` stop hard-coding `events.some(...)` chains and
repeated payload casts. Keep `SimEvent` in the simulation-owned contracts and
avoid making feedback depend on live actor objects.

### ARCH-05 [P1] `main.ts` is simultaneously composition root, session controller, view layer, input layer, and persistence coordinator

Evidence: `main.ts` is 2,601 lines. `drawEnemies` alone is 345 lines
([main.ts:617](../src/main.ts#L617)-[main.ts:962](../src/main.ts#L962));
`runGameLoop` is 159 lines
([main.ts:2100](../src/main.ts#L2100)-[main.ts:2257](../src/main.ts#L2257));
the file also owns title/pause/recap overlays, all HUD drawing, keyboard and
pointer handling, gamepad edge detection, telemetry, profile saving, and
onboarding timing. `triggerOnboardingHint`/`showOnboardingHint` run inside the
fixed-step loop (`main.ts:2184`-`2290`) and call `saveProfile` synchronously.

Why it matters: this is the second god object. Renderer changes, input
remapping, tutorial changes, and persistence changes all collide in the same
file. Features added recently (profile, onboarding) have widened it rather
than created a new boundary. Orchestration cannot be tested without a DOM and
a canvas context; browser smoke remains only a thin end-to-end net.

Recommended move: split by lifecycle and change reason, not by pattern:

- `src/app/session.ts`: run lifecycle, pause/resume, queued intents, step
  dispatch, and presentation-event collection (no canvas/DOM);
- `src/render/`: world renderer, HUD renderer, overlays, title screen, with a
  small explicit render state object rather than module-level globals;
- `src/app/feedback.ts`: pure event → presentation instructions mapping;
- `src/ui/input.ts`: keyboard/pointer/gamepad → semantic intents;
- `src/profile/`: profile model + storage adapter + migrations (see ARCH-06).

Keep `main.ts` as the composition root that wires these modules. Do this
incrementally; do not build a DI container or class hierarchy. A useful
intermediate step is moving all drawing functions out of the event handlers
and making the loop consume a session result (`{ input, events, paused }`)
instead of talking to every subsystem directly.

Acceptance: `main.ts` becomes a small bootstrap; a session step can be tested
headlessly; a pause or profile-write bug no longer requires the canvas.

### ARCH-06 [P2] Profile persistence has no schema migration path and is placed inside the UI layer

Evidence: [profile.ts:1](../src/ui/profile.ts#L1) imports runtime constants
from the `sim/world` hub, [run-summary.ts](../src/ui/run-summary.ts), and
[title-screen.ts](../src/ui/title-screen.ts). The stored key is versioned
(`cinder.profile.v1`) and `CinderProfile.version` exists, but `parseProfile`
never reads `source.version` and always writes the current version
([profile.ts:111](../src/ui/profile.ts#L111)-[profile.ts:137](../src/ui/profile.ts#L137)).
The host writes storage from `updateProfile` on every hint/setting change
([main.ts:2259](../src/main.ts#L2259)-[main.ts:2263](../src/main.ts#L2263)).

Why it matters: persistent progress is durable data. Once the shape changes,
the current parser silently accepts fields from an unknown version and
stamps them as current. There is no migration or quarantine path. Placing
storage and domain constants in a UI module also hides the real dependency
direction: presentation code is importing the simulation hub for a stage
count and a difficulty type.

Recommended move: move profile ownership to `src/profile/` (or
`src/persistence/profile.ts`): a pure schema/model module, a versioned
`migrateProfile(raw)` dispatch, and a small storage adapter. Expose
display-oriented selectors to UI instead of importing `STAGE_COUNT` from
`world.ts`. Validate `version` before accepting data, back up or reset
unknown future versions, and buffer storage writes outside the fixed-step
loop. Keep current tests as migration/regression coverage.

### ARCH-07 [P2] The live state contract still carries shelved card/deck machinery and avoidable timing constants

Evidence: `DeckId`, `cardsOwned`, `cardEffects` (11 fields), `player.deck`,
`setDeck`, `upgrade_offered`, `card_offered`, and score/damage branches keyed
on card effects remain in [world.ts:148](../src/sim/world.ts#L148)-[world.ts:228](../src/sim/world.ts#L228),
[world.ts:348](../src/sim/world.ts#L348), and [world.ts:381](../src/sim/world.ts#L381).
They are documented as shelved in [CONTRACT.md](CONTRACT.md) and
[agent.md](../agent.md) but still participate in state hashing, telemetry, and
combat branches. Separately, the simulation exposes `TUNING.tickRateHz` yet
hard-codes `1 / 60` in player acceleration/integration
([world.ts:1527](../src/sim/world.ts#L1527)-[world.ts:1538](../src/sim/world.ts#L1538)),
while telemetry hard-codes `1000 / 60` for run duration
([telemetry/index.ts:62](../src/telemetry/index.ts#L62)).

Why it matters: dead feature branches increase state size, make combat rules
harder to read, and preserve strings that no active feature emits. The
tick-rate mismatch is a latent correctness bug: changing `tickRateHz` in
tuning changes cooldowns and the loop, but not player movement integration or
telemetry duration.

Recommended move: remove the shelved deck state and compatibility method if no
consumer needs it; otherwise move it to a clearly isolated legacy adapter.
Replace `1 / 60` with `TICK_MS / 1000` and pass the tick-rate value into
telemetry or derive duration from a single shared helper. Schedule numeric
changes separately with fresh replay baselines, because replay hashes are
intentionally sensitive.

### ARCH-08 [P3] Verification is strong at the core but thin at the seams

Evidence: the unit/sim suites are broad (55 files / 190 tests) and CI adds
determinism, soak, restart latency, container smoke, and browser smoke. The
browser smoke test currently has three flows (title/start/pause, shield/graze,
difficulty); it does not cover the newly added profile persistence or
onboarding flow. There is no automated architecture check for import cycles;
a scan currently finds two type-only cycles through `world.ts`.

Recommended move: keep the fast deterministic suites, and add a small number
of integration tests where split modules meet:

- one browser flow for persisted profile/best line and a dismissed hint
  surviving reload;
- a content-contract test that exercises all data families;
- an import-cycle/boundary test (or dependency-cruiser rule) that allows
  type-only shared contracts but rejects cycles through the world kernel;
- a replay-hash fixture for a couple of seeds before and after each domain
  extraction.

Avoid snapshot-testing the entire canvas; target semantic UI state and
critical visual invariants instead.

## Suggested sequence

1. **Add guardrails first (small):** replay fixture hashes, data validation
   tests, and a cycle check.
2. **Extract contracts and data compilation:** `sim/contracts.ts` for shared
   types; validated `src/data/compile.ts`; make `EnemyType` independent of
   `world.ts`.
3. **Refactor the domain kernel in behavior-preserving slices:** projectiles
   and damage → enemy advance/attacks → pickups → waves/boss transitions.
   Keep hash parity at every step.
4. **Unify presentation events:** discriminated `SimEvent`, exhaustive
   feedback catalog, then simplify the loop's inline `some(...)` chains.
5. **Split the application shell:** session controller, render modules, and
   profile persistence/migrations. Move profile writes out of ticks.
6. **Cleanup:** remove shelved deck state and duplicated helpers, and unify
   tick-rate math only with known hash-baseline updates.

## Resist these tempting but wrong moves

- Do not adopt ECS, a general-purpose event bus, a DI container, or a visual
  editor to address these findings. They add machinery without solving the
  concrete concentration and contract problems.
- Do not split one 900-line function into twenty one-line files; extract
  cohesive systems with explicit inputs and tests.
- Do not remove the single mutable `WorldState` or the replay hash. They are
  what makes deterministic verification cheap.
- Do not move combat rules into JSON just because JSON exists for content.
  Keep rules in typed, testable code; make variation points explicit
  strategy data.

## Strengths to preserve

- The simulation boundary is enforced by lint, not just documented.
- The fixed-step loop, seeded RNG, replay hash, and soak harness are real
  architecture, not afterthoughts.
- Boss runtime and arena validation are already separated and validated;
  they are the template for the rest of the domain.
- Presentation consumes semantic events and keeps particles/audio optional
  and capped.
- The project has unusually broad regression coverage for its size, and CI
  gates align with its determinism and release needs.
