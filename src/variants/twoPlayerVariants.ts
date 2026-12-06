import type { PlayerColor } from '../shared/chessTypes';
import type {
  CastlingRights,
  Coord,
  CrazyhousePocket,
  FrozenZone,
  PocketPieceType,
  TwoPlayerMove,
  TwoPlayerPiece,
  TwoPlayerPieceType,
  TwoPlayerPromoPiece,
  TwoPlayerVariantId,
  TwoPlayerVariantState,
} from './variantTypes';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function coordToSquare(coord: Coord): string {
  return `${FILES[coord.c]}${8 - coord.r}`;
}

export function squareToCoord(sq: string): Coord {
  const c = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const r = 8 - Number(sq[1]);
  return { r, c };
}

function emptyPocket(): CrazyhousePocket {
  return { p: 0, n: 0, b: 0, r: 0, q: 0 };
}

export function createInitialTwoPlayerBoard(): (TwoPlayerPiece | null)[][] {
  const back: TwoPlayerPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: (TwoPlayerPiece | null)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => null)
  );
  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: back[c], color: 'b' };
    board[1][c] = { type: 'p', color: 'b' };
    board[6][c] = { type: 'p', color: 'w' };
    board[7][c] = { type: back[c], color: 'w' };
  }
  return board;
}

export function createInitialTwoPlayerVariantState(
  variant: TwoPlayerVariantId
): TwoPlayerVariantState {
  const canCastle = variant !== 'giveaway';
  return {
    variant,
    board: createInitialTwoPlayerBoard(),
    turn: 'w',
    castling: {
      wK: canCastle,
      wQ: canCastle,
      bK: canCastle,
      bQ: canCastle,
    },
    epSquare: null,
    halfmoveClock: 0,
    fullmoveNumber: 1,
    status: 'playing',
    winner: null,
    endReason: null,
    lastMove: null,
    moves: [],
    pockets: { w: emptyPocket(), b: emptyPocket() },
    spells: {
      w: { freezeCharges: 5, jumpCharges: 2, freezeCooldown: 0, jumpCooldown: 0 },
      b: { freezeCharges: 5, jumpCharges: 2, freezeCooldown: 0, jumpCooldown: 0 },
    },
    activeFreeze: null,
    pendingJump: false,
    spellCastThisTurn: false,
  };
}

function cloneBoard(board: (TwoPlayerPiece | null)[][]): (TwoPlayerPiece | null)[][] {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function cloneState(state: TwoPlayerVariantState): TwoPlayerVariantState {
  return {
    ...state,
    board: cloneBoard(state.board),
    castling: { ...state.castling },
    epSquare: state.epSquare ? { ...state.epSquare } : null,
    lastMove: state.lastMove
      ? {
          from: state.lastMove.from ? { ...state.lastMove.from } : undefined,
          to: { ...state.lastMove.to },
          exploded: state.lastMove.exploded?.map((e) => ({ ...e })),
        }
      : null,
    moves: [...state.moves],
    pockets: {
      w: { ...state.pockets.w },
      b: { ...state.pockets.b },
    },
    spells: {
      w: { ...state.spells.w },
      b: { ...state.spells.b },
    },
    activeFreeze: state.activeFreeze
      ? { center: { ...state.activeFreeze.center }, frozenBy: state.activeFreeze.frozenBy }
      : null,
  };
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

export function isSquareFrozen(zone: FrozenZone | null, r: number, c: number): boolean {
  if (!zone) return false;
  return Math.abs(zone.center.r - r) <= 1 && Math.abs(zone.center.c - c) <= 1;
}

export function findKing(board: (TwoPlayerPiece | null)[][], color: PlayerColor): Coord | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

export function isSquareAttacked(
  board: (TwoPlayerPiece | null)[][],
  targetR: number,
  targetC: number,
  byColor: PlayerColor,
  variant: TwoPlayerVariantId
): boolean {
  // Knights
  const knightD: [number, number][] = [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ];
  for (const [dr, dc] of knightD) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }

  // Pawns (attack direction from byColor perspective)
  const pawnDir = byColor === 'w' ? -1 : 1;
  for (const dc of [-1, 1]) {
    const pr = targetR - pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }

  // Orthogonal rays (R / Q)
  const ortho: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of ortho) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (B / Q)
  const diag: [number, number][] = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  for (const [dr, dc] of diag) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // King adjacency (in Atomic, kings cannot capture, so kings do not put adjacent kings in check)
  if (variant !== 'atomic') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = targetR + dr;
        const nc = targetC + dc;
        if (inBounds(nr, nc)) {
          const p = board[nr][nc];
          if (p && p.color === byColor && p.type === 'k') return true;
        }
      }
    }
  }

  return false;
}

