import React from 'react';

interface OrnamentProps {
  className?: string;
}

/**
 * Richer weathered-gold gothic filigree end-cap for HP, Boss gauges, and primary CTA buttons.
 */
export const BarFiligreeCap: React.FC<{ side: 'left' | 'right'; tone?: 'gold' | 'crimson'; className?: string }> = ({
  side,
  tone = 'gold',
  className = '',
}) => {
  const stroke = tone === 'crimson' ? '#d4515e' : '#dfbe7d';
  const accent = tone === 'crimson' ? '#f08c96' : '#f7e1ad';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 18"
      className={`pointer-events-none h-[18px] w-[36px] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
        side === 'right' ? '-scale-x-100' : ''
      } ${className}`}
      fill="none"
    >
      <path
        d="M35 9H14M20 9L15.5 4.2L11 9L15.5 13.8L20 9Z"
        stroke={stroke}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 9C8.4 9 6.6 6.8 6.8 4.6C7 2.8 8.8 2.1 10.2 3.1C11.1 3.8 11.1 5.1 10.1 5.7M11 9C8.4 9 6.6 11.2 6.8 13.4C7 15.2 8.8 15.9 10.2 14.9C11.1 14.2 11.1 12.9 10.1 12.3"
        stroke={stroke}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path d="M25 9C23 6.2 21 5 18.5 5M25 9C23 11.8 21 13 18.5 13" stroke={stroke} strokeOpacity="0.6" strokeWidth="0.95" strokeLinecap="round" />
      <path d="M2.2 9L5.2 6.8L8.2 9L5.2 11.2Z" fill={accent} fillOpacity="0.88" />
    </svg>
  );
};

/**
 * Gilded gothic-astral corner flourish for HUD viewport & key card frames.
 */
export const CornerFiligree: React.FC<{
  corner: 'tl' | 'tr' | 'bl' | 'br';
  size?: 'sm' | 'md';
  className?: string;
}> = ({ corner, size = 'md', className = '' }) => {
  const flip =
    corner === 'tr'
      ? '-scale-x-100'
      : corner === 'bl'
      ? '-scale-y-100'
      : corner === 'br'
      ? '-scale-x-100 -scale-y-100'
      : '';
  const dims = size === 'sm' ? 'h-7 w-7' : 'h-12 w-12';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className={`pointer-events-none ${dims} ${flip} drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] ${className}`}
      fill="none"
    >
      <path
        d="M4 42V13C4 8 8 4 13 4H42"
        stroke="rgba(224, 193, 130, 0.78)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M9 31V14.5C9 11.4 11.4 9 14.5 9H31"
        stroke="rgba(205, 174, 114, 0.44)"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M4 21C7.6 21 10.2 18.4 10.2 15.2C10.2 12.8 8.3 11.2 6.4 11.6M21 4C21 7.6 18.4 10.2 15.2 10.2C12.8 10.2 11.2 8.3 11.6 6.4"
        stroke="rgba(235, 206, 146, 0.85)"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      <path d="M7 7L10.8 3.6L14.6 7L10.8 10.4Z" fill="rgba(246, 222, 168, 0.9)" />
      <circle cx="4" cy="44.5" r="1.3" fill="rgba(224, 193, 130, 0.75)" />
      <circle cx="44.5" cy="4" r="1.3" fill="rgba(224, 193, 130, 0.75)" />
    </svg>
  );
};

/**
 * Centered astral starburst & scrollwork hairline divider for boss gauges, story banners, and headers.
 */
