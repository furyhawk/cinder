# Cinder

A browser-based twin-stick shooter set in the Foundry and its deeper forge
complexes. Move, aim, fire, and Surge through escalating enemy waves in a
shape-shifting arena, then fight through five stages and defeat five bosses,
from the Warden to the Cinder Sovereign.

## Screenshots

![Cinder title screen](docs/screenshots/title-screen.png)

*The title screen.*

![Paused run with the pause panel](docs/screenshots/pause-panel.png)

*The pause panel freezes the run and shows its stage, score, time, and kills.*

![Cinder combat in the Foundry arena](docs/screenshots/gameplay.png)

*Combat in the Foundry arena, with enemy silhouettes, a shield bubble, the graze
counter, XP pickups, power-ups, and the upgrade axis HUD.*

![The Warden boss fight](docs/screenshots/boss-fight.png)

*The Warden boss fight.*

## Quick start

Requirements: [Bun](https://bun.sh/) 1.4+.

```bash
bun install
bun run dev
```

Open **http://localhost:4173/** in a modern browser. The title screen appears
first. Choose **Easy**, **Normal**, or **Hard** with `1`-`3`, `A`/`D`, the
arrow keys, a click on the difficulty pills, or D-pad left/right; then press
`Enter`, click, or press controller `A`/`Start` to begin. Click the canvas if
keyboard or mouse input does not appear to focus.

To build the production bundle:

```bash
bun run build
```

### Docker deployment

Build and run the production bundle behind Nginx:

```bash
docker compose up --build -d
```

The game is then available at **http://localhost:8787/**. Override the host port
with `CINDER_PORT`, for example `CINDER_PORT=9000 docker compose up --build -d`.
Stop the deployment with `docker compose down`.

### CI/CD

The `CI` GitHub Actions workflow runs on every pull request, push to `main`,
and manual dispatch. It installs the Bun version pinned in `package.json` and
fans verification out into parallel gates:

- lint and typecheck;
- unit, simulation, and feel tests;
- deterministic replay, soak-load, and restart-latency checks;
- the production build and its versioned `dist/` artifact;
- a Playwright browser smoke test that loads the production bundle, starts a
  run from the title screen, confirms pause/resume, focus safety, difficulty
  selection, and returning to the title, and fails on console or HTTP errors;
- a Docker build and container smoke test that checks the served app,
  `/build-info.json`, hashed-asset caching, and security headers.

The `Verify` job aggregates these gates and fails if any gate fails or is
skipped, so it can be used as the required status check. It uses the Bun
version pinned by `packageManager`, cancels superseded pull-request runs, and
runs with read-only repository permissions by default.

A `v*` release tag must match the `package.json` version and have a matching
`CHANGELOG.md` section before the release is published. After all gates pass,
the workflow builds and publishes the production image to Docker Hub as:

```text
docker.io/<DOCKERHUB_USERNAME>/cinder
```

Published tags include semantic version tags such as `0.10.0` and `0.10`, plus
the commit SHA (`sha-*`). Images embed the commit SHA and CI run number and
include provenance and SBOM attestations. After the image is published, the
workflow creates the GitHub Release from the matching changelog section; an
existing release is left untouched. Branch pushes and pull requests are
verified, including the container smoke test, but never log in to or push to
Docker Hub.

Configure these GitHub Actions repository secrets before publishing:

- `DOCKERHUB_USERNAME` — Docker Hub account or organization name.
- `DOCKERHUB_TOKEN` — Docker Hub access token with read/write permission.

The workflow can also be run manually from **Actions → CI → Run workflow**
for verification; manual runs do not publish an image or GitHub Release.

## Controls

| Action | Input |
| --- | --- |
| Move | `W`, `A`, `S`, `D` or arrow keys |
| Aim | Move the mouse |
| Fire | Hold the left mouse button |
| Surge | `Space` |
| Select axis | `Q` / `E` or D-pad left/right |
| Level selected axis | Controller `A`, `Enter`, `1`-`5`, or click an axis |
| Pause / resume | `P` or `Escape` |
| Toggle reduced motion | `M` |
| Toggle fullscreen | `F` |
| Toggle sound | `N` |
| Restart run | `R` |
| Return to title after a run | `Enter` or click |

### Controller

Standard-mapping gamepads are supported.

| Action | Input |
| --- | --- |
| Move | Left stick or D-pad |
| Aim / Fire | Right stick (fires automatically while aiming) |
| Surge | `B` or right bumper |
| Select axis | D-pad left/right |
| Level selected axis | `A` |
| Pause / resume | `Start` |
| Retry from the summary | `Start` |

## How to play

Pick a difficulty on the title screen, then press `Enter`, click, or press
controller `A`/`Start` to begin.

1. **Survive the waves.** Each main wave is split into three mini-waves, and
   each mini-wave includes a swarm of common enemies (drones, runners,
   orbiters, chargers, and weavers) that grows larger in deeper waves and on
   higher difficulties. Enemies spawn at warned points inside the arena; a
   pulsing ring and `!` marker show each spawn point before the enemy becomes
   active. Clear the current mini-wave to trigger the next group after a short
   beat. Clearing the final mini-wave starts a breathing break with a countdown
   before the next main wave arrives (4.5 seconds on the opening wave, tapering
   deeper in the run).
2. **Collect green XP pickups.** Defeated enemies drop XP tokens. Use them at
   any time to level one of five fixed axes: Speed, Shields, Missiles, Blaster,
   or Surge. Selecting an axis and pressing controller `A` levels it
   immediately without pausing the fight. Costs rise with each level; Speed is
   cheapest and Surge is most expensive.
3. **Grab diamond power-ups.** The first enemy you kill drops a missile pickup,
   and every fourth kill drops another random power-up. Power-ups immediately
   level their matching axis (or repair health) at no XP cost. Colored diamonds
   are drawn in the arena and drift toward you when nearby.
4. **Use Surge to escape and attack.** Surge dashes you forward with temporary
   invulnerability and damages nearby enemies. It has a cooldown, and killing
   enemies with it partially refunds that cooldown.
5. **Graze shots for tempo.** Slip close to an enemy or boss projectile without
   colliding to register a graze. Each graze grants 1 XP and refunds 90 ms of
   Surge cooldown, once per projectile. Grazes only count while vulnerable, so
   the reward comes from real near-miss movement rather than dashing through
   bullets.
6. **Watch the arena.** Periodically the arena changes shape. An orange outline,
   expanding ring, and fill telegraph the incoming layout. Keep moving so you
   are not caught outside the new safe area.
7. **Build your run.** Bank XP and collect power-ups across the run. Speed
   improves movement; Shields add 25 max HP and a blocking charge per level;
   Missiles add an extra auto-firing projectile per level; Blaster improves
   primary fire; and Surge improves your dash and explosion. A shield charge
   absorbs one projectile or contact hit without losing HP, then returns you to
   a brief invulnerability window.
8. **Defeat the Warden.** After all five stage-one waves, a **WARDEN
   INCOMING** announcement marks the boss arrival point before the Warden
   spawns. Projectiles that hit an exposed weak-point module damage that module;
   core hits are armoured until every module is destroyed.
9. **Push deeper into the forge.** Each boss kill opens the next stage with a
   short transition and a fresh five-wave block. Stage two introduces the
   Forgeheart; stage three's **SLAGMAW**, stage four's **OBSIDIAN SERAPH**, and
   stage five's **CINDER SOVEREIGN** follow. The run is won only after all five
   bosses fall.

### Pause, focus safety, and run recaps

- Press `P` or `Escape` (or controller `Start`) during a run to freeze the
  simulation, music, particles, and timers. The pause panel shows the current
  stage, score, time, and kills. Resume with the same controls or a click.
- The run pauses automatically when the window loses focus or the tab becomes
  hidden, so alt-tabbing cannot cost you a run. Held movement, aim, and Surge
  inputs are released while paused and the loop clock resets, so there is no
  catch-up burst on resume.
- The pause panel also exposes fullscreen (`F`), reduced motion (`M`), and
  sound (`N`) toggles. Reduced-motion and sound preferences are saved in the
  local profile, while fullscreen fits the 16:9 canvas to the display.
- Victory and defeat open a run recap with score, elapsed time, kills, best
  kill-chain count, grazes, bosses defeated, difficulty, every axis level, and
  the stored best line for that difficulty with a `NEW RECORD` marker when the
  run improves score, stage, or victory time. Press `R` / controller `Start` to
  retry immediately, or `Enter` / click to return to the title and choose
  another difficulty.

### Local profile and first-run coaching

- Cinder keeps a small local profile in browser storage under
  `cinder.profile.v1`: per-difficulty best score, furthest stage, and fastest
  victory; the last selected difficulty; reduced-motion and sound settings; and
  which coaching tips have been seen. Nothing leaves the browser, no account is
  needed, and blocked storage falls back to in-memory defaults.
- The title screen shows the selected difficulty's best line (for example,
  `BEST 12,345 · STAGE 5/5 · WIN 09:32`) and restores the last difficulty you
  selected or played.
