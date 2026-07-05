import { test, expect, type Page } from '@playwright/test';
import { createLobby, expectGameOver, joinTable, enterAsGuest, startGame } from './helpers';

/**
 * Secret Hitler — five real browser contexts play an entire match to a
 * user-visible outcome. Nothing here is scripted to a fixed sequence: the
 * shuffle is random, so the test *discovers* who is who from the pages that
 * legitimately see that information, then adapts.
 *
 * Strategy that reliably forces an ending inside the round cap:
 *  - whoever is the presidential candidate nominates the lowest-id eligible
 *    player (the panel only renders un-term-limited, living targets);
 *  - everyone votes Ja, so every government is elected;
 *  - the President discards a Liberal whenever the hand holds one, keeping
 *    Fascist policies flowing; the Chancellor enacts a Fascist when able;
 *  - Peek (fascist slot 3 at five players) is acknowledged; an Execution
 *    (slots 4/5) shoots the *known* Hitler — read from the sole Fascist's
 *    page — for an instant Liberal win.
 * Any legitimate end the policies force is accepted (Hitler shot, Hitler
 * elected Chancellor post-slot-3, or a policy track completing): the final
 * assertions are on the fact of a finished, fully revealed game, not on
 * which team won.
 */

const NAMES = ['Ada Rook', 'Bela Fen', 'Cyra Mott', 'Dax Orlo', 'Esme Pike'] as const;

/** Loop-carried facts the phase handlers read/write as the match unfolds. */
interface Ctx {
  hitlerId: string;
  deadSet: Set<string>;
  idOf: Map<Page, string>;
}

// ── low-level page reads ────────────────────────────────────────────────

const youId = (p: Page): Promise<string | null> => p.locator('.sh').first().getAttribute('data-you');

/** Current phase as this page sees it; 'ended' once the badge is gone. */
async function phaseOf(p: Page): Promise<string> {
  const badge = p.getByTestId('sh-phase');
  if ((await badge.count()) === 0) return 'ended';
  return (await badge.getAttribute('data-phase')) ?? '';
}

const gameOver = async (p: Page): Promise<boolean> =>
  (await p.getByTestId('sh-winner').count()) > 0 || (await p.getByTestId('match-result').count()) > 0;

async function waitPhaseAdvance(observer: Page, from: string): Promise<void> {
  await expect
    .poll(async () => ((await gameOver(observer)) ? 'ended' : phaseOf(observer)), { timeout: 20_000 })
    .not.toBe(from);
}

/**
 * Poll all pages until one satisfies `match`; return it. Predicates are
 * written to reject *stale* views (a page that hasn't received the new
 * phase yet), so an actor is only picked once their own page has caught up.
 */
