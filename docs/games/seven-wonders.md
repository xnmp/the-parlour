# 7 Wonders — engine spec (`packages/games/src/games/seven-wonders/`)

3–7 players. Base game, wonder side A only. No tick (player-driven,
simultaneous turns). The card database below was cross-checked across four
independent open-source implementations; use these values verbatim.

## Flow

- Setup: each player gets a random wonder board (rng) + 3 coins. Age III
  deck includes `N+2` rng-chosen guilds of the 10.
- 3 ages; each age: deal 7 cards per player, 6 turns. Pass direction:
  Age I left (to seat+1), Age II right, Age III left. After turn 6 the
  leftover card is auto-discarded (face-down shared pile).
- Each turn, phase 'pick': every living... every player submits
  `{ type: 'pick', handIndex, use: 'build' | 'wonder' | 'discard',
  olympia?: true }`. Resubmission before reveal is allowed (replaces).
  When ALL have submitted → simultaneous resolution:
  - build: pay cost (see Payment) and add structure to city. Illegal if
    duplicate structure or unaffordable → the pick is REJECTED at submit
    time (validate on submit, throw IllegalActionError, so resolution
    can't fail).
  - wonder: pay next stage's cost, tuck card. Illegal if all stages built.
  - discard: +3 coins.
  - olympia flag: build the card for free (no cost) — legal once per age
    (track), only if Olympia stage 2 is built, only with use:'build'.
  - Coin gains (Tavern, Vineyard, Bazar, Haven, Lighthouse, Chamber,
    Arena, Ephesos stage) resolve immediately at reveal, counting cards
    present AFTER this turn's builds are placed (simultaneous placement).
    Trading payments go to neighbors during resolution.
- Halikarnassos stage 2: after the turn's resolution (including a turn-6
  auto-discard), enter phase 'halikarnassos' for that player:
  `{ type: 'discardBuild', discardIndex }` builds any discard-pile card
  free (duplicates of own city excluded UNLESS every pile card is a
  duplicate — then must still pick one, per official FAQ; if pile empty,
  skip). Then continue (pass hands / age end).
- Age end (after turn 6 + any pending halikarnassos): military — compare
  shields with each direct neighbor: win = +1/+3/+5 token (age I/II/III),
  loss = −1 token, tie = nothing. Then next age or final scoring.
- End: score = military tokens + floor(coins/3) + wonder VP + blue VP +
  yellow end-VP + guild VP + science. Science: Σ(count²) per symbol +
  7×complete triads; wildcards (Babylon stage 2, Scientists' Guild)
  assigned by brute force to maximize. Winner: highest score, tie → most
  coins, still tied → shared. Summary lists the top line ("{name} builds
  the greatest civilization — 61 points").

## Payment (auto-cheapest trading)

A cost is affordable if some assignment of (a) own fixed production,
(b) own choice production (choice cards + wonder stage resources, one
resource per card per turn), (c) purchases from direct neighbors'
SELLABLE production (brown/gray cards + their wonder start resource —
NOT their choice-card... note: neighbor sellable = their brown/gray
structures + wonder starting resource; Caravansery/Forum/Alexandria+
Olympia-style stage production is NOT sellable), covers it within coin
budget. Purchase price: 2 coins each, 1 with the right discount card
(West Trading Post: raw from left; East: raw from right; Marketplace:
manufactured from both). Coin component of card costs goes to the bank.
Engine computes the CHEAPEST total automatically (brute force is fine:
choice cards ≤ ~8, each ≤ 4 options; prune early); tie-break: fewer coins
to the left neighbor. Store the computed payment in the resolution log.
Selling never consumes the seller's resources. Chain links (parent built
→ child free) bypass cost entirely.

## State / View

State: age, turn (1–6), phase ('pick' | 'halikarnassos' | 'ended'),
hands (per player), picks (submitted, hidden), cities (built cards by
color), wonders (board id, stages built), coins, military tokens, shields
cache, discard pile, olympiaUsedThisAge, pendingHalikarnassos, log,
scores (filled at end).

View (public): everyone's city contents, wonder + stages, coins, military
tokens, shields; age/turn/phase; who has submitted (waitingOn); discard
pile COUNT; pass direction; at end: full score breakdown table per player
(each category). Private: YOUR hand — with per-card affordability
annotations computed by the engine: `{ canBuild, canChain (free via
chain), canWonder, buildCost: { bank, toLeft, toRight } | null }` — keep
the UI dumb. Your submitted pick. Halikarnassos chooser: the full discard
pile during their window. Other players' hands NEVER visible (count
only). Spectators: public info only.

## Events

`{ type: 'reveal', plays: [{player, card|'wonder-stage'|'discarded',
...}] }` per turn; `{ type: 'military', results }` per age end;
narration chat lines (⁂) for age starts, military outcomes, wonder
stages, game end.

