import { test, expect, type Locator, type Page } from '@playwright/test';
import { createLobby, enterAsGuest, expectGameOver, joinTable, startGame } from './helpers';

/**
 * Hanabi (2 players): the redaction guarantee (you never see your own hand,
 * everyone else's is face-up), the clue economy (a color clue spends a
 * token and leaves a knowledge mark on the touched card), and the fastest
 * legitimate ending — three burned fuses, "the show is a disaster", score 0.
 *
 * The engine deals the first turn to a random seat, so every step below
 * discovers whose turn it actually is from the page rather than assuming a
 * fixed player goes first.
 */

const COLORS = ['red', 'yellow', 'green', 'blue', 'white'] as const;
type ColorName = (typeof COLORS)[number];

/**
 * The lone "other hand" panel's Nth card, as rendered face-up on `page`.
 * Player ids are opaque `p_<uuid>` strings assigned by the server — rather
 * than plumbing the real id through, this matches on the fixed prefix/suffix
 * of `hanabi-hand-{playerId}-card-{index}`, which is unambiguous in a
 * 2-player game (exactly one other seat).
 */
function otherHandCard(page: Page, index: number): Locator {
  return page.locator(`[data-testid^="hanabi-hand-"][data-testid$="-card-${index}"]`);
}

/** Reads the real color off a face-up card via its `hb-card--<color>` class — read, never guessed or seeded. */
async function readColorClass(card: Locator): Promise<ColorName> {
  const classAttr = (await card.getAttribute('class')) ?? '';
  const tokens = classAttr.split(/\s+/);
  const found = COLORS.find((c) => tokens.includes(`hb-card--${c}`));
  if (!found) throw new Error(`could not read a color class from "${classAttr}"`);
  return found;
}

/** A fully-redacted own-card must wear the back styling and never an identity color class. */
function assertNoIdentityLeak(classTokens: string[]): void {
  expect(classTokens).toContain('hb-card--back');
  expect(classTokens).not.toContain('hb-card--face');
  for (const c of COLORS) expect(classTokens).not.toContain(`hb-card--${c}`);
}

/**
 * The `hanabi-own-card-{i}` testid sits on the (identity-free) select
 * button; the color/back styling lives one level up, on its wrapping
 * `.hb-card` div — that's the element whose classes must never leak identity.
 */
function ownCardWrapper(page: Page, index: number): Locator {
  return page.locator(`[data-testid="hanabi-own-card-${index}"]`).locator('xpath=..');
}

/** Own hand (5 cards in a 2p game): identity redacted, only knowledge marks allowed. */
async function assertOwnHandRedacted(page: Page): Promise<void> {
  const ownCards = page.locator('[data-testid^="hanabi-own-card-"]');
  await expect(ownCards).toHaveCount(5);
  const count = await ownCards.count();
  for (let i = 0; i < count; i++) {
    const classAttr = (await ownCardWrapper(page, i).getAttribute('class')) ?? '';
    assertNoIdentityLeak(classAttr.split(/\s+/));
  }
}

/** The other seat's hand, as seen from `page`, is genuinely face-up (real color + rank). */
async function assertOtherHandFaceUp(page: Page): Promise<void> {
  const card0 = otherHandCard(page, 0);
  const color = await readColorClass(card0);
  expect(COLORS).toContain(color);
  const rank = await card0.locator('.hb-card__rank').innerText();
  expect(['1', '2', '3', '4', '5']).toContain(rank);
}

/**
 * Waits until either the game is over (hanabi's own curtain-call screen is up,
 * or the shell's result banner already replaced it) or exactly one page's turn
 * banner says "your turn". The two clients are on separate sockets, so right
 * after an action they briefly disagree about whose turn it is — and at
 * game-end neither page ever says "your turn" again, which is why the ended
 * case must be folded into the same poll instead of checked once after it.
 */
async function nextTurnOrEnd(pageA: Page, pageB: Page): Promise<{ actor: Page; other: Page } | 'ended'> {
  let actorIsA = false;
  let ended = false;
  await expect(async () => {
    const [resultA, resultB, curtainA, curtainB] = await Promise.all([
      pageA.getByTestId('match-result').isVisible(),
      pageB.getByTestId('match-result').isVisible(),
      pageA.getByTestId('hanabi-result').isVisible(),
      pageB.getByTestId('hanabi-result').isVisible(),
    ]);
    if (resultA || resultB || curtainA || curtainB) {
      ended = true;
      return;
    }
    const banner = (p: Page): Promise<string | null> =>
      p.getByTestId('hanabi-turn').innerText({ timeout: 500 }).catch(() => null);
    const [a, b] = await Promise.all([banner(pageA), banner(pageB)]);
    expect(a, 'turn banner on page A').not.toBeNull();
    expect(b, 'turn banner on page B').not.toBeNull();
    const aActive = (a ?? '').includes('your turn');
    const bActive = (b ?? '').includes('your turn');
    expect(aActive, `exactly one active player (A: "${a}", B: "${b}")`).not.toBe(bActive);
    actorIsA = aActive;
  }).toPass({ timeout: 15_000 });
  if (ended) return 'ended';
  return actorIsA ? { actor: pageA, other: pageB } : { actor: pageB, other: pageA };
}

