import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import type { RebuiltFrame, SpriteAtlasJson } from '../engine/types';

interface AtlasJsonViewProps {
  atlas: SpriteAtlasJson;
  activeFrame: RebuiltFrame | null;
  onExportJson: () => void;
  onExportTxt: () => void;
}

export function AtlasJsonView({
  atlas,
  activeFrame,
  onExportJson,
  onExportTxt,
}: AtlasJsonViewProps) {
  const [copiedKey, setCopiedKey] = useState<'json' | 'txt' | null>(null);

  const jsonText = JSON.stringify(atlas, null, 2);
  const frameText = activeFrame ? activeFrame.lines.join('\n') : '';

  const handleCopy = async (key: 'json' | 'txt', content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be blocked in restricted frames
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-white/8 bg-[#14171E] p-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#F1F3F5]">
            Game Engine Atlas JSON & Rebuilt Text
          </h1>
          <p className="mt-1 text-xs text-[#9AA5B8]">
            Ready for Phaser, PixiJS, Godot, or custom 2D engines—exact frame coordinates matching your exported PNG sprite sheet.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-3.5 py-2 text-xs font-semibold text-[#0E1014] hover:bg-[#EEB954] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download Atlas JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportTxt}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3.5 py-2 text-xs font-medium text-[#D5DCE6] hover:bg-[#222733] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
            <span>Download All Rebuilt .txt</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* JSON Atlas Pane */}
        <section className="flex flex-col overflow-hidden rounded-lg border border-white/8 bg-[#14171E]">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
            <span className="text-xs font-semibold text-[#F1F3F5]">
              griffin-atlas.json
            </span>
            <button
              type="button"
              onClick={() => handleCopy('json', jsonText)}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]"
            >
              {copiedKey === 'json' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
                  <span className="text-[#E5A93B]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy JSON</span>
                </>
              )}
            </button>
          </div>
          <pre
            data-testid="atlas-json-preview"
            className="h-[520px] overflow-auto bg-[#0C0E13] p-4 font-mono text-xs leading-relaxed text-[#C9D1DF] tabular-nums"
          >
            {jsonText}
          </pre>
        </section>

        {/* Current Rebuilt Frame Raw Text Pane */}
        <section className="flex flex-col overflow-hidden rounded-lg border border-white/8 bg-[#14171E]">
          <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
            <span className="text-xs font-semibold text-[#F1F3F5]">
              Active Rebuilt Frame (#{String(activeFrame?.id ?? 0).padStart(2, '0')})
            </span>
            <button
              type="button"
              onClick={() => handleCopy('txt', frameText)}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs text-[#9AA5B8] hover:bg-white/5 hover:text-[#F1F3F5]"
            >
              {copiedKey === 'txt' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
                  <span className="text-[#E5A93B]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Frame Text</span>
                </>
              )}
            </button>
          </div>
          <pre
            data-testid="rebuilt-frame-text-preview"
            className="h-[520px] overflow-auto bg-[#0C0E13] p-4 font-mono text-[9px] leading-[1.1] text-[#E5C98B]"
          >
            {frameText}
          </pre>
        </section>
      </div>
    </div>
  );
}
