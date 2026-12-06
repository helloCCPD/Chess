import type { ChessVariantId } from '../../variants/variantTypes';

export function VariantIconSvg({
  variant,
  className = 'w-11 h-11',
}: {
  variant: ChessVariantId;
  className?: string;
}) {
  switch (variant) {
    case 'four_player':
      // 4 colored arrows pointing inward (Yellow top, Blue left, Green right, Red bottom)
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {/* Yellow top arrow pointing down */}
          <path
            d="M24 20l-6-6h3.5V6h5v8H30l-6 6z"
            fill="#E0AE31"
            stroke="#8B6816"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Blue left arrow pointing right */}
          <path
            d="M20 24l-6-6v3.5H6v5h8V30l6-6z"
            fill="#4B8CD6"
            stroke="#24548B"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Green right arrow pointing left */}
          <path
            d="M28 24l6-6v3.5h8v5h-8V30l-6-6z"
            fill="#5EA66E"
            stroke="#2D5E38"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Red bottom arrow pointing up */}
          <path
            d="M24 28l-6 6h3.5v8h5v-8H30l-6-6z"
            fill="#C74B45"
            stroke="#732420"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'spell':
      // Green potion bottle with pawn/knight silhouettes
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="20" y="5" width="8" height="4" rx="1" fill="#A37B52" stroke="#5C4128" strokeWidth="1.2" />
          <path
            d="M19 9h10v4.5l9 8.5A14.5 14.5 0 1 1 10 22l9-8.5V9z"
            fill="#467A34"
            stroke="#8FD65C"
            strokeWidth="1.4"
          />
          <circle cx="24" cy="29" r="12" fill="#7AC74F" opacity="0.92" />
          {/* Silhouettes inside potion */}
          <circle cx="19.5" cy="25.5" r="2.2" fill="#2A4D1F" />
          <path d="M16 35c0-3.2 1.8-5.5 3.5-5.5S23 31.8 23 35h-7z" fill="#2A4D1F" />
          <circle cx="28" cy="23.5" r="2.4" fill="#2A4D1F" />
          <path d="M24 35c0-3.8 2-6.5 4-6.5s4 2.7 4 6.5h-8z" fill="#2A4D1F" />
          <circle cx="19" cy="19.5" r="1.4" fill="#C9F79F" />
          <circle cx="29.5" cy="17.5" r="1" fill="#C9F79F" />
        </svg>
      );

    case 'fog_of_war':
      // Rounded fog frame with visible blue & cream checkerboard below
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <rect x="6" y="6" width="36" height="36" rx="5" fill="#7D8083" stroke="#5A5D60" strokeWidth="1.5" />
          <g clipPath="inset(0 round 3px)">
            {/* Top fog row masked; visible staggered squares */}
            <rect x="15" y="16" width="9" height="8" fill="#B2CBE2" />
            <rect x="24" y="16" width="9" height="8" fill="#5D84A8" />
            <rect x="8" y="24" width="8.5" height="8" fill="#B2CBE2" />
            <rect x="16.5" y="24" width="7.5" height="8" fill="#EEE5C9" />
            <rect x="24" y="24" width="8" height="8" fill="#5D84A8" />
            <rect x="32" y="24" width="8" height="8" fill="#B2CBE2" />
            <rect x="8" y="32" width="8.5" height="8" fill="#5D84A8" />
            <rect x="16.5" y="32" width="7.5" height="8" fill="#B2CBE2" />
            <rect x="24" y="32" width="8" height="8" fill="#EEE5C9" />
            <rect x="32" y="32" width="8" height="8" fill="#5D84A8" />
          </g>
        </svg>
      );

    case 'atomic':
      // Yellow circular radiation emblem
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <circle cx="24" cy="24" r="18" fill="#E3B334" stroke="#8C6A14" strokeWidth="1.6" />
          <circle cx="24" cy="24" r="14.5" fill="none" stroke="#312914" strokeWidth="1.4" opacity="0.4" />
          <path d="M24 24L16.5 11.2A14.8 14.8 0 0 1 31.5 11.2Z" fill="#25221B" />
          <path d="M24 24L9.2 24.4A14.8 14.8 0 0 0 16.8 36.9Z" fill="#25221B" />
          <path d="M24 24L31.2 36.9A14.8 14.8 0 0 0 38.8 24.4Z" fill="#25221B" />
          <circle cx="24" cy="24" r="4.2" fill="#E3B334" />
          <circle cx="24" cy="24" r="2.7" fill="#25221B" />
        </svg>
      );

    case 'chaturaji':
      // Four colored boats (Blue, Yellow, Red, Green)
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {[
            { x: 6, y: 6, fill: '#4B8CD6', stroke: '#1E4673' },
            { x: 25, y: 6, fill: '#E0AE31', stroke: '#7A5B10' },
            { x: 6, y: 25, fill: '#C74B45', stroke: '#6E1E1A' },
            { x: 25, y: 25, fill: '#5EA66E', stroke: '#23522D' },
          ].map((b, i) => (
            <g key={i} transform={`translate(${b.x}, ${b.y})`}>
              <path
                d="M8.5 1.5L3 10h11L8.5 1.5z"
                fill={b.fill}
                stroke={b.stroke}
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <path
                d="M1.5 11.5h14l-2.2 4.2H3.7l-2.2-4.2z"
                fill={b.fill}
                stroke={b.stroke}
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            </g>
          ))}
        </svg>
      );

    case 'giveaway':
      // Light blue wrapped gift box
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {/* Bow */}
          <path
            d="M24 14c-4-4-9-4.5-9-1s5 3.5 9 1zm0 0c4-4 9-4.5 9-1s-5 3.5-9 1z"
            fill="none"
            stroke="#2B74B8"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Lid */}
          <rect x="8" y="14" width="32" height="7" rx="1.5" fill="#9ACCEE" stroke="#3B79AC" strokeWidth="1.2" />
          {/* Box body */}
          <rect x="10" y="21" width="28" height="20" rx="1.5" fill="#7DBCEB" stroke="#3B79AC" strokeWidth="1.2" />
          {/* Vertical ribbon */}
          <rect x="21" y="14" width="6" height="27" fill="#2B74B8" />
        </svg>
      );

    case 'crazyhouse':
      // House with colorful eyes and happy smile
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <path
            d="M24 6L5 22h5v19h28V22h5L24 6z"
            fill="#C8C8C8"
            stroke="#595959"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M24 6L5 22h38L24 6z" fill="#7D7D7D" stroke="#4D4D4D" strokeWidth="1.4" strokeLinejoin="round" />
          {/* Left green eye, right blue eye */}
          <circle cx="18.5" cy="24.5" r="3" fill="#6BB647" />
          <circle cx="29.5" cy="24.5" r="3" fill="#4B97D8" />
          {/* Smile */}
          <path d="M16.5 31c1.8 4.2 13.2 4.2 15 0H16.5z" fill="#D93B34" />
        </svg>
      );
  }
}