export function isInCheck(
  board: (TwoPlayerPiece | null)[][],
  color: PlayerColor,
  variant: TwoPlayerVariantId
): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  if (variant === 'atomic') {
    const oppKing = findKing(board, color === 'w' ? 'b' : 'w');
    if (oppKing && Math.abs(king.r - oppKing.r) <= 1 && Math.abs(king.c - oppKing.c) <= 1) {
      // Adjacent kings cannot capture each other in Atomic
      return false;
    }
  }
  return isSquareAttacked(board, king.r, king.c, color === 'w' ? 'b' : 'w', variant);
}

function generatePiecePseudoMoves(
  state: TwoPlayerVariantState,
  r: number,
  c: number
): TwoPlayerMove[] {
  const piece = state.board[r][c];
  if (!piece || piece.color !== state.turn) return [];

  // In Spell Chess, pieces inside an opponent-cast activeFreeze cannot move on this reply turn
  if (
    state.variant === 'spell' &&
    state.activeFreeze &&
    state.activeFreeze.frozenBy !== state.turn &&
    isSquareFrozen(state.activeFreeze, r, c)
  ) {
    return [];
  }

  const moves: TwoPlayerMove[] = [];
  const color = piece.color;
  const opp: PlayerColor = color === 'w' ? 'b' : 'w';
  const from = { r, c };
  const allowJump = state.variant === 'spell' && state.pendingJump;

  const promoChoices: TwoPlayerPromoPiece[] =
    state.variant === 'giveaway' ? ['q', 'r', 'b', 'n', 'k'] : ['q', 'r', 'b', 'n'];

  if (piece.type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRank = color === 'w' ? 6 : 1;
    const promoRank = color === 'w' ? 0 : 7;

    // Forward 1
    const r1 = r + dir;
    if (inBounds(r1, c) && !state.board[r1][c]) {
      if (r1 === promoRank) {
        for (const promo of promoChoices) {
          moves.push({
            from,
            to: { r: r1, c },
            promotion: promo,
            notation: `${coordToSquare({ r: r1, c })}=${promo.toUpperCase()}`,
          });
        }
      } else {
        moves.push({ from, to: { r: r1, c }, notation: coordToSquare({ r: r1, c }) });
        // Forward 2 from start rank
        const r2 = r + dir * 2;
        if (r === startRank && inBounds(r2, c) && !state.board[r2][c]) {
          moves.push({ from, to: { r: r2, c }, notation: coordToSquare({ r: r2, c }) });
        }
      }
    } else if (allowJump && inBounds(r1, c) && state.board[r1][c]) {
      // Spell Chess Jump: pawn can leap over 1 blocking piece directly ahead
      const r2 = r + dir * 2;
      if (inBounds(r2, c) && !state.board[r2][c]) {
        if (r2 === promoRank) {
          for (const promo of promoChoices) {
            moves.push({
              from,
              to: { r: r2, c },
              promotion: promo,
              isJumpMove: true,
              notation: `${coordToSquare({ r: r2, c })}=${promo.toUpperCase()}`,
            });
          }
        } else {
          moves.push({
            from,
            to: { r: r2, c },
            isJumpMove: true,
            notation: coordToSquare({ r: r2, c }),
          });
        }
      }
    }

    // Diagonal captures + En Passant
    for (const dc of [-1, 1]) {
      const nc = c + dc;
      if (!inBounds(r1, nc)) continue;
      const target = state.board[r1][nc];
      if (target && target.color === opp) {
        if (r1 === promoRank) {
          for (const promo of promoChoices) {
            moves.push({
              from,
              to: { r: r1, c: nc },
              promotion: promo,
              isCapture: true,
              notation: `${FILES[c]}x${coordToSquare({ r: r1, c: nc })}=${promo.toUpperCase()}`,
            });
          }
        } else {
          moves.push({
            from,
            to: { r: r1, c: nc },
            isCapture: true,
            notation: `${FILES[c]}x${coordToSquare({ r: r1, c: nc })}`,
          });
        }
      } else if (state.epSquare && state.epSquare.r === r1 && state.epSquare.c === nc) {
        moves.push({
          from,
          to: { r: r1, c: nc },
          isCapture: true,
          isEnPassant: true,
          notation: `${FILES[c]}x${coordToSquare({ r: r1, c: nc })}`,
        });
      }
    }
    return moves;
  }

  if (piece.type === 'n') {
    const jumps: [number, number][] = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const target = state.board[nr][nc];
      if (!target || target.color === opp) {
        const isCap = Boolean(target);
        moves.push({
          from,
          to: { r: nr, c: nc },
          isCapture: isCap,
          notation: `N${isCap ? 'x' : ''}${coordToSquare({ r: nr, c: nc })}`,
        });
      }
    }
    return moves;
  }

  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (!inBounds(nr, nc)) continue;
        const target = state.board[nr][nc];
        if (state.variant === 'atomic' && target) continue; // Atomic kings cannot capture
        if (!target || target.color === opp) {
          const isCap = Boolean(target);
          moves.push({
            from,
            to: { r: nr, c: nc },
            isCapture: isCap,
            notation: `K${isCap ? 'x' : ''}${coordToSquare({ r: nr, c: nc })}`,
          });
        } else if (allowJump) {
          // Spell Chess Jump allows King to leap over 1 blocking piece
          const jr = nr + dr;
          const jc = nc + dc;
          if (inBounds(jr, jc)) {
            const jTarget = state.board[jr][jc];
            if (!jTarget || jTarget.color === opp) {
              moves.push({
                from,
                to: { r: jr, c: jc },
                isCapture: Boolean(jTarget),
                isJumpMove: true,
                notation: `K${jTarget ? 'x' : ''}${coordToSquare({ r: jr, c: jc })}`,
              });
            }
          }
        }
      }
    }

    // Castling (disabled in Giveaway)
    if (state.variant !== 'giveaway') {
      const homeRank = color === 'w' ? 7 : 0;
      const kingSide = color === 'w' ? state.castling.wK : state.castling.bK;
      const queenSide = color === 'w' ? state.castling.wQ : state.castling.bQ;
      const kingFrozen =
        state.variant === 'spell' &&
        state.activeFreeze &&
        state.activeFreeze.frozenBy !== color &&
        isSquareFrozen(state.activeFreeze, homeRank, 4);

      if (r === homeRank && c === 4 && !kingFrozen) {
        const checkFreeRule = state.variant === 'fog_of_war' || state.variant === 'spell';
        const currentlyChecked = !checkFreeRule && isSquareAttacked(state.board, homeRank, 4, opp, state.variant);

        if (
          kingSide &&
          !state.board[homeRank][5] &&
          !state.board[homeRank][6] &&
          state.board[homeRank][7]?.type === 'r' &&
          state.board[homeRank][7]?.color === color
        ) {
          const rookFrozen =
            state.variant === 'spell' &&
            state.activeFreeze &&
            state.activeFreeze.frozenBy !== color &&
            isSquareFrozen(state.activeFreeze, homeRank, 7);
          const pathSafe =
            checkFreeRule ||
            (!currentlyChecked &&
              !isSquareAttacked(state.board, homeRank, 5, opp, state.variant) &&
              !isSquareAttacked(state.board, homeRank, 6, opp, state.variant));
          if (!rookFrozen && pathSafe) {
            moves.push({
              from,
              to: { r: homeRank, c: 6 },
              isCastle: 'K',
              notation: 'O-O',
            });
          }
        }

        if (
          queenSide &&
          !state.board[homeRank][3] &&
          !state.board[homeRank][2] &&
          !state.board[homeRank][1] &&
          state.board[homeRank][0]?.type === 'r' &&
          state.board[homeRank][0]?.color === color
        ) {
          const rookFrozen =
            state.variant === 'spell' &&
            state.activeFreeze &&
            state.activeFreeze.frozenBy !== color &&
            isSquareFrozen(state.activeFreeze, homeRank, 0);
          const pathSafe =
            checkFreeRule ||
            (!currentlyChecked &&
              !isSquareAttacked(state.board, homeRank, 3, opp, state.variant) &&
              !isSquareAttacked(state.board, homeRank, 2, opp, state.variant));
          if (!rookFrozen && pathSafe) {
            moves.push({
              from,
              to: { r: homeRank, c: 2 },
              isCastle: 'Q',
              notation: 'O-O-O',
            });
          }
        }
      }
    }
    return moves;
  }

  // Sliding pieces: r, b, q
  const dirs: [number, number][] = [];
  if (piece.type === 'r' || piece.type === 'q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (piece.type === 'b' || piece.type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  const letter = piece.type.toUpperCase();

  for (const [dr, dc] of dirs) {
    let jumped = false;
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const target = state.board[nr][nc];
      if (!target) {
        moves.push({
          from,
          to: { r: nr, c: nc },
          isJumpMove: jumped,
          notation: `${letter}${coordToSquare({ r: nr, c: nc })}`,
        });
      } else {
        if (target.color === opp) {
          moves.push({
            from,
            to: { r: nr, c: nc },
            isCapture: true,
            isJumpMove: jumped,
            notation: `${letter}x${coordToSquare({ r: nr, c: nc })}`,
          });
        }
        // Spell Chess Jump allows leaping over 1 blocking piece (friendly or enemy)
        if (allowJump && !jumped) {
          jumped = true;
        } else {
          break;
        }
      }
      nr += dr;
      nc += dc;
    }
  }

  return moves;
}

