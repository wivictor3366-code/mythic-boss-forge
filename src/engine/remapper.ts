import type {
  ColorThemePreset,
  LoopMode,
  NormalizedFrame,
  RebuildOptions,
  RebuiltFrame,
} from './types';

function clamp01(v: number): number {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

/**
 * Splits a Unicode string cleanly into code points (preserving Braille, Greek, Blocks, etc.).
 */
export function splitGlyphs(str: string): string[] {
  return Array.from(str);
}

/**
 * Applies contrast curve and optional density inversion to a non-zero source density.
 */
export function adjustDensity(
  rawDensity: number,
  contrast: number,
  invertDensity: boolean
): number {
  if (rawDensity <= 0) return 0;
  let d = invertDensity ? 1.05 - rawDensity : rawDensity;
  // Contrast pivot around mid-tone 0.5
  d = (d - 0.5) * contrast + 0.5;
  return clamp01(Math.max(0.08, d));
}

/**
 * Rebuilds a single normalized griffin frame using the selected text set and shading options.
 */
export function rebuildFrame(
  frame: NormalizedFrame,
  options: RebuildOptions
): RebuiltFrame {
  const { rows, cols, lines: srcLines, densities } = frame;
  const { mode, chars, contrast, invertDensity, minDensityThreshold, flipX } = options;

  const outLines: string[] = new Array(rows);
  const shades = new Float32Array(rows * cols);
  let activeCells = 0;

  // Prepare glyph arrays for ramp or word-flow
  const trimmedGlyphs = splitGlyphs(chars.replace(/\r?\n/g, ''));
  const rampGlyphs = trimmedGlyphs.length > 0 ? trimmedGlyphs : ['·', '░', '▒', '▓', '█'];

  // For word-flow, convert whitespace to middle dots and ensure clean separation between repeats
  const rawFlow = chars.replace(/\r?\n/g, '').trim();
  let normalizedFlow = rawFlow.replace(/\s+/g, '·');
  if (normalizedFlow.length > 0 && /·/.test(normalizedFlow) && !/[·\-/|.,:;!]$/.test(normalizedFlow)) {
    normalizedFlow += '·';
  }
  const flowGlyphs =
    normalizedFlow.length > 0
      ? splitGlyphs(normalizedFlow)
      : splitGlyphs('GRIFFIN·');

  let flowCursor = 0;

  for (let r = 0; r < rows; r++) {
    const srcLine = srcLines[r];
    let outRow = '';

    for (let c = 0; c < cols; c++) {
      const srcCol = flipX ? cols - 1 - c : c;
      const idx = r * cols + srcCol;
      const outIdx = r * cols + c;
      const rawDensity = densities[idx];

      if (rawDensity <= 0 || rawDensity < minDensityThreshold) {
        outRow += ' ';
        shades[outIdx] = 0;
        continue;
      }

      const shaded = adjustDensity(rawDensity, contrast, invertDensity);
      shades[outIdx] = shaded;
      activeCells++;

      if (mode === 'original') {
        outRow += srcLine[srcCol] ?? ' ';
      } else if (mode === 'ramp') {
        const rampIdx = Math.min(
          rampGlyphs.length - 1,
          Math.floor(shaded * rampGlyphs.length)
        );
        outRow += rampGlyphs[rampIdx];
      } else {
        // Word-flow mode: stream user text across non-empty silhouette cells
        // Use lowercase for softer highlight feathers and uppercase for bold core mass
        const baseGlyph = flowGlyphs[flowCursor % flowGlyphs.length];
        flowCursor++;
        if (shaded < 0.42 && /[A-Z]/.test(baseGlyph)) {
          outRow += baseGlyph.toLowerCase();
        } else {
          outRow += baseGlyph;
        }
      }
    }

    outLines[r] = outRow;
  }

  return {
    id: frame.id,
    rows,
    cols,
    lines: outLines,
    shades,
    activeCells,
  };
}

/**
 * Picks one of the 4 ink stops in the color theme based on normalized cell shade [0..1].
 */
export function shadeToColor(shade: number, theme: ColorThemePreset): string {
  if (shade < 0.28) return theme.palette[0];
  if (shade < 0.56) return theme.palette[1];
  if (shade < 0.82) return theme.palette[2];
  return theme.palette[3];
}

/**
 * Computes the next playback slot index and direction for Loop, Ping-Pong, or Reverse playback.
 */
export function advancePlaybackSlot(
  currentSlot: number,
  totalSlots: number,
  loopMode: LoopMode,
  direction: 1 | -1
): { nextSlot: number; nextDirection: 1 | -1 } {
  if (totalSlots <= 1) {
    return { nextSlot: 0, nextDirection: 1 };
  }

  if (loopMode === 'loop') {
    return {
      nextSlot: (currentSlot + 1) % totalSlots,
      nextDirection: 1,
    };
  }

  if (loopMode === 'reverse') {
    return {
      nextSlot: (currentSlot - 1 + totalSlots) % totalSlots,
      nextDirection: -1,
    };
  }

  // Ping-pong mode
  const candidate = currentSlot + direction;
  if (candidate >= totalSlots) {
    return { nextSlot: Math.max(0, totalSlots - 2), nextDirection: -1 };
  }
  if (candidate < 0) {
    return { nextSlot: Math.min(totalSlots - 1, 1), nextDirection: 1 };
  }
  return { nextSlot: candidate, nextDirection: direction };
}
