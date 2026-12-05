import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from './roomManager';

test('RoomManager creates room, allows second player join, and enforces turn & move legality', () => {
  const manager = new RoomManager(() => 0.1);
  const created = manager.createRoom({
    playerName: 'Alice',
    preferredColor: 'w',
    timeControl: 'blitz_5_3',
    now: 1000,
  });

  assert.equal(created.role, 'w');
  assert.equal(created.snapshot.status, 'waiting');
  assert.equal(created.snapshot.white?.name, 'Alice');
  assert.equal(created.snapshot.black, null);

  // White cannot move before opponent joins
  const earlyMove = manager.makeMove({
    code: created.code,
    playerToken: created.playerToken,
    from: 'e2',
    to: 'e4',
    now: 1500,
  });
  assert.equal(earlyMove.ok, false);

  const joined = manager.joinRoom({
    code: created.code,
    playerName: 'Bob',
    now: 2000,
  });
  assert.equal(joined.ok, true);
  if (!joined.ok) return;

  assert.equal(joined.data.role, 'b');
  assert.equal(joined.data.snapshot.status, 'playing');

  // Third user joins as spectator
  const spec = manager.joinRoom({
    code: created.code,
    playerName: 'Watcher',
    now: 2100,
  });
  assert.equal(spec.ok, true);
  if (!spec.ok) return;
  assert.equal(spec.data.role, 'spectator');
  assert.equal(spec.data.snapshot.spectatorCount, 1);

  // Black cannot move on White's turn
  const outOfTurn = manager.makeMove({
    code: created.code,
    playerToken: joined.data.playerToken,
    from: 'e7',
    to: 'e5',
    now: 2500,
  });
  assert.equal(outOfTurn.ok, false);

  // White plays legal move e2 -> e4
  const move1 = manager.makeMove({
    code: created.code,
    playerToken: created.playerToken,
    from: 'e2',
    to: 'e4',
    now: 3000,
  });
  assert.equal(move1.ok, true);
  if (!move1.ok) return;
  assert.equal(move1.data.moves[0].san, 'e4');
  assert.equal(move1.data.turn, 'b');

  // Illegal knight teleport fails
  const illegal = manager.makeMove({
    code: created.code,
    playerToken: joined.data.playerToken,
    from: 'g8',
    to: 'g5',
    now: 4000,
  });
  assert.equal(illegal.ok, false);
});

test('RoomManager detects Fool’s Mate checkmate and supports mutual rematch with color swap', () => {
  const manager = new RoomManager();
  const white = manager.createRoom({
    playerName: 'WhitePlayer',
    preferredColor: 'w',
    timeControl: 'untimed',
    now: 1000,
  });
  const blackRes = manager.joinRoom({
    code: white.code,
    playerName: 'BlackPlayer',
    now: 1100,
  });
  assert.equal(blackRes.ok, true);
  if (!blackRes.ok) return;
  const black = blackRes.data;

  assert.equal(manager.makeMove({ code: white.code, playerToken: white.playerToken, from: 'f2', to: 'f3' }).ok, true);
  assert.equal(manager.makeMove({ code: white.code, playerToken: black.playerToken, from: 'e7', to: 'e5' }).ok, true);
  assert.equal(manager.makeMove({ code: white.code, playerToken: white.playerToken, from: 'g2', to: 'g4' }).ok, true);
  const mate = manager.makeMove({ code: white.code, playerToken: black.playerToken, from: 'd8', to: 'h4' });
  assert.equal(mate.ok, true);
  if (!mate.ok) return;

  assert.equal(mate.data.status, 'checkmate');
  assert.equal(mate.data.winner, 'b');
  assert.equal(mate.data.inCheck, true);

  // Rematch requires both players; swaps colors on activation
  const r1 = manager.requestRematch(white.code, white.playerToken);
  assert.equal(r1.ok, true);
  if (!r1.ok) return;
  assert.deepEqual(r1.data.rematchVotes, { w: true, b: false });
  assert.equal(r1.data.status, 'checkmate');

  const r2 = manager.requestRematch(white.code, black.playerToken);
  assert.equal(r2.ok, true);
  if (!r2.ok) return;
  assert.equal(r2.data.status, 'playing');
  assert.equal(r2.data.moves.length, 0);
  assert.equal(r2.data.white?.name, 'BlackPlayer');
  assert.equal(r2.data.black?.name, 'WhitePlayer');
});

