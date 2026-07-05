import { test, expect, type Page } from '@playwright/test';
import { enterAsGuest, createLobby, joinTable, startGame, expectGameOver } from './helpers';

/**
 * Transfer Chess (Bughouse) — 4 players, 2 boards of 2, 2 teams. Seating is
 * fixed (packages/games/src/games/bughouse/rules.ts: SEAT_BOARD/SEAT_COLOR/
 * SEAT_PARTNER/SEAT_TEAM), so — unlike codenames' shuffled seats — every
 * page's role is known up front from join order alone:
 *
 *   seat 0 Alder — Board 1 (testid board-0) White, Team A, partner seat 1
 *   seat 1 Birch — Board 2 (testid board-1) Black, Team A, partner seat 0
 *   seat 2 Cedar — Board 1 (testid board-0) Black, Team B, partner seat 3
 *   seat 3 Dune  — Board 2 (testid board-1) White, Team B, partner seat 2
 *
 * Script (all moves on Board 1 unless noted):
 *   1.e4 d5 2.exd5 — the capture (scenario 2). Alder's partner is seat 1
 *     (Birch), not Cedar's partner (Dune/seat 3) — the pawn must land in
 *     exactly Birch's pocket.
 *   Dune (Board 2 White) then opens with 1.d4 while Board 1 is mid-game —
 *     simultaneity (scenario 1), asserted on Cedar's page: she plays Board 1
 *     and never touches Board 2, so seeing both boards' state update on her
 *     one page proves the two boards run live and independently.
 *   Birch now holds a pocket pawn (from the capture) and it's her move on
 *     her own board (Board 2, Black, since Dune just moved) — she drops it
 *     on e5 (scenario 4).
 *   Board 1 continues: 2...e6 (vacates e7 — see inline note) 3.Qh5 a6 4.Nf3
 *     b6 5.Ng5 c6 6.Qxf7# — checkmate, supported by the knight on g5 (not a
 *     bishop: Bc4's diagonal would be blocked by White's own pawn sitting
 *     on d5 since the capture) — team win banner on all four pages
 *     (scenario 3).
 */

const squareTestId = (board: 0 | 1, sq: string): string => `bughouse-${board}-square-${sq}`;
const pocketTestId = (seat: number, piece: string): string => `bughouse-pocket-${seat}-${piece}`;
const turnTestId = (board: 0 | 1): string => `bughouse-turn-${board}`;

function squareLoc(page: Page, board: 0 | 1, sq: string) {
  return page.getByTestId(squareTestId(board, sq));
}
function pocketLoc(page: Page, seat: number, piece: string) {
  return page.getByTestId(pocketTestId(seat, piece));
}
function turnLoc(page: Page, board: 0 | 1) {
  return page.getByTestId(turnTestId(board));
}

/**
 * Click your own piece, then its destination — exactly what a player does.
 * Waits for the your-turn sync first so nothing races the server round trip
 * (no arbitrary waits; auto-retrying `expect` is the sync point).
 */
async function move(page: Page, board: 0 | 1, from: string, to: string): Promise<void> {
  await expect(turnLoc(page, board)).toContainText('Your move');
  await squareLoc(page, board, from).click();
  await squareLoc(page, board, to).click();
}

/** Select a pocket piece, then drop it on an empty square, on your turn. */
async function drop(page: Page, board: 0 | 1, seat: number, piece: string, square: string): Promise<void> {
  await expect(turnLoc(page, board)).toContainText('Your move');
  await pocketLoc(page, seat, piece).click();
  await squareLoc(page, board, square).click();
}

