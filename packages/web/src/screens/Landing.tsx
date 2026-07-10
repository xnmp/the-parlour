import { useState } from 'react';
import { Button } from '../components/Button';
import { GameIcon } from '../components/GameIcon';
import { Mark } from '../components/Mark';
import { orderedGameIds } from '../lib/metas';
import { generateName } from '../lib/names';
import { playSound } from '../lib/sound';
import './Landing.css';

interface LandingProps {
  initialName?: string;
  onEnter: (name: string) => void;
}

export function Landing({ initialName, onEnter }: LandingProps) {
  const [name, setName] = useState(() => initialName || generateName());
  const [rolls, setRolls] = useState(0);

  const reroll = (): void => {
    setName(generateName());
    setRolls((n) => n + 1);
    playSound('tap');
  };

  const enter = (): void => {
    const trimmed = name.trim();
    if (trimmed) onEnter(trimmed);
  };

  return (
    <div className="landing view-enter">
      <div className="landing__hero">
        <Mark size={54} className="landing__mark" />
        <h1 className="landing__title">The Parlour</h1>
        <p className="landing__subtitle">eleven tables, open all night.</p>
      </div>

      <figure className="landing__marquee">
        <img
          className="landing__marquee-img"
          src="/art/hero.png"
          alt=""
          decoding="async"
        />
      </figure>

      <form
        className="landing__card"
        onSubmit={(e) => {
          e.preventDefault();
          enter();
        }}
      >
        <label className="landing__label" htmlFor="parlour-name">
          What do we call you?
        </label>
        <div className="landing__field">
          <input
            id="parlour-name"
            className="landing__input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={28}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            className="landing__dice"
            onClick={reroll}
            aria-label="Roll a new name"
            title="Roll a new name"
          >
            <svg key={rolls} width="24" height="24" viewBox="0 0 24 24" className="landing__die">
              <rect
                x="3.5"
                y="3.5"
                width="17"
                height="17"
                rx="4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <circle cx="8" cy="8" r="1.6" fill="currentColor" />
              <circle cx="16" cy="8" r="1.6" fill="currentColor" />
              <circle cx="12" cy="12" r="1.6" fill="currentColor" />
              <circle cx="8" cy="16" r="1.6" fill="currentColor" />
              <circle cx="16" cy="16" r="1.6" fill="currentColor" />
            </svg>
          </button>
        </div>
        <Button variant="brass" type="submit" className="landing__enter" disabled={!name.trim()}>
          Step inside
        </Button>
      </form>

      <div className="landing__teaser" aria-hidden="true">
        {orderedGameIds.map((id, i) => (
          <span
            key={id}
            className="landing__teaser-icon"
            style={{ '--i': i } as React.CSSProperties}
          >
            <GameIcon gameId={id} size={32} />
          </span>
        ))}
      </div>

      <p className="landing__foot">A late-night members' club for games.</p>
    </div>
  );
}