test('RoomManager handles draw offers, resignation, reconnects, and clock timeouts', () => {
  const manager = new RoomManager();
  const p1 = manager.createRoom({
    playerName: 'P1',
    preferredColor: 'w',
    timeControl: 'bullet_1_0',
    now: 10_000,
  });
  const p2Res = manager.joinRoom({
    code: p1.code,
    playerName: 'P2',
    now: 10_500,
  });
  assert.equal(p2Res.ok, true);
  if (!p2Res.ok) return;
  const p2 = p2Res.data;

  // Draw offer & decline
  const offer = manager.offerDraw(p1.code, p1.playerToken);
  assert.equal(offer.ok, true);
  const decline = manager.respondDraw(p1.code, p2.playerToken, false);
  assert.equal(decline.ok, true);
  if (decline.ok) assert.equal(decline.data.drawOfferFrom, null);

  // White moves at t=11_000, starting Black's 60s clock
  const m1 = manager.makeMove({ code: p1.code, playerToken: p1.playerToken, from: 'e2', to: 'e4', now: 11_000 });
  assert.equal(m1.ok, true);

  // Reconnect preserves Black seat
  manager.disconnectClient(p1.code, p2.playerToken, 12_000);
  const reJoined = manager.joinRoom({ code: p1.code, playerName: 'P2', playerToken: p2.playerToken, now: 13_000 });
  assert.equal(reJoined.ok, true);
  if (reJoined.ok) {
    assert.equal(reJoined.data.role, 'b');
    assert.equal(reJoined.data.snapshot.black?.connected, true);
  }

  // Timeout sweep detects Black flagging after 61s
  const timeouts = manager.tickClocks(72_000);
  assert.equal(timeouts.length, 1);
  assert.equal(timeouts[0].status, 'timeout');
  assert.equal(timeouts[0].winner, 'w');
});

test('RoomManager handles two-player chat, spectator restriction, idempotency, and preserves chat on rematch', () => {
  const manager = new RoomManager();
  const p1 = manager.createRoom({
    playerName: 'Alice',
    preferredColor: 'w',
    timeControl: 'untimed',
    now: 1000,
  });
  const p2Res = manager.joinRoom({
    code: p1.code,
    playerName: 'Bob',
    now: 1100,
  });
  assert.equal(p2Res.ok, true);
  if (!p2Res.ok) return;
  const p2 = p2Res.data;

  const specRes = manager.joinRoom({
    code: p1.code,
    playerName: 'Spectator',
    now: 1200,
  });
  assert.equal(specRes.ok, true);
  if (!specRes.ok) return;
  const spec = specRes.data;

  // Empty chat rejected
  const emptyRes = manager.sendChat({
    code: p1.code,
    playerToken: p1.playerToken,
    text: '   ',
    now: 1300,
  });
  assert.equal(emptyRes.ok, false);

  // Spectator chat rejected
  const specChat = manager.sendChat({
    code: p1.code,
    playerToken: spec.playerToken,
    text: 'Can I talk?',
    now: 1350,
  });
  assert.equal(specChat.ok, false);

  // White sends message with clientMsgId (idempotent)
  const msg1 = manager.sendChat({
    code: p1.code,
    playerToken: p1.playerToken,
    text: '  Good luck!  ',
    clientMsgId: 'msg-1',
    now: 1400,
  });
  assert.equal(msg1.ok, true);
  if (!msg1.ok) return;
  assert.equal(msg1.data.chat.length, 1);
  assert.equal(msg1.data.chat[0].text, 'Good luck!');
  assert.equal(msg1.data.chat[0].senderName, 'Alice');
  assert.equal(msg1.data.chat[0].senderRole, 'w');

  // Duplicate clientMsgId does not duplicate message
  const dup = manager.sendChat({
    code: p1.code,
    playerToken: p1.playerToken,
    text: 'Good luck!',
    clientMsgId: 'msg-1',
    now: 1450,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) assert.equal(dup.data.chat.length, 1);

  // Black replies
  const msg2 = manager.sendChat({
    code: p1.code,
    playerToken: p2.playerToken,
    text: 'Thanks, have fun!',
    clientMsgId: 'msg-2',
    now: 1500,
  });
  assert.equal(msg2.ok, true);
  if (!msg2.ok) return;
  assert.equal(msg2.data.chat.length, 2);
  assert.equal(msg2.data.chat[1].senderRole, 'b');

  // Chat history persists across resign + rematch
  assert.equal(manager.resign(p1.code, p1.playerToken, 1600).ok, true);
  assert.equal(manager.requestRematch(p1.code, p1.playerToken, 1700).ok, true);
  const rematch = manager.requestRematch(p1.code, p2.playerToken, 1800);
  assert.equal(rematch.ok, true);
  if (rematch.ok) {
    assert.equal(rematch.data.status, 'playing');
    assert.equal(rematch.data.chat.length, 2);
  }
});
