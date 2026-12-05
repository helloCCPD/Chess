import { RotateCcw, Trophy } from 'lucide-react';
import type { GameOutcomeStatus, PlayerColor, RoomRole } from '../shared/chessTypes';

interface GameOverModalProps {
  status: GameOutcomeStatus;
  winner: PlayerColor | null;
  endReason: string | null;
  moveCount: number;
  isLocalMode: boolean;
  role: RoomRole;
  rematchVotes: { w: boolean; b: boolean };
  onRematch: () => void;
  onDismiss: () => void;
  onLeaveToLobby: () => void;
}

export function GameOverModal({
  status,
  winner,
  endReason,
  moveCount,
  isLocalMode,
  role,
  rematchVotes,
  onRematch,
  onDismiss,
  onLeaveToLobby,
}: GameOverModalProps) {
  const headline =
    winner === 'w'
      ? 'White Wins'
      : winner === 'b'
      ? 'Black Wins'
      : 'Game Drawn';

  const myVote = role === 'w' ? rematchVotes.w : role === 'b' ? rematchVotes.b : false;
  const totalVotes = (rematchVotes.w ? 1 : 0) + (rematchVotes.b ? 1 : 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game result"
      className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-[#262421] border border-white/15 rounded-lg p-6 shadow-2xl text-center">
        <div className="w-12 h-12 rounded-full bg-[#81B64C]/15 text-[#81B64C] flex items-center justify-center mx-auto mb-3">
          <Trophy className="w-6 h-6" aria-hidden="true" />
        </div>

        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-white">
          {headline}
        </h2>
        <p className="text-sm text-[#B8B5B0] mt-1">
          {endReason ?? status}
        </p>

        <div className="grid grid-cols-2 gap-3 my-5 py-3 border-y border-white/10">
          <div>
            <div className="text-xs text-[#8B8883]">Total Moves</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums mt-0.5">
              {Math.ceil(moveCount / 2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8B8883]">Outcome</div>
            <div className="text-sm font-semibold text-[#EAE7E1] mt-1 capitalize">
              {status}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {isLocalMode ? (
            <button
              type="button"
              data-start="true"
              onClick={onRematch}
              className="w-full py-2.5 px-4 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Play Again
            </button>
          ) : role !== 'spectator' ? (
            <button
              type="button"
              data-start="true"
              disabled={myVote}
              onClick={onRematch}
              className="w-full py-2.5 px-4 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] disabled:bg-[#4B6334] disabled:text-white/80 text-[#141A0E] font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {myVote ? `Waiting for Opponent (${totalVotes}/2)` : `Rematch${totalVotes > 0 ? ' (1/2 Ready)' : ''}`}
            </button>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onDismiss}
              className="py-2 px-3 rounded-[5px] bg-[#36332E] hover:bg-[#43403A] text-sm font-medium text-[#EAE7E1] transition-colors whitespace-nowrap"
            >
              Review Board
            </button>
            <button
              type="button"
              onClick={onLeaveToLobby}
              className="py-2 px-3 rounded-[5px] bg-[#1E1C1A] hover:bg-[#2B2825] border border-white/10 text-sm font-medium text-[#C8C5C0] transition-colors whitespace-nowrap"
            >
              Lobby
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
