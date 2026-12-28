import { useEffect, useRef } from 'react';
import {
  Bone,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FlipHorizontal2,
  Layers,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Swords,
  Target,
} from 'lucide-react';
import { renderStageCanvas } from '../engine/canvasRenderer';
import type {
  AttackPhase,
  AttackPreset,
  ColorThemePreset,
  LoopMode,
  RebuiltFrame,
  StageBackdrop,
} from '../engine/types';

interface StagePlayerProps {
  frames: RebuiltFrame[];
  activeSlot: number;
  isPlaying: boolean;
  fps: number;
  loopMode: LoopMode;
  flipX: boolean;
  onionSkin: boolean;
  showGroundGuide: boolean;
  showHitbox: boolean;
  showRig: boolean;
  isAttackMode: boolean;
  attackPresets: AttackPreset[];
  activeAttackId: string;
  backdrop: StageBackdrop;
  theme: ColorThemePreset;
  textSetName: string;
  onTogglePlay: () => void;
  onStepPrev: () => void;
  onStepNext: () => void;
  onSeekSlot: (slot: number) => void;
  onChangeFps: (fps: number) => void;
  onCycleLoopMode: () => void;
  onToggleFlipX: () => void;
  onToggleOnionSkin: () => void;
  onToggleGroundGuide: () => void;
  onToggleHitbox: () => void;
  onToggleRig: () => void;
  onSelectAttack: (attackId: string) => void;
  onTriggerAttack: () => void;
  onChangeBackdrop: (backdrop: StageBackdrop) => void;
}

const LOOP_LABELS: Record<LoopMode, string> = {
  loop: 'Loop',
  'ping-pong': 'Ping-Pong',
  reverse: 'Reverse',
};

const PHASE_LABELS: Record<AttackPhase, string> = {
  windup: 'Wind-up',
  active: 'Active Hit',
  recovery: 'Recovery',
};

