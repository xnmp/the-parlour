import { test, expect, type Locator, type Page } from '@playwright/test';
import { createLobby, enterAsGuest, expectGameOver, joinTable, startGame } from './helpers';

/**
 * Tetris Royale (2p): the hidden a11y control strip drives one deterministic
 * action per click (docs/SPEC-e2e.md "tetris" fast path). Player A hard-drops
 * in a paced loop — pieces spawn centered, so repeated center drops pile up
 * and top out without ever reading board pixels. Player B idles (bar one
 * sanity interaction) and takes the table.
 *
 * The finale (K.O. stamp on A's mini-board, in-game result banner, final
 * standings) is asserted during the engine's finale-linger beat, before the
 * shell tears the match down and shows its own match-result banner.
 */

/** The lone opponent mini-board on a 2-player table (there's only ever one). */
function opponentTile(page: Page): Locator {
  return page.locator('[data-testid^="tetris-opponent-"]');
}

test('tetris royale: A stacks center and tops out, B survives and wins', async ({ browser }) => {
  const aName = 'Cobalt Badger';
  const bName = 'Saffron Lynx';

  const pageA = await enterAsGuest(browser, aName);
  const code = await createLobby(pageA, 'tetris', 'private');
  const pageB = await joinTable(browser, bName, code);

  await startGame(pageA);

  await test.step('1. both pages show a live board + one opponent mini-board', async () => {
    await expect(pageA.getByTestId('tetris-board')).toBeVisible();
    await expect(pageB.getByTestId('tetris-board')).toBeVisible();

    await expect(opponentTile(pageA)).toHaveCount(1);
    await expect(opponentTile(pageB)).toHaveCount(1);
    // Cross-check identity: A's page shows B as the rival, and vice versa.
    await expect(opponentTile(pageA)).toContainText(bName);
    await expect(opponentTile(pageB)).toContainText(aName);
  });

  await test.step('2. sanity interaction for B (no assertion beyond no-error)', async () => {
    // The control strip is a visually-hidden (1px, clipped) a11y surface, so
    // clicks are dispatched directly — coordinate hit-testing on it is
    // meaningless and flakes under animated overlays.
    await expect(pageB.getByTestId('tetris-btn-left')).toBeEnabled();
    await pageB.getByTestId('tetris-btn-left').dispatchEvent('click');
    await pageB.getByTestId('tetris-btn-rotate-cw').dispatchEvent('click');
    await expect(pageB.locator('.toast-wrap')).toHaveCount(0);
  });

  let drops = 0;
  await test.step('3. A hard-drops in a paced loop until top-out', async () => {
    const hardDrop = pageA.getByTestId('tetris-btn-hard');
    const MAX_DROPS = 60;
    while (drops < MAX_DROPS) {
      // The strip disables the instant A is out (and unmounts at teardown) —
      // either is the loop's exit. Read the property directly: the button is
      // visually hidden, so actionability checks would flake.
      const disabled = await hardDrop
        .evaluate((el) => (el as HTMLButtonElement).disabled, undefined, { timeout: 3000 })
        .catch(() => true);
      if (disabled) break;
      await hardDrop.dispatchEvent('click').catch(() => {});
      drops++;
      await pageA.waitForTimeout(150); // pacing between drops, not a state wait
    }
    console.log(`[tetris.spec] drops to top-out: ${drops}`);
    expect(
      drops,
      `Player A should top out well within ${MAX_DROPS} paced hard drops (center-stacked ` +
        `pieces reach the hidden rows in ~11-13 drops); either the control strip stopped ` +
        `responding or top-out never fired.`,
    ).toBeLessThan(MAX_DROPS);
  });

  await test.step("4. A tops out: KO stamp on B's page, in-game finale on both pages", async () => {
    // B's page: A's mini-board carries the K.O. stamp.
    await expect(opponentTile(pageB)).toContainText('K.O.');

    // The in-game result banner shows on BOTH pages during the finale beat.
    await expect(pageB.getByTestId('tetris-result')).toBeVisible();
    await expect(pageA.getByTestId('tetris-result')).toBeVisible();

    // Standings reflect the placement: B champion (1st), A eliminated (2nd, out).
    const rowA = pageB.getByTestId('tetris-standings').locator('li').filter({ hasText: aName });
    const rowB = pageB.getByTestId('tetris-standings').locator('li').filter({ hasText: bName });
    await expect(rowA).toContainText('2');
    await expect(rowA).toContainText('out');
    await expect(rowB).toContainText('1');
  });

  await test.step('5. the match ends: shell result on both pages, B is the winner', async () => {
    await expectGameOver(pageA, `${bName} wins`);
    await expectGameOver(pageB, `${bName} wins`);
    await expect(pageA.getByTestId('match-winners')).toContainText(bName);
    await expect(pageB.getByTestId('match-winners')).toContainText(bName);
  });
});
