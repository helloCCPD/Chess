import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  Copy,
  Flag,
  Handshake,
  Link2,
  Palette,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  TIME_CONTROLS,
  type BoardCustomization,
  type ClientWsMessage,
  type MoveRecord,
  type PlayerColor,
  type PreferredColor,
  type PromotionPiece,
  type RoomRole,
  type RoomSnapshot,
  type ServerWsMessage,
  type TimeControlId,
} from './shared/chessTypes';
import {
  getCapturedPiecesAndMaterial,
  normalizeRoomCode,
} from './shared/chessLogic';
import {
  loadCustomization,
  loadPlayerName,
  loadRoomSession,
  loadVariantSession,
  saveCustomization,
  savePlayerName,
  saveRoomSession,
  saveVariantSession,
} from './utils/storage';
import { chessSound } from './utils/sound';
import { ChessBoard } from './components/ChessBoard';
import { PlayerBar } from './components/PlayerBar';
import { MoveListPanel } from './components/MoveListPanel';
import {
  AI_DIFFICULTIES,
  getAiDifficultyConfig,
  type AiDifficultyId,
} from './shared/stockfishUci';
import { StockfishWorkerEngine } from './utils/stockfishEngine';
import { BoardCustomizer } from './components/BoardCustomizer';
import { ChatPanel } from './components/ChatPanel';
import { LobbyScreen } from './components/LobbyScreen';
import { GameOverModal } from './components/GameOverModal';
import { VariantArena } from './components/variants/VariantArena';
import type {
  ChessVariantId,
  VariantClientWsMessage,
  VariantOpponentMode,
  VariantRoomRole,
  VariantRoomSnapshot,
  VariantServerWsMessage,
} from './variants/variantTypes';

type AppMode = 'lobby' | 'room' | 'local' | 'ai' | 'variant';

interface LocalGameState {
  chess: Chess;
  fen: string;
  moves: MoveRecord[];
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned';
  winner: PlayerColor | null;
  endReason: string | null;
}

function createInitialLocalGame(): LocalGameState {
  const chess = new Chess();
  return {
    chess,
    fen: chess.fen(),
    moves: [],
    status: 'playing',
    winner: null,
    endReason: null,
  };
}

