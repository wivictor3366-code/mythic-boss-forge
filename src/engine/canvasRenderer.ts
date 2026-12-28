import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { shadeToColor } from './remapper';
import type {
  ColorThemePreset,
  RebuiltFrame,
  SpriteSheetConfig,
  SpriteSheetLayout,
  StageBackdrop,
} from './types';

const FONT_STACK = '"JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace';

/**
 * Draws a single rebuilt griffin frame cleanly into a bounding rectangle on a 2D canvas.
 */
export function drawRebuiltFrameToRect(
  ctx: CanvasRenderingContext2D,
  frame: RebuiltFrame,
  theme: ColorThemePreset,
  rect: { x: number; y: number; w: number; h: number },
  options?: {
    alpha?: number;
    overrideColor?: string;
    padding?: number;
  }
): void {
  const { rows, cols, lines, shades } = frame;
  if (rows <= 0 || cols <= 0) return;

  const pad = options?.padding ?? 0;
  const availW = Math.max(1, rect.w - pad * 2);
  const availH = Math.max(1, rect.h - pad * 2);

  // Fit monospace grid uniformly inside available rect
  const fontByW = availW / (cols * MONO_WIDTH_RATIO);
  const fontByH = availH / (rows * MONO_LINE_HEIGHT_RATIO);
  const fontSize = Math.max(1.5, Math.min(fontByW, fontByH));

  const charW = fontSize * MONO_WIDTH_RATIO;
  const lineH = fontSize * MONO_LINE_HEIGHT_RATIO;

  const totalW = cols * charW;
  const totalH = rows * lineH;
  const originX = rect.x + (rect.w - totalW) * 0.5;
  const originY = rect.y + (rect.h - totalH) * 0.5;

  ctx.save();
  ctx.globalAlpha = options?.alpha ?? 1;
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const override = options?.overrideColor;
  const vfxMask = frame.vfxMask;

  if (override) {
    ctx.fillStyle = override;
    for (let r = 0; r < rows; r++) {
      const line = lines[r];
      const y = originY + r * lineH;
      for (let c = 0; c < cols; c++) {
        if (shades[r * cols + c] > 0) {
          ctx.fillText(line[c], originX + c * charW, y);
        }
      }
    }
  } else {
    // Batch draw character body by the 4 color stops
    for (let stop = 0; stop < 4; stop++) {
      ctx.fillStyle = theme.palette[stop];
      for (let r = 0; r < rows; r++) {
        const line = lines[r];
        const y = originY + r * lineH;
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (vfxMask && vfxMask[idx] === 1) continue;
          const s = shades[idx];
          if (s <= 0) continue;
          const color = shadeToColor(s, theme);
          if (color === theme.palette[stop]) {
            ctx.fillText(line[c], originX + c * charW, y);
          }
        }
      }
    }

    // Draw synthesized attack VFX glyphs with crisp strike-accent ink
    if (vfxMask) {
      const vfxBright = theme.isLight ? '#B91C1C' : '#FFF4CC';
      const vfxMid = theme.isLight ? '#DC2626' : '#F59E3F';
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass === 0 ? vfxMid : vfxBright;
        for (let r = 0; r < rows; r++) {
          const line = lines[r];
          const y = originY + r * lineH;
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            if (vfxMask[idx] !== 1) continue;
            const s = shades[idx];
            if (pass === 0 && s >= 0.78) continue;
            if (pass === 1 && s < 0.78) continue;
            ctx.fillText(line[c], originX + c * charW, y);
          }
        }
      }
    }
  }

  ctx.restore();
}

/**
 * Draws the live animated stage canvas, supporting backdrop styles, onion-skinning, and attack hitboxes.
 */
