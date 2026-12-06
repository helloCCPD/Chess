import type { PlayerColor, PromotionPiece } from '../shared/chessTypes';

export type ChessVariantId =
  | 'four_player'
  | 'spell'
  | 'fog_of_war'
  | 'atomic'
  | 'chaturaji'
  | 'giveaway'
  | 'crazyhouse';

export type TwoPlayerVariantId = 'spell' | 'fog_of_war' | 'atomic' | 'giveaway' | 'crazyhouse';
export type FourPlayerVariantId = 'four_player' | 'chaturaji';

export type VariantOpponentMode = 'online' | 'bot' | 'pass_and_play';

export interface VariantCatalogItem {
  id: ChessVariantId;
  name: string;
  tagline: string;
  rulesSummary: string;
  playerCount: 2 | 4;
}

export const VARIANT_CATALOG: VariantCatalogItem[] = [
  {
    id: 'four_player',
    name: '4 Player Chess',
    tagline: 'Capture pieces and checkmate opponents to score points',
    rulesSummary:
      'Played on a 160-square cross board in clockwise order (Red, Blue, Yellow, Green). Earn points for captures and checkmates (+20); eliminated armies freeze in place.',
    playerCount: 4,
  },
  {
    id: 'spell',
    name: 'Spell Chess',
    tagline: 'Strategy meets sorcery. Cast Freeze or Jump spells before moving',
    rulesSummary:
      'Start with 5 Freeze spells (lock a 3×3 zone for the opponent’s reply) and 2 Jump spells (leap over a blocking piece), each with a 3-turn cooldown. Win by checkmate or capturing the King.',
    playerCount: 2,
  },
  {
    id: 'fog_of_war',
    name: 'Fog Of War',
    tagline: "Capture your opponent's king while only seeing reachable squares",
    rulesSummary:
      'You only see squares your pieces occupy or can legally move to. There is no check or checkmate—capture the enemy King hidden in the fog to win.',
    playerCount: 2,
  },
  {
    id: 'atomic',
    name: 'Atomic',
    tagline: 'Captures lead to an explosion affecting all adjacent pieces',
    rulesSummary:
      'Every capture triggers a 3×3 explosion removing the capturer, target, and surrounding non-pawn pieces. Kings cannot capture. Win by checkmate or exploding the enemy King.',
    playerCount: 2,
  },
  {
    id: 'chaturaji',
    name: 'Chaturaji',
    tagline: 'Ancient Indian 4 Player Chess',
    rulesSummary:
      'Four armies of King, Elephant (Rook), Knight, Boat (2-square diagonal leap), and 4 Pawns battle on an 8×8 board. Capture enemy Kings (+5) and pieces to score highest.',
    playerCount: 4,
  },
  {
    id: 'giveaway',
    name: 'Giveaway',
    tagline: 'Give away all your pieces or get stalemated to win',
    rulesSummary:
      'Captures are mandatory whenever available. The King has no royal status and can be captured or promoted to. First player to lose all pieces or have zero legal moves wins.',
    playerCount: 2,
  },
  {
    id: 'crazyhouse',
    name: 'Crazyhouse',
    tagline: 'Place pieces you capture onto the board to win',
    rulesSummary:
      'Captured enemy pieces flip to your color and enter your reserve pocket (promoted pieces revert to pawns). On any turn, drop a reserve piece onto an empty square.',
    playerCount: 2,
  },
];

export function isFourPlayerVariant(id: ChessVariantId): id is FourPlayerVariantId {
  return id === 'four_player' || id === 'chaturaji';
}

export type TwoPlayerPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type TwoPlayerPromoPiece = PromotionPiece | 'k';

export interface TwoPlayerPiece {
  type: TwoPlayerPieceType;
  color: PlayerColor;
  isPromoted?: boolean;
}

export interface Coord {
  r: number;
  c: number;
}

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface SpellPlayerState {
  freezeCharges: number;
  jumpCharges: number;
  freezeCooldown: number;
  jumpCooldown: number;
}

export interface FrozenZone {
  center: Coord;
  frozenBy: PlayerColor;
}

export type PocketPieceType = 'p' | 'n' | 'b' | 'r' | 'q';
export type CrazyhousePocket = Record<PocketPieceType, number>;

export interface TwoPlayerMove {
  from?: Coord;
  to: Coord;
  promotion?: TwoPlayerPromoPiece;
  dropType?: PocketPieceType;
  castSpell?: {
    type: 'freeze' | 'jump';
    target?: Coord;
  };
  isCapture?: boolean;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
  isJumpMove?: boolean;
  notation: string;
}

export interface TwoPlayerVariantMoveRecord {
  ply: number;
  color: PlayerColor;
  notation: string;
  explodedSquares?: Coord[];
}

