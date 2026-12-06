import {
  FOUR_PLAYER_META,
  FOUR_PLAYER_ORDER,
  type Coord,
  type FourPlayerMove,
  type FourPlayerPiece,
  type FourPlayerPieceType,
  type FourPlayerSeatColor,
  type FourPlayerVariantId,
  type FourPlayerVariantState,
} from './variantTypes';

export function isValidFourPlayerSquare(
  variant: FourPlayerVariantId,
  r: number,
  c: number
): boolean {
  if (variant === 'chaturaji') {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
  }
  // 4 Player Chess: 14x14 minus 3x3 corners
  if (r < 0 || r >= 14 || c < 0 || c >= 14) return false;
  const inTop = r < 3;
  const inBottom = r >= 11;
  const inLeft = c < 3;
  const inRight = c >= 11;
  if ((inTop || inBottom) && (inLeft || inRight)) return false;
  return true;
}

export function fourPlayerCoordLabel(size: number, coord: Coord): string {
  const file = String.fromCharCode(97 + coord.c);
  const rank = size - coord.r;
  return `${file}${rank}`;
}

function getForwardVector(color: FourPlayerSeatColor): { dr: number; dc: number } {
  switch (color) {
    case 'r':
      return { dr: -1, dc: 0 }; // South -> North
    case 'b':
      return { dr: 0, dc: 1 }; // West -> East
    case 'y':
      return { dr: 1, dc: 0 }; // North -> South
    case 'g':
      return { dr: 0, dc: -1 }; // East -> West
  }
}

function isPawnStartSquare(
  variant: FourPlayerVariantId,
  color: FourPlayerSeatColor,
  r: number,
  c: number
): boolean {
  if (variant !== 'four_player') return false;
  if (color === 'r') return r === 12;
  if (color === 'b') return c === 1;
  if (color === 'y') return r === 1;
  return c === 12;
}

function isPromotionRank(
  variant: FourPlayerVariantId,
  color: FourPlayerSeatColor,
  r: number,
  c: number
): boolean {
  if (variant === 'chaturaji') {
    if (color === 'r') return r === 0;
    if (color === 'b') return c === 7;
    if (color === 'y') return r === 7;
    return c === 0;
  }
  // 4 Player Chess FFA: promotes on 8th rank from player's starting back rank (row 13 -> row 6, etc.)
  if (color === 'r') return r === 6;
  if (color === 'b') return c === 7;
  if (color === 'y') return r === 7;
  return c === 6;
}