function generateDropMoves(state: TwoPlayerVariantState): TwoPlayerMove[] {
  if (state.variant !== 'crazyhouse') return [];
  const pocket = state.pockets[state.turn];
  const drops: TwoPlayerMove[] = [];
  const types: PocketPieceType[] = ['q', 'r', 'b', 'n', 'p'];

  for (const type of types) {
    if (pocket[type] <= 0) continue;
    for (let r = 0; r < 8; r++) {
      if (type === 'p' && (r === 0 || r === 7)) continue; // Pawns cannot drop on 1st or 8th rank
      for (let c = 0; c < 8; c++) {
        if (state.board[r][c]) continue;
        drops.push({
          to: { r, c },
          dropType: type,
          notation: `${type === 'p' ? '' : type.toUpperCase()}@${coordToSquare({ r, c })}`,
        });
      }
    }
  }
  return drops;
}

function updateCastlingForSquare(castling: CastlingRights, r: number, c: number) {
  if (r === 7 && c === 4) {
    castling.wK = false;
    castling.wQ = false;
  } else if (r === 7 && c === 7) {
    castling.wK = false;
  } else if (r === 7 && c === 0) {
    castling.wQ = false;
  } else if (r === 0 && c === 4) {
    castling.bK = false;
    castling.bQ = false;
  } else if (r === 0 && c === 7) {
    castling.bK = false;
  } else if (r === 0 && c === 0) {
    castling.bQ = false;
  }
}