- The first run shows one-time, non-pausing coaching tips: controls, axis
  leveling once XP is available, Surge invulnerability and cooldown refunds,
  graze rewards, shield absorption, and arena shifts. A tip is queued if
  another is active, is skipped once seen on that browser profile, and never
  changes simulation state.

## Enemy roster

Common enemies (marked in the data as swarm fodder) also form the extra swarm
pack added to every mini-wave.

- **Drone** — basic chaser and common swarm fodder.
- **Runner** — fast, fragile chaser and common swarm fodder.
- **Orbiter** — circles the player at range and common swarm fodder.
- **Charger** — accelerates into close-range contact attacks and common swarm
  fodder.
- **Turret** — stationary single-shot ranged enemy.
- **Spinner** — drifting ring-burst enemy.
- **Splitter** — splits into drones when destroyed.
- **Lancer** — fast, precise ranged enemy.
- **Weaver** — fast zig-zagging melee enemy that is hard to track and common
  swarm fodder.
- **Bomber** — armoured enemy that fires a radial eight-shot burst when close.
- **Sentinel** — stage-two mid-range enemy that advances deliberately and
  fires an aimed three-shot spread.
- **Mortar** — stage-two artillery enemy that keeps its distance and fires a
  slow three-shot fan.
- **Juggernaut** — stage-two heavy bruiser with a close-range ten-shot radial
  burst and a punishing charge.
