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
