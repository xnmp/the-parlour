# Secret Hitler — engine spec (`packages/games/src/games/secret-hitler/`)

5–10 players. Full official rules. No timers (player-driven) — no tick.

## Setup

- Roles by count — liberals/fascists(+Hitler): 5→3L,1F+H; 6→4L,1F+H;
  7→4L,2F+H; 8→5L,2F+H; 9→5L,3F+H; 10→6L,3F+H.
- Fascists know each other and Hitler. Hitler knows fascists only at 5–6
  players. Liberals know nothing.
- Policy deck: 6 Liberal + 11 Fascist, rng-shuffled. Discard pile. Reshuffle
  discards into deck when deck < 3.
- First presidential candidate: rng pick; then clockwise by seat.

## Round structure

1. **Nomination**: president candidate `{ type: 'nominate', target }` —
   target eligible: alive, not self, not term-limited (last *elected*
   chancellor always; last elected president too when >5 players alive).
2. **Election**: everyone alive votes `{ type: 'vote', ja: boolean }`
   (secret until all voted, then all ballots revealed in state/log).
   - Ja majority: government elected. If ≥3 Fascist policies enacted and
     chancellor is Hitler → **fascists win instantly**. Reset election
     tracker. → Legislative.
   - Nein (or tie): tracker +1; advance candidate. Tracker hits 3 → **chaos**:
     top policy auto-enacted (no powers), tracker reset, term limits cleared.
3. **Legislative**: president gets top 3 cards `{ type: 'discardPolicy',
   index }` → chancellor gets remaining 2 `{ type: 'enactPolicy', index }`.
   - **Veto** (after 5 Fascist policies): chancellor may `{ type:
     'proposeVeto' }`; president `{ type: 'vetoResponse', agree }`. Agree →
     both cards discarded, tracker +1 (may trigger chaos). Refuse →
     chancellor must enact.
4. **Executive power** (on Fascist enactment, by fascist-track slot &
   player count — official table):
   - 5–6 players: slot3 peek (president sees top 3), slot4 execute, slot5 execute.
   - 7–8: slot2 investigate, slot3 special election, slot4/5 execute.
   - 9–10: slot1 investigate, slot2 investigate, slot3 special election,
     slot4/5 execute.
   - `{ type: 'usePower', target? }`: investigate → president privately sees
     target's PARTY (liberal/fascist — Hitler shows fascist); can't
     investigate twice-investigated... (track investigated; can't re-investigate
     same player). Special election → target is next president candidate
     (then order resumes from the special president's LEFT — resumes after
     the one who called it). Execute → target dies; if Hitler → **liberals
     win**. Dead players don't vote/nominate/play but stay visible.
   - Peek: no target; president acknowledges.
5. Win checks: 5 Liberal policies → liberals; 6 Fascist → fascists;
   Hitler executed → liberals; Hitler elected chancellor after 3 F → fascists.

## State & View

State: roles, deck/discard (secret), enacted counts, president index /
candidate rotation incl. special-election return point, government (pres,
chanc), term limits, tracker, phase `'nomination'|'election'|'legislative-
president'|'legislative-chancellor'|'veto-pending'|'power'|'ended'`, votes,
president hand / chancellor hand (secret to owner), investigated set, log
(system narration like werewolf), winner.

View — public: enacted policies, tracker, deck+discard COUNTS only, phase,
gov, candidate, term-limited players, alive/dead, ballots of completed
elections, log, at end: everyone's roles. Private: your role (+fellow
fascists/Hitler per knowledge rules above); president: hand during
legislative + investigation results (persisted) + peek result while current;
chancellor: their 2 cards. NEVER leak deck order or others' hands.
Include `yourRole`, `canAct` hints (whose input the game waits on —
`waitingOn: PlayerId[]` public so the UI can show "waiting on X").

## Events

Narration chat events (⁂): nomination, election result with ballots, policy
enacted, power used ("The President peers at the top of the deck…"),
execution, veto. Private events for investigation/peek results.

## Tests

Role/knowledge matrix by player count (Hitler knows fascists only ≤6);
election flow incl. tracker chaos enactment clearing term limits; term-limit
eligibility (incl. 5-player exception); legislative discard/enact card
accounting + reshuffle when deck <3 (counts conserved: 17 total);
all four powers (peek content, investigate party-not-role + no repeat,
special election rotation resume, execution); Hitler-execution and
Hitler-chancellor wins; policy-count wins; veto both branches (+veto only
at 5F); dead exclusion; view redaction matrix (liberal/fascist/hitler/dead/
spectator + hands); full scripted 5-player game.
