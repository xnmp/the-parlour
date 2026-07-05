import { test, expect, type Locator, type Page } from '@playwright/test';
import { enterAsGuest, createLobby, joinTable, startGame, expectGameOver } from './helpers';

/**
 * Chess: two players play a full game via square clicks (fool's mate), a
 * spectator joins mid-game by door code and watches the finish live, an
 * illegal move attempt is proven inert, and a quick second game ends by
 * resignation. Board orientation flips for black (and is irrelevant for a
 * spectator), so every move is driven by algebraic square testids
 * (`chess-square-<sq>`), which are orientation-independent — never by
 * screen position.
 */

/** Click a piece, then click its destination — exactly what a player does. */
async function movePiece(page: Page, from: string, to: string): Promise<void> {
  await page.getByTestId(`chess-square-${from}`).click();
  await page.getByTestId(`chess-square-${to}`).click();
}

function pieceAt(page: Page, square: string): Locator {
  return page.getByTestId(`chess-piece-${square}`);
}

test("chess: fool's mate with a live spectator, a blocked illegal move, and a resignation rematch", async ({
  browser,
}) => {
  const whiteName = 'Saffron Finch';
  const blackName = 'Cobalt Hare';
  const spectatorName = 'Clover Wren';

  let white!: Page;
  let black!: Page;
  let spectator!: Page;
  let code = '';

  await test.step('setup: two players seated, game dealt', async () => {
    white = await enterAsGuest(browser, whiteName);
    code = await createLobby(white, 'chess', 'private');
    black = await joinTable(browser, blackName, code);
    await startGame(white);
    await expect(white.getByTestId('chess-turn')).toContainText('Your move');
    await expect(black.getByTestId('chess-turn')).toContainText(`${whiteName}'s move`);
  });

  await test.step('illegal move: selecting a piece then clicking an unreachable square changes nothing', async () => {
    // White knight on b1 can only reach a3/c3 from the start position — b3 is
    // not a knight move, so this attempt must be a silent no-op.
    await expect(pieceAt(white, 'b1')).toHaveAttribute('data-piece', 'wN');
    await movePiece(white, 'b1', 'b3');
    await expect(pieceAt(white, 'b1')).toHaveAttribute('data-piece', 'wN');
    await expect(pieceAt(white, 'b3')).toHaveCount(0);
    await expect(white.getByTestId('chess-history')).toContainText('Not a move played yet.');
    await expect(white.getByTestId('chess-turn')).toContainText('Your move');
  });

  await test.step("fool's mate opening: f3, e5", async () => {
    await movePiece(white, 'f2', 'f3');
    await expect(black.getByTestId('chess-turn')).toContainText('Your move');

    await movePiece(black, 'e7', 'e5');
    await expect(white.getByTestId('chess-turn')).toContainText('Your move');
  });

  await test.step('spectator joins by door code mid-game, landing on the bench automatically', async () => {
    // The lobby already seats its 2 max players, so this 3rd join can only
    // ever be a spectator (server-enforced) — proven by getting a live board
    // immediately rather than a lobby/seat-picker screen.
    spectator = await joinTable(browser, spectatorName, code);
    await expect(spectator.getByTestId('chess-square-e5')).toBeVisible();
    await expect(pieceAt(spectator, 'e5')).toHaveAttribute('data-piece', 'bP');
  });

  await test.step('spectator watches the mating moves appear live, then the checkmate banner on every page', async () => {
    await movePiece(white, 'g2', 'g4');
    await expect(pieceAt(spectator, 'g4')).toHaveAttribute('data-piece', 'wP');

    // The mating move ends the match; the shell tears down the live board the
    // instant `gameEnded` arrives, so the landing square isn't reliably
    // observable here — the checkmate banner below is the real assertion.
    await movePiece(black, 'd8', 'h4');

    await expectGameOver(white, 'Cobalt Hare wins');
    await expectGameOver(black, 'Cobalt Hare wins');
    await expectGameOver(spectator, 'Cobalt Hare wins');
  });

  await test.step('a quick second game ends by resignation (arm, then confirm)', async () => {
    await startGame(white); // "Another round?"
    await expect(white.getByTestId('chess-history')).toContainText('Not a move played yet.');

    await movePiece(white, 'e2', 'e4');
    await expect(black.getByTestId('chess-turn')).toContainText('Your move');

    const resign = black.getByTestId('chess-resign');
    await resign.click();
    await resign.click();

    await expectGameOver(white, 'Saffron Finch wins');
    await expectGameOver(black, 'Saffron Finch wins');
  });
});
