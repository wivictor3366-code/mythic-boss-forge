import { Code2, Download, FileText, RotateCcw, Swords } from 'lucide-react';
import {
  COLOR_THEME_PRESETS,
  FRAME_CLIP_PRESETS,
  TEXT_SET_PRESETS,
} from '../engine/presets';
import type {
  AttackPreset,
  ColorThemePreset,
  CreatureId,
  RebuildOptions,
  SpriteSheetLayout,
  TextSetMode,
} from '../engine/types';

interface InspectorSidebarProps {
  creature: CreatureId;
  activePresetId: string;
  options: RebuildOptions;
  theme: ColorThemePreset;
  animationKind: 'attack' | 'clip';
  attackPresets: AttackPreset[];
  activeAttackId: string;
  activeClipId: string;
  isCustomSelection: boolean;
  sheetColumns: number;
  layout: SpriteSheetLayout;
  statusMessage: string | null;
  onSelectCreature: (creature: CreatureId) => void;
  onSelectTextPreset: (presetId: string) => void;
  onChangeCustomChars: (chars: string) => void;
  onChangeMode: (mode: TextSetMode) => void;
  onChangeContrast: (contrast: number) => void;
  onChangeThreshold: (threshold: number) => void;
  onToggleInvert: () => void;
  onSelectTheme: (themeId: string) => void;
  onSelectAttack: (attackId: string) => void;
  onSelectClip: (clipId: string) => void;
  onChangeColumns: (cols: number) => void;
  onResetDefaults: () => void;
  onExportPng: () => void;
  onExportJson: () => void;
  onExportTxt: () => void;
  onExportBossHtml: () => void;
}

