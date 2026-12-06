import { randomUUID } from 'node:crypto';
import { generateRoomCode, normalizeRoomCode } from '../shared/chessLogic.ts';
import type { PlayerColor } from '../shared/chessTypes.ts';
import {
  FOUR_PLAYER_META,
  FOUR_PLAYER_ORDER,
  isFourPlayerVariant,
  type ChessVariantId,
  type Coord,
  type FourPlayerMove,
  type FourPlayerSeatColor,
  type FourPlayerVariantId,
  type FourPlayerVariantState,
  type TwoPlayerMove,
  type TwoPlayerVariantId,
  type TwoPlayerVariantState,
  type VariantChatMessage,
  type VariantRoomRole,
  type VariantRoomSnapshot,
} from '../variants/variantTypes.ts';
import {
  applyTwoPlayerVariantMove,
  castSpellInPlace,
  createInitialTwoPlayerVariantState,
  getFogVisibleSquares,
} from '../variants/twoPlayerVariants.ts';
import {
  applyFourPlayerMove,
  createInitialFourPlayerState,
  getLegalFourPlayerMoves,
} from '../variants/fourPlayerVariants.ts';
import {
  chooseFourPlayerVariantBotMove,
  chooseTwoPlayerVariantBotMove,
} from '../variants/variantAi.ts';

interface InternalVariantSeat {
  token: string;
  name: string;
  connected: boolean;
  isBot: boolean;
}

interface InternalVariantRoom {
  code: string;
  variant: ChessVariantId;
  isFourPlayer: boolean;
  roomStatus: 'waiting' | 'playing' | 'finished';
  seats2P: { w: InternalVariantSeat | null; b: InternalVariantSeat | null };
  seats4P: Record<FourPlayerSeatColor, InternalVariantSeat | null>;
  spectators: Set<string>;
  state2P?: TwoPlayerVariantState;
  state4P?: FourPlayerVariantState;
  rematchVotes: Set<string>;
  chat: VariantChatMessage[];
  hostRole: PlayerColor | FourPlayerSeatColor;
  createdAt: number;
  updatedAt: number;
}

export interface VariantJoinResult {
  code: string;
  role: VariantRoomRole;
  playerToken: string;
  snapshot: VariantRoomSnapshot;
}

export type VariantActionResult<T = VariantRoomSnapshot> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 24);
  return trimmed.length > 0 ? trimmed : fallback;
}

export class VariantRoomManager {
  private rooms = new Map<string, InternalVariantRoom>();
  private rng: () => number;
  private isCodeTakenExternal: (code: string) => boolean;

  constructor(
    rng: () => number = Math.random,
    isCodeTakenExternal: (code: string) => boolean = () => false
  ) {
    this.rng = rng;
    this.isCodeTakenExternal = isCodeTakenExternal;
  }

