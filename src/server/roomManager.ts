import { Chess } from 'chess.js';
import { randomUUID } from 'node:crypto';
import {
  TIME_CONTROLS,
  type ChatMessage,
  type GameOutcomeStatus,
  type MoveRecord,
  type PlayerColor,
  type PreferredColor,
  type PromotionPiece,
  type RoomRole,
  type RoomSnapshot,
  type TimeControlId,
} from '../shared/chessTypes.ts';
import { generateRoomCode, normalizeRoomCode } from '../shared/chessLogic.ts';

interface SeatHolder {
  token: string;
  name: string;
  connected: boolean;
}

interface InternalRoom {
  code: string;
  chess: Chess;
  status: GameOutcomeStatus;
  winner: PlayerColor | null;
  endReason: string | null;
  moves: MoveRecord[];
  chat: ChatMessage[];
  white: SeatHolder | null;
  black: SeatHolder | null;
  spectators: Set<string>;
  timeControl: TimeControlId;
  initialMs: number | null;
  incrementMs: number;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  lastTickAt: number | null;
  drawOfferFrom: PlayerColor | null;
  rematchVotes: { w: boolean; b: boolean };
  createdAt: number;
  updatedAt: number;
}

export interface JoinOrCreateResult {
  code: string;
  role: RoomRole;
  playerToken: string;
  snapshot: RoomSnapshot;
}

