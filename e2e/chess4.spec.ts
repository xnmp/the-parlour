import { expect, test, type Page } from '@playwright/test';
import {
  createLobby,
  enterAsGuest,
  expectGameOver,
  joinTable,
  seatedMembers,
  startGame,
} from './helpers';

/**
 * 4-Player Chess: four browser contexts seat at one table and play the
 * server's intended fast path (docs/SPEC-e2e.md):
 *
 *   1. Red (seat 0 = host, first to move) makes one real pawn move via
 *      square clicks — asserted synced on another player's page.
 *   2. The next three players to move each resign (arm-confirm, on their own
 *      turn) until one army remains — elimination chips gray out and the
 *      final winner banner names the survivor on all four pages.
 *   3. An eliminated player's own page shows a watching state, not an
 *      interactive board.
 *
 * Movement legality itself is engine-tested (packages/games/src/games/
 * chess4); this spec only proves the multiplayer loop + elimination UX.
 */

/** Arm then confirm the resign control — it's a two-click affordance. */
async function resign(page: Page): Promise<void> {
  await page.getByTestId('chess4-resign').click();
  await page.getByRole('button', { name: 'Yes, resign' }).click();
}

test('4-player chess: opening move syncs, cascading resigns leave a lone survivor', async ({
  browser,
}) => {
  const redName = 'Garnet Hawk'; // seat 0, host, red — moves first
  const blueName = 'Cobalt Wren'; // seat 1, blue
  const yellowName = 'Amber Lynx'; // seat 2, yellow
  const greenName = 'Moss Adder'; // seat 3, green

  let pageRed!: Page;
  let pageBlue!: Page;
  let pageYellow!: Page;
  let pageGreen!: Page;
  let code = '';

  await test.step('four players seat at one table', async () => {
    pageRed = await enterAsGuest(browser, redName);
    code = await createLobby(pageRed, 'chess4', 'private');

    pageBlue = await joinTable(browser, blueName, code);
    pageYellow = await joinTable(browser, yellowName, code);
    pageGreen = await joinTable(browser, greenName, code);

    await expect(seatedMembers(pageRed)).toContainText(redName);
    await expect(seatedMembers(pageRed)).toContainText(blueName);
    await expect(seatedMembers(pageRed)).toContainText(yellowName);
    await expect(seatedMembers(pageRed)).toContainText(greenName);
  });

  await test.step('host deals in; red (seat 0, joined first) is to move', async () => {
    await startGame(pageRed);

    await expect(pageRed.getByTestId('chess4-turn')).toHaveText('Your move.');
    await expect(pageBlue.getByTestId('chess4-turn')).toHaveText('Red to move.');
  });

  await test.step('1. red makes one real pawn move; syncs onto another page', async () => {
    // A legal opening double-step: red's frame advances +y, so the pawn home
    // on file 7 (7,1) can reach (7,3) — exercised in engine.test.ts too.
    await expect(pageRed.getByTestId('chess4-piece-7-1')).toHaveAttribute('data-kind', 'p');
    await pageRed.getByTestId('chess4-square-7-1').click();
    await pageRed.getByTestId('chess4-square-7-3').click();

    // Assert the sync on BLUE's page, not the mover's own.
    await expect(pageBlue.getByTestId('chess4-piece-7-3')).toHaveAttribute('data-color', 'red');
    await expect(pageBlue.getByTestId('chess4-piece-7-3')).toHaveAttribute('data-kind', 'p');
    await expect(pageBlue.getByTestId('chess4-piece-7-1')).toHaveCount(0);
    await expect(pageBlue.getByTestId('chess4-turn')).toHaveText('Your move.');
    await expect(pageRed.getByTestId('chess4-turn')).toHaveText('Blue to move.');
  });

  await test.step('2a. blue (next to move) resigns; chip grays out on other pages', async () => {
    await resign(pageBlue);

    await expect(pageYellow.getByTestId('chess4-player-blue')).toContainText('eliminated');
    // Blue's king never moved — still on its home square, now gray.
    await expect(pageYellow.getByTestId('chess4-piece-0-6')).toHaveAttribute('data-gray', 'true');
    await expect(pageYellow.getByTestId('chess4-turn')).toHaveText('Your move.');
    await expect(pageGreen.getByTestId('chess4-turn')).toHaveText('Yellow to move.');
  });

  await test.step('3. eliminated blue watches: no resign control, non-interactive board', async () => {
    await expect(pageBlue.getByText("You've been eliminated")).toBeVisible();
    await expect(pageBlue.getByTestId('chess4-resign')).toHaveCount(0);

    // Every square is aria-disabled for an eliminated viewer; force the click
    // past Playwright's actionability check to prove it lands inert.
    const blueKingSquare = pageBlue.getByTestId('chess4-square-0-6');
    await expect(blueKingSquare).toHaveAttribute('aria-disabled', 'true');
    await blueKingSquare.click({ force: true });
    await expect(blueKingSquare).not.toHaveClass(/chess4-square--selected/);
    await expect(pageBlue.locator('.chess4-square--target')).toHaveCount(0);
  });

  await test.step('2b. yellow (next to move) resigns; chip grays out on other pages', async () => {
    await resign(pageYellow);

    await expect(pageGreen.getByTestId('chess4-player-yellow')).toContainText('eliminated');
    // Yellow's king never moved either — still home, now gray.
    await expect(pageGreen.getByTestId('chess4-piece-6-13')).toHaveAttribute('data-gray', 'true');
    await expect(pageGreen.getByTestId('chess4-turn')).toHaveText('Your move.');
  });

  await test.step('2c. green resigns; red alone survives — winner banner on all four pages', async () => {
    await resign(pageGreen);

    for (const page of [pageRed, pageBlue, pageYellow, pageGreen]) {
      await expectGameOver(page, 'Red wins');
    }
    await expect(pageRed.getByTestId('match-winners')).toContainText(redName);
    await expect(pageGreen.getByTestId('match-winners')).toContainText(redName);
  });
});
