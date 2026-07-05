# Transfer Chess (Bughouse) — engine spec (`packages/games/src/games/bughouse/`)

Exactly 4 players, two boards, two teams. Partner's captures become your
droppable pieces.

## Seating

- Team A: seats 0 & 1. Team B: seats 2 & 3.
- Board 1: seat0 (White) vs seat2 (Black). Board 2: seat3 (White) vs seat1
  (Black). So each team has one White and one Black — partners play opposite
  colors, as in real bughouse.
- Both boards run **simultaneously** (no shared turn): each board has its own
  side-to-move.

## Rules

- Standard chess per board via `chess.js` (state stores each board's FEN +
  histories; reconstruct instances per call — keep engine pure).
- On capture: the captured piece (demoted to pawn if it was a promoted pawn —
  track promoted squares per board) goes to the capturing player's
  **partner's pocket** (array of piece kinds).
- Drop action: place a pocketed piece on any empty square of your board, not
  giving... drops ARE allowed to give check and mate (common online rule);
  pawns may not drop on ranks 1 or 8. A drop must not leave your own king in
  check. Implement by chess.js `.put()` + manual FEN turn/counters fixup +
  self-check validation; write focused tests for this fixup.
- Win (whole match, both boards stop): checkmate on either board (mated
  player's TEAM loses), or resignation (team of resigner loses). Stalemate
  on a board: that board simply freezes (rare; no further moves) — if both
  boards freeze, draw. No clocks in v1 (sitting is possible; fine).
- NOTE: in bughouse a "checkmate" where the defender could be saved by a
  future drop is still mate in this implementation (standard for casual
  online play; document in code).

## Actions

- `{ type: 'move', from, to, promotion? }` — you must be a player on a board
  where it's your color's turn.
- `{ type: 'drop', piece: 'p'|'n'|'b'|'r'|'q', square }` — piece must be in
  YOUR pocket (pocket belongs to a player, filled by partner's captures);
  only on your turn on your board.
- `{ type: 'resign' }`.

## View

Both boards' fen/lastMove/turn/check, both pockets per player, your seat's
board id + color (`yourBoard`, `yourColor`), partner name, histories,
result. No hidden info — spectators see all.

## Events

`{ type: 'moved', board, san|drop, by }`, `{ type: 'pocket', player, piece }`
(client animates the piece sliding to the partner).

## Tests

Capture routes piece to partner's pocket (right partner!); promoted pawn
captured → pawn in pocket; drop legality: empty square only, pawn rank
limits, cannot leave own king in check, only from own pocket (dropping
removes it); drop toggles turn correctly (FEN fixup: side to move, e.p.
cleared, halfmove clock, fullmove number); checkmate on board 2 ends the
whole match with the right winning TEAM; simultaneous play (move on board 1
then board 2 independently); resign; stalemate freeze.
