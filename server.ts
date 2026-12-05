import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { RoomManager } from './src/server/roomManager.ts';
import type { ClientWsMessage, ServerWsMessage } from './src/shared/chessTypes.ts';
import { normalizeRoomCode } from './src/shared/chessLogic.ts';

const PORT = Number(process.env.PORT || 3000);
const distDir = path.resolve(process.cwd(), 'dist');
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.npm_lifecycle_event === 'start' && fs.existsSync(path.join(distDir, 'index.html')));

interface ClientMeta {
  roomCode: string | null;
  playerToken: string | null;
}

const roomManager = new RoomManager();
const clients = new Map<WebSocket, ClientMeta>();

function sendToSocket(ws: WebSocket, msg: ServerWsMessage) {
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

function detachClientFromRoom(ws: WebSocket) {
  const meta = clients.get(ws);
  if (!meta || !meta.roomCode || !meta.playerToken) return;
  const oldCode = meta.roomCode;
  const oldToken = meta.playerToken;
  meta.roomCode = null;
  meta.playerToken = null;
  const updated = roomManager.disconnectClient(oldCode, oldToken);
  if (updated) {
    broadcastRoom(oldCode);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomCount() });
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
    clients.set(ws, { roomCode: null, playerToken: null });

    ws.on('message', (rawData) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientWsMessage;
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
          clients.set(ws, { roomCode: created.code, playerToken: created.playerToken });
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
          if (currentMeta?.roomCode && currentMeta.roomCode !== requestedCode) {
            detachClientFromRoom(ws);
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
          clients.set(ws, { roomCode: joined.data.code, playerToken: joined.data.playerToken });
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
  }, 60_000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crown & Square server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
