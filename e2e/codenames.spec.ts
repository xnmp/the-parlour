import { test, expect, type Page } from '@playwright/test';
import { enterAsGuest, createLobby, joinTable, startGame, expectGameOver } from './helpers';

/**
 * Codenames (4 players): two teams of two, one spymaster + one operative
 * each. Spymasters see the board's true colors on their own page only, via
 * `data-key` on each still-hidden card (packages/web/src/games/codenames/
 * Card.tsx) — the same redaction the server enforces in the View (view.ts
 * only includes `key` for the viewer's own spymaster seat).
 *
 * Seat/team/role assignment is shuffled per match, so nothing here computes
 * it: every hidden fact is discovered from the page that legitimately sees
 * it, then acted on from the page that is meant to act.
 *
 * The win script is two turns, all guesses correct by construction:
 *   turn 1 — starting team's spymaster clues its full set; its operative
 *            reveals all but one own card, then ends guessing (turn flip);
 *   turn 2 — the other team clues and sweeps all 8 of its cards → wins.
 */

type Team = 'red' | 'blue';
type Role = 'spymaster' | 'operative';

interface Seat {
  page: Page;
  name: string;
  role: Role;
  team: Team;
}

const TEAM_CAP: Record<Team, string> = { red: 'Red', blue: 'Blue' };

/** Spymaster-only badge (Codenames.tsx) — the DOM's "you hold the key" tell. */
async function readRole(page: Page): Promise<Role> {
  const count = await page.getByTestId('codenames-key-badge').count();
  return count > 0 ? 'spymaster' : 'operative';
}

/** The "you" ring (PlayerChip) only ever appears in one team's roster panel. */
async function readTeam(page: Page): Promise<Team> {
  const onRed = await page.getByTestId('codenames-roster-red').locator('.chip--you').count();
  return onRed > 0 ? 'red' : 'blue';
}

/** Whose turn it is, read from the turn badge's public text (any page). */
async function currentTurnTeam(anyPage: Page): Promise<Team> {
  const text = await anyPage.getByTestId('codenames-turn').locator('.badge').first().textContent();
  return text?.startsWith('Red') ? 'red' : 'blue';
}

/**
 * Indices of `team`'s still-hidden words, read from its own spymaster's
 * `data-key` attributes — the one page allowed to see them.
 */
async function ownUnrevealedIndices(spymaster: Page, team: Team): Promise<number[]> {
  const hinted = spymaster.locator(`[data-key="${team}"]`);
  const n = await hinted.count();
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const testId = await hinted.nth(i).getAttribute('data-testid');
    const match = testId?.match(/^codenames-card-(\d+)$/);
    if (match) indices.push(Number(match[1]));
  }
  return indices.sort((a, b) => a - b);
}

/** Give a clue from the spymaster's form and wait until the guess stage lands. */
async function giveClue(spymaster: Page, operative: Page, count: number): Promise<void> {
  await spymaster.getByTestId('codenames-clue-word').fill('FRIENDS');
  await spymaster.getByTestId('codenames-clue-count').fill(String(count));
  await spymaster.getByTestId('codenames-clue-submit').click();
  // The guess stage has arrived on the operative's client when its
  // end-guessing control renders (active-team operatives only).
  await expect(operative.getByTestId('codenames-end-guessing')).toBeVisible();
}

/** Click one card as the operative and wait for the server-acked flip. */
async function guessCard(operative: Page, index: number): Promise<void> {
  const card = operative.getByTestId(`codenames-card-${index}`);
  await card.click();
  await expect(card).toHaveClass(/cn-card--revealed/);
}

