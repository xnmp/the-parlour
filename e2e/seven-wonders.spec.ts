import { test, expect, type Page } from '@playwright/test';
import { createLobby, enterAsGuest, expectGameOver, joinTable, startGame } from './helpers';

/**
 * 7 Wonders (3 players): all three discard-for-coins every turn (always
 * legal, regardless of affordability) through all 3 ages — 18 turns, 54
 * picks total. Along the way we prove two mechanics that only show up in
 * multiplayer: hands actually rotate between real browser sessions, and a
 * pick can be resubmitted before the turn resolves. Coins-only play means
 * every scoring category but treasury stays at zero for all three, which
 * makes the final tally a clean, assertable 3-way tie.
 */

const ROMAN = ['', 'I', 'II', 'III'] as const;

/** Open a hand card, choose Discard, and confirm — always legal. */
async function pickDiscard(page: Page, handIndex: number): Promise<void> {
  await page.getByTestId(`sw-hand-card-${handIndex}`).click();
  await page.getByTestId('sw-action-discard').click();
  await page.getByTestId('sw-confirm').click();
}

/** The card name printed on one of the viewer's own hand cards. */
async function cardNameAt(page: Page, handIndex: number): Promise<string> {
  const name = await page.getByTestId(`sw-hand-card-${handIndex}`).locator('.sw-card__name').textContent();
  if (!name?.trim()) throw new Error(`no card name at hand index ${handIndex}`);
  return name.trim();
}

/** Every card name currently in the viewer's hand. */
function handNames(page: Page): Promise<string[]> {
  return page.locator('[data-testid^="sw-hand-card-"] .sw-card__name').allTextContents();
}

/**
 * The display name of the opponent tagged "west" on this page — i.e. the
 * seat that receives this viewer's remaining hand once Age I's turn
 * resolves (left neighbour = seat + 1, per the engine's own convention).
 */
async function westNeighborName(page: Page): Promise<string> {
  const board = page.locator('[data-testid^="sw-player-"]').filter({ hasText: 'west' });
  const name = await board.locator('.sw-board__name').textContent();
  return name?.trim() ?? '';
}

/**
 * On failure mid-grind, log each page's visible state (phase prompt, error
 * toasts, hand) before rethrowing — a lost pick or an engine rejection is
 * invisible in the bare "turn never advanced" expect message otherwise.
 */
async function dumpPages(pages: Page[], label: string): Promise<void> {
  for (const [i, p] of pages.entries()) {
    const read = (loc: ReturnType<Page['locator']>): Promise<string> =>
      loc.textContent({ timeout: 1_000 }).then((t) => t ?? '<empty>').catch(() => '<gone>');
    const phase = await read(p.getByTestId('sw-phase'));
    const turn = await read(p.getByTestId('sw-turn'));
    const toasts = await p.locator('.toast__msg').allTextContents().catch(() => []);
    console.log(`[7w ${label}] page[${i}] turn="${turn}" phase="${phase}" toasts=${JSON.stringify(toasts)}`);
  }
}

