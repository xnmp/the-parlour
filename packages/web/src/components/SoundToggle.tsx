import { useSyncExternalStore } from 'react';
import { isSoundEnabled, setSoundEnabled, subscribeSound } from '../lib/sound';
import './SoundToggle.css';

export function SoundToggle() {
  const on = useSyncExternalStore(subscribeSound, isSoundEnabled, () => true);
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={on}
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => setSoundEnabled(!on)}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M4 9h4l5-4v14l-5-4H4z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {on ? (
          <path
            d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        ) : (
          <path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        )}
      </svg>
      <span className="sr-only">{on ? 'Mute sound' : 'Unmute sound'}</span>
    </button>
  );
}