export function applyBoardStep(
  state: TwoPlayerVariantState,
  move: TwoPlayerMove
): { next: TwoPlayerVariantState; explodedSquares: Coord[] } {
  const next = cloneState(state);
  const color = state.turn;
  const opp: PlayerColor = color === 'w' ? 'b' : 'w';
  const explodedSquares: Coord[] = [];

  if (move.dropType) {
    // Crazyhouse drop
    next.pockets[color][move.dropType] = Math.max(0, next.pockets[color][move.dropType] - 1);
    next.board[move.to.r][move.to.c] = { type: move.dropType, color };
    next.epSquare = null;
    next.halfmoveClock = move.dropType === 'p' ? 0 : next.halfmoveClock + 1;
    next.lastMove = { to: { ...move.to } };
    return { next, explodedSquares };
  }

  if (!move.from) return { next, explodedSquares };
  const moving = next.board[move.from.r][move.from.c];
  if (!moving) return { next, explodedSquares };

  let capturedPiece = next.board[move.to.r][move.to.c];
  let capturedCoord: Coord | null = capturedPiece ? { ...move.to } : null;

  if (move.isEnPassant) {
    const epRow = color === 'w' ? move.to.r + 1 : move.to.r - 1;
    capturedPiece = next.board[epRow][move.to.c];
    next.board[epRow][move.to.c] = null;
    capturedCoord = { r: epRow, c: move.to.c };
  }

  // Move piece
  next.board[move.from.r][move.from.c] = null;
  let placedPiece: TwoPlayerPiece = { ...moving };
  if (move.promotion) {
    placedPiece = { type: move.promotion, color, isPromoted: true };
  }
  next.board[move.to.r][move.to.c] = placedPiece;

  // Castling rook move
  if (move.isCastle === 'K') {
    const rook = next.board[move.from.r][7];
    next.board[move.from.r][7] = null;
    next.board[move.from.r][5] = rook;
  } else if (move.isCastle === 'Q') {
    const rook = next.board[move.from.r][0];
    next.board[move.from.r][0] = null;
    next.board[move.from.r][3] = rook;
  }

  // Update castling rights
  updateCastlingForSquare(next.castling, move.from.r, move.from.c);
  updateCastlingForSquare(next.castling, move.to.r, move.to.c);

  // En passant square
  if (moving.type === 'p' && Math.abs(move.to.r - move.from.r) === 2 && !move.isJumpMove) {
    next.epSquare = { r: (move.from.r + move.to.r) / 2, c: move.from.c };
  } else {
    next.epSquare = null;
  }

  // Crazyhouse capture reserve
  if (state.variant === 'crazyhouse' && capturedPiece && capturedPiece.type !== 'k') {
    const pocketType: PocketPieceType = capturedPiece.isPromoted
      ? 'p'
      : (capturedPiece.type as PocketPieceType);
    next.pockets[color][pocketType] += 1;
  }

  // Atomic capture explosion
  if (state.variant === 'atomic' && capturedCoord) {
    const blastCenter = move.to;
    next.board[blastCenter.r][blastCenter.c] = null;
    explodedSquares.push({ ...blastCenter });
    updateCastlingForSquare(next.castling, blastCenter.r, blastCenter.c);

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const br = blastCenter.r + dr;
        const bc = blastCenter.c + dc;
        if (!inBounds(br, bc)) continue;
        const adj = next.board[br][bc];
        if (adj && adj.type !== 'p') {
          next.board[br][bc] = null;
          explodedSquares.push({ r: br, c: bc });
          updateCastlingForSquare(next.castling, br, bc);
        }
      }
    }
  }

  next.halfmoveClock =
    moving.type === 'p' || Boolean(capturedPiece) ? 0 : next.halfmoveClock + 1;
  next.lastMove = {
    from: { ...move.from },
    to: { ...move.to },
    exploded: explodedSquares.length > 0 ? explodedSquares : undefined,
  };

  void opp;
  return { next, explodedSquares };
}

