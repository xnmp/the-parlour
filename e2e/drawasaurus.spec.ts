import { test, expect, type Page } from '@playwright/test';
import { createLobby, enterAsGuest, expectGameOver, joinTable, startGame } from './helpers';

/**
 * Drawasaurus (2 players): plays a full 3-round match (6 turns — every
 * seated player draws once per round) via the game's own real fast path —
 * the drawer picks the first offered word within the 10s window, draws one
 * stroke, and the sole eligible guesser sends one public wrong guess before
 * the correct one, which ends the drawing phase early (all-guessed).
 *
 * The drawer's word is plainly visible in their own header while drawing
 * (`.dz-header__word`) — no seam needed, per docs/SPEC-e2e.md's
 * discover-then-act rule: we read it off the drawer's page and script the
 * guesser from there. Shell chat is hidden for this game (`hideShellChat`);
 * guesses/chat live entirely in the game's own guess feed (`.dz-guess__line`).
 */

const TOTAL_TURNS = 6; // 3 rounds x 2 players
const WRONG_GUESS = 'zzz-not-the-word-zzz';

function guessLines(page: Page) {
  return page.locator('.dz-guess__line');
}

function guessLineTexts(page: Page): Promise<string[]> {
  return guessLines(page).allTextContents();
}

/**
 * The guess feed accumulates for the whole match (never resets per turn),
 * and the same wrong-guess text is reused every turn — so always target the
 * newest matching line, not "the" matching line.
 */
function guessLine(page: Page, text: string | RegExp) {
  return guessLines(page).filter({ hasText: text }).last();
}

/** Whichever page currently shows word-choice cards is this turn's drawer. */
async function identifyDrawer(pageA: Page, pageB: Page): Promise<{ drawer: Page; guesser: Page }> {
  const choiceA = pageA.getByTestId('draw-word-choice-0');
  const choiceB = pageB.getByTestId('draw-word-choice-0');
  await Promise.race([choiceA.waitFor({ state: 'visible' }), choiceB.waitFor({ state: 'visible' })]);
  return (await choiceA.isVisible()) ? { drawer: pageA, guesser: pageB } : { drawer: pageB, guesser: pageA };
}

/** The drawer's own header shows the chosen word plainly while drawing. */
async function readDrawerWord(drawerPage: Page): Promise<string> {
  const el = drawerPage.locator('.dz-header__word');
  await expect(el).toBeVisible();
  const text = (await el.textContent())?.trim();
  if (!text) throw new Error('drawasaurus e2e: could not read the drawer word');
  return text;
}

/** One dragged stroke across the canvas — exercises the real drawing action. */
async function dragOneStroke(drawerPage: Page): Promise<void> {
  const box = await drawerPage.getByTestId('draw-canvas').boundingBox();
  if (!box) throw new Error('drawasaurus e2e: canvas not found');
  const x1 = box.x + box.width * 0.25;
  const y1 = box.y + box.height * 0.25;
  const x2 = box.x + box.width * 0.6;
  const y2 = box.y + box.height * 0.55;
  await drawerPage.mouse.move(x1, y1);
  await drawerPage.mouse.down();
  await drawerPage.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
  await drawerPage.mouse.move(x2, y2, { steps: 4 });
  await drawerPage.mouse.up();
}

async function sendGuess(page: Page, text: string): Promise<void> {
  await page.getByTestId('draw-guess-input').fill(text);
  await page.getByTestId('draw-guess-send').click();
}

test('drawasaurus: 2 players play a full 3-round match to a podium finish', async ({ browser }) => {
  const aName = 'Amber Finch';
  const bName = 'Cedar Wolf';

  const pageA = await enterAsGuest(browser, aName);
  const code = await createLobby(pageA, 'drawasaurus', 'private');
  const pageB = await joinTable(browser, bName, code);

  await startGame(pageA);

  for (let turn = 1; turn <= TOTAL_TURNS; turn++) {
    await test.step(`turn ${turn} of ${TOTAL_TURNS}`, async () => {
      const { drawer, guesser } = await identifyDrawer(pageA, pageB);
      // The guess feed is one shared, cumulative stream for the whole match
      // (never cleared per turn), and a word can legitimately recur across
      // unrelated turns — including in the guesser's own private "You got
      // it" line from a past turn where they'd guessed that same word. So
      // "never leaked before this turn's guess" is only checked against
      // lines added THIS turn, not the full history.
      const linesBeforeTurn = (await guessLineTexts(guesser)).length;

      // 10s choose window — act fast, first offered word.
      await drawer.getByTestId('draw-word-choice-0').click();
      await expect(drawer.getByTestId('draw-phase')).toHaveText('At the easel');

      const word = await readDrawerWord(drawer);

      await dragOneStroke(drawer);

      // Public wrong guess: visible on both pages (shared stream).
      await sendGuess(guesser, WRONG_GUESS);
      await expect(guessLine(drawer, WRONG_GUESS)).toBeVisible();
      await expect(guessLine(guesser, WRONG_GUESS)).toBeVisible();

      // The word must never have leaked to the guesser before they guess it,
      // this turn.
      const linesThisTurnSoFar = (await guessLineTexts(guesser)).slice(linesBeforeTurn);
      for (const line of linesThisTurnSoFar) {
        expect(line).not.toContain(word);
      }

      // Correct guess — sole eligible guesser, so this ends the turn early.
      await sendGuess(guesser, word);

      const success = /guessed the word!.*\(\+\d+\)/;
      await expect(guessLine(drawer, success)).toBeVisible();
      await expect(guessLine(guesser, success)).toBeVisible();

      await expect(drawer.getByTestId('draw-reveal-word')).toHaveText(word);
      await expect(guesser.getByTestId('draw-reveal-word')).toHaveText(word);
    });
  }

  // The podium ('ended' phase) lingers for a few seconds before the engine
  // reports the match over and the shell swaps in its own result banner —
  // so read the final tally now, before expectGameOver.
  await expect(pageA.getByTestId('draw-result')).toBeVisible();
  await expect(pageB.getByTestId('draw-result')).toBeVisible();

  const rows = await pageA.getByTestId('draw-result').locator('tbody tr').all();
  expect(rows).toHaveLength(2);
  for (const row of rows) {
    const scoreText = await row.locator('td').nth(2).textContent();
    expect(Number(scoreText)).toBeGreaterThan(0);
  }

  await expectGameOver(pageA);
  await expectGameOver(pageB);
});
