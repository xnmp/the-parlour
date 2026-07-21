import { test, expect, type Page } from '@playwright/test';
import { createLobby, enterAsGuest, expectGameOver, joinTable, startGame } from './helpers';

/**
 * Parlour Karts (2p): player A actually races — a tiny steering bot reads the
 * page's `__kartsDebug` hook (own pose + next checkpoint, published by the
 * game UI for exactly this) and holds arrow keys until the flag. Player B
 * idles on the grid, gets swept up as DNF when the 25s finish grace runs out,
 * and the race resolves: podium on both pages, then the shell's match result.
 *
 * A full race is real time (~3 laps + grace), so this spec gets a raised
 * timeout instead of a scripted shortcut — "played to a real outcome" is the
 * house rule (docs/SPEC-e2e.md).
 */

interface KartsDebug {
  x: number;
  y: number;
  heading: number;
  speed: number;
  nextCp: { x: number; y: number };
  waypoint: { x: number; y: number };
  msToGo: number;
  lap: number;
  place: number;
  finished: boolean;
  ended: boolean;
  trackId: string;
}

const readDebug = (page: Page): Promise<KartsDebug | undefined> =>
  page.evaluate(() => (window as unknown as { __kartsDebug?: KartsDebug }).__kartsDebug);

test('karts: A races to the flag, B idles into a DNF, podium and result land on both pages', async ({
  browser,
}) => {
  test.setTimeout(420_000);
  const aName = 'Cobalt Badger';
  const bName = 'Saffron Lynx';

  const pageA = await enterAsGuest(browser, aName);
  const code = await createLobby(pageA, 'karts', 'private');
  const pageB = await joinTable(browser, bName, code);

  await startGame(pageA);

  await test.step('1. both pages show the stage, countdown, minimap and rivals', async () => {
    await expect(pageA.getByTestId('karts-stage')).toBeVisible();
    await expect(pageB.getByTestId('karts-stage')).toBeVisible();
    await expect(pageA.getByTestId('karts-countdown')).toBeVisible();
    await expect(pageA.getByTestId('karts-minimap')).toBeVisible();
    // A picks the heavy — harder to shove around out there.
    await pageA.getByTestId('karts-driver-6').click();
    await expect(pageA.getByTestId('karts-driver-6')).toHaveAttribute('aria-selected', 'true');
    await expect(pageA.getByTestId('karts-standings')).toContainText(bName);
    await expect(pageB.getByTestId('karts-standings')).toContainText(aName);
    // Both clients agree on the circuit.
    const trackA = await pageA.getByTestId('karts-stage').getAttribute('data-track');
    const trackB = await pageB.getByTestId('karts-stage').getAttribute('data-track');
    expect(trackA).toBe(trackB);
  });

  await test.step('2. GO fires and a held throttle moves the kart', async () => {
    await pageA.waitForFunction(
      () => {
        const dbg = (window as unknown as { __kartsDebug?: { msToGo: number } }).__kartsDebug;
        return dbg !== undefined && dbg.msToGo <= 0;
      },
      undefined,
      { timeout: 15_000 },
    );
    await pageA.keyboard.down('ArrowUp');
    await expect
      .poll(async () => (await readDebug(pageA))?.speed ?? 0, { timeout: 5000 })
      .toBeGreaterThan(50);
    // B keeps its foot off the pedal but proves the controls respond.
    await pageB.getByTestId('karts-btn-gas').dispatchEvent('pointerdown');
    await pageB.getByTestId('karts-btn-gas').dispatchEvent('pointerup');
    await expect(pageB.locator('.toast-wrap')).toHaveCount(0);
  });

  await test.step('3. the steering bot drives A through 3 laps to the flag', async () => {
    const started = Date.now();
    let steering: 'ArrowLeft' | 'ArrowRight' | null = null;
    let lastLap = 1;
    let ticks = 0;
    for (;;) {
      expect(Date.now() - started, 'A should finish well inside 5.5 minutes').toBeLessThan(330_000);
      const dbg = await readDebug(pageA);
      if (!dbg) break;
      if (dbg.finished || dbg.ended) break;
      if (dbg.lap !== lastLap) {
        lastLap = dbg.lap;
        console.log(`[karts.spec] lap ${lastLap} at ${Math.round((Date.now() - started) / 1000)}s`);
      }
      // Fire whatever item we're holding now and then (silent no-op without one).
      if (ticks++ % 30 === 15) await pageA.keyboard.press('KeyX').catch(() => {});
      // Follow the road (the waypoint hugs the centerline), not the crow's
      // path to the checkpoint — that's how you stay on the void tracks.
      const err = Math.atan2(dbg.waypoint.y - dbg.y, dbg.waypoint.x - dbg.x) - dbg.heading;
      const wrapped = Math.atan2(Math.sin(err), Math.cos(err));
      const want = wrapped > 0.1 ? 'ArrowRight' : wrapped < -0.1 ? 'ArrowLeft' : null;
      if (want !== steering) {
        if (steering) await pageA.keyboard.up(steering);
        if (want) await pageA.keyboard.down(want);
        steering = want;
      }
      await pageA.waitForTimeout(70);
    }
    if (steering) await pageA.keyboard.up(steering);
    await pageA.keyboard.up('ArrowUp');

    const dbg = await readDebug(pageA);
    console.log(`[karts.spec] finished: ${JSON.stringify(dbg)}`);
    expect(dbg?.finished || dbg?.ended).toBeTruthy();
    // Result note while B is still parked on the grid (place depends on how
    // the CPU pack treated us — finishing at all is the assertion).
    await expect(pageA.getByTestId('karts-finished-note')).toContainText('waiting on the stragglers');
  });

  await test.step('4. the grace runs out: B is DNF, podium on both pages', async () => {
    // FINISH_GRACE_MS is 25s; the podium appears on both pages after it.
    await expect(pageA.getByTestId('karts-podium')).toBeVisible({ timeout: 40_000 });
    await expect(pageB.getByTestId('karts-podium')).toBeVisible();
    await expect(pageA.getByTestId('karts-podium')).toContainText('takes the chequered flag');
    // B idled on the grid: dead last, DNF. A finished with a real time.
    const rowB = pageB.locator('[data-testid^="karts-result-"]').filter({ hasText: bName });
    await expect(rowB).toContainText('DNF');
    const rowA = pageB.locator('[data-testid^="karts-result-"]').filter({ hasText: aName });
    await expect(rowA).not.toContainText('DNF');
  });

  await test.step('5. the shell result lands on both pages', async () => {
    await expectGameOver(pageA, /takes the chequered flag/);
    await expectGameOver(pageB, /takes the chequered flag/);
  });
});
