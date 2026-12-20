import './style.css';
import { GameApp } from './app/game-app';
import { bindInputEvents } from './app/input-bindings';
import { applyThemeVariables } from './render/theme';

const canvas = document.createElement('canvas');
canvas.width = 1280;
canvas.height = 720;
const rawContext = canvas.getContext('2d');
if (!rawContext) {
  throw new Error('Unable to create 2D context for canvas.');
}
document.body.appendChild(canvas);
applyThemeVariables(document.documentElement.style);

const debugMode = new URLSearchParams(window.location.search).has('debug');
const app = new GameApp({ canvas, context: rawContext, debugMode });
bindInputEvents(app.inputController);

function frame(timestamp: number): void {
  app.runFrame(timestamp);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
