import { test, expect, type Page } from '@playwright/test';
import { enterAsGuest, createLobby, joinTable, startGame, sendChat, chatLine, expectGameOver } from './helpers';

/**
 * Werewolf (5 players): discover-then-act. Each page reads its own role card
 * (data-role, set regardless of the flip-card's visual peek state) and
 * self-identifies its session player id from the "you" token in the village
 * grid — testids are keyed by session id, not display name, so this is the
 * only way a script can turn "the seer's page" into "werewolf-vote-<id>".
 *
 * Script: read roles -> redaction check -> night chat privacy -> night 1
 * (wolf marks a villager, seer divines the wolf, doctor guards themself) ->
 * dawn death -> day 1 unanimous lynch of the (now-known) wolf -> village win.
 * Both timers (45s night / 150s day) are avoided entirely via early-advance:
 * every awaited actor/voter acts immediately. The only clock the test rides
 * is the engine's ended-phase reveal window, asserted in step 8.
 */

type Role = 'wolf' | 'seer' | 'doctor' | 'villager';

interface PlayerInfo {
  page: Page;
  name: string;
  id: string;
  role: Role;
}

async function readRole(page: Page): Promise<Role> {
  const card = page.getByTestId('werewolf-role');
  await expect(card).toBeVisible();
  const role = await card.getAttribute('data-role');
  if (!role) throw new Error('werewolf-role is missing its data-role attribute');
  return role as Role;
}

/** The village grid marks your own token with `.ptoken--you`; its testid
 * encodes the session player id (`werewolf-player-<id>`). This is the only
 * page-visible link between "which browser context" and "which player id",
 * since ids are opaque session tokens, not names. */
async function ownId(page: Page): Promise<string> {
  const testId = await page.locator('.ptoken--you').getAttribute('data-testid');
  if (!testId) throw new Error('own token (.ptoken--you) not found in the village grid');
  return testId.replace('werewolf-player-', '');
}

function byRole(players: PlayerInfo[], role: Role): PlayerInfo[] {
  return players.filter((p) => p.role === role);
}