  public hasRoom(code: string): boolean {
    return this.rooms.has(normalizeRoomCode(code));
  }

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getSnapshot(
    code: string,
    viewerRole?: VariantRoomRole,
    _now: number = Date.now()
  ): VariantRoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;
    return this.toSnapshot(room, viewerRole);
  }

  public isBotTurn(code: string): boolean {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room || room.roomStatus !== 'playing') return false;
    if (room.isFourPlayer && room.state4P) {
      const turn = room.state4P.turn;
      return Boolean(room.seats4P[turn]?.isBot);
    }
    if (!room.isFourPlayer && room.state2P) {
      const turn = room.state2P.turn;
      return Boolean(room.seats2P[turn]?.isBot);
    }
    return false;
  }

  public createRoom(params: {
    variant: ChessVariantId;
    playerName: string;
    preferredColor?: 'w' | 'b' | 'random';
    playerToken?: string;
    now?: number;
  }): VariantJoinResult {
    const now = params.now ?? Date.now();
    const token = params.playerToken?.trim() || randomUUID();
    const cleanName = sanitizeName(params.playerName, 'Player 1');
    const is4P = isFourPlayerVariant(params.variant);

    let code = generateRoomCode(6, this.rng);
    let attempts = 0;
    while ((this.rooms.has(code) || this.isCodeTakenExternal(code)) && attempts < 25) {
      code = generateRoomCode(6, this.rng);
      attempts++;
    }

    const seat: InternalVariantSeat = {
      token,
      name: cleanName,
      connected: true,
      isBot: false,
    };

    const assigned2P: PlayerColor =
      !params.preferredColor || params.preferredColor === 'random'
        ? this.rng() < 0.5
          ? 'w'
          : 'b'
        : params.preferredColor;

    const hostRole: PlayerColor | FourPlayerSeatColor = is4P ? 'r' : assigned2P;

    const room: InternalVariantRoom = {
      code,
      variant: params.variant,
      isFourPlayer: is4P,
      roomStatus: 'waiting',
      seats2P: {
        w: !is4P && assigned2P === 'w' ? seat : null,
        b: !is4P && assigned2P === 'b' ? seat : null,
      },
      seats4P: {
        r: is4P ? seat : null,
        b: null,
        y: null,
        g: null,
      },
      spectators: new Set(),
      state2P: is4P
        ? undefined
        : createInitialTwoPlayerVariantState(params.variant as TwoPlayerVariantId),
      state4P: is4P
        ? createInitialFourPlayerState(params.variant as FourPlayerVariantId)
        : undefined,
      rematchVotes: new Set(),
      chat: [],
      hostRole,
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, room);

    return {
      code,
      role: hostRole,
      playerToken: token,
      snapshot: this.toSnapshot(room, hostRole),
    };
  }

  public joinRoom(params: {
    code: string;
    playerName: string;
    playerToken?: string;
    now?: number;
  }): VariantActionResult<VariantJoinResult> {
    const now = params.now ?? Date.now();
    const cleanCode = normalizeRoomCode(params.code);
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return { ok: false, error: `Variant room "${cleanCode || params.code}" was not found.` };
    }

    const token = params.playerToken?.trim() || randomUUID();
    const cleanName = sanitizeName(params.playerName, 'Guest');

    // Reconnect check
    const existingRole = this.findRoleByToken(room, token);
    if (existingRole && existingRole !== 'spectator') {
      const seat = this.getSeat(room, existingRole);
      if (seat) {
        seat.connected = true;
        if (params.playerName.trim()) seat.name = cleanName;
      }
      room.updatedAt = now;
      return {
        ok: true,
        data: {
          code: room.code,
          role: existingRole,
          playerToken: token,
          snapshot: this.toSnapshot(room, existingRole),
        },
      };
    }

    let assignedRole: VariantRoomRole = 'spectator';

    if (room.isFourPlayer) {
      for (const seatColor of FOUR_PLAYER_ORDER) {
        if (!room.seats4P[seatColor]) {
          room.seats4P[seatColor] = {
            token,
            name: cleanName,
            connected: true,
            isBot: false,
          };
          assignedRole = seatColor;
          break;
        }
      }
      if (assignedRole === 'spectator') {
        room.spectators.add(token);
      }
      const allFilled = FOUR_PLAYER_ORDER.every((c) => Boolean(room.seats4P[c]));
      if (room.roomStatus === 'waiting' && allFilled) {
        room.roomStatus = 'playing';
      }
    } else {
      if (!room.seats2P.w) {
        room.seats2P.w = { token, name: cleanName, connected: true, isBot: false };
        assignedRole = 'w';
      } else if (!room.seats2P.b) {
        room.seats2P.b = { token, name: cleanName, connected: true, isBot: false };
        assignedRole = 'b';
      } else {
        room.spectators.add(token);
        assignedRole = 'spectator';
      }
      if (room.roomStatus === 'waiting' && room.seats2P.w && room.seats2P.b) {
        room.roomStatus = 'playing';
      }
    }

    room.updatedAt = now;
    return {
      ok: true,
      data: {
        code: room.code,
        role: assignedRole,
        playerToken: token,
        snapshot: this.toSnapshot(room, assignedRole),
      },
    };
  }

  public startWithBots(
    code: string,
    playerToken: string,
    now: number = Date.now()
  ): VariantActionResult<VariantRoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Variant room not found.' };
    if (room.roomStatus !== 'waiting') {
      return { ok: false, error: 'Match is already active.' };
    }

    const role = this.findRoleByToken(room, playerToken);
    if (!role || role === 'spectator') {
      return { ok: false, error: 'Only seated players can start the match.' };
    }

    if (room.isFourPlayer) {
      for (const seatColor of FOUR_PLAYER_ORDER) {
        if (!room.seats4P[seatColor]) {
          room.seats4P[seatColor] = {
            token: `bot-${seatColor}`,
            name: `${FOUR_PLAYER_META[seatColor].name} Bot`,
            connected: true,
            isBot: true,
          };
        }
      }
    } else {
      if (!room.seats2P.w) {
        room.seats2P.w = { token: 'bot-w', name: 'White Bot', connected: true, isBot: true };
      }
      if (!room.seats2P.b) {
        room.seats2P.b = { token: 'bot-b', name: 'Black Bot', connected: true, isBot: true };
      }
    }

    room.roomStatus = 'playing';
    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, role) };
  }

  public disconnectClient(
    code: string,
    playerToken: string,
    now: number = Date.now()
  ): VariantRoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;

    const role = this.findRoleByToken(room, playerToken);
    if (role && role !== 'spectator') {
      const seat = this.getSeat(room, role);
      if (seat && !seat.isBot) seat.connected = false;
    } else {
      room.spectators.delete(playerToken);
    }

    room.updatedAt = now;
    return this.toSnapshot(room);
  }

  public castSpell(params: {
    code: string;
    playerToken: string;
    spellType: 'freeze' | 'jump';
    target?: Coord;
    now?: number;
  }): VariantActionResult<VariantRoomSnapshot> {
    const now = params.now ?? Date.now();
    const room = this.rooms.get(normalizeRoomCode(params.code));
    if (!room || room.isFourPlayer || !room.state2P) {
      return { ok: false, error: 'Spell Chess room not found.' };
    }
    if (room.roomStatus !== 'playing') {
      return { ok: false, error: 'Wait for players before casting spells.' };
    }

    const role = this.findRoleByToken(room, params.playerToken);
    if (!role || role !== room.state2P.turn) {
      return { ok: false, error: 'It is not your turn.' };
    }

    const res = castSpellInPlace(room.state2P, params.spellType, params.target);
    if (!res.ok) return { ok: false, error: res.error };

    room.state2P = res.state;
    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, role) };
  }

  public makeMove(params: {
    code: string;
    playerToken: string;
    move2P?: TwoPlayerMove;
    move4P?: FourPlayerMove;
    now?: number;
  }): VariantActionResult<VariantRoomSnapshot> {
    const now = params.now ?? Date.now();
    const room = this.rooms.get(normalizeRoomCode(params.code));
    if (!room) return { ok: false, error: 'Variant room not found.' };
    if (room.roomStatus === 'waiting') {
      return { ok: false, error: 'Waiting for opponent(s) to join before starting.' };
    }
    if (room.roomStatus !== 'playing') {
      return { ok: false, error: 'Match has already finished.' };
    }

    const role = this.findRoleByToken(room, params.playerToken);
    if (!role || role === 'spectator') {
      return { ok: false, error: 'Spectators cannot make moves.' };
    }

    if (room.isFourPlayer && room.state4P) {
      if (role !== room.state4P.turn) {
        return { ok: false, error: 'It is not your turn.' };
      }
      if (!params.move4P) {
        return { ok: false, error: 'Missing 4-player move payload.' };
      }
      const next = applyFourPlayerMove(room.state4P, params.move4P);
      if (!next) return { ok: false, error: 'Illegal move.' };
      room.state4P = next;
      if (next.status === 'finished') room.roomStatus = 'finished';
      room.updatedAt = now;
      return { ok: true, data: this.toSnapshot(room, role) };
    }

    if (!room.isFourPlayer && room.state2P) {
      if (role !== room.state2P.turn) {
        return { ok: false, error: 'It is not your turn.' };
      }
      if (!params.move2P) {
        return { ok: false, error: 'Missing move payload.' };
      }
      const next = applyTwoPlayerVariantMove(room.state2P, params.move2P);
      if (!next) return { ok: false, error: 'Illegal move.' };
      room.state2P = next;
      if (next.status !== 'playing') room.roomStatus = 'finished';
      room.updatedAt = now;
      return { ok: true, data: this.toSnapshot(room, role) };
    }

    return { ok: false, error: 'Invalid room state.' };
  }

  public stepBotTurnIfNeeded(code: string, now: number = Date.now()): VariantRoomSnapshot | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room || room.roomStatus !== 'playing') return null;

    if (room.isFourPlayer && room.state4P) {
      const turn = room.state4P.turn;
      if (!room.seats4P[turn]?.isBot) return null;
      const move = chooseFourPlayerVariantBotMove(room.state4P);
      if (!move) return null;
      const next = applyFourPlayerMove(room.state4P, move);
      if (!next) return null;
      room.state4P = next;
      if (next.status === 'finished') room.roomStatus = 'finished';
      room.updatedAt = now;
      return this.toSnapshot(room);
    }

    if (!room.isFourPlayer && room.state2P) {
      const turn = room.state2P.turn;
      if (!room.seats2P[turn]?.isBot) return null;
      const move = chooseTwoPlayerVariantBotMove(room.state2P);
      if (!move) return null;
      const next = applyTwoPlayerVariantMove(room.state2P, move);
      if (!next) return null;
      room.state2P = next;
      if (next.status !== 'playing') room.roomStatus = 'finished';
      room.updatedAt = now;
      return this.toSnapshot(room);
    }

    return null;
  }

  public resign(
    code: string,
    playerToken: string,
    now: number = Date.now()
  ): VariantActionResult<VariantRoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Variant room not found.' };
    if (room.roomStatus !== 'playing') return { ok: false, error: 'Game is not active.' };

    const role = this.findRoleByToken(room, playerToken);
    if (!role || role === 'spectator') {
      return { ok: false, error: 'Spectators cannot resign.' };
    }

    if (!room.isFourPlayer && room.state2P) {
      const winner: PlayerColor = role === 'w' ? 'b' : 'w';
      room.state2P = {
        ...room.state2P,
        status: 'win',
        winner,
        endReason: `${role === 'w' ? 'White' : 'Black'} resigned`,
      };
      room.roomStatus = 'finished';
      room.updatedAt = now;
      return { ok: true, data: this.toSnapshot(room, role) };
    }

    if (room.isFourPlayer && room.state4P) {
      const seatColor = role as FourPlayerSeatColor;
      if (room.state4P.eliminated[seatColor]) {
        return { ok: false, error: 'You are already eliminated.' };
      }
      const next = {
        ...room.state4P,
        board: room.state4P.board.map((row) =>
          row.map((cell) =>
            cell && cell.color === seatColor ? { ...cell, eliminated: true } : cell
          )
        ),
        eliminated: { ...room.state4P.eliminated, [seatColor]: true },
      };

      const survivors = FOUR_PLAYER_ORDER.filter((c) => !next.eliminated[c]);
      if (survivors.length <= 1) {
        let best: FourPlayerSeatColor = FOUR_PLAYER_ORDER[0];
        let bestScore = -1;
        for (const c of FOUR_PLAYER_ORDER) {
          if (next.scores[c] > bestScore) {
            bestScore = next.scores[c];
            best = c;
          }
        }
        next.status = 'finished';
        next.winner = best;
        next.endReason = `${FOUR_PLAYER_META[best].name} wins with ${next.scores[best]} points`;
        room.roomStatus = 'finished';
      } else if (next.turn === seatColor) {
        const idx = FOUR_PLAYER_ORDER.indexOf(seatColor);
        for (let off = 1; off <= 4; off++) {
          const cand = FOUR_PLAYER_ORDER[(idx + off) % 4];
          if (!next.eliminated[cand] && getLegalFourPlayerMoves({ ...next, turn: cand }).length > 0) {
            next.turn = cand;
            break;
          }
        }
      }
      room.state4P = next;
      room.updatedAt = now;
      return { ok: true, data: this.toSnapshot(room, role) };
    }

    return { ok: false, error: 'Invalid room state.' };
  }

  public sendChat(params: {
    code: string;
    playerToken: string;
    text: string;
    clientMsgId?: string;
    now?: number;
  }): VariantActionResult<VariantRoomSnapshot> {
    const now = params.now ?? Date.now();
    const room = this.rooms.get(normalizeRoomCode(params.code));
    if (!room) return { ok: false, error: 'Variant room not found.' };

    const role = this.findRoleByToken(room, params.playerToken);
    if (!role || role === 'spectator') {
      return { ok: false, error: 'Spectators cannot send chat messages.' };
    }

    const cleaned = params.text.replace(/\s+/g, ' ').trim().slice(0, 280);
    if (!cleaned) return { ok: false, error: 'Message cannot be empty.' };

    const msgId = params.clientMsgId?.trim() || randomUUID();
    if (room.chat.some((m) => m.id === msgId)) {
      return { ok: true, data: this.toSnapshot(room, role) };
    }

    const seat = this.getSeat(room, role);
    room.chat.push({
      id: msgId,
      senderName: seat?.name ?? String(role),
      senderRole: role,
      text: cleaned,
      timestamp: now,
    });
    if (room.chat.length > 100) room.chat.splice(0, room.chat.length - 100);

    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, role) };
  }

  public requestRematch(
    code: string,
    playerToken: string,
    now: number = Date.now()
  ): VariantActionResult<VariantRoomSnapshot> {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return { ok: false, error: 'Variant room not found.' };
    if (room.roomStatus !== 'finished') {
      return { ok: false, error: 'Rematch is only available after the match ends.' };
    }

    const role = this.findRoleByToken(room, playerToken);
    if (!role || role === 'spectator') {
      return { ok: false, error: 'Spectators cannot vote for rematch.' };
    }

    room.rematchVotes.add(role);

    // Collect all non-bot human seats required to agree
    const requiredHumanRoles: string[] = [];
    if (room.isFourPlayer) {
      for (const c of FOUR_PLAYER_ORDER) {
        const s = room.seats4P[c];
        if (s && !s.isBot) requiredHumanRoles.push(c);
      }
    } else {
      if (room.seats2P.w && !room.seats2P.w.isBot) requiredHumanRoles.push('w');
      if (room.seats2P.b && !room.seats2P.b.isBot) requiredHumanRoles.push('b');
    }

    const allVoted =
      requiredHumanRoles.length > 0 &&
      requiredHumanRoles.every((r) => room.rematchVotes.has(r));

    if (allVoted) {
      room.rematchVotes.clear();
      room.roomStatus = 'playing';
      if (room.isFourPlayer) {
        room.state4P = createInitialFourPlayerState(room.variant as FourPlayerVariantId);
      } else {
        // Swap sides for fair 2-player rematch
        const prevW = room.seats2P.w;
        room.seats2P.w = room.seats2P.b;
        room.seats2P.b = prevW;
        room.state2P = createInitialTwoPlayerVariantState(room.variant as TwoPlayerVariantId);
      }
    }

    room.updatedAt = now;
    return { ok: true, data: this.toSnapshot(room, role) };
  }

  public pruneStaleRooms(maxIdleMs: number = 4 * 60 * 60 * 1000, now: number = Date.now()): number {
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      const anyHumanConnected =
        Boolean(room.seats2P.w && !room.seats2P.w.isBot && room.seats2P.w.connected) ||
        Boolean(room.seats2P.b && !room.seats2P.b.isBot && room.seats2P.b.connected) ||
        FOUR_PLAYER_ORDER.some(
          (c) => Boolean(room.seats4P[c] && !room.seats4P[c]!.isBot && room.seats4P[c]!.connected)
        ) ||
        room.spectators.size > 0;
      if (!anyHumanConnected && now - room.updatedAt > maxIdleMs) {
        this.rooms.delete(code);
        removed++;
      }
    }
    return removed;
  }

  private findRoleByToken(room: InternalVariantRoom, token: string): VariantRoomRole | null {
    if (room.isFourPlayer) {
      for (const c of FOUR_PLAYER_ORDER) {
        if (room.seats4P[c]?.token === token) return c;
      }
    } else {
      if (room.seats2P.w?.token === token) return 'w';
      if (room.seats2P.b?.token === token) return 'b';
    }
    if (room.spectators.has(token)) return 'spectator';
    return null;
  }

  private getSeat(
    room: InternalVariantRoom,
    role: PlayerColor | FourPlayerSeatColor
  ): InternalVariantSeat | null {
    if (room.isFourPlayer) {
      return room.seats4P[role as FourPlayerSeatColor] ?? null;
    }
    return room.seats2P[role as PlayerColor] ?? null;
  }

  private toSnapshot(
    room: InternalVariantRoom,
    viewerRole?: VariantRoomRole
  ): VariantRoomSnapshot {
    let state2P = room.state2P;

    // Server-side Fog of War sanitization for connected players while playing
    if (
      state2P &&
      state2P.variant === 'fog_of_war' &&
      state2P.status === 'playing' &&
      (viewerRole === 'w' || viewerRole === 'b')
    ) {
      const visible = getFogVisibleSquares(state2P, viewerRole);
      const maskedBoard = state2P.board.map((row, r) =>
        row.map((cell, c) => (visible.has(`${r},${c}`) ? cell : null))
      );
      const maskedMoves = state2P.moves.map((m) =>
        m.color === viewerRole ? m : { ...m, notation: '???' }
      );
      const maskedLastMove =
        state2P.lastMove && visible.has(`${state2P.lastMove.to.r},${state2P.lastMove.to.c}`)
          ? {
              from:
                state2P.lastMove.from &&
                visible.has(`${state2P.lastMove.from.r},${state2P.lastMove.from.c}`)
                  ? state2P.lastMove.from
                  : undefined,
              to: state2P.lastMove.to,
            }
          : null;
      state2P = {
        ...state2P,
        board: maskedBoard,
        moves: maskedMoves,
        lastMove: maskedLastMove,
      };
    }

    return {
      code: room.code,
      variant: room.variant,
      isFourPlayer: room.isFourPlayer,
      roomStatus: room.roomStatus,
      seats2P: room.isFourPlayer
        ? undefined
        : {
            w: room.seats2P.w
              ? {
                  name: room.seats2P.w.name,
                  connected: room.seats2P.w.connected,
                  isBot: room.seats2P.w.isBot,
                }
              : null,
            b: room.seats2P.b
              ? {
                  name: room.seats2P.b.name,
                  connected: room.seats2P.b.connected,
                  isBot: room.seats2P.b.isBot,
                }
              : null,
          },
      seats4P: room.isFourPlayer
        ? {
            r: room.seats4P.r
              ? {
                  name: room.seats4P.r.name,
                  connected: room.seats4P.r.connected,
                  isBot: room.seats4P.r.isBot,
                }
              : null,
            b: room.seats4P.b
              ? {
                  name: room.seats4P.b.name,
                  connected: room.seats4P.b.connected,
                  isBot: room.seats4P.b.isBot,
                }
              : null,
            y: room.seats4P.y
              ? {
                  name: room.seats4P.y.name,
                  connected: room.seats4P.y.connected,
                  isBot: room.seats4P.y.isBot,
                }
              : null,
            g: room.seats4P.g
              ? {
                  name: room.seats4P.g.name,
                  connected: room.seats4P.g.connected,
                  isBot: room.seats4P.g.isBot,
                }
              : null,
          }
        : undefined,
      spectatorCount: room.spectators.size,
      state2P,
      state4P: room.state4P,
      rematchVotes: Array.from(room.rematchVotes),
      chat: room.chat,
      hostRole: room.hostRole,
    };
  }
}