test.describe('7 Wonders: multiplayer draft', () => {
  test('hand rotation, pick resubmission, and a full 3-age coins-only grind to the scorecard', async ({
    browser,
  }) => {
    const aName = 'Ansel Marrow';
    const bName = 'Brenna Kestrel';
    const cName = 'Corvin Thale';

    const pageA = await enterAsGuest(browser, aName);
    const code = await createLobby(pageA, 'seven-wonders', 'private');
    const pageB = await joinTable(browser, bName, code);
    const pageC = await joinTable(browser, cName, code);
    const pages = [pageA, pageB, pageC];

    // Surface any real client crash as a test failure, not a silent hang.
    const pageErrors: string[] = [];
    for (const p of pages) {
      p.on('pageerror', (e) => pageErrors.push(`${e.message}`));
    }

    await startGame(pageA);
    for (const p of pages) {
      await expect(p.getByTestId('sw-phase')).toBeVisible();
      await expect(p.getByTestId('sw-age')).toHaveText('AgeI');
      await expect(p.getByTestId('sw-turn')).toContainText('1/6');
    }

    let westPage!: Page;
    let rotatingCard = '';

    await test.step('turn 1: hand rotation across real sessions + pick resubmission', async () => {
      // Record a card A will NOT play, and identify A's real left neighbour
      // (the "west" tag) — the seat that must hold it come turn 2.
      rotatingCard = await cardNameAt(pageA, 2);
      const westName = await westNeighborName(pageA);
      westPage = westName === bName ? pageB : westName === cName ? pageC : (() => {
        throw new Error(`unexpected west-neighbour name on A's page: "${westName}"`);
      })();

      // A: a single, ordinary discard on a different card (index 0).
      await pickDiscard(pageA, 0);

      // B: pick discard on card 0 first...
      await pickDiscard(pageB, 0);
      await expect(pageB.getByTestId('sw-waiting')).toContainText('You’re committed');
      await expect(pageB.getByTestId('sw-waiting').locator('.chip')).toHaveCount(1); // only C left

      // ...then re-pick card 1 before C submits. No error, still just waiting on C.
      await pageB.getByTestId('sw-hand-card-1').click();
      await pageB.getByTestId('sw-action-discard').click();
      await pageB.getByTestId('sw-confirm').click();
      await expect(pageB.getByTestId('sw-waiting')).toContainText('You’re committed');
      await expect(pageB.getByTestId('sw-waiting').locator('.chip')).toHaveCount(1);

      // C submits — all three in; the turn resolves for everyone.
      await pickDiscard(pageC, 0);
      for (const p of pages) await expect(p.getByTestId('sw-turn')).toContainText('2/6');

      // The card A held onto rotated left (seat+1) into the real neighbour's hand.
      await expect
        .poll(() => handNames(westPage))
        .toContain(rotatingCard);
    });

    await test.step('grind: discard-for-coins every remaining turn through Age III', async () => {
      for (let age = 1 as 1 | 2 | 3; age <= 3; age++) {
        const firstTurn = age === 1 ? 2 : 1; // age I turn 1 handled above
        for (let turn = firstTurn; turn <= 6; turn++) {
          for (const p of pages) await pickDiscard(p, 0);

          if (turn === 6) {
            // Military interlude fires at every age end, including Age III
            // (the engine's ended-screen linger keeps it visible even then).
            try {
              for (const p of pages) {
                await expect(p.getByRole('dialog', { name: /military resolution/i })).toBeVisible();
              }
            } catch (e) {
              await dumpPages(pages, `age ${age} military`);
              throw e;
            }
            for (const p of pages) await p.getByRole('button', { name: 'Onward' }).click();
            if (age < 3) {
              for (const p of pages) {
                await expect(p.getByTestId('sw-age')).toHaveText(`Age${ROMAN[age + 1]}`);
                await expect(p.getByTestId('sw-turn')).toContainText('1/6');
              }
            }
          } else {
            try {
              for (const p of pages) await expect(p.getByTestId('sw-turn')).toContainText(`${turn + 1}/6`);
            } catch (e) {
              await dumpPages(pages, `age ${age} turn ${turn}`);
              throw e;
            }
          }
        }
      }
    });

    await test.step('end: parchment scorecard, crowned winners, and expectGameOver everywhere', async () => {
      // Coins-only play (no builds, no wonders, no trades): everyone banks
      // 3 + 18×3 = 57 coins, every category but treasury is 0, and the match
      // is a clean, deterministic 3-way tie at floor(57/3) = 19 points. The
      // engine's ended-screen linger keeps the game view up long enough for
      // players (and this test) to actually see the tally.
      for (const p of pages) {
        const scorecard = p.getByTestId('sw-scorecard');
        await expect(scorecard).toBeVisible();
        await expect(p.getByTestId('sw-winner')).toContainText('share the greatest civilization');
        await expect(p.getByTestId('sw-winner')).toContainText('19 points');
        for (const name of [aName, bName, cName]) {
          await expect(scorecard).toContainText(name);
        }
        const rows = scorecard.locator('.sw-score__table tbody tr');
        await expect(rows).toHaveCount(3);
        for (let i = 0; i < 3; i++) {
          const row = rows.nth(i);
          await expect(row).toHaveClass(/is-winner/); // 3-way tie: everyone crowned
          // Column 1 of SCORE_CATEGORIES is treasury ("Coins"): counts up to 19.
          await expect(row.locator('td').nth(1)).toHaveText('19');
        }
      }

      // Once the linger elapses, the shell's own result banner takes over.
      for (const p of pages) await expectGameOver(p, /share the greatest civilization — 19 points/);
      for (const p of pages) {
        for (const name of [aName, bName, cName]) {
          await expect(p.getByTestId('match-winners')).toContainText(name);
        }
      }
    });

    expect(pageErrors, `unexpected client-side errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
