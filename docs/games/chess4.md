# 4-Player Chess — engine spec (`packages/games/src/games/chess4/`)

Exactly 4 players. Free-for-all, last army standing. Fully custom engine
(no library covers this) — implement move generation from scratch, carefully
and with heavy tests.

## Board

14×14 grid with the 3×3 corners removed (the classic cross). Coordinates:
`{ x: 0–13, y: 0–13 }`; a square is playable iff NOT in a corner 3×3.
Colors/seats (turn order clockwise): seat0 Red (bottom, faces up), seat1
Blue (left, faces right), seat2 Yellow (top, faces down), seat3 Green
(right, faces left). Each has standard 16 pieces on their two home ranks
(back rank pattern RNBQKBNR from each player's own left — mirror as on
chess.com 4PC; queen on the player's left-of-king consistent per side).

## Rules

- Turn order Red→Blue→Yellow→Green, skipping eliminated players.
- Pieces move as in chess, adapted: pawns move toward the opposite side
  (Red up, Yellow down, Blue right, Green left); pawn double-step from home
  rank; promotion on reaching the 8th rank from the player's perspective
  (rank 7 index counted from their edge — i.e. the row where an opposing
  major back rank would sit… define as: 11 squares from home = the far edge
  region; simplest correct rule used by chess.com FFA: promotion on the
  **11th rank** relative to the pawn's direction of travel, i.e. y === 10
  travelling up counting from 0… IMPLEMENT AS: promotion when reaching the
  furthest playable row in the pawn's travel direction OR the 11th row,
  whichever comes first — document the chosen line in code and test it).
  Promotion to Q/R/B/N (default Q). En passant: support single most-recent
  double-step capture as in 2p chess (any adjacent enemy pawn). Castling:
  king-side/queen-side within own back rank, standard conditions (no prior
  moves, empty between, not through check).
- Check: only moves that leave your own king un-attacked (by ANY living
  opponent) are legal.
- Elimination: a player with no legal move on their turn is eliminated —
  checkmate or stalemate alike (FFA convention). Also on resign
  (`{ type: 'resign' }`). Eliminated armies turn **gray**: pieces stay on
  the board, never move, and CAN be captured; they give no check.
  (Their king may be captured like any piece once gray.)
- Win: last non-eliminated player. Ended when ≤1 alive.

## Actions

`{ type: 'move', from: {x,y}, to: {x,y}, promotion?: 'q'|'r'|'b'|'n' }`,
`{ type: 'resign' }`.

## State / View

State: board map (piece: { kind, color, hasMoved }), turn color, alive set,
lastDoubleStep (for e.p.), history (algebraic-ish strings "R:Nf3-style —
use from/to coords"), eliminationOrder. View: full board (no secrets), turn,
alive, yourColor, lastMove, inCheck flags per living player, winner. Provide
`legalMovesFor(state, {x,y})` as an exported pure helper — the UI calls the
engine's view-side data; instead ALSO include in view `legalMoves` for the
player whose turn it is only (map from-square → to-squares) to keep the UI
dumb (it's ≤ a few KB).

## Events

`{ type: 'moved', by, from, to, capture? }`, `{ type: 'eliminated', color }`.

## Tests (be thorough — this is the riskiest engine)

Board mask correctness (12 corner squares × 4 removed... 9 each = 36 removed
squares); initial setup counts (64 pieces, kings at expected squares);
pawn direction per color incl. double-step + blocked; knight on cross edges;
check detection from multiple opponents; pinned piece can't expose king;
castling legality incl. through-check denial; elimination turns pieces gray
+ turn skipping + gray pieces capturable and give no check; en passant per
direction; promotion; win by last-standing; a full scripted 20+ move game
snippet asserting board state; resign flow. Aim for exhaustive unit coverage
of `legalMovesFor`.
