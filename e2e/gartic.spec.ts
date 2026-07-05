import { test, expect, type Locator, type Page } from '@playwright/test';
import {
  createLobby,
  dragStroke,
  enterAsGuest,
  expectGameOver,
  joinTable,
  startGame,
} from './helpers';

/**
 * Gartic Phone (3 players): write -> draw -> describe -> reveal -> ended.
 * See docs/games/gartic.md — seat 0 (here, the host, A) drives the reveal
 * ("the projectionist"); with 3 players there is exactly one draw round and
 * one describe round (N-1 = 2 passing rounds) before reveal.
 *
 * Album index == seat == write-phase author, since round 0 assigns every
 * seat its own album (see engine.ts `assignedAlbum`). Join order seats
 * players in order (see lobby.ts `seatedMembers`), so A=seat0, B=seat1,
 * C=seat2 — album 0 is A's telephone, album 1 is B's, album 2 is C's.
 */

const PHASE = (page: Page): Locator => page.getByTestId('gartic-phase');
const WAITING = (page: Page): Locator => page.getByTestId('gartic-waiting');
const REVEAL_ITEMS = (page: Page): Locator => page.locator('.gartic-item');
const STAGE_TITLE = (page: Page): Locator => page.locator('.gartic-stage__title');

async function fillAndSubmit(page: Page, inputTestId: string, text: string): Promise<void> {
  await page.getByTestId(inputTestId).fill(text);
  await page.getByTestId('gartic-submit-text').click();
}

async function submitOneStrokeDrawing(page: Page): Promise<void> {
  const canvas = page.getByTestId('gartic-canvas').locator('canvas');
  await expect(canvas).toBeVisible();
  await dragStroke(page, canvas, { xFrac: 0.2, yFrac: 0.25 }, { xFrac: 0.7, yFrac: 0.6 });
  await page.getByTestId('gartic-submit-drawing').click();
}

