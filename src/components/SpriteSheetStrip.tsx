import { useEffect, useRef, useState } from 'react';
import { Check, Grid2X2 } from 'lucide-react';
import { drawRebuiltFrameToRect } from '../engine/canvasRenderer';
import type { ColorThemePreset, RebuiltFrame } from '../engine/types';

interface SpriteTileCanvasProps {
  frame: RebuiltFrame;
  theme: ColorThemePreset;
}

function SpriteTileCanvas({ frame, theme }: SpriteTileCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const w = 180;
    const h = 112;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = theme.stageBg;
    ctx.fillRect(0, 0, w, h);
    drawRebuiltFrameToRect(ctx, frame, theme, { x: 0, y: 0, w, h }, { padding: 6 });
  }, [frame, theme]);

  return <canvas ref={ref} className="block h-full w-full object-contain" />;
}

interface SpriteSheetStripProps {
  activeFrames: RebuiltFrame[];
  allRebuiltFrames: RebuiltFrame[];
  selectedIndices: number[];
  activeSlot: number;
  theme: ColorThemePreset;
  clipName: string;
  isAttackMode: boolean;
  onSelectSlot: (slot: number) => void;
  onToggleSourceFrame: (sourceIdx: number) => void;
  onOpenFullSheet: () => void;
}

const PHASE_SHORT: Record<NonNullable<RebuiltFrame['phase']>, string> = {
  windup: 'WIND',
  active: 'HIT',
  recovery: 'REC',
};

export function SpriteSheetStrip({
  activeFrames,
  allRebuiltFrames,
  selectedIndices,
  activeSlot,
  theme,
  clipName,
  isAttackMode,
  onSelectSlot,
  onToggleSourceFrame,
  onOpenFullSheet,
}: SpriteSheetStripProps) {
  const [stripView, setStripView] = useState<'active' | 'picker'>('active');
  const selectedSet = new Set(selectedIndices);
  const effectiveView = isAttackMode ? 'active' : stripView;

  return (
    <section
      aria-label="Sprite sheet frames set"
      className="flex flex-col border border-white/8 bg-[#14171E] rounded-lg overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-4 py-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="font-display text-sm font-semibold text-[#F1F3F5]">
            {isAttackMode ? 'Attack Frames Set' : 'Sprite Sheet Frames Set'}
          </h2>
          <p className="text-xs text-[#9AA5B8] font-mono tabular-nums">
            <span className="font-sans">{clipName}</span>
            <span aria-hidden="true"> · </span>
            <span>{activeFrames.length} frames</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isAttackMode && (
            <div
              role="group"
              aria-label="Frames strip mode"
              className="flex items-center rounded-md bg-[#0E1014] p-0.5 border border-white/8"
            >
              <button
                type="button"
                aria-pressed={effectiveView === 'active'}
                onClick={() => setStripView('active')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveView === 'active'
                    ? 'bg-[#222733] text-[#F1F3F5]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                Active Sheet ({activeFrames.length})
              </button>
              <button
                type="button"
                aria-pressed={effectiveView === 'picker'}
                onClick={() => setStripView('picker')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  effectiveView === 'picker'
                    ? 'bg-[#222733] text-[#F1F3F5]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                Curate All 48
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenFullSheet}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-2.5 py-1.5 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            <Grid2X2 className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
            <span>Open Atlas</span>
          </button>
        </div>
      </div>

      {effectiveView === 'active' ? (
        <div
          data-testid="active-spritesheet-grid"
          className={`grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 ${
            activeFrames.length <= 12 ? 'xl:grid-cols-6' : 'xl:grid-cols-8'
          }`}
        >
          {activeFrames.map((frame, slot) => {
            const isCurrent = slot === activeSlot;
            const phaseLabel = frame.phase ? PHASE_SHORT[frame.phase] : null;
            return (
              <button
                key={`${frame.id}-${slot}`}
                type="button"
                onClick={() => onSelectSlot(slot)}
                aria-label={`Jump to sprite frame ${slot + 1}${phaseLabel ? `, ${phaseLabel} phase` : ''}`}
                aria-current={isCurrent ? 'true' : undefined}
                className={`group relative flex flex-col overflow-hidden rounded-md border text-left focus-visible:outline-2 focus-visible:outline-[#E5A93B] ${
                  isCurrent
                    ? 'border-[#E5A93B] ring-1 ring-[#E5A93B]/70'
                    : frame.phase === 'active'
                      ? 'border-[#E5A93B]/35 hover:border-[#E5A93B]/65'
                      : 'border-white/8 hover:border-white/25'
                }`}
              >
                <div className="aspect-[180/112] w-full overflow-hidden">
                  <SpriteTileCanvas frame={frame} theme={theme} />
                </div>
                <div
                  className={`flex items-center justify-between px-2 py-1 text-[11px] font-mono tabular-nums ${
                    isCurrent
                      ? 'bg-[#E5A93B] text-[#0E1014] font-semibold'
                      : 'bg-[#101319] text-[#8E99AB] group-hover:text-[#D5DCE6]'
                  }`}
                >
                  <span>F{String(slot).padStart(2, '0')}</span>
                  {phaseLabel ? (
                    <span
                      className={
                        !isCurrent && frame.phase === 'active'
                          ? 'font-semibold text-[#E5A93B]'
                          : ''
                      }
                    >
                      {phaseLabel}
                    </span>
                  ) : (
                    <span>#{String(frame.id).padStart(2, '0')}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-4">
          <p className="mb-3 text-xs text-[#9AA5B8]">
            Click any of the 48 source frames to include or remove it from your custom sprite sheet. At least 1 frame stays selected.
          </p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
            {allRebuiltFrames.map((frame) => {
              const included = selectedSet.has(frame.id);
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => onToggleSourceFrame(frame.id)}
                  aria-pressed={included}
                  aria-label={`${included ? 'Remove' : 'Include'} source frame ${frame.id}`}
                  className={`relative flex flex-col overflow-hidden rounded-md border text-left transition-opacity ${
                    included
                      ? 'border-[#E5A93B]/80 opacity-100'
                      : 'border-white/8 opacity-45 hover:opacity-80'
                  }`}
                >
                  <div className="aspect-[180/112] w-full overflow-hidden">
                    <SpriteTileCanvas frame={frame} theme={theme} />
                  </div>
                  <div className="flex items-center justify-between bg-[#101319] px-1.5 py-1 text-[10px] font-mono tabular-nums text-[#C9D1DF]">
                    <span>#{String(frame.id).padStart(2, '0')}</span>
                    {included && (
                      <Check className="h-3 w-3 text-[#E5A93B]" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
