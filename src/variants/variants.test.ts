import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTwoPlayerVariantMove,
  castSpellInPlace,
  createInitialTwoPlayerVariantState,
  getFogVisibleSquares,
  getLegalTwoPlayerMoves,
  isSquareFrozen,
  squareToCoord,
} from './twoPlayerVariants';
import {
  applyFourPlayerMove,
  createInitialFourPlayerState,
  getLegalFourPlayerMoves,
  isValidFourPlayerSquare,
} from './fourPlayerVariants';
import { chooseFourPlayerVariantBotMove, chooseTwoPlayerVariantBotMove } from './variantAi';

test('Atomic chess explodes surrounding non-pawns, spares pawns, forbids king captures, and wins on king blast', () => {
  const state = createInitialTwoPlayerVariantState('atomic');
  // Clear board and set up custom atomic test position:
  // White Queen on d1, Black Knight on d7 next to Black King on e8 and Black Pawn on e7
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) state.board[r][c] = null;
  state.board[7][4] = { type: 'k', color: 'w' };
  state.board[7][3] = { type: 'q', color: 'w' };
  state.board[0][4] = { type: 'k', color: 'b' };
  state.board[1][3] = { type: 'n', color: 'b' }; // d7
  state.board[1][4] = { type: 'p', color: 'b' }; // e7 (pawn must survive blast)
  state.board[0][3] = { type: 'r', color: 'b' }; // d8 (non-pawn must explode)

  const after = applyTwoPlayerVariantMove(state, {
    from: squareToCoord('d1'),
    to: squareToCoord('d7'),
    notation: 'Qxd7',
  });
  assert.ok(after);
  assert.equal(after.status, 'win');
  assert.equal(after.winner, 'w');
  assert.equal(after.board[1][3], null); // Blast square empty
  assert.equal(after.board[0][4], null); // Black King exploded
  assert.equal(after.board[0][3], null); // Black Rook exploded
  assert.equal(after.board[1][4]?.type, 'p'); // Pawn survived explosion!
});

test('Giveaway enforces mandatory captures and awards win when all pieces are lost', () => {
  const state = createInitialTwoPlayerVariantState('giveaway');
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) state.board[r][c] = null;
  state.board[6][4] = { type: 'p', color: 'w' }; // e2
  state.board[5][3] = { type: 'p', color: 'b' }; // d3 (can be captured)
  state.board[4][7] = { type: 'r', color: 'b' }; // h4

  const legal = getLegalTwoPlayerMoves(state);
  assert.equal(legal.length, 1);
  assert.equal(legal[0].isCapture, true);
  assert.deepEqual(legal[0].to, squareToCoord('d3'));

  // Now test win by losing final piece (Black rook captures White's sole remaining pawn)
  const wWin = createInitialTwoPlayerVariantState('giveaway');
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) wWin.board[r][c] = null;
  wWin.turn = 'b';
  wWin.board[3][3] = { type: 'p', color: 'w' }; // d5
  wWin.board[3][0] = { type: 'r', color: 'b' }; // a5
  wWin.board[0][0] = { type: 'k', color: 'b' }; // a8
  const after = applyTwoPlayerVariantMove(wWin, {
    from: squareToCoord('a5'),
    to: squareToCoord('d5'),
    notation: 'Rxd5',
  });
  assert.ok(after);
  assert.equal(after.status, 'win');
  assert.equal(after.winner, 'w');
});

test('Crazyhouse puts captured pieces into reserve (reverting promoted pieces to pawns) and allows valid drops', () => {
  const state = createInitialTwoPlayerVariantState('crazyhouse');
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) state.board[r][c] = null;
  state.board[7][4] = { type: 'k', color: 'w' };
  state.board[0][4] = { type: 'k', color: 'b' };
  state.board[4][3] = { type: 'r', color: 'w' };
  state.board[4][5] = { type: 'q', color: 'b', isPromoted: true };

  const afterCap = applyTwoPlayerVariantMove(state, {
    from: squareToCoord('d4'),
    to: squareToCoord('f4'),
    notation: 'Rxf4',
  });
  assert.ok(afterCap);
  // Promoted queen reverts to pawn in White's pocket
  assert.equal(afterCap.pockets.w.p, 1);
  assert.equal(afterCap.pockets.w.q, 0);

  // Black moves king, then White drops pawn on e5 (valid) and cannot drop pawn on e8 (8th rank)
  const afterBlack = applyTwoPlayerVariantMove(afterCap, {
    from: squareToCoord('e8'),
    to: squareToCoord('d8'),
    notation: 'Kd8',
  });
  assert.ok(afterBlack);
  const wMoves = getLegalTwoPlayerMoves(afterBlack);
  const e8Drop = wMoves.find((m) => m.dropType === 'p' && m.to.r === 0 && m.to.c === 4);
  const e5Drop = wMoves.find((m) => m.dropType === 'p' && m.to.r === 3 && m.to.c === 4);
  assert.equal(e8Drop, undefined);
  assert.ok(e5Drop);
});

