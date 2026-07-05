# Chess — engine spec (`packages/games/src/games/chess/`)

Exactly 2 players; spectators welcome (that's the "observer" feature — the
room handles it; view is identical for everyone since chess has no secrets).
No clocks in v1.

Use `chess.js` (already a dependency) for all rules. Engine state holds the
FEN + move history (SAN) + draw/resign bookkeeping; reconstruct a Chess
instance per call (pure — never keep a mutable instance in state).

- Seat 0 = white, seat 1 = black.

## Actions

- `{ type: 'move', from, to, promotion? }` — mover must be the side to move.
  Illegal moves → IllegalActionError with chess.js's reason ("Illegal move").
- `{ type: 'resign' }` — either player, any time → other side wins.
- `{ type: 'offerDraw' }` / `{ type: 'acceptDraw' }` / `{ type: 'declineDraw' }`
  — offer stands until responded or the offerer moves; accept → draw.

## End detection (after each move, via chess.js)

checkmate (winner = mover), stalemate, insufficient material, threefold
repetition, 50-move rule → draw. Summary strings human ("Checkmate — {name}
wins", "Stalemate — a draw", "Draw agreed"). Draw → winners = [] .

## View

fen, history (SAN list), turn, inCheck, lastMove {from,to}, capturedPieces
per side (derive from history or material diff), drawOffer (by whom),
result. Everyone sees the same; include `yourColor: 'w' | 'b' | null`.

## Events

`{ type: 'moved', san, by }` (client plays a sound; special sound on
capture/check).

## Tests

Fool's mate to checkmate end; illegal move rejected (wrong turn, bad square);
promotion; resign; draw offer/accept and offer-voided-by-move; stalemate
position (load via a scripted move sequence or accept FEN in init config for
tests — engines may expose `initFromFen` helper for testing, not wired to
the server); threefold repetition detection; view fields correct.
