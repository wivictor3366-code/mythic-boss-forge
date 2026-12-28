export type TextSetMode = 'ramp' | 'word-flow' | 'original';

export type LoopMode = 'loop' | 'ping-pong' | 'reverse';

export type StageBackdrop = 'stage' | 'checkerboard' | 'parchment';

export interface NormalizedFrame {
  id: number;
  rows: number;
  cols: number;
  /** Uniform rows x cols strings trimmed to global sprite bounding box */
  lines: string[];
  /** Precomputed luminance density [0..1] for each cell (length = rows * cols) */
  densities: Float32Array;
  nonSpaceCount: number;
}

export interface ParsedSpriteSet {
  frames: NormalizedFrame[];
  rows: number;
  cols: number;
  sourceCharCount: number;
  bbox: {
    minRow: number;
    maxRow: number;
    minCol: number;
    maxCol: number;
  };
}

export interface TextSetPreset {
  id: string;
  name: string;
  description: string;
  mode: TextSetMode;
  chars: string;
  samplePreview: string;
}

export interface ColorThemePreset {
  id: string;
  name: string;
  stageBg: string;
  isLight: boolean;
  /** 4 stops ordered from sparse/faint -> low-mid -> high-mid -> dense core */
  palette: [string, string, string, string];
}

export interface FrameClipPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  frameIndices: number[];
  recommendedFps: number;
}

export interface RebuildOptions {
  mode: TextSetMode;
  chars: string;
  contrast: number;
  invertDensity: boolean;
  minDensityThreshold: number;
  flipX: boolean;
}

export type AttackPhase = 'windup' | 'active' | 'recovery';

export interface AttackHitbox {
  /** Normalized 0..1 coordinates inside the sprite frame cell */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AttackPreset {
  id: string;
  name: string;
  shortLabel: string;
  description: string;
  frameCount: number;
  recommendedFps: number;
}

export type CreatureId = 'phoenix' | 'kraken' | 'hydra' | 'griffin';

export interface RigPoint {
  /** Normalized 0..1 coordinates inside the frame cell */
  x: number;
  y: number;
}

export interface RigJoints {
  torso: RigPoint;
  neck: RigPoint;
  headTip: RigPoint;
  wingLShoulder: RigPoint;
  wingLTip: RigPoint;
  wingRShoulder: RigPoint;
  wingRTip: RigPoint;
  legLHip: RigPoint;
  legLTalon: RigPoint;
  legRHip: RigPoint;
  legRTalon: RigPoint;
}

export interface RigOverlay {
  bones: Array<{ from: RigPoint; to: RigPoint; color: string }>;
  nodes: Array<{ p: RigPoint; color: string; r: number }>;
}

export interface RebuiltFrame {
  id: number;
  rows: number;
  cols: number;
  /** Rebuilt text lines (each length = cols) */
  lines: string[];
  /** Effective shaded density [0..1] per cell (length = rows * cols, 0 = transparent) */
  shades: Float32Array;
  /** Optional mask marking synthesized attack VFX cells (1 = slash/wind/shockwave glyph) */
  vfxMask?: Uint8Array;
  /** Optional combat animation phase for attack sprite frames */
  phase?: AttackPhase;
  /** Optional normalized attack collision box active during strike frames */
  hitbox?: AttackHitbox | null;
  /** Optional per-frame duration multiplier (e.g. 1.75 for impact hitstop) */
  durationScale?: number;
  /** Optional articulated anatomical skeleton joints for griffin frames */
  rigJoints?: RigJoints;
  /** Optional generalized articulated skeleton overlay (used by multi-head Hydra & any creature) */
  rigOverlay?: RigOverlay;
  activeCells: number;
}

export interface SpriteSheetConfig {
  columns: number;
  /** Pixel font size per character cell in the exported sprite sheet */
  cellFontSize: number;
  /** Pixel padding around each sprite cell */
  padding: number;
  showGrid: boolean;
  showFrameNumbers: boolean;
  transparentBg: boolean;
}

export interface SpriteCellRect {
  frameIndex: number;
  slotIndex: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpriteSheetLayout {
  columns: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  charWidth: number;
  lineHeight: number;
  padding: number;
  sheetWidth: number;
  sheetHeight: number;
  cells: SpriteCellRect[];
}

export interface SpriteAtlasJson {
  meta: {
    app: string;
    version: string;
    image: string;
    format: string;
    size: { w: number; h: number };
    cellSize: { w: number; h: number };
    grid: { columns: number; rows: number; padding: number };
    animation: {
      clipName: string;
      fps: number;
      loopMode: LoopMode;
      frameCount: number;
    };
    textRebuild: {
      presetName: string;
      mode: TextSetMode;
      charset: string;
    };
  };
  frames: Record<
    string,
    {
      sourceFrame: number;
      frame: { x: number; y: number; w: number; h: number };
      sourceSize: { w: number; h: number };
      durationMs: number;
      phase?: AttackPhase;
      hitbox?: { x: number; y: number; w: number; h: number } | null;
    }
  >;
  animations: Record<string, string[]>;
}
