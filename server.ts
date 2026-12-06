import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { RoomManager } from './src/server/roomManager.ts';
import { VariantRoomManager } from './src/server/variantRoomManager.ts';
import type { ClientWsMessage, ServerWsMessage } from './src/shared/chessTypes.ts';
import type {
  VariantClientWsMessage,
  VariantRoomRole,
  VariantServerWsMessage,
} from './src/variants/variantTypes.ts';
import { normalizeRoomCode } from './src/shared/chessLogic.ts';

type AnyClientWsMessage = ClientWsMessage | VariantClientWsMessage;
type AnyServerWsMessage = ServerWsMessage | VariantServerWsMessage;

const PORT = Number(process.env.PORT || 3000);
const distDir = path.resolve(process.cwd(), 'dist');
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' && fs.existsSync(path.join(distDir, 'index.html')));

interface ClientMeta {
  roomCode: string | null;
  playerToken: string | null;
  variantRoomCode: string | null;
  variantToken: string | null;
  variantRole: VariantRoomRole | null;
}

const roomManager = new RoomManager();
const variantRoomManager = new VariantRoomManager(Math.random, (code) =>
  roomManager.hasRoom(code)
);
const clients = new Map<WebSocket, ClientMeta>();
const variantBotTimers = new Map<string, NodeJS.Timeout>();