/** Like nextTurnOrEnd, but for the opening turns where an ended game would be a bug. */
async function waitForActivePlayer(pageA: Page, pageB: Page): Promise<{ actor: Page; other: Page }> {
  const result = await nextTurnOrEnd(pageA, pageB);
  if (result === 'ended') throw new Error('the game ended before the script finished its opening moves');
  return result;
}

async function fuseCount(page: Page): Promise<string> {
  return page.getByTestId('hanabi-fuses').locator('.mono').innerText();
}

/**
 * Diagnostics tap: records every WebSocket frame in both directions. Outgoing
 * frames are caught with a `WebSocket.prototype.send` patch (works on sockets
 * opened before this ran); each socket's incoming frames are caught by
 * wrapping its `onmessage` the first time that socket sends anything. This
 * lets a stalled action be attributed precisely: never sent (client-side
 * click lost), sent-but-rejected (an incoming `error` frame — the toast
 * auto-dismisses after 5s, so the DOM can't be trusted for this), or
 * sent-and-ignored (no `gameView` came back).
 */
async function armWireTap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __wsLog?: string[] };
    if (w.__wsLog) return;
    w.__wsLog = [];
    const log = (dir: '->' | '<-', data: string): void => {
      let entry = data.slice(0, 160);
      try {
        const msg = JSON.parse(data) as { type?: string; seq?: number; view?: { currentPlayer?: string; ended?: boolean; fuseTokens?: number } };
        if (msg.type === 'gameView') {
          entry = `gameView seq=${msg.seq} current=${msg.view?.currentPlayer} ended=${msg.view?.ended} fuses=${msg.view?.fuseTokens}`;
        }
      } catch {
        /* keep the raw slice */
      }
      w.__wsLog!.push(`${new Date().toISOString()} ${dir} ${entry}`);
      if (w.__wsLog!.length > 120) w.__wsLog!.shift();
    };
    const tapped = new WeakSet<WebSocket>();
    const original = WebSocket.prototype.send;
    WebSocket.prototype.send = function (this: WebSocket, data: Parameters<WebSocket['send']>[0]) {
      if (typeof data === 'string') {
        log('->', data);
        if (!tapped.has(this)) {
          tapped.add(this);
          const handler = this.onmessage;
          this.onmessage = (ev: MessageEvent) => {
            if (typeof ev.data === 'string') log('<-', ev.data);
            handler?.call(this, ev);
          };
        }
      }
      return original.call(this, data);
    };
  });
}

async function stallDiagnostics(page: Page, label: string): Promise<string> {
  const frames = await page
    .evaluate(() => ((window as unknown as { __wsLog?: string[] }).__wsLog ?? []).slice(-40))
    .catch(() => ['<wire tap unavailable>']);
  const toast = await page
    .locator('.toast__msg')
    .allInnerTexts()
    .catch(() => [] as string[]);
  const banner = await page
    .getByTestId('hanabi-turn')
    .innerText({ timeout: 500 })
    .catch(() => '<no banner>');
  return [
    `--- ${label} ---`,
    `turn banner: ${banner}`,
    `error toasts now (they self-dismiss in 5s): ${toast.length > 0 ? toast.join(' | ') : '<none>'}`,
    'last ws frames (-> out, <- in):',
    ...frames.map((s: string) => `  ${s}`),
  ].join('\n');
}

