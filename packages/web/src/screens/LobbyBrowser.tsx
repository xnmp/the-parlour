import { useEffect, useState, type CSSProperties } from 'react';
import type { GameId, LobbySummary, LobbyVisibility } from '@parlour/shared';
import { gameAccent } from '../components/accents';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { GameIcon } from '../components/GameIcon';
import { connection } from '../net/connection';
import { gameMetas, orderedGameIds, playerRange } from '../lib/metas';
import './Lobby.css';

function openCount(lobbies: LobbySummary[], id: GameId): number {
  return lobbies.filter((l) => l.gameId === id && l.status === 'open').length;
}

export function LobbyBrowser({
  lobbies,
  lobbiesLoaded,
}: {
  lobbies: LobbySummary[];
  lobbiesLoaded: boolean;
}) {
  const [selected, setSelected] = useState<GameId | null>(null);
  const [visibility, setVisibility] = useState<LobbyVisibility>('public');
  const [code, setCode] = useState('');

  // Ask for the current table list on arrival.
  useEffect(() => {
    connection.send({ type: 'listLobbies' });
  }, []);

  const create = (gameId: GameId): void => {
    connection.send({ type: 'createLobby', gameId, visibility });
    setSelected(null);
  };

  const joinCode = (): void => {
    const c = code.trim().toUpperCase();
    if (c) connection.send({ type: 'joinLobby', code: c });
  };

  const openTables = lobbies.length;

  return (
    <div className="lobby view-enter">
      <section className="lobby__intro">
        <h1 className="lobby__hello">Good evening.</h1>
        <p className="lobby__lede">Pick a game and set a table — or slip in with a door code.</p>
      </section>

      <div className="lobby__layout">
      <section aria-label="Games" className="lobby__grid">
        {orderedGameIds.map((id) => {
          const meta = gameMetas[id];
          const open = openCount(lobbies, id);
          const isSel = selected === id;
          return (
            <div
              key={id}
              className={`gcard ${isSel ? 'gcard--open' : ''}`}
              style={{ '--accent': gameAccent(id) } as CSSProperties}
            >
              <button
                type="button"
                className="gcard__face"
                data-testid={`game-card-${id}`}
                aria-expanded={isSel}
                onClick={() => setSelected(isSel ? null : id)}
              >
                <span className="gcard__thumb">
                  <img
                    className="gcard__art"
                    src={`/art/${id}.png`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="gcard__seal" aria-hidden="true">
                    <GameIcon gameId={id} size={24} />
                  </span>
                </span>
                <span className="gcard__body">
                  <span className="gcard__name">{meta.name}</span>
                  <span className="gcard__tag">{meta.tagline}</span>
                  <span className="gcard__foot">
                    <span className="oldstyle">{playerRange(meta)} players</span>
                    <span className={`gcard__open oldstyle ${open > 0 ? 'is-live' : ''}`}>
                      {open > 0 ? `${open} open` : 'none yet'}
                    </span>
                  </span>
                </span>
              </button>

              {isSel && (
                <div className="gcard__set">
                  <div
                    className="seg"
                    role="radiogroup"
                    aria-label="Table visibility"
                  >
                    {(['public', 'private'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={visibility === v}
                        className={`seg__opt ${visibility === v ? 'is-on' : ''}`}
                        onClick={() => setVisibility(v)}
                      >
                        {v === 'public' ? 'Open door' : 'Private'}
                      </button>
                    ))}
                  </div>
                  <Button variant="brass" onClick={() => create(id)}>
                    Set a new table
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <aside className="lobby__aside">
        <section className="lobby-panel lobby-panel--door">
          <form
            className="door"
            onSubmit={(e) => {
              e.preventDefault();
              joinCode();
            }}
          >
            <label className="door__label" htmlFor="door-code">
              Have a door code?
            </label>
            <div className="door__field">
              <input
                id="door-code"
                className="door__input mono"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="XYZW"
                // Codes are WORD-WORD-NN (up to 7 + 1 + 8 + 1 + 2 = 19 chars) —
                // 8 truncated every real code before it could be submitted.
                maxLength={24}
                autoComplete="off"
                spellCheck={false}
              />
              <Button variant="quiet" type="submit" data-testid="join-by-code" disabled={!code.trim()}>
                Join
              </Button>
            </div>
          </form>
        </section>

        <section className="lobby-panel lobby-panel--tables">
          <div className="lobby-panel__head">
            <h2 className="lobby-panel__title">Tonight's tables</h2>
            {openTables > 0 && <span className="lobby-panel__count oldstyle">{openTables}</span>}
          </div>
          {!lobbiesLoaded ? (
            <p className="lobby__loading">
              <span className="lobby__loading-spinner" aria-hidden="true" />
              Reading the room…
            </p>
          ) : lobbies.length === 0 ? (
            <p className="lobby__empty">The parlour is quiet. Set a table and they will come.</p>
          ) : (
            <ul className="tables">
              {lobbies.map((l) => {
                const meta = gameMetas[l.gameId];
                const playing = l.status === 'playing';
                const full = l.seatedCount >= l.maxPlayers;
                const canWatch = playing && meta.supportsSpectators;
                return (
                  <li key={l.id} className="tables__row">
                    <span className="tables__icon">
                      <GameIcon gameId={l.gameId} size={28} />
                    </span>
                    <div className="tables__body">
                      <div className="tables__top">
                        <span className="tables__game">{meta.name}</span>
                        <Badge tone={playing ? 'coral' : 'teal'}>{playing ? 'in play' : 'open'}</Badge>
                      </div>
                      <span className="tables__host">{l.hostName}'s table</span>
                      <div className="tables__foot">
                        <span className="tables__seats oldstyle">
                          {l.seatedCount}/{l.maxPlayers}
                        </span>
                        {playing ? (
                          <Button
                            variant="quiet"
                            disabled={!canWatch}
                            onClick={() => connection.send({ type: 'joinLobby', code: l.code, asSpectator: true })}
                          >
                            {canWatch ? 'Watch' : 'In play'}
                          </Button>
                        ) : (
                          <Button
                            variant="quiet"
                            disabled={full}
                            onClick={() => connection.send({ type: 'joinLobby', code: l.code })}
                          >
                            {full ? 'Full' : 'Join'}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
      </div>
    </div>
  );
}