export function getLegalTwoPlayerMoves(state: TwoPlayerVariantState): TwoPlayerMove[] {
  if (state.status !== 'playing') return [];

  const color = state.turn;
  const opp: PlayerColor = color === 'w' ? 'b' : 'w';
  const raw: TwoPlayerMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        raw.push(...generatePiecePseudoMoves(state, r, c));
      }
    }
  }

  if (state.variant === 'crazyhouse') {
    raw.push(...generateDropMoves(state));
  }

  // Giveaway: mandatory captures, king has no royal safety constraint
  if (state.variant === 'giveaway') {
    const captures = raw.filter((m) => m.isCapture);
    return captures.length > 0 ? captures : raw;
  }

  // Fog of War & Spell Chess: kings can move into check and be directly captured
  if (state.variant === 'fog_of_war' || state.variant === 'spell') {
    return raw;
  }

  // Atomic & Crazyhouse: must not leave own king in check (and in Atomic, own king must not explode!)
  return raw.filter((move) => {
    const { next } = applyBoardStep(state, move);
    const ownKingAlive = findKing(next.board, color) !== null;
    if (!ownKingAlive) return false;
    if (state.variant === 'atomic') {
      const oppKingAlive = findKing(next.board, opp) !== null;
      if (!oppKingAlive) return true; // Exploding opponent king wins immediately even if in check
    }
    return !isInCheck(next.board, color, state.variant);
  });
}

