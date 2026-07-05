import type { ConnectionStatus } from '../net/reducer';
import { Lamp } from './Lamp';
import { Mark } from './Mark';
import { SoundToggle } from './SoundToggle';
import './Header.css';

interface HeaderProps {
  status: ConnectionStatus;
  /** Optional right-aligned action (e.g. "Leave the room"). */
  action?: React.ReactNode;
}

export function Header({ status, action }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header__brand">
        <Mark size={26} />
        <span className="app-header__word">The Parlour</span>
        <span className="app-header__confetti" aria-hidden="true" />
      </div>
      <div className="app-header__right">
        {action}
        <Lamp status={status} />
        <SoundToggle />
      </div>
    </header>
  );
}
