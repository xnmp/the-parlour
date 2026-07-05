import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';

/**
 * Lobby-mechanics smoke test: proves the client and server actually talk to
 * each other for everything *around* a game — naming, tables, door codes,
 * chat, seating, and session resume. Game UIs are placeholders right now, so
 * this deliberately never starts a match or touches game-specific state.
 *
 * Each browser context below stands in for one player at the club.
 */

/** Enter the parlour with a fixed name and land on the lobby browser. */
async function enterAsGuest(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('What do we call you?').fill(name);
  await page.getByRole('button', { name: 'Step inside' }).click();
  await expect(page.getByRole('heading', { name: "Tonight's tables" })).toBeVisible();
  return page;
}

/** From the lobby browser: open a game's panel, pick visibility, set the table. */
async function createLobby(
  page: Page,
  gameId: string,
  visibility: 'public' | 'private',
): Promise<void> {
  await page.getByTestId(`game-card-${gameId}`).click();
  if (visibility === 'private') {
    await page.getByRole('radio', { name: 'Private' }).click();
  }
  await page.getByRole('button', { name: 'Set a new table' }).click();
  await expect(page.getByTestId('door-code')).toBeVisible();
}

async function doorCode(page: Page): Promise<string> {
  const text = await page.getByTestId('door-code').textContent();
  return text?.trim() ?? '';
}

/** Join by door code, typed lowercase to prove the join is case-insensitive. */
async function joinByCode(page: Page, code: string): Promise<void> {
  await page.getByLabel('Have a door code?').fill(code.toLowerCase());
  await page.getByTestId('join-by-code').click();
}

/** The "Tonight's tables" row for a given host, wherever it appears in the list. */
function lobbyRow(page: Page, hostName: string): Locator {
  return page.getByRole('listitem').filter({ hasText: `${hostName}'s table` });
}

function seatedMembers(page: Page): Locator {
  return page.getByTestId('members-seated');
}

function benchMembers(page: Page): Locator {
  return page.getByTestId('members-bench');
}

async function sendChat(page: Page, text: string): Promise<void> {
  await page.getByLabel('Chat message').fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}

function chatLine(page: Page, text: string): Locator {
  return page.locator('.chat__line').filter({ hasText: text });
}

test('lobby mechanics: tables, door codes, chat, seating, and session resume', async ({
  browser,
}) => {
  const aName = 'Persimmon Fox';
  const bName = 'Marigold Otter';
  const cName = 'Juniper Wren';
  const dName = 'Hollow Lark';

  let pageA!: Page;
  let pageB!: Page;
  let code = '';

  await test.step('1. name + landing: reach the lobby browser', async () => {
    pageA = await enterAsGuest(browser, aName);
  });

  await test.step('2. private lobby: door code, hidden from public list, joined by code', async () => {
    await createLobby(pageA, 'chess', 'private');
    code = await doorCode(pageA);
    expect(code).toMatch(/^[A-Z]+-[A-Z]+-\d{2}$/);
    await expect(pageA.getByText('private', { exact: true })).toBeVisible();
    await expect(seatedMembers(pageA)).toContainText(aName);

    pageB = await enterAsGuest(browser, bName);
    // Private lobbies never appear in the public "Tonight's tables" list.
    await expect(lobbyRow(pageB, aName)).toHaveCount(0);

    // Type the code lowercase — joining must be case-insensitive.
    await joinByCode(pageB, code);
    await expect(pageB.getByTestId('door-code')).toHaveText(code);

    await expect(seatedMembers(pageA)).toContainText(aName);
    await expect(seatedMembers(pageA)).toContainText(bName);
    await expect(seatedMembers(pageB)).toContainText(aName);
    await expect(seatedMembers(pageB)).toContainText(bName);
  });

  await test.step('3. chat: round-trips both ways', async () => {
    await sendChat(pageA, 'Evening! Ready when you are.');
    await expect(chatLine(pageB, 'Evening! Ready when you are.')).toBeVisible();
    await expect(
      chatLine(pageB, 'Evening! Ready when you are.').locator('.chat__from'),
    ).toHaveText(aName);

    await sendChat(pageB, 'Always.');
    await expect(chatLine(pageA, 'Always.')).toBeVisible();
    await expect(chatLine(pageA, 'Always.').locator('.chat__from')).toHaveText(bName);
  });

  let pageC!: Page;
  let pageD!: Page;

  await test.step('4. public lobby: appears live for a fresh browser, joins via its Join button', async () => {
    // D watches the lobby browser first, so the row appearing is a genuine
    // server push, not just D's own initial listLobbies snapshot.
    pageD = await enterAsGuest(browser, dName);
    pageC = await enterAsGuest(browser, cName);

    await createLobby(pageC, 'hanabi', 'public');
    const publicCode = await doorCode(pageC);

    await expect(lobbyRow(pageD, cName)).toBeVisible();
    await lobbyRow(pageD, cName).getByRole('button', { name: 'Join' }).click();

    await expect(pageD.getByTestId('door-code')).toHaveText(publicCode);
    await expect(seatedMembers(pageC)).toContainText(cName);
    await expect(seatedMembers(pageC)).toContainText(dName);
  });

  await test.step('5. seat/bench toggle and the start-blocked reason', async () => {
    // Chess needs 2 seated players; benching B drops the lobby below that,
    // and only the host (A) is shown why "Deal us in" is disabled.
    await pageB.getByRole('button', { name: 'Move to the bench' }).click();

    await expect(benchMembers(pageB)).toContainText(bName);
    await expect(pageA.getByText('Need at least 2 seated players')).toBeVisible();
    await expect(pageA.getByRole('button', { name: 'Deal us in' })).toBeDisabled();

    await pageB.getByRole('button', { name: 'Take a seat' }).click();

    await expect(seatedMembers(pageB)).toContainText(bName);
    await expect(pageA.getByText('Need at least 2 seated players')).toHaveCount(0);
    await expect(pageA.getByRole('button', { name: 'Deal us in' })).toBeEnabled();
  });

  await test.step('6. session resume: reloading lands back in the same room', async () => {
    await pageA.reload();
    await expect(pageA.getByTestId('door-code')).toHaveText(code);
    await expect(pageA.getByRole('heading', { name: 'Chess', level: 1 })).toBeVisible();
    await expect(seatedMembers(pageA)).toContainText(aName);
    await expect(seatedMembers(pageA)).toContainText(bName);
  });
});
