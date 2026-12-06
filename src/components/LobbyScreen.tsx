import { useEffect, useState } from 'react';
import { Palette, Play, Users, Hash, Crown, Cpu, Sparkles } from 'lucide-react';
import {
  BOARD_THEMES,
  TIME_CONTROLS,
  type BoardCustomization,
  type PreferredColor,
  type TimeControlId,
} from '../shared/chessTypes';
import { AI_DIFFICULTIES, type AiDifficultyId } from '../shared/stockfishUci';
import { normalizeRoomCode } from '../shared/chessLogic';
import {
  VARIANT_CATALOG,
  isFourPlayerVariant,
  type ChessVariantId,
  type VariantOpponentMode,
} from '../variants/variantTypes';
import { VariantIconSvg } from './variants/VariantIcons';
import { ChessBoard } from './ChessBoard';

const PREVIEW_FEN = 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

interface LobbyScreenProps {
  initialTab: 'create' | 'join' | 'ai' | 'variants';
  initialRoomCode: string;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  customization: BoardCustomization;
  onQuickThemeChange: (themeId: BoardCustomization['themeId']) => void;
  onOpenCustomizer: () => void;
  onCreateRoom: (preferredColor: PreferredColor, timeControl: TimeControlId) => void;
  onJoinRoom: (code: string) => void;
  onStartAi: (preferredColor: PreferredColor, difficulty: AiDifficultyId) => void;
  onStartVariant: (
    variantId: ChessVariantId,
    opponentMode: VariantOpponentMode,
    preferredColor: PreferredColor
  ) => void;
  onStartLocal: () => void;
  wsConnected: boolean;
  errorMessage: string | null;
  isBusy: boolean;
}