function sendToSocket(ws: WebSocket, msg: AnyServerWsMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(code: string) {
  const snapshot = roomManager.getSnapshot(code);
  if (!snapshot) return;
  const payload = JSON.stringify({ type: 'room:state', state: snapshot } satisfies ServerWsMessage);
  for (const [socket, meta] of clients.entries()) {
    if (meta.roomCode === snapshot.code && socket.readyState === WebSocket.OPEN) {
      socket.send(payload);
    }
  }
}

function broadcastVariantRoom(code: string) {
  const cleanCode = normalizeRoomCode(code);
  if (!variantRoomManager.hasRoom(cleanCode)) return;
  for (const [socket, meta] of clients.entries()) {
    if (meta.variantRoomCode === cleanCode && socket.readyState === WebSocket.OPEN) {
      const snap = variantRoomManager.getSnapshot(cleanCode, meta.variantRole ?? undefined);
      if (snap) {
        socket.send(JSON.stringify({ type: 'variant:state', state: snap } satisfies VariantServerWsMessage));
      }
    }
  }
}

function scheduleVariantBotStepIfNeeded(code: string) {
  const cleanCode = normalizeRoomCode(code);
  if (!variantRoomManager.isBotTurn(cleanCode)) return;
  if (variantBotTimers.has(cleanCode)) return;

  const timer = setTimeout(() => {
    variantBotTimers.delete(cleanCode);
    const updated = variantRoomManager.stepBotTurnIfNeeded(cleanCode);
    if (updated) {
      broadcastVariantRoom(cleanCode);
      scheduleVariantBotStepIfNeeded(cleanCode);
    }
  }, 350);
  variantBotTimers.set(cleanCode, timer);
}

function detachClientFromRoom(ws: WebSocket) {
  const meta = clients.get(ws);
  if (!meta) return;
  if (meta.roomCode && meta.playerToken) {
    const oldCode = meta.roomCode;
    const oldToken = meta.playerToken;
    meta.roomCode = null;
    meta.playerToken = null;
    const updated = roomManager.disconnectClient(oldCode, oldToken);
    if (updated) {
      broadcastRoom(oldCode);
    }
  }
  if (meta.variantRoomCode && meta.variantToken) {
    const oldCode = meta.variantRoomCode;
    const oldToken = meta.variantToken;
    meta.variantRoomCode = null;
    meta.variantToken = null;
    meta.variantRole = null;
    const updated = variantRoomManager.disconnectClient(oldCode, oldToken);
    if (updated) {
      broadcastVariantRoom(oldCode);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.getRoomCount(),
      variantRooms: variantRoomManager.getRoomCount(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    const snapshot = roomManager.getSnapshot(code);
    if (!snapshot) {
      res.status(404).json({ exists: false, message: 'Room not found.' });
      return;
    }
    res.json({
      exists: true,
      code: snapshot.code,
      status: snapshot.status,
      hasOpenSeat: !snapshot.white || !snapshot.black,
      timeControl: snapshot.timeControl,
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    clients.set(ws, {
      roomCode: null,
      playerToken: null,
      variantRoomCode: null,
      variantToken: null,
      variantRole: null,
    });

    ws.on('message', (rawData) => {
      let msg: AnyClientWsMessage;
      try {
        msg = JSON.parse(rawData.toString()) as AnyClientWsMessage;
      } catch {
        sendToSocket(ws, { type: 'room:error', message: 'Invalid WebSocket payload.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') {
        sendToSocket(ws, { type: 'room:error', message: 'Malformed message.' });
        return;
      }

      switch (msg.type) {
        case 'room:create': {
          detachClientFromRoom(ws);
          const created = roomManager.createRoom({
            playerName: msg.playerName || 'Player 1',
            preferredColor: msg.preferredColor || 'random',
            timeControl: msg.timeControl || 'untimed',
            playerToken: msg.playerToken,
          });
          clients.set(ws, {
            roomCode: created.code,
            playerToken: created.playerToken,
            variantRoomCode: null,
            variantToken: null,
            variantRole: null,
          });
          sendToSocket(ws, {
            type: 'room:joined',
            code: created.code,
            role: created.role,
            playerToken: created.playerToken,
            state: created.snapshot,
          });
          break;
        }

        case 'room:join': {
          const requestedCode = normalizeRoomCode(msg.code || '');
          const currentMeta = clients.get(ws);
          if (
            (currentMeta?.roomCode && currentMeta.roomCode !== requestedCode) ||
            (currentMeta?.variantRoomCode && currentMeta.variantRoomCode !== requestedCode)
          ) {
            detachClientFromRoom(ws);
          }

          // Seamlessly route to VariantRoomManager if the code belongs to a variant room
          if (!roomManager.hasRoom(requestedCode) && variantRoomManager.hasRoom(requestedCode)) {
            const joinedVar = variantRoomManager.joinRoom({
              code: requestedCode,
              playerName: msg.playerName || 'Guest',
              playerToken: msg.playerToken,
            });
            if (!joinedVar.ok) {
              sendToSocket(ws, {
                type: 'variant:error',
                code: requestedCode,
                message: joinedVar.error,
              });
              return;
            }
            clients.set(ws, {
              roomCode: null,
              playerToken: null,
              variantRoomCode: joinedVar.data.code,
              variantToken: joinedVar.data.playerToken,
              variantRole: joinedVar.data.role,
            });
            sendToSocket(ws, {
              type: 'variant:joined',
              code: joinedVar.data.code,
              role: joinedVar.data.role,
              playerToken: joinedVar.data.playerToken,
              state: joinedVar.data.snapshot,
            });
            broadcastVariantRoom(joinedVar.data.code);
            scheduleVariantBotStepIfNeeded(joinedVar.data.code);
            break;
          }

          const joined = roomManager.joinRoom({
            code: requestedCode,
            playerName: msg.playerName || 'Guest',
            playerToken: msg.playerToken,
          });
          if (!joined.ok) {
            sendToSocket(ws, { type: 'room:error', code: requestedCode, message: joined.error });
            return;
          }
          clients.set(ws, {
            roomCode: joined.data.code,
            playerToken: joined.data.playerToken,
            variantRoomCode: null,
            variantToken: null,
            variantRole: null,
          });
          sendToSocket(ws, {
            type: 'room:joined',
            code: joined.data.code,
            role: joined.data.role,
            playerToken: joined.data.playerToken,
            state: joined.data.snapshot,
          });
          broadcastRoom(joined.data.code);
          break;
        }

        case 'room:move': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) {
            sendToSocket(ws, { type: 'room:error', message: 'Not connected to a room.' });
            return;
          }
          const result = roomManager.makeMove({
            code: meta.roomCode,
            playerToken: meta.playerToken,
            from: msg.from,
            to: msg.to,
            promotion: msg.promotion,
          });
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:chat': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) {
            sendToSocket(ws, { type: 'room:error', message: 'Not connected to a room.' });
            return;
          }
          const result = roomManager.sendChat({
            code: meta.roomCode,
            playerToken: meta.playerToken,
            text: msg.text ?? '',
            clientMsgId: msg.clientMsgId,
          });
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:resign': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) return;
          const result = roomManager.resign(meta.roomCode, meta.playerToken);
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:draw_offer': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) return;
          const result = roomManager.offerDraw(meta.roomCode, meta.playerToken);
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:draw_respond': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) return;
          const result = roomManager.respondDraw(meta.roomCode, meta.playerToken, msg.accept);
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:rematch': {
          const meta = clients.get(ws);
          if (!meta?.roomCode || !meta.playerToken) return;
          const result = roomManager.requestRematch(meta.roomCode, meta.playerToken);
          if (!result.ok) {
            sendToSocket(ws, { type: 'room:error', code: meta.roomCode, message: result.error });
            return;
          }
          broadcastRoom(meta.roomCode);
          break;
        }

        case 'room:leave': {
          detachClientFromRoom(ws);
          break;
        }

        case 'variant:create': {
          detachClientFromRoom(ws);
          const created = variantRoomManager.createRoom({
            variant: msg.variant,
            playerName: msg.playerName || 'Player 1',
            preferredColor: msg.preferredColor || 'random',
            playerToken: msg.playerToken,
          });
          clients.set(ws, {
            roomCode: null,
            playerToken: null,
            variantRoomCode: created.code,
            variantToken: created.playerToken,
            variantRole: created.role,
          });
          sendToSocket(ws, {
            type: 'variant:joined',
            code: created.code,
            role: created.role,
            playerToken: created.playerToken,
            state: created.snapshot,
          });
          break;
        }

        case 'variant:join': {
          const requestedCode = normalizeRoomCode(msg.code || '');
          const currentMeta = clients.get(ws);
          if (
            (currentMeta?.roomCode && currentMeta.roomCode !== requestedCode) ||
            (currentMeta?.variantRoomCode && currentMeta.variantRoomCode !== requestedCode)
          ) {
            detachClientFromRoom(ws);
          }
          const joined = variantRoomManager.joinRoom({
            code: requestedCode,
            playerName: msg.playerName || 'Guest',
            playerToken: msg.playerToken,
          });
          if (!joined.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: requestedCode,
              message: joined.error,
            });
            return;
          }
          clients.set(ws, {
            roomCode: null,
            playerToken: null,
            variantRoomCode: joined.data.code,
            variantToken: joined.data.playerToken,
            variantRole: joined.data.role,
          });
          sendToSocket(ws, {
            type: 'variant:joined',
            code: joined.data.code,
            role: joined.data.role,
            playerToken: joined.data.playerToken,
            state: joined.data.snapshot,
          });
          broadcastVariantRoom(joined.data.code);
          scheduleVariantBotStepIfNeeded(joined.data.code);
          break;
        }

        case 'variant:move': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) {
            sendToSocket(ws, { type: 'variant:error', message: 'Not connected to a variant room.' });
            return;
          }
          const result = variantRoomManager.makeMove({
            code: meta.variantRoomCode,
            playerToken: meta.variantToken,
            move2P: msg.move2P,
            move4P: msg.move4P,
          });
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          broadcastVariantRoom(meta.variantRoomCode);
          scheduleVariantBotStepIfNeeded(meta.variantRoomCode);
          break;
        }

        case 'variant:spell': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) return;
          const result = variantRoomManager.castSpell({
            code: meta.variantRoomCode,
            playerToken: meta.variantToken,
            spellType: msg.spellType,
            target: msg.target,
          });
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          broadcastVariantRoom(meta.variantRoomCode);
          break;
        }

        case 'variant:start_with_bots': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) return;
          const result = variantRoomManager.startWithBots(
            meta.variantRoomCode,
            meta.variantToken
          );
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          broadcastVariantRoom(meta.variantRoomCode);
          scheduleVariantBotStepIfNeeded(meta.variantRoomCode);
          break;
        }

        case 'variant:resign': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) return;
          const result = variantRoomManager.resign(meta.variantRoomCode, meta.variantToken);
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          broadcastVariantRoom(meta.variantRoomCode);
          scheduleVariantBotStepIfNeeded(meta.variantRoomCode);
          break;
        }

        case 'variant:rematch': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) return;
          const result = variantRoomManager.requestRematch(
            meta.variantRoomCode,
            meta.variantToken
          );
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          // Update connected clients' roles if sides swapped on 2P rematch
          for (const [sock, cMeta] of clients.entries()) {
            if (cMeta.variantRoomCode === meta.variantRoomCode && cMeta.variantToken) {
              const snap = result.data;
              if (!snap.isFourPlayer && snap.seats2P) {
                if (cMeta.variantRole === 'w' || cMeta.variantRole === 'b') {
                  // Re-sync client role via variant:joined if rematch just activated
                  if (snap.roomStatus === 'playing' && snap.state2P?.moves.length === 0) {
                    const newRole: VariantRoomRole = cMeta.variantRole === 'w' ? 'b' : 'w';
                    cMeta.variantRole = newRole;
                    sendToSocket(sock, {
                      type: 'variant:joined',
                      code: snap.code,
                      role: newRole,
                      playerToken: cMeta.variantToken,
                      state: variantRoomManager.getSnapshot(snap.code, newRole) ?? snap,
                    });
                  }
                }
              }
            }
          }
          broadcastVariantRoom(meta.variantRoomCode);
          scheduleVariantBotStepIfNeeded(meta.variantRoomCode);
          break;
        }

        case 'variant:chat': {
          const meta = clients.get(ws);
          if (!meta?.variantRoomCode || !meta.variantToken) return;
          const result = variantRoomManager.sendChat({
            code: meta.variantRoomCode,
            playerToken: meta.variantToken,
            text: msg.text ?? '',
            clientMsgId: msg.clientMsgId,
          });
          if (!result.ok) {
            sendToSocket(ws, {
              type: 'variant:error',
              code: meta.variantRoomCode,
              message: result.error,
            });
            return;
          }
          broadcastVariantRoom(meta.variantRoomCode);
          break;
        }

        case 'variant:leave': {
          detachClientFromRoom(ws);
          break;
        }
      }
    });

    ws.on('close', () => {
      detachClientFromRoom(ws);
      clients.delete(ws);
    });
  });

  // Authoritative clock timeout sweep every 500ms + idle room cleanup every minute
  setInterval(() => {
    const timedOut = roomManager.tickClocks();
    for (const snapshot of timedOut) {
      broadcastRoom(snapshot.code);
    }
  }, 500);

  setInterval(() => {
    roomManager.pruneStaleRooms();
    variantRoomManager.pruneStaleRooms();
  }, 60_000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crown & Square server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