export interface TwoPlayerVariantState {
  variant: TwoPlayerVariantId;
  board: (TwoPlayerPiece | null)[][];
  turn: PlayerColor;
  castling: CastlingRights;
  epSquare: Coord | null;
  halfmoveClock: number;
  fullmoveNumber: number;
  status: 'playing' | 'win' | 'draw';
  winner: PlayerColor | null;
  endReason: string | null;
  lastMove: { from?: Coord; to: Coord; exploded?: Coord[] } | null;
  moves: TwoPlayerVariantMoveRecord[];
  // Crazyhouse reserves
  pockets: Record<PlayerColor, CrazyhousePocket>;
  // Spell Chess state
  spells: Record<PlayerColor, SpellPlayerState>;
  activeFreeze: FrozenZone | null;
  pendingJump: boolean;
  spellCastThisTurn: boolean;
}

// 4-Player Shared Types
export type FourPlayerSeatColor = 'r' | 'b' | 'y' | 'g';

export const FOUR_PLAYER_ORDER: FourPlayerSeatColor[] = ['r', 'b', 'y', 'g'];

export const FOUR_PLAYER_META: Record<
  FourPlayerSeatColor,
  { name: string; hex: string; borderHex: string; lightText: string }
> = {
  r: { name: 'Red', hex: '#D9433E', borderHex: '#F26B66', lightText: '#FFD5D3' },
  b: { name: 'Blue', hex: '#3B82F6', borderHex: '#60A5FA', lightText: '#DBEAFE' },
  y: { name: 'Yellow', hex: '#EAB308', borderHex: '#FACC15', lightText: '#FEF9C3' },
  g: { name: 'Green', hex: '#22C55E', borderHex: '#4ADE80', lightText: '#DCFCE7' },
};

export type FourPlayerPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k' | 't' | 'e';

export interface FourPlayerPiece {
  type: FourPlayerPieceType;
  color: FourPlayerSeatColor;
  eliminated?: boolean;
  hasMoved?: boolean;
}

export interface FourPlayerMove {
  from: Coord;
  to: Coord;
  promotion?: 'q' | 'e';
  isCapture?: boolean;
  notation: string;
}

export interface FourPlayerMoveRecord {
  ply: number;
  color: FourPlayerSeatColor;
  notation: string;
  pointsEarned: number;
}

export interface FourPlayerVariantState {
  variant: FourPlayerVariantId;
  size: number; // 14 for four_player, 8 for chaturaji
  board: (FourPlayerPiece | null)[][];
  turn: FourPlayerSeatColor;
  eliminated: Record<FourPlayerSeatColor, boolean>;
  scores: Record<FourPlayerSeatColor, number>;
  status: 'playing' | 'finished';
  winner: FourPlayerSeatColor | null;
  endReason: string | null;
  lastMove: { from: Coord; to: Coord } | null;
  moves: FourPlayerMoveRecord[];
}

// Variant WebSocket Multiplayer Room Types
export type VariantRoomRole = PlayerColor | FourPlayerSeatColor | 'spectator';

export interface VariantSeatInfo {
  name: string;
  connected: boolean;
  isBot?: boolean;
}

export interface VariantChatMessage {
  id: string;
  senderName: string;
  senderRole: PlayerColor | FourPlayerSeatColor;
  text: string;
  timestamp: number;
}

export interface VariantRoomSnapshot {
  code: string;
  variant: ChessVariantId;
  isFourPlayer: boolean;
  roomStatus: 'waiting' | 'playing' | 'finished';
  seats2P?: { w: VariantSeatInfo | null; b: VariantSeatInfo | null };
  seats4P?: Record<FourPlayerSeatColor, VariantSeatInfo | null>;
  spectatorCount: number;
  state2P?: TwoPlayerVariantState;
  state4P?: FourPlayerVariantState;
  rematchVotes: string[];
  chat: VariantChatMessage[];
  hostRole: PlayerColor | FourPlayerSeatColor;
}

export type VariantClientWsMessage =
  | {
      type: 'variant:create';
      variant: ChessVariantId;
      playerName: string;
      preferredColor?: 'w' | 'b' | 'random';
      playerToken?: string;
    }
  | {
      type: 'variant:join';
      code: string;
      playerName: string;
      playerToken?: string;
    }
  | {
      type: 'variant:move';
      code: string;
      move2P?: TwoPlayerMove;
      move4P?: FourPlayerMove;
    }
  | {
      type: 'variant:spell';
      code: string;
      spellType: 'freeze' | 'jump';
      target?: Coord;
    }
  | {
      type: 'variant:start_with_bots';
      code: string;
    }
  | {
      type: 'variant:resign';
      code: string;
    }
  | {
      type: 'variant:rematch';
      code: string;
    }
  | {
      type: 'variant:chat';
      code: string;
      text: string;
      clientMsgId?: string;
    }
  | {
      type: 'variant:leave';
      code: string;
    };

export type VariantServerWsMessage =
  | {
      type: 'variant:joined';
      code: string;
      role: VariantRoomRole;
      playerToken: string;
      state: VariantRoomSnapshot;
    }
  | {
      type: 'variant:state';
      state: VariantRoomSnapshot;
    }
  | {
      type: 'variant:error';
      code?: string;
      message: string;
    };