export default function App() {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { autostart: false, roomCode: '' };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      autostart: params.get('autostart') === '1',
      roomCode: normalizeRoomCode(params.get('room') ?? ''),
    };
  }, []);

  const [mode, setMode] = useState<AppMode>(initialParams.autostart ? 'local' : 'lobby');
  const [customization, setCustomization] = useState<BoardCustomization>(() => loadCustomization());
  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());

  // WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<(ClientWsMessage | VariantClientWsMessage)[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomSnapshot | null>(null);
  const [roomRole, setRoomRole] = useState<RoomRole>('w');
  const [playerToken, setPlayerToken] = useState<string>(() => loadRoomSession()?.playerToken ?? '');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Local Pass-and-Play & AI shared board state
  const [localGame, setLocalGame] = useState<LocalGameState>(() => createInitialLocalGame());

  // Versus AI (Stockfish 16) state
  const [aiPlayerColor, setAiPlayerColor] = useState<PlayerColor>('w');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficultyId>('club');
  const [aiEngineState, setAiEngineState] = useState<'loading' | 'ready' | 'thinking' | 'error'>('loading');
  const [aiError, setAiError] = useState<string | null>(null);
  const aiEngineRef = useRef<StockfishWorkerEngine | null>(null);
  const aiRunIdRef = useRef(0);

  // UI state
  const [orientation, setOrientation] = useState<PlayerColor>('w');
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedFen, setCopiedFen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [gameOverDismissed, setGameOverDismissed] = useState(false);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [sidebarTab, setSidebarTab] = useState<'moves' | 'chat'>('moves');
  const [seenChatCount, setSeenChatCount] = useState(0);

  // Chess Variants mode state (completely separate from standard chess)
  const [activeVariantId, setActiveVariantId] = useState<ChessVariantId>('four_player');
  const [variantOpponentMode, setVariantOpponentMode] = useState<VariantOpponentMode>('online');
  const [variantHumanColor, setVariantHumanColor] = useState<PlayerColor>('w');
  const [variantRoom, setVariantRoom] = useState<VariantRoomSnapshot | null>(null);
  const [variantRole, setVariantRole] = useState<VariantRoomRole>('w');
  const [variantToken, setVariantToken] = useState<string>(
    () => loadVariantSession()?.playerToken ?? ''
  );
  const [variantError, setVariantError] = useState<string | null>(null);

  const prevPlyCountRef = useRef<number>(0);
  const prevStatusRef = useRef<string>('waiting');

  const updateCustomization = useCallback((next: BoardCustomization) => {
    setCustomization(next);
    saveCustomization(next);
  }, []);

  const handlePlayerNameChange = useCallback((name: string) => {
    setPlayerName(name);
    savePlayerName(name);
  }, []);

  const sendWs = useCallback((msg: ClientWsMessage | VariantClientWsMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      pendingQueueRef.current.push(msg);
    }
  }, []);

  // Connect & maintain WebSocket connection
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        // Flush any queued messages
        while (pendingQueueRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = pendingQueueRef.current.shift();
          if (item) ws.send(JSON.stringify(item));
        }

        // Auto-join from ?room=CODE if first load
        const urlRoom = new URLSearchParams(window.location.search).get('room');
        const storedSession = loadRoomSession();
        const storedVariantSession = loadVariantSession();
        if (urlRoom && !roomState && !variantRoom) {
          const clean = normalizeRoomCode(urlRoom);
          if (clean.length >= 4) {
            const matchingToken =
              storedSession?.code === clean
                ? storedSession.playerToken
                : storedVariantSession?.code === clean
                ? storedVariantSession.playerToken
                : undefined;
            ws.send(
              JSON.stringify({
                type: 'room:join',
                code: clean,
                playerName: loadPlayerName() || 'Guest',
                playerToken: matchingToken,
              } satisfies ClientWsMessage)
            );
          }
        }
      };

      ws.onmessage = (event) => {
        let msg: ServerWsMessage | VariantServerWsMessage;
        try {
          msg = JSON.parse(String(event.data)) as ServerWsMessage | VariantServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'room:joined') {
          setIsBusy(false);
          setLobbyError(null);
          setRoomError(null);
          setRoomState(msg.state);
          setRoomRole(msg.role);
          setPlayerToken(msg.playerToken);
          saveRoomSession({ code: msg.code, playerToken: msg.playerToken });
          setOrientation(msg.role === 'b' ? 'b' : 'w');
          setViewPly(null);
          setConfirmResign(false);
          setGameOverDismissed(false);
          setSidebarTab('moves');
          setSeenChatCount(msg.state.chat.length);
          setMode('room');
          prevPlyCountRef.current = msg.state.moves.length;
          prevStatusRef.current = msg.state.status;

          // Update URL query cleanly without reload
          const url = new URL(window.location.href);
          url.searchParams.set('room', msg.code);
          url.searchParams.delete('autostart');
          window.history.replaceState({}, '', url.toString());
        } else if (msg.type === 'room:state') {
          setRoomState(msg.state);
          setClockNow(Date.now());
          setRoomError(null);
          if (msg.state.status === 'playing' && prevStatusRef.current !== 'playing') {
            setGameOverDismissed(false);
            setConfirmResign(false);
            setViewPly(null);
          }
        } else if (msg.type === 'room:error') {
          setIsBusy(false);
          setLobbyError(msg.message);
          setRoomError(msg.message);
        } else if (msg.type === 'variant:joined') {
          setIsBusy(false);
          setLobbyError(null);
          setVariantError(null);
          setVariantRoom(msg.state);
          setVariantRole(msg.role);
          setVariantToken(msg.playerToken);
          saveVariantSession({ code: msg.code, playerToken: msg.playerToken });
          setActiveVariantId(msg.state.variant);
          setVariantOpponentMode('online');
          setVariantHumanColor(msg.role === 'b' ? 'b' : 'w');
          setShowCustomizer(false);
          setMode('variant');

          const url = new URL(window.location.href);
          url.searchParams.set('room', msg.code);
          url.searchParams.delete('autostart');
          window.history.replaceState({}, '', url.toString());
        } else if (msg.type === 'variant:state') {
          setVariantRoom(msg.state);
          setVariantError(null);
        } else if (msg.type === 'variant:error') {
          setIsBusy(false);
          setLobbyError(msg.message);
          setVariantError(msg.message);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByUnmount) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  // Reconnect into active room if socket drops and re-opens
  useEffect(() => {
    if (wsConnected && mode === 'room' && roomState?.code && playerToken) {
      sendWs({
        type: 'room:join',
        code: roomState.code,
        playerName: playerName || 'Player',
        playerToken,
      });
    } else if (
      wsConnected &&
      mode === 'variant' &&
      variantOpponentMode === 'online' &&
      variantRoom?.code &&
      variantToken
    ) {
      sendWs({
        type: 'variant:join',
        code: variantRoom.code,
        playerName: playerName || 'Player',
        playerToken: variantToken,
      });
    }
    // Only trigger when wsConnected flips back to true while in a room
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsConnected]);

  // Smooth local clock tick for timed games
  useEffect(() => {
    if (
      mode !== 'room' ||
      !roomState ||
      roomState.status !== 'playing' ||
      roomState.whiteTimeMs === null ||
      roomState.moves.length < 1
    ) {
      return;
    }
    const id = window.setInterval(() => setClockNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [mode, roomState?.status, roomState?.whiteTimeMs, roomState?.moves.length]);

  // Play sound effects on incoming/outgoing moves and game endings
  useEffect(() => {
    if (mode !== 'room' || !roomState) return;
    const movesLen = roomState.moves.length;
    if (movesLen > prevPlyCountRef.current) {
      const latest = roomState.moves[movesLen - 1];
      if (roomState.inCheck) {
        chessSound.playCheck(customization.soundEnabled);
      } else if (latest.san.startsWith('O-O')) {
        chessSound.playCastle(customization.soundEnabled);
      } else if (latest.captured) {
        chessSound.playCapture(customization.soundEnabled);
      } else {
        chessSound.playMove(customization.soundEnabled);
      }
      setViewPly(null);
    }
    if (
      prevStatusRef.current === 'playing' &&
      ['checkmate', 'stalemate', 'draw', 'resigned', 'timeout'].includes(roomState.status)
    ) {
      chessSound.playGameEnd(customization.soundEnabled);
      setGameOverDismissed(false);
    }
    prevPlyCountRef.current = movesLen;
    prevStatusRef.current = roomState.status;
  }, [mode, roomState, customization.soundEnabled]);

  // Clear unread chat count whenever the user views the Chat tab
  useEffect(() => {
    if (mode === 'room' && sidebarTab === 'chat' && roomState) {
      setSeenChatCount(roomState.chat.length);
    }
  }, [mode, sidebarTab, roomState?.chat.length]);

  // Sync document.body.dataset.state for testability
  const activeStatus = mode === 'lobby' ? 'lobby' : mode === 'room' ? roomState?.status ?? 'waiting' : localGame.status;
  const isGameOver = ['checkmate', 'stalemate', 'draw', 'resigned', 'timeout'].includes(activeStatus);

  useEffect(() => {
    if (mode === 'lobby') {
      document.body.dataset.state = 'title';
    } else if (isGameOver) {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [mode, isGameOver]);

  // Lobby actions
  const handleCreateRoom = (preferredColor: PreferredColor, timeControl: TimeControlId) => {
    setIsBusy(true);
    setLobbyError(null);
    sendWs({
      type: 'room:create',
      playerName: playerName.trim() || 'Player 1',
      preferredColor,
      timeControl,
      playerToken: playerToken || undefined,
    });
  };

  const handleJoinRoom = (code: string) => {
    setIsBusy(true);
    setLobbyError(null);
    const cleaned = normalizeRoomCode(code);
    const stored = loadRoomSession();
    const storedVar = loadVariantSession();
    sendWs({
      type: 'room:join',
      code: cleaned,
      playerName: playerName.trim() || 'Guest',
      playerToken:
        stored?.code === cleaned
          ? stored.playerToken
          : storedVar?.code === cleaned
          ? storedVar.playerToken
          : playerToken || undefined,
    });
  };

  const handleStartLocal = () => {
    setLocalGame(createInitialLocalGame());
    setOrientation('w');
    setViewPly(null);
    setGameOverDismissed(false);
    setConfirmResign(false);
    setMode('local');
  };

  const handleStartAi = (preferredColor: PreferredColor, difficulty: AiDifficultyId) => {
    const resolvedColor: PlayerColor =
      preferredColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : preferredColor;
    aiRunIdRef.current += 1;
    aiEngineRef.current?.cancelSearch();
    setAiPlayerColor(resolvedColor);
    setAiDifficulty(difficulty);
    setAiError(null);
    setLocalGame(createInitialLocalGame());
    setOrientation(resolvedColor);
    setViewPly(null);
    setGameOverDismissed(false);
    setConfirmResign(false);
    setMode('ai');
  };

  const handleStartVariant = (
    variantId: ChessVariantId,
    opponentMode: VariantOpponentMode,
    preferredColor: PreferredColor
  ) => {
    if (opponentMode === 'online') {
      setIsBusy(true);
      setLobbyError(null);
      setVariantError(null);
      sendWs({
        type: 'variant:create',
        variant: variantId,
        playerName: playerName.trim() || 'Player 1',
        preferredColor,
        playerToken: variantToken || undefined,
      });
      return;
    }

    const resolvedColor: PlayerColor =
      preferredColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : preferredColor;
    setVariantRoom(null);
    setVariantError(null);
    setActiveVariantId(variantId);
    setVariantOpponentMode(opponentMode);
    setVariantHumanColor(resolvedColor);
    setShowCustomizer(false);
    setMode('variant');
  };

  const handleLeaveToLobby = () => {
    if (mode === 'room' && roomState) {
      sendWs({ type: 'room:leave', code: roomState.code });
    }
    if (mode === 'variant' && variantOpponentMode === 'online' && variantRoom) {
      sendWs({ type: 'variant:leave', code: variantRoom.code });
    }
    if (mode === 'ai') {
      aiRunIdRef.current += 1;
      aiEngineRef.current?.terminate();
      aiEngineRef.current = null;
    }
    saveRoomSession(null);
    saveVariantSession(null);
    setRoomState(null);
    setRoomError(null);
    setVariantRoom(null);
    setVariantError(null);
    setLobbyError(null);
    setAiError(null);
    setViewPly(null);
    setConfirmResign(false);
    setGameOverDismissed(false);
    setSidebarTab('moves');
    setSeenChatCount(0);
    setMode('lobby');
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('autostart');
    window.history.replaceState({}, '', url.toString());
  };

  const applyLocalOrAiMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      setLocalGame((prev) => {
        if (prev.status !== 'playing') return prev;
        const nextChess = new Chess(prev.chess.fen());
        try {
          const res = nextChess.move({ from, to, promotion });
          if (!res) return prev;

          if (nextChess.inCheck()) {
            chessSound.playCheck(customization.soundEnabled);
          } else if (res.san.startsWith('O-O')) {
            chessSound.playCastle(customization.soundEnabled);
          } else if (res.captured) {
            chessSound.playCapture(customization.soundEnabled);
          } else {
            chessSound.playMove(customization.soundEnabled);
          }

          let status: LocalGameState['status'] = 'playing';
          let winner: PlayerColor | null = null;
          let endReason: string | null = null;

          if (nextChess.isCheckmate()) {
            status = 'checkmate';
            winner = res.color as PlayerColor;
            endReason = winner === 'w' ? 'White won by checkmate' : 'Black won by checkmate';
            chessSound.playGameEnd(customization.soundEnabled);
          } else if (nextChess.isStalemate()) {
            status = 'stalemate';
            endReason = 'Draw by stalemate';
            chessSound.playGameEnd(customization.soundEnabled);
          } else if (nextChess.isDraw()) {
            status = 'draw';
            endReason = 'Game drawn';
            chessSound.playGameEnd(customization.soundEnabled);
          }

          return {
            chess: nextChess,
            fen: nextChess.fen(),
            moves: [
              ...prev.moves,
              {
                ply: prev.moves.length + 1,
                san: res.san,
                from: res.from,
                to: res.to,
                color: res.color as PlayerColor,
                fen: nextChess.fen(),
                captured: res.captured as MoveRecord['captured'],
                promotion: res.promotion as PromotionPiece | undefined,
              },
            ],
            status,
            winner,
            endReason,
          };
        } catch {
          return prev;
        }
      });
      setGameOverDismissed(false);
    },
    [customization.soundEnabled]
  );

  // Stockfish 16 Web Worker lifecycle & AI turn execution
  useEffect(() => {
    if (mode !== 'ai') return;
    let cancelled = false;

    const ensureEngine = async () => {
      if (!aiEngineRef.current) {
        aiEngineRef.current = new StockfishWorkerEngine();
      }
      setAiEngineState('loading');
      setAiError(null);
      try {
        await aiEngineRef.current.newGame(aiDifficulty);
        if (!cancelled) {
          setAiEngineState('ready');
        }
      } catch (err) {
        if (!cancelled) {
          setAiEngineState('error');
          setAiError(
            err instanceof Error
              ? err.message
              : 'Unable to load Stockfish 16 from jsDelivr CDN.'
          );
        }
      }
    };

    ensureEngine();

    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    return () => {
      aiEngineRef.current?.terminate();
      aiEngineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mode !== 'ai') return;
    if (localGame.status !== 'playing') return;

    const turn = localGame.chess.turn() as PlayerColor;
    if (turn === aiPlayerColor) return;

    let cancelled = false;
    const runId = aiRunIdRef.current;

    const thinkAndMove = async () => {
      if (!aiEngineRef.current) {
        aiEngineRef.current = new StockfishWorkerEngine();
      }
      setAiEngineState((prev) => (prev === 'loading' ? 'loading' : 'thinking'));
      setAiError(null);

      try {
        await aiEngineRef.current.init();
        if (cancelled || runId !== aiRunIdRef.current) return;
        setAiEngineState('thinking');

        const startAt = performance.now();
        const best = await aiEngineRef.current.findBestMove(localGame.fen, aiDifficulty);
        if (cancelled || runId !== aiRunIdRef.current) return;

        // Ensure brief natural cadence (~280ms minimum) so moves feel readable
        const elapsed = performance.now() - startAt;
        if (elapsed < 280) {
          await new Promise((r) => window.setTimeout(r, 280 - elapsed));
        }
        if (cancelled || runId !== aiRunIdRef.current) return;

        setAiEngineState('ready');
        if (best) {
          applyLocalOrAiMove(best.from, best.to, best.promotion);
        }
      } catch (err) {
        if (cancelled || runId !== aiRunIdRef.current) return;
        if (err instanceof Error && err.message === 'cancelled') return;
        setAiEngineState('error');
        setAiError(
          err instanceof Error
            ? err.message
            : 'Stockfish failed to compute a move.'
        );
      }
    };

    thinkAndMove();

    return () => {
      cancelled = true;
    };
  }, [mode, localGame.fen, localGame.status, aiPlayerColor, aiDifficulty, applyLocalOrAiMove]);

  // Board Move Handler (routes to WS server or Local chess.js)
  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      if (viewPly !== null) {
        setViewPly(null);
        return;
      }

      if (mode === 'room' && roomState) {
        sendWs({
          type: 'room:move',
          code: roomState.code,
          from,
          to,
          promotion,
        });
        return;
      }

      if (mode === 'local' && localGame.status === 'playing') {
        applyLocalOrAiMove(from, to, promotion);
        return;
      }

      if (mode === 'ai' && localGame.status === 'playing') {
        if ((localGame.chess.turn() as PlayerColor) !== aiPlayerColor) return;
        applyLocalOrAiMove(from, to, promotion);
      }
    },
    [mode, roomState, localGame, viewPly, sendWs, aiPlayerColor, applyLocalOrAiMove]
  );

  // Derived active view properties
  const activeMoves = mode === 'room' ? roomState?.moves ?? [] : localGame.moves;
  const liveFen =
    mode === 'room'
      ? roomState?.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
      : localGame.fen;

  const displayedFen = useMemo(() => {
    if (viewPly === null) return liveFen;
    if (viewPly === 0) return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    return activeMoves[viewPly - 1]?.fen ?? liveFen;
  }, [viewPly, liveFen, activeMoves]);

  const displayedLastMove = useMemo(() => {
    const idx = viewPly === null ? activeMoves.length - 1 : viewPly - 1;
    if (idx < 0 || !activeMoves[idx]) return null;
    return { from: activeMoves[idx].from, to: activeMoves[idx].to };
  }, [viewPly, activeMoves]);

  const displayedInCheck = useMemo(() => {
    if (viewPly !== null) {
      try {
        return new Chess(displayedFen).inCheck();
      } catch {
        return false;
      }
    }
    return mode === 'room' ? Boolean(roomState?.inCheck) : localGame.chess.inCheck();
  }, [viewPly, displayedFen, mode, roomState?.inCheck, localGame.chess]);

  const material = useMemo(() => getCapturedPiecesAndMaterial(displayedFen), [displayedFen]);

  // Live interpolated clocks for timed WebSocket games
  const { whiteDisplayTimeMs, blackDisplayTimeMs } = useMemo(() => {
    if (mode !== 'room' || !roomState || roomState.whiteTimeMs === null || roomState.blackTimeMs === null) {
      return { whiteDisplayTimeMs: null, blackDisplayTimeMs: null };
    }
    let wMs = roomState.whiteTimeMs;
    let bMs = roomState.blackTimeMs;
    if (
      roomState.status === 'playing' &&
      roomState.moves.length >= 1 &&
      roomState.lastTickAt !== null
    ) {
      const elapsed = Math.max(0, clockNow - roomState.lastTickAt);
      if (roomState.turn === 'w') {
        wMs = Math.max(0, wMs - elapsed);
      } else {
        bMs = Math.max(0, bMs - elapsed);
      }
    }
    return { whiteDisplayTimeMs: wMs, blackDisplayTimeMs: bMs };
  }, [mode, roomState, clockNow]);

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Clipboard fallback ignored in restricted contexts
    }
  };

  if (mode === 'lobby') {
    return (
      <>
        <LobbyScreen
          initialTab={initialParams.roomCode ? 'join' : 'create'}
          initialRoomCode={initialParams.roomCode}
          playerName={playerName}
          onPlayerNameChange={handlePlayerNameChange}
          customization={customization}
          onQuickThemeChange={(themeId) =>
            updateCustomization({ ...customization, themeId })
          }
          onOpenCustomizer={() => setShowCustomizer(true)}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onStartAi={handleStartAi}
          onStartVariant={handleStartVariant}
          onStartLocal={handleStartLocal}
          wsConnected={wsConnected}
          errorMessage={lobbyError}
          isBusy={isBusy}
        />

        {showCustomizer && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Board customization"
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md max-h-[90vh] overflow-y-auto">
              <BoardCustomizer
                customization={customization}
                onChange={updateCustomization}
                onClose={() => setShowCustomizer(false)}
              />
            </div>
          </div>
        )}
      </>
    );
  }

  if (mode === 'variant') {
    return (
      <VariantArena
        variantId={activeVariantId}
        opponentMode={variantOpponentMode}
        humanColor2P={variantHumanColor}
        playerName={playerName}
        customization={customization}
        onlineRoom={variantRoom}
        onlineRole={variantRole}
        wsConnected={wsConnected}
        onlineError={variantError}
        onSendVariantWs={sendWs}
        onToggleSound={() =>
          updateCustomization({
            ...customization,
            soundEnabled: !customization.soundEnabled,
          })
        }
        onLeaveToLobby={handleLeaveToLobby}
      />
    );
  }

  // Active Game Arena (Room or Local)
  const isReviewingHistory = viewPly !== null && viewPly < activeMoves.length;
  const currentTurn: PlayerColor =
    mode === 'room' ? roomState?.turn ?? 'w' : (localGame.chess.turn() as PlayerColor);
  const canMoveNow =
    !isReviewingHistory &&
    (mode === 'local'
      ? localGame.status === 'playing'
      : mode === 'ai'
      ? localGame.status === 'playing' && currentTurn === aiPlayerColor
      : roomState?.status === 'playing' && roomRole !== 'spectator');

  const allowedMoveColor: PlayerColor | 'both' | null = !canMoveNow
    ? null
    : mode === 'local'
    ? 'both'
    : mode === 'ai'
    ? aiPlayerColor
    : roomRole === 'spectator'
    ? null
    : roomRole;

  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation;

  const aiDiffConfig = getAiDifficultyConfig(aiDifficulty);

  const getPlayerProps = (color: PlayerColor) => {
    if (mode === 'local') {
      return {
        name: color === 'w' ? 'White Player' : 'Black Player',
        isSelf: false,
        connected: true,
        isWaitingSeat: false,
        timeMs: null,
      };
    }
    if (mode === 'ai') {
      const isHuman = color === aiPlayerColor;
      return {
        name: isHuman
          ? playerName.trim() || 'You'
          : `Stockfish 16 · ${aiDiffConfig.label}${aiEngineState === 'thinking' ? ' (Thinking…)' : ''}`,
        isSelf: isHuman,
        connected: isHuman ? true : aiEngineState !== 'error',
        isWaitingSeat: false,
        timeMs: null,
      };
    }
    const seat = color === 'w' ? roomState?.white : roomState?.black;
    return {
      name: seat?.name ?? 'Waiting…',
      isSelf: roomRole === color,
      connected: Boolean(seat?.connected),
      isWaitingSeat: !seat,
      timeMs: color === 'w' ? whiteDisplayTimeMs : blackDisplayTimeMs,
    };
  };

  const topSeat = getPlayerProps(topColor);
  const bottomSeat = getPlayerProps(bottomColor);
  const timeControlLabel =
    mode === 'room'
      ? TIME_CONTROLS.find((t) => t.id === roomState?.timeControl)?.label ?? 'Untimed'
      : mode === 'ai'
      ? `Stockfish 16 · ${aiDiffConfig.label}`
      : 'Local Board';

  const inviteUrl =
    typeof window !== 'undefined' && roomState
      ? `${window.location.origin}/?room=${roomState.code}`
      : '';

  const incomingDrawOffer =
    mode === 'room' &&
    roomState?.status === 'playing' &&
    roomRole !== 'spectator' &&
    roomState?.drawOfferFrom &&
    roomState.drawOfferFrom !== roomRole;

  return (
    <div className="min-h-screen w-full bg-[#302E2B] text-[#F1F0ED] flex flex-col">
      {/* Compact Perimeter Arena Shell */}
      <main className="flex-1 w-full max-w-[1260px] mx-auto px-3 sm:px-6 py-4 flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-5 lg:gap-7">
        {/* Left/Center: Player Bars + Chess.com Board */}
        <section
          aria-label="Chess board arena"
          className="w-full max-w-[min(92vw,620px)] flex flex-col justify-center"
        >
          <PlayerBar
            color={topColor}
            name={topSeat.name}
            isSelf={topSeat.isSelf}
            connected={topSeat.connected}
            isWaitingSeat={topSeat.isWaitingSeat}
            isTurn={activeStatus === 'playing' && currentTurn === topColor}
            capturedPieces={topColor === 'w' ? material.capturedByWhite : material.capturedByBlack}
            materialAdvantage={
              topColor === 'w' ? material.whiteAdvantage : -material.whiteAdvantage
            }
            timeMs={topSeat.timeMs}
            pieceStyle={customization.pieceStyle}
          />

          <ChessBoard
            fen={displayedFen}
            orientation={orientation}
            canInteract={canMoveNow}
            allowedColor={allowedMoveColor}
            lastMove={displayedLastMove}
            inCheck={displayedInCheck}
            customization={customization}
            onMove={handleBoardMove}
          />

          <PlayerBar
            color={bottomColor}
            name={bottomSeat.name}
            isSelf={bottomSeat.isSelf}
            connected={bottomSeat.connected}
            isWaitingSeat={bottomSeat.isWaitingSeat}
            isTurn={activeStatus === 'playing' && currentTurn === bottomColor}
            capturedPieces={
              bottomColor === 'w' ? material.capturedByWhite : material.capturedByBlack
            }
            materialAdvantage={
              bottomColor === 'w' ? material.whiteAdvantage : -material.whiteAdvantage
            }
            timeMs={bottomSeat.timeMs}
            pieceStyle={customization.pieceStyle}
          />
        </section>

        {/* Right: Unified Match & Customization Sidebar */}
        <aside
          aria-label="Match panel"
          className="w-full max-w-[min(92vw,620px)] lg:w-[390px] bg-[#262421] border border-white/10 rounded-lg flex flex-col overflow-hidden shadow-xl lg:max-h-[760px]"
        >
          {/* Top Bar of Match Panel */}
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#211F1C]">
            <button
              type="button"
              onClick={handleLeaveToLobby}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8C5C0] hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Lobby
            </button>

            <div className="text-xs text-[#A3A09B] whitespace-nowrap truncate">
              {mode === 'room' ? (
                <>
                  <span>{timeControlLabel}</span>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {roomRole === 'spectator'
                      ? 'Spectating'
                      : roomRole === 'w'
                      ? 'Playing White'
                      : 'Playing Black'}
                  </span>
                </>
              ) : mode === 'ai' ? (
                <span>
                  vs Stockfish 16 · {aiPlayerColor === 'w' ? 'White' : 'Black'}
                </span>
              ) : (
                <span>Local Pass &amp; Play</span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Flip board"
                title="Flip board"
                onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                className="p-1.5 rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 transition-colors"
              >
                <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={customization.soundEnabled ? 'Mute sound' : 'Enable sound'}
                title={customization.soundEnabled ? 'Mute sound' : 'Enable sound'}
                onClick={() =>
                  updateCustomization({
                    ...customization,
                    soundEnabled: !customization.soundEnabled,
                  })
                }
                className="p-1.5 rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 transition-colors"
              >
                {customization.soundEnabled ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                aria-label="Customize board"
                aria-pressed={showCustomizer}
                onClick={() => setShowCustomizer((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                  showCustomizer
                    ? 'bg-[#81B64C] text-[#141A0E]'
                    : 'bg-[#36332E] text-[#EAE7E1] hover:bg-[#44403A]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                Theme
              </button>
            </div>
          </div>

          {/* Room Code Invite Banner (WebSocket Rooms) */}
          {mode === 'room' && roomState && (
            <div className="px-4 py-3 border-b border-white/10 bg-[#2C2925]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#A3A09B]">
                    Room Code
                    {roomState.spectatorCount > 0 && (
                      <span className="ml-1.5 tabular-nums">
                        · {roomState.spectatorCount} watching
                      </span>
                    )}
                  </div>
                  <div
                    data-testid="room-code-display"
                    className="font-mono text-xl font-bold tracking-[0.16em] text-white mt-0.5"
                  >
                    {roomState.code}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(roomState.code, () => {
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1800);
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#3A3631] hover:bg-[#49443E] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    {copiedCode ? (
                      <Check className="w-3.5 h-3.5 text-[#81B64C]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {copiedCode ? 'Copied' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(inviteUrl, () => {
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 1800);
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[#3A3631] hover:bg-[#49443E] text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-[#81B64C]" aria-hidden="true" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {copiedLink ? 'Copied' : 'Invite'}
                  </button>
                </div>
              </div>

              {roomState.status === 'waiting' && (
                <p className="text-xs text-[#D6C378] mt-2">
                  Share this code with your opponent to begin the match.
                </p>
              )}
              {!wsConnected && (
                <p className="text-xs text-[#F27474] mt-1.5">
                  Reconnecting to game server…
                </p>
              )}
              {roomError && (
                <p role="alert" className="text-xs text-[#F27474] mt-1.5">
                  {roomError}
                </p>
              )}
            </div>
          )}

          {/* Versus AI Status & Difficulty Bar */}
          {mode === 'ai' && (
            <div className="px-4 py-3 border-b border-white/10 bg-[#2C2925] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#A3A09B]">
                    Stockfish 16 WASM
                  </div>
                  <div className="text-xs font-semibold text-white mt-0.5 flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        aiEngineState === 'error'
                          ? 'bg-[#E03E3E]'
                          : aiEngineState === 'thinking' || aiEngineState === 'loading'
                          ? 'bg-[#D99B26]'
                          : 'bg-[#81B64C]'
                      }`}
                    />
                    <span>
                      {aiEngineState === 'loading'
                        ? 'Loading engine from jsDelivr…'
                        : aiEngineState === 'thinking'
                        ? 'Stockfish is thinking…'
                        : aiEngineState === 'error'
                        ? 'Engine error'
                        : currentTurn === aiPlayerColor && localGame.status === 'playing'
                        ? 'Your turn'
                        : localGame.status === 'playing'
                        ? 'Ready'
                        : 'Game complete'}
                    </span>
                  </div>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-[#C8C5C0] shrink-0">
                  <span className="sr-only">Stockfish difficulty</span>
                  <select
                    aria-label="Stockfish difficulty"
                    value={aiDifficulty}
                    onChange={(e) => {
                      const nextDiff = e.target.value as AiDifficultyId;
                      setAiDifficulty(nextDiff);
                      aiEngineRef.current?.setDifficulty(nextDiff).catch(() => {});
                    }}
                    className="px-2 py-1 rounded-[4px] bg-[#1B1917] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#81B64C]"
                  >
                    {AI_DIFFICULTIES.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label} ({d.eloHint})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {aiError && (
                <p role="alert" className="text-xs text-[#F27474]">
                  {aiError}
                </p>
              )}
            </div>
          )}

          {/* Live Board Customizer OR Move History */}
          {showCustomizer ? (
            <div className="flex-1 overflow-y-auto">
              <BoardCustomizer
                customization={customization}
                onChange={updateCustomization}
                onClose={() => setShowCustomizer(false)}
                embedded
              />
            </div>
          ) : (
            <>
              {/* Incoming Draw Offer */}
              {incomingDrawOffer && (
                <div className="px-4 py-2.5 bg-[#38352E] border-b border-white/10 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    Opponent offers a draw
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        roomState &&
                        sendWs({ type: 'room:draw_respond', code: roomState.code, accept: true })
                      }
                      className="px-2.5 py-1 rounded bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] text-xs font-bold whitespace-nowrap"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        roomState &&
                        sendWs({ type: 'room:draw_respond', code: roomState.code, accept: false })
                      }
                      className="px-2.5 py-1 rounded bg-[#262421] hover:bg-[#3A3631] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              {/* Room Panel Tabs: Moves vs Chat */}
              {mode === 'room' && (
                <div
                  role="tablist"
                  aria-label="Match sidebar view"
                  className="grid grid-cols-2 border-b border-white/10 bg-[#211F1C]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarTab === 'moves'}
                    onClick={() => setSidebarTab('moves')}
                    className={`py-2 px-3 text-xs font-semibold transition-colors whitespace-nowrap border-b-2 ${
                      sidebarTab === 'moves'
                        ? 'border-[#81B64C] text-white bg-[#262421]'
                        : 'border-transparent text-[#9E9B97] hover:text-white'
                    }`}
                  >
                    Moves
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={sidebarTab === 'chat'}
                    onClick={() => {
                      setSidebarTab('chat');
                      if (roomState) setSeenChatCount(roomState.chat.length);
                    }}
                    className={`py-2 px-3 text-xs font-semibold transition-colors whitespace-nowrap border-b-2 ${
                      sidebarTab === 'chat'
                        ? 'border-[#81B64C] text-white bg-[#262421]'
                        : 'border-transparent text-[#9E9B97] hover:text-white'
                    }`}
                  >
                    {roomState && roomState.chat.length > seenChatCount
                      ? `Chat · ${roomState.chat.length - seenChatCount}`
                      : 'Chat'}
                  </button>
                </div>
              )}

              {mode === 'room' && sidebarTab === 'chat' ? (
                <ChatPanel
                  messages={roomState?.chat ?? []}
                  role={roomRole}
                  onSend={(text) => {
                    if (!roomState) return;
                    const clientMsgId =
                      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                        ? crypto.randomUUID()
                        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                    sendWs({
                      type: 'room:chat',
                      code: roomState.code,
                      text,
                      clientMsgId,
                    });
                  }}
                />
              ) : (
                <>
                  {/* History Review Alert */}
                  {isReviewingHistory && (
                    <div className="px-4 py-2 bg-[#36332D] border-b border-white/10 flex items-center justify-between gap-2">
                      <span className="text-xs text-[#D6C378]">
                        Viewing move {viewPly} of {activeMoves.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewPly(null)}
                        className="text-xs font-semibold text-white underline hover:text-[#81B64C] whitespace-nowrap"
                      >
                        Return to Live
                      </button>
                    </div>
                  )}

                  <MoveListPanel
                    moves={activeMoves}
                    viewPly={viewPly}
                    onSelectPly={setViewPly}
                    onCopyFen={() =>
                      copyText(displayedFen, () => {
                        setCopiedFen(true);
                        setTimeout(() => setCopiedFen(false), 1600);
                      })
                    }
                    copiedFen={copiedFen}
                  />
                </>
              )}

              {/* Bottom Action Bar */}
              <div className="p-3 border-t border-white/10 bg-[#211F1C] flex items-center justify-between gap-2">
                {mode === 'local' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalGame(createInitialLocalGame());
                        setViewPly(null);
                        setGameOverDismissed(false);
                      }}
                      className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Reset Board
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
                      className="py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                      Flip
                    </button>
                  </>
                ) : mode === 'ai' ? (
                  localGame.status === 'playing' ? (
                    <>
                      <button
                        type="button"
                        disabled={
                          aiEngineState === 'thinking' ||
                          localGame.moves.length < (aiPlayerColor === 'w' ? 2 : 3)
                        }
                        onClick={() => {
                          aiRunIdRef.current += 1;
                          aiEngineRef.current?.cancelSearch();
                          const targetMoves = localGame.moves.slice(0, -2);
                          const rebuilt = new Chess();
                          for (const m of targetMoves) {
                            rebuilt.move({ from: m.from, to: m.to, promotion: m.promotion });
                          }
                          setLocalGame({
                            chess: rebuilt,
                            fen: rebuilt.fen(),
                            moves: targetMoves,
                            status: 'playing',
                            winner: null,
                            endReason: null,
                          });
                          setViewPly(null);
                          setConfirmResign(false);
                        }}
                        className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] disabled:opacity-40 text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Take Back
                      </button>

                      {!confirmResign ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResign(true)}
                          className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#5E2E2B] text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          Resign
                        </button>
                      ) : (
                        <div className="flex-1 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              aiRunIdRef.current += 1;
                              aiEngineRef.current?.cancelSearch();
                              setLocalGame((prev) => ({
                                ...prev,
                                status: 'resigned',
                                winner: aiPlayerColor === 'w' ? 'b' : 'w',
                                endReason:
                                  aiPlayerColor === 'w' ? 'White resigned' : 'Black resigned',
                              }));
                              chessSound.playGameEnd(customization.soundEnabled);
                              setConfirmResign(false);
                              setGameOverDismissed(false);
                            }}
                            className="flex-1 py-2 px-2 rounded-[5px] bg-[#B33430] hover:bg-[#C93C38] text-xs font-bold text-white whitespace-nowrap"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResign(false)}
                            className="py-2 px-2 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleStartAi(aiPlayerColor, aiDifficulty)}
                      className="w-full py-2 px-4 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Play Again
                    </button>
                  )
                ) : roomRole === 'spectator' ? (
                  <div className="w-full text-center text-xs text-[#9E9B97] py-1">
                    Spectating live match
                  </div>
                ) : roomState?.status === 'playing' ? (
                  <>
                    <button
                      type="button"
                      disabled={roomState.drawOfferFrom === roomRole}
                      onClick={() =>
                        sendWs({ type: 'room:draw_offer', code: roomState.code })
                      }
                      className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] disabled:opacity-50 text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                      {roomState.drawOfferFrom === roomRole ? 'Draw Offered' : 'Offer Draw'}
                    </button>

                    {!confirmResign ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResign(true)}
                        className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#5E2E2B] text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        Resign
                      </button>
                    ) : (
                      <div className="flex-1 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            sendWs({ type: 'room:resign', code: roomState.code });
                            setConfirmResign(false);
                          }}
                          className="flex-1 py-2 px-2 rounded-[5px] bg-[#B33430] hover:bg-[#C93C38] text-xs font-bold text-white whitespace-nowrap"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResign(false)}
                          className="py-2 px-2 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </>
                ) : isGameOver && roomState ? (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'room:rematch', code: roomState.code })}
                    className="w-full py-2 px-4 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Request Rematch
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleLeaveToLobby}
                    className="w-full py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#EAE7E1] whitespace-nowrap"
                  >
                    Cancel Room
                  </button>
                )}
              </div>
            </>
          )}
        </aside>
      </main>

      {/* Game Over Modal */}
      {isGameOver && !gameOverDismissed && (
        <GameOverModal
          status={mode === 'room' ? roomState!.status : localGame.status}
          winner={mode === 'room' ? roomState!.winner : localGame.winner}
          endReason={mode === 'room' ? roomState!.endReason : localGame.endReason}
          moveCount={activeMoves.length}
          isLocalMode={mode === 'local' || mode === 'ai'}
          role={roomRole}
          rematchVotes={
            mode === 'room' && roomState
              ? roomState.rematchVotes
              : { w: false, b: false }
          }
          onRematch={() => {
            if (mode === 'local') {
              setLocalGame(createInitialLocalGame());
              setViewPly(null);
              setGameOverDismissed(false);
            } else if (mode === 'ai') {
              handleStartAi(aiPlayerColor, aiDifficulty);
            } else if (roomState) {
              sendWs({ type: 'room:rematch', code: roomState.code });
            }
          }}
          onDismiss={() => setGameOverDismissed(true)}
          onLeaveToLobby={handleLeaveToLobby}
        />
      )}
    </div>
  );
}