export function StagePlayer({
  frames,
  activeSlot,
  isPlaying,
  fps,
  loopMode,
  flipX,
  onionSkin,
  showGroundGuide,
  showHitbox,
  showRig,
  isAttackMode,
  attackPresets,
  activeAttackId,
  backdrop,
  theme,
  textSetName,
  onTogglePlay,
  onStepPrev,
  onStepNext,
  onSeekSlot,
  onChangeFps,
  onCycleLoopMode,
  onToggleFlipX,
  onToggleOnionSkin,
  onToggleGroundGuide,
  onToggleHitbox,
  onToggleRig,
  onSelectAttack,
  onTriggerAttack,
  onChangeBackdrop,
}: StagePlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const safeSlot = Math.min(activeSlot, Math.max(0, frames.length - 1));
  const currentFrame = frames[safeSlot] ?? null;
  const prevFrame =
    frames.length > 1
      ? frames[(safeSlot - 1 + frames.length) % frames.length]
      : null;
  const nextFrame =
    frames.length > 1 ? frames[(safeSlot + 1) % frames.length] : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !currentFrame) return;

    const draw = () => {
      renderStageCanvas(canvas, currentFrame, theme, {
        backdrop,
        prevFrame,
        nextFrame,
        onionSkin,
        showGroundGuide,
        showHitbox: isAttackMode && showHitbox,
        showRig: isAttackMode && showRig,
      });
    };

    draw();

    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(container);
    return () => ro.disconnect();
  }, [
    currentFrame,
    prevFrame,
    nextFrame,
    theme,
    backdrop,
    onionSkin,
    showGroundGuide,
    showHitbox,
    showRig,
    isAttackMode,
  ]);

  return (
    <section
      aria-label="Animated boss sprite preview stage"
      className="flex flex-col border border-white/8 bg-[#14171E] rounded-lg overflow-hidden"
    >
      {/* Stage utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA5B8]">
          <span className="font-medium text-[#F1F3F5]">{textSetName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            Frame {String(safeSlot + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}
          </span>
          {currentFrame?.phase && (
            <>
              <span aria-hidden="true">·</span>
              <span
                data-testid="attack-phase-readout"
                className={
                  currentFrame.phase === 'active'
                    ? 'font-semibold text-[#F2C76E]'
                    : currentFrame.phase === 'windup'
                      ? 'font-medium text-[#C9D1DF]'
                      : 'text-[#8E99AB]'
                }
              >
                {PHASE_LABELS[currentFrame.phase]}
              </span>
            </>
          )}
          {currentFrame && (
            <>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono tabular-nums">
                {currentFrame.cols}×{currentFrame.rows} glyphs
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isAttackMode && (
            <>
              <button
                type="button"
                onClick={onToggleRig}
                aria-pressed={showRig}
                aria-label="Toggle articulated limb and head skeleton rig overlay"
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showRig
                    ? 'bg-[#38BDF8]/18 text-[#7DD3FC]'
                    : 'text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]'
                }`}
              >
                <Bone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rig</span>
              </button>

              <button
                type="button"
                onClick={onToggleHitbox}
                aria-pressed={showHitbox}
                aria-label="Toggle active combat hitbox overlay"
                className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  showHitbox
                    ? 'bg-[#DC5342]/22 text-[#FF8A7A]'
                    : 'text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]'
                }`}
              >
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hitbox</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleFlipX}
            aria-pressed={flipX}
            aria-label="Flip character horizontally"
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              flipX
                ? 'bg-[#E5A93B]/18 text-[#F2C76E]'
                : 'text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]'
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Flip</span>
          </button>

          <button
            type="button"
            onClick={onToggleOnionSkin}
            aria-pressed={onionSkin}
            aria-label="Toggle onion skin ghost frames"
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              onionSkin
                ? 'bg-[#E5A93B]/18 text-[#F2C76E]'
                : 'text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Onion</span>
          </button>

          <button
            type="button"
            onClick={onToggleGroundGuide}
            aria-pressed={showGroundGuide}
            aria-label="Toggle pivot and baseline guides"
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showGroundGuide
                ? 'bg-[#E5A93B]/18 text-[#F2C76E]'
                : 'text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Guides</span>
          </button>

          <div
            role="group"
            aria-label="Stage backdrop"
            className="flex items-center rounded-md bg-[#0E1014] p-0.5 border border-white/8"
          >
            {(
              [
                { id: 'stage', label: 'Ink' },
                { id: 'checkerboard', label: 'Alpha' },
                { id: 'parchment', label: 'Paper' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={backdrop === opt.id}
                onClick={() => onChangeBackdrop(opt.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  backdrop === opt.id
                    ? 'bg-[#222733] text-[#F1F3F5]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Attack Move Quick Selector Bar */}
      {isAttackMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-[#101319] px-4 py-2">
          <div
            role="group"
            aria-label="Attack animation moves"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-medium text-[#8E99AB]">
              <Swords className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
              <span>Attack</span>
            </span>
            {attackPresets.map((atk) => {
              const selected = atk.id === activeAttackId;
              return (
                <button
                  key={atk.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectAttack(atk.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selected
                      ? 'bg-[#E5A93B]/18 text-[#F2C76E] border border-[#E5A93B]/50'
                      : 'border border-white/6 bg-[#14171E] text-[#9AA5B8] hover:border-white/15 hover:text-[#F1F3F5]'
                  }`}
                >
                  {atk.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onTriggerAttack}
            className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-[#181C24] px-2.5 py-1 text-xs font-medium text-[#D5DCE6] hover:bg-[#222733] hover:text-white whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3 text-[#E5A93B]" aria-hidden="true" />
            <span>Replay Strike</span>
          </button>
        </div>
      )}

      {/* Main animated canvas viewport */}
      <div
        ref={containerRef}
        className={`relative w-full h-[320px] sm:h-[400px] lg:h-[440px] ${
          backdrop === 'checkerboard' ? 'checkerboard-bg' : ''
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="griffin-stage-canvas"
          data-frame-slot={safeSlot}
          data-source-frame={currentFrame?.id ?? 0}
          data-phase={currentFrame?.phase ?? 'clip'}
          data-playing={isPlaying ? 'true' : 'false'}
          className="block h-full w-full"
        />
      </div>

      {/* Combat phase frame timeline strip (attack mode only) */}
      {isAttackMode && frames.length > 0 && (
        <div
          aria-label="Attack combat phase timeline"
          className="border-t border-white/8 bg-[#101319] px-4 py-2.5"
        >
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8E99AB]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-[#55637A]" aria-hidden="true" />
                <span>Wind-up</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-[#E5A93B]" aria-hidden="true" />
                <span className="text-[#D5DCE6]">Active Hit</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-[1px] bg-[#30394A]" aria-hidden="true" />
                <span>Recovery</span>
              </span>
            </div>
            <span className="font-mono tabular-nums text-[#9AA5B8]">
              {currentFrame?.durationScale && currentFrame.durationScale > 1.3
                ? `Hitstop ${currentFrame.durationScale.toFixed(2)}×`
                : currentFrame?.hitbox
                  ? 'Hitbox Active'
                  : 'No Hitbox'}
            </span>
          </div>

          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${frames.length}, minmax(0, 1fr))`,
            }}
          >
            {frames.map((frame, slot) => {
              const isCurrent = slot === safeSlot;
              const phase = frame.phase ?? 'recovery';
              const baseColor =
                phase === 'active'
                  ? isCurrent
                    ? 'bg-[#F2C76E] text-[#0E1014]'
                    : 'bg-[#E5A93B]/35 text-[#F2C76E] hover:bg-[#E5A93B]/55'
                  : phase === 'windup'
                    ? isCurrent
                      ? 'bg-[#9AA5B8] text-[#0E1014]'
                      : 'bg-[#2C3445] text-[#C9D1DF] hover:bg-[#3A445A]'
                    : isCurrent
                      ? 'bg-[#7D889C] text-[#0E1014]'
                      : 'bg-[#1A1F29] text-[#8E99AB] hover:bg-[#252C3A]';
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => onSeekSlot(slot)}
                  aria-label={`Attack frame ${slot + 1}: ${PHASE_LABELS[phase]}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={`h-6 rounded-[3px] font-mono text-[10px] font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-[#E5A93B] ${baseColor}`}
                >
                  {String(slot).padStart(2, '0')}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Playback transport bar */}
      <div className="flex flex-wrap items-center gap-3 border-t border-white/8 bg-[#11141A] px-4 py-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onStepPrev}
            aria-label="Previous frame"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-[#181C24] text-[#D5DCE6] transition-colors hover:bg-[#222733] hover:text-white focus-visible:outline-2 focus-visible:outline-[#E5A93B]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#E5A93B] px-3.5 text-xs font-semibold text-[#0E1014] transition-colors hover:bg-[#EEB954] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93B]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepNext}
            aria-label="Next frame"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/10 bg-[#181C24] text-[#D5DCE6] transition-colors hover:bg-[#222733] hover:text-white focus-visible:outline-2 focus-visible:outline-[#E5A93B]"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Frame scrubber */}
        <div className="flex min-w-[140px] flex-1 items-center gap-2.5">
          <label htmlFor="frame-scrubber" className="sr-only">
            Timeline frame scrubber
          </label>
          <input
            id="frame-scrubber"
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={safeSlot}
            onChange={(e) => onSeekSlot(Number(e.target.value))}
            className="h-1.5 w-full cursor-pointer accent-[#E5A93B]"
          />
        </div>

        {/* FPS & Loop controls */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="fps-slider"
              className="text-xs font-mono tabular-nums text-[#9AA5B8] whitespace-nowrap"
            >
              {fps} FPS
            </label>
            <input
              id="fps-slider"
              type="range"
              min={4}
              max={30}
              value={fps}
              onChange={(e) => onChangeFps(Number(e.target.value))}
              className="h-1.5 w-20 cursor-pointer accent-[#E5A93B]"
            />
          </div>

          <button
            type="button"
            onClick={onCycleLoopMode}
            aria-label={`Playback loop mode: ${LOOP_LABELS[loopMode]}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            <Repeat className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
            <span>{LOOP_LABELS[loopMode]}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