test.describe('gartic phone', () => {
  test('write, draw, describe, reveal, and ended — 3 players', async ({ browser }) => {
    const aName = 'Host Heron';
    const bName = 'Second Seat';
    const cName = 'Third Chair';

    const promptA = 'a duel at dawn';
    const promptB = 'three raccoons in a trenchcoat';
    const promptC = 'regret';
    const caption = 'something noble';

    let pageA!: Page;
    let pageB!: Page;
    let pageC!: Page;

    await test.step('setup: 3-seat table, host deals in', async () => {
      pageA = await enterAsGuest(browser, aName);
      const code = await createLobby(pageA, 'gartic', 'private');
      pageB = await joinTable(browser, bName, code);
      pageC = await joinTable(browser, cName, code);

      await startGame(pageA);

      await expect(PHASE(pageA)).toHaveText('Write');
      await expect(PHASE(pageB)).toHaveText('Write');
      await expect(PHASE(pageC)).toHaveText('Write');
    });

    await test.step('1. write: distinct prompts; waiting strip reflects progress', async () => {
      await fillAndSubmit(pageA, 'gartic-prompt-input', promptA);
      // A submitted first — A's own page should now show it waiting on the
      // other two (not a generic "submitted" state; the count moved).
      await expect(WAITING(pageA)).toContainText('1 of 3 in');

      await fillAndSubmit(pageB, 'gartic-prompt-input', promptB);
      await expect(WAITING(pageA)).toContainText('2 of 3 in');

      await fillAndSubmit(pageC, 'gartic-prompt-input', promptC);

      // All three submitted -> round auto-advances (no deadline wait).
      await expect(PHASE(pageA)).toHaveText('Draw');
      await expect(PHASE(pageB)).toHaveText('Draw');
      await expect(PHASE(pageC)).toHaveText('Draw');
    });

    await test.step('2. draw: each is handed a prompt that is NOT their own (chain rotation)', async () => {
      const assignmentOf = async (page: Page): Promise<string> =>
        (await page.locator('.gartic-assignment').textContent()) ?? '';

      expect(await assignmentOf(pageA)).not.toContain(promptA);
      expect(await assignmentOf(pageB)).not.toContain(promptB);
      expect(await assignmentOf(pageC)).not.toContain(promptC);

      await submitOneStrokeDrawing(pageA);
      await expect(WAITING(pageA)).toContainText('1 of 3 in');
      await submitOneStrokeDrawing(pageB);
      await submitOneStrokeDrawing(pageC);

      await expect(PHASE(pageA)).toHaveText('Describe');
      await expect(PHASE(pageB)).toHaveText('Describe');
      await expect(PHASE(pageC)).toHaveText('Describe');
    });

    await test.step('3. describe: caption the drawing shown, all submit', async () => {
      await fillAndSubmit(pageA, 'gartic-caption-input', caption);
      await fillAndSubmit(pageB, 'gartic-caption-input', caption);
      await fillAndSubmit(pageC, 'gartic-caption-input', caption);

      await expect(PHASE(pageA)).toHaveText('Reveal');
      await expect(PHASE(pageB)).toHaveText('Reveal');
      await expect(PHASE(pageC)).toHaveText('Reveal');
    });

    await test.step('4. reveal: only the projectionist (seat 0 / A) drives it', async () => {
      // Never available to non-seat-0 pages, from the very first reveal frame.
      await expect(pageB.getByTestId('gartic-reveal-next')).toHaveCount(0);
      await expect(pageC.getByTestId('gartic-reveal-next')).toHaveCount(0);
      await expect(pageB.getByTestId('gartic-finish')).toHaveCount(0);
      await expect(pageC.getByTestId('gartic-finish')).toHaveCount(0);
      await expect(pageA.getByTestId('gartic-reveal-next')).toBeVisible();

      // 3 players * 3 items/album = 9 leaf reveal steps, worked out from the
      // engine's cursor arithmetic (album*n+step): album 0 (A) fills across
      // steps 1-3, album 1 (B) across 4-6, album 2 (C) across 7-9. Watched
      // from B's page — a page that is never the one clicking "next".
      const steps: readonly { owner: string; count: number }[] = [
        { owner: aName, count: 1 },
        { owner: aName, count: 2 },
        { owner: aName, count: 3 },
        { owner: bName, count: 1 },
        { owner: bName, count: 2 },
        { owner: bName, count: 3 },
        { owner: cName, count: 1 },
        { owner: cName, count: 2 },
        { owner: cName, count: 3 },
      ];

      for (const [i, step] of steps.entries()) {
        await pageA.getByTestId('gartic-reveal-next').click();
        await expect(STAGE_TITLE(pageB)).toContainText(step.owner);
        // Reveal items appear progressively — the count grows within an
        // album's own three steps (resets only when a new album comes up).
        await expect(REVEAL_ITEMS(pageB)).toHaveCount(step.count);
        // The projection stays seat-0-only at every step.
        await expect(pageB.getByTestId('gartic-reveal-next')).toHaveCount(0);

        if (i === 3) {
          // Steps index 3 == the first item of B's album just arrived:
          // chain integrity, user-visibly — the album that starts with B's
          // prompt shows B's prompt text as its very first item.
          await expect(REVEAL_ITEMS(pageB).first()).toContainText(promptB);
        }
      }

      // All 9 steps shown -> only "finish" remains; still seat-0-only.
      await expect(pageA.getByTestId('gartic-reveal-next')).toHaveCount(0);
      await expect(pageA.getByTestId('gartic-finish')).toBeVisible();
      await expect(pageB.getByTestId('gartic-reveal-next')).toHaveCount(0);
      await expect(pageC.getByTestId('gartic-reveal-next')).toHaveCount(0);
      await expect(pageB.getByTestId('gartic-finish')).toHaveCount(0);
      await expect(pageC.getByTestId('gartic-finish')).toHaveCount(0);
    });

    await test.step('5. finish: ended album browse on all pages, then game over', async () => {
      // BUG (fixed in the gartic engine): `finish` used to make status()
      // report ended immediately, so the hub tore the match down in the same
      // action and the browsable ended view never painted. The 'ended' phase
      // is now a still-active epilogue; seat 0 closes it with a second
      // `finish` (or a 60s browse deadline auto-closes it).
      await pageA.getByTestId('gartic-finish').click();

      await expect(PHASE(pageA)).toHaveText('Curtain');
      await expect(PHASE(pageB)).toHaveText('Curtain');
      await expect(PHASE(pageC)).toHaveText('Curtain');

      // Browse every album from a non-driving page — default is album 0 (A).
      await expect(pageC.getByTestId('gartic-album-item-0')).toBeVisible();
      await expect(pageC.getByTestId('gartic-album-item-1')).toBeVisible();
      await expect(pageC.getByTestId('gartic-album-item-2')).toBeVisible();
      await expect(STAGE_TITLE(pageC)).toContainText(aName);
      await expect(REVEAL_ITEMS(pageC).first()).toContainText(promptA);

      await pageC.getByTestId('gartic-album-item-1').click();
      await expect(STAGE_TITLE(pageC)).toContainText(bName);
      // Chain integrity + alternation, as the user sees it: B's album opens
      // with B's prompt and runs text -> drawing -> text.
      await expect(REVEAL_ITEMS(pageC)).toHaveCount(3);
      await expect(REVEAL_ITEMS(pageC).first()).toContainText(promptB);
      await expect(REVEAL_ITEMS(pageC).nth(0)).toHaveClass(/gartic-item--text/);
      await expect(REVEAL_ITEMS(pageC).nth(1)).toHaveClass(/gartic-item--drawing/);
      await expect(REVEAL_ITEMS(pageC).nth(2)).toHaveClass(/gartic-item--text/);
      await expect(REVEAL_ITEMS(pageC).nth(2)).toContainText(caption);

      await pageC.getByTestId('gartic-album-item-2').click();
      await expect(STAGE_TITLE(pageC)).toContainText(cName);
      await expect(REVEAL_ITEMS(pageC).first()).toContainText(promptC);

      // Closing the album is seat-0-only, like the rest of the projection.
      await expect(pageB.getByTestId('gartic-finish')).toHaveCount(0);
      await expect(pageC.getByTestId('gartic-finish')).toHaveCount(0);
      await pageA.getByTestId('gartic-finish').click();

      await expectGameOver(pageA, /telephone is broken beyond repair/i);
      await expectGameOver(pageB, /telephone is broken beyond repair/i);
      await expectGameOver(pageC, /telephone is broken beyond repair/i);
    });
  });
});
