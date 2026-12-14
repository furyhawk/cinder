import { expect, test } from '@playwright/test';

interface CinderDebug {
  runtime: { screen: { phase: 'title' | 'playing' } };
  world: { state: { tick: number; status: string } };
}

declare global {
  interface Window {
    __cinderDebug?: CinderDebug;
  }
}

test('production bundle starts from the title screen and advances the simulation', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`);
  });

  await page.goto('/?debug');
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cinderDebug)))
    .toBe(true);

  const initial = await page.evaluate(() => {
    const debug = window.__cinderDebug;
    if (!debug) throw new Error('debug bridge is missing');
    const canvasElement = document.querySelector('canvas');
    return {
      phase: debug.runtime.screen.phase,
      tick: debug.world.state.tick,
      width: canvasElement?.width,
      height: canvasElement?.height,
    };
  });
  expect(initial).toEqual({ phase: 'title', tick: 0, width: 1280, height: 720 });

  // The simulation stays paused behind the title screen.
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.tick)).toBe(0);

  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.phase))
    .toBe('playing');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.world.state.tick ?? 0), {
      timeout: 10_000,
    })
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.status)).toBe('playing');

  expect(errors).toEqual([]);
});
