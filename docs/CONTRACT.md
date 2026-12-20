# Cinder Operating Contract

## Current scope

- Deterministic browser twin-stick shooter running on a fixed 60 Hz simulation.
- Five-stage campaign: Foundry, Forge Core, Slag Works, Obsidian Vault, and
  Crucible Spire, each with a dedicated boss (Warden, Forgeheart, Slagmaw,
  Obsidian Seraph, Cinder Sovereign).
- Five fixed upgrade axes: Speed, Shields, Missiles, Blaster, and Surge.
- Shield charges absorb one hit before HP; near-miss enemy fire grants graze
  XP and a Surge-cooldown refund once per projectile while vulnerable.
- Easy, normal, and hard difficulty tiers sourced from `src/data/difficulty.json`.
- The card/deck offer system is shelved; `setDeck` remains only as a guarded
  compatibility hook.
- Input-driven fixed-step simulation with replay hashing and soak tooling.
- Local-only telemetry with per-run record retention and a browser storage sink.
- Local-only profile persistence (`cinder.profile.v1`) for per-difficulty
  personal bests, last selected difficulty, reduced-motion/sound settings, and
  seen first-run coaching hints.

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
- `bun run build && bun run test:browser` (Playwright smoke of the production
  bundle; requires Chromium)
- `bun run smoke:container cinder:ci` (CI builds and smoke-tests the container
  image; requires Docker)
- `bun run release:check vX.Y.Z` (tag must match `package.json` and
  `CHANGELOG.md`)

CI runs the `verify` gates in parallel alongside the browser and container
smoke tests. The aggregate `Verify` job is the merge gate; release tags then
publish the Docker image and create the GitHub Release from the changelog.

## Determinism rules

- `src/sim/` is renderer-free and must not use `Math.random`, `Date.now`, or
  `performance.now` (the benchmark exception in `src/sim/metrics` is documented
  in `eslint.config.js`).
- DOM and gamepad one-shot actions (upgrade purchases and restarts) are queued
  and consumed inside fixed simulation steps.
- Same seed plus same input log must produce identical replay hashes.
