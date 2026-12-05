import { useCallback, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type {
  BoardCustomization,
  PieceType,
  PlayerColor,
  PromotionPiece,
} from '../shared/chessTypes';
import {
  computeBoardSquares,
  findKingSquare,
  hexContrastColor,
  parseFenBoard,
  resolveBoardColors,
} from '../shared/chessLogic';
import { ChessPieceSvg } from './ChessPieceSvg';

interface ChessBoardProps {
  fen: string;
  orientation: PlayerColor;
  canInteract: boolean;
  allowedColor: PlayerColor | 'both' | null;
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  customization: BoardCustomization;
  onMove: (from: string, to: string, promotion?: PromotionPiece) => void;
}

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PROMOTION_OPTIONS: PromotionPiece[] = ['q', 'r', 'b', 'n'];

export function ChessBoard({
  fen,
  orientation,
  canInteract,
  allowedColor,
  lastMove,
  inCheck,
  customization,
  onMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [markedSquares, setMarkedSquares] = useState<Set<string>>(new Set());
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PlayerColor;
  } | null>(null);

  const [dragState, setDragState] = useState<{
    from: string;
    piece: { type: PieceType; color: PlayerColor };
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    isDragging: boolean;
  } | null>(null);

  const colors = useMemo(() => resolveBoardColors(customization), [customization]);
  const squares = useMemo(() => computeBoardSquares(orientation), [orientation]);
  const pieceMap = useMemo(() => parseFenBoard(fen), [fen]);

  const chessInstance = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const activeTurn = chessInstance.turn() as PlayerColor;
  const kingInCheckSquare = useMemo(() => {
    if (!inCheck) return null;
    return findKingSquare(fen, activeTurn);
  }, [fen, inCheck, activeTurn]);

  const isPieceMovable = useCallback(
    (pieceColor: PlayerColor): boolean => {
      if (!canInteract) return false;
      if (allowedColor === null) return false;
      if (allowedColor === 'both') return pieceColor === activeTurn;
      return pieceColor === allowedColor && pieceColor === activeTurn;
    },
    [canInteract, allowedColor, activeTurn]
  );

  const activeSourceSquare = dragState?.isDragging ? dragState.from : selectedSquare;

  const legalMovesFromActive = useMemo(() => {
    if (!activeSourceSquare || !canInteract) return new Map<string, boolean>();
    const piece = pieceMap[activeSourceSquare];
    if (!piece || !isPieceMovable(piece.color)) return new Map<string, boolean>();

    const moves = chessInstance.moves({
      square: activeSourceSquare as Square,
      verbose: true,
    });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured) || m.flags.includes('e'));
    }
    return map;
  }, [activeSourceSquare, canInteract, pieceMap, isPieceMovable, chessInstance]);

  const attemptMove = useCallback(
    (from: string, to: string) => {
      const piece = pieceMap[from];
      if (!piece || !isPieceMovable(piece.color)) return false;

      const legalMoves = chessInstance.moves({
        square: from as Square,
        verbose: true,
      });
      const matching = legalMoves.filter((m) => m.to === to);
      if (matching.length === 0) return false;

      const isPromo = matching.some((m) => Boolean(m.promotion));
      if (isPromo) {
        if (customization.autoQueen) {
          onMove(from, to, 'q');
          setSelectedSquare(null);
          return true;
        }
        setPendingPromotion({ from, to, color: piece.color });
        setSelectedSquare(null);
        return true;
      }

      onMove(from, to);
      setSelectedSquare(null);
      return true;
    },
    [pieceMap, isPieceMovable, chessInstance, customization.autoQueen, onMove]
  );

  const handleSquareClick = (square: string) => {
    if (pendingPromotion) return;
    if (markedSquares.size > 0) {
      setMarkedSquares(new Set());
    }

    if (!canInteract) {
      setSelectedSquare(null);
      return;
    }

    const clickedPiece = pieceMap[square];

    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      if (legalMovesFromActive.has(square)) {
        attemptMove(selectedSquare, square);
        return;
      }
      if (clickedPiece && isPieceMovable(clickedPiece.color)) {
        setSelectedSquare(square);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (clickedPiece && isPieceMovable(clickedPiece.color)) {
      setSelectedSquare(square);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, square: string) => {
    if (e.button !== 0 || pendingPromotion || !canInteract) return;
    const piece = pieceMap[square];
    if (!piece || !isPieceMovable(piece.color)) return;

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDragState({
      from: square,
      piece,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      isDragging: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            currentX: e.clientX,
            currentY: e.clientY,
            isDragging: prev.isDragging || dist > 6,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragState) return;
    const wasDragging = dragState.isDragging;
    const fromSquare = dragState.from;
    setDragState(null);

    if (!wasDragging) {
      return;
    }

    // Resolve drop square from board bounding rect
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = e.clientX - rect.left;
    const relY = e.clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return;

    const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    const targetMeta = squares[row * 8 + col];
    if (targetMeta && targetMeta.square !== fromSquare) {
      attemptMove(fromSquare, targetMeta.square);
    }
  };

  const handleContextMenu = (e: React.MouseEvent, square: string) => {
    e.preventDefault();
    setMarkedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(square)) {
        next.delete(square);
      } else {
        next.add(square);
      }
      return next;
    });
  };

  const getCoordinateColor = (isLight: boolean): string => {
    if (customization.themeId === 'custom') {
      return hexContrastColor(isLight ? colors.lightSquare : colors.darkSquare);
    }
    return isLight ? colors.darkSquare : colors.lightSquare;
  };

  const filesOrder = orientation === 'w' ? ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] : ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'];
  const ranksOrder = orientation === 'w' ? ['8', '7', '6', '5', '4', '3', '2', '1'] : ['1', '2', '3', '4', '5', '6', '7', '8'];

  return (
    <div className="relative select-none w-full" data-testid="chess-board-wrapper">
      <div className={customization.coordinates === 'outside' ? 'flex items-stretch gap-1.5' : ''}>
        {customization.coordinates === 'outside' && (
          <div className="grid grid-rows-8 text-[11px] font-semibold text-[#9E9B97] pr-0.5 py-0.5 tabular-nums">
            {ranksOrder.map((r) => (
              <div key={r} className="flex items-center justify-center">
                {r}
              </div>
            ))}
          </div>
        )}

        <div className="flex-1">
          <div
            ref={boardRef}
            data-testid="chess-board"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => setDragState(null)}
            className="relative grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-[4px] shadow-[0_12px_36px_rgba(0,0,0,0.45)] touch-none"
            style={{
              backgroundColor: colors.boardBorder,
            }}
          >
            {squares.map((sq) => {
              const piece = pieceMap[sq.square];
              const isSelected = selectedSquare === sq.square;
              const isLastMove = lastMove?.from === sq.square || lastMove?.to === sq.square;
              const isLegalTarget = legalMovesFromActive.has(sq.square);
              const isCaptureTarget = legalMovesFromActive.get(sq.square) === true;
              const isKingCheck = kingInCheckSquare === sq.square;
              const isMarked = markedSquares.has(sq.square);
              const isBeingDragged = dragState?.isDragging && dragState.from === sq.square;

              let bgColor = sq.isLight ? colors.lightSquare : colors.darkSquare;
              if (isSelected || isLastMove) {
                bgColor = sq.isLight ? colors.highlightLight : colors.highlightDark;
              }

              const ariaPiece = piece
                ? `${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}`
                : 'Empty';

              return (
                <button
                  key={sq.square}
                  type="button"
                  data-square={sq.square}
                  aria-label={`${sq.square} ${ariaPiece}`}
                  onClick={() => handleSquareClick(sq.square)}
                  onPointerDown={(e) => handlePointerDown(e, sq.square)}
                  onContextMenu={(e) => handleContextMenu(e, sq.square)}
                  className="relative w-full h-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
                  style={{ backgroundColor: bgColor }}
                >
                  {/* Check radial glow */}
                  {isKingCheck && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at center, ${colors.checkGlow} 0%, ${colors.checkGlow}CC 40%, transparent 74%)`,
                      }}
                    />
                  )}

                  {/* Right-click tactical annotation highlight */}
                  {isMarked && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none bg-[#EB6150]/65"
                    />
                  )}

                  {/* Inside Coordinates (Chess.com signature placement) */}
                  {customization.coordinates === 'inside' && sq.showRankLabel && (
                    <span
                      aria-hidden="true"
                      className="absolute top-[3px] left-[4px] text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                      style={{ color: getCoordinateColor(sq.isLight) }}
                    >
                      {sq.rankLabel}
                    </span>
                  )}

                  {customization.coordinates === 'inside' && sq.showFileLabel && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-[3px] right-[4px] text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                      style={{ color: getCoordinateColor(sq.isLight) }}
                    >
                      {sq.fileLabel}
                    </span>
                  )}

                  {/* Chess Piece */}
                  {piece && !isBeingDragged && (
                    <div
                      className={`relative z-10 w-[86%] h-[86%] transition-transform duration-100 ${
                        isPieceMovable(piece.color) ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                      }`}
                    >
                      <ChessPieceSvg
                        type={piece.type}
                        color={piece.color}
                        styleId={customization.pieceStyle}
                      />
                    </div>
                  )}

                  {/* Legal Move Indicator */}
                  {customization.showLegalMoves && isLegalTarget && !isCaptureTarget && (
                    <span
                      aria-hidden="true"
                      className="relative z-20 w-[30%] h-[30%] rounded-full pointer-events-none bg-black/18"
                    />
                  )}

                  {/* Legal Capture Ring */}
                  {customization.showLegalMoves && isLegalTarget && isCaptureTarget && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-[6%] z-20 rounded-full border-[5px] sm:border-[6px] border-black/18 pointer-events-none"
                    />
                  )}
                </button>
              );
            })}

            {/* Promotion Picker Overlay */}
            {pendingPromotion && (
              <div
                role="dialog"
                aria-label="Choose promotion piece"
                className="absolute inset-0 z-30 bg-black/45 flex items-center justify-center p-4"
              >
                <div className="bg-[#262421] border border-white/15 rounded-lg p-3 shadow-2xl">
                  <p className="text-xs font-semibold text-[#C8C5C0] mb-2 text-center">
                    Promote Pawn
                  </p>
                  <div className="flex items-center gap-2">
                    {PROMOTION_OPTIONS.map((promoType) => (
                      <button
                        key={promoType}
                        type="button"
                        aria-label={`Promote to ${PIECE_NAMES[promoType]}`}
                        onClick={() => {
                          onMove(pendingPromotion.from, pendingPromotion.to, promoType);
                          setPendingPromotion(null);
                        }}
                        className="w-14 h-14 p-1.5 rounded bg-[#36332F] hover:bg-[#81B64C] transition-colors flex items-center justify-center"
                      >
                        <ChessPieceSvg
                          type={promoType}
                          color={pendingPromotion.color}
                          styleId={customization.pieceStyle}
                        />
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label="Cancel promotion"
                      onClick={() => setPendingPromotion(null)}
                      className="ml-1 px-2.5 py-2 text-xs font-medium text-[#B8B5B0] hover:text-white rounded bg-[#1E1C1A] whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {customization.coordinates === 'outside' && (
            <div className="grid grid-cols-8 text-[11px] font-semibold text-[#9E9B97] pt-1">
              {filesOrder.map((f) => (
                <div key={f} className="text-center">
                  {f}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Floating Dragged Piece Ghost */}
      {dragState?.isDragging && (
        <div
          aria-hidden="true"
          className="fixed z-50 pointer-events-none"
          style={{
            left: dragState.currentX,
            top: dragState.currentY,
            width: boardRef.current ? boardRef.current.clientWidth / 8 : 56,
            height: boardRef.current ? boardRef.current.clientWidth / 8 : 56,
            transform: 'translate(-50%, -50%) scale(1.12)',
          }}
        >
          <ChessPieceSvg
            type={dragState.piece.type}
            color={dragState.piece.color}
            styleId={customization.pieceStyle}
          />
        </div>
      )}
    </div>
  );
}
