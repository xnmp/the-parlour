import { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { Mark } from './components/Mark';
import { Toaster } from './components/Toast';
import { AmbientBackdrop } from './lib/ambient';
import { useStore } from './hooks/useStore';
import { connection } from './net/connection';
import { Landing } from './screens/Landing';
import { LobbyBrowser } from './screens/LobbyBrowser';
import { Room } from './screens/Room';
import './App.css';

const NAME_KEY = 'parlour.name';

const readName = (): string | null => {
  try {
    return localStorage.getItem(NAME_KEY);
  } catch {
    return null;
  }
};

const writeName = (name: string): void => {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    /* ignore */
  }
};

/** Shown after a name is chosen but before the server has seated us. */
function FindingDoor() {
  return (
    <div className="finding view-enter">
      <Mark size={40} />
      <span className="finding__spinner" aria-hidden="true" />
      <p className="finding__text">Finding the door…</p>
      <p className="finding__sub">The parlour hasn't answered yet. We'll keep knocking.</p>
    </div>
  );
}

export function App() {
  const store = useStore();
  const [name, setName] = useState<string | null>(() => readName());

  useEffect(() => {
    if (name) connection.connect(name);
  }, [name]);

  const chooseName = (chosen: string): void => {
    writeName(chosen);
    setName(chosen);
  };

  if (!name) {
    return (
      <>
        <Landing onEnter={chooseName} />
        <Toaster toast={store.toast} onDismiss={connection.dismissToast} />
      </>
    );
  }

  const screen = !store.you ? (
    <FindingDoor />
  ) : store.lobby ? (
    <Room
      you={store.you}
      lobby={store.lobby}
      game={store.game}
      chat={store.chat}
      result={store.result}
    />
  ) : (
    <LobbyBrowser lobbies={store.lobbies} lobbiesLoaded={store.lobbiesLoaded} />
  );

  return (
    <div className="app-shell">
      <AmbientBackdrop />
      <Header status={store.status} />
      <div className="app-main">{screen}</div>
      <Toaster toast={store.toast} onDismiss={connection.dismissToast} />
    </div>
  );
}