test('codenames: 4-player match — role/team discovery, key redaction, illegal guess, win', async ({
  browser,
}) => {
  const names = ['Rowan Vale', 'Sable Finch', 'Marlow Quill', 'Ives Thorn'];

  const host = await enterAsGuest(browser, names[0]!);
  const code = await createLobby(host, 'codenames', 'private');
  const guests = await Promise.all(names.slice(1).map((name) => joinTable(browser, name, code)));
  const pages = [host, ...guests];

  await test.step('deal the hand in', async () => {
    await startGame(host);
    for (const page of pages) {
      await expect(page.getByTestId('codenames-board')).toBeVisible();
    }
  });

  let seats: Seat[] = [];
  await test.step('1. discover each page role/team from its own DOM', async () => {
    seats = await Promise.all(
      pages.map(async (page, i) => ({
        page,
        name: names[i]!,
        role: await readRole(page),
        team: await readTeam(page),
      })),
    );

    for (const team of ['red', 'blue'] as const) {
      const teamSeats = seats.filter((s) => s.team === team);
      expect(teamSeats).toHaveLength(2);
      expect(teamSeats.filter((s) => s.role === 'spymaster')).toHaveLength(1);
      expect(teamSeats.filter((s) => s.role === 'operative')).toHaveLength(1);
    }
  });

  const spymasterOf = (team: Team): Page =>
    seats.find((s) => s.team === team && s.role === 'spymaster')!.page;
  const operativeOf = (team: Team): Page =>
    seats.find((s) => s.team === team && s.role === 'operative')!.page;

  await test.step('2. redaction: no key data attribute anywhere on operative pages', async () => {
    for (const seat of seats.filter((s) => s.role === 'operative')) {
      await expect(seat.page.locator('[data-key]')).toHaveCount(0);
    }
  });

  const teamA = await currentTurnTeam(host);
  const teamB: Team = teamA === 'red' ? 'blue' : 'red';

  await test.step('3. illegal interaction: an operative cannot guess during the clue stage', async () => {
    const operative = operativeOf(teamA);

    // The clue form only ever renders for the active spymaster.
    await expect(operative.getByTestId('codenames-clue-form')).toHaveCount(0);

    const card = operative.getByTestId('codenames-card-0');
    await expect(card).toBeDisabled();
    await card.click({ force: true }).catch(() => {});
    await expect(card).not.toHaveClass(/cn-card--revealed/);
    await expect(operative.getByTestId('codenames-clue-banner')).toHaveCount(0);
  });

  await test.step("4a. starting team's turn: clue, reveal all but one, end guessing", async () => {
    const indicesA = await ownUnrevealedIndices(spymasterOf(teamA), teamA);
    expect(indicesA).toHaveLength(9); // the starting team always has 9 cards

    await giveClue(spymasterOf(teamA), operativeOf(teamA), indicesA.length);

    // The clue is public: another player's page shows the banner (sync check).
    await expect(spymasterOf(teamB).getByTestId('codenames-clue-banner')).toContainText(
      'FRIENDS',
    );

    for (const index of indicesA.slice(0, -1)) {
      await guessCard(operativeOf(teamA), index);
    }
    await operativeOf(teamA).getByTestId('codenames-end-guessing').click();

    // Turn flips to the other team on everyone's pages.
    await expect(spymasterOf(teamB).getByTestId('codenames-turn')).toContainText(
      `${TEAM_CAP[teamB]}'s turn`,
    );
  });

  await test.step("4b. other team's turn: clue and sweep every own card to win", async () => {
    const indicesB = await ownUnrevealedIndices(spymasterOf(teamB), teamB);
    expect(indicesB).toHaveLength(8);

    await giveClue(spymasterOf(teamB), operativeOf(teamB), indicesB.length);

    for (const index of indicesB) {
      await guessCard(operativeOf(teamB), index);
    }
  });

  await test.step('5. the win shows on all four pages, then the shell result', async () => {
    for (const page of pages) {
      const banner = page.getByTestId('codenames-winner');
      await expect(banner).toBeVisible();
      await expect(banner).toContainText(`${TEAM_CAP[teamB]} team finds their last agent`);
    }
    for (const page of pages) {
      await expectGameOver(page, `${TEAM_CAP[teamB]} team finds their last agent`);
    }
  });
});
