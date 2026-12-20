import { expect, test } from '@playwright/test';

interface CinderDebug {
  runtime: {
    paused: boolean;
    screen: { phase: 'title' | 'playing'; difficulty: 'easy' | 'normal' | 'hard' };
    hint: { id: string; remainingMs: number } | null;
  };
  world: {
    applyUpgrade(axis: 'shields' | 'speed' | 'missiles' | 'blaster' | 'surge'): void;
    state: {
      tick: number;
      status: string;
      difficulty: 'easy' | 'normal' | 'hard';
      score: number;
      grazeCount: number;
      xp: number;
      enemies: unknown[];
      projectiles: Array<{
        x: number;
        y: number;
        vx: number;
        vy: number;
        radius: number;
        damage: number;
        life: number;
        owner: 'player' | 'enemy' | 'boss';
      }>;
      player: {
        x: number;
        y: number;
        radius: number;
        hp: number;
        shield: number;
        invuln: number;
        surgeCooldown: number;
      };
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

test('shield charges and grazes are wired in the production bundle', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  await page.goto('/?debug');
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cinderDebug)))
    .toBe(true);
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.world.state.tick ?? 0))
    .toBeGreaterThan(0);

  const before = await page.evaluate(() => {
    const debug = window.__cinderDebug;
    if (!debug) throw new Error('debug bridge is missing');
    const state = debug.world.state;
    state.enemies.length = 0;
    state.projectiles.length = 0;
    state.xp = 100;
    debug.world.applyUpgrade('shields');
    state.player.invuln = 0;
    state.player.surgeCooldown = 300;
    state.projectiles.push({
      x: state.player.x + state.player.radius + 13,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 4,
      damage: 20,
      life: 1000,
      owner: 'enemy',
    });
    return {
      hp: state.player.hp,
      shield: state.player.shield,
      xp: state.xp,
      grazeCount: state.grazeCount,
    };
  });
  expect(before.shield).toBe(1);

  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.world.state.grazeCount))
    .toBe(before.grazeCount + 1);
  const afterGraze = await page.evaluate(() => {
    const state = window.__cinderDebug?.world.state;
    if (!state) throw new Error('debug bridge is missing');
    return {
      xp: state.xp,
      surgeCooldown: state.player.surgeCooldown,
      hp: state.player.hp,
    };
  });
  expect(afterGraze.xp).toBe(before.xp + 1);
  expect(afterGraze.surgeCooldown).toBeLessThan(210);
  expect(afterGraze.hp).toBe(before.hp);

  await page.evaluate(() => {
    const debug = window.__cinderDebug;
    if (!debug) throw new Error('debug bridge is missing');
    const state = debug.world.state;
    state.player.invuln = 0;
    state.projectiles.push({
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      radius: 4,
      damage: 20,
      life: 1000,
      owner: 'enemy',
    });
  });
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.world.state.player.shield))
    .toBe(0);
  expect(await page.evaluate(() => window.__cinderDebug?.world.state.player.hp)).toBe(before.hp);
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

test('profile settings and dismissed coaching persist across reloads', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

  await page.goto('/?debug');
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cinderDebug)))
    .toBe(true);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__cinderDebug)))
    .toBe(true);

  await page.keyboard.press('2');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.hint?.id ?? null))
    .toBe('controls');
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('cinder.profile.v1')?.includes('"controls"') ?? false),
    )
    .toBe(true);

  await page.keyboard.press('n');
  await page.keyboard.press('m');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem('cinder.profile.v1');
        if (!raw) return false;
        const profile = JSON.parse(raw) as {
          settings: { muted: boolean; reducedMotion: boolean };
        };
        return profile.settings.muted && profile.settings.reducedMotion;
      }),
    )
    .toBe(true);

  await page.reload();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem('cinder.profile.v1');
        if (!raw) return false;
        const profile = JSON.parse(raw) as {
          lastDifficulty: string;
          seenHints: string[];
          settings: { muted: boolean; reducedMotion: boolean };
        };
        return (
          profile.lastDifficulty === 'normal' &&
          profile.settings.muted &&
          profile.settings.reducedMotion &&
          profile.seenHints.includes('controls')
        );
      }),
    )
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.difficulty))
    .toBe('normal');

  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.screen.phase))
    .toBe('playing');
  await expect
    .poll(() => page.evaluate(() => window.__cinderDebug?.runtime.hint?.id ?? null))
    .toBeNull();
  expect(errors).toEqual([]);
});
