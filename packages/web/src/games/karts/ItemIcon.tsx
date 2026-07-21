import type { ItemKind } from '@parlour/games/karts/items.js';

/** Hand-drawn item glyphs in the parlour's 2px-stroke style. */
export function ItemIcon({ item, size = 34 }: { item: ItemKind; size?: number }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  let body: React.ReactElement;
  switch (item) {
    case 'mushroom':
      body = (
        <g {...common}>
          <path d="M10 22a14 14 0 0 1 28 0z" fill="#ff4f6d" stroke="#33263f" />
          <circle cx="17" cy="16" r="3" fill="#fff" stroke="none" />
          <circle cx="28" cy="13" r="3.4" fill="#fff" stroke="none" />
          <path d="M18 22h12v8a6 6 0 0 1-12 0z" fill="#fdf3e3" stroke="#33263f" />
          <circle cx="21" cy="27" r="1.2" fill="#33263f" stroke="none" />
          <circle cx="27" cy="27" r="1.2" fill="#33263f" stroke="none" />
        </g>
      );
      break;
    case 'green':
    case 'red':
      body = (
        <g {...common}>
          <circle cx="24" cy="24" r="13" fill={item === 'green' ? '#2fae4e' : '#e0483e'} stroke="#33263f" />
          <path d="M24 11v26M13 18l22 12M35 18L13 30" stroke="#ffffffb0" strokeWidth="2" />
          <path d="M12 29a13 5 0 0 0 24 0" fill="#fdf3e3" stroke="#33263f" />
        </g>
      );
      break;
    case 'banana':
      body = (
        <g {...common}>
          <path
            d="M12 16c-2 12 6 20 20 19 4 0 6-3 3-4-10-2-16-8-17-15 0-3-5-3-6 0z"
            fill="#ffd23e"
            stroke="#33263f"
          />
          <path d="M11 14l4-2 2 3-4 2z" fill="#6e5210" stroke="#33263f" strokeWidth="1.6" />
        </g>
      );
      break;
    case 'star':
      body = (
        <g {...common}>
          <path
            d="M24 8l4.8 9.8L40 19.4l-8 7.8 1.9 11L24 33l-9.9 5.2 1.9-11-8-7.8 11.2-1.6z"
            fill="#ffcf33"
            stroke="#33263f"
          />
          <circle cx="20" cy="22" r="1.4" fill="#33263f" stroke="none" />
          <circle cx="28" cy="22" r="1.4" fill="#33263f" stroke="none" />
        </g>
      );
      break;
    case 'lightning':
      body = (
        <g {...common}>
          <path d="M27 6L13 27h8l-3 15 16-23h-9l4-13z" fill="#ffe066" stroke="#33263f" />
        </g>
      );
      break;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ display: 'block' }}>
      {body}
    </svg>
  );
}

export const ITEM_LABEL: Record<ItemKind, string> = {
  mushroom: 'Mushroom — quick boost',
  green: 'Green shell — flies straight',
  red: 'Red shell — hunts the kart ahead',
  banana: 'Banana — drop it behind you',
  star: 'Star — invincible + fast',
  lightning: 'Lightning — zap the whole field',
};
