import { Suspense, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { ChatMessage, LobbyDetail, LobbyMember } from '@parlour/shared';
import { gameAccent } from '../components/accents';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Chat } from '../components/Chat';
import { GameIcon } from '../components/GameIcon';
import { PlayerChip } from '../components/PlayerChip';
import { gameUIs } from '../games/registry';
import { useAmbientBase } from '../lib/ambient';
import { gameMetas } from '../lib/metas';
import type { GameState, MatchResult } from '../net/reducer';
import { connection } from '../net/connection';
import './Room.css';

interface RoomProps {
  you: { id: string; name: string } | null;
  lobby: LobbyDetail;
  game: GameState | null;
  chat: ChatMessage[];
  result: MatchResult | null;
}

const isWinner = (result: MatchResult, you: { id: string; name: string } | null): boolean =>
  !!you && (result.winners.includes(you.id) || result.winners.includes(you.name));

function MemberList({ members, youId }: { members: LobbyMember[]; youId: string | null }) {
  const seated = members.filter((m) => m.seated);
  const bench = members.filter((m) => !m.seated);
  const chip = (m: LobbyMember) => (
    <PlayerChip
      key={m.id}
      name={m.name}
      isYou={m.id === youId}
      away={!m.connected}
      trailing={
        m.isHost ? (
          <span className="host-star" title="Host">
            ★
          </span>
        ) : undefined
      }
    />
  );
  return (
    <div className="members">
      <div className="members__group" data-testid="members-seated">
        <div className="members__label">At the table</div>
        {seated.length > 0 ? (
          seated.map(chip)
        ) : (
          <p className="members__none">No one seated yet.</p>
        )}
      </div>
      {bench.length > 0 && (
        <div className="members__group" data-testid="members-bench">
          <div className="members__label">On the bench</div>
          {bench.map(chip)}
        </div>
      )}
    </div>
  );
}

function ResultBanner({
  result,
  you,
}: {
  result: MatchResult;
  you: { id: string; name: string } | null;
}) {
  const won = isWinner(result, you);
  return (
    <div className={`result ${won ? 'result--win' : ''}`} data-testid="match-result">
      <div className="result__title">{won ? 'A fine hand.' : 'The hand is played.'}</div>
      <div className="result__summary" data-testid="match-summary">{result.summary}</div>
      {result.winners.length > 0 && (
        <div className="result__winners" data-testid="match-winners">Winners: {result.winners.join(', ')}</div>
      )}
    </div>
  );
}

function Dealing({ label }: { label: string }) {
  // A felt-table skeleton rather than a bare spinner: three card silhouettes
  // dealt out with a staggered shimmer, so the wait reads as "the table's
  // being set" instead of "something is loading". Decorative — the live
  // status is the in-voice copy below (role=status on the container).
  return (
    <div className="dealing" role="status" aria-live="polite">
      <div className="dealing__deal" aria-hidden="true">
        <span className="dealing__card" />
        <span className="dealing__card" />
        <span className="dealing__card" />
      </div>
      <p className="dealing__label">{label}</p>
    </div>
  );
}