test('hanabi: redaction, a clue, and the fastest disaster ending', async ({ browser }) => {
  const aName = 'Marlow Finch';
  const bName = 'Sable Wren';

  const pageA = await enterAsGuest(browser, aName);
  const code = await createLobby(pageA, 'hanabi', 'private');
  const pageB = await joinTable(browser, bName, code);

  await startGame(pageA);
  await expect(pageA.getByTestId('hanabi-tokens')).toBeVisible();
  await expect(pageB.getByTestId('hanabi-tokens')).toBeVisible();

  await armWireTap(pageA);
  await armWireTap(pageB);

  await test.step('redaction: your own hand hides identity; the other seat is face-up', async () => {
    await assertOwnHandRedacted(pageA);
    await assertOwnHandRedacted(pageB);
    await assertOtherHandFaceUp(pageA);
    await assertOtherHandFaceUp(pageB);
  });

  const { actor: firstActor, other: firstOther } = await waitForActivePlayer(pageA, pageB);

  await test.step('discard is disabled while clue tokens sit at 8/8', async () => {
    await firstActor.getByTestId('hanabi-own-card-0').click();
    await expect(firstActor.getByTestId('hanabi-discard')).toBeDisabled();
    await firstActor.getByRole('button', { name: 'Never mind' }).click();
  });

  await test.step('a color clue spends a token and marks the touched card', async () => {
    await firstActor.locator('[data-testid^="hanabi-clue-target-"]').click();

    // The clue-giver can already see the target's real hand on their own
    // page — read the target's actual first card's color rather than
    // guessing one, so the clue is guaranteed to legitimately touch it.
    const color = await readColorClass(otherHandCard(firstActor, 0));

    await firstActor.getByTestId(`hanabi-clue-color-${color}`).click();
    await firstActor.getByTestId('hanabi-clue-give').click();

    await expect(firstActor.getByTestId('hanabi-tokens')).toContainText('7/8');
    await expect(firstOther.getByTestId('hanabi-tokens')).toContainText('7/8');

    const markedButton = firstOther.getByTestId('hanabi-own-card-0');
    const markedWrapper = ownCardWrapper(firstOther, 0);
    await expect(markedButton).toHaveAttribute('aria-label', new RegExp(`told: ${color}`));
    await expect(markedWrapper.locator('.hb-card__ripple-fx')).toBeVisible();

    // A clue narrows things down — it never actually reveals the card.
    const classAttr = (await markedWrapper.getAttribute('class')) ?? '';
    assertNoIdentityLeak(classAttr.split(/\s+/));
  });

  await test.step('fastest legitimate ending: alternating card-0 plays until 3 fuses burn', async () => {
    const MAX_TURNS = 25;
    let ended = false;

    for (let turn = 0; turn < MAX_TURNS && !ended; turn++) {
      const result = await nextTurnOrEnd(pageA, pageB);
      if (result === 'ended') {
        ended = true;
        break;
      }
      const { actor } = result;
      const card0 = actor.getByTestId('hanabi-own-card-0');
      await card0.click();
      // The click toggles selection — confirm it actually registered before
      // reaching for Play, so a swallowed click surfaces here, attributably.
      await expect(card0).toHaveAttribute('aria-pressed', 'true');
      await actor.getByTestId('hanabi-play').click();
      // Wait for the play to actually land before re-reading whose turn it
      // is. This must be a POSITIVE assertion: Playwright's negated
      // `not.toContainText` FAILS on a missing element ("element(s) not
      // found") rather than passing — a trap that cost three debugging runs
      // back when a game-ending play unmounted the banner instantly. So
      // instead: either the banner exists without "your turn" (turn passed /
      // "The show has ended."), or the shell's result banner is up. One of
      // these always materializes.
      const landed = actor
        .getByTestId('hanabi-turn')
        .filter({ hasNotText: 'your turn' })
        .or(actor.getByTestId('match-result'));
      try {
        await expect(landed.first()).toBeVisible();
      } catch (e) {
        const [actorDiag, otherDiag] = await Promise.all([
          stallDiagnostics(actor, 'actor page'),
          stallDiagnostics(actor === pageA ? pageB : pageA, 'other page'),
        ]);
        throw new Error(`play on turn ${turn} never took effect\n${actorDiag}\n${otherDiag}`, {
          cause: e,
        });
      }
    }

    if (!ended) {
      const fuses = await fuseCount(pageA).catch(() => 'unknown');
      throw new Error(
        `Hanabi did not reach a disaster ending within ${MAX_TURNS} turns (fuses remaining on A: ${fuses}). ` +
          'Either an implausible run of card-0 successes came up, or something regressed.',
      );
    }

    // The curtain call: hanabi's own end screen stays up on BOTH pages (the
    // engine holds status 'active' until a player acknowledges with the
    // 'finish' action), showing the score-0 disaster in full.
    for (const page of [pageA, pageB]) {
      const curtain = page.getByTestId('hanabi-result');
      await expect(curtain).toBeVisible();
      await expect(curtain).toContainText(/disaster/i);
      await expect(curtain).toContainText(/score 0/i);
      await expect(curtain.locator('.hb-end__score')).toHaveText('0');
    }

    // One player brings the curtain down; the shell's generic result banner
    // then takes over on BOTH pages with the same disaster summary.
    await pageA.getByTestId('hanabi-finish').click();
    await expectGameOver(pageA, /disaster/i);
    await expectGameOver(pageB, /disaster/i);
  });
});
