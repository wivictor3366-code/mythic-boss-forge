import type {
  LoopMode,
  RebuiltFrame,
  SpriteAtlasJson,
  SpriteCellRect,
  SpriteSheetConfig,
  SpriteSheetLayout,
  TextSetMode,
} from './types';

/** Monospace aspect ratio of JetBrains Mono (width / fontSize) */
export const MONO_WIDTH_RATIO = 0.605;
/** Line height ratio relative to fontSize so the griffin proportions stay authentic */
export const MONO_LINE_HEIGHT_RATIO = 1.05;

/**
 * Computes exact pixel geometry for a tiled character sprite sheet.
 */
export function computeSpriteSheetLayout(
  frameCount: number,
  frameCols: number,
  frameRows: number,
  config: SpriteSheetConfig,
  frameIndices?: number[]
): SpriteSheetLayout {
  const safeCount = Math.max(1, frameCount);
  const columns = Math.max(1, Math.min(config.columns, safeCount));
  const rows = Math.ceil(safeCount / columns);

  const charWidth = config.cellFontSize * MONO_WIDTH_RATIO;
  const lineHeight = config.cellFontSize * MONO_LINE_HEIGHT_RATIO;

  const contentWidth = Math.ceil(frameCols * charWidth);
  const contentHeight = Math.ceil(frameRows * lineHeight);
  const padding = Math.max(0, config.padding);

  const cellWidth = contentWidth + padding * 2;
  const cellHeight = contentHeight + padding * 2;

  const sheetWidth = columns * cellWidth;
  const sheetHeight = rows * cellHeight;

  const cells: SpriteCellRect[] = [];
  for (let i = 0; i < frameCount; i++) {
    const col = i % columns;
    const row = Math.floor(i / columns);
    cells.push({
      frameIndex: frameIndices ? frameIndices[i] : i,
      slotIndex: i,
      col,
      row,
      x: col * cellWidth,
      y: row * cellHeight,
      w: cellWidth,
      h: cellHeight,
    });
  }

  return {
    columns,
    rows,
    cellWidth,
    cellHeight,
    charWidth,
    lineHeight,
    padding,
    sheetWidth,
    sheetHeight,
    cells,
  };
}

/**
 * Builds a TexturePacker / Phaser / Godot-ready JSON sprite sheet atlas descriptor.
 */
export function generateSpriteAtlasJson(params: {
  layout: SpriteSheetLayout;
  frames?: RebuiltFrame[];
  clipName: string;
  fps: number;
  loopMode: LoopMode;
  presetName: string;
  mode: TextSetMode;
  charset: string;
  imageFilename?: string;
}): SpriteAtlasJson {
  const {
    layout,
    frames,
    clipName,
    fps,
    loopMode,
    presetName,
    mode,
    charset,
    imageFilename = 'griffin-spritesheet.png',
  } = params;

  const baseDurationMs = 1000 / Math.max(1, fps);
  const framesMap: SpriteAtlasJson['frames'] = {};
  const animKeys: string[] = [];

  for (const cell of layout.cells) {
    const key = `griffin_${String(cell.slotIndex).padStart(2, '0')}`;
    animKeys.push(key);
    const frameObj = frames?.[cell.slotIndex];
    const durationMs = Math.round(
      baseDurationMs * (frameObj?.durationScale ?? 1)
    );
    const hitboxPx = frameObj?.hitbox
      ? {
          x: Math.round(frameObj.hitbox.x * layout.cellWidth),
          y: Math.round(frameObj.hitbox.y * layout.cellHeight),
          w: Math.round(frameObj.hitbox.w * layout.cellWidth),
          h: Math.round(frameObj.hitbox.h * layout.cellHeight),
        }
      : frameObj?.phase
        ? null
        : undefined;

    framesMap[key] = {
      sourceFrame: cell.frameIndex,
      frame: { x: cell.x, y: cell.y, w: cell.w, h: cell.h },
      sourceSize: { w: layout.cellWidth, h: layout.cellHeight },
      durationMs,
      ...(frameObj?.phase ? { phase: frameObj.phase } : {}),
      ...(hitboxPx !== undefined ? { hitbox: hitboxPx } : {}),
    };
  }

  const clipKey = clipName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'griffin_cycle';

  return {
    meta: {
      app: 'Griffin Forge',
      version: '1.0',
      image: imageFilename,
      format: 'RGBA8888',
      size: { w: layout.sheetWidth, h: layout.sheetHeight },
      cellSize: { w: layout.cellWidth, h: layout.cellHeight },
      grid: {
        columns: layout.columns,
        rows: layout.rows,
        padding: layout.padding,
      },
      animation: {
        clipName,
        fps,
        loopMode,
        frameCount: layout.cells.length,
      },
      textRebuild: {
        presetName,
        mode,
        charset,
      },
    },
    frames: framesMap,
    animations: {
      [clipKey]: animKeys,
    },
  };
}

/**
 * Serializes rebuilt frames back into the `--- N` multi-frame text format.
 */
export function serializeRebuiltFramesTxt(frames: RebuiltFrame[]): string {
  return frames
    .map((f, idx) => `--- ${idx} (source #${f.id})\n${f.lines.join('\n')}`)
    .join('\n\n');
}