export function LobbyScreen({
  initialTab,
  initialRoomCode,
  playerName,
  onPlayerNameChange,
  customization,
  onQuickThemeChange,
  onOpenCustomizer,
  onCreateRoom,
  onJoinRoom,
  onStartAi,
  onStartVariant,
  onStartLocal,
  wsConnected,
  errorMessage,
  isBusy,
}: LobbyScreenProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'join' | 'ai' | 'variants'>(initialTab);
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('random');
  const [timeControl, setTimeControl] = useState<TimeControlId>('blitz_5_3');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficultyId>('club');
  const [selectedVariant, setSelectedVariant] = useState<ChessVariantId>('four_player');
  const [variantOpponent, setVariantOpponent] = useState<VariantOpponentMode>('online');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (activeTab === 'create') {
          onCreateRoom(preferredColor, timeControl);
        } else if (activeTab === 'ai') {
          onStartAi(preferredColor, aiDifficulty);
        } else if (activeTab === 'variants') {
          onStartVariant(selectedVariant, variantOpponent, preferredColor);
        } else {
          const cleaned = normalizeRoomCode(joinCode);
          if (cleaned.length >= 4) onJoinRoom(cleaned);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    preferredColor,
    timeControl,
    aiDifficulty,
    selectedVariant,
    variantOpponent,
    joinCode,
    onCreateRoom,
    onJoinRoom,
    onStartAi,
    onStartVariant,
  ]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onCreateRoom(preferredColor, timeControl);
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (cleaned.length < 4) {
      setLocalError('Enter a valid room code (at least 4 characters).');
      return;
    }
    setLocalError(null);
    onJoinRoom(cleaned);
  };

  const visibleError = localError || errorMessage;

  return (
    <main className="min-h-screen w-full bg-[#302E2B] text-[#F1F0ED] flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-[1160px] grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_minmax(340px,440px)] gap-8 lg:gap-12 items-center justify-center">
        {/* Left: Interactive Chess.com Centerpiece Board */}
        <section aria-label="Board theme preview" className="flex flex-col gap-3 w-full max-w-[560px] mx-auto">
          <div className="pointer-events-none">
            <ChessBoard
              fen={PREVIEW_FEN}
              orientation="w"
              canInteract={false}
              allowedColor={null}
              lastMove={{ from: 'f1', to: 'c4' }}
              inCheck={false}
              customization={customization}
              onMove={() => {}}
            />
          </div>

          {/* Quick Theme Strip beneath board */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {BOARD_THEMES.map((theme) => {
                const isSelected = customization.themeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    aria-label={`Select ${theme.name} board theme`}
                    aria-pressed={isSelected}
                    onClick={() => onQuickThemeChange(theme.id)}
                    className={`w-7 h-7 rounded-[4px] grid grid-cols-2 overflow-hidden border transition-transform ${
                      isSelected
                        ? 'border-[#81B64C] ring-2 ring-[#81B64C]/60 scale-105'
                        : 'border-white/15 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <span style={{ backgroundColor: theme.lightSquare }} />
                    <span style={{ backgroundColor: theme.darkSquare }} />
                    <span style={{ backgroundColor: theme.darkSquare }} />
                    <span style={{ backgroundColor: theme.lightSquare }} />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenCustomizer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-[#262421] hover:bg-[#3A3733] border border-white/10 text-xs font-medium text-[#EAE7E1] transition-colors whitespace-nowrap shrink-0"
            >
              <Palette className="w-3.5 h-3.5 text-[#81B64C]" aria-hidden="true" />
              Customize Board
            </button>
          </div>
        </section>

        {/* Right: Title & WebSocket Room Controls */}
        <section className="w-full max-w-[440px] mx-auto bg-[#262421] border border-white/10 rounded-lg p-6 sm:p-7 shadow-2xl">
          {/* Bespoke Emblem + Wordmark */}
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-[6px] bg-[#81B64C] flex items-center justify-center text-[#1B2412] shrink-0">
              <Crown className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-[28px] font-extrabold tracking-tight text-white leading-tight">
                Crown &amp; Square
              </h1>
              <p className="text-xs text-[#A3A09B] flex items-center gap-1.5">
                <span>Live Room Chess</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      wsConnected ? 'bg-[#81B64C]' : 'bg-[#D99B26]'
                    }`}
                  />
                  {wsConnected ? 'Server Ready' : 'Connecting…'}
                </span>
              </p>
            </div>
          </div>

          {/* Segmented Tabs: Create Room, Join Code, Play AI, Variants */}
          <div
            role="tablist"
            aria-label="Game mode"
            className="grid grid-cols-4 gap-1 p-1 bg-[#1B1917] rounded-[6px] border border-white/10 mt-5 mb-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'create'}
              onClick={() => {
                setActiveTab('create');
                setLocalError(null);
              }}
              className={`py-2 px-1.5 rounded-[4px] text-[11px] sm:text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                activeTab === 'create'
                  ? 'bg-[#36332E] text-white'
                  : 'text-[#A3A09B] hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
              Create
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'join'}
              onClick={() => {
                setActiveTab('join');
                setLocalError(null);
              }}
              className={`py-2 px-1.5 rounded-[4px] text-[11px] sm:text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                activeTab === 'join'
                  ? 'bg-[#36332E] text-white'
                  : 'text-[#A3A09B] hover:text-white'
              }`}
            >
              <Hash className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
              Join Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ai'}
              onClick={() => {
                setActiveTab('ai');
                setLocalError(null);
              }}
              className={`py-2 px-1.5 rounded-[4px] text-[11px] sm:text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                activeTab === 'ai'
                  ? 'bg-[#36332E] text-white'
                  : 'text-[#A3A09B] hover:text-white'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
              Play AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'variants'}
              onClick={() => {
                setActiveTab('variants');
                setLocalError(null);
              }}
              className={`py-2 px-1.5 rounded-[4px] text-[11px] sm:text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 ${
                activeTab === 'variants'
                  ? 'bg-[#36332E] text-white'
                  : 'text-[#A3A09B] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 hidden sm:inline" aria-hidden="true" />
              Variants
            </button>
          </div>

          {/* Shared Player Name Field */}
          <div className="mb-4">
            <label
              htmlFor="lobby-player-name"
              className="block text-xs font-semibold text-[#C8C5C0] mb-1.5"
            >
              Your Display Name
            </label>
            <input
              id="lobby-player-name"
              type="text"
              maxLength={24}
              placeholder="e.g. Magnus"
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[5px] bg-[#1B1917] border border-white/15 text-sm text-white placeholder-[#6D6A65] focus:outline-none focus:border-[#81B64C]"
            />
          </div>

          {activeTab === 'create' ? (
            <form onSubmit={handleCreateSubmit} className="flex flex-col gap-4">
              {/* Side Selector */}
              <div>
                <span className="block text-xs font-semibold text-[#C8C5C0] mb-1.5">
                  Play As
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'random', label: 'Random' },
                      { id: 'w', label: 'White' },
                      { id: 'b', label: 'Black' },
                    ] as const
                  ).map((side) => (
                    <button
                      key={side.id}
                      type="button"
                      aria-pressed={preferredColor === side.id}
                      onClick={() => setPreferredColor(side.id)}
                      className={`py-2 px-3 rounded-[5px] text-xs font-semibold border transition-colors whitespace-nowrap ${
                        preferredColor === side.id
                          ? 'bg-[#383530] border-[#81B64C] text-white'
                          : 'bg-[#1F1D1A] border-white/10 text-[#B8B5B0] hover:text-white'
                      }`}
                    >
                      {side.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Control */}
              <div>
                <span className="block text-xs font-semibold text-[#C8C5C0] mb-1.5">
                  Time Control
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {TIME_CONTROLS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={timeControl === preset.id}
                      onClick={() => setTimeControl(preset.id)}
                      className={`py-2 px-2 rounded-[5px] text-xs font-semibold border transition-colors tabular-nums whitespace-nowrap ${
                        timeControl === preset.id
                          ? 'bg-[#383530] border-[#81B64C] text-white'
                          : 'bg-[#1F1D1A] border-white/10 text-[#B8B5B0] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleError && (
                <p role="alert" className="text-xs font-medium text-[#F27474] bg-[#B33430]/20 border border-[#B33430]/40 rounded-[5px] px-3 py-2">
                  {visibleError}
                </p>
              )}

              <button
                type="submit"
                data-start="true"
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-[6px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-60 text-[#141A0E] font-bold text-base shadow-[0_4px_0_#537B2C] active:translate-y-[1px] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                {isBusy ? 'Creating Room…' : 'Create Room'}
              </button>
            </form>
          ) : activeTab === 'join' ? (
            <form onSubmit={handleJoinSubmit} className="flex flex-col gap-4">
              <div>
                <label
                  htmlFor="join-room-code"
                  className="block text-xs font-semibold text-[#C8C5C0] mb-1.5"
                >
                  Room Code
                </label>
                <input
                  id="join-room-code"
                  type="text"
                  maxLength={10}
                  placeholder="e.g. CH7K2P"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(e.target.value.toUpperCase());
                    setLocalError(null);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#1B1917] border border-white/15 font-mono text-base font-bold tracking-[0.18em] uppercase text-white placeholder-[#6D6A65] focus:outline-none focus:border-[#81B64C]"
                />
              </div>

              {visibleError && (
                <p role="alert" className="text-xs font-medium text-[#F27474] bg-[#B33430]/20 border border-[#B33430]/40 rounded-[5px] px-3 py-2">
                  {visibleError}
                </p>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-[6px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-60 text-[#141A0E] font-bold text-base shadow-[0_4px_0_#537B2C] active:translate-y-[1px] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                {isBusy ? 'Joining Room…' : 'Join Room'}
              </button>
            </form>
          ) : activeTab === 'ai' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLocalError(null);
                onStartAi(preferredColor, aiDifficulty);
              }}
              className="flex flex-col gap-4"
            >
              {/* Side Selector */}
              <div>
                <span className="block text-xs font-semibold text-[#C8C5C0] mb-1.5">
                  Play As
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'random', label: 'Random' },
                      { id: 'w', label: 'White' },
                      { id: 'b', label: 'Black' },
                    ] as const
                  ).map((side) => (
                    <button
                      key={side.id}
                      type="button"
                      aria-pressed={preferredColor === side.id}
                      onClick={() => setPreferredColor(side.id)}
                      className={`py-2 px-3 rounded-[5px] text-xs font-semibold border transition-colors whitespace-nowrap ${
                        preferredColor === side.id
                          ? 'bg-[#383530] border-[#81B64C] text-white'
                          : 'bg-[#1F1D1A] border-white/10 text-[#B8B5B0] hover:text-white'
                      }`}
                    >
                      {side.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Difficulty Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[#C8C5C0]">
                    Stockfish Strength
                  </span>
                  <span className="text-[11px] text-[#8B8883]">
                    Stockfish 16 WASM
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {AI_DIFFICULTIES.map((diff) => (
                    <button
                      key={diff.id}
                      type="button"
                      aria-pressed={aiDifficulty === diff.id}
                      onClick={() => setAiDifficulty(diff.id)}
                      className={`py-2 px-2 rounded-[5px] border transition-colors flex flex-col items-center justify-center ${
                        aiDifficulty === diff.id
                          ? 'bg-[#383530] border-[#81B64C] text-white'
                          : 'bg-[#1F1D1A] border-white/10 text-[#B8B5B0] hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-semibold whitespace-nowrap">{diff.label}</span>
                      <span className="text-[10px] text-[#8B8883] tabular-nums">{diff.eloHint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                data-start="true"
                className="w-full py-3 px-4 rounded-[6px] bg-[#81B64C] hover:bg-[#93C75D] text-[#141A0E] font-bold text-base shadow-[0_4px_0_#537B2C] active:translate-y-[1px] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                Start AI Match
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLocalError(null);
                onStartVariant(selectedVariant, variantOpponent, preferredColor);
              }}
              className="flex flex-col gap-3"
            >
              {/* Scrollable List of the 7 Variants matching the attached photo */}
              <div
                role="listbox"
                aria-label="Chess variants"
                className="flex flex-col gap-2 max-h-[275px] overflow-y-auto pr-1"
              >
                {VARIANT_CATALOG.map((item) => {
                  const isSelected = selectedVariant === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-variant-id={item.id}
                      onClick={() => setSelectedVariant(item.id)}
                      className={`w-full text-left p-2.5 rounded-[6px] border transition-colors flex items-center gap-3 ${
                        isSelected
                          ? 'bg-[#32302B] border-[#81B64C]'
                          : 'bg-[#1F1D1A] border-white/10 hover:bg-[#2A2723]'
                      }`}
                    >
                      <VariantIconSvg variant={item.id} className="w-10 h-10 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white leading-tight">
                          {item.name}
                        </div>
                        <div className="text-xs text-[#A3A09B] line-clamp-2 mt-0.5 leading-snug">
                          {item.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Opponent & Color Options */}
              <div className="flex flex-col gap-2 pt-0.5">
                <div className="grid grid-cols-3 rounded-[5px] bg-[#1B1917] p-0.5 border border-white/10">
                  {(
                    [
                      { id: 'online', label: 'Online' },
                      { id: 'bot', label: 'vs Bot' },
                      { id: 'pass_and_play', label: 'Local' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={variantOpponent === opt.id}
                      onClick={() => setVariantOpponent(opt.id)}
                      className={`py-1.5 text-xs font-semibold rounded-[4px] transition-colors whitespace-nowrap ${
                        variantOpponent === opt.id
                          ? 'bg-[#36332E] text-white'
                          : 'text-[#9E9B97] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {!isFourPlayerVariant(selectedVariant) &&
                (variantOpponent === 'bot' || variantOpponent === 'online') ? (
                  <div className="grid grid-cols-3 rounded-[5px] bg-[#1B1917] p-0.5 border border-white/10">
                    {(
                      [
                        { id: 'random', label: 'Random' },
                        { id: 'w', label: 'White' },
                        { id: 'b', label: 'Black' },
                      ] as const
                    ).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={preferredColor === c.id}
                        onClick={() => setPreferredColor(c.id)}
                        className={`py-1.5 text-xs font-semibold rounded-[4px] transition-colors whitespace-nowrap ${
                          preferredColor === c.id
                            ? 'bg-[#36332E] text-white'
                            : 'text-[#9E9B97] hover:text-white'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-center text-[11px] text-[#9E9B97] bg-[#1B1917] rounded-[5px] border border-white/10 py-1.5 px-2 whitespace-nowrap">
                    {isFourPlayerVariant(selectedVariant)
                      ? variantOpponent === 'online'
                        ? 'Online 4P Room (Up to 4 Players or Bots)'
                        : variantOpponent === 'bot'
                        ? 'You: Red vs 3 Bots'
                        : '4 Seats Local Pass & Play'
                      : 'White & Black Local Pass & Play'}
                  </div>
                )}
              </div>

              {visibleError && (
                <p role="alert" className="text-xs font-medium text-[#F27474] bg-[#B33430]/20 border border-[#B33430]/40 rounded-[5px] px-3 py-2">
                  {visibleError}
                </p>
              )}

              <button
                type="submit"
                data-start="true"
                disabled={variantOpponent === 'online' && isBusy}
                className="w-full py-3 px-4 rounded-[6px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-60 text-[#141A0E] font-bold text-base shadow-[0_4px_0_#537B2C] active:translate-y-[1px] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                {variantOpponent === 'online'
                  ? `Create ${VARIANT_CATALOG.find((v) => v.id === selectedVariant)?.name} Room`
                  : `Play ${VARIANT_CATALOG.find((v) => v.id === selectedVariant)?.name}`}
              </button>
            </form>
          )}

          {/* Secondary Local Practice Entry */}
          <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <span className="text-xs text-[#9E9B97]">Playing offline on one device?</span>
            <button
              type="button"
              onClick={onStartLocal}
              className="px-3 py-1.5 rounded-[5px] bg-[#322F2B] hover:bg-[#3F3B36] text-xs font-semibold text-[#EAE7E1] transition-colors whitespace-nowrap shrink-0"
            >
              Local Pass &amp; Play
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