export function renderStageCanvas(
  canvas: HTMLCanvasElement,
  frame: RebuiltFrame,
  theme: ColorThemePreset,
  options: {
    backdrop: StageBackdrop;
    prevFrame?: RebuiltFrame | null;
    nextFrame?: RebuiltFrame | null;
    onionSkin: boolean;
    showGroundGuide: boolean;
    showHitbox?: boolean;
    showRig?: boolean;
  }
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 720;
  const cssH = canvas.clientHeight || 420;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  // Backdrop
  if (options.backdrop === 'parchment') {
    ctx.fillStyle = '#EDE5D4';
    ctx.fillRect(0, 0, cssW, cssH);
  } else if (options.backdrop === 'stage') {
    ctx.fillStyle = theme.stageBg;
    ctx.fillRect(0, 0, cssW, cssH);
  }
  // If checkerboard, leave canvas transparent so CSS checkerboard shows cleanly

  // Subtle sprite-editor pivot & baseline crosshairs
  if (options.showGroundGuide) {
    const lineColor =
      options.backdrop === 'parchment' || (options.backdrop === 'stage' && theme.isLight)
        ? 'rgba(20, 16, 12, 0.10)'
        : 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Vertical center axis
    ctx.moveTo(Math.round(cssW * 0.5) + 0.5, 16);
    ctx.lineTo(Math.round(cssW * 0.5) + 0.5, cssH - 16);
    // Ground baseline near bottom claws
    const groundY = Math.round(cssH * 0.87) + 0.5;
    ctx.moveTo(24, groundY);
    ctx.lineTo(cssW - 24, groundY);
    ctx.stroke();
  }

  const rect = { x: 0, y: 0, w: cssW, h: cssH };

  // Onion-skin ghost frames
  if (options.onionSkin && options.prevFrame) {
    drawRebuiltFrameToRect(ctx, options.prevFrame, theme, rect, {
      alpha: 0.22,
      overrideColor: '#DC5342',
      padding: 16,
    });
  }
  if (options.onionSkin && options.nextFrame) {
    drawRebuiltFrameToRect(ctx, options.nextFrame, theme, rect, {
      alpha: 0.2,
      overrideColor: '#3B9E8C',
      padding: 16,
    });
  }

  // Primary active frame
  drawRebuiltFrameToRect(ctx, frame, theme, rect, {
    alpha: 1,
    padding: 16,
  });

  // Compute drawn sprite bounds once for overlays (Hitbox & Rig Skeleton)
  if (
    (options.showHitbox && frame.hitbox) ||
    (options.showRig && (frame.rigOverlay || frame.rigJoints))
  ) {
    const pad = 16;
    const availW = Math.max(1, cssW - pad * 2);
    const availH = Math.max(1, cssH - pad * 2);
    const fontByW = availW / (frame.cols * MONO_WIDTH_RATIO);
    const fontByH = availH / (frame.rows * MONO_LINE_HEIGHT_RATIO);
    const fontSize = Math.max(1.5, Math.min(fontByW, fontByH));
    const totalW = frame.cols * fontSize * MONO_WIDTH_RATIO;
    const totalH = frame.rows * fontSize * MONO_LINE_HEIGHT_RATIO;
    const ox = (cssW - totalW) * 0.5;
    const oy = (cssH - totalH) * 0.5;

    // Optional active attack hitbox overlay
    if (options.showHitbox && frame.hitbox) {
      const hx = ox + frame.hitbox.x * totalW;
      const hy = oy + frame.hitbox.y * totalH;
      const hw = frame.hitbox.w * totalW;
      const hh = frame.hitbox.h * totalH;

      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.fillRect(hx, hy, hw, hh);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1);
      ctx.setLineDash([]);

      ctx.font = `600 10px ${FONT_STACK}`;
      ctx.fillStyle = '#FCA5A5';
      ctx.fillText('HITBOX', hx + 6, hy + 6);
    }

    // Optional articulated anatomical skeleton rig overlay (generalized RigOverlay or legacy Griffin RigJoints)
    if (options.showRig && (frame.rigOverlay || frame.rigJoints)) {
      const pt = (p: { x: number; y: number }) => ({
        x: ox + p.x * totalW,
        y: oy + p.y * totalH,
      });

      const bones: Array<[{ x: number; y: number }, { x: number; y: number }, string]> = [];
      const nodes: Array<{ p: { x: number; y: number }; color: string; r: number }> = [];

      if (frame.rigOverlay) {
        for (const b of frame.rigOverlay.bones) {
          bones.push([pt(b.from), pt(b.to), b.color]);
        }
        for (const n of frame.rigOverlay.nodes) {
          nodes.push({ p: pt(n.p), color: n.color, r: n.r });
        }
      } else if (frame.rigJoints) {
        const j = frame.rigJoints;
        const torso = pt(j.torso);
        const neck = pt(j.neck);
        const headTip = pt(j.headTip);
        const wL0 = pt(j.wingLShoulder);
        const wL1 = pt(j.wingLTip);
        const wR0 = pt(j.wingRShoulder);
        const wR1 = pt(j.wingRTip);
        const lL0 = pt(j.legLHip);
        const lL1 = pt(j.legLTalon);
        const lR0 = pt(j.legRHip);
        const lR1 = pt(j.legRTalon);

        bones.push(
          [torso, neck, '#38BDF8'],
          [neck, headTip, '#7DD3FC'],
          [torso, wL0, '#E5A93B'],
          [wL0, wL1, '#F2C76E'],
          [torso, wR0, '#E5A93B'],
          [wR0, wR1, '#F2C76E'],
          [torso, lL0, '#34D399'],
          [lL0, lL1, '#6EE7B7'],
          [torso, lR0, '#FB7185'],
          [lR0, lR1, '#FDA4AF']
        );

        nodes.push(
          { p: torso, color: '#F1F3F5', r: 4 },
          { p: neck, color: '#38BDF8', r: 3.5 },
          { p: headTip, color: '#7DD3FC', r: 4 },
          { p: wL0, color: '#E5A93B', r: 3.5 },
          { p: wL1, color: '#F2C76E', r: 4 },
          { p: wR0, color: '#E5A93B', r: 3.5 },
          { p: wR1, color: '#F2C76E', r: 4 },
          { p: lL0, color: '#34D399', r: 3.5 },
          { p: lL1, color: '#6EE7B7', r: 4 },
          { p: lR0, color: '#FB7185', r: 3.5 },
          { p: lR1, color: '#FDA4AF', r: 4.5 }
        );
      }

      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const [a, b, color] of bones) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const n of nodes) {
        ctx.fillStyle = '#0E1014';
        ctx.beginPath();
        ctx.arc(n.p.x, n.p.y, n.r + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(n.p.x, n.p.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/**
 * Renders the complete tiled Game Character Sprite Sheet onto any canvas
 * (used both for the live interactive Sprite Sheet View and for lossless PNG export).
 */
export function renderSpriteSheetToCanvas(
  canvas: HTMLCanvasElement,
  frames: RebuiltFrame[],
  layout: SpriteSheetLayout,
  theme: ColorThemePreset,
  config: SpriteSheetConfig,
  activeSlotIndex?: number
): void {
  canvas.width = layout.sheetWidth;
  canvas.height = layout.sheetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, layout.sheetWidth, layout.sheetHeight);

  if (!config.transparentBg) {
    ctx.fillStyle = theme.stageBg;
    ctx.fillRect(0, 0, layout.sheetWidth, layout.sheetHeight);
  }

  for (let i = 0; i < layout.cells.length; i++) {
    const cell = layout.cells[i];
    const frame = frames[i];
    if (!frame) continue;

    // Optional cell grid border
    if (config.showGrid) {
      ctx.strokeStyle = theme.isLight
        ? 'rgba(20, 16, 12, 0.16)'
        : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.w - 1, cell.h - 1);
    }

    drawRebuiltFrameToRect(ctx, frame, theme, cell, {
      alpha: 1,
      padding: layout.padding,
    });

    // Optional cell index label
    if (config.showFrameNumbers) {
      const labelSize = Math.max(9, Math.min(13, Math.round(config.cellFontSize * 1.8)));
      ctx.font = `600 ${labelSize}px ${FONT_STACK}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.isLight ? 'rgba(20,16,12,0.55)' : 'rgba(229,178,76,0.75)';
      ctx.fillText(
        `${String(i).padStart(2, '0')} (#${String(frame.id).padStart(2, '0')})`,
        cell.x + Math.max(4, layout.padding),
        cell.y + Math.max(4, layout.padding * 0.5)
      );
    }

    // Active playhead highlight (preview only, omitted during PNG export when activeSlotIndex is undefined)
    if (activeSlotIndex !== undefined && activeSlotIndex === i) {
      ctx.fillStyle = 'rgba(229, 169, 59, 0.08)';
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
      ctx.strokeStyle = '#E5A93B';
      ctx.lineWidth = Math.max(2.5, Math.round(layout.sheetWidth / 500));
      ctx.strokeRect(cell.x + 1.5, cell.y + 1.5, cell.w - 3, cell.h - 3);
    }
  }
}
