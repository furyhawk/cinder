import type { GameInputController } from './game-input';

export function bindInputEvents(app: GameInputController): void {
  window.addEventListener('keydown', (event) => app.onKeyDown(event));
  window.addEventListener('keyup', (event) => app.onKeyUp(event));
  window.addEventListener('mousemove', (event) => app.onMouseMove(event.clientX, event.clientY));
  window.addEventListener('pointerdown', (event) => app.onPointerDown(event));
  window.addEventListener('pointerup', () => app.onPointerUp());
  window.addEventListener('pointercancel', () => app.onPointerCancel());
  window.addEventListener('blur', () => app.onBlur());
  document.addEventListener('visibilitychange', () => app.onVisibilityChange(document.hidden));
}
