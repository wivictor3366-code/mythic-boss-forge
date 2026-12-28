import { useEffect, useRef, useState } from 'react';
import { Code2, Download, FileText, Pause, Play } from 'lucide-react';
import { renderSpriteSheetToCanvas } from '../engine/canvasRenderer';
import type {
  ColorThemePreset,
  RebuiltFrame,
  SpriteSheetConfig,
  SpriteSheetLayout,
} from '../engine/types';

interface SpriteSheetFullViewProps {
  frames: RebuiltFrame[];
  layout: SpriteSheetLayout;
  config: SpriteSheetConfig;
  theme: ColorThemePreset;
  activeSlot: number;
  isPlaying: boolean;
  clipName: string;
  onTogglePlay: () => void;
  onSelectSlot: (slot: number) => void;
  onChangeConfig: (patch: Partial<SpriteSheetConfig>) => void;
  onExportPng: () => void;
  onExportJson: () => void;
  onExportTxt: () => void;
}

export function SpriteSheetFullView({
  frames,
  layout,
  config,
  theme,
  activeSlot,
  isPlaying,
  clipName,
  onTogglePlay,
  onSelectSlot,
  onChangeConfig,
  onExportPng,
  onExportJson,
  onExportTxt,
}: SpriteSheetFullViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [highlightPlayhead, setHighlightPlayhead] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || frames.length === 0) return;
    renderSpriteSheetToCanvas(
      canvas,
      frames,
      layout,
      theme,
      config,
      highlightPlayhead ? activeSlot : undefined
    );
  }, [frames, layout, theme, config, activeSlot, highlightPlayhead]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * layout.sheetWidth;
    const y = ((e.clientY - rect.top) / rect.height) * layout.sheetHeight;
    const col = Math.floor(x / layout.cellWidth);
    const row = Math.floor(y / layout.cellHeight);
    const slot = row * layout.columns + col;
    if (slot >= 0 && slot < frames.length) {
      onSelectSlot(slot);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sheet controls bar */}
      <section
        aria-label="Sprite sheet layout controls"
        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/8 bg-[#14171E] p-4"
      >
        <div>
          <h1 className="font-display text-lg font-semibold text-[#F1F3F5]">
            Master Sprite Sheet Atlas
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9AA5B8]">
            <span>{clipName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {layout.sheetWidth} × {layout.sheetHeight} px
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Cell {layout.cellWidth} × {layout.cellHeight} px
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {layout.columns}×{layout.rows} grid ({frames.length} cells)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
                <span>Pause Playhead</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
                <span>Animate Playhead</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onExportPng}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-3.5 py-2 text-xs font-semibold text-[#0E1014] hover:bg-[#EEB954] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PNG</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            <Code2 className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={onExportTxt}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
            <span>TXT</span>
          </button>
        </div>
      </section>

      {/* Parameter toolbar */}
      <div className="flex flex-wrap items-center gap-5 rounded-lg border border-white/8 bg-[#14171E] px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          <label htmlFor="sheet-cols-select" className="text-[#9AA5B8]">
            Columns
          </label>
          <select
            id="sheet-cols-select"
            value={config.columns}
            onChange={(e) => onChangeConfig({ columns: Number(e.target.value) })}
            className="rounded border border-white/12 bg-[#0E1014] px-2.5 py-1.5 font-mono text-xs text-[#F1F3F5]"
          >
            {[2, 4, 5, 6, 8, 12].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sheet-scale-select" className="text-[#9AA5B8]">
            Glyph Size
          </label>
          <select
            id="sheet-scale-select"
            value={config.cellFontSize}
            onChange={(e) => onChangeConfig({ cellFontSize: Number(e.target.value) })}
            className="rounded border border-white/12 bg-[#0E1014] px-2.5 py-1.5 font-mono text-xs text-[#F1F3F5]"
          >
            {[4, 6, 8, 10].map((px) => (
              <option key={px} value={px}>
                {px}px
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sheet-pad-select" className="text-[#9AA5B8]">
            Padding
          </label>
          <select
            id="sheet-pad-select"
            value={config.padding}
            onChange={(e) => onChangeConfig({ padding: Number(e.target.value) })}
            className="rounded border border-white/12 bg-[#0E1014] px-2.5 py-1.5 font-mono text-xs text-[#F1F3F5]"
          >
            {[0, 4, 8, 16].map((px) => (
              <option key={px} value={px}>
                {px}px
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2 text-[#C9D1DF] cursor-pointer">
          <input
            type="checkbox"
            checked={config.showGrid}
            onChange={(e) => onChangeConfig({ showGrid: e.target.checked })}
            className="h-3.5 w-3.5 accent-[#E5A93B]"
          />
          <span>Cell Grid</span>
        </label>

        <label className="flex items-center gap-2 text-[#C9D1DF] cursor-pointer">
          <input
            type="checkbox"
            checked={config.showFrameNumbers}
            onChange={(e) => onChangeConfig({ showFrameNumbers: e.target.checked })}
            className="h-3.5 w-3.5 accent-[#E5A93B]"
          />
          <span>Frame Indices</span>
        </label>

        <label className="flex items-center gap-2 text-[#C9D1DF] cursor-pointer">
          <input
            type="checkbox"
            checked={config.transparentBg}
            onChange={(e) => onChangeConfig({ transparentBg: e.target.checked })}
            className="h-3.5 w-3.5 accent-[#E5A93B]"
          />
          <span>Transparent PNG</span>
        </label>

        <label className="flex items-center gap-2 text-[#C9D1DF] cursor-pointer">
          <input
            type="checkbox"
            checked={highlightPlayhead}
            onChange={(e) => setHighlightPlayhead(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#E5A93B]"
          />
          <span>Live Playhead Box</span>
        </label>
      </div>

      {/* Rendered sprite sheet canvas */}
      <div
        className={`overflow-auto rounded-lg border border-white/8 p-4 ${
          config.transparentBg ? 'checkerboard-bg' : 'bg-[#0B0D11]'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="master-spritesheet-canvas"
          onClick={handleCanvasClick}
          className="mx-auto block max-w-full h-auto cursor-pointer"
        />
      </div>
    </div>
  );
}