export const AstralRuleOrnament: React.FC<OrnamentProps & { compact?: boolean }> = ({
  className = '',
  compact = false,
}) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 240 18"
    className={`pointer-events-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${compact ? 'h-3.5 w-44' : 'h-[18px] w-64'} ${className}`}
    fill="none"
  >
    <defs>
      <linearGradient id="astralRuleGrad" x1="0" y1="9" x2="240" y2="9" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#c7ab76" stopOpacity="0" />
        <stop offset="28%" stopColor="#d8b97b" stopOpacity="0.78" />
        <stop offset="50%" stopColor="#f7e3b5" stopOpacity="0.98" />
        <stop offset="72%" stopColor="#d8b97b" stopOpacity="0.78" />
        <stop offset="100%" stopColor="#c7ab76" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d="M6 9H102M138 9H234" stroke="url(#astralRuleGrad)" strokeWidth="1.15" />
    <path
      d="M102 9C96.5 9 93 4.4 88.8 4.4C86.2 4.4 84.8 6 85.4 7.6M138 9C143.5 9 147 4.4 151.2 4.4C153.8 4.4 155.2 6 154.6 7.6"
      stroke="rgba(232, 201, 140, 0.88)"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    <path
      d="M102 9C96.5 9 93 13.6 88.8 13.6C86.2 13.6 84.8 12 85.4 10.4M138 9C143.5 9 147 13.6 151.2 13.6C153.8 13.6 155.2 12 154.6 10.4"
      stroke="rgba(222, 192, 134, 0.56)"
      strokeWidth="0.95"
      strokeLinecap="round"
    />
    <path
      d="M120 1.5L122.4 6.6L127.5 9L122.4 11.4L120 16.5L117.6 11.4L112.5 9L117.6 6.6Z"
      stroke="#f2d699"
      strokeWidth="1.1"
      fill="rgba(242, 214, 153, 0.28)"
    />
    <circle cx="107.5" cy="9" r="1.25" fill="#e6c785" />
    <circle cx="132.5" cy="9" r="1.25" fill="#e6c785" />
  </svg>
);

/**
 * Symmetrical filigree flourish wing for HUD titles and primary CTA buttons.
 */
export const FiligreeWing: React.FC<{ side: 'left' | 'right'; className?: string }> = ({ side, className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 80 20"
    className={`pointer-events-none h-5 w-20 shrink-0 drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)] ${
      side === 'right' ? '-scale-x-100' : ''
    } ${className}`}
    fill="none"
  >
    <path
      d="M78 10H27M27 10C19.5 10 14.5 3.6 9 4.5C5.6 5.1 4.6 8.3 6.8 10C4.6 11.7 5.6 14.9 9 15.5C14.5 16.4 19.5 10 27 10Z"
      stroke="rgba(235, 206, 146, 0.88)"
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M46 10C39.5 10 36.5 4.6 30.5 4.6M46 10C39.5 10 36.5 15.4 30.5 15.4"
      stroke="rgba(218, 187, 129, 0.6)"
      strokeWidth="1"
      strokeLinecap="round"
    />
    <path d="M17.5 10L20.5 7L23.5 10L20.5 13Z" fill="rgba(246, 222, 168, 0.88)" />
    <circle cx="2.5" cy="10" r="1.3" fill="rgba(235, 206, 146, 0.85)" />
  </svg>
);

/**
 * Ornate compass-diamond filigree frame around HUD skill medallions (Dash / Ult).
 */
export const MedallionFiligreeFrame: React.FC<{ active?: boolean; className?: string }> = ({
  active = false,
  className = '',
}) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 54 54"
    className={`pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] ${className}`}
    fill="none"
  >
    <path
      d="M27 3L30.5 8.5H23.5L27 3ZM27 51L30.5 45.5H23.5L27 51ZM3 27L8.5 23.5V30.5L3 27ZM51 27L45.5 23.5V30.5L51 27Z"
      fill={active ? 'rgba(246, 218, 152, 0.9)' : 'rgba(182, 152, 98, 0.55)'}
    />
    <path
      d="M11 11L16 11M11 11L11 16M43 11L38 11M43 11L43 16M11 43L16 43M11 43L11 38M43 43L38 43M43 43L43 38"
      stroke={active ? 'rgba(242, 212, 146, 0.85)' : 'rgba(194, 164, 108, 0.48)'}
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Tapered filigree rule anchoring top-left HUD telemetry or panel dividers.
 */
export const GildedUnderlineOrnament: React.FC<OrnamentProps> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 210 10"
    className={`pointer-events-none h-2.5 w-48 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${className}`}
    fill="none"
  >
    <defs>
      <linearGradient id="gildedUnderlineGrad" x1="0" y1="5" x2="210" y2="5" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e5c583" stopOpacity="0.9" />
        <stop offset="55%" stopColor="#c7ab76" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#c7ab76" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d="M12 5H208" stroke="url(#gildedUnderlineGrad)" strokeWidth="1" />
    <path d="M2 5L6.5 2L11 5L6.5 8Z" stroke="#ebd092" strokeWidth="1" fill="rgba(235, 208, 146, 0.3)" />
    <path d="M14 5C17 2.2 21 2.2 23.5 4" stroke="rgba(224, 193, 130, 0.75)" strokeWidth="0.95" strokeLinecap="round" />
  </svg>
);
