import type { NormalizedFrame, ParsedSpriteSet } from './types';

/**
 * Calibrated optical ink density (0.0 - 1.0) for the 66 ASCII glyphs
 * present in the source griffin animation file.
 */
export const SOURCE_CHAR_DENSITY: Record<string, number> = {
  ' ': 0,
  '.': 0.1,
  '`': 0.11,
  '\'': 0.12,
  ',': 0.14,
  ':': 0.16,
  '-': 0.18,
  '~': 0.2,
  '^': 0.22,
  ';': 0.24,
  '"': 0.26,
  '!': 0.28,
  '_': 0.28,
  '|': 0.32,
  '/': 0.34,
  '\\': 0.34,
  '(': 0.36,
  ')': 0.36,
  '<': 0.38,
  '>': 0.38,
  '+': 0.4,
  '*': 0.42,
  '=': 0.44,
  '?': 0.46,
  '[': 0.48,
  ']': 0.48,
  '{': 0.5,
  '}': 0.5,
  '1': 0.5,
  'I': 0.5,
  'c': 0.52,
  's': 0.54,
  'z': 0.55,
  'x': 0.56,
  'o': 0.58,
  'L': 0.58,
  'T': 0.58,
  'J': 0.6,
  '7': 0.56,
  'C': 0.62,
  'V': 0.63,
  'Y': 0.64,
  '2': 0.65,
  '3': 0.66,
  '5': 0.68,
  '4': 0.68,
  '6': 0.7,
  '9': 0.7,
  'A': 0.72,
  'Z': 0.72,
  'U': 0.74,
  'O': 0.75,
  '0': 0.76,
  'K': 0.78,
  'R': 0.79,
  'X': 0.8,
  'H': 0.82,
  'N': 0.83,
  '%': 0.85,
  '$': 0.86,
  '8': 0.88,
  'B': 0.9,
  'Q': 0.92,
  'W': 0.94,
  'M': 0.96,
  '&': 0.97,
  '#': 0.98,
  '@': 1.0,
};

export function getSourceCharDensity(ch: string): number {
  if (!ch || ch === ' ') return 0;
  const known = SOURCE_CHAR_DENSITY[ch];
  if (known !== undefined) return known;
  // Reasonable fallback for any unexpected printable character
  return 0.55;
}

/**
 * Parses a multi-frame ASCII animation text file delimited by `--- <index>` headers
 * and normalizes every frame onto a shared tight bounding box so sprites never jitter.
 */
export function parseGriffinTxt(raw: string): ParsedSpriteSet {
  const parts = raw.split(/^--- (\d+)\r?\n/m);
  const rawFrames: Array<{ id: number; lines: string[] }> = [];
  const uniqueChars = new Set<string>();

  for (let i = 1; i < parts.length; i += 2) {
    const id = Number(parts[i]);
    const body = parts[i + 1] ?? '';
    const lines = body.split(/\r?\n/);
    rawFrames.push({ id, lines });
  }

  if (rawFrames.length === 0) {
    return {
      frames: [],
      rows: 0,
      cols: 0,
      sourceCharCount: 0,
      bbox: { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 },
    };
  }

  let minRow = Number.POSITIVE_INFINITY;
  let maxRow = 0;
  let minCol = Number.POSITIVE_INFINITY;
  let maxCol = 0;

  for (const frame of rawFrames) {
    for (let r = 0; r < frame.lines.length; r++) {
      const line = frame.lines[r];
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        if (ch !== ' ') {
          uniqueChars.add(ch);
          if (r < minRow) minRow = r;
          if (r > maxRow) maxRow = r;
          if (c < minCol) minCol = c;
          if (c > maxCol) maxCol = c;
        }
      }
    }
  }

  if (!Number.isFinite(minRow) || !Number.isFinite(minCol)) {
    minRow = 0;
    maxRow = 0;
    minCol = 0;
    maxCol = 0;
  }

  const rows = maxRow - minRow + 1;
  const cols = maxCol - minCol + 1;

  const frames: NormalizedFrame[] = rawFrames.map((rf) => {
    const lines: string[] = new Array(rows);
    const densities = new Float32Array(rows * cols);
    let nonSpaceCount = 0;

    for (let r = 0; r < rows; r++) {
      const srcLine = rf.lines[minRow + r] ?? '';
      let outLine = '';
      for (let c = 0; c < cols; c++) {
        const ch = srcLine[minCol + c] ?? ' ';
        outLine += ch;
        const d = getSourceCharDensity(ch);
        densities[r * cols + c] = d;
        if (d > 0) nonSpaceCount++;
      }
      lines[r] = outLine;
    }

    return {
      id: rf.id,
      rows,
      cols,
      lines,
      densities,
      nonSpaceCount,
    };
  });

  return {
    frames,
    rows,
    cols,
    sourceCharCount: uniqueChars.size,
    bbox: { minRow, maxRow, minCol, maxCol },
  };
}