- **Brute** — stage-three armoured stomper with a dense close-range radial
  burst.
- **Archer** — stage-three precision ranged enemy that holds a firing lane and
  strafes.
- **Shade** — stage-four fast flanker that weaves across your aim.
- **Prism** — stage-four rotating cross-fire platform that keeps its distance.
- **Marauder** — stage-five aggressive skirmisher with a five-shot shotgun.
- **Voidling** — stage-five patient caster that circles at range and fires
  rotating six-shot rings.

## HUD guide

- **HP** — your current and maximum health.
- **SHD** — current and maximum shield charges. A charge absorbs one qualified
  projectile or contact hit.
- **XP** — banked experience available for axis upgrades.
- **Axes** — your current Speed, Shields, Missiles, Blaster, and Surge levels.
- **Chain** — your current kill-chain multiplier and kill count. Taking damage
  or letting the chain timer expire resets it.
- **GRAZE** — near misses registered this run. Each one adds 1 XP and refunds
  90 ms of Surge cooldown while vulnerable.
- **Wave** — current stage, stage-wave, and mini-wave progress (for example,
  `STAGE 1 · W3/5 · 2/3`).
- **WAVE CLEAR** — a countdown and progress bar showing the remaining
  breathing room before the next wave.
- **MINI WAVE** — a brief countdown between enemy groups in the same wave.
- **Surge** — `Ready` or the remaining cooldown in milliseconds.
- **BOSS INCOMING** — a pulsing arena marker, countdown, and progress bar
  shown before each stage boss spawns.
- **BOSS NAME / GEN / WEAK POINT** — the current boss identity, generation,
  and exposed module(s).
- **PAUSED** — the frozen run's stage, score, time, and kills, plus the resume
  and display controls.
- **TIP** — a brief one-time coaching banner that appears during the first run
  without pausing the simulation.
- **Run recap** — final score, time, kills, best chain, grazes, bosses, build
  levels, and the profile best line after victory or defeat.

## Audio and effects

- Combat events have dedicated synthesized sounds: primary fire, missile
  volleys, enemy hits and deaths, player damage, Surge, XP and power-up pickups,
  shield absorption, grazes, wave clears/starts, boss warnings, phase changes,
  module breaks, arena mutations, upgrades, victory, and defeat.
