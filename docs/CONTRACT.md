# Cinder Operating Contract

## Current scope

- Deterministic browser twin-stick shooter running on a fixed 60 Hz simulation.
- Five-stage campaign: Foundry, Forge Core, Slag Works, Obsidian Vault, and
  Crucible Spire, each with a dedicated boss (Warden, Forgeheart, Slagmaw,
  Obsidian Seraph, Cinder Sovereign).
- Five fixed upgrade axes: Speed, Shields, Missiles, Blaster, and Surge.
- Easy, normal, and hard difficulty tiers sourced from `src/data/difficulty.json`.
- The card/deck offer system is shelved; `setDeck` remains only as a guarded
  compatibility hook.
- Input-driven fixed-step simulation with replay hashing and soak tooling.
- Local-only telemetry with per-run record retention and a browser storage sink.

## Non-goals

Multiplayer, netcode, cloud saves, extra biomes, localisation, achievements,
store integration, and a level editor remain out of scope.

## Machine gates

- `bun run verify`: lint, typecheck, unit/sim tests, deterministic replay, soak,
  restart latency, and production build.
- `bun run sim:replay --ticks 2000`
- `bun run sim:soak --ticks 1000 --entities 120`
- `bun run restart:latency --iterations 200`
- `bun run report:build`

## Determinism rules

- `src/sim/` is renderer-free and must not use `Math.random`, `Date.now`, or
  `performance.now` (the benchmark exception in `src/sim/metrics` is documented
  in `.eslintrc.cjs`).
- DOM and gamepad one-shot actions (upgrade purchases and restarts) are queued
  and consumed inside fixed simulation steps.
- Same seed plus same input log must produce identical replay hashes.