export function castSpellInPlace(
  state: TwoPlayerVariantState,
  spellType: 'freeze' | 'jump',
  target?: Coord
): { ok: true; state: TwoPlayerVariantState } | { ok: false; error: string } {
  if (state.variant !== 'spell') {
    return { ok: false, error: 'Spells are only available in Spell Chess.' };
  }
  if (state.status !== 'playing') {
    return { ok: false, error: 'Game has already ended.' };
  }
  if (state.spellCastThisTurn) {
    return { ok: false, error: 'You can cast at most one spell per turn.' };
  }
  const spellState = state.spells[state.turn];
  if (spellType === 'freeze') {
    if (spellState.freezeCharges <= 0) return { ok: false, error: 'No Freeze charges left.' };
    if (spellState.freezeCooldown > 0) {
      return { ok: false, error: `Freeze cooling down (${spellState.freezeCooldown} turns).` };
    }
    if (!target || !inBounds(target.r, target.c)) {
      return { ok: false, error: 'Select a square to freeze.' };
    }
    const next = cloneState(state);
    next.spells[state.turn].freezeCharges -= 1;
    next.spells[state.turn].freezeCooldown = 3;
    next.activeFreeze = { center: { ...target }, frozenBy: state.turn };
    next.spellCastThisTurn = true;
    return { ok: true, state: next };
  } else {
    if (spellState.jumpCharges <= 0) return { ok: false, error: 'No Jump charges left.' };
    if (spellState.jumpCooldown > 0) {
      return { ok: false, error: `Jump cooling down (${spellState.jumpCooldown} turns).` };
    }
    const next = cloneState(state);
    next.spells[state.turn].jumpCharges -= 1;
    next.spells[state.turn].jumpCooldown = 3;
    next.pendingJump = true;
    next.spellCastThisTurn = true;
    return { ok: true, state: next };
  }
}

function countPieces(board: (TwoPlayerPiece | null)[][], color: PlayerColor): number {
  let count = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color === color) count++;
    }
  }
  return count;
}

