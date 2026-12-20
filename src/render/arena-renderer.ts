import { foundryLayouts } from '../sim/arena/layouts';
import type { RenderScene } from './render-scene';
import { computeTelegraphCue } from './telegraph';
import { NEON, withAlpha } from './theme';

let arenaBackgroundGradient: CanvasGradient | null = null;

function getArenaBackgroundGradient(context: CanvasRenderingContext2D): CanvasGradient {
  if (!arenaBackgroundGradient) {
    arenaBackgroundGradient = context.createRadialGradient(640, 340, 40, 640, 360, 780);
    arenaBackgroundGradient.addColorStop(0, withAlpha(NEON.cyan, 0.12));
    arenaBackgroundGradient.addColorStop(0.32, '#091a2e');
    arenaBackgroundGradient.addColorStop(0.68, '#050d1a');
    arenaBackgroundGradient.addColorStop(1, NEON.void);
  }
  return arenaBackgroundGradient;
}


function tracePolygon(
  context: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[],
): void {
  points.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
}


export function drawArena(scene: RenderScene): void {
  const { context, world, canvas } = scene;
  // Layered backdrop: a broad phosphor bloom over a deep void gradient.
  context.fillStyle = NEON.void;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = getArenaBackgroundGradient(context);
  context.fillRect(0, 0, canvas.width, canvas.height);

  // The playfield itself is slightly darker than the ambient bloom so sprites
  // retain a strong silhouette against the grid.
  context.fillStyle = NEON.arena;
  context.fillRect(40, 40, 1200, 640);

  // Neon vector grid. Dim guidelines establish the space; brighter major
  // lines and the centre axes add depth without competing with actors.
  context.save();
  context.beginPath();
  context.rect(40, 40, 1200, 640);
  context.clip();

  context.strokeStyle = withAlpha(NEON.gridDim, 0.55);
  context.lineWidth = 1;
  context.beginPath();
  for (let x = 40; x <= 1240; x += 40) {
    context.moveTo(x, 40);
    context.lineTo(x, 680);
  }
  for (let y = 40; y <= 680; y += 40) {
    context.moveTo(40, y);
    context.lineTo(1240, y);
  }
  context.stroke();

  context.strokeStyle = withAlpha(NEON.cyan, 0.12);
  context.lineWidth = 1.5;
  context.beginPath();
  for (let x = 80; x < 1240; x += 160) {
    context.moveTo(x, 40);
    context.lineTo(x, 680);
  }
  for (let y = 80; y < 680; y += 160) {
    context.moveTo(40, y);
    context.lineTo(1240, y);
  }
  context.stroke();

  context.strokeStyle = withAlpha(NEON.purple, 0.14);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(640, 40);
  context.lineTo(640, 680);
  context.moveTo(40, 360);
  context.lineTo(1240, 360);
  context.stroke();
  context.restore();

  const current = foundryLayouts.find((layout) => layout.id === world.state.arena.currentLayoutId);
  if (current) {
    const layoutFill = context.createLinearGradient(0, 72, 0, 648);
    layoutFill.addColorStop(0, withAlpha(NEON.panelRaised, 0.86));
    layoutFill.addColorStop(0.52, withAlpha(NEON.panel, 0.9));
    layoutFill.addColorStop(1, withAlpha(NEON.arenaDeep, 0.94));

    context.save();
    context.beginPath();
    tracePolygon(context, current.polygon);
    context.fillStyle = layoutFill;
    context.fill();

    // Layered strokes emulate a soft vector glow without allocating a large
    // blurred shadow surface every frame.
    context.strokeStyle = withAlpha(NEON.purple, 0.12);
    context.lineWidth = 10;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.purple, 0.38);
    context.lineWidth = 5;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.purple, 0.82);
    context.lineWidth = 2.5;
    context.stroke();
    context.strokeStyle = withAlpha(NEON.cyan, 0.42);
    context.lineWidth = 1;
    context.stroke();

    context.fillStyle = withAlpha(NEON.cyanBright, 0.85);
    for (const [x, y] of current.polygon) {
      context.beginPath();
      context.arc(x, y, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  // Glowing outer frame with a crisp, bright inner edge. Multiple strokes are
  // cheaper than a large shadow pass and hold up at the fixed 1280x720 size.
  context.save();
  context.strokeStyle = withAlpha(NEON.cyan, 0.07);
  context.lineWidth = 18;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = withAlpha(NEON.cyan, 0.2);
  context.lineWidth = 7;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = withAlpha(NEON.cyan, 0.68);
  context.lineWidth = 2;
  context.strokeRect(40, 40, 1200, 640);
  context.strokeStyle = NEON.cyanBright;
  context.lineWidth = 1;
  context.strokeRect(45.5, 45.5, 1189, 629);

  context.strokeStyle = withAlpha(NEON.pink, 0.62);
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(28, 72);
  context.lineTo(28, 28);
  context.lineTo(72, 28);
  context.moveTo(1208, 28);
  context.lineTo(1252, 28);
  context.lineTo(1252, 72);
  context.moveTo(1252, 648);
  context.lineTo(1252, 692);
  context.lineTo(1208, 692);
  context.moveTo(72, 692);
  context.lineTo(28, 692);
  context.lineTo(28, 648);
  context.stroke();
  context.restore();

  if (world.state.arena.nextLayoutId && world.state.arena.telegraphMsRemaining > 0) {
    const next = foundryLayouts.find((layout) => layout.id === world.state.arena.nextLayoutId);
    if (next) {
      const cue = computeTelegraphCue(world.state.arena.telegraphMsRemaining);
      context.save();

      // Cue 3: incoming footprint fill.
      context.globalAlpha = cue.hatchAlpha;
      context.fillStyle = NEON.amber;
      context.beginPath();
      tracePolygon(context, next.polygon);
      context.fill();

      // Cue 1: pulsing edge of the incoming shape.
      context.globalAlpha = cue.edgeAlpha;
      context.setLineDash([10, 8]);
      context.strokeStyle = NEON.amberBright;
      context.lineWidth = cue.edgeWidth;
      context.beginPath();
      tracePolygon(context, next.polygon);
      context.stroke();

      // Cue 2: expanding decal ring centred on the arena.
      context.setLineDash([]);
      context.globalAlpha = cue.decalAlpha;
      context.strokeStyle = NEON.pinkBright;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(640, 360, cue.decalRadius, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
  }
}