## Card database (VERBATIM — cross-checked, discrepancies resolved)

Legend: W=Wood S=Stone O=Ore C=Clay G=Glass P=Papyrus L=Loom; Nc=N coins
to bank; counts [3,4,5,6,7] = copies per player count; chains as
parent→this or this→child.

### AGE I (27)

Brown (raw, sellable):
```
Clay Pit     | 1c  | C or O | [1,1,1,1,1]
Clay Pool    | -   | C      | [1,1,2,2,2]
Excavation   | 1c  | S or C | [0,1,1,1,1]
Forest Cave  | 1c  | W or O | [0,0,1,1,1]
Lumber Yard  | -   | W      | [1,2,2,2,2]
Mine         | 1c  | S or O | [0,0,0,1,1]
Ore Vein     | -   | O      | [1,2,2,2,2]
Stone Pit    | -   | S      | [1,1,2,2,2]
Timber Yard  | 1c  | S or W | [1,1,1,1,1]
Tree Farm    | 1c  | W or C | [0,0,0,1,1]
```
Gray (manufactured, sellable):
```
Glassworks | - | G | [1,1,1,2,2]
Loom       | - | L | [1,1,1,2,2]
Press      | - | P | [1,1,1,2,2]
```
Yellow:
```
East Trading Post | - | raw from RIGHT at 1c | this→Forum | [1,1,1,1,2]
West Trading Post | - | raw from LEFT at 1c  | this→Forum | [1,1,1,1,2]
Marketplace       | - | manuf. from BOTH at 1c | this→Caravansery | [1,1,1,2,2]
Tavern            | - | +5 coins | [0,1,2,2,3]
```
Blue:
```
Altar    | -  | 2 VP | this→Temple   | [1,1,2,2,2]
Theater  | -  | 2 VP | this→Statue   | [1,1,1,2,2]
Baths    | S  | 3 VP | this→Aqueduct | [1,1,1,1,2]
Pawnshop | -  | 3 VP |               | [0,1,1,1,2]
```
Green:
```
Apothecary  | L | Compass | this→{Stables, Dispensary}       | [1,1,2,2,2]
Workshop    | G | Gear    | this→{Archery Range, Laboratory} | [1,1,1,1,2]
Scriptorium | P | Tablet  | this→{Courthouse, Library}       | [1,2,2,2,2]
```
Red:
```
Stockade    | W | 1 shield | [1,1,1,1,2]
Barracks    | O | 1 shield | [1,1,2,2,2]
Guard Tower | C | 1 shield | [1,2,2,2,2]
```

### AGE II (23)

Brown:
```
Sawmill   | 1c | WW | [1,2,2,2,2]
Quarry    | 1c | SS | [1,2,2,2,2]
Brickyard | 1c | CC | [1,2,2,2,2]
Foundry   | 1c | OO | [1,2,2,2,2]
```
Gray: Loom/Glassworks/Press again, `[1,1,2,2,2]` each.
Yellow:
```
Caravansery | WW | own-use choice raw (W/S/O/C), not sellable | Marketplace→this→Lighthouse | [1,1,2,3,3]
Forum       | CC | own-use choice manuf. (L/G/P), not sellable | EastTP→this, WestTP→this; this→Haven | [1,1,1,2,3]
Vineyard    | -  | +1 coin per brown (self+neighbors) | [1,1,1,2,2]
Bazar       | -  | +2 coins per gray (self+neighbors) | [0,1,1,1,2]
```
Blue:
```
Aqueduct   | SSS | 5 VP | Baths→this          | [1,1,1,1,2]
Temple     | WCG | 3 VP | Altar→this→Pantheon | [1,1,1,2,2]
Statue     | WOO | 4 VP | Theater→this→Gardens| [1,1,1,1,2]
Courthouse | CCL | 4 VP | Scriptorium→this    | [1,1,2,2,2]
```
Green:
```
Dispensary | OOG | Compass | Apothecary→this→{Arena, Lodge}              | [1,2,2,2,2]
Laboratory | CCP | Gear    | Workshop→this→{Siege Workshop, Observatory} | [1,1,2,2,2]
Library    | SSL | Tablet  | Scriptorium→this→{Senate, University}       | [1,1,1,2,2]
School     | WP  | Tablet  | this→{Academy, Study}                       | [1,1,1,1,2]
```
Red:
```
Archery Range   | WWO | 2 shields | Workshop→this       | [1,1,1,2,2]
Stables         | WOC | 2 shields | Apothecary→this     | [1,1,2,2,2]
Training Ground | WOO | 2 shields | this→Circus         | [0,1,1,2,3]
Walls           | SSS | 2 shields | this→Fortifications | [1,1,1,1,2]
```

### AGE III (18 + guilds)