test('bughouse: simultaneity, capture-to-partner-pocket, a drop, and team checkmate', async ({ browser }) => {
  const alderName = 'Alder Finch'; // seat 0, host — Board 1 White, Team A
  const birchName = 'Birch Otter'; // seat 1 — Board 2 Black, Team A (Alder's partner)
  const cedarName = 'Cedar Hawk'; // seat 2 — Board 1 Black, Team B (Dune's partner)
  const duneName = 'Dune Wolf'; // seat 3 — Board 2 White, Team B

  let alder!: Page;
  let birch!: Page;
  let cedar!: Page;
  let dune!: Page;
  let code = '';

  await test.step('setup: four seats, game dealt', async () => {
    alder = await enterAsGuest(browser, alderName);
    code = await createLobby(alder, 'bughouse', 'private');
    birch = await joinTable(browser, birchName, code); // seat 1, in join order
    cedar = await joinTable(browser, cedarName, code); // seat 2
    dune = await joinTable(browser, duneName, code); // seat 3

    await startGame(alder);

    for (const page of [alder, birch, cedar, dune]) {
      await expect(page.getByTestId('bughouse-board-0')).toBeVisible();
      await expect(page.getByTestId('bughouse-board-1')).toBeVisible();
    }

    await expect(turnLoc(alder, 0)).toContainText('Your move');
    await expect(turnLoc(cedar, 0)).toContainText(`Waiting on ${alderName}`);
    await expect(turnLoc(dune, 1)).toContainText('Your move');
    await expect(turnLoc(birch, 1)).toContainText(`Waiting on ${duneName}`);
  });

  await test.step('capture routes to the capturing player’s partner’s pocket — scenario 2 (1.e4 d5 2.exd5)', async () => {
    await move(alder, 0, 'e2', 'e4');
    await move(cedar, 0, 'd7', 'd5');
    await move(alder, 0, 'e4', 'd5'); // exd5 — Alder captures Cedar's pawn

    // Alder's partner is seat 1 (Birch) — the pawn must land there, and
    // nowhere else (not seat 3, Cedar's actual partner).
    await expect(pocketLoc(birch, 1, 'p')).toHaveAttribute('aria-label', /1 pawn/);
    await expect(pocketLoc(dune, 3, 'p')).toHaveAttribute('aria-label', /0 pawns/);
  });

  await test.step('simultaneity: Dune opens Board 2 while Board 1 is mid-game — both visible on Cedar’s page — scenario 1', async () => {
    await move(dune, 1, 'd2', 'd4');

    // Cedar only ever plays Board 1. Seeing Board 1 still live (her move
    // next) *and* Board 2 having independently advanced to Birch's move —
    // both on her one page — proves the two boards run simultaneously with
    // no shared turn.
    await expect(turnLoc(cedar, 0)).toContainText('Your move');
    await expect(turnLoc(cedar, 1)).toContainText(`${birchName} to move`);
  });

  await test.step('drop: Birch spends her pocket pawn on her own board, her own turn — scenario 4', async () => {
    await expect(squareLoc(birch, 1, 'e5').locator('svg')).toHaveCount(0);

    await drop(birch, 1, 1, 'p', 'e5');

    await expect(squareLoc(birch, 1, 'e5').locator('svg')).toBeVisible();
    // Sync check on a bystander's page — Cedar never touches Board 2.
    await expect(squareLoc(cedar, 1, 'e5').locator('svg')).toBeVisible();
    await expect(pocketLoc(birch, 1, 'p')).toHaveAttribute('aria-label', /0 pawns/);
  });

  await test.step('Board 1 continues to a forced checkmate — team win banner on all four pages — scenario 3', async () => {
    // e6 vacates e7 so the mating queen's rank attack from f7 carries
    // through to also cover d7 (d7 is otherwise empty here — its original
    // pawn was captured above). The classic Bc4 diagonal isn't available in
    // this line (blocked by White's own pawn that landed on d5 from the
    // capture), so the queen is instead defended by the knight on g5.
    await move(cedar, 0, 'e7', 'e6');
    await move(alder, 0, 'd1', 'h5'); // Qh5
    await move(cedar, 0, 'a7', 'a6');
    await move(alder, 0, 'g1', 'f3'); // Nf3
    await move(cedar, 0, 'b7', 'b6');
    await move(alder, 0, 'f3', 'g5'); // Ng5
    await move(cedar, 0, 'c7', 'c6');
    await move(alder, 0, 'h5', 'f7'); // Qxf7# — mate, defended by Ng5

    // Note: the per-game "bughouse-result" banner (Bughouse.tsx) only ever
    // renders while the room is still `playing`; the hub flips lobby status
    // to 'open' in the very same action response that ends the match
    // (packages/server/src/hub.ts), so the shell swaps straight to its own
    // generic result stage — the per-game banner is never the observable
    // outcome here. The shared "match-result"/"match-summary" banner below,
    // whose text is built from the engine's own status() summary (naming
    // "Team A"/"Team B" explicitly), is the real, reliable assertion.
    for (const page of [alder, birch, cedar, dune]) {
      await expectGameOver(page, /Team A wins by checkmate on board 1/);
    }
  });
});
