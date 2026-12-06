import type { FourPlayerPieceType, FourPlayerSeatColor } from '../../variants/variantTypes';

interface FourPlayerPieceSvgProps {
  type: FourPlayerPieceType;
  color: FourPlayerSeatColor;
  eliminated?: boolean;
  className?: string;
}

const SEAT_PALETTES: Record<
  FourPlayerSeatColor,
  { fill: string; shade: string; stroke: string; detail: string }
> = {
  r: { fill: '#E8534E', shade: '#B6322E', stroke: '#4A1210', detail: '#FFD7D5' },
  b: { fill: '#4E8FE8', shade: '#2A63B5', stroke: '#10284B', detail: '#DCEBFF' },
  y: { fill: '#F3C13A', shade: '#C49218', stroke: '#4D3604', detail: '#FFF4CC' },
  g: { fill: '#49BA6F', shade: '#288749', stroke: '#0F3B1E', detail: '#D9FCE4' },
};

const ELIMINATED_PALETTE = {
  fill: '#8E8C88',
  shade: '#63615E',
  stroke: '#33312F',
  detail: '#C8C6C2',
};

export function FourPlayerPieceSvg({
  type,
  color,
  eliminated = false,
  className = 'w-full h-full',
}: FourPlayerPieceSvgProps) {
  const p = eliminated ? ELIMINATED_PALETTE : SEAT_PALETTES[color];

  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
              fill={p.fill}
            />
            <path d="M12.5 36.5h20c.6 1.1.95 2.05.95 3H11.55c0-.95.35-1.9.95-3z" fill={p.shade} stroke="none" />
          </g>
        </svg>
      );

    case 'r':
    case 'e': // Chaturaji Elephant (moves like Rook) gets a distinct crowned rook / elephant silhouette
      if (type === 'e') {
        return (
          <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
            <g fill={p.fill} stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 38h23v-4H11v4z" fill={p.shade} />
              <path d="M14 34V21c0-6 4-10 9.5-10 5 0 8.5 3.5 8.5 9v5c0 1.8 2 2 2 4s-2 2-3.5 1.5c-1-.3-1.5-2.5-1.5-4.5v8H14z" />
              <circle cx="24" cy="17" r="1.4" fill={p.detail} stroke="none" />
              <path d="M18 19c-2 2-2 6 0 8" fill="none" stroke={p.detail} strokeWidth="1.5" />
            </g>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill={p.fill} stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3z" fill={p.shade} />
            <path d="M12 36v-4h21v4H12z" />
            <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill={p.shade} />
          </g>
        </svg>
      );

    case 't': // Chaturaji Boat (2-square diagonal leap)
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 8L10 27h25L22.5 8z" fill={p.fill} />
            <path d="M22.5 8v21" stroke={p.detail} strokeWidth="1.5" />
            <path d="M7 29h31l-4.5 9h-22L7 29z" fill={p.shade} />
          </g>
        </svg>
      );

    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={p.fill} />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
              fill={p.fill}
            />
            <circle cx="15" cy="15.5" r="1.3" fill={p.detail} stroke="none" />
          </g>
        </svg>
      );

    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" fill={p.shade} />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill={p.fill} />
            <circle cx="22.5" cy="8" r="2.4" fill={p.fill} />
            <path d="M22.5 15.5v5M20 18h5" stroke={p.detail} strokeWidth="1.6" />
          </g>
        </svg>
      );

    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="12" r="2.3" fill={p.fill} />
            <circle cx="14" cy="9" r="2.3" fill={p.fill} />
            <circle cx="22.5" cy="8" r="2.3" fill={p.fill} />
            <circle cx="31" cy="9" r="2.3" fill={p.fill} />
            <circle cx="39" cy="12" r="2.3" fill={p.fill} />
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              fill={p.fill}
            />
            <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" fill={p.shade} />
          </g>
        </svg>
      );

    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" stroke={p.stroke} strokeWidth="2.2" />
            <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill={p.fill} />
            <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill={p.fill} />
          </g>
        </svg>
      );
  }
}