export function createInitialFourPlayerState(
  variant: FourPlayerVariantId
): FourPlayerVariantState {
  const size = variant === 'chaturaji' ? 8 : 14;
  const board: (FourPlayerPiece | null)[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );

  if (variant === 'four_player') {
    const backOrder: FourPlayerPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    // Red (South): rows 12-13, cols 3-10
    for (let i = 0; i < 8; i++) {
      board[13][3 + i] = { type: backOrder[i], color: 'r', hasMoved: false };
      board[12][3 + i] = { type: 'p', color: 'r', hasMoved: false };
    }
    // Blue (West): cols 0-1, rows 3-10 (rotated 90 CW -> Queen on d/row 6, King on row 7)
    const blueOrder: FourPlayerPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let i = 0; i < 8; i++) {
      board[3 + i][0] = { type: blueOrder[i], color: 'b', hasMoved: false };
      board[3 + i][1] = { type: 'p', color: 'b', hasMoved: false };
    }
    // Yellow (North): rows 0-1, cols 3-10 (King on row 0 col 6, Queen on row 0 col 7)
    const yellowOrder: FourPlayerPieceType[] = ['r', 'n', 'b', 'k', 'q', 'b', 'n', 'r'];
    for (let i = 0; i < 8; i++) {
      board[0][3 + i] = { type: yellowOrder[i], color: 'y', hasMoved: false };
      board[1][3 + i] = { type: 'p', color: 'y', hasMoved: false };
    }
    // Green (East): cols 12-13, rows 3-10
    const greenOrder: FourPlayerPieceType[] = ['r', 'n', 'b', 'k', 'q', 'b', 'n', 'r'];
    for (let i = 0; i < 8; i++) {
      board[3 + i][13] = { type: greenOrder[i], color: 'g', hasMoved: false };
      board[3 + i][12] = { type: 'p', color: 'g', hasMoved: false };
    }
  } else {
    // Chaturaji: 8x8 corners rotated 90 degrees clockwise
    // Red (South-West corner, moves North): row 7 cols 0..3 -> Boat, Knight, Elephant, King; pawns row 6 cols 0..3
    const redBack: FourPlayerPieceType[] = ['t', 'n', 'e', 'k'];
    for (let i = 0; i < 4; i++) {
      board[7][i] = { type: redBack[i], color: 'r' };
      board[6][i] = { type: 'p', color: 'r' };
    }
    // Blue (North-West corner, moves East): col 0 rows 0..3 -> Boat, Knight, Elephant, King; pawns col 1 rows 0..3
    const blueBack: FourPlayerPieceType[] = ['t', 'n', 'e', 'k'];
    for (let i = 0; i < 4; i++) {
      board[i][0] = { type: blueBack[i], color: 'b' };
      board[i][1] = { type: 'p', color: 'b' };
    }
    // Yellow (North-East corner, moves South): row 0 cols 7..4 -> Boat, Knight, Elephant, King; pawns row 1 cols 4..7
    const yellowBack: FourPlayerPieceType[] = ['k', 'e', 'n', 't'];
    for (let i = 0; i < 4; i++) {
      board[0][4 + i] = { type: yellowBack[i], color: 'y' };
      board[1][4 + i] = { type: 'p', color: 'y' };
    }
    // Green (South-East corner, moves West): col 7 rows 4..7 -> King, Elephant, Knight, Boat; pawns col 6 rows 4..7
    const greenBack: FourPlayerPieceType[] = ['k', 'e', 'n', 't'];
    for (let i = 0; i < 4; i++) {
      board[4 + i][7] = { type: greenBack[i], color: 'g' };
      board[4 + i][6] = { type: 'p', color: 'g' };
    }
  }

  return {
    variant,
    size,
    board,
    turn: 'r',
    eliminated: { r: false, b: false, y: false, g: false },
    scores: { r: 0, b: 0, y: 0, g: 0 },
    status: 'playing',
    winner: null,
    endReason: null,
    lastMove: null,
    moves: [],
  };
}

function cloneFourPlayerState(state: FourPlayerVariantState): FourPlayerVariantState {
  return {
    ...state,
    board: state.board.map((row) => row.map((cell) => (cell ? { ...cell } : null))),
    eliminated: { ...state.eliminated },
    scores: { ...state.scores },
    lastMove: state.lastMove
      ? { from: { ...state.lastMove.from }, to: { ...state.lastMove.to } }
      : null,
    moves: [...state.moves],
  };
}

