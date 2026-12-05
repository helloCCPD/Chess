import type { PieceStyleId, PieceType, PlayerColor } from '../shared/chessTypes';

interface ChessPieceSvgProps {
  type: PieceType;
  color: PlayerColor;
  styleId: PieceStyleId;
  className?: string;
}

interface PaletteConfig {
  fill: string;
  shade: string;
  stroke: string;
  detailStroke: string;
}

function getPalette(color: PlayerColor, styleId: PieceStyleId): PaletteConfig {
  if (styleId === 'woodcut') {
    return color === 'w'
      ? {
          fill: '#FBF1DC',
          shade: '#DEC8A4',
          stroke: '#4C331E',
          detailStroke: '#4C331E',
        }
      : {
          fill: '#3A2619',
          shade: '#26180F',
          stroke: '#1A100A',
          detailStroke: '#D8B991',
        };
  }

  if (styleId === 'minimal') {
    return color === 'w'
      ? {
          fill: '#FFFFFF',
          shade: '#E5E7EB',
          stroke: '#1F2937',
          detailStroke: '#1F2937',
        }
      : {
          fill: '#1F2937',
          shade: '#111827',
          stroke: '#0B0F17',
          detailStroke: '#E5E7EB',
        };
  }

  // 'neo' — Classic Chess.com Neo Staunton crisp palette
  return color === 'w'
    ? {
        fill: '#FFFFFF',
        shade: '#DCDAD5',
        stroke: '#312E2B',
        detailStroke: '#312E2B',
      }
    : {
        fill: '#474542',
        shade: '#2D2B29',
        stroke: '#1B1A18',
        detailStroke: '#D7D5D0',
      };
}

export function ChessPieceSvg({ type, color, styleId, className = 'w-full h-full' }: ChessPieceSvgProps) {
  const p = getPalette(color, styleId);

  if (styleId === 'minimal') {
    return <MinimalPiece type={type} palette={p} className={className} />;
  }

  // Staunton vector set (Neo & Woodcut share clean Staunton silhouettes with distinct palettes/accents)
  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill={p.fill} />
            <path d="M12.5 36.5h20c.6 1.1.95 2.05.95 3H11.55c0-.95.35-1.9.95-3z" fill={p.shade} stroke="none" />
            <path d="M11 39.5h23" stroke={p.stroke} />
          </g>
        </svg>
      );

    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g fill={p.fill} stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 39h27v-3H9v3z" fill={p.shade} />
            <path d="M12 36v-4h21v4H12z" />
            <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5" />
            <path d="M34 14l-3 3H14l-3-3" />
            <path d="M31 17v12.5H14V17" />
            <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill={p.shade} />
            <path d="M11 14h23" fill="none" stroke={p.detailStroke} strokeWidth="1.2" />
            <path d="M14 17h17" fill="none" stroke={p.detailStroke} strokeWidth="1.1" />
            <path d="M14 29.5h17" fill="none" stroke={p.detailStroke} strokeWidth="1.1" />
          </g>
        </svg>
      );

    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
              fill={p.fill}
            />
            <path
              d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
              fill={p.fill}
            />
            <circle cx="15" cy="15.5" r="1.1" fill={p.detailStroke} stroke="none" />
            <path d="M9.5 25.5a0.5 0.5 0 1 1-1 0 0.5 0.5 0 1 1 1 0z" fill={p.detailStroke} stroke="none" />
            <path d="M29.5 35.5c1.5-5 1-11.5-1.5-16" fill="none" stroke={p.detailStroke} strokeWidth="1.2" opacity="0.7" />
            <path d="M14.5 39h24" stroke={p.stroke} />
          </g>
        </svg>
      );

    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" fill={p.shade} />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill={p.fill} />
            <circle cx="22.5" cy="8" r="2.4" fill={p.fill} />
            <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke={p.detailStroke} strokeWidth="1.4" />
          </g>
        </svg>
      );

    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="6" cy="12" r="2.3" fill={p.fill} />
            <circle cx="14" cy="9" r="2.3" fill={p.fill} />
            <circle cx="22.5" cy="8" r="2.3" fill={p.fill} />
            <circle cx="31" cy="9" r="2.3" fill={p.fill} />
            <circle cx="39" cy="12" r="2.3" fill={p.fill} />
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              fill={p.fill}
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              fill={p.shade}
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={p.detailStroke} strokeWidth="1.2" />
          </g>
        </svg>
      );

    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <g stroke={p.stroke} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={p.stroke} strokeWidth="2" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={p.fill}
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={p.fill}
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke={p.detailStroke} strokeWidth="1.3" />
          </g>
        </svg>
      );
  }
}

function MinimalPiece({
  type,
  palette,
  className,
}: {
  type: PieceType;
  palette: PaletteConfig;
  className: string;
}) {
  switch (type) {
    case 'p':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="14" r="5" fill={palette.fill} stroke={palette.stroke} strokeWidth="2" />
          <path d="M15 38h15l-3.5-16h-8L15 38z" fill={palette.fill} stroke={palette.stroke} strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'r':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M12 10h5v4h3v-4h5v4h3v-4h5v8l-3 3v12l2 5H13l2-5V21l-3-3v-8z"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'n':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M14 38h19l-2-19-8-9-11 8 3 5 6-2-7 17z"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="17" r="1.4" fill={palette.detailStroke} />
        </svg>
      );
    case 'b':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <circle cx="22.5" cy="8.5" r="2.2" fill={palette.fill} stroke={palette.stroke} strokeWidth="1.8" />
          <path
            d="M22.5 12c-5.5 4.5-7 11-4 17l-4.5 9h17l-4.5-9c3-6 1.5-12.5-4-17z"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M19 20l7-5" stroke={palette.detailStroke} strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'q':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path
            d="M10 15l6.5 9L22.5 11l6 13 6.5-9-3 17H13l-3-17z"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="12" y="34" width="21" height="4" rx="1" fill={palette.shade} stroke={palette.stroke} strokeWidth="2" />
        </svg>
      );
    case 'k':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          <path d="M22.5 7v8M18.5 11h8" stroke={palette.stroke} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M14 18h17l-2.5 15h-12L14 18z"
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="12" y="34" width="21" height="4" rx="1" fill={palette.shade} stroke={palette.stroke} strokeWidth="2" />
        </svg>
      );
  }
}