Yellow:
```
Haven               | WOL | +1 coin & 1 VP per own brown  | Forum→this       | [1,2,2,2,2]
Lighthouse          | SG  | +1 coin & 1 VP per own yellow | Caravansery→this | [1,1,1,2,2]
Chamber of Commerce | CCP | +2 coins & 2 VP per own gray  |                  | [0,1,1,2,2]
Arena               | SSO | +3 coins & 1 VP per own wonder stage | Dispensary→this | [1,1,2,2,3]
```
Blue:
```
Gardens   | WCC     | 5 VP | Statue→this  | [1,2,2,2,2]
Senate    | WWSO    | 6 VP | Library→this | [1,1,2,2,2]
Town Hall | SSOG    | 6 VP |              | [1,1,2,3,3]
Pantheon  | CCOGPL  | 7 VP | Temple→this  | [1,1,1,2,2]
Palace    | WSOCGPL | 8 VP |              | [1,1,1,1,2]
```
Green:
```
Academy     | SSSG | Compass | School→this     | [1,1,1,1,2]
Lodge       | CCPL | Compass | Dispensary→this | [1,1,1,2,2]
Observatory | OOGL | Gear    | Laboratory→this | [1,1,1,1,2]
Study       | WPL  | Gear    | School→this     | [1,1,2,2,2]
University  | WWGP | Tablet  | Library→this    | [1,2,2,2,2]
```
Red:
```
Arsenal        | WWOL | 3 shields |                     | [1,2,2,2,3]
Fortifications | OOOS | 3 shields | Walls→this          | [1,1,1,1,2]
Circus         | SSSO | 3 shields | Training Ground→this| [0,1,2,3,3]
Siege Workshop | WCCC | 3 shields | Laboratory→this     | [1,1,2,2,2]
```
Purple guilds (1 copy each; deal N+2 random into Age III):
```
Builders' Guild     | SSCCG  | 1 VP per wonder stage (self + neighbors)
Craftsmen's Guild   | SSOO   | 2 VP per gray (neighbors)
Magistrates' Guild  | WWWSL  | 1 VP per blue (neighbors)
Philosophers' Guild | CCCPL  | 1 VP per green (neighbors)
Scientists' Guild   | WWOOP  | 1 science wildcard
Shipowners' Guild   | WWWGP  | 1 VP per own brown+gray+purple
Spies' Guild        | CCCG   | 1 VP per red (neighbors)
Strategists' Guild  | SOOL   | 1 VP per defeat token (neighbors)
Traders' Guild      | GPL    | 1 VP per yellow (neighbors)
Workers' Guild      | WSOOC  | 1 VP per brown (neighbors)
```

### Wonders (side A)

```
Alexandria — start G | SS→3VP | OO→own-use choice raw | GG→7VP
Babylon    — start C | CC→3VP | WWW→science wildcard  | CCCC→7VP
Ephesos    — start P | SS→3VP | WW→+9 coins           | PP→7VP
Gizah      — start S | SS→3VP | WWW→5VP               | SSSS→7VP
Halikarnassos — start L | CC→3VP | OOO→build from discard | LL→7VP
Olympia    — start W | WW→3VP | SS→free build 1/age    | OO→7VP
Rhodos     — start O | WW→3VP | CCC→+2 shields         | OOOO→7VP
```

## Tests

Deck construction: for N=3..7 both Age I and II decks sum to exactly 7N,
Age III = 7N with N+2 guilds; excluded cards absent. Chains: free build
via parent; duplicate-structure rejection (incl. via chain and discard-
build). Payment engine: fixed+choice resource assignment; discounts per
trading post direction and Marketplace; choice production single-use per
turn; neighbor choice-cards NOT purchasable; cheapest-total selection
(construct a case where naive greedy overpays); coin costs to bank;
unaffordable pick throws at submit. Simultaneity: resolution waits for
all picks; resubmission replaces; hidden picks (view). Turn/age flow:
pass directions I/II/III, turn-6 auto-discard, hands rotate correctly.
Coin effects: Tavern, Vineyard/Bazar (count self+neighbors), age-III
yellow coins at reveal. Military: token math per age vs both neighbors,
tie = nothing. Wonder stages in order; Rhodos shields count in military;
Ephesos coins; Babylon/Scientists wild science brute-force (a case where
wild-as-gear beats wild-as-triad); Olympia once-per-age reset; Gizah
plain VP. Halikarnassos: builds from pile (incl. auto-discarded turn-6
cards), all-duplicates forced pick, empty pile skip. Scoring: full
breakdown per official order on a constructed end state; coins floor/3;
each guild's formula; tie-break by coins. Full scripted 3-player game to
completion with exact final scores. View redaction: other hands hidden,
pick hidden, affordability annotations correct for a scripted position.
