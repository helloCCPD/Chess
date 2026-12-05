import type { PieceStyleId, PieceType, PlayerColor } from '../shared/chessTypes';
import { formatClockMs } from '../shared/chessLogic';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PlayerBarProps {
  name: string;
  color: PlayerColor;
  isTurn: boolean;
  isSelf: boolean;
  connected: boolean;
  isWaitingSeat: boolean;
  capturedPieces: PieceType[];
  materialAdvantage: number; // positive if this player is ahead
  timeMs: number | null;
  pieceStyle: PieceStyleId;
}

export function PlayerBar({
  name,
  color,
  isTurn,
  isSelf,
  connected,
  isWaitingSeat,
  capturedPieces,
  materialAdvantage,
  timeMs,
  pieceStyle,
}: PlayerBarProps) {
  const capturedColor: PlayerColor = color === 'w' ? 'b' : 'w';
  const isLowTime = timeMs !== null && timeMs > 0 && timeMs < 20_000;

  return (
    <div
      data-testid={`player-bar-${color}`}
      className="flex items-center justify-between gap-3 py-2 px-1"
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Piece/Seat Avatar Square */}
        <div
          className={`w-9 h-9 rounded-[4px] flex items-center justify-center shrink-0 border ${
            color === 'w'
              ? 'bg-[#EEEED2] border-white/20 text-[#262421]'
              : 'bg-[#262421] border-white/15 text-[#F1F0ED]'
          }`}
        >
          <div className="w-7 h-7">
            <ChessPieceSvg type="k" color={color} styleId={pieceStyle} />
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm sm:text-[15px] text-[#F1F0ED] truncate">
              {isWaitingSeat ? 'Waiting for opponent…' : name}
            </span>
            {!isWaitingSeat && (
              <span className="text-xs text-[#A3A09B] whitespace-nowrap shrink-0">
                {color === 'w' ? 'White' : 'Black'}
                {isSelf ? ' · You' : ''}
              </span>
            )}
            {!isWaitingSeat && (
              <span
                title={connected ? 'WebSocket Connected' : 'Disconnected'}
                aria-label={connected ? 'Connected' : 'Disconnected'}
                className={`w-2 h-2 rounded-full shrink-0 ${
                  connected ? 'bg-[#81B64C]' : 'bg-[#7A7772]'
                }`}
              />
            )}
          </div>

          {/* Captured Pieces & Material Advantage */}
          <div className="flex items-center gap-1 min-h-[18px] mt-0.5">
            {capturedPieces.length > 0 && (
              <div className="flex items-center -space-x-1">
                {capturedPieces.map((p, idx) => (
                  <div key={`${p}-${idx}`} className="w-4 h-4">
                    <ChessPieceSvg type={p} color={capturedColor} styleId={pieceStyle} />
                  </div>
                ))}
              </div>
            )}
            {materialAdvantage > 0 && (
              <span className="text-xs font-semibold text-[#B8B5B0] ml-1 tabular-nums">
                +{materialAdvantage}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Clock or Turn Indicator */}
      {timeMs !== null ? (
        <div
          className={`px-3 py-1.5 rounded-[4px] font-mono text-base sm:text-lg font-bold tabular-nums shrink-0 transition-colors ${
            isTurn
              ? isLowTime
                ? 'bg-[#B33430] text-white'
                : color === 'w'
                ? 'bg-[#FFFFFF] text-[#262421]'
                : 'bg-[#1D1B19] text-white border border-white/20'
              : 'bg-[#262421] text-[#8B8883]'
          }`}
        >
          {formatClockMs(timeMs)}
        </div>
      ) : (
        <div className="shrink-0">
          {isTurn && !isWaitingSeat && (
            <span className="text-xs font-semibold text-[#81B64C] whitespace-nowrap">
              Turn to move
            </span>
          )}
        </div>
      )}
    </div>
  );
}
