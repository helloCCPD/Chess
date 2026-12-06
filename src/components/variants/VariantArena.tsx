import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Bot,
  Check,
  Copy,
  Flag,
  Flame,
  Link2,
  RotateCcw,
  Send,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { BoardCustomization, PlayerColor } from '../../shared/chessTypes';
import { hexContrastColor, resolveBoardColors } from '../../shared/chessLogic';
import { chessSound } from '../../utils/sound';
import { ChessPieceSvg } from '../ChessPieceSvg';
import { VariantIconSvg } from './VariantIcons';
import { FourPlayerPieceSvg } from './VariantPieces';
import {
  FOUR_PLAYER_META,
  FOUR_PLAYER_ORDER,
  VARIANT_CATALOG,
  isFourPlayerVariant,
  type ChessVariantId,
  type Coord,
  type FourPlayerMove,
  type FourPlayerSeatColor,
  type FourPlayerVariantState,
  type PocketPieceType,
  type TwoPlayerMove,
  type TwoPlayerPromoPiece,
  type TwoPlayerVariantState,
  type VariantClientWsMessage,
  type VariantOpponentMode,
  type VariantRoomRole,
  type VariantRoomSnapshot,
} from '../../variants/variantTypes';
import {
  applyTwoPlayerVariantMove,
  castSpellInPlace,
  createInitialTwoPlayerVariantState,
  getFogVisibleSquares,
  getLegalTwoPlayerMoves,
  isInCheck,
  isSquareFrozen,
} from '../../variants/twoPlayerVariants';
import {
  applyFourPlayerMove,
  createInitialFourPlayerState,
  getLegalFourPlayerMoves,
  isFourPlayerKingInCheck,
  isValidFourPlayerSquare,
} from '../../variants/fourPlayerVariants';
import {
  chooseFourPlayerVariantBotMove,
  chooseTwoPlayerVariantBotMove,
} from '../../variants/variantAi';

interface VariantArenaProps {
  variantId: ChessVariantId;
  opponentMode: VariantOpponentMode;
  humanColor2P: PlayerColor;
  playerName: string;
  customization: BoardCustomization;
  onlineRoom?: VariantRoomSnapshot | null;
  onlineRole?: VariantRoomRole;
  wsConnected?: boolean;
  onlineError?: string | null;
  onSendVariantWs?: (msg: VariantClientWsMessage) => void;
  onToggleSound: () => void;
  onLeaveToLobby: () => void;
}

const POCKET_ORDER: PocketPieceType[] = ['q', 'r', 'b', 'n', 'p'];

function formatChatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function VariantArena({
  variantId,
  opponentMode,
  humanColor2P,
  playerName,
  customization,
  onlineRoom = null,
  onlineRole = 'w',
  wsConnected = true,
  onlineError = null,
  onSendVariantWs,
  onToggleSound,
  onLeaveToLobby,
}: VariantArenaProps) {
  const variantInfo = useMemo(
    () => VARIANT_CATALOG.find((v) => v.id === variantId) ?? VARIANT_CATALOG[0],
    [variantId]
  );
  const isOnline = opponentMode === 'online';
  const is4P = isFourPlayerVariant(variantId);
  const palette = useMemo(() => resolveBoardColors(customization), [customization]);

  // 2-Player state (local/bot fallback)
  const [state2P, setState2P] = useState<TwoPlayerVariantState>(() =>
    is4P ? createInitialTwoPlayerVariantState('atomic') : createInitialTwoPlayerVariantState(variantId)
  );
  const [orientation2P, setOrientation2P] = useState<PlayerColor>(
    isOnline ? (onlineRole === 'b' ? 'b' : 'w') : humanColor2P
  );
  const [selected2P, setSelected2P] = useState<Coord | null>(null);
  const [selectedDrop, setSelectedDrop] = useState<PocketPieceType | null>(null);
  const [spellTargetMode, setSpellTargetMode] = useState<'freeze' | null>(null);
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);
  const [spellError, setSpellError] = useState<string | null>(null);
  const [pendingPromo2P, setPendingPromo2P] = useState<{
    from: Coord;
    to: Coord;
    options: TwoPlayerMove[];
  } | null>(null);
  const [fogReadyTurn, setFogReadyTurn] = useState<PlayerColor | null>(
    variantId === 'fog_of_war' && opponentMode === 'pass_and_play' ? 'w' : null
  );

  // 4-Player state (local/bot fallback)
  const [state4P, setState4P] = useState<FourPlayerVariantState>(() =>
    is4P ? createInitialFourPlayerState(variantId) : createInitialFourPlayerState('four_player')
  );
  const [selected4P, setSelected4P] = useState<Coord | null>(null);

  // Online room UI state
  const [sidebarTab, setSidebarTab] = useState<'moves' | 'chat'>('moves');
  const [seenChatCount, setSeenChatCount] = useState(0);
  const [chatDraft, setChatDraft] = useState('');
  const [confirmResign, setConfirmResign] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  const botTimerRef = useRef<number | null>(null);

  // Authoritative active state (server snapshot in online mode, local state otherwise)
  const activeState2P: TwoPlayerVariantState =
    isOnline && onlineRoom?.state2P ? onlineRoom.state2P : state2P;
  const activeState4P: FourPlayerVariantState =
    isOnline && onlineRoom?.state4P ? onlineRoom.state4P : state4P;

  const prevOnlineMovesLenRef = useRef<number>(
    is4P ? activeState4P.moves.length : activeState2P.moves.length
  );
  const prevOnlineStatusRef = useRef<string>(onlineRoom?.roomStatus ?? 'waiting');

  const resetMatch = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    if (isFourPlayerVariant(variantId)) {
      setState4P(createInitialFourPlayerState(variantId));
      setSelected4P(null);
    } else {
      setState2P(createInitialTwoPlayerVariantState(variantId));
      setOrientation2P(
        opponentMode === 'online'
          ? onlineRole === 'b'
            ? 'b'
            : 'w'
          : opponentMode === 'bot'
          ? humanColor2P
          : 'w'
      );
      setSelected2P(null);
      setSelectedDrop(null);
      setSpellTargetMode(null);
      setSpellError(null);
      setPendingPromo2P(null);
      setFogReadyTurn(variantId === 'fog_of_war' && opponentMode === 'pass_and_play' ? 'w' : null);
    }
    setConfirmResign(false);
  }, [variantId, opponentMode, humanColor2P, onlineRole]);

  // Reset whenever variant or mode changes (skip overwriting local reset if online)
  useEffect(() => {
    resetMatch();
  }, [resetMatch]);

  // Sync 2P board orientation when online role swaps (e.g. 2P rematch color swap)
  useEffect(() => {
    if (isOnline && !is4P && (onlineRole === 'w' || onlineRole === 'b')) {
      setOrientation2P(onlineRole);
    }
  }, [isOnline, is4P, onlineRole]);

  // Clear unread chat count when viewing chat tab & auto-scroll chat list
  useEffect(() => {
    if (isOnline && sidebarTab === 'chat' && onlineRoom) {
      setSeenChatCount(onlineRoom.chat.length);
      if (chatListRef.current) {
        chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
      }
    }
  }, [isOnline, sidebarTab, onlineRoom?.chat.length]);

  // Sound effects & selection cleanup on incoming WebSocket snapshots
  useEffect(() => {
    if (!isOnline || !onlineRoom) return;
    const movesLen = is4P ? activeState4P.moves.length : activeState2P.moves.length;
    if (movesLen > prevOnlineMovesLenRef.current) {
      if (onlineRoom.roomStatus === 'finished') {
        chessSound.playGameEnd(customization.soundEnabled);
      } else {
        chessSound.playMove(customization.soundEnabled);
      }
      setSelected2P(null);
      setSelectedDrop(null);
      setSpellTargetMode(null);
      setSpellError(null);
      setPendingPromo2P(null);
      setSelected4P(null);
    } else if (
      prevOnlineStatusRef.current === 'playing' &&
      onlineRoom.roomStatus === 'finished'
    ) {
      chessSound.playGameEnd(customization.soundEnabled);
      setConfirmResign(false);
    }
    if (prevOnlineStatusRef.current !== 'playing' && onlineRoom.roomStatus === 'playing') {
      setConfirmResign(false);
      setSelected2P(null);
      setSelected4P(null);
      setSpellError(null);
    }
    prevOnlineMovesLenRef.current = movesLen;
    prevOnlineStatusRef.current = onlineRoom.roomStatus;
  }, [
    isOnline,
    is4P,
    onlineRoom,
    activeState2P.moves.length,
    activeState4P.moves.length,
    customization.soundEnabled,
  ]);

  // Update body state for testability
  useEffect(() => {
    const ended = isOnline
      ? onlineRoom?.roomStatus === 'finished'
      : is4P
      ? activeState4P.status === 'finished'
      : activeState2P.status !== 'playing';
    document.body.dataset.state = ended ? 'gameover' : 'playing';
  }, [isOnline, onlineRoom?.roomStatus, is4P, activeState4P.status, activeState2P.status]);

  // Cleanup timer
  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
    };
  }, []);

  // 2P Bot turn execution
  useEffect(() => {
    if (is4P || opponentMode !== 'bot' || state2P.status !== 'playing') return;
    if (state2P.turn === humanColor2P) return;

    botTimerRef.current = window.setTimeout(() => {
      const botMove = chooseTwoPlayerVariantBotMove(state2P);
      if (!botMove) return;
      const next = applyTwoPlayerVariantMove(state2P, botMove);
      if (next) {
        if (next.status !== 'playing') chessSound.playGameEnd(customization.soundEnabled);
        else if (botMove.isCapture) chessSound.playCapture(customization.soundEnabled);
        else chessSound.playMove(customization.soundEnabled);
        setState2P(next);
        setSelected2P(null);
        setSelectedDrop(null);
        setSpellTargetMode(null);
      }
    }, 340);

    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [is4P, opponentMode, state2P, humanColor2P, customization.soundEnabled]);

  // 4P Bot turn execution (Human is 'r', bots are 'b', 'y', 'g')
  useEffect(() => {
    if (!is4P || opponentMode !== 'bot' || state4P.status !== 'playing') return;
    if (state4P.turn === 'r') return;

    botTimerRef.current = window.setTimeout(() => {
      const botMove = chooseFourPlayerVariantBotMove(state4P);
      if (!botMove) return;
      const next = applyFourPlayerMove(state4P, botMove);
      if (next) {
        if (next.status === 'finished') chessSound.playGameEnd(customization.soundEnabled);
        else if (botMove.isCapture) chessSound.playCapture(customization.soundEnabled);
        else chessSound.playMove(customization.soundEnabled);
        setState4P(next);
        setSelected4P(null);
      }
    }, 320);

    return () => {
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [is4P, opponentMode, state4P, customization.soundEnabled]);

  // 2P Derived data
  const legalMoves2P = useMemo(
    () => (is4P ? [] : getLegalTwoPlayerMoves(activeState2P)),
    [is4P, activeState2P]
  );

  const mandatoryCaptureActive = useMemo(
    () =>
      !is4P &&
      activeState2P.variant === 'giveaway' &&
      legalMoves2P.some((m) => m.isCapture),
    [is4P, activeState2P.variant, legalMoves2P]
  );

  const check2P = useMemo(() => {
    if (
      is4P ||
      activeState2P.variant === 'fog_of_war' ||
      activeState2P.variant === 'giveaway' ||
      activeState2P.variant === 'spell'
    ) {
      return null;
    }
    if (isInCheck(activeState2P.board, activeState2P.turn, activeState2P.variant)) {
      return activeState2P.turn;
    }
    return null;
  }, [is4P, activeState2P]);

  const fogVisibleSet = useMemo(() => {
    if (is4P || activeState2P.variant !== 'fog_of_war' || activeState2P.status !== 'playing') {
      return null;
    }
    if (isOnline) {
      if (onlineRole !== 'w' && onlineRole !== 'b') return null; // Spectators see full board
      return getFogVisibleSquares(activeState2P, onlineRole);
    }
    const viewer = opponentMode === 'bot' ? humanColor2P : activeState2P.turn;
    return getFogVisibleSquares(activeState2P, viewer);
  }, [is4P, activeState2P, isOnline, onlineRole, opponentMode, humanColor2P]);

  const canHumanAct2P =
    !is4P &&
    activeState2P.status === 'playing' &&
    (isOnline
      ? Boolean(
          onlineRoom &&
            onlineRoom.roomStatus === 'playing' &&
            (onlineRole === 'w' || onlineRole === 'b') &&
            activeState2P.turn === onlineRole
        )
      : opponentMode === 'pass_and_play' || activeState2P.turn === humanColor2P);

  const commitMove2P = useCallback(
    (move: TwoPlayerMove) => {
      if (isOnline) {
        if (onlineRoom && onSendVariantWs) {
          onSendVariantWs({
            type: 'variant:move',
            code: onlineRoom.code,
            move2P: move,
          });
          setSelected2P(null);
          setSelectedDrop(null);
          setSpellTargetMode(null);
          setSpellError(null);
          setPendingPromo2P(null);
        }
        return;
      }

      const next = applyTwoPlayerVariantMove(state2P, move);
      if (!next) return;
      if (next.status !== 'playing') chessSound.playGameEnd(customization.soundEnabled);
      else if (move.isCapture) chessSound.playCapture(customization.soundEnabled);
      else if (move.isCastle) chessSound.playCastle(customization.soundEnabled);
      else chessSound.playMove(customization.soundEnabled);

      setState2P(next);
      setSelected2P(null);
      setSelectedDrop(null);
      setSpellTargetMode(null);
      setSpellError(null);
      setPendingPromo2P(null);
      if (next.variant === 'fog_of_war' && opponentMode === 'pass_and_play' && next.status === 'playing') {
        setFogReadyTurn(null); // Prompt next player to click Reveal View
      }
    },
    [isOnline, onlineRoom, onSendVariantWs, state2P, customization.soundEnabled, opponentMode]
  );

  const handleSquareClick2P = (r: number, c: number) => {
    if (!canHumanAct2P) return;

    // Spell Chess Freeze targeting
    if (activeState2P.variant === 'spell' && spellTargetMode === 'freeze') {
      const res = castSpellInPlace(activeState2P, 'freeze', { r, c });
      if (res.ok) {
        if (isOnline) {
          if (onlineRoom && onSendVariantWs) {
            onSendVariantWs({
              type: 'variant:spell',
              code: onlineRoom.code,
              spellType: 'freeze',
              target: { r, c },
            });
          }
          setSpellTargetMode(null);
          setSpellError(null);
        } else {
          setState2P(res.state);
          setSpellTargetMode(null);
          setSpellError(null);
          chessSound.playMove(customization.soundEnabled);
        }
      } else {
        setSpellError(res.error);
      }
      return;
    }

    // Crazyhouse reserve drop placement
    if (selectedDrop) {
      const dropMatch = legalMoves2P.find(
        (m) => m.dropType === selectedDrop && m.to.r === r && m.to.c === c
      );
      if (dropMatch) {
        commitMove2P(dropMatch);
        return;
      }
      setSelectedDrop(null);
    }

    // Moving selected piece to (r, c)
    if (selected2P) {
      const matching = legalMoves2P.filter(
        (m) => m.from && m.from.r === selected2P.r && m.from.c === selected2P.c && m.to.r === r && m.to.c === c
      );
      if (matching.length > 0) {
        if (matching.length > 1 && matching[0].promotion) {
          if (customization.autoQueen && matching.some((m) => m.promotion === 'q')) {
            commitMove2P(matching.find((m) => m.promotion === 'q')!);
          } else {
            setPendingPromo2P({ from: selected2P, to: { r, c }, options: matching });
          }
          return;
        }
        commitMove2P(matching[0]);
        return;
      }
    }

    // Selecting own piece
    const clickedPiece = activeState2P.board[r][c];
    if (clickedPiece && clickedPiece.color === activeState2P.turn) {
      if (selected2P && selected2P.r === r && selected2P.c === c) {
        setSelected2P(null);
      } else {
        setSelected2P({ r, c });
      }
    } else {
      setSelected2P(null);
    }
  };

  // 4-Player Derived data
  const legalMoves4P = useMemo(
    () => (is4P ? getLegalFourPlayerMoves(activeState4P) : []),
    [is4P, activeState4P]
  );
  const canHumanAct4P =
    is4P &&
    activeState4P.status === 'playing' &&
    (isOnline
      ? Boolean(
          onlineRoom &&
            onlineRoom.roomStatus === 'playing' &&
            onlineRole !== 'spectator' &&
            activeState4P.turn === onlineRole
        )
      : opponentMode === 'pass_and_play' || activeState4P.turn === 'r');

  const handleSquareClick4P = (r: number, c: number) => {
    if (!canHumanAct4P) return;
    if (!isValidFourPlayerSquare(activeState4P.variant, r, c)) return;

    if (selected4P) {
      const match = legalMoves4P.find(
        (m) => m.from.r === selected4P.r && m.from.c === selected4P.c && m.to.r === r && m.to.c === c
      );
      if (match) {
        if (isOnline) {
          if (onlineRoom && onSendVariantWs) {
            onSendVariantWs({
              type: 'variant:move',
              code: onlineRoom.code,
              move4P: match,
            });
            setSelected4P(null);
          }
          return;
        }
        const next = applyFourPlayerMove(state4P, match);
        if (next) {
          if (next.status === 'finished') chessSound.playGameEnd(customization.soundEnabled);
          else if (match.isCapture) chessSound.playCapture(customization.soundEnabled);
          else chessSound.playMove(customization.soundEnabled);
          setState4P(next);
          setSelected4P(null);
        }
        return;
      }
    }

    const piece = activeState4P.board[r][c];
    if (piece && !piece.eliminated && piece.color === activeState4P.turn) {
      if (selected4P && selected4P.r === r && selected4P.c === c) {
        setSelected4P(null);
      } else {
        setSelected4P({ r, c });
      }
    } else {
      setSelected4P(null);
    }
  };

  // Selected destinations for legal move highlights
  const destMap2P = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!canHumanAct2P) return map;
    if (selectedDrop) {
      for (const m of legalMoves2P) {
        if (m.dropType === selectedDrop) map.set(`${m.to.r},${m.to.c}`, false);
      }
      return map;
    }
    if (selected2P) {
      for (const m of legalMoves2P) {
        if (m.from && m.from.r === selected2P.r && m.from.c === selected2P.c) {
          map.set(`${m.to.r},${m.to.c}`, Boolean(m.isCapture));
        }
      }
    }
    return map;
  }, [canHumanAct2P, selected2P, selectedDrop, legalMoves2P]);

  const destMap4P = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!canHumanAct4P || !selected4P) return map;
    for (const m of legalMoves4P) {
      if (m.from.r === selected4P.r && m.from.c === selected4P.c) {
        map.set(`${m.to.r},${m.to.c}`, Boolean(m.isCapture));
      }
    }
    return map;
  }, [canHumanAct4P, selected4P, legalMoves4P]);

  const rows2P = orientation2P === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols2P = orientation2P === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const topColor2P: PlayerColor = orientation2P === 'w' ? 'b' : 'w';
  const bottomColor2P: PlayerColor = orientation2P;

  const renderPocketRow = (color: PlayerColor) => {
    if (is4P || activeState2P.variant !== 'crazyhouse') return null;
    const pocket = activeState2P.pockets[color];
    const isActiveTurn = canHumanAct2P && activeState2P.turn === color;
    return (
      <div
        aria-label={`${color === 'w' ? 'White' : 'Black'} reserve pieces`}
        className="flex items-center gap-1.5 flex-wrap px-2 py-1.5 rounded bg-[#211F1C] border border-white/10"
      >
        <span className="text-[11px] font-semibold text-[#9E9B97] mr-1">Pocket:</span>
        {POCKET_ORDER.map((pt) => {
          const count = pocket[pt];
          const isSelected = isActiveTurn && selectedDrop === pt;
          return (
            <button
              key={pt}
              type="button"
              disabled={!isActiveTurn || count === 0}
              onClick={() => {
                setSelected2P(null);
                setSelectedDrop((prev) => (prev === pt ? null : pt));
              }}
              className={`relative w-8 h-8 rounded flex items-center justify-center border transition-colors ${
                isSelected
                  ? 'bg-[#3D5229] border-[#81B64C]'
                  : count > 0 && isActiveTurn
                  ? 'bg-[#2C2925] border-white/15 hover:border-[#81B64C]/70'
                  : 'bg-[#1B1917] border-white/5 opacity-45'
              }`}
              title={`Drop ${pt.toUpperCase()} (${count})`}
            >
              <ChessPieceSvg type={pt} color={color} styleId={customization.pieceStyle} className="w-6 h-6" />
              {count > 0 && (
                <span className="absolute -bottom-1 -right-1 text-[10px] font-bold bg-[#141311] text-white px-1 rounded leading-tight tabular-nums border border-white/20">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const render2PSeatLabel = (color: PlayerColor) => {
    if (isOnline && onlineRoom?.seats2P) {
      const seat = onlineRoom.seats2P[color];
      if (!seat) return `Waiting (${color === 'w' ? 'White' : 'Black'})…`;
      const youTag = onlineRole === color ? ' (You)' : '';
      const offlineTag = !seat.isBot && !seat.connected ? ' (Offline)' : '';
      return `${seat.name}${youTag}${offlineTag}`;
    }
    if (opponentMode === 'bot') {
      return color !== humanColor2P ? `${variantInfo.name} Bot` : playerName || 'You';
    }
    return color === 'w' ? 'White' : 'Black';
  };

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Clipboard fallback ignored
    }
  };

  const inviteUrl =
    typeof window !== 'undefined' && onlineRoom
      ? `${window.location.origin}/?room=${onlineRoom.code}`
      : '';

  const rematchSummary = useMemo(() => {
    if (!onlineRoom) return { votes: 0, total: 0, iVoted: false };
    let total = 0;
    if (onlineRoom.isFourPlayer && onlineRoom.seats4P) {
      total = FOUR_PLAYER_ORDER.filter(
        (c) => onlineRoom.seats4P?.[c] && !onlineRoom.seats4P[c]!.isBot
      ).length;
    } else if (onlineRoom.seats2P) {
      if (onlineRoom.seats2P.w && !onlineRoom.seats2P.w.isBot) total++;
      if (onlineRoom.seats2P.b && !onlineRoom.seats2P.b.isBot) total++;
    }
    const iVoted = onlineRole !== 'spectator' && onlineRoom.rematchVotes.includes(onlineRole);
    return { votes: onlineRoom.rematchVotes.length, total, iVoted };
  }, [onlineRoom, onlineRole]);

  return (
    <div className="min-h-screen w-full bg-[#302E2B] text-[#F1F0ED] flex flex-col">
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-3 sm:px-6 py-4 flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-5 lg:gap-7">
        {/* Left/Center: Variant Board */}
        <section
          aria-label={`${variantInfo.name} board`}
          className="w-full max-w-[min(94vw,640px)] flex flex-col justify-center gap-2"
        >
          {is4P ? (
            <>
              {/* 4-Player Top Score Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FOUR_PLAYER_ORDER.map((seat) => {
                  const meta = FOUR_PLAYER_META[seat];
                  const isTurn =
                    activeState4P.status === 'playing' &&
                    (!isOnline || onlineRoom?.roomStatus === 'playing') &&
                    activeState4P.turn === seat;
                  const elim = activeState4P.eliminated[seat];
                  const inCheck =
                    !elim &&
                    activeState4P.variant === 'four_player' &&
                    isFourPlayerKingInCheck(activeState4P, seat);
                  const onlineSeat = isOnline ? onlineRoom?.seats4P?.[seat] : null;
                  const seatName = isOnline
                    ? onlineSeat
                      ? `${onlineSeat.name}${onlineRole === seat ? ' (You)' : ''}`
                      : `${meta.name} · Open`
                    : `${meta.name}${
                        opponentMode === 'bot' && seat === 'r'
                          ? ' (You)'
                          : opponentMode === 'bot'
                          ? ' Bot'
                          : ''
                      }`;
                  return (
                    <div
                      key={seat}
                      className={`px-2.5 py-2 rounded-[5px] border flex items-center justify-between gap-2 transition-colors ${
                        elim || (isOnline && !onlineSeat)
                          ? 'bg-[#1D1B19] border-white/5 opacity-55'
                          : isTurn
                          ? 'bg-[#2C2925] border-[#81B64C]'
                          : 'bg-[#211F1C] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: elim ? '#6E6C68' : meta.hex }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{seatName}</div>
                          <div className="text-[10px] text-[#9E9B97]">
                            {elim
                              ? 'Eliminated'
                              : isOnline && !onlineSeat
                              ? 'Waiting…'
                              : isOnline && onlineSeat && !onlineSeat.isBot && !onlineSeat.connected
                              ? 'Offline'
                              : inCheck
                              ? 'In Check!'
                              : isTurn
                              ? 'Turn'
                              : 'Ready'}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {activeState4P.scores[seat]}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* 4-Player Board (14x14 cross or 8x8 Chaturaji) */}
              <div
                className="w-full aspect-square rounded-[4px] overflow-hidden shadow-2xl p-1"
                style={{ backgroundColor: palette.boardBorder }}
              >
                <div
                  className="w-full h-full grid"
                  style={{
                    gridTemplateColumns: `repeat(${activeState4P.size}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${activeState4P.size}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: activeState4P.size }).map((_, r) =>
                    Array.from({ length: activeState4P.size }).map((__, c) => {
                      const valid = isValidFourPlayerSquare(activeState4P.variant, r, c);
                      if (!valid) {
                        return (
                          <div
                            key={`${r}-${c}`}
                            className="bg-[#181614]"
                            aria-hidden="true"
                          />
                        );
                      }
                      const isLight = (r + c) % 2 === 0;
                      const piece = activeState4P.board[r][c];
                      const isSelected = selected4P?.r === r && selected4P?.c === c;
                      const isLastFrom =
                        activeState4P.lastMove?.from.r === r && activeState4P.lastMove?.from.c === c;
                      const isLastTo =
                        activeState4P.lastMove?.to.r === r && activeState4P.lastMove?.to.c === c;
                      const isDest = destMap4P.has(`${r},${c}`);
                      const isCaptureDest = destMap4P.get(`${r},${c}`) === true;

                      let bg = isLight ? palette.lightSquare : palette.darkSquare;
                      if (isSelected || isLastFrom || isLastTo) {
                        bg = isLight ? palette.highlightLight : palette.highlightDark;
                      }

                      const label = piece
                        ? `${FOUR_PLAYER_META[piece.color].name} ${piece.type} ${r},${c}`
                        : `Empty ${r},${c}`;

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          aria-label={label}
                          onClick={() => handleSquareClick4P(r, c)}
                          style={{ backgroundColor: bg }}
                          className="relative w-full h-full flex items-center justify-center select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
                        >
                          {piece && (
                            <div className="w-[88%] h-[88%] pointer-events-none">
                              <FourPlayerPieceSvg
                                type={piece.type}
                                color={piece.color}
                                eliminated={piece.eliminated}
                              />
                            </div>
                          )}
                          {isDest && customization.showLegalMoves && (
                            isCaptureDest ? (
                              <span
                                aria-hidden="true"
                                className="absolute inset-[7%] rounded-full border-[3px] border-black/35 pointer-events-none"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="w-[30%] h-[30%] rounded-full bg-black/28 pointer-events-none"
                              />
                            )
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Top Player Info & Crazyhouse Pocket */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-sm border ${
                      topColor2P === 'w' ? 'bg-white border-black/30' : 'bg-[#2B2926] border-white/30'
                    }`}
                  />
                  <span className="text-sm font-bold text-white">
                    {render2PSeatLabel(topColor2P)}
                  </span>
                  {activeState2P.status === 'playing' &&
                    (!isOnline || onlineRoom?.roomStatus === 'playing') &&
                    activeState2P.turn === topColor2P && (
                      <span className="text-[11px] font-semibold text-[#81B64C]">● Turn</span>
                    )}
                </div>
                {renderPocketRow(topColor2P)}
              </div>

              {/* 8x8 Variant Board */}
              <div className="relative w-full aspect-square">
                <div
                  className="w-full h-full rounded-[4px] overflow-hidden shadow-2xl grid grid-cols-8 grid-rows-8"
                  style={{ border: `2px solid ${palette.boardBorder}` }}
                >
                  {rows2P.map((r) =>
                    cols2P.map((c) => {
                      const isLight = (r + c) % 2 === 0;
                      const piece = activeState2P.board[r][c];
                      const isSelected = selected2P?.r === r && selected2P?.c === c;
                      const isLastFrom =
                        activeState2P.lastMove?.from?.r === r && activeState2P.lastMove?.from?.c === c;
                      const isLastTo =
                        activeState2P.lastMove?.to.r === r && activeState2P.lastMove?.to.c === c;
                      const isExploded = activeState2P.lastMove?.exploded?.some(
                        (e) => e.r === r && e.c === c
                      );
                      const isKingInCheck =
                        check2P !== null && piece?.type === 'k' && piece?.color === check2P;
                      const isFogHidden =
                        fogVisibleSet !== null && !fogVisibleSet.has(`${r},${c}`);
                      const isFrozen =
                        activeState2P.variant === 'spell' &&
                        isSquareFrozen(activeState2P.activeFreeze, r, c);
                      const isFreezeHover =
                        spellTargetMode === 'freeze' &&
                        hoverCoord !== null &&
                        Math.abs(hoverCoord.r - r) <= 1 &&
                        Math.abs(hoverCoord.c - c) <= 1;

                      let bg = isLight ? palette.lightSquare : palette.darkSquare;
                      if (isSelected || isLastFrom || isLastTo) {
                        bg = isLight ? palette.highlightLight : palette.highlightDark;
                      }

                      const destHas = destMap2P.has(`${r},${c}`);
                      const destIsCap = destMap2P.get(`${r},${c}`) === true;

                      const coordColor = hexContrastColor(bg);
                      const showRank = c === (orientation2P === 'w' ? 0 : 7);
                      const showFile = r === (orientation2P === 'w' ? 7 : 0);

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          aria-label={`${String.fromCharCode(97 + c)}${8 - r}`}
                          onClick={() => handleSquareClick2P(r, c)}
                          onMouseEnter={() => {
                            if (spellTargetMode === 'freeze') setHoverCoord({ r, c });
                          }}
                          style={{ backgroundColor: bg }}
                          className="relative w-full h-full flex items-center justify-center select-none focus:outline-none"
                        >
                          {/* Check radial glow */}
                          {isKingInCheck && !isFogHidden && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 pointer-events-none"
                              style={{
                                background: `radial-gradient(circle, ${palette.checkGlow} 0%, ${palette.checkGlow}00 74%)`,
                              }}
                            />
                          )}

                          {/* Atomic explosion ring */}
                          {isExploded && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-[10%] rounded-full border-2 border-[#F59E0B] bg-[#F59E0B]/25 pointer-events-none"
                            />
                          )}

                          {/* Spell Chess frozen overlay */}
                          {isFrozen && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 bg-[#38BDF8]/30 border border-[#7DD3FC]/70 pointer-events-none"
                            />
                          )}

                          {/* Spell Chess Freeze target preview */}
                          {isFreezeHover && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 bg-[#38BDF8]/35 border-2 border-[#38BDF8] pointer-events-none z-10"
                            />
                          )}

                          {/* Piece */}
                          {piece && !isFogHidden && (
                            <div className="w-[86%] h-[86%] pointer-events-none z-[1]">
                              <ChessPieceSvg
                                type={piece.type}
                                color={piece.color}
                                styleId={customization.pieceStyle}
                              />
                            </div>
                          )}

                          {/* Fog of War Shroud */}
                          {isFogHidden && (
                            <div
                              aria-hidden="true"
                              className="absolute inset-0 bg-[#252422]/88 border border-black/15 pointer-events-none z-[2]"
                            />
                          )}

                          {/* Legal Move / Drop Marker */}
                          {destHas && customization.showLegalMoves && !isFogHidden && (
                            destIsCap ? (
                              <span
                                aria-hidden="true"
                                className="absolute inset-[7%] rounded-full border-[4px] border-black/28 pointer-events-none z-[3]"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="w-[28%] h-[28%] rounded-full bg-black/25 pointer-events-none z-[3]"
                              />
                            )
                          )}

                          {/* Coordinates */}
                          {customization.coordinates === 'inside' && showRank && (
                            <span
                              aria-hidden="true"
                              style={{ color: isFogHidden ? '#6E6B66' : coordColor }}
                              className="absolute top-0.5 left-1 text-[10px] font-bold leading-none pointer-events-none opacity-80 z-[4]"
                            >
                              {8 - r}
                            </span>
                          )}
                          {customization.coordinates === 'inside' && showFile && (
                            <span
                              aria-hidden="true"
                              style={{ color: isFogHidden ? '#6E6B66' : coordColor }}
                              className="absolute bottom-0.5 right-1 text-[10px] font-bold leading-none pointer-events-none opacity-80 z-[4]"
                            >
                              {String.fromCharCode(97 + c)}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Fog of War Pass-and-Play Privacy Handoff Veil */}
                {activeState2P.variant === 'fog_of_war' &&
                  opponentMode === 'pass_and_play' &&
                  activeState2P.status === 'playing' &&
                  fogReadyTurn !== activeState2P.turn && (
                    <div className="absolute inset-0 z-20 bg-[#1B1917]/95 flex flex-col items-center justify-center gap-3 p-6 text-center rounded-[4px]">
                      <p className="text-base font-bold text-white">
                        {activeState2P.turn === 'w' ? "White's Turn" : "Black's Turn"}
                      </p>
                      <p className="text-xs text-[#A3A09B] max-w-xs">
                        Pass the device to {activeState2P.turn === 'w' ? 'White' : 'Black'} before revealing their Fog of War vision.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setFogReadyTurn(activeState2P.turn);
                          setOrientation2P(activeState2P.turn);
                        }}
                        className="px-4 py-2 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] font-bold text-sm"
                      >
                        Reveal {activeState2P.turn === 'w' ? 'White' : 'Black'} View
                      </button>
                    </div>
                  )}

                {/* Pawn Promotion Picker (includes King in Giveaway!) */}
                {pendingPromo2P && (
                  <div className="absolute inset-0 z-30 bg-black/55 flex items-center justify-center p-4">
                    <div className="bg-[#262421] border border-white/15 rounded-lg p-3 shadow-2xl flex flex-col items-center gap-2">
                      <span className="text-xs font-semibold text-[#C8C5C0]">
                        Promote Pawn
                      </span>
                      <div className="flex items-center gap-2">
                        {pendingPromo2P.options.map((opt) => (
                          <button
                            key={opt.promotion}
                            type="button"
                            aria-label={`Promote to ${opt.promotion}`}
                            onClick={() => commitMove2P(opt)}
                            className="w-12 h-12 rounded bg-[#36332E] hover:bg-[#49453E] border border-white/15 flex items-center justify-center p-1.5"
                          >
                            <ChessPieceSvg
                              type={opt.promotion as TwoPlayerPromoPiece}
                              color={activeState2P.turn}
                              styleId={customization.pieceStyle}
                            />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingPromo2P(null)}
                        className="text-xs text-[#9E9B97] hover:text-white mt-1"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Player Info & Crazyhouse Pocket */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-sm border ${
                      bottomColor2P === 'w' ? 'bg-white border-black/30' : 'bg-[#2B2926] border-white/30'
                    }`}
                  />
                  <span className="text-sm font-bold text-white">
                    {render2PSeatLabel(bottomColor2P)}
                  </span>
                  {activeState2P.status === 'playing' &&
                    (!isOnline || onlineRoom?.roomStatus === 'playing') &&
                    activeState2P.turn === bottomColor2P && (
                      <span className="text-[11px] font-semibold text-[#81B64C]">● Turn</span>
                    )}
                </div>
                {renderPocketRow(bottomColor2P)}
              </div>
            </>
          )}
        </section>

        {/* Right: Variant Controls, Room Code, Spells, Rules, Move Log & Chat */}
        <aside
          aria-label="Variant match panel"
          className="w-full max-w-[min(94vw,640px)] lg:w-[390px] bg-[#262421] border border-white/10 rounded-lg flex flex-col overflow-hidden shadow-xl lg:max-h-[760px]"
        >
          {/* Top Bar */}
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#211F1C]">
            <button
              type="button"
              onClick={onLeaveToLobby}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8C5C0] hover:text-white transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Lobby
            </button>

            <div className="text-xs text-[#A3A09B] whitespace-nowrap truncate">
              {variantInfo.name} ·{' '}
              {isOnline
                ? onlineRole === 'spectator'
                  ? 'Spectating'
                  : is4P
                  ? FOUR_PLAYER_META[onlineRole as FourPlayerSeatColor]?.name ?? 'Online'
                  : onlineRole === 'w'
                  ? 'White'
                  : 'Black'
                : opponentMode === 'bot'
                ? 'vs Bot'
                : 'Pass & Play'}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!is4P && (
                <button
                  type="button"
                  aria-label="Flip board"
                  onClick={() => setOrientation2P((p) => (p === 'w' ? 'b' : 'w'))}
                  className="p-1.5 rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <ArrowUpDown className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label={customization.soundEnabled ? 'Mute sound' : 'Enable sound'}
                onClick={onToggleSound}
                className="p-1.5 rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 transition-colors"
              >
                {customization.soundEnabled ? (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Online Room Invite Banner */}
          {isOnline && onlineRoom && (
            <div className="px-4 py-3 border-b border-white/10 bg-[#2C2925]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold text-[#A3A09B]">
                    Variant Room
                    {onlineRoom.spectatorCount > 0 && (
                      <span className="ml-1.5 tabular-nums">
                        · {onlineRoom.spectatorCount} watching
                      </span>
                    )}
                  </div>
                  <div
                    data-testid="variant-room-code"
                    className="font-mono text-xl font-bold tracking-[0.16em] text-white mt-0.5"
                  >
                    {onlineRoom.code}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(onlineRoom.code, () => {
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

              {onlineRoom.roomStatus === 'waiting' && (
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-xs text-[#D6C378]">
                    {is4P
                      ? 'Share this code with players, or fill open seats with bots to start now.'
                      : 'Share this code with your opponent to begin the match.'}
                  </p>
                  {is4P && onlineRole !== 'spectator' && (
                    <button
                      type="button"
                      data-testid="variant-start-bots"
                      onClick={() =>
                        onSendVariantWs?.({
                          type: 'variant:start_with_bots',
                          code: onlineRoom.code,
                        })
                      }
                      className="w-full py-2 px-3 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      Fill Bots &amp; Start
                    </button>
                  )}
                </div>
              )}

              {!wsConnected && (
                <p className="text-xs text-[#F27474] mt-1.5">
                  Reconnecting to game server…
                </p>
              )}
              {onlineError && (
                <p role="alert" className="text-xs text-[#F27474] mt-1.5">
                  {onlineError}
                </p>
              )}
            </div>
          )}

          {/* Variant Header & Rules Summary */}
          <div className="px-4 py-3 border-b border-white/10 bg-[#2C2925] flex items-start gap-3">
            <VariantIconSvg variant={variantId} className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">{variantInfo.name}</h2>
              <p className="text-xs text-[#A3A09B] leading-relaxed mt-0.5">
                {variantInfo.rulesSummary}
              </p>
            </div>
          </div>

          {/* Spell Chess Action Controls */}
          {!is4P && activeState2P.variant === 'spell' && (
            <div className="px-4 py-3 border-b border-white/10 bg-[#211F1C] flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#C8C5C0] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#81B64C]" aria-hidden="true" />
                  Cast Spell (Optional Before Move)
                </span>
                {activeState2P.pendingJump && (
                  <span className="text-[11px] font-bold text-[#FBBF24]">Jump Ready</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(() => {
                  const spellViewer: PlayerColor =
                    isOnline && (onlineRole === 'w' || onlineRole === 'b')
                      ? onlineRole
                      : opponentMode === 'bot'
                      ? humanColor2P
                      : activeState2P.turn;
                  const sp = activeState2P.spells[spellViewer];
                  const freezeDisabled =
                    !canHumanAct2P ||
                    activeState2P.spellCastThisTurn ||
                    sp.freezeCharges <= 0 ||
                    sp.freezeCooldown > 0;
                  const jumpDisabled =
                    !canHumanAct2P ||
                    activeState2P.spellCastThisTurn ||
                    sp.jumpCharges <= 0 ||
                    sp.jumpCooldown > 0;

                  return (
                    <>
                      <button
                        type="button"
                        disabled={freezeDisabled}
                        onClick={() => {
                          setSpellError(null);
                          setSpellTargetMode((m) => (m === 'freeze' ? null : 'freeze'));
                        }}
                        className={`py-2 px-2.5 rounded-[5px] border text-xs font-semibold flex items-center justify-between transition-colors ${
                          spellTargetMode === 'freeze'
                            ? 'bg-[#1D3B4A] border-[#38BDF8] text-white'
                            : 'bg-[#2C2925] border-white/10 text-[#EAE7E1] hover:border-[#38BDF8]/60 disabled:opacity-45'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Snowflake className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                          Freeze ({sp.freezeCharges})
                        </span>
                        {sp.freezeCooldown > 0 && (
                          <span className="text-[10px] text-[#9E9B97] tabular-nums">
                            {sp.freezeCooldown}t
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={jumpDisabled}
                        onClick={() => {
                          const res = castSpellInPlace(activeState2P, 'jump');
                          if (res.ok) {
                            if (isOnline) {
                              if (onlineRoom && onSendVariantWs) {
                                onSendVariantWs({
                                  type: 'variant:spell',
                                  code: onlineRoom.code,
                                  spellType: 'jump',
                                });
                              }
                              setSpellTargetMode(null);
                              setSpellError(null);
                            } else {
                              setState2P(res.state);
                              setSpellTargetMode(null);
                              setSpellError(null);
                              chessSound.playMove(customization.soundEnabled);
                            }
                          } else {
                            setSpellError(res.error);
                          }
                        }}
                        className="py-2 px-2.5 rounded-[5px] border bg-[#2C2925] border-white/10 text-[#EAE7E1] hover:border-[#FBBF24]/60 disabled:opacity-45 text-xs font-semibold flex items-center justify-between transition-colors"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-[#FBBF24]" aria-hidden="true" />
                          Jump ({sp.jumpCharges})
                        </span>
                        {sp.jumpCooldown > 0 && (
                          <span className="text-[10px] text-[#9E9B97] tabular-nums">
                            {sp.jumpCooldown}t
                          </span>
                        )}
                      </button>
                    </>
                  );
                })()}
              </div>

              {spellTargetMode === 'freeze' && (
                <p className="text-[11px] text-[#7DD3FC]">
                  Click any square on the board to freeze its 3×3 zone.
                </p>
              )}
              {spellError && <p className="text-[11px] text-[#F27474]">{spellError}</p>}
            </div>
          )}

          {/* Giveaway Mandatory Capture Notice */}
          {mandatoryCaptureActive && activeState2P.status === 'playing' && (
            <div className="px-4 py-2 bg-[#3A3022] border-b border-white/10 flex items-center gap-2 text-xs font-semibold text-[#FBBF24]">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              Mandatory Capture Available — You must capture!
            </div>
          )}

          {/* Atomic Blast Notice */}
          {!is4P &&
            activeState2P.variant === 'atomic' &&
            activeState2P.lastMove?.exploded &&
            activeState2P.lastMove.exploded.length > 0 && (
              <div className="px-4 py-2 bg-[#3D2B1F] border-b border-white/10 flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
                <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
                Atomic blast destroyed {activeState2P.lastMove.exploded.length} square(s)!
              </div>
            )}

          {/* Game Over Banner */}
          {(isOnline
            ? onlineRoom?.roomStatus === 'finished'
            : is4P
            ? activeState4P.status === 'finished'
            : activeState2P.status !== 'playing') && (
            <div
              data-testid="variant-gameover-banner"
              className="px-4 py-3 bg-[#364924] border-b border-[#81B64C]/40 flex items-center justify-between gap-2"
            >
              <div>
                <div className="text-xs font-bold text-[#C9F79F]">Match Finished</div>
                <div className="text-sm font-bold text-white">
                  {is4P ? activeState4P.endReason : activeState2P.endReason}
                </div>
              </div>
              {isOnline ? (
                onlineRole !== 'spectator' && onlineRoom && (
                  <button
                    type="button"
                    disabled={rematchSummary.iVoted}
                    onClick={() =>
                      onSendVariantWs?.({ type: 'variant:rematch', code: onlineRoom.code })
                    }
                    className="px-3 py-1.5 rounded bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-60 text-[#141A0E] text-xs font-bold whitespace-nowrap"
                  >
                    {rematchSummary.iVoted
                      ? `Waiting (${rematchSummary.votes}/${rematchSummary.total})`
                      : `Rematch${rematchSummary.votes > 0 ? ` (${rematchSummary.votes}/${rematchSummary.total})` : ''}`}
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={resetMatch}
                  className="px-3 py-1.5 rounded bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] text-xs font-bold whitespace-nowrap"
                >
                  Play Again
                </button>
              )}
            </div>
          )}

          {/* Online Moves vs Chat Tabs */}
          {isOnline && (
            <div
              role="tablist"
              aria-label="Variant sidebar view"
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
                  if (onlineRoom) setSeenChatCount(onlineRoom.chat.length);
                }}
                className={`py-2 px-3 text-xs font-semibold transition-colors whitespace-nowrap border-b-2 ${
                  sidebarTab === 'chat'
                    ? 'border-[#81B64C] text-white bg-[#262421]'
                    : 'border-transparent text-[#9E9B97] hover:text-white'
                }`}
              >
                {onlineRoom && onlineRoom.chat.length > seenChatCount
                  ? `Chat · ${onlineRoom.chat.length - seenChatCount}`
                  : 'Chat'}
              </button>
            </div>
          )}

          {/* Chat Panel OR Move History */}
          {isOnline && sidebarTab === 'chat' ? (
            <div className="flex flex-col flex-1 min-h-0" data-testid="variant-chat-panel">
              <div
                ref={chatListRef}
                className="flex-1 overflow-y-auto px-3 py-3 min-h-[160px] max-h-[300px] lg:max-h-none flex flex-col gap-2.5"
              >
                {!onlineRoom || onlineRoom.chat.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-[#8B8883] py-8 text-center">
                    No messages yet. Say hello to the table.
                  </div>
                ) : (
                  onlineRoom.chat.map((msg) => {
                    const isMine = onlineRole !== 'spectator' && msg.senderRole === onlineRole;
                    const roleLabel =
                      msg.senderRole === 'w'
                        ? 'White'
                        : msg.senderRole === 'b'
                        ? 'Black'
                        : FOUR_PLAYER_META[msg.senderRole as FourPlayerSeatColor]?.name ?? msg.senderRole;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col max-w-[88%] ${
                          isMine ? 'self-end items-end' : 'self-start items-start'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-[#9E9B97] mb-0.5 px-1">
                          <span className="font-semibold text-[#D6D3CD]">{msg.senderName}</span>
                          <span aria-hidden="true">·</span>
                          <span>{roleLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatChatTime(msg.timestamp)}</span>
                        </div>
                        <div
                          className={`px-3 py-1.5 rounded-lg text-sm leading-snug break-words ${
                            isMine
                              ? 'bg-[#3D5229] text-white border border-[#81B64C]/35'
                              : 'bg-[#322F2B] text-[#F1F0ED] border border-white/10'
                          }`}
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {onlineRole === 'spectator' ? (
                <div className="px-3 py-2.5 border-t border-white/10 bg-[#211F1C] text-center text-xs text-[#9E9B97]">
                  Spectators can read table chat
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = chatDraft.trim();
                    if (!cleaned || !onlineRoom || !onSendVariantWs) return;
                    const clientMsgId =
                      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                        ? crypto.randomUUID()
                        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                    onSendVariantWs({
                      type: 'variant:chat',
                      code: onlineRoom.code,
                      text: cleaned,
                      clientMsgId,
                    });
                    setChatDraft('');
                  }}
                  className="p-2.5 border-t border-white/10 bg-[#211F1C] flex items-center gap-2"
                >
                  <label htmlFor="variant-chat-input" className="sr-only">
                    Chat message
                  </label>
                  <input
                    id="variant-chat-input"
                    type="text"
                    maxLength={280}
                    placeholder="Message players…"
                    value={chatDraft}
                    onChange={(e) => setChatDraft(e.target.value)}
                    className="flex-1 min-w-0 px-3 py-2 rounded-[5px] bg-[#181614] border border-white/15 text-sm text-white placeholder-[#7A7772] focus:outline-none focus:border-[#81B64C]"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    disabled={!chatDraft.trim()}
                    className="px-3 py-2 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-40 disabled:pointer-events-none text-[#141A0E] font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Send
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 py-3 min-h-[150px]">
              {(is4P ? activeState4P.moves : activeState2P.moves).length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#8B8883] text-center py-8">
                  {isOnline && onlineRoom?.roomStatus === 'waiting'
                    ? 'Waiting for players to join the room.'
                    : `Make a move on the board to start ${variantInfo.name}.`}
                </div>
              ) : is4P ? (
                <div className="flex flex-col gap-1">
                  {activeState4P.moves.map((mv) => (
                    <div
                      key={mv.ply}
                      className="flex items-center justify-between text-xs py-1 px-2 rounded bg-[#1E1C1A] font-mono"
                    >
                      <span className="text-[#8B8883] tabular-nums w-8">#{mv.ply}</span>
                      <span
                        className="font-bold flex-1"
                        style={{ color: FOUR_PLAYER_META[mv.color].lightText }}
                      >
                        {FOUR_PLAYER_META[mv.color].name}: {mv.notation}
                      </span>
                      {mv.pointsEarned > 0 && (
                        <span className="text-[#81B64C] font-bold tabular-nums">
                          +{mv.pointsEarned}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-[36px_1fr_1fr] gap-y-1 text-xs font-mono">
                  {Array.from({ length: Math.ceil(activeState2P.moves.length / 2) }).map(
                    (_, rowIdx) => {
                      const wMove = activeState2P.moves[rowIdx * 2];
                      const bMove = activeState2P.moves[rowIdx * 2 + 1];
                      const hideFogMoves =
                        !isOnline &&
                        activeState2P.variant === 'fog_of_war' &&
                        activeState2P.status === 'playing';
                      const activeViewer =
                        opponentMode === 'bot' ? humanColor2P : activeState2P.turn;
                      const wText = wMove
                        ? hideFogMoves && activeViewer !== 'w'
                          ? '???'
                          : wMove.notation
                        : '';
                      const bText = bMove
                        ? hideFogMoves && activeViewer !== 'b'
                          ? '???'
                          : bMove.notation
                        : '';
                      return (
                        <div key={rowIdx} className="contents">
                          <span className="text-[#7A7772] py-1 tabular-nums">{rowIdx + 1}.</span>
                          <span className="text-white py-1 px-2 rounded bg-[#211F1C]/60">
                            {wText}
                          </span>
                          <span className="text-[#D6D3CD] py-1 px-2">{bText}</span>
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </div>
          )}

          {/* Bottom Controls */}
          <div className="p-3 border-t border-white/10 bg-[#211F1C] flex items-center gap-2">
            {isOnline ? (
              onlineRole === 'spectator' ? (
                <>
                  <div className="flex-1 text-xs text-[#9E9B97]">Spectating live match</div>
                  <button
                    type="button"
                    onClick={onLeaveToLobby}
                    className="py-2 px-3 rounded-[5px] bg-[#2C2925] hover:bg-[#3A3631] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                  >
                    Lobby
                  </button>
                </>
              ) : onlineRoom?.roomStatus === 'playing' ? (
                !confirmResign ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#5E2E2B] text-xs font-semibold text-[#EAE7E1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    Resign
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (onlineRoom) {
                          onSendVariantWs?.({ type: 'variant:resign', code: onlineRoom.code });
                        }
                        setConfirmResign(false);
                      }}
                      className="flex-1 py-2 px-3 rounded-[5px] bg-[#B33430] hover:bg-[#C93C38] text-xs font-bold text-white whitespace-nowrap"
                    >
                      Confirm Resign
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResign(false)}
                      className="py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </>
                )
              ) : onlineRoom?.roomStatus === 'finished' ? (
                <>
                  <button
                    type="button"
                    disabled={rematchSummary.iVoted}
                    onClick={() =>
                      onlineRoom &&
                      onSendVariantWs?.({ type: 'variant:rematch', code: onlineRoom.code })
                    }
                    className="flex-1 py-2 px-3 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-60 text-xs font-bold text-[#141A0E] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    {rematchSummary.iVoted
                      ? `Voted (${rematchSummary.votes}/${rematchSummary.total})`
                      : 'Request Rematch'}
                  </button>
                  <button
                    type="button"
                    onClick={onLeaveToLobby}
                    className="py-2 px-3 rounded-[5px] bg-[#2C2925] hover:bg-[#3A3631] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                  >
                    Lobby
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onLeaveToLobby}
                  className="w-full py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-[#EAE7E1] whitespace-nowrap"
                >
                  Cancel Room
                </button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={resetMatch}
                  className="flex-1 py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#45413B] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Match
                </button>
                <button
                  type="button"
                  onClick={onLeaveToLobby}
                  className="py-2 px-3 rounded-[5px] bg-[#2C2925] hover:bg-[#3A3631] text-xs font-semibold text-[#C8C5C0] whitespace-nowrap"
                >
                  All Modes
                </button>
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
