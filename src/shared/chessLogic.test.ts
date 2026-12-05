import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBoardSquares,
  formatClockMs,
  generateRoomCode,
  getCapturedPiecesAndMaterial,
  hexContrastColor,
  isValidRoomCode,
  normalizeRoomCode,
  parseFenBoard,
} from './chessLogic';

test('generateRoomCode produces unambiguous 6-char codes', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 6);
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
});

test('normalizeRoomCode and isValidRoomCode clean whitespace and punctuation', () => {
  assert.equal(normalizeRoomCode(' ab-3k9x '), 'AB3K9X');
  assert.equal(isValidRoomCode('ab3k9x'), true);
  assert.equal(isValidRoomCode('ab'), false);
});

test('computeBoardSquares orders 64 squares accurately for white and black orientations', () => {
  const whiteView = computeBoardSquares('w');
  assert.equal(whiteView.length, 64);
  assert.equal(whiteView[0].square, 'a8');
  assert.equal(whiteView[0].isLight, true);
  assert.equal(whiteView[0].showRankLabel, true);
  assert.equal(whiteView[0].showFileLabel, false);
  assert.equal(whiteView[63].square, 'h1');
  assert.equal(whiteView[63].isLight, true);
  assert.equal(whiteView[63].showFileLabel, true);

  const blackView = computeBoardSquares('b');
  assert.equal(blackView[0].square, 'h1');
  assert.equal(blackView[63].square, 'a8');
  assert.equal(blackView[56].square, 'h8');
  assert.equal(blackView[56].showFileLabel, true);
  assert.equal(blackView[56].showRankLabel, true);
});

test('parseFenBoard and getCapturedPiecesAndMaterial compute starting and midgame material', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const startBoard = parseFenBoard(startFen);
  assert.equal(Object.keys(startBoard).length, 32);
  assert.deepEqual(startBoard['e1'], { type: 'k', color: 'w' });
  assert.deepEqual(startBoard['d8'], { type: 'q', color: 'b' });

  const startMaterial = getCapturedPiecesAndMaterial(startFen);
  assert.equal(startMaterial.whiteAdvantage, 0);
  assert.deepEqual(startMaterial.capturedByWhite, []);
  assert.deepEqual(startMaterial.capturedByBlack, []);

  // White captured Black's Queen and a Pawn
  const advantageFen = 'rnb1kbnr/ppppppp1/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const advMaterial = getCapturedPiecesAndMaterial(advantageFen);
  assert.deepEqual(advMaterial.capturedByWhite, ['q', 'p']);
  assert.equal(advMaterial.whiteAdvantage, 10);
});

test('formatClockMs renders minutes, seconds, and sub-10s tenths', () => {
  assert.equal(formatClockMs(null), '--:--');
  assert.equal(formatClockMs(300_000), '5:00');
  assert.equal(formatClockMs(65_000), '1:05');
  assert.equal(formatClockMs(9_400), '0:09.4');
  assert.equal(formatClockMs(0), '0:00');
});

test('hexContrastColor returns dark text on light squares and light text on dark squares', () => {
  assert.equal(hexContrastColor('#EEEED2'), '#1F2328');
  assert.equal(hexContrastColor('#769656'), '#F8FAFC');
});