export function applyTwoPlayerVariantMove(
  state: TwoPlayerVariantState,
  move: TwoPlayerMove
): TwoPlayerVariantState | null {
  if (state.status !== 'playing') return null;

  let workingState = state;
  if (move.castSpell) {
    const spellRes = castSpellInPlace(workingState, move.castSpell.type, move.castSpell.target);
    if (!spellRes.ok) return null;
    workingState = spellRes.state;
  }

  const legal = getLegalTwoPlayerMoves(workingState);
  const matched = legal.find((m) => {
    if (move.dropType) {
      return m.dropType === move.dropType && m.to.r === move.to.r && m.to.c === move.to.c;
    }
    return (
      m.from &&
      move.from &&
      m.from.r === move.from.r &&
      m.from.c === move.from.c &&
      m.to.r === move.to.r &&
      m.to.c === move.to.c &&
      (m.promotion ?? undefined) === (move.promotion ?? undefined)
    );
  });

  if (!matched) return null;

  const { next, explodedSquares } = applyBoardStep(workingState, matched);
  const mover = workingState.turn;
  const nextTurn: PlayerColor = mover === 'w' ? 'b' : 'w';

  // Spell Chess cooldown & freeze expiry progression
  if (next.variant === 'spell') {
    // Freeze cast by the opponent expires once we finish replying to it
    if (workingState.activeFreeze && workingState.activeFreeze.frozenBy !== mover) {
      next.activeFreeze = null;
    }
    next.pendingJump = false;
    next.spellCastThisTurn = false;
    // Decrement cooldowns on mover's spells if they did NOT just cast that spell this turn
    if (mover === 'w' || mover === 'b') {
      const justCastFreeze =
        Boolean(move.castSpell?.type === 'freeze') ||
        (workingState.spellCastThisTurn &&
          workingState.activeFreeze?.frozenBy === mover &&
          workingState.spells[mover].freezeCooldown === 3);
      const justCastJump =
        Boolean(move.castSpell?.type === 'jump') ||
        (workingState.spellCastThisTurn &&
          workingState.pendingJump &&
          workingState.spells[mover].jumpCooldown === 3);
      if (!justCastFreeze && next.spells[mover].freezeCooldown > 0) {
        next.spells[mover].freezeCooldown -= 1;
      }
      if (!justCastJump && next.spells[mover].jumpCooldown > 0) {
        next.spells[mover].jumpCooldown -= 1;
      }
    }
  }

  next.turn = nextTurn;
  if (mover === 'b') next.fullmoveNumber += 1;

  const moverLabel = mover === 'w' ? 'White' : 'Black';
  const oppLabel = nextTurn === 'w' ? 'White' : 'Black';

  // Variant win checks
  const oppKingAlive = findKing(next.board, nextTurn) !== null;
  if (!oppKingAlive && (next.variant === 'atomic' || next.variant === 'fog_of_war' || next.variant === 'spell')) {
    next.status = 'win';
    next.winner = mover;
    next.endReason =
      next.variant === 'atomic'
        ? `${moverLabel} won by atomic explosion`
        : `${moverLabel} captured ${oppLabel}'s King`;
    next.moves.push({
      ply: next.moves.length + 1,
      color: mover,
      notation: `${matched.notation}#`,
      explodedSquares: explodedSquares.length > 0 ? explodedSquares : undefined,
    });
    return next;
  }

  if (next.variant === 'giveaway') {
    const moverPieces = countPieces(next.board, mover);
    if (moverPieces === 0) {
      next.status = 'win';
      next.winner = mover;
      next.endReason = `${moverLabel} gave away all pieces`;
      next.moves.push({
        ply: next.moves.length + 1,
        color: mover,
        notation: `${matched.notation}#`,
      });
      return next;
    }
    const nextLegal = getLegalTwoPlayerMoves(next);
    if (nextLegal.length === 0) {
      next.status = 'win';
      next.winner = nextTurn;
      next.endReason = `${oppLabel} was stalemated and wins`;
      next.moves.push({
        ply: next.moves.length + 1,
        color: mover,
        notation: matched.notation,
      });
      return next;
    }
  } else {
    const nextLegal = getLegalTwoPlayerMoves(next);
    const oppChecked = isInCheck(next.board, nextTurn, next.variant);

    if (nextLegal.length === 0) {
      if (oppChecked && next.variant !== 'fog_of_war') {
        next.status = 'win';
        next.winner = mover;
        next.endReason = `${moverLabel} won by checkmate`;
        next.moves.push({
          ply: next.moves.length + 1,
          color: mover,
          notation: `${matched.notation}#`,
          explodedSquares: explodedSquares.length > 0 ? explodedSquares : undefined,
        });
        return next;
      } else {
        next.status = 'draw';
        next.winner = null;
        next.endReason = 'Draw by stalemate';
        next.moves.push({
          ply: next.moves.length + 1,
          color: mover,
          notation: matched.notation,
          explodedSquares: explodedSquares.length > 0 ? explodedSquares : undefined,
        });
        return next;
      }
    }

    if (next.halfmoveClock >= 100) {
      next.status = 'draw';
      next.winner = null;
      next.endReason = 'Draw by 50-move rule';
    }

    const suffix = oppChecked && next.variant !== 'fog_of_war' ? '+' : '';
    next.moves.push({
      ply: next.moves.length + 1,
      color: mover,
      notation: `${matched.notation}${suffix}`,
      explodedSquares: explodedSquares.length > 0 ? explodedSquares : undefined,
    });
    return next;
  }

  next.moves.push({
    ply: next.moves.length + 1,
    color: mover,
    notation: matched.notation,
  });
  return next;
}

/**
 * Compute Fog of War visible square set (`r,c` strings) for `viewerColor`.
 * Viewer sees:
 *  - Every square occupied by their own pieces
 *  - Every square their pieces can legally move to (including captures)
 */
export function getFogVisibleSquares(
  state: TwoPlayerVariantState,
  viewerColor: PlayerColor
): Set<string> {
  const visible = new Set<string>();
  const viewerState: TwoPlayerVariantState = { ...state, turn: viewerColor };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === viewerColor) {
        visible.add(`${r},${c}`);
        const pieceMoves = generatePiecePseudoMoves(viewerState, r, c);
        for (const mv of pieceMoves) {
          visible.add(`${mv.to.r},${mv.to.c}`);
        }
      }
    }
  }
  return visible;
}
