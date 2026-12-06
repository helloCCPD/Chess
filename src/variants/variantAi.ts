import {
  applyFourPlayerMove,
  getLegalFourPlayerMoves,
  isFourPlayerKingInCheck,
} from './fourPlayerVariants';
import {
  applyBoardStep,
  applyTwoPlayerVariantMove,
  castSpellInPlace,
  findKing,
  getLegalTwoPlayerMoves,
  isInCheck,
  isSquareAttacked,
} from './twoPlayerVariants';
import {
  FOUR_PLAYER_ORDER,
  type Coord,
  type FourPlayerMove,
  type FourPlayerPieceType,
  type FourPlayerVariantState,
  type TwoPlayerMove,
  type TwoPlayerPieceType,
  type TwoPlayerVariantState,
} from './variantTypes';

function pieceVal2P(type: TwoPlayerPieceType): number {
  switch (type) {
    case 'p':
      return 100;
    case 'n':
      return 320;
    case 'b':
      return 330;
    case 'r':
      return 500;
    case 'q':
      return 900;
    case 'k':
      return 15000;
  }
}

function pieceVal4P(type: FourPlayerPieceType): number {
  switch (type) {
    case 'p':
      return 100;
    case 'n':
      return 320;
    case 'b':
      return 500;
    case 'r':
      return 500;
    case 'q':
      return 900;
    case 't':
      return 480;
    case 'e':
      return 520;
    case 'k':
      return 5000;
  }
}

function centerBonus(r: number, c: number, size: number): number {
  const mid = (size - 1) / 2;
  const dist = Math.abs(r - mid) + Math.abs(c - mid);
  return Math.max(0, 14 - dist * 2);
}

export function chooseTwoPlayerVariantBotMove(
  state: TwoPlayerVariantState
): TwoPlayerMove | null {
  const aiColor = state.turn;
  const oppColor = aiColor === 'w' ? 'b' : 'w';

  // Spell Chess AI: consider casting a Freeze or Jump before choosing a move
  let working = state;
  let chosenSpell: TwoPlayerMove['castSpell'] | undefined;

  if (state.variant === 'spell' && !state.spellCastThisTurn && state.moves.length >= 4) {
    const spells = state.spells[aiColor];
    if (spells.freezeCharges > 0 && spells.freezeCooldown === 0 && Math.random() < 0.35) {
      // Target cluster near opponent king or highest-value non-king enemy piece
      let bestCenter: Coord | null = null;
      let bestClusterScore = -1;
      for (let r = 1; r < 7; r++) {
        for (let c = 1; c < 7; c++) {
          let score = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const p = state.board[r + dr]?.[c + dc];
              if (p && p.color === oppColor) {
                score += p.type === 'k' ? 600 : pieceVal2P(p.type);
              }
            }
          }
          if (score > bestClusterScore) {
            bestClusterScore = score;
            bestCenter = { r, c };
          }
        }
      }
      if (bestCenter && bestClusterScore >= 600) {
        const res = castSpellInPlace(working, 'freeze', bestCenter);
        if (res.ok) {
          working = res.state;
          chosenSpell = { type: 'freeze', target: bestCenter };
        }
      }
    } else if (spells.jumpCharges > 0 && spells.jumpCooldown === 0 && Math.random() < 0.25) {
      const res = castSpellInPlace(working, 'jump');
      if (res.ok) {
        const jumpMoves = getLegalTwoPlayerMoves(res.state).filter((m) => m.isJumpMove && m.isCapture);
        if (jumpMoves.length > 0) {
          working = res.state;
          chosenSpell = { type: 'jump' };
        }
      }
    }
  }

  const legal = getLegalTwoPlayerMoves(working);
  if (legal.length === 0) return null;

  let bestScore = -Infinity;
  let bestMoves: TwoPlayerMove[] = [];

  for (const move of legal) {
    const { next } = applyBoardStep(working, move);
    let score = Math.random() * 8;

    const oppKingAlive = findKing(next.board, oppColor) !== null;
    if (!oppKingAlive && (working.variant === 'atomic' || working.variant === 'fog_of_war' || working.variant === 'spell')) {
      return { ...move, castSpell: chosenSpell };
    }

    if (working.variant === 'giveaway') {
      // Giveaway prefers sacrificing pieces on attacked squares & reducing material
      let myMat = 0;
      let oppMat = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = next.board[r][c];
          if (!p) continue;
          const val = p.type === 'k' ? 220 : pieceVal2P(p.type);
          if (p.color === aiColor) myMat += val;
          else oppMat += val;
        }
      }
      score += (oppMat - myMat);
      if (isSquareAttacked(next.board, move.to.r, move.to.c, oppColor, 'giveaway')) {
        score += 350; // Encourage hanging pieces so opponent must capture them
      }
      if (move.promotion === 'k') score += 40;
    } else {
      let materialDiff = 0;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = next.board[r][c];
          if (!p) continue;
          const v = pieceVal2P(p.type) + centerBonus(r, c, 8);
          materialDiff += p.color === aiColor ? v : -v;
        }
      }
      score += materialDiff;

      // Check bonus
      if (isInCheck(next.board, oppColor, working.variant)) {
        score += 75;
      }

      // If destination is defendedless and attacked by opponent, penalize
      const movedPiece = next.board[move.to.r][move.to.c];
      if (
        movedPiece &&
        movedPiece.color === aiColor &&
        isSquareAttacked(next.board, move.to.r, move.to.c, oppColor, working.variant)
      ) {
        score -= pieceVal2P(movedPiece.type) * 0.45;
      }

      // Instant checkmate bonus
      const simulated = applyTwoPlayerVariantMove(working, move);
      if (simulated?.status === 'win' && simulated.winner === aiColor) {
        score += 100000;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) < 4) {
      bestMoves.push(move);
    }
  }

  const pick = bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? legal[0];
  return chosenSpell ? { ...pick, castSpell: chosenSpell } : pick;
}

export function chooseFourPlayerVariantBotMove(
  state: FourPlayerVariantState
): FourPlayerMove | null {
  const legal = getLegalFourPlayerMoves(state);
  if (legal.length === 0) return null;

  const aiColor = state.turn;
  let bestScore = -Infinity;
  let bestMoves: FourPlayerMove[] = [];

  for (const move of legal) {
    let score = Math.random() * 6 + centerBonus(move.to.r, move.to.c, state.size);
    const target = state.board[move.to.r][move.to.c];
    if (target) {
      if (state.variant === 'four_player' && target.eliminated) {
        score += 15; // Clearing dead obstacle slightly helpful, 0 pts
      } else {
        score += pieceVal4P(target.type) * 1.4;
      }
    }

    if (move.promotion) score += 400;

    // Quick 1-ply simulation for check / elimination / score gain
    const after = applyFourPlayerMove(state, move);
    if (after) {
      const gained = after.scores[aiColor] - state.scores[aiColor];
      score += gained * 95;
      for (const opp of FOUR_PLAYER_ORDER) {
        if (opp !== aiColor && !after.eliminated[opp] && isFourPlayerKingInCheck(after, opp)) {
          score += 55;
        }
      }
      if (after.status === 'finished' && after.winner === aiColor) {
        score += 50000;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) < 3) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? legal[0];
}