export type ActionResult<T = RoomSnapshot> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public hasRoom(code: string): boolean {
    return this.rooms.has(normalizeRoomCode(code));
  }

  public getSnapshot(code: string, now: number = Date.now()): RoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;
    return this.toSnapshot(room, now);
  }

  public createRoom(params: {
    playerName: string;
    preferredColor: PreferredColor;
    timeControl: TimeControlId;
    playerToken?: string;
    now?: number;
  }): JoinOrCreateResult {
    const now = params.now ?? Date.now();
    const token = params.playerToken?.trim() || randomUUID();
    const cleanName = sanitizeName(params.playerName, 'Player 1');
    const preset = TIME_CONTROLS.find((t) => t.id === params.timeControl) ?? TIME_CONTROLS[0];

    let code = generateRoomCode(6, this.rng);
    let attempts = 0;
    while (this.rooms.has(code) && attempts < 20) {
      code = generateRoomCode(6, this.rng);
      attempts++;
    }

    const assignedColor: PlayerColor =
      params.preferredColor === 'random'
        ? this.rng() < 0.5
          ? 'w'
          : 'b'
        : params.preferredColor;

    const seat: SeatHolder = {
      token,
      name: cleanName,
      connected: true,
    };

    const room: InternalRoom = {
      code,
      chess: new Chess(),
      status: 'waiting',
      winner: null,
      endReason: null,
      moves: [],
      chat: [],
      white: assignedColor === 'w' ? seat : null,
      black: assignedColor === 'b' ? seat : null,
      spectators: new Set(),
      timeControl: preset.id,
      initialMs: preset.initialMs,
      incrementMs: preset.incrementMs,
      whiteTimeMs: preset.initialMs,
      blackTimeMs: preset.initialMs,
      lastTickAt: null,
      drawOfferFrom: null,
      rematchVotes: { w: false, b: false },
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, room);

    return {
      code,
      role: assignedColor,
      playerToken: token,
      snapshot: this.toSnapshot(room, now),
    };
  }

  public joinRoom(params: {
    code: string;
    playerName: string;
    playerToken?: string;
    now?: number;
  }): ActionResult<JoinOrCreateResult> {
    const now = params.now ?? Date.now();
    const normalizedCode = normalizeRoomCode(params.code);
    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: `Room "${normalizedCode || params.code}" was not found.` };
    }

    const token = params.playerToken?.trim() || randomUUID();
    const cleanName = sanitizeName(params.playerName, 'Guest');

    // Check existing seat reconnect
    if (room.white && room.white.token === token) {
      room.white.connected = true;
      if (params.playerName.trim()) room.white.name = cleanName;
      room.updatedAt = now;
      return {
        ok: true,
        data: {
          code: room.code,
          role: 'w',
          playerToken: token,
          snapshot: this.toSnapshot(room, now),
        },
      };
    }

    if (room.black && room.black.token === token) {
      room.black.connected = true;
      if (params.playerName.trim()) room.black.name = cleanName;
      room.updatedAt = now;
      return {
        ok: true,
        data: {
          code: room.code,
          role: 'b',
          playerToken: token,
          snapshot: this.toSnapshot(room, now),
        },
      };
    }

    // Assign to open seat
    let assignedRole: RoomRole = 'spectator';
    if (!room.white) {
      room.white = { token, name: cleanName, connected: true };
      assignedRole = 'w';
    } else if (!room.black) {
      room.black = { token, name: cleanName, connected: true };
      assignedRole = 'b';
    } else {
      room.spectators.add(token);
      assignedRole = 'spectator';
    }

    // Transition waiting -> playing once both seats are filled
    if (room.status === 'waiting' && room.white && room.black) {
      room.status = 'playing';
    }

    room.updatedAt = now;

    return {
      ok: true,
      data: {
        code: room.code,
        role: assignedRole,
        playerToken: token,
        snapshot: this.toSnapshot(room, now),
      },
    };
  }

  public disconnectClient(code: string, playerToken: string, now: number = Date.now()): RoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;

    if (room.white?.token === playerToken) {
      room.white.connected = false;
    } else if (room.black?.token === playerToken) {
      room.black.connected = false;
    } else {
      room.spectators.delete(playerToken);
    }

    room.updatedAt = now;
    return this.toSnapshot(room, now);
  }

  public makeMove(params: {
    code: string;
    playerToken: string;
    from: string;
    to: string;
    promotion?: PromotionPiece;
    now?: number;
  }): ActionResult<RoomSnapshot> {
    const now = params.now ?? Date.now();
    const room = this.rooms.get(normalizeRoomCode(params.code));
    if (!room) {
      return { ok: false, error: 'Room not found.' };
    }

    if (room.status === 'waiting') {
      return { ok: false, error: 'Waiting for opponent to join before starting the game.' };
    }

    if (room.status !== 'playing') {
      return { ok: false, error: 'Game has already ended.' };
    }

    const turn = room.chess.turn();
    const activeSeat = turn === 'w' ? room.white : room.black;
    if (!activeSeat || activeSeat.token !== params.playerToken) {
      return { ok: false, error: 'It is not your turn.' };
    }

    // Apply elapsed clock before committing move (clock starts after move 1 by White)
    if (room.initialMs !== null && room.moves.length >= 1 && room.lastTickAt !== null) {
      const elapsed = Math.max(0, now - room.lastTickAt);
      if (turn === 'w' && room.whiteTimeMs !== null) {
        room.whiteTimeMs = Math.max(0, room.whiteTimeMs - elapsed);
        if (room.whiteTimeMs <= 0) {
          room.status = 'timeout';
          room.winner = 'b';
          room.endReason = 'White ran out of time';
          room.lastTickAt = null;
          room.updatedAt = now;
          return { ok: true, data: this.toSnapshot(room, now) };
        }
      } else if (turn === 'b' && room.blackTimeMs !== null) {
        room.blackTimeMs = Math.max(0, room.blackTimeMs - elapsed);
        if (room.blackTimeMs <= 0) {
          room.status = 'timeout';
          room.winner = 'w';
          room.endReason = 'Black ran out of time';
          room.lastTickAt = null;
          room.updatedAt = now;
          return { ok: true, data: this.toSnapshot(room, now) };
        }
      }
    }

    let moveResult;
    try {
      moveResult = room.chess.move({
        from: params.from,
        to: params.to,
        promotion: params.promotion,
      });
    } catch {
      return { ok: false, error: 'Illegal move.' };
    }

    if (!moveResult) {
      return { ok: false, error: 'Illegal move.' };
    }

    // Add increment after legal move (for timed games once clock is active or after move 1)
    if (room.initialMs !== null) {
      if (turn === 'w' && room.whiteTimeMs !== null && room.moves.length >= 1) {
        room.whiteTimeMs += room.incrementMs;
      } else if (turn === 'b' && room.blackTimeMs !== null) {
        room.blackTimeMs += room.incrementMs;
      }
      room.lastTickAt = now;
    }

    room.moves.push({
      ply: room.moves.length + 1,
      san: moveResult.san,
      from: moveResult.from,
      to: moveResult.to,
      color: moveResult.color,
      fen: room.chess.fen(),
      captured: moveResult.captured as MoveRecord['captured'],
      promotion: moveResult.promotion as PromotionPiece | undefined,
    });

    // Any move clears pending draw offer
    room.drawOfferFrom = null;

    // Check game end conditions
    if (room.chess.isCheckmate()) {
      room.status = 'checkmate';
      room.winner = turn;
      room.endReason = turn === 'w' ? 'White won by checkmate' : 'Black won by checkmate';
      room.lastTickAt = null;
    } else if (room.chess.isStalemate()) {
      room.status = 'stalemate';
      room.winner = null;
      room.endReason = 'Draw by stalemate';
      room.lastTickAt = null;
    } else if (room.chess.isThreefoldRepetition()) {
      room.status = 'draw';
      room.winner = null;
      room.endReason = 'Draw by threefold repetition';
      room.lastTickAt = null;
    } else if (room.chess.isInsufficientMaterial()) {
      room.status = 'draw';
      room.winner = null;
      room.endReason = 'Draw by insufficient material';
      room.lastTickAt = null;
    } else if (room.chess.isDraw()) {
      room.status = 'draw';
      room.winner = null;
      room.endReason = 'Draw by fifty-move rule';
      room.lastTickAt = null;
    }

    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public resign(code: string, playerToken: string, now: number = Date.now()): ActionResult<RoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'playing') return { ok: false, error: 'Game is not active.' };

    const role = this.getSeatRole(room, playerToken);
    if (!role) return { ok: false, error: 'Spectators cannot resign.' };

    room.status = 'resigned';
    room.winner = role === 'w' ? 'b' : 'w';
    room.endReason = role === 'w' ? 'White resigned' : 'Black resigned';
    room.drawOfferFrom = null;
    room.lastTickAt = null;
    room.updatedAt = now;

    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public offerDraw(code: string, playerToken: string, now: number = Date.now()): ActionResult<RoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'playing') return { ok: false, error: 'Game is not active.' };

    const role = this.getSeatRole(room, playerToken);
    if (!role) return { ok: false, error: 'Spectators cannot offer a draw.' };

    room.drawOfferFrom = role;
    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public respondDraw(
    code: string,
    playerToken: string,
    accept: boolean,
    now: number = Date.now()
  ): ActionResult<RoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status !== 'playing') return { ok: false, error: 'Game is not active.' };

    const role = this.getSeatRole(room, playerToken);
    if (!role) return { ok: false, error: 'Spectators cannot respond to draw offers.' };
    if (!room.drawOfferFrom || room.drawOfferFrom === role) {
      return { ok: false, error: 'No incoming draw offer to respond to.' };
    }

    if (accept) {
      room.status = 'draw';
      room.winner = null;
      room.endReason = 'Draw by mutual agreement';
      room.drawOfferFrom = null;
      room.lastTickAt = null;
    } else {
      room.drawOfferFrom = null;
    }
    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public sendChat(params: {
    code: string;
    playerToken: string;
    text: string;
    clientMsgId?: string;
    now?: number;
  }): ActionResult<RoomSnapshot> {
    const now = params.now ?? Date.now();
    const room = this.rooms.get(normalizeRoomCode(params.code));
    if (!room) return { ok: false, error: 'Room not found.' };

    const role = this.getSeatRole(room, params.playerToken);
    if (!role) {
      return { ok: false, error: 'Spectators cannot send chat messages.' };
    }

    const cleaned = params.text.replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!cleaned) {
      return { ok: false, error: 'Message cannot be empty.' };
    }

    const msgId = params.clientMsgId?.trim() || randomUUID();
    if (room.chat.some((m) => m.id === msgId)) {
      return { ok: true, data: this.toSnapshot(room, now) };
    }

    const senderSeat = role === 'w' ? room.white : room.black;
    room.chat.push({
      id: msgId,
      senderName: senderSeat?.name ?? (role === 'w' ? 'White' : 'Black'),
      senderRole: role,
      text: cleaned,
      timestamp: now,
    });

    if (room.chat.length > 100) {
      room.chat.splice(0, room.chat.length - 100);
    }

    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public requestRematch(code: string, playerToken: string, now: number = Date.now()): ActionResult<RoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.status === 'playing' || room.status === 'waiting') {
      return { ok: false, error: 'Rematch is only available after the game finishes.' };
    }

    const role = this.getSeatRole(room, playerToken);
    if (!role) return { ok: false, error: 'Spectators cannot request a rematch.' };

    room.rematchVotes[role] = true;

    if (room.rematchVotes.w && room.rematchVotes.b && room.white && room.black) {
      // Swap sides for fair rematch
      const prevWhite = room.white;
      room.white = room.black;
      room.black = prevWhite;
      room.chess = new Chess();
      room.status = 'playing';
      room.winner = null;
      room.endReason = null;
      room.moves = [];
      room.whiteTimeMs = room.initialMs;
      room.blackTimeMs = room.initialMs;
      room.lastTickAt = null;
      room.drawOfferFrom = null;
      room.rematchVotes = { w: false, b: false };
    }

    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, now) };
  }

  public tickClocks(now: number = Date.now()): RoomSnapshot[] {
    const timedOutSnapshots: RoomSnapshot[] = [];
    for (const room of this.rooms.values()) {
      if (
        room.status !== 'playing' ||
        room.initialMs === null ||
        room.moves.length < 1 ||
        room.lastTickAt === null
      ) {
        continue;
      }

      const elapsed = Math.max(0, now - room.lastTickAt);
      const turn = room.chess.turn();
      if (turn === 'w' && room.whiteTimeMs !== null && room.whiteTimeMs - elapsed <= 0) {
        room.whiteTimeMs = 0;
        room.status = 'timeout';
        room.winner = 'b';
        room.endReason = 'White ran out of time';
        room.lastTickAt = null;
        room.updatedAt = now;
        timedOutSnapshots.push(this.toSnapshot(room, now));
      } else if (turn === 'b' && room.blackTimeMs !== null && room.blackTimeMs - elapsed <= 0) {
        room.blackTimeMs = 0;
        room.status = 'timeout';
        room.winner = 'w';
        room.endReason = 'Black ran out of time';
        room.lastTickAt = null;
        room.updatedAt = now;
        timedOutSnapshots.push(this.toSnapshot(room, now));
      }
    }
    return timedOutSnapshots;
  }

  public pruneStaleRooms(maxIdleMs: number = 4 * 60 * 60 * 1000, now: number = Date.now()): number {
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected =
        Boolean(room.white?.connected) ||
        Boolean(room.black?.connected) ||
        room.spectators.size > 0;
      if (!anyConnected && now - room.updatedAt > maxIdleMs) {
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }

  private getSeatRole(room: InternalRoom, playerToken: string): PlayerColor | null {
    if (room.white?.token === playerToken) return 'w';
    if (room.black?.token === playerToken) return 'b';
    return null;
  }

  private toSnapshot(room: InternalRoom, now: number): RoomSnapshot {
    let whiteTimeMs = room.whiteTimeMs;
    let blackTimeMs = room.blackTimeMs;
    const turn = room.chess.turn() as PlayerColor;

    if (
      room.status === 'playing' &&
      room.initialMs !== null &&
      room.moves.length >= 1 &&
      room.lastTickAt !== null
    ) {
      const elapsed = Math.max(0, now - room.lastTickAt);
      if (turn === 'w' && whiteTimeMs !== null) {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsed);
      } else if (turn === 'b' && blackTimeMs !== null) {
        blackTimeMs = Math.max(0, blackTimeMs - elapsed);
      }
    }

    return {
      code: room.code,
      fen: room.chess.fen(),
      turn,
      status: room.status,
      winner: room.winner,
      endReason: room.endReason,
      moves: room.moves,
      chat: room.chat,
      white: room.white ? { name: room.white.name, connected: room.white.connected } : null,
      black: room.black ? { name: room.black.name, connected: room.black.connected } : null,
      spectatorCount: room.spectators.size,
      timeControl: room.timeControl,
      whiteTimeMs,
      blackTimeMs,
      lastTickAt: room.lastTickAt,
      drawOfferFrom: room.drawOfferFrom,
      rematchVotes: { ...room.rematchVotes },
      inCheck: room.chess.inCheck(),
    };
  }
}

function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : fallback;
}