test('Spell Chess enforces Freeze 3x3 lock & Jump over blocker with 3-turn cooldown', () => {
  const state = createInitialTwoPlayerVariantState('spell');
  // White casts Freeze on e7 (r=1, c=4) before moving e2->e4
  const freezeRes = castSpellInPlace(state, 'freeze', squareToCoord('e7'));
  assert.equal(freezeRes.ok, true);
  if (!freezeRes.ok) return;
  assert.equal(freezeRes.state.spells.w.freezeCharges, 4);
  assert.equal(freezeRes.state.spells.w.freezeCooldown, 3);
  assert.equal(isSquareFrozen(freezeRes.state.activeFreeze, 1, 3), true); // d7 frozen

  const afterW = applyTwoPlayerVariantMove(freezeRes.state, {
    from: squareToCoord('e2'),
    to: squareToCoord('e4'),
    notation: 'e4',
  });
  assert.ok(afterW);
  // Black pieces on d7, e7, f7 cannot move while frozen
  const blackLegal = getLegalTwoPlayerMoves(afterW);
  const frozenPawnMove = blackLegal.find(
    (m) => m.from && m.from.r === 1 && (m.from.c === 3 || m.from.c === 4 || m.from.c === 5)
  );
  assert.equal(frozenPawnMove, undefined);

  // Black moves a7->a6, freeing freeze; now White can test Jump over pawn!
  const afterB = applyTwoPlayerVariantMove(afterW, {
    from: squareToCoord('a7'),
    to: squareToCoord('a6'),
    notation: 'a6',
  });
  assert.ok(afterB);
  assert.equal(afterB.activeFreeze, null);

  // White casts Jump spell and Queen jumps over White's d2 pawn!
  const jumpRes = castSpellInPlace(afterB, 'jump');
  assert.equal(jumpRes.ok, true);
  if (!jumpRes.ok) return;
  const wMoves = getLegalTwoPlayerMoves(jumpRes.state);
  const qJump = wMoves.find(
    (m) => m.from && m.from.r === 7 && m.from.c === 3 && m.to.r === 5 && m.to.c === 3 && m.isJumpMove
  );
  assert.ok(qJump);
});

test('Fog Of War hides distant enemy pieces and wins by direct King capture', () => {
  const state = createInitialTwoPlayerVariantState('fog_of_war');
  const visible = getFogVisibleSquares(state, 'w');
  // White sees ranks 1-4 (rows 7,6,5,4) and does NOT see Black's back rank (row 0)
  assert.equal(visible.has('7,4'), true);
  assert.equal(visible.has('4,4'), true);
  assert.equal(visible.has('0,4'), false);

  // Direct King capture wins immediately
  const custom = createInitialTwoPlayerVariantState('fog_of_war');
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) custom.board[r][c] = null;
  custom.board[7][4] = { type: 'k', color: 'w' };
  custom.board[4][4] = { type: 'r', color: 'w' };
  custom.board[0][4] = { type: 'k', color: 'b' };
  const after = applyTwoPlayerVariantMove(custom, {
    from: squareToCoord('e4'),
    to: squareToCoord('e8'),
    notation: 'Rxe8',
  });
  assert.ok(after);
  assert.equal(after.status, 'win');
  assert.equal(after.winner, 'w');
});

test('4 Player Chess initializes 160 squares, advances clockwise, and Chaturaji boats leap 2 diagonally', () => {
  const fourP = createInitialFourPlayerState('four_player');
  let validCount = 0;
  for (let r = 0; r < 14; r++) {
    for (let c = 0; c < 14; c++) {
      if (isValidFourPlayerSquare('four_player', r, c)) validCount++;
    }
  }
  assert.equal(validCount, 160);
  assert.equal(fourP.turn, 'r');

  const redMoves = getLegalFourPlayerMoves(fourP);
  assert.ok(redMoves.length > 0);
  const afterRed = applyFourPlayerMove(fourP, redMoves[0]);
  assert.ok(afterRed);
  assert.equal(afterRed.turn, 'b');

  // Chaturaji: Red boat starts at (7,0) with Red pawn blocking (6,1) — boat must still leap over (6,1) to (5,2)!
  const chat = createInitialFourPlayerState('chaturaji');
  assert.equal(chat.board[7][0]?.type, 't');
  const chatMoves = getLegalFourPlayerMoves(chat);
  const boatLeap = chatMoves.find(
    (m) => m.from.r === 7 && m.from.c === 0 && m.to.r === 5 && m.to.c === 2
  );
  assert.ok(boatLeap);

  // Built-in bots always return valid moves
  const bot2 = chooseTwoPlayerVariantBotMove(createInitialTwoPlayerVariantState('atomic'));
  assert.ok(bot2);
  const bot4 = chooseFourPlayerVariantBotMove(chat);
  assert.ok(bot4);
});