function findFourPlayerKing(
  state: FourPlayerVariantState,
  color: FourPlayerSeatColor
): Coord | null {
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      const p = state.board[r][c];
      if (p && !p.eliminated && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

export function isSquareAttackedByColor(
  state: FourPlayerVariantState,
  targetR: number,
  targetC: number,
  attackerColor: FourPlayerSeatColor
): boolean {
  if (state.eliminated[attackerColor]) return false;
  const { variant, board, size } = state;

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
    if (isValidFourPlayerSquare(variant, nr, nc)) {
      const p = board[nr][nc];
      if (p && !p.eliminated && p.color === attackerColor && p.type === 'n') return true;
    }
  }

  // Orthogonal rays (r, q, e)
  const ortho: [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of ortho) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      if (!isValidFourPlayerSquare(variant, nr, nc)) break;
      const p = board[nr][nc];
      if (p) {
        if (
          !p.eliminated &&
          p.color === attackerColor &&
          (p.type === 'r' || p.type === 'q' || p.type === 'e')
        ) {
          return true;
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  // Diagonal rays (b, q) in 4_player or 2-step Boat leap in Chaturaji
  const diag: [number, number][] = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  if (variant === 'four_player') {
    for (const [dr, dc] of diag) {
      let nr = targetR + dr;
      let nc = targetC + dc;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        if (!isValidFourPlayerSquare(variant, nr, nc)) break;
        const p = board[nr][nc];
        if (p) {
          if (!p.eliminated && p.color === attackerColor && (p.type === 'b' || p.type === 'q')) {
            return true;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else {
    for (const [dr, dc] of diag) {
      const nr = targetR + dr * 2;
      const nc = targetC + dc * 2;
      if (isValidFourPlayerSquare(variant, nr, nc)) {
        const p = board[nr][nc];
        if (p && !p.eliminated && p.color === attackerColor && p.type === 't') return true;
      }
    }
  }

  // Pawns of attackerColor
  const fwd = getForwardVector(attackerColor);
  const diagOffsets: [number, number][] =
    fwd.dr !== 0
      ? [
          [-fwd.dr, -1],
          [-fwd.dr, 1],
        ]
      : [
          [-1, -fwd.dc],
          [1, -fwd.dc],
        ];
  for (const [dr, dc] of diagOffsets) {
    const pr = targetR + dr;
    const pc = targetC + dc;
    if (isValidFourPlayerSquare(variant, pr, pc)) {
      const p = board[pr][pc];
      if (p && !p.eliminated && p.color === attackerColor && p.type === 'p') return true;
    }
  }

  // King
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = targetR + dr;
      const nc = targetC + dc;
      if (isValidFourPlayerSquare(variant, nr, nc)) {
        const p = board[nr][nc];
        if (p && !p.eliminated && p.color === attackerColor && p.type === 'k') return true;
      }
    }
  }

  return false;
}

export function isSquareAttackedByActiveOpponents(
  state: FourPlayerVariantState,
  targetR: number,
  targetC: number,
  victimColor: FourPlayerSeatColor
): boolean {
  return FOUR_PLAYER_ORDER.some(
    (opp) =>
      opp !== victimColor &&
      !state.eliminated[opp] &&
      isSquareAttackedByColor(state, targetR, targetC, opp)
  );
}

export function isFourPlayerKingInCheck(
  state: FourPlayerVariantState,
  color: FourPlayerSeatColor
): boolean {
  if (state.eliminated[color]) return false;
  const king = findFourPlayerKing(state, color);
  if (!king) return false;
  return isSquareAttackedByActiveOpponents(state, king.r, king.c, color);
}

function generateFourPlayerPseudoMoves(
  state: FourPlayerVariantState,
  r: number,
  c: number
): FourPlayerMove[] {
  const piece = state.board[r][c];
  if (!piece || piece.eliminated || piece.color !== state.turn) return [];

  const { variant, board, size } = state;
  const color = piece.color;
  const from = { r, c };
  const moves: FourPlayerMove[] = [];
  const promoType = variant === 'chaturaji' ? 'e' : 'q';

  if (piece.type === 'p') {
    const { dr, dc } = getForwardVector(color);
    const r1 = r + dr;
    const c1 = c + dc;
    if (isValidFourPlayerSquare(variant, r1, c1) && !board[r1][c1]) {
      const promo = isPromotionRank(variant, color, r1, c1) ? promoType : undefined;
      moves.push({
        from,
        to: { r: r1, c: c1 },
        promotion: promo,
        notation: `${fourPlayerCoordLabel(size, { r: r1, c: c1 })}${promo ? `=${promo.toUpperCase()}` : ''}`,
      });
      if (isPawnStartSquare(variant, color, r, c)) {
        const r2 = r + dr * 2;
        const c2 = c + dc * 2;
        if (isValidFourPlayerSquare(variant, r2, c2) && !board[r2][c2]) {
          moves.push({
            from,
            to: { r: r2, c: c2 },
            notation: fourPlayerCoordLabel(size, { r: r2, c: c2 }),
          });
        }
      }
    }

    const capOffsets: [number, number][] =
      dr !== 0
        ? [
            [dr, -1],
            [dr, 1],
          ]
        : [
            [-1, dc],
            [1, dc],
          ];
    for (const [cdr, cdc] of capOffsets) {
      const nr = r + cdr;
      const nc = c + cdc;
      if (!isValidFourPlayerSquare(variant, nr, nc)) continue;
      const target = board[nr][nc];
      if (target && target.color !== color) {
        const promo = isPromotionRank(variant, color, nr, nc) ? promoType : undefined;
        moves.push({
          from,
          to: { r: nr, c: nc },
          promotion: promo,
          isCapture: true,
          notation: `${fourPlayerCoordLabel(size, from)}x${fourPlayerCoordLabel(size, { r: nr, c: nc })}${promo ? `=${promo.toUpperCase()}` : ''}`,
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
      if (!isValidFourPlayerSquare(variant, nr, nc)) continue;
      const target = board[nr][nc];
      if (!target || target.color !== color) {
        moves.push({
          from,
          to: { r: nr, c: nc },
          isCapture: Boolean(target),
          notation: `N${target ? 'x' : ''}${fourPlayerCoordLabel(size, { r: nr, c: nc })}`,
        });
      }
    }
    return moves;
  }

  if (piece.type === 't') {
    // Chaturaji Boat: leaps exactly 2 squares diagonally (ignores intermediate square)
    const leaps: [number, number][] = [
      [-2, -2],
      [-2, 2],
      [2, -2],
      [2, 2],
    ];
    for (const [dr, dc] of leaps) {
      const nr = r + dr;
      const nc = c + dc;
      if (!isValidFourPlayerSquare(variant, nr, nc)) continue;
      const target = board[nr][nc];
      if (!target || target.color !== color) {
        moves.push({
          from,
          to: { r: nr, c: nc },
          isCapture: Boolean(target),
          notation: `B${target ? 'x' : ''}${fourPlayerCoordLabel(size, { r: nr, c: nc })}`,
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
        if (!isValidFourPlayerSquare(variant, nr, nc)) continue;
        const target = board[nr][nc];
        if (!target || target.color !== color) {
          moves.push({
            from,
            to: { r: nr, c: nc },
            isCapture: Boolean(target),
            notation: `K${target ? 'x' : ''}${fourPlayerCoordLabel(size, { r: nr, c: nc })}`,
          });
        }
      }
    }
    return moves;
  }

  // Sliding: r, e (Chaturaji elephant moves like rook), b, q
  const dirs: [number, number][] = [];
  if (piece.type === 'r' || piece.type === 'q' || piece.type === 'e') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (piece.type === 'b' || piece.type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }
  const letter = piece.type === 'e' ? 'E' : piece.type.toUpperCase();

  for (const [dr, dc] of dirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (isValidFourPlayerSquare(variant, nr, nc)) {
      const target = board[nr][nc];
      if (!target) {
        moves.push({
          from,
          to: { r: nr, c: nc },
          notation: `${letter}${fourPlayerCoordLabel(size, { r: nr, c: nc })}`,
        });
      } else {
        if (target.color !== color) {
          moves.push({
            from,
            to: { r: nr, c: nc },
            isCapture: true,
            notation: `${letter}x${fourPlayerCoordLabel(size, { r: nr, c: nc })}`,
          });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return moves;
}

export function getLegalFourPlayerMoves(state: FourPlayerVariantState): FourPlayerMove[] {
  if (state.status !== 'playing' || state.eliminated[state.turn]) return [];
  const raw: FourPlayerMove[] = [];
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      const p = state.board[r][c];
      if (p && !p.eliminated && p.color === state.turn) {
        raw.push(...generateFourPlayerPseudoMoves(state, r, c));
      }
    }
  }

  // In Chaturaji, kings can move into check / stay in check (captured directly)
  if (state.variant === 'chaturaji') {
    return raw;
  }

  // In 4 Player Chess, player cannot leave their own King in check
  return raw.filter((move) => {
    const next = cloneFourPlayerState(state);
    const moving = next.board[move.from.r][move.from.c];
    if (!moving) return false;
    next.board[move.from.r][move.from.c] = null;
    next.board[move.to.r][move.to.c] = {
      type: move.promotion ?? moving.type,
      color: moving.color,
      hasMoved: true,
    };
    return !isFourPlayerKingInCheck(next, state.turn);
  });
}

function capturePointValue(variant: FourPlayerVariantId, piece: FourPlayerPiece): number {
  if (piece.eliminated && variant === 'four_player') return 0; // Grey dead pieces in 4P chess are 0 pts
  switch (piece.type) {
    case 'p':
      return 1;
    case 'n':
      return 3;
    case 'b':
      return 5;
    case 'r':
      return 5;
    case 'q':
      return 9;
    case 't':
      return 5;
    case 'e':
      return 5;
    case 'k':
      return variant === 'chaturaji' ? 5 : 20;
  }
}

function freezeArmy(state: FourPlayerVariantState, color: FourPlayerSeatColor) {
  state.eliminated[color] = true;
  for (let r = 0; r < state.size; r++) {
    for (let c = 0; c < state.size; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        p.eliminated = true;
      }
    }
  }
}

function nextActivePlayer(
  state: FourPlayerVariantState,
  fromColor: FourPlayerSeatColor
): FourPlayerSeatColor | null {
  const startIdx = FOUR_PLAYER_ORDER.indexOf(fromColor);
  for (let offset = 1; offset <= 4; offset++) {
    const candidate = FOUR_PLAYER_ORDER[(startIdx + offset) % 4];
    if (!state.eliminated[candidate]) return candidate;
  }
  return null;
}

function resolveFourPlayerWinner(state: FourPlayerVariantState): FourPlayerSeatColor {
  let best: FourPlayerSeatColor = FOUR_PLAYER_ORDER[0];
  let bestScore = -1;
  for (const c of FOUR_PLAYER_ORDER) {
    if (state.scores[c] > bestScore) {
      bestScore = state.scores[c];
      best = c;
    }
  }
  return best;
}

export function applyFourPlayerMove(
  state: FourPlayerVariantState,
  move: FourPlayerMove
): FourPlayerVariantState | null {
  if (state.status !== 'playing') return null;
  const legal = getLegalFourPlayerMoves(state);
  const matched = legal.find(
    (m) =>
      m.from.r === move.from.r &&
      m.from.c === move.from.c &&
      m.to.r === move.to.r &&
      m.to.c === move.to.c &&
      (m.promotion ?? undefined) === (move.promotion ?? undefined)
  );
  if (!matched) return null;

  const next = cloneFourPlayerState(state);
  const mover = state.turn;
  const moving = next.board[matched.from.r][matched.from.c]!;
  const target = next.board[matched.to.r][matched.to.c];

  let pointsEarned = 0;
  if (target) {
    pointsEarned += capturePointValue(next.variant, target);
  }

  next.board[matched.from.r][matched.from.c] = null;
  next.board[matched.to.r][matched.to.c] = {
    type: matched.promotion ?? moving.type,
    color: moving.color,
    hasMoved: true,
  };
  next.lastMove = { from: { ...matched.from }, to: { ...matched.to } };

  // Chaturaji: direct King capture eliminates victim immediately
  if (next.variant === 'chaturaji' && target && target.type === 'k' && !target.eliminated) {
    freezeArmy(next, target.color);
  }

  // Multi-check bonus check (counts how many active opponent kings are attacked by mover)
  let checkedCount = 0;
  for (const opp of FOUR_PLAYER_ORDER) {
    if (opp !== mover && !next.eliminated[opp]) {
      const oppKing = findFourPlayerKing(next, opp);
      if (oppKing && isSquareAttackedByColor(next, oppKing.r, oppKing.c, mover)) {
        checkedCount++;
      }
    }
  }
  if (next.variant === 'chaturaji') {
    if (checkedCount === 2) pointsEarned += 1;
    else if (checkedCount >= 3) pointsEarned += 5;
  } else {
    if (checkedCount === 2) pointsEarned += moving.type === 'q' ? 1 : 5;
    else if (checkedCount >= 3) pointsEarned += moving.type === 'q' ? 5 : 20;
  }

  // In 4 Player Chess, inspect remaining players in clockwise order to eliminate any checkmated/stalemated next player
  let candidate = nextActivePlayer(next, mover);
  if (next.variant === 'four_player') {
    let guard = 0;
    while (candidate && candidate !== mover && guard < 4) {
      guard++;
      const activeCount = FOUR_PLAYER_ORDER.filter((c) => !next.eliminated[c]).length;
      if (activeCount <= 1) break;

      next.turn = candidate;
      const oppMoves = getLegalFourPlayerMoves(next);
      if (oppMoves.length === 0) {
        const inCheck = isFourPlayerKingInCheck(next, candidate);
        if (inCheck) {
          pointsEarned += 20;
        } else {
          // Stalemated player receives +20 pts or active opponents +10
          next.scores[candidate] += 20;
        }
        freezeArmy(next, candidate);
        candidate = nextActivePlayer(next, candidate);
      } else {
        break;
      }
    }
  }

  next.scores[mover] += pointsEarned;
  next.moves.push({
    ply: next.moves.length + 1,
    color: mover,
    notation: matched.notation,
    pointsEarned,
  });

  const survivors = FOUR_PLAYER_ORDER.filter((c) => !next.eliminated[c]);
  if (survivors.length <= 1 || !candidate) {
    next.status = 'finished';
    const winner = resolveFourPlayerWinner(next);
    next.winner = winner;
    next.endReason = `${FOUR_PLAYER_META[winner].name} wins with ${next.scores[winner]} points`;
  } else {
    next.turn = candidate;
  }

  return next;
}
