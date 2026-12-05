import { RotateCcw, X } from 'lucide-react';
import {
  BOARD_THEMES,
  DEFAULT_CUSTOMIZATION,
  type BoardCustomization,
  type CoordinatesMode,
  type PieceStyleId,
} from '../shared/chessTypes';
import { ChessPieceSvg } from './ChessPieceSvg';

interface BoardCustomizerProps {
  customization: BoardCustomization;
  onChange: (next: BoardCustomization) => void;
  onClose?: () => void;
  embedded?: boolean;
}

const PIECE_STYLE_OPTIONS: Array<{ id: PieceStyleId; label: string }> = [
  { id: 'neo', label: 'Neo Staunton' },
  { id: 'woodcut', label: 'Classic Wood' },
  { id: 'minimal', label: 'Minimalist' },
];

const COORDINATE_OPTIONS: Array<{ id: CoordinatesMode; label: string }> = [
  { id: 'inside', label: 'Inside' },
  { id: 'outside', label: 'Outside' },
  { id: 'off', label: 'Off' },
];

export function BoardCustomizer({ customization, onChange, onClose, embedded = false }: BoardCustomizerProps) {
  const update = (patch: Partial<BoardCustomization>) => {
    onChange({ ...customization, ...patch });
  };

  return (
    <div
      className={`bg-[#262421] p-5 text-[#F1F0ED] flex flex-col gap-5 ${
        embedded ? '' : 'border border-white/10 rounded-lg'
      }`}
      data-testid="board-customizer"
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight text-white">
            Customize Board
          </h2>
          <p className="text-xs text-[#A3A09B] mt-0.5">
            Themes and piece styles save automatically
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_CUSTOMIZATION)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#C8C5C0] hover:text-white bg-[#322F2B] hover:bg-[#3D3934] rounded transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
          {onClose && (
            <button
              type="button"
              aria-label="Close board customizer"
              onClick={onClose}
              className="p-1.5 text-[#A3A09B] hover:text-white rounded hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Board Theme Presets */}
      <div>
        <span className="block text-xs font-semibold text-[#C8C5C0] mb-2.5">
          Board Palette
        </span>
        <div className="grid grid-cols-2 gap-2">
          {BOARD_THEMES.map((theme) => {
            const active = customization.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => update({ themeId: theme.id })}
                aria-pressed={active}
                className={`flex items-center gap-2.5 p-2 rounded-[5px] text-left transition-colors border ${
                  active
                    ? 'bg-[#36332E] border-[#81B64C] text-white'
                    : 'bg-[#1F1D1A] border-white/10 text-[#C8C5C0] hover:bg-[#2E2B27] hover:text-white'
                }`}
              >
                {/* 2x2 Mini Board Swatch */}
                <span
                  aria-hidden="true"
                  className="grid grid-cols-2 w-7 h-7 rounded-[3px] overflow-hidden shrink-0 border border-black/30"
                >
                  <span style={{ backgroundColor: theme.lightSquare }} />
                  <span style={{ backgroundColor: theme.darkSquare }} />
                  <span style={{ backgroundColor: theme.darkSquare }} />
                  <span style={{ backgroundColor: theme.lightSquare }} />
                </span>
                <span className="text-xs font-medium truncate">{theme.name}</span>
              </button>
            );
          })}

          {/* Custom Color Mode Button */}
          <button
            type="button"
            onClick={() => update({ themeId: 'custom' })}
            aria-pressed={customization.themeId === 'custom'}
            className={`flex items-center gap-2.5 p-2 rounded-[5px] text-left transition-colors border ${
              customization.themeId === 'custom'
                ? 'bg-[#36332E] border-[#81B64C] text-white'
                : 'bg-[#1F1D1A] border-white/10 text-[#C8C5C0] hover:bg-[#2E2B27] hover:text-white'
            }`}
          >
            <span
              aria-hidden="true"
              className="grid grid-cols-2 w-7 h-7 rounded-[3px] overflow-hidden shrink-0 border border-black/30"
            >
              <span style={{ backgroundColor: customization.customLight }} />
              <span style={{ backgroundColor: customization.customDark }} />
              <span style={{ backgroundColor: customization.customDark }} />
              <span style={{ backgroundColor: customization.customLight }} />
            </span>
            <span className="text-xs font-medium truncate">Custom Colors</span>
          </button>
        </div>

        {/* Custom Color Pickers */}
        {customization.themeId === 'custom' && (
          <div className="mt-3 p-3 rounded-[5px] bg-[#1D1B18] border border-white/10 grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5 text-xs text-[#C8C5C0]">
              <span>Light Squares</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Custom light square color"
                  value={customization.customLight}
                  onChange={(e) => update({ customLight: e.target.value })}
                  className="w-8 h-8 rounded bg-transparent border border-white/20 cursor-pointer"
                />
                <span className="font-mono text-[11px] uppercase text-[#A3A09B]">
                  {customization.customLight}
                </span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[#C8C5C0]">
              <span>Dark Squares</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Custom dark square color"
                  value={customization.customDark}
                  onChange={(e) => update({ customDark: e.target.value })}
                  className="w-8 h-8 rounded bg-transparent border border-white/20 cursor-pointer"
                />
                <span className="font-mono text-[11px] uppercase text-[#A3A09B]">
                  {customization.customDark}
                </span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[#C8C5C0]">
              <span>Highlight</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Custom move highlight color"
                  value={customization.customHighlight}
                  onChange={(e) => update({ customHighlight: e.target.value })}
                  className="w-8 h-8 rounded bg-transparent border border-white/20 cursor-pointer"
                />
                <span className="font-mono text-[11px] uppercase text-[#A3A09B]">
                  {customization.customHighlight}
                </span>
              </div>
            </label>
          </div>
        )}
      </div>

      {/* Piece Set Style */}
      <div>
        <span className="block text-xs font-semibold text-[#C8C5C0] mb-2">
          Piece Style
        </span>
        <div className="grid grid-cols-3 gap-2">
          {PIECE_STYLE_OPTIONS.map((styleOpt) => {
            const active = customization.pieceStyle === styleOpt.id;
            return (
              <button
                key={styleOpt.id}
                type="button"
                onClick={() => update({ pieceStyle: styleOpt.id })}
                aria-pressed={active}
                className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-[5px] border transition-colors ${
                  active
                    ? 'bg-[#36332E] border-[#81B64C] text-white'
                    : 'bg-[#1F1D1A] border-white/10 text-[#C8C5C0] hover:bg-[#2E2B27] hover:text-white'
                }`}
              >
                <div className="w-9 h-9">
                  <ChessPieceSvg type="n" color="w" styleId={styleOpt.id} />
                </div>
                <span className="text-xs font-medium whitespace-nowrap">{styleOpt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Coordinates */}
      <div>
        <span className="block text-xs font-semibold text-[#C8C5C0] mb-2">
          Board Coordinates
        </span>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#1B1917] rounded-[5px] border border-white/10">
          {COORDINATE_OPTIONS.map((opt) => {
            const active = customization.coordinates === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => update({ coordinates: opt.id })}
                aria-pressed={active}
                className={`py-1.5 px-3 text-xs font-medium rounded-[4px] transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#383530] text-white'
                    : 'text-[#A3A09B] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggle Switches */}
      <div className="flex flex-col gap-2.5 pt-1 border-t border-white/10">
        <ToggleRow
          label="Show legal move indicators"
          checked={customization.showLegalMoves}
          onToggle={(val) => update({ showLegalMoves: val })}
        />
        <ToggleRow
          label="Board audio effects"
          checked={customization.soundEnabled}
          onToggle={(val) => update({ soundEnabled: val })}
        />
        <ToggleRow
          label="Always promote to Queen"
          checked={customization.autoQueen}
          onToggle={(val) => update({ autoQueen: val })}
        />
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
      <span className="text-sm text-[#D8D5D0]">{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="w-4 h-4 accent-[#81B64C] rounded cursor-pointer"
      />
    </label>
  );
}