export function InspectorSidebar({
  creature,
  activePresetId,
  options,
  theme,
  animationKind,
  attackPresets,
  activeAttackId,
  activeClipId,
  isCustomSelection,
  sheetColumns,
  layout,
  statusMessage,
  onSelectCreature,
  onSelectTextPreset,
  onChangeCustomChars,
  onChangeMode,
  onChangeContrast,
  onChangeThreshold,
  onToggleInvert,
  onSelectTheme,
  onSelectAttack,
  onSelectClip,
  onChangeColumns,
  onResetDefaults,
  onExportPng,
  onExportJson,
  onExportTxt,
  onExportBossHtml,
}: InspectorSidebarProps) {
  const activeAttack =
    attackPresets.find((a) => a.id === activeAttackId) ?? attackPresets[0];
  return (
    <aside
      aria-label="Text remapper and sprite sheet controls"
      className="flex w-full flex-col border border-white/8 bg-[#14171E] rounded-lg lg:w-[348px] lg:shrink-0"
    >
      {/* 0. Active Boss Rig Selector */}
      <div className="border-b border-white/8 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#F1F3F5]">
            Boss Creature Rig
          </h2>
          <span className="font-mono text-[11px] tabular-nums text-[#8E99AB]">
            {creature === 'phoenix'
              ? '5-part · solar wings'
              : creature === 'kraken'
                ? '7-part · 4 arms'
                : creature === 'hydra'
                  ? '8-limb · 3 heads'
                  : '7-limb · winged'}
          </span>
        </div>
        <div
          role="group"
          aria-label="Select boss creature"
          data-testid="creature-switcher"
          className="grid grid-cols-4 gap-1 rounded-md bg-[#0E1014] p-1 border border-white/8"
        >
          {(
            [
              { id: 'phoenix', label: 'Phoenix' },
              { id: 'kraken', label: 'Kraken' },
              { id: 'hydra', label: 'Hydra' },
              { id: 'griffin', label: 'Griffin' },
            ] as const
          ).map((item) => {
            const isSelected = creature === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCreature(item.id)}
                className={`rounded px-1.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E5A93B] ${
                  isSelected
                    ? 'bg-[#E5A93B] text-[#0E1014] font-semibold'
                    : 'text-[#9AA5B8] hover:text-[#F1F3F5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Text Set Selector */}
      <div className="border-b border-white/8 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#F1F3F5]">
            Rebuild Text Set
          </h2>
          <button
            type="button"
            onClick={onResetDefaults}
            aria-label="Reset rebuild settings to defaults"
            className="inline-flex items-center gap-1 text-xs text-[#8E99AB] transition-colors hover:text-[#F1F3F5]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {TEXT_SET_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTextPreset(preset.id)}
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#E5A93B] ${
                  isSelected
                    ? 'border-[#E5A93B]/75 bg-[#E5A93B]/10 text-[#F1F3F5]'
                    : 'border-white/6 bg-[#101319] text-[#B8C2D3] hover:border-white/15 hover:text-[#F1F3F5]'
                }`}
              >
                <span className="text-xs font-medium truncate">{preset.name}</span>
                <span className="font-mono text-[11px] text-[#E5A93B] shrink-0">
                  {preset.samplePreview}
                </span>
              </button>
            );
          })}
        </div>

        {/* Custom text & mode input */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="custom-text-input"
              className="text-xs font-medium text-[#C9D1DF]"
            >
              Custom Characters or Phrase
            </label>
            <div
              role="group"
              aria-label="Character mapping mode"
              className="flex items-center rounded bg-[#0E1014] p-0.5 border border-white/8"
            >
              {(
                [
                  { id: 'word-flow', label: 'Word Flow' },
                  { id: 'ramp', label: 'Ramp' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={options.mode === m.id}
                  onClick={() => onChangeMode(m.id)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    options.mode === m.id
                      ? 'bg-[#222733] text-[#F1F3F5]'
                      : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <input
            id="custom-text-input"
            type="text"
            value={options.mode === 'original' ? '' : options.chars}
            disabled={options.mode === 'original'}
            onChange={(e) => onChangeCustomChars(e.target.value)}
            placeholder={
              options.mode === 'original'
                ? 'Switch to Word Flow or Ramp to edit text'
                : 'Type any phrase or light-to-dark glyph ramp...'
            }
            className="w-full rounded-md border border-white/12 bg-[#0E1014] px-3 py-2 font-mono text-xs text-[#F1F3F5] placeholder:text-[#5F697D] focus:border-[#E5A93B] focus:outline-none disabled:opacity-50"
          />

          <p className="text-[11px] leading-relaxed text-[#8E99AB]">
            {options.mode === 'word-flow'
              ? `Streams your text across the ${creature} silhouette with density-driven casing and shading.`
              : options.mode === 'ramp'
                ? 'Maps source brightness from leftmost (sparse) to rightmost (dense) glyph.'
                : creature === 'phoenix'
                  ? 'Displaying the unmodified source characters from phoenix_865f210c.txt.'
                  : creature === 'kraken'
                    ? 'Displaying the unmodified source characters from kraken_7eac4235.txt.'
                    : creature === 'hydra'
                      ? 'Displaying the unmodified source characters from hydra_79abbedf.txt.'
                      : 'Displaying the unmodified source characters from griffin_03e9df7c.txt.'}
          </p>
        </div>

        {/* Contrast & dust threshold */}
        <div className="mt-4 space-y-3 border-t border-white/6 pt-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="contrast-slider" className="text-[#C9D1DF]">
                Shading Contrast
              </label>
              <span className="font-mono tabular-nums text-[#9AA5B8]">
                {options.contrast.toFixed(2)}×
              </span>
            </div>
            <input
              id="contrast-slider"
              type="range"
              min={0.6}
              max={1.8}
              step={0.05}
              value={options.contrast}
              onChange={(e) => onChangeContrast(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-[#E5A93B]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="threshold-slider" className="text-[#C9D1DF]">
                Trim Wind Specks
              </label>
              <span className="font-mono tabular-nums text-[#9AA5B8]">
                {Math.round(options.minDensityThreshold * 100)}%
              </span>
            </div>
            <input
              id="threshold-slider"
              type="range"
              min={0}
              max={0.35}
              step={0.05}
              value={options.minDensityThreshold}
              onChange={(e) => onChangeThreshold(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-[#E5A93B]"
            />
          </div>

          <label className="flex items-center justify-between gap-2 text-xs text-[#C9D1DF] cursor-pointer">
            <span>Invert Luminance Ramp</span>
            <input
              type="checkbox"
              checked={options.invertDensity}
              onChange={onToggleInvert}
              className="h-4 w-4 accent-[#E5A93B]"
            />
          </label>
        </div>
      </div>

      {/* 2. Ink Palette */}
      <div className="border-b border-white/8 p-4">
        <h2 className="mb-2.5 font-display text-sm font-semibold text-[#F1F3F5]">
          Ink Palette
        </h2>
        <div className="grid grid-cols-1 gap-1.5">
          {COLOR_THEME_PRESETS.map((preset) => {
            const isSelected = preset.id === theme.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTheme(preset.id)}
                className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-left transition-colors ${
                  isSelected
                    ? 'border-[#E5A93B]/75 bg-[#E5A93B]/10 text-[#F1F3F5]'
                    : 'border-white/6 bg-[#101319] text-[#B8C2D3] hover:border-white/15 hover:text-[#F1F3F5]'
                }`}
              >
                <span className="text-xs font-medium">{preset.name}</span>
                <span className="flex items-center gap-1" aria-hidden="true">
                  {preset.palette.map((hex) => (
                    <span
                      key={hex}
                      className="h-3 w-3 rounded-[2px] border border-white/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Animation Clip & Export */}
      <div className="p-4 space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#F1F3F5]">
              Animation Set
            </h2>
            <div
              role="group"
              aria-label="Animation category"
              className="flex items-center rounded bg-[#0E1014] p-0.5 border border-white/8"
            >
              <button
                type="button"
                aria-pressed={animationKind === 'attack'}
                onClick={() => onSelectAttack(activeAttackId)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  animationKind === 'attack'
                    ? 'bg-[#222733] text-[#F2C76E]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                Attacks
              </button>
              <button
                type="button"
                aria-pressed={animationKind === 'clip'}
                onClick={() => onSelectClip(activeClipId)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  animationKind === 'clip'
                    ? 'bg-[#222733] text-[#F1F3F5]'
                    : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                }`}
              >
                {creature === 'griffin' || creature === 'phoenix' ? 'Wing Cycles' : 'Idle Cycles'}
              </button>
            </div>
          </div>

          {animationKind === 'attack' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-1.5">
                {attackPresets.map((atk) => {
                  const isSelected = atk.id === activeAttackId;
                  return (
                    <button
                      key={atk.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectAttack(atk.id)}
                      className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'border-[#E5A93B]/75 bg-[#E5A93B]/10 text-[#F1F3F5]'
                          : 'border-white/6 bg-[#101319] text-[#B8C2D3] hover:border-white/15 hover:text-[#F1F3F5]'
                      }`}
                    >
                      <span className="text-xs font-medium truncate">{atk.name}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[#E5A93B] shrink-0">
                        {atk.frameCount}f
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-[#8E99AB]">
                {activeAttack.description}
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor="clip-select" className="sr-only">
                Wing cycle clip preset
              </label>
              <select
                id="clip-select"
                value={isCustomSelection ? 'custom' : activeClipId}
                onChange={(e) => {
                  if (e.target.value !== 'custom') onSelectClip(e.target.value);
                }}
                className="w-full rounded-md border border-white/12 bg-[#0E1014] px-3 py-2 text-xs text-[#F1F3F5] focus:border-[#E5A93B] focus:outline-none"
              >
                {FRAME_CLIP_PRESETS.map((clip) => (
                  <option key={clip.id} value={clip.id}>
                    {clip.name}
                  </option>
                ))}
                {isCustomSelection && (
                  <option value="custom">
                    Custom Selection ({layout.cells.length} frames)
                  </option>
                )}
              </select>
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-[#C9D1DF]">Sheet Columns</span>
            <span className="font-mono tabular-nums text-[#9AA5B8]">
              {layout.columns}×{layout.rows} · {layout.sheetWidth}×{layout.sheetHeight}px
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[4, 6, 8, 12].map((col) => (
              <button
                key={col}
                type="button"
                aria-pressed={sheetColumns === col}
                onClick={() => onChangeColumns(col)}
                className={`rounded-md border py-1.5 text-xs font-mono tabular-nums transition-colors ${
                  sheetColumns === col
                    ? 'border-[#E5A93B] bg-[#E5A93B]/15 text-[#F2C76E]'
                    : 'border-white/8 bg-[#101319] text-[#9AA5B8] hover:text-[#F1F3F5]'
                }`}
              >
                {col} cols
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-white/8 pt-3">
          <button
            type="button"
            onClick={onExportPng}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#E5A93B] px-4 py-2.5 text-xs font-semibold text-[#0E1014] transition-colors hover:bg-[#EEB954]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PNG Sprite Sheet</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
            >
              <Code2 className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
              <span>Atlas JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportTxt}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
            >
              <FileText className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
              <span>Rebuilt .txt</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExportBossHtml}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#E5A93B]/45 bg-[#E5A93B]/10 px-4 py-2 text-xs font-semibold text-[#F2C76E] transition-colors hover:bg-[#E5A93B]/18"
          >
            <Swords className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Standalone Boss .html</span>
          </button>

          {statusMessage && (
            <p role="status" className="text-center text-xs text-[#E5A93B]">
              {statusMessage}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