- Event-driven particle bursts highlight impacts, deaths, pickups, missile
  launches, Surge dashes, boss damage, and arena mutations. The effect pool is
  capped at 1,800 particles.
- Screen feedback includes camera shake for impactful hits, brief damage and
  power-up color flashes, a shield-break border flash, graze pulse rings, and a
  pulsing low-health vignette.
- A custom aim reticle follows the mouse or right stick while the arena cursor
  is hidden. The player ship gains a rotating shield bubble, an invulnerability
  halo after a hit, and enemies only show health bars once damaged.
- Boss projectiles use a bright pink signature, distinct from orange enemy
  shots and cyan player fire.

## Difficulty, stages, and boss generations

Choose the run difficulty on the title screen. Easy lightens enemy health,
speed, projectile speed, and spawn budgets while lengthening telegraphs;
Normal is the intended shift; Hard increases enemy pressure, shortens
telegraphs, and selects the Warden's Generation 2 variant. The selected
difficulty applies when the next run starts; `R` restarts keep the current
run's difficulty, and returning to the title leaves that selection in place for
you to change. The choice is remembered in the local profile across reloads. The five-stage campaign's bosses are the Warden, Forgeheart,
Slagmaw, Obsidian Seraph, and Cinder Sovereign. Every stage adds exclusive
enemy archetypes. Difficulty multipliers, enemy stats, stage pools, upgrades,
wave budgets/rests, tuning constants, and boss data are consumed from
`src/data/`.

## Telemetry

Telemetry is local-only. Each run starts a fresh session and record list; on run
end or restart the summary is logged to the console and the run's NDJSON is
written to `localStorage` under `cinder.telemetry.lastRun` when browser storage
is available.

## Troubleshooting

- **Blank page:** make sure you are opening the URL printed by Vite, normally
  `http://localhost:4173/`, and hard-refresh the page.
- **Testing from another device:** use the Network URL printed by Vite. The game
  no longer depends on `crypto.randomUUID`, so plain-HTTP LAN origins work.
- **Canvas is larger than the window:** the game canvas is fixed at 1280x720;
  zoom out or use a larger window to see the whole arena.
- **Input does not respond:** click the canvas once, then use the keyboard and
  mouse again.
- **No sound:** press `N` to check whether sound is muted. Browsers require a
  click or key press before audio can start; the first input unlocks sound.
- **Music:** the procedural soundtrack runs at 120 BPM on a grid synchronized
  to the 60 Hz simulation. Wave arrangements add higher arpeggios and rhythmic
  variation as the run progresses, while the Warden fight switches to a
  distinct driving bass progression and lead phrase. It pauses when the
  simulation is paused.
- **Best lines are missing or reset:** the local profile lives in browser
  storage. Clearing site data, using a private window, or blocking storage
  removes saved bests, settings, and coaching-tip progress.

## Development checks

```bash
bun run test       # unit, simulation, and feel tests
bun run verify     # lint, typecheck, tests, replay, soak, latency, build
bun run perf:frame # frame-budget smoke check
```

The browser smoke test runs against the production build. Install Playwright's
Chromium once (`--with-deps` on Linux), then build and run it:

```bash
bunx playwright install chromium
bun run build
bun run test:browser
```

To validate a container image locally (requires Docker):

```bash
docker build -t cinder:ci .
bun run smoke:container cinder:ci
```

Check a release tag before pushing it with `bun run release:check vX.Y.Z`.

Agent and contributor workflow details are in [`agent.md`](agent.md).

Simulation code lives in `src/sim/` and is deterministic and renderer-free.
Rendering, HUD, audio, telemetry, and tuning data are kept in their own
directories. Sound effects are synthesized at runtime with the Web Audio API,
so no external audio assets are required; `assets/manifest.json` is an
intentionally empty placeholder. `src/sim/systems/damage.ts` and
`collision.ts` are pure helper modules with unit coverage, while the live world
loop currently uses its inlined collision and damage handling.

The HUD shows the release version, Git commit, and CI build number. Production
builds also emit `dist/build-info.json`, and CI uploads the full `dist/`
directory as a versioned artifact.
