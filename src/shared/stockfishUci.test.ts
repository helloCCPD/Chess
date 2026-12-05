import test from 'node:test';
import assert from 'node:assert/strict';
import { getAiDifficultyConfig, parseBestMoveLine } from './stockfishUci';

test('parseBestMoveLine parses standard, promotion, and none responses', () => {
  assert.deepEqual(parseBestMoveLine('bestmove e2e4 ponder e7e5'), {
    from: 'e2',
    to: 'e4',
    promotion: undefined,
  });

  assert.deepEqual(parseBestMoveLine('bestmove a7a8q'), {
    from: 'a7',
    to: 'a8',
    promotion: 'q',
  });

  assert.equal(parseBestMoveLine('bestmove (none)'), null);
  assert.equal(parseBestMoveLine('info depth 10 score cp 32 pv e2e4'), null);
});

test('getAiDifficultyConfig returns valid Stockfish skill and depth presets', () => {
  const casual = getAiDifficultyConfig('casual');
  const gm = getAiDifficultyConfig('grandmaster');
  assert.equal(casual.skillLevel, 2);
  assert.equal(gm.skillLevel, 20);
  assert.ok(gm.depth > casual.depth);
});
