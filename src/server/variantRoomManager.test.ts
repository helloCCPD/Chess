import test from 'node:test';
import assert from 'node:assert/strict';
import { VariantRoomManager } from './variantRoomManager.ts';
import { squareToCoord } from '../variants/twoPlayerVariants.ts';

test('VariantRoomManager runs 2P Spell Chess WebSocket room with spell cast, moves, chat, and rematch swap', () => {
  const manager = new VariantRoomManager(() => 0.1);
  const host = manager.createRoom({
    variant: 'spell',
    playerName: 'Alice',
    preferredColor: 'w',
  });
  assert.equal(host.role, 'w');
  assert.equal(host.snapshot.roomStatus, 'waiting');

  const join = manager.joinRoom({ code: host.code, playerName: 'Bob' });
  assert.equal(join.ok, true);
  if (!join.ok) return;
  assert.equal(join.data.role, 'b');
  assert.equal(join.data.snapshot.roomStatus, 'playing');

  // Black cannot cast spell out of turn
  const outOfTurnSpell = manager.castSpell({
    code: host.code,
    playerToken: join.data.playerToken,
    spellType: 'jump',
  });
  assert.equal(outOfTurnSpell.ok, false);

  // White casts Freeze on e7 then plays e2->e4
  const freeze = manager.castSpell({
    code: host.code,
    playerToken: host.playerToken,
    spellType: 'freeze',
    target: squareToCoord('e7'),
  });
  assert.equal(freeze.ok, true);

  const mv1 = manager.makeMove({
    code: host.code,
    playerToken: host.playerToken,
    move2P: { from: squareToCoord('e2'), to: squareToCoord('e4'), notation: 'e4' },
  });
  assert.equal(mv1.ok, true);
  if (!mv1.ok) return;
  assert.equal(mv1.data.state2P?.turn, 'b');

  // Seated chat works and deduplicates by clientMsgId
  const c1 = manager.sendChat({
    code: host.code,
    playerToken: join.data.playerToken,
    text: 'Nice freeze!',
    clientMsgId: 'c-1',
  });
  assert.equal(c1.ok, true);
  const c1Dup = manager.sendChat({
    code: host.code,
    playerToken: join.data.playerToken,
    text: 'Nice freeze!',
    clientMsgId: 'c-1',
  });
  assert.equal(c1Dup.ok, true);
  if (c1Dup.ok) assert.equal(c1Dup.data.chat.length, 1);

  // Resign & mutual rematch swaps sides
  assert.equal(manager.resign(host.code, host.playerToken).ok, true);
  assert.equal(manager.requestRematch(host.code, host.playerToken).ok, true);
  const rematch = manager.requestRematch(host.code, join.data.playerToken);
  assert.equal(rematch.ok, true);
  if (rematch.ok) {
    assert.equal(rematch.data.roomStatus, 'playing');
    assert.equal(rematch.data.seats2P?.w?.name, 'Bob');
    assert.equal(rematch.data.seats2P?.b?.name, 'Alice');
  }
});

test('VariantRoomManager sanitizes Fog Of War hidden squares per player seat', () => {
  const manager = new VariantRoomManager();
  const w = manager.createRoom({ variant: 'fog_of_war', playerName: 'White', preferredColor: 'w' });
  const bRes = manager.joinRoom({ code: w.code, playerName: 'Black' });
  assert.equal(bRes.ok, true);
  if (!bRes.ok) return;

  const wView = manager.getSnapshot(w.code, 'w');
  assert.ok(wView?.state2P);
  // White cannot see Black's e8 king (row 0, col 4)
  assert.equal(wView.state2P.board[0][4], null);
  assert.equal(wView.state2P.board[7][4]?.type, 'k');

  const bView = manager.getSnapshot(w.code, 'b');
  assert.ok(bView?.state2P);
  // Black sees Black's e8 king and cannot see White's e1 king
  assert.equal(bView.state2P.board[0][4]?.type, 'k');
  assert.equal(bView.state2P.board[7][4], null);
});

test('VariantRoomManager supports 4-Player / Chaturaji seats and Fill Empty Seats with Bots', () => {
  const manager = new VariantRoomManager();
  const host = manager.createRoom({ variant: 'chaturaji', playerName: 'RedHost' });
  assert.equal(host.role, 'r');

  const p2 = manager.joinRoom({ code: host.code, playerName: 'BlueFriend' });
  assert.equal(p2.ok, true);
  if (!p2.ok) return;
  assert.equal(p2.data.role, 'b');
  assert.equal(p2.data.snapshot.roomStatus, 'waiting');

  // Fill remaining Yellow & Green seats with bots and start
  const started = manager.startWithBots(host.code, host.playerToken);
  assert.equal(started.ok, true);
  if (!started.ok) return;
  assert.equal(started.data.roomStatus, 'playing');
  assert.equal(started.data.seats4P?.y?.isBot, true);
  assert.equal(started.data.seats4P?.g?.isBot, true);

  // Red moves Boat a1 -> c3
  const rMove = manager.makeMove({
    code: host.code,
    playerToken: host.playerToken,
    move4P: { from: { r: 7, c: 0 }, to: { r: 5, c: 2 }, notation: 'Bc3' },
  });
  assert.equal(rMove.ok, true);
  assert.equal(manager.isBotTurn(host.code), false); // BlueFriend is human!
});
