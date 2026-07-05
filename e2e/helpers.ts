import { expect, type Browser, type Locator, type Page } from '@playwright/test';

/**
 * Shared helpers for every game's multiplayer e2e spec. One browser context
 * per player. These are the ONLY sanctioned ways to move through the shell —
 * game specs add game-specific interaction on top.
 */

/** Enter the parlour with a fixed name and land on the lobby browser. */
export async function enterAsGuest(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('What do we call you?').fill(name);
  await page.getByRole('button', { name: 'Step inside' }).click();
  await expect(page.getByRole('heading', { name: "Tonight's tables" })).toBeVisible();
  return page;
}

/** From the lobby browser: open a game's panel, pick visibility, set the table. */
export async function createLobby(
  page: Page,
  gameId: string,
  visibility: 'public' | 'private' = 'private',
): Promise<string> {
  await page.getByTestId(`game-card-${gameId}`).click();
  if (visibility === 'private') {
    await page.getByRole('radio', { name: 'Private' }).click();
  }
  await page.getByRole('button', { name: 'Set a new table' }).click();
  await expect(page.getByTestId('door-code')).toBeVisible();
  return doorCode(page);
}

export async function doorCode(page: Page): Promise<string> {
  const text = await page.getByTestId('door-code').textContent();
  return text?.trim() ?? '';
}

export async function joinByCode(page: Page, code: string): Promise<void> {
  await page.getByLabel('Have a door code?').fill(code);
  await page.getByTestId('join-by-code').click();
  await expect(page.getByTestId('door-code')).toHaveText(code.toUpperCase());
}

/** New context + guest entry + join by code, in one move. */
export async function joinTable(browser: Browser, name: string, code: string): Promise<Page> {
  const page = await enterAsGuest(browser, name);
  await joinByCode(page, code);
  return page;
}

/** Host presses "Deal us in". Asserts it was actually startable. */
export async function startGame(hostPage: Page): Promise<void> {
  const start = hostPage.getByRole('button', { name: /Deal us in|Another round/ });
  await expect(start).toBeEnabled();
  await start.click();
}

export function seatedMembers(page: Page): Locator {
  return page.getByTestId('members-seated');
}

export function benchMembers(page: Page): Locator {
  return page.getByTestId('members-bench');
}

export async function sendChat(page: Page, text: string): Promise<void> {
  await page.getByLabel('Chat message').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}

export function chatLine(page: Page, text: string): Locator {
  return page.locator('.chat__line').filter({ hasText: text });
}

/**
 * The shell's end-of-match banner. Every game spec's final assertion:
 * a real, user-visible outcome.
 */
export async function expectGameOver(page: Page, summary?: RegExp | string): Promise<void> {
  await expect(page.getByTestId('match-result')).toBeVisible({ timeout: 20_000 });
  if (summary) {
    await expect(page.getByTestId('match-summary')).toContainText(summary);
  }
}

/**
 * Drags a pointer across a canvas-bearing element to produce one stroke —
 * shared by any drawing game's e2e (gartic, drawasaurus, ...). `from`/`to`
 * are fractions (0..1) of the element's rendered box, so the drag lands
 * inside the canvas regardless of its actual on-screen size.
 */
export async function dragStroke(
  page: Page,
  canvas: Locator,
  from: { xFrac: number; yFrac: number },
  to: { xFrac: number; yFrac: number },
): Promise<void> {
  const box = await canvas.boundingBox();
  if (!box) throw new Error('dragStroke: canvas has no bounding box (not visible?)');
  const point = (f: { xFrac: number; yFrac: number }): { x: number; y: number } => ({
    x: box.x + f.xFrac * box.width,
    y: box.y + f.yFrac * box.height,
  });
  const start = point(from);
  const end = point(to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}
