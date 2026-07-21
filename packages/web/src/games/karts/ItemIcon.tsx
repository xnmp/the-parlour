import type { ItemKind } from '@parlour/games/karts/items.js';

const common = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Mushroom({ cap }: { cap: string }) {
  return (
    <g {...common}>
      <path d="M10 22a14 14 0 0 1 28 0z" fill={cap} stroke="#33263f" />
      <circle cx="17" cy="16" r="3" fill="#fff" stroke="none" />
      <circle cx="28" cy="13" r="3.4" fill="#fff" stroke="none" />
      <path d="M18 22h12v8a6 6 0 0 1-12 0z" fill="#fdf3e3" stroke="#33263f" />
      <circle cx="21" cy="27" r="1.2" fill="#33263f" stroke="none" />
      <circle cx="27" cy="27" r="1.2" fill="#33263f" stroke="none" />
    </g>
  );
}

function Shell({ color, wings }: { color: string; wings?: boolean }) {
  return (
    <g {...common}>
      {wings && (
        <path
          d="M11 20C4 12 4 8 10 10l4 4M37 20c7-8 7-12 1-10l-4 4"
          fill="#fdf3e3"
          stroke="#33263f"
          strokeWidth="2"
        />
      )}
      <circle cx="24" cy="24" r="13" fill={color} stroke="#33263f" />
      <path d="M24 11v26M13 18l22 12M35 18L13 30" stroke="#ffffffb0" strokeWidth="2" />
      <path d="M12 29a13 5 0 0 0 24 0" fill="#fdf3e3" stroke="#33263f" />
    </g>
  );
}

function Banana() {
  return (
    <g {...common}>
      <path
        d="M12 16c-2 12 6 20 20 19 4 0 6-3 3-4-10-2-16-8-17-15 0-3-5-3-6 0z"
        fill="#ffd23e"
        stroke="#33263f"
      />
      <path d="M11 14l4-2 2 3-4 2z" fill="#6e5210" stroke="#33263f" strokeWidth="1.6" />
    </g>
  );
}

const GLYPHS: Record<ItemKind, React.ReactElement> = {
  mushroom: <Mushroom cap="#ff4f6d" />,
  mushroom3: <Mushroom cap="#ff4f6d" />,
  goldenMushroom: <Mushroom cap="#ffb838" />,
  green: <Shell color="#2fae4e" />,
  green3: <Shell color="#2fae4e" />,
  red: <Shell color="#e0483e" />,
  red3: <Shell color="#e0483e" />,
  blue: <Shell color="#3f7ae0" wings />,
  banana: <Banana />,
  banana3: <Banana />,
  star: (
    <g {...common}>
      <path
        d="M24 8l4.8 9.8L40 19.4l-8 7.8 1.9 11L24 33l-9.9 5.2 1.9-11-8-7.8 11.2-1.6z"
        fill="#ffcf33"
        stroke="#33263f"
      />
      <circle cx="20" cy="22" r="1.4" fill="#33263f" stroke="none" />
      <circle cx="28" cy="22" r="1.4" fill="#33263f" stroke="none" />
    </g>
  ),
  lightning: (
    <g {...common}>
      <path d="M27 6L13 27h8l-3 15 16-23h-9l4-13z" fill="#ffe066" stroke="#33263f" />
    </g>
  ),
  fakeBox: (
    <g {...common}>
      <rect x="10" y="10" width="28" height="28" rx="5" fill="#d8564e" stroke="#33263f" />
      <text
        x="24"
        y="30"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontWeight="bold"
        fontSize="20"
        fill="#fff"
        stroke="none"
        transform="rotate(180 24 24)"
      >
        ?
      </text>
    </g>
  ),
  boo: (
    <g {...common}>
      <path
        d="M12 22a12 12 0 0 1 24 0v10c-2-2-4-2-6 1-2-3-4-3-6 0-2-3-4-3-6 0-2-3-4-3-6-1z"
        fill="#fdf7ff"
        stroke="#33263f"
      />
      <circle cx="19" cy="20" r="1.8" fill="#33263f" stroke="none" />
      <circle cx="29" cy="20" r="1.8" fill="#33263f" stroke="none" />
      <path d="M21 27a4 3 0 0 0 6 0" stroke="#33263f" strokeWidth="2" />
    </g>
  ),
};

/** Hand-drawn item glyphs in the parlour's 2px-stroke style. */
export function ItemIcon({ item, size = 34 }: { item: ItemKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ display: 'block' }}>
      {GLYPHS[item]}
    </svg>
  );
}

export const ITEM_LABEL: Record<ItemKind, string> = {
  mushroom: 'Mushroom — quick boost',
  mushroom3: 'Triple mushroom — three boosts',
  goldenMushroom: 'Golden mushroom — boost, boost, boost',
  green: 'Green shell — flies straight',
  green3: 'Triple green shells',
  red: 'Red shell — hunts the kart ahead',
  red3: 'Triple red shells',
  blue: 'Spiny shell — bad news for 1st place',
  banana: 'Banana — drop it behind you',
  banana3: 'Banana bunch — three peels',
  star: 'Star — invincible + fast',
  lightning: 'Lightning — zap the whole field',
  fakeBox: 'Fake item box — looks tasty, spins whoever bites',
  boo: 'Boo — turn ghost and pinch an item',
};
