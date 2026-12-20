import type { GameState } from '../app/game-state';
import type { World } from '../sim/world';
import type { RunSummary } from '../ui/run-summary';

export interface RenderRecap {
  summary: RunSummary | null;
  bestLine: string;
  newRecord: boolean;
}

export interface RenderScene {
  context: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  world: World;
  runtime: GameState;
  audioMuted: boolean;
  mouse: { x: number; y: number };
  displayedFps: number;
  debugMode: boolean;
  titleBestLine: string;
  titleBestHasRuns: boolean;
  recap: RenderRecap;
  onboardingHintText: string | null;
}