export function Room({ you, lobby, game, chat, result }: RoomProps) {
  const meta = gameMetas[lobby.gameId];
  const entry = gameUIs[lobby.gameId];
  const youId = you?.id ?? null;
  const me = lobby.members.find((m) => m.id === youId) ?? null;
  const isHost = !!me?.isHost;
  const playing = lobby.status === 'playing';
  const gameReady = !!game && game.view !== null;

  // A quiet default backdrop while a game is in play, so the 8 games that
  // don't raise their own dramatic mood aren't sitting on flat felt. Games
  // that DO set an ambient (werewolf night, hitler, tetris danger, …)
  // override this base automatically — see lib/ambient two-layer store.
  useAmbientBase(playing ? 'room' : null);

  const youPlaying = useMemo<string | null>(() => {
    if (!youId || !game) return null;
    return game.players.some((p) => p.id === youId) ? youId : null;
  }, [youId, game]);

  const [pocketed, setPocketed] = useState(false);
  useEffect(() => {
    if (!pocketed) return;
    const t = setTimeout(() => setPocketed(false), 1600);
    return () => clearTimeout(t);
  }, [pocketed]);

  const copyCode = (): void => {
    navigator.clipboard?.writeText(lobby.code).catch(() => {});
    setPocketed(true);
  };

  const showChat = !(playing && entry.hideShellChat);
  const showMembers = !playing;
  const showAside = showChat || showMembers;

  // The mounted game surface — used while playing, and kept on the table
  // after `gameEnded` so each game's own finale (win screen, role reveal,
  // checkmate banner) stays user-visible beneath the shell's result banner.
  const GameComponent = entry.Component;
  const gameUI =
    gameReady && game ? (
      <Suspense fallback={<Dealing label="The table's being set…" />}>
        <GameComponent
          view={game.view}
          send={connection.sendAction}
          you={youPlaying}
          players={game.players}
          onEvent={connection.onGameEvent}
          sendChat={connection.sendChat}
          chat={chat}
        />
      </Suspense>
    ) : null;

  return (
    <div className={`room view-enter ${showAside ? '' : 'room--wide'}`}>
      <div className="room-bar">
        <div className="room-bar__id">
          <GameIcon gameId={lobby.gameId} size={32} />
          <div className="room-bar__titles">
            <h1 className="room-bar__game">{meta.name}</h1>
            <button
              type="button"
              className="codechip"
              onClick={copyCode}
              title="Copy door code"
            >
              <span className="codechip__label">Door code</span>
              <span className="codechip__code mono" data-testid="door-code">
                {lobby.code}
              </span>
              <span className="codechip__hint">{pocketed ? 'code pocketed' : 'copy'}</span>
            </button>
          </div>
        </div>
        <div className="room-bar__actions">
          <Badge tone={lobby.visibility === 'public' ? 'teal' : 'grape'}>
            {lobby.visibility === 'public' ? 'open door' : 'private'}
          </Badge>
          <Button variant="quiet" onClick={() => connection.send({ type: 'leaveLobby' })}>
            Leave
          </Button>
        </div>
      </div>

      <div className="room__grid">
        <main className="room__main">
          {playing && gameUI ? (
            gameUI
          ) : playing ? (
            <Dealing label="Shuffling the deck…" />
          ) : (
            <>
              {/* BUGFIX: the finished match stays on the table under the
                  banner, instead of being unmounted the instant it ends. */}
              {result && gameUI}
              <div className="stage" style={{ '--accent': gameAccent(lobby.gameId) } as CSSProperties}>
              {result && <ResultBanner result={result} you={you} />}
              <div className="stage__hero">
                <img
                  className="stage__art"
                  src={`/art/${lobby.gameId}.png`}
                  alt=""
                  decoding="async"
                />
                <h2 className="stage__name">{meta.name}</h2>
                <p className="stage__tag">{meta.tagline}</p>
              </div>
              <div className="stage__controls">
                {me && (
                  <Button variant="quiet" onClick={() => connection.send({ type: 'setSeated', seated: !me.seated })}>
                    {me.seated ? 'Move to the bench' : 'Take a seat'}
                  </Button>
                )}
                {isHost && (
                  <Button
                    variant="brass"
                    disabled={!!lobby.startBlocked}
                    onClick={() => connection.send({ type: 'startGame' })}
                  >
                    {result ? 'Another round?' : 'Deal us in'}
                  </Button>
                )}
              </div>
              {isHost && lobby.startBlocked && (
                <p className="stage__blocked">{lobby.startBlocked}</p>
              )}
              <p className="stage__share">
                Door code: <span className="mono">{lobby.code}</span> — friends can join with it.
              </p>
              </div>
            </>
          )}
        </main>

        {showAside && (
          <aside className="room__aside">
            {showMembers && (
              <section className="aside-panel">
                <div className="aside-panel__title">Company</div>
                <MemberList members={lobby.members} youId={youId} />
              </section>
            )}
            {showChat && (
              <section className="aside-panel aside-panel--chat">
                <div className="aside-panel__title">Table talk</div>
                <Chat chat={chat} onSend={(t) => connection.sendChat(t)} />
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
