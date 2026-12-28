import { useEffect, useRef } from 'react';
import { Pause, Play } from 'lucide-react';
import { renderStageCanvas } from '../engine/canvasRenderer';
import { COLOR_THEME_PRESETS } from '../engine/presets';
import type { ColorThemePreset, RebuiltFrame } from '../engine/types';

interface CompareViewProps {
  originalFrame: RebuiltFrame | null;
  rebuiltFrame: RebuiltFrame | null;
  activeSlot: number;
  totalSlots: number;
  isPlaying: boolean;
  textSetName: string;
  charsetSummary: string;
  theme: ColorThemePreset;
  onTogglePlay: () => void;
  onSeekSlot: (slot: number) => void;
}

const SOURCE_REFERENCE_THEME = COLOR_THEME_PRESETS[1]; // Clean neutral Ivory Woodcut for raw source

export function CompareView({
  originalFrame,
  rebuiltFrame,
  activeSlot,
  totalSlots,
  isPlaying,
  textSetName,
  charsetSummary,
  theme,
  onTogglePlay,
  onSeekSlot,
}: CompareViewProps) {
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rebuiltCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (origCanvasRef.current && originalFrame) {
      renderStageCanvas(origCanvasRef.current, originalFrame, SOURCE_REFERENCE_THEME, {
        backdrop: 'stage',
        onionSkin: false,
        showGroundGuide: false,
      });
    }
    if (rebuiltCanvasRef.current && rebuiltFrame) {
      renderStageCanvas(rebuiltCanvasRef.current, rebuiltFrame, theme, {
        backdrop: 'stage',
        onionSkin: false,
        showGroundGuide: false,
      });
    }
  }, [originalFrame, rebuiltFrame, theme]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/8 bg-[#14171E] p-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#F1F3F5]">
            {rebuiltFrame?.phase
              ? 'Original Source vs. Rebuilt Attack Frame'
              : 'Original Source vs. Rebuilt Text Sprite'}
          </h1>
          <p className="mt-1 text-xs text-[#9AA5B8]">
            {rebuiltFrame?.phase
              ? `Synchronized playback comparing raw source pose #${String(originalFrame?.id ?? 0).padStart(2, '0')} against your synthesized ${textSetName} attack frame with lunge motion and strike VFX.`
              : `Synchronized playback comparing the attached 59-character ASCII griffin against your rebuilt ${textSetName} set.`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-3.5 py-2 text-xs font-semibold text-[#0E1014] hover:bg-[#EEB954] whitespace-nowrap shrink-0"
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

          <div className="flex items-center gap-2">
            <label
              htmlFor="compare-scrubber"
              className="font-mono text-xs tabular-nums text-[#9AA5B8] whitespace-nowrap"
            >
              Frame {String(activeSlot + 1).padStart(2, '0')}/{String(totalSlots).padStart(2, '0')}
            </label>
            <input
              id="compare-scrubber"
              type="range"
              min={0}
              max={Math.max(0, totalSlots - 1)}
              value={activeSlot}
              onChange={(e) => onSeekSlot(Number(e.target.value))}
              className="h-1.5 w-28 cursor-pointer accent-[#E5A93B]"
            />
          </div>
        </div>
      </div>

      {/* Synchronized Split Canvases */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="flex flex-col overflow-hidden rounded-lg border border-white/8 bg-[#14171E]">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5 text-xs">
            <span className="font-semibold text-[#F1F3F5]">Original Attached Text</span>
            <span className="font-mono text-[#8E99AB]">59 raw ASCII symbols</span>
          </div>
          <div className="h-[340px] sm:h-[400px] w-full">
            <canvas
              ref={origCanvasRef}
              data-testid="compare-original-canvas"
              className="block h-full w-full"
            />
          </div>
          {originalFrame && (
            <div className="border-t border-white/8 bg-[#0E1014] p-3">
              <p className="mb-1.5 text-[11px] font-medium text-[#8E99AB]">
                Raw text slice (rows 14-21):
              </p>
              <pre className="overflow-x-auto font-mono text-[10px] leading-tight text-[#9AA5B8]">
                {originalFrame.lines.slice(14, 21).join('\n')}
              </pre>
            </div>
          )}
        </section>

        <section className="flex flex-col overflow-hidden rounded-lg border border-[#E5A93B]/35 bg-[#14171E]">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5 text-xs">
            <span className="font-semibold text-[#F2C76E]">
              {rebuiltFrame?.phase ? `Rebuilt Attack · ${textSetName}` : `Rebuilt · ${textSetName}`}
            </span>
            <span className="font-mono text-[#9AA5B8] truncate max-w-[200px]">
              {charsetSummary}
            </span>
          </div>
          <div className="h-[340px] sm:h-[400px] w-full">
            <canvas
              ref={rebuiltCanvasRef}
              data-testid="compare-rebuilt-canvas"
              className="block h-full w-full"
            />
          </div>
          {rebuiltFrame && (
            <div className="border-t border-white/8 bg-[#0E1014] p-3">
              <p className="mb-1.5 text-[11px] font-medium text-[#E5A93B]">
                Rebuilt text slice ({rebuiltFrame.rows > 60 ? 'rows 24-31' : 'rows 14-21'}):
              </p>
              <pre className="overflow-x-auto font-mono text-[10px] leading-tight text-[#E5C98B]">
                {(rebuiltFrame.rows > 60
                  ? rebuiltFrame.lines.slice(24, 31)
                  : rebuiltFrame.lines.slice(14, 21)
                ).join('\n')}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
