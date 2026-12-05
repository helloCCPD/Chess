import type { PromotionPiece } from './chessTypes';

export type AiDifficultyId = 'casual' | 'club' | 'master' | 'grandmaster';

export interface AiDifficultyConfig {
  id: AiDifficultyId;
  label: string;
  eloHint: string;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
}

export const AI_DIFFICULTIES: AiDifficultyConfig[] = [
  {
    id: 'casual',
    label: 'Casual',
    eloHint: '~800',
    skillLevel: 2,
    depth: 4,
    movetimeMs: 250,
  },
  {
    id: 'club',
    label: 'Club',
    eloHint: '~1400',
    skillLevel: 8,
    depth: 8,
    movetimeMs: 500,
  },
  {
    id: 'master',
    label: 'Master',
    eloHint: '~2100',
    skillLevel: 15,
    depth: 12,
    movetimeMs: 900,
  },
  {
    id: 'grandmaster',
    label: 'Grandmaster',
    eloHint: 'Max',
    skillLevel: 20,
    depth: 15,
    movetimeMs: 1400,
  },
];

export interface ParsedUciMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

export function parseBestMoveLine(line: string): ParsedUciMove | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('bestmove ')) return null;
  const parts = trimmed.split(/\s+/);
  const uci = parts[1];
  if (!uci || uci === '(none)' || uci.length < 4) return null;

  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) {
    return null;
  }

  const promoChar = uci[4];
  const promotion: PromotionPiece | undefined =
    promoChar === 'q' || promoChar === 'r' || promoChar === 'b' || promoChar === 'n'
      ? promoChar
      : undefined;

  return { from, to, promotion };
}

export function getAiDifficultyConfig(id: AiDifficultyId): AiDifficultyConfig {
  return AI_DIFFICULTIES.find((d) => d.id === id) ?? AI_DIFFICULTIES[1];
}
