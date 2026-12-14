import { expect, test } from '@playwright/test';

interface CinderDebug {
  runtime: {
    paused: boolean;
    screen: { phase: 'title' | 'playing'; difficulty: 'easy' | 'normal' | 'hard' };
  };
  world: {
    state: {
      tick: number;
      status: string;
      difficulty: 'easy' | 'normal' | 'hard';
      score: number;
    };
  };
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

  // Pause freezes the fixed-step simulation and resume continues from the same tick.
  await page.keyboard.press('p');
  await expect.poll(() => page.evaluate(() => window.__cinderDebug?.runtime.paused)).toBe(true);
  const pausedTick = await page.evaluate(() => window.__cinderDebug?.world.state.tick ?? -1);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.tick)).toBe(pausedTick);

  await page.keyboard.press('p');
  await expect.poll(() => page.evaluate(() => window.__cinderDebug?.runtime.paused)).toBe(false);
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.world.state.tick ?? 0), {
      timeout: 10_000,
    })
    .toBeGreaterThan(pausedTick);

  // Losing focus pauses safely; clicking the pause overlay resumes without firing.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(() => page.evaluate(() => window.__cinderDebug?.runtime.paused)).toBe(true);
  const focusPauseTick = await page.evaluate(() => window.__cinderDebug?.world.state.tick ?? -1);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.tick)).toBe(focusPauseTick);
  await page.locator('canvas').click({ position: { x: 640, y: 360 } });
  await expect.poll(() => page.evaluate(() => window.__cinderDebug?.runtime.paused)).toBe(false);

  expect(errors).toEqual([]);
});

test('difficulty selection applies to a new run and survives returning to the title', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  await page.goto('/?debug');
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cinderDebug)))
    .toBe(true);

  await page.keyboard.press('3');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.difficulty))
    .toBe('hard');

  // Clicking the EASY pill changes the title selection without starting a run.
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('canvas has no layout box');
  await page.locator('canvas').click({
    position: {
      x: ((428 + 136 / 2) / 1280) * box.width,
      y: ((578 + 34 / 2) / 720) * box.height,
    },
  });
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.difficulty))
    .toBe('easy');
  expect(await page.evaluate(() => window.__cinderDebug?.runtime.screen.phase)).toBe('title');

  await page.keyboard.press('3');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.phase))
    .toBe('playing');
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.difficulty)).toBe('hard');

  // Simulate a finished run, then verify Enter returns to a reusable title screen.
  await page.evaluate(() => {
    const debug = window.__cinderDebug;
    if (!debug) throw new Error('debug bridge is missing');
    debug.world.state.status = 'lost';
    debug.world.state.tick = 1234;
    debug.world.state.score = 4321;
  });
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.phase))
    .toBe('title');
  expect(await page.evaluate(() => window.__cinderDebug?.runtime.screen.difficulty)).toBe('hard');

  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.phase))
    .toBe('playing');
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.tick)).toBeLessThan(10);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.score)).toBe(0);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.difficulty)).toBe('hard');
  expect(errors).toEqual([]);
});
