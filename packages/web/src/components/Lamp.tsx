import type { ConnectionStatus } from '../net/reducer';
import './Lamp.css';

const LABEL: Record<ConnectionStatus, string> = {
  idle: 'not connected',
  connecting: 'finding the door…',
  seated: 'seated',
  reconnecting: 'reconnecting…',
  offline: 'the line went dead',
};

const TONE: Record<ConnectionStatus, string> = {
  idle: 'lamp--dim',
  connecting: 'lamp--amber',
  seated: 'lamp--green',
  reconnecting: 'lamp--amber',
  offline: 'lamp--red',
};

export function Lamp({ status }: { status: ConnectionStatus }) {
  const label = LABEL[status];
  return (
    <span className={`lamp ${TONE[status]}`} title={label}>
      <span className="lamp__bulb" aria-hidden="true" />
      <span className="lamp__text">{label}</span>
      <span className="sr-only">connection {label}</span>
    </span>
  );
}