test('werewolf: redaction, night-chat privacy, and a full night-to-day loop to a village win', async ({
  browser,
}) => {
  test.setTimeout(90_000);

  const names = ['Hazel Otter', 'Cove Bramble', 'Wren Sable', 'Fenn Alder', 'Juno Petrel'];
  let pages: Page[] = [];

  await test.step('1. deal 5 players into a table and start the match', async () => {
    const host = await enterAsGuest(browser, names[0]);
    const code = await createLobby(host, 'werewolf', 'private');
    const rest = await Promise.all(names.slice(1).map((n) => joinTable(browser, n, code)));
    pages = [host, ...rest];

    await startGame(host);
    for (const p of pages) {
      await expect(p.getByTestId('werewolf-phase')).toHaveAttribute('data-phase', 'night');
    }
  });

  let players: PlayerInfo[] = [];

  await test.step('2. each page reads its own role card and self-identifies its player id', async () => {
    players = await Promise.all(
      pages.map(async (page, i) => {
        const [role, id] = await Promise.all([readRole(page), ownId(page)]);
        return { page, name: names[i], id, role };
      }),
    );

    expect(byRole(players, 'wolf')).toHaveLength(1);
    expect(byRole(players, 'seer')).toHaveLength(1);
    expect(byRole(players, 'doctor')).toHaveLength(1);
    expect(byRole(players, 'villager')).toHaveLength(2);
  });

  const wolf = () => byRole(players, 'wolf')[0]!;
  const seer = () => byRole(players, 'seer')[0]!;
  const doctor = () => byRole(players, 'doctor')[0]!;
  const villagers = () => byRole(players, 'villager');

  await test.step('3. redaction: a villager sees no other role before anyone dies', async () => {
    const viewer = villagers()[0]!;
    for (const other of players) {
      if (other.id === viewer.id) continue;
      const token = viewer.page.getByTestId(`werewolf-player-${other.id}`);
      await expect(token).not.toContainText(/Werewolf|Seer|Doctor/);
    }
    // Nor do wolf-teammate or dead-viewer-only badges leak to a villager.
    await expect(viewer.page.locator('.ptoken__badge--wolf')).toHaveCount(0);
    await expect(viewer.page.locator('.ptoken__badge--secret')).toHaveCount(0);
  });

  const nightLine = 'howl if you can hear me';

  await test.step('4. night chat privacy: the wolf is heard only by the pack', async () => {
    await sendChat(wolf().page, nightLine);
    // The wolf hears their own howl, attributed by display name (not id).
    await expect(chatLine(wolf().page, nightLine)).toBeVisible();
    await expect(chatLine(wolf().page, nightLine).locator('.chat__from')).toHaveText(wolf().name);

    // A villager who talks at night is privately hushed by the narrator.
    // That reply doubles as an ordering barrier on the villager's own
    // connection: once it arrives, the wolf's earlier howl would already
    // have been delivered here — if it were ever going to be.
    const sleeper = villagers()[0]!;
    await sendChat(sleeper.page, 'did anyone hear a howl?');
    await expect(chatLine(sleeper.page, 'you talk in your sleep')).toBeVisible();
    await expect(chatLine(sleeper.page, 'did anyone hear a howl?')).toHaveCount(0);

    for (const other of players) {
      if (other.id === wolf().id) continue;
      await expect(chatLine(other.page, nightLine)).toHaveCount(0);
    }
  });

  let victim!: PlayerInfo;
  let survivor!: PlayerInfo;

  await test.step('5. night 1: wolf marks a villager, seer divines the wolf, doctor guards themself', async () => {
    // Deterministic, save-proof picks: the script (which, unlike any single
    // page, knows every role from step 2) has the wolf take the first
    // villager, so the self-guarding doctor can never cancel the kill.
    [victim, survivor] = villagers() as [PlayerInfo, PlayerInfo];

    await wolf().page.getByTestId(`werewolf-night-target-${victim.id}`).click();
    await seer().page.getByTestId(`werewolf-night-target-${wolf().id}`).click();
    await doctor().page.getByTestId(`werewolf-night-target-${doctor().id}`).click();

    // The seer's private finding is visible only on the seer's own page.
    await expect(seer().page.locator('.seer-journal')).toContainText(
      new RegExp(`${wolf().name}\\s+is a werewolf`),
    );
    for (const other of players) {
      if (other.id === seer().id) continue;
      await expect(other.page.locator('.seer-journal')).toHaveCount(0);
      await expect(chatLine(other.page, 'is a werewolf')).toHaveCount(0);
    }
  });

  await test.step('6. dawn: every page hears who was found dead', async () => {
    for (const p of players) {
      await expect(p.page.getByTestId('werewolf-phase')).toHaveAttribute('data-phase', 'day', {
        timeout: 15_000,
      });
      await expect(p.page.getByTestId('werewolf-log')).toContainText(`${victim.name} was found dead.`);
    }
  });

  await test.step('7. day 1: the village unanimously lynches the (now-known) wolf', async () => {
    for (const voter of [wolf(), seer(), doctor(), survivor]) {
      await voter.page.getByTestId(`werewolf-vote-${wolf().id}`).click();
    }
  });

  await test.step('8. village wins: reveal on every page, then the shell closes the match', async () => {
    // The engine holds the ended-phase reveal open (ENDED_REVEAL_MS) before
    // reporting terminal status, so the win banner and full role reveal are
    // stably visible on every page first...
    for (const p of players) {
      await expect(p.page.getByTestId('werewolf-winner')).toHaveText('The village wins.');

      const wolfTeam = p.page.locator('.win-screen__team', { hasText: 'Werewolves' });
      await expect(wolfTeam).toContainText(wolf().name);
      await expect(wolfTeam).toContainText('Werewolf');

      const villageTeam = p.page.locator('.win-screen__team', { hasText: 'Village' });
      await expect(villageTeam).toContainText(seer().name);
      await expect(villageTeam).toContainText('Seer');
      await expect(villageTeam).toContainText(doctor().name);
      await expect(villageTeam).toContainText('Doctor');
    }

    // ...and only after the reveal window does the shell's own end-of-match
    // banner take over.
    for (const p of players) {
      await expectGameOver(p.page, /village wins/i);
    }
  });
});
