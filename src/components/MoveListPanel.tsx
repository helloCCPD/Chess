import { useEffect, useRef } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Copy, Check } from 'lucide-react';
import type { MoveRecord } from '../shared/chessTypes';

interface MoveListPanelProps {
  moves: MoveRecord[];
  viewPly: number | null; // null means live latest position
  onSelectPly: (ply: number | null) => void;
  onCopyFen: () => void;
  copiedFen: boolean;
}

export function MoveListPanel({
  moves,
  viewPly,
  onSelectPly,
  onCopyFen,
  copiedFen,
}: MoveListPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const currentPly = viewPly ?? moves.length;

  useEffect(() => {
    if (viewPly === null && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [moves.length, viewPly]);

  // Pair moves into rows: [moveNumber, whiteMove, blackMove?]
  const rows: Array<{ moveNumber: number; white: MoveRecord; black?: MoveRecord }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      moveNumber: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
        <span className="text-xs font-semibold text-[#C8C5C0]">
          Moves
          {moves.length > 0 && (
            <span className="text-[#8B8883] font-normal ml-1.5 tabular-nums">
              · {moves.length} ply
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onCopyFen}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#A3A09B] hover:text-white transition-colors whitespace-nowrap"
        >
          {copiedFen ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#81B64C]" aria-hidden="true" />
              <span>Copied FEN</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy FEN</span>
            </>
          )}
        </button>
      </div>

      {/* Move Table */}
      <div
        ref={scrollRef}
        data-testid="move-list"
        className="flex-1 overflow-y-auto px-2 py-2 min-h-[112px] sm:min-h-[160px] max-h-[300px] lg:max-h-none"
      >
        {rows.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#8B8883] py-8 text-center">
            No moves played yet. White moves first.
          </div>
        ) : (
          <div className="flex flex-col text-sm font-mono tabular-nums">
            {rows.map((row) => (
              <div
                key={row.moveNumber}
                className="grid grid-cols-[40px_1fr_1fr] items-center rounded-[3px] odd:bg-white/[0.02]"
              >
                <span className="px-2 py-1 text-xs text-[#7F7C77]">{row.moveNumber}.</span>
                <button
                  type="button"
                  onClick={() => onSelectPly(row.white.ply === moves.length ? null : row.white.ply)}
                  className={`text-left px-2 py-1 rounded-[3px] transition-colors ${
                    currentPly === row.white.ply
                      ? 'bg-[#48443E] text-white font-semibold'
                      : 'text-[#EAE7E1] hover:bg-white/10'
                  }`}
                >
                  {row.white.san}
                </button>
                {row.black ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectPly(row.black!.ply === moves.length ? null : row.black!.ply)
                    }
                    className={`text-left px-2 py-1 rounded-[3px] transition-colors ${
                      currentPly === row.black.ply
                        ? 'bg-[#48443E] text-white font-semibold'
                        : 'text-[#EAE7E1] hover:bg-white/10'
                    }`}
                  >
                    {row.black.san}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Playback / History Navigation */}
      <div className="grid grid-cols-4 gap-1 p-2 border-t border-white/10 bg-[#211F1C]">
        <button
          type="button"
          aria-label="First position"
          disabled={moves.length === 0 || currentPly === 0}
          onClick={() => onSelectPly(0)}
          className="py-1.5 flex items-center justify-center rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <ChevronFirst className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Previous move"
          disabled={moves.length === 0 || currentPly === 0}
          onClick={() => onSelectPly(Math.max(0, currentPly - 1))}
          className="py-1.5 flex items-center justify-center rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Next move"
          disabled={moves.length === 0 || currentPly >= moves.length}
          onClick={() => {
            const next = currentPly + 1;
            onSelectPly(next >= moves.length ? null : next);
          }}
          className="py-1.5 flex items-center justify-center rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Latest position"
          disabled={moves.length === 0 || viewPly === null}
          onClick={() => onSelectPly(null)}
          className="py-1.5 flex items-center justify-center rounded text-[#B8B5B0] hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors"
        >
          <ChevronLast className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
