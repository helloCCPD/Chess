import {
  BOARD_THEMES,
  type BoardCustomization,
  type PieceType,
  type PlayerColor,
} from './chessTypes.ts';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6, rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(rng() * ROOM_ALPHABET.length);
    code += ROOM_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidRoomCode(code: string): boolean {
  const normalized = normalizeRoomCode(code);
  return normalized.length >= 4 && normalized.length <= 10;
}

export interface BoardSquareMeta {
  square: string;
  fileIndex: number; // 0..7 ('a'..'h')
  rankIndex: number; // 0..7 ('1'..'8')
  fileLabel: string;
  rankLabel: string;
  isLight: boolean;
  showFileLabel: boolean;
  showRankLabel: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function computeBoardSquares(orientation: PlayerColor): BoardSquareMeta[] {
  const squares: BoardSquareMeta[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const fileIndex = orientation === 'w' ? col : 7 - col;
      const rankIndex = orientation === 'w' ? 7 - row : row;
      const fileLabel = FILES[fileIndex];
      const rankLabel = String(rankIndex + 1);
      const isLight = (fileIndex + rankIndex) % 2 === 1;
      squares.push({
        square: `${fileLabel}${rankLabel}`,
        fileIndex,
        rankIndex,
        fileLabel,
        rankLabel,
        isLight,
        showFileLabel: row === 7,
        showRankLabel: col === 0,
      });
    }
  }
  return squares;
}

export interface PieceOnSquare {
  type: PieceType;
  color: PlayerColor;
}

export function parseFenBoard(fen: string): Record<string, PieceOnSquare> {
  const placement = fen.split(' ')[0] ?? '';
  const rows = placement.split('/');
  const board: Record<string, PieceOnSquare> = {};

  for (let r = 0; r < 8; r++) {
    const rowStr = rows[r] ?? '';
    let fileIdx = 0;
    const rankNum = 8 - r;
    for (const ch of rowStr) {
      if (ch >= '1' && ch <= '8') {
        fileIdx += Number(ch);
      } else {
        const color: PlayerColor = ch === ch.toUpperCase() ? 'w' : 'b';
        const type = ch.toLowerCase() as PieceType;
        if (fileIdx < 8 && ['p', 'n', 'b', 'r', 'q', 'k'].includes(type)) {
          board[`${FILES[fileIdx]}${rankNum}`] = { type, color };
        }
        fileIdx++;
      }
    }
  }
  return board;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceType, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

export interface MaterialSummary {
  capturedByWhite: PieceType[]; // black pieces captured by white
  capturedByBlack: PieceType[]; // white pieces captured by black
  whiteAdvantage: number; // >0 means white is ahead, <0 means black is ahead
}

export function getCapturedPiecesAndMaterial(fen: string): MaterialSummary {
  const board = parseFenBoard(fen);
  const currentWhite: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const currentBlack: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const piece of Object.values(board)) {
    if (piece.color === 'w') {
      currentWhite[piece.type]++;
      whiteMaterial += PIECE_VALUES[piece.type];
    } else {
      currentBlack[piece.type]++;
      blackMaterial += PIECE_VALUES[piece.type];
    }
  }

  const order: Array<Exclude<PieceType, 'k'>> = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const t of order) {
    const missingBlack = Math.max(0, STARTING_COUNTS[t] - currentBlack[t]);
    for (let i = 0; i < missingBlack; i++) {
      capturedByWhite.push(t);
    }
    const missingWhite = Math.max(0, STARTING_COUNTS[t] - currentWhite[t]);
    for (let i = 0; i < missingWhite; i++) {
      capturedByBlack.push(t);
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMaterial - blackMaterial,
  };
}

export function formatClockMs(ms: number | null): string {
  if (ms === null) return '--:--';
  const clamped = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(clamped / 1000);
  if (totalSeconds < 10 && clamped > 0) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:0${totalSeconds}.${tenths}`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function resolveBoardColors(customization: BoardCustomization) {
  if (customization.themeId === 'custom') {
    return {
      lightSquare: customization.customLight,
      darkSquare: customization.customDark,
      highlightLight: mixHex(customization.customLight, customization.customHighlight, 0.55),
      highlightDark: mixHex(customization.customDark, customization.customHighlight, 0.65),
      checkGlow: '#E03E3E',
      boardBorder: '#262421',
    };
  }
  return BOARD_THEMES.find((t) => t.id === customization.themeId) ?? BOARD_THEMES[0];
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  if (!a || !b) return hexB;
  const r = Math.round(a[0] * (1 - weightB) + b[0] * weightB);
  const g = Math.round(a[1] * (1 - weightB) + b[1] * weightB);
  const bl = Math.round(a[2] * (1 - weightB) + b[2] * weightB);
  return `#${[r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function hexContrastColor(hex: string): string {
  return getRelativeLuminance(hex) > 0.36 ? '#1F2328' : '#F8FAFC';
}

export function findKingSquare(fen: string, color: PlayerColor): string | null {
  const board = parseFenBoard(fen);
  for (const [sq, piece] of Object.entries(board)) {
    if (piece.type === 'k' && piece.color === color) {
      return sq;
    }
  }
  return null;
}
