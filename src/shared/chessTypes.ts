export type PlayerColor = 'w' | 'b';
export type RoomRole = PlayerColor | 'spectator';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type BoardThemeId =
  | 'chesscom_green'
  | 'tournament_walnut'
  | 'icy_slate'
  | 'midnight_charcoal'
  | 'classic_mahogany'
  | 'newspaper_ink'
  | 'custom';

export type PieceStyleId = 'neo' | 'woodcut' | 'minimal';
export type CoordinatesMode = 'inside' | 'outside' | 'off';

export interface BoardThemeDefinition {
  id: Exclude<BoardThemeId, 'custom'>;
  name: string;
  lightSquare: string;
  darkSquare: string;
  highlightLight: string;
  highlightDark: string;
  checkGlow: string;
  boardBorder: string;
}

export interface BoardCustomization {
  themeId: BoardThemeId;
  customLight: string;
  customDark: string;
  customHighlight: string;
  pieceStyle: PieceStyleId;
  coordinates: CoordinatesMode;
  showLegalMoves: boolean;
  soundEnabled: boolean;
  autoQueen: boolean;
}

export const BOARD_THEMES: BoardThemeDefinition[] = [
  {
    id: 'chesscom_green',
    name: 'Tournament Green',
    lightSquare: '#EEEED2',
    darkSquare: '#769656',
    highlightLight: '#F7F769',
    highlightDark: '#BACA2B',
    checkGlow: '#E03E3E',
    boardBorder: '#262421',
  },
  {
    id: 'tournament_walnut',
    name: 'Tournament Walnut',
    lightSquare: '#F0D9B5',
    darkSquare: '#B58863',
    highlightLight: '#F7EC74',
    highlightDark: '#DAC34B',
    checkGlow: '#D9383A',
    boardBorder: '#3D2B1F',
  },
  {
    id: 'icy_slate',
    name: 'Icy Slate',
    lightSquare: '#DEE3E6',
    darkSquare: '#8CA2AD',
    highlightLight: '#B9E2F5',
    highlightDark: '#73B2D9',
    checkGlow: '#E03E3E',
    boardBorder: '#2B363C',
  },
  {
    id: 'midnight_charcoal',
    name: 'Midnight Charcoal',
    lightSquare: '#A9B0B7',
    darkSquare: '#4E555E',
    highlightLight: '#D4CC72',
    highlightDark: '#9A9648',
    checkGlow: '#E03E3E',
    boardBorder: '#1D2024',
  },
  {
    id: 'classic_mahogany',
    name: 'Classic Mahogany',
    lightSquare: '#EED2B5',
    darkSquare: '#9E6B47',
    highlightLight: '#F7E774',
    highlightDark: '#CBB148',
    checkGlow: '#D9383A',
    boardBorder: '#362116',
  },
  {
    id: 'newspaper_ink',
    name: 'Newspaper Ink',
    lightSquare: '#F4F4F0',
    darkSquare: '#5C5E5C',
    highlightLight: '#E8DF7A',
    highlightDark: '#9C9642',
    checkGlow: '#D9383A',
    boardBorder: '#202120',
  },
];

export const DEFAULT_CUSTOMIZATION: BoardCustomization = {
  themeId: 'chesscom_green',
  customLight: '#EEEED2',
  customDark: '#769656',
  customHighlight: '#BACA2B',
  pieceStyle: 'neo',
  coordinates: 'inside',
  showLegalMoves: true,
  soundEnabled: true,
  autoQueen: false,
};

export type TimeControlId = 'untimed' | 'bullet_1_0' | 'blitz_3_2' | 'blitz_5_3' | 'rapid_10_0';

export interface TimeControlPreset {
  id: TimeControlId;
  label: string;
  initialMs: number | null;
  incrementMs: number;
}

export const TIME_CONTROLS: TimeControlPreset[] = [
  { id: 'untimed', label: 'Untimed', initialMs: null, incrementMs: 0 },
  { id: 'rapid_10_0', label: '10 min', initialMs: 10 * 60 * 1000, incrementMs: 0 },
  { id: 'blitz_5_3', label: '5 | 3', initialMs: 5 * 60 * 1000, incrementMs: 3000 },
  { id: 'blitz_3_2', label: '3 | 2', initialMs: 3 * 60 * 1000, incrementMs: 2000 },
  { id: 'bullet_1_0', label: '1 min', initialMs: 60 * 1000, incrementMs: 0 },
];

export type GameOutcomeStatus =
  | 'waiting'
  | 'playing'
  | 'checkmate'
  | 'stalemate'
  | 'draw'
  | 'resigned'
  | 'timeout';

export interface MoveRecord {
  ply: number;
  san: string;
  from: string;
  to: string;
  color: PlayerColor;
  fen: string;
  captured?: PieceType;
  promotion?: PromotionPiece;
}

export interface PlayerSeat {
  name: string;
  connected: boolean;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderRole: PlayerColor;
  text: string;
  timestamp: number;
}

export interface RoomSnapshot {
  code: string;
  fen: string;
  turn: PlayerColor;
  status: GameOutcomeStatus;
  winner: PlayerColor | null;
  endReason: string | null;
  moves: MoveRecord[];
  chat: ChatMessage[];
  white: PlayerSeat | null;
  black: PlayerSeat | null;
  spectatorCount: number;
  timeControl: TimeControlId;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  lastTickAt: number | null;
  drawOfferFrom: PlayerColor | null;
  rematchVotes: { w: boolean; b: boolean };
  inCheck: boolean;
}

export type PreferredColor = 'w' | 'b' | 'random';

export type ClientWsMessage =
  | {
      type: 'room:create';
      playerName: string;
      preferredColor: PreferredColor;
      timeControl: TimeControlId;
      playerToken?: string;
    }
  | {
      type: 'room:join';
      code: string;
      playerName: string;
      playerToken?: string;
    }
  | {
      type: 'room:move';
      code: string;
      from: string;
      to: string;
      promotion?: PromotionPiece;
    }
  | {
      type: 'room:chat';
      code: string;
      text: string;
      clientMsgId?: string;
    }
  | {
      type: 'room:resign';
      code: string;
    }
  | {
      type: 'room:draw_offer';
      code: string;
    }
  | {
      type: 'room:draw_respond';
      code: string;
      accept: boolean;
    }
  | {
      type: 'room:rematch';
      code: string;
    }
  | {
      type: 'room:leave';
      code: string;
    };

export type ServerWsMessage =
  | {
      type: 'room:joined';
      code: string;
      role: RoomRole;
      playerToken: string;
      state: RoomSnapshot;
    }
  | {
      type: 'room:state';
      state: RoomSnapshot;
    }
  | {
      type: 'room:error';
      code?: string;
      message: string;
    };