async function actor(pages: Page[], match: (p: Page) => Promise<boolean>): Promise<Page> {
  let found: Page | undefined;
  await expect
    .poll(
      async () => {
        for (const p of pages) {
          if (await match(p)) {
            found = p;
            return true;
          }
        }
        return false;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  return found!;
}

const testids = async (p: Page, prefix: string): Promise<string[]> =>
  (await p.locator(`[data-testid^="${prefix}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? '')))
    .map((t) => t.replace(prefix, ''))
    .filter(Boolean);

// ── phase handlers ──────────────────────────────────────────────────────

/** The candidate nominates the lowest-id eligible player. Ineligible players
 * simply aren't offered; non-candidates only ever see disabled buttons. */
async function doNominate(pages: Page[]): Promise<void> {
  const enabled = (p: Page) => p.locator('[data-testid^="sh-nominate-"]:not([disabled])');
  const cand = await actor(pages, (p) => enabled(p).first().isVisible());
  const ids = (await testids(cand, 'sh-nominate-')).sort();
  await cand.getByTestId(`sh-nominate-${ids[0]}`).click();
}

/** Every living player votes Ja; then the ballots reveal on *every* page. */
async function doElection(pages: Page[], ctx: Ctx): Promise<void> {
  const aliveCount = pages.length - ctx.deadSet.size;
  for (const p of pages) {
    if (ctx.deadSet.has(ctx.idOf.get(p)!)) continue;
    const ja = p.getByTestId('sh-vote-ja');
    await expect(ja).toBeVisible();
    await ja.click();
  }
  // Simultaneous reveal: after the last ballot lands, all pages show a full
  // rack of Ja flips and not a single Nein. (If this very election elected
  // Hitler Chancellor past three fascist policies, the finale legitimately
  // supersedes the ballot rack — accept that instead.)
  for (const p of pages) {
    await expect
      .poll(
        async () =>
          (await gameOver(p)) ||
          ((await p.locator('.sh-flip--ja').count()) === aliveCount &&
            (await p.locator('.sh-flip--nein').count()) === 0),
        { timeout: 20_000 },
      )
      .toBe(true);
  }
}

/** President reads their 3 cards and discards a Liberal if the hand holds
 * one. Only the sitting president's page renders face-up policy testids. */
async function doPresident(pages: Page[]): Promise<void> {
  // Exactly the president holds a third card — a stale 2-card chancellor
  // view can never match.
  const pres = await actor(pages, (p) => p.getByTestId('sh-policy-2').isVisible());
  const faces: string[] = [];
  for (let i = 0; i < 3; i++) {
    faces.push((await pres.getByTestId(`sh-policy-${i}`).getAttribute('data-policy')) ?? '');
  }
  const lib = faces.indexOf('liberal');
  await pres.getByTestId(`sh-policy-${lib >= 0 ? lib : 0}`).click();
}

/** Chancellor reads their 2 cards and enacts a Fascist if present. */
async function doChancellor(pages: Page[]): Promise<void> {
  // Two face-up cards and no third — rejects the president's stale 3-card view.
  const chan = await actor(
    pages,
    async (p) => (await p.getByTestId('sh-policy-1').isVisible()) && (await p.getByTestId('sh-policy-2').count()) === 0,
  );
  const faces: string[] = [];
  for (let i = 0; i < 2; i++) {
    faces.push((await chan.getByTestId(`sh-policy-${i}`).getAttribute('data-policy')) ?? '');
  }
  const fas = faces.indexOf('fascist');
  await chan.getByTestId(`sh-policy-${fas >= 0 ? fas : 0}`).click();
}

/** Resolve an executive power: acknowledge a Peek; an Execution shoots the
 * known Hitler (instant Liberal win) unless Hitler *is* the president, in
 * which case the lowest-id target eats the bullet and play continues. */
async function doPower(pages: Page[], ctx: Ctx): Promise<void> {
  const powerUI = (p: Page) => p.locator('[data-testid="sh-power-ack"], [data-testid^="sh-power-target-"]');
  const pres = await actor(pages, (p) => powerUI(p).first().isVisible());
  if (await pres.getByTestId('sh-power-ack').isVisible()) {
    await pres.getByTestId('sh-power-ack').click();
    return;
  }
  const presId = (await youId(pres))!;
  const targets = await testids(pres, 'sh-power-target-');
  const target =
    presId !== ctx.hitlerId && targets.includes(ctx.hitlerId) ? ctx.hitlerId : [...targets].sort()[0]!;
  if (target !== ctx.hitlerId) ctx.deadSet.add(target);
  await pres.getByTestId(`sh-power-target-${target}`).click();
}

/** Defensive: this script never proposes a veto, but if one were pending the
 * president refuses so the chancellor must enact. */
async function doVeto(pages: Page[]): Promise<void> {
  const pres = await actor(pages, (p) => p.getByTestId('sh-veto-refuse').isVisible());
  await pres.getByTestId('sh-veto-refuse').click();
}

test('secret-hitler: five players play a full adaptive match to a role reveal', async ({ browser }) => {
  test.setTimeout(120_000);
  const pages: Page[] = [];

  await test.step('seat five players and deal', async () => {
    const host = await enterAsGuest(browser, NAMES[0]);
    const code = await createLobby(host, 'secret-hitler');
    pages.push(host);
    for (let i = 1; i < NAMES.length; i++) pages.push(await joinTable(browser, NAMES[i], code));
    await startGame(host);
    for (const p of pages) await expect(p.getByTestId('sh-role')).toBeVisible({ timeout: 20_000 });
  });

  const observer = pages[0]!;
  const idOf = new Map<Page, string>();
  const roleOf = new Map<Page, string>();

  await test.step('scenario 1 — read each page’s role; identify Hitler', async () => {
    for (const p of pages) {
      idOf.set(p, (await youId(p))!);
      roleOf.set(p, (await p.getByTestId('sh-role').getAttribute('data-role')) ?? '');
    }
    // 5-player deal: 3 liberals, 1 fascist, 1 Hitler.
    expect([...roleOf.values()].sort()).toEqual(['fascist', 'hitler', 'liberal', 'liberal', 'liberal']);
  });

  const hitlerPage = pages.find((p) => roleOf.get(p) === 'hitler')!;
  const fascistPage = pages.find((p) => roleOf.get(p) === 'fascist')!;
  const liberalPage = pages.find((p) => roleOf.get(p) === 'liberal')!;
  const hitlerId = idOf.get(hitlerPage)!;
  const hitlerName = NAMES[pages.indexOf(hitlerPage)]!;

  await test.step('scenario 2 — redaction: liberals know nothing; the fascist knows Hitler', async () => {
    // The lone Fascist's page names Hitler (the 5-player knowledge rule)…
    expect(await fascistPage.getByTestId('sh-role').getAttribute('data-known-hitler')).toBe(hitlerId);
    await expect(fascistPage.locator('.sh-role__line')).toContainText(`Hitler is ${hitlerName}`);
    // …a Liberal's page carries no identity beyond their own…
    expect(await liberalPage.getByTestId('sh-role').getAttribute('data-known-hitler')).toBeNull();
    await expect(liberalPage.locator('.sh-role__line')).toContainText('no special knowledge');
    // …and Hitler isn't handed a list either (the fascist must find *him*).
    expect(await hitlerPage.getByTestId('sh-role').getAttribute('data-known-hitler')).toBeNull();
  });

  const initialFascist = Number(await observer.getByTestId('sh-fascist-track').getAttribute('data-filled'));
  expect(initialFascist).toBe(0);

  const ctx: Ctx = { hitlerId, deadSet: new Set(), idOf };
  let rounds = 0;

  await test.step('scenario 3 — adaptive loop until a winner', async () => {
    // Generous step budget; the real bound asserted below is the round cap.
    for (let step = 0; step < 80; step++) {
      if (await gameOver(observer)) break;
      const phase = await phaseOf(observer);
      if (phase === 'ended') break;
      switch (phase) {
        case 'nomination':
          rounds++;
          await doNominate(pages);
          break;
        case 'election':
          await doElection(pages, ctx);
          break;
        case 'legislative-president':
          await doPresident(pages);
          break;
        case 'legislative-chancellor':
          await doChancellor(pages);
          break;
        case 'veto-pending':
          await doVeto(pages);
          break;
        case 'power':
          await doPower(pages, ctx);
          break;
        default:
          break;
      }
      await waitPhaseAdvance(observer, phase);
    }
    expect(await gameOver(observer)).toBe(true);
    expect(rounds).toBeLessThanOrEqual(10);
  });

  await test.step('scenario 4 — game over on all five pages + full role reveal', async () => {
    for (const p of pages) {
      await expectGameOver(p);
      // The game's own finale, not just the shell banner.
      await expect(p.getByTestId('sh-winner')).toBeVisible();
      await expect(p.getByTestId('sh-winner')).toHaveText(/The (Liberals|Fascists) Win/);
    }
    // Full reveal on a liberal's page: all five identities on the table,
    // exactly one of them stamped Hitler — and it's the player the fascist's
    // private knowledge named back at the deal.
    await expect(liberalPage.locator('.sh-win__row')).toHaveCount(5);
    await expect(liberalPage.locator('.sh-win__role--hitler')).toHaveCount(1);
    await expect(
      liberalPage.locator('.sh-win__row').filter({ has: liberalPage.locator('.sh-win__role--hitler') }),
    ).toContainText(hitlerName);
    // The fascist policy track visibly moved during the match.
    const finalFascist = Number(await liberalPage.getByTestId('sh-fascist-track').getAttribute('data-filled'));
    expect(finalFascist).toBeGreaterThan(initialFascist);
  });
});
