import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';

export interface CalyxPose {
  /** 0..1 normalized loop/animation progress */
  phase: number;
  /** Organic stem/bouquet sway radians */
  swayPhase: number;
  /** Sway amplitude multiplier */
  swayAmp: number;
  /** Vertical heave/bob of spine & crown (-0.08 crouch .. +0.08 rear up) */
  spineLift: number;
  /** Skull crown tilt angle (radians) */
  skullTilt: number;
  /** Hinged skeletal mandible jaw drop (0.04 clenched .. 1.05 wide spore roar) */
  jawOpen: number;
  /** Outer & inner asciiFlowers tepal bloom openness (0.68 calm .. 1.28 full petal storm) */
  bloomOpen: number;
  /** Crown petal rotation offset (radians, spins continuously during petal storm) */
  petalSpin: number;
  /** Bioluminescent throat/ribcage spore furnace glow (0..1) */
  sporeGlow: number;
  /** Twin briar-bone whip coil/snap (-1.25 coiled back .. +1.35 extended S-lash) */
  whipSwing: number;
  /** Delayed-gratification whip inertia lag (-1.1 .. +1.1) */
  whipLag: number;
  /** Femur-root claw heave & slam (-0.20 raised .. +0.22 ground slam) */
  rootHeave: number;
  /** Secondary side-lily bloom openness multiplier (0.75..1.25) */
  sideBloom: number;
  /** Micro-shudder during glint anticipation & heavy slam (0..1) */
  tremble: number;
  /** ASCII spore cloud plume around open mandible (0..1) */
  sporeBurst: number;
  /** ASCII thorny whip slash streak arcs (0..1) */
  whipSlash: number;
  /** ASCII root seismic shockwave & thorn spikes at base (0..1) */
  rootShock: number;
  /** ASCII swirling razor petal vortex around crown (0..1) */
  petalVortex: number;
  /** When true, omits baked foreground briar-bone arms so live stretched rigged arms replace them seamlessly */
  hideBriarArms?: boolean;
}

export interface CompactCalyxFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized skull-jaw mouth spawn origin [nx, ny] */
  mouth: [number, number];
  /** Normalized crown floral center [nx, ny] */
  crown: [number, number];
  /** Normalized left briar arm shoulder root [nx, ny] */
  shoulderL: [number, number];
  /** Normalized right briar arm shoulder root [nx, ny] */
  shoulderR: [number, number];
  /** Normalized left briar whip tip [nx, ny] */
  vineL: [number, number];
  /** Normalized right briar whip tip [nx, ny] */
  vineR: [number, number];
  /** Normalized femur-root base center [nx, ny] */
  roots: [number, number];
  /** 4 flanking ribcage & side-lily spawn nodes [nx, ny] */
  bloomNodes: Array<[number, number]>;
}

export interface CalyxRenderedGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  mouth: [number, number];
  crown: [number, number];
  shoulderL: [number, number];
  shoulderR: [number, number];
  vineL: [number, number];
  vineR: [number, number];
  roots: [number, number];
  bloomNodes: Array<[number, number]>;
  nonSpaceCount: number;
  boneCellCount: number;
  floraCellCount: number;
}

export interface CalyxBanks {
  idle: CompactCalyxFrame[];
  spore: CompactCalyxFrame[];
  vinewhip: CompactCalyxFrame[];
  rootslam: CompactCalyxFrame[];
  petalstorm: CompactCalyxFrame[];
  armlessSpore: CompactCalyxFrame[];
}

export const CALYX_COLS = 188;
export const CALYX_ROWS = 76;

/**
 * 16-ink Reliquary Overgrown Palette (fusing Thorn Garden bioluminescence,
 * bleached ossuary bone, and chernobayv/asciiFlowers botanical petal gradients):
 * 0..4  : Reliquary Thorny Emerald Stems, Lance Leaves, Ruscus & Bioluminescent Eyes
 * 5..8  : Sculpted Ossuary Skeleton (Cranium, Mandible, Vertebrae, Ribs, Femur Roots, Ivory Florets)
 * 9..13 : asciiFlowers Curled Lily-Rose Tepals (Velvet Crimson Throat -> Magenta -> Blush Pink Lip)
 * 14..15: Botanical Anther Gold & Blinding White-Pink Glint Core
 */
export const CALYX_INKS: readonly string[] = [
  '#13351D', // 0: deep reliquary stem & thorn bark shadow
  '#1F6132', // 1: thorny emerald vine & ruscus midtone
  '#32A852', // 2: luminous lance-leaf & stem rim highlight
  '#33FF66', // 3: toxic emerald bioluminescent eye, spore & thorn edge
  '#B8FFB8', // 4: incandescent lime-emerald core highlight
  '#5D534A', // 5: ossuary bone crevice & orbital shadow
  '#9A8F80', // 6: weathered skeletal bone midtone (spine, ribs, femurs)
  '#D9D0BE', // 7: carved ivory skull & bone highlight
  '#F7F2E6', // 8: bleached porcelain bone rim & baby's-breath ivory florets
  '#6E123B', // 9: velvet crimson tepal throat & nectar spots
  '#BE2164', // 10: deep rose-magenta outer tepal
  '#FF3D8E', // 11: blazing bioluminescent blossom pink
  '#FF78BC', // 12: blush-rose petal highlight & curled edge
  '#FFC2E2', // 13: pale-pink luminous tepal lip & spore mist
  '#FFD470', // 14: botanical stamen anther gold (from asciiFlowers)
  '#FFFFFF', // 15: blinding white-pink dodge glint & specular sparkle
] as const;

/** Classic asciiFlowers brightness ramp (pure 7-bit ASCII, crisp silhouette-to-core density) */
const FLOWERS_RAMP = ' .:-=+*cxoaX#%&@';

/** Extended bone-carving ramp for sharp skeletal shading */
const BONE_RAMP = ' .,:;-~=+*oO0HNM#@';

const WORLD_SPAN_X = 2.54; // wx in [-1.27, +1.27]
const WORLD_SPAN_Y = 1.72; // wy in [-0.86, +0.86]

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wxToCol(wx: number): number {
  return (wx / WORLD_SPAN_X + 0.5) * CALYX_COLS - 0.5;
}

function wyToRow(wy: number): number {
  return (wy / WORLD_SPAN_Y + 0.5) * CALYX_ROWS - 0.5;
}

function colToWx(col: number): number {
  return ((col + 0.5) / CALYX_COLS - 0.5) * WORLD_SPAN_X;
}

function rowToWy(row: number): number {
  return ((row + 0.5) / CALYX_ROWS - 0.5) * WORLD_SPAN_Y;
}

function worldToNorm(wx: number, wy: number): [number, number] {
  return [
    Number(clamp(wx / WORLD_SPAN_X + 0.5, 0.04, 0.96).toFixed(4)),
    Number(clamp(wy / WORLD_SPAN_Y + 0.5, 0.04, 0.96).toFixed(4)),
  ];
}

/** Deterministic PRNG matching chernobayv/asciiFlowers mulberry32 */
function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cubic Bezier point evaluation (from asciiFlowers) */
function bezPt(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number
): [number, number] {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return [
    uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x,
    uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y,
  ];
}

/** Cubic Bezier tangent angle (from asciiFlowers) */
function bezAng(
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  t: number
): number {
  const u = 1 - t;
  const dx =
    3 * u * u * (p1x - p0x) +
    6 * u * t * (p2x - p1x) +
    3 * t * t * (p3x - p2x);
  const dy =
    3 * u * u * (p1y - p0y) +
    6 * u * t * (p2y - p1y) +
    3 * t * t * (p3y - p2y);
  return Math.atan2(dy, dx);
}

/** Quantized asciiFlowers living shimmer hash (fast pure-integer) */
function shimmerIdx(col: number, row: number, flick: number, baseShade: number, rampLen: number): number {
  const h = ((col * 73856093) ^ (row * 19349663) ^ (flick * 83492791)) >>> 0;
  const j = h % 9 === 0 ? (h & 8 ? 1 : -1) : 0;
  return clamp(Math.round(Math.pow(clamp(baseShade, 0.05, 1), 0.78) * (rampLen - 1)) + j, 1, rampLen - 1);
}

/** Fast Z-buffered pure-ASCII rasterizer */
class AsciiRaster {
  readonly cols = CALYX_COLS;
  readonly rows = CALYX_ROWS;
  readonly zBuf = new Float32Array(CALYX_COLS * CALYX_ROWS);
  readonly chBuf = new Uint8Array(CALYX_COLS * CALYX_ROWS);
  readonly inkBuf = new Uint8Array(CALYX_COLS * CALYX_ROWS);
  readonly flick: number;
  // Safe margin prevents any cell from touching outer border rows/cols (zero cropping!)
  readonly minCol = 2;
  readonly maxCol = CALYX_COLS - 3;
  readonly minRow = 2;
  readonly maxRow = CALYX_ROWS - 3;

  constructor(phase: number) {
    this.zBuf.fill(-1e6);
    this.chBuf.fill(32); // space
    this.flick = Math.floor(phase * 16);
  }

  plotCell(col: number, row: number, z: number, ch: string, ink: number): void {
    if (col < this.minCol || col > this.maxCol || row < this.minRow || row > this.maxRow) return;
    const idx = row * this.cols + col;
    if (z >= this.zBuf[idx]) {
      this.zBuf[idx] = z;
      this.chBuf[idx] = ch.charCodeAt(0);
      this.inkBuf[idx] = ink & 15;
    }
  }

  plotWorld(wx: number, wy: number, z: number, ch: string, ink: number): void {
    const col = Math.round(wxToCol(wx));
    const row = Math.round(wyToRow(wy));
    this.plotCell(col, row, z, ch, ink);
  }

  /** Fast bounding-box-culled disk/puff (for baby's breath florets, anthers, joints, eyes) */
  fillDisk(
    cx: number,
    cy: number,
    r: number,
    z: number,
    inkCore: number,
    inkEdge: number,
    chCore: string,
    chEdge: string
  ): void {
    const c0 = Math.max(this.minCol, Math.floor(wxToCol(cx - r - 0.015)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(cx + r + 0.015)));
    const r0 = Math.max(this.minRow, Math.floor(wyToRow(cy - r - 0.015)));
    const r1 = Math.min(this.maxRow, Math.ceil(wyToRow(cy + r + 0.015)));
    const rSq = r * r;
    for (let row = r0; row <= r1; row++) {
      const wy = rowToWy(row);
      const dy = wy - cy;
      const dy2 = dy * dy;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const dx = wx - cx;
        const d2 = dx * dx + dy2;
        if (d2 <= rSq) {
          const frac = Math.sqrt(d2) / Math.max(1e-5, r);
          const edge = frac > 0.68;
          this.plotCell(col, row, z + (1 - frac) * 0.08, edge ? chEdge : chCore, edge ? inkEdge : inkCore);
        }
      }
    }
  }

  /** Fast bounding-box-culled tapered capsule (for bones, stems, ribs, femurs, whips, thorns) */
  fillCapsule(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    r0: number,
    r1: number,
    zBase: number,
    material: 'bone' | 'vine' | 'thorn' | 'stamen' | 'petal' | 'glow',
    extraBias = 0
  ): void {
    const rMax = Math.max(r0, r1) + 0.018;
    const minX = Math.min(ax, bx) - rMax;
    const maxX = Math.max(ax, bx) + rMax;
    const minY = Math.min(ay, by) - rMax;
    const maxY = Math.max(ay, by) + rMax;

    const c0 = Math.max(this.minCol, Math.floor(wxToCol(minX)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(maxX)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(minY)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(maxY)));

    const bax = bx - ax;
    const bay = by - ay;
    const dot = bax * bax + bay * bay;
    const len = Math.sqrt(dot) || 1;
    // Outward tangent character hint for thin outlines
    const ang = ((Math.atan2(bay, bax) % Math.PI) + Math.PI) % Math.PI;
    const dirCh =
      ang < 0.28 || ang > Math.PI - 0.28
        ? '='
        : ang < 1.15
          ? '\\'
          : ang < 1.98
            ? '|'
            : '/';

    for (let row = row0; row <= row1; row++) {
      const wy = rowToWy(row);
      const pay = wy - ay;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const pax = wx - ax;
        const t = dot > 1e-8 ? clamp((pax * bax + pay * bay) / dot, 0, 1) : 0;
        const dx = pax - bax * t;
        const dy = pay - bay * t;
        const rad = r0 + (r1 - r0) * t;
        const dist = Math.hypot(dx, dy);
        if (dist > rad) continue;

        const normR = dist / Math.max(1e-5, rad);
        // 3D cylindrical directional shading (upper-left key light)
        const nx = dx / Math.max(1e-5, rad);
        const ny = dy / Math.max(1e-5, rad);
        const nz = Math.sqrt(Math.max(0.04, 1 - normR * normR));
        const light = clamp(0.32 + nz * 0.56 - nx * 0.24 - ny * 0.28 + extraBias, 0, 1);
        const z = zBase + nz * 0.14;

        let ink = 6;
        let ch = '#';

        if (material === 'bone') {
          const isOutline = normR > 0.78;
          // Subtle marrow ridges / osteon striations
          const striation = Math.sin(t * len * 42 + normR * 5) * 0.08;
          const sh = clamp(light + striation, 0, 1);
          if (isOutline) {
            ink = sh > 0.55 ? 7 : 5;
            ch = dirCh;
          } else if (sh > 0.78) {
            ink = 8;
            ch = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 12, BONE_RAMP.length - 1)];
          } else if (sh > 0.50) {
            ink = 7;
            ch = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 8, 15)];
          } else if (sh > 0.28) {
            ink = 6;
            ch = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 4, 11)];
          } else {
            ink = 5;
            ch = ':';
          }
        } else if (material === 'vine') {
          const isOutline = normR > 0.75;
          const rib = Math.sin(t * 28 + normR * 4) > 0.55;
          if (isOutline) {
            ink = light > 0.52 ? 2 : 0;
            ch = dirCh;
          } else if (light > 0.72 || rib) {
            ink = light > 0.82 ? 3 : 2;
            ch = FLOWERS_RAMP[shimmerIdx(col, row, this.flick, light, FLOWERS_RAMP.length)];
          } else if (light > 0.38) {
            ink = 1;
            ch = FLOWERS_RAMP[shimmerIdx(col, row, this.flick, light * 0.85, FLOWERS_RAMP.length)];
          } else {
            ink = 0;
            ch = ':';
          }
        } else if (material === 'thorn') {
          ink = t > 0.62 ? 8 : t > 0.32 ? 3 : 2;
          ch = t > 0.72 ? '^' : dirCh;
        } else if (material === 'stamen') {
          ink = t > 0.65 ? 14 : 4;
          ch = t > 0.75 ? '*' : dirCh;
        } else if (material === 'glow') {
          ink = light > 0.72 ? 15 : light > 0.45 ? 12 : 11;
          ch = light > 0.78 ? '@' : light > 0.5 ? '*' : '+';
        } else {
          ink = light > 0.65 ? 12 : 10;
          ch = FLOWERS_RAMP[shimmerIdx(col, row, this.flick, light, FLOWERS_RAMP.length)];
        }
        this.plotCell(col, row, z, ch, ink);
      }
    }
  }

  /**
   * Optimized analytical adaptation of chernobayv/asciiFlowers `tepal(...)`!
   * Renders a sculpted curled-tip lily/rose tepal with:
   * - Smooth tapered silhouette & curled tip displacement (`tipY = curl * W * rc`)
   * - Dark botanical outline separating overlapping tepals
   * - Throat-to-petal-to-luminous-edge gradient (velvet crimson -> pink -> blush lip)
   * - Central nectar groove / mid-vein running along the tepal spine
   * - Authentic asciiFlowers crimson nectar spots near the throat
   * - Optional bleached ossuary bone-rib rim (for skeleton-flower mashup!)
   */
  drawAsciiTepal(
    ox: number,
    oy: number,
    angle: number,
    L: number,
    W: number,
    curl: number,
    open: number,
    zBase: number,
    opts: {
      boneRim?: boolean;
      innerLayer?: boolean;
      spots?: boolean;
      seed?: number;
      brightBoost?: number;
    } = {}
  ): void {
    const rc = smoothstep(0.35, 1.0, open);
    const tipBend = curl * W * 1.15 * rc;
    const maxR = Math.hypot(L * 1.08, W * 1.25 + Math.abs(tipBend)) + 0.02;

    const c0 = Math.max(this.minCol, Math.floor(wxToCol(ox - maxR)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(ox + maxR)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(oy - maxR)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(oy + maxR)));

    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);
    const boneRim = Boolean(opts.boneRim);
    const innerLayer = Boolean(opts.innerLayer);
    const hasSpots = opts.spots !== false;
    const boost = opts.brightBoost ?? 0;
    const seed = opts.seed ?? 1;

    for (let row = row0; row <= row1; row++) {
      const wy = rowToWy(row);
      const dy = wy - oy;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const dx = wx - ox;

        // Rotate into tepal local frame (+u along tepal length, v perpendicular)
        const u = dx * cosA - dy * sinA;
        if (u < -0.006 || u > L * 1.02) continue;
        const t = clamp(u / Math.max(1e-5, L), 0, 1);
        const vRaw = dx * sinA + dy * cosA;
        // Curled tip spline matching asciiFlowers quadratic tepal centerline
        const centerV = tipBend * t * t;
        const v = vRaw - centerV;

        // Classic lily/rose tepal width envelope (narrow claw -> wide belly -> pointed curled tip)
        const halfW = W * Math.sin(Math.pow(t, 0.72) * Math.PI) * (0.86 + 0.24 * Math.sin(t * Math.PI));
        if (halfW < 0.003) continue;
        const absV = Math.abs(v);
        if (absV > halfW) continue;

        const vFrac = absV / halfW;
        // Cupped 3D surface curvature (edges curl toward viewer, groove dips in center)
        const groove = Math.exp(-Math.pow(vFrac / 0.16, 2));
        const cupZ = (1 - vFrac * vFrac) * 0.16 + Math.sin(t * Math.PI) * 0.08 - groove * 0.04;
        const z = zBase + cupZ;

        // Outline edge
        const isEdge = vFrac > 0.81 || t > 0.91;
        // Nectar mid-vein groove (from asciiFlowers)
        const isVein = vFrac < 0.11 && t > 0.08 && t < 0.88;
        // Nectar spots near throat (deterministic hash spots like asciiFlowers)
        const spotWave =
          hasSpots &&
          t > 0.15 &&
          t < 0.44 &&
          vFrac > 0.16 &&
          vFrac < 0.65 &&
          Math.sin(t * 44 + seed * 7.3) * Math.cos(vFrac * 18 + seed * 3.1) > 0.78;

        // Shading along tepal length: dark throat -> luminous petal -> bright curled tip
        const radialShade = clamp(
          0.26 + t * 0.56 + (1 - vFrac) * 0.22 - groove * 0.16 + boost * 0.25,
          0.08,
          1.0
        );

        let ink = 11;
        let ch = FLOWERS_RAMP[shimmerIdx(col, row, this.flick, radialShade, FLOWERS_RAMP.length)];

        if (isEdge) {
          if (boneRim && t > 0.22) {
            // Bleached skeletal bone edge lining outer petals (signature Calyx of Bone look!)
            ink = t > 0.62 ? 8 : 7;
            ch = t > 0.78 ? '^' : v > 0 ? '/' : '\\';
          } else {
            ink = innerLayer ? 13 : 9;
            ch = t > 0.84 ? '*' : v > 0 ? '~' : '=';
          }
        } else if (spotWave) {
          ink = 9;
          ch = 'o';
        } else if (isVein) {
          ink = boneRim ? 7 : t < 0.35 ? 3 : 9;
          ch = Math.abs(Math.cos(angle)) > 0.65 ? '-' : '|';
        } else if (t < 0.18) {
          // Bioluminescent throat (asciiFlowers throat gradient fused with toxic emerald!)
          ink = innerLayer ? 3 : 9;
          ch = innerLayer ? '+' : ':';
        } else if (innerLayer) {
          ink = radialShade > 0.82 ? 15 : radialShade > 0.60 ? 13 : radialShade > 0.38 ? 12 : 11;
        } else {
          ink = radialShade > 0.80 ? 13 : radialShade > 0.58 ? 12 : radialShade > 0.36 ? 11 : 10;
        }

        this.plotCell(col, row, z, ch, ink);
      }
    }
  }

  /**
   * Optimized analytical adaptation of chernobayv/asciiFlowers `drawLeaf(...)` & `drawRuscus(...)`:
   * Arching lance-shaped botanical leaf with central midrib and emerald gradient.
   */
  drawLanceLeaf(
    ox: number,
    oy: number,
    angle: number,
    L: number,
    W: number,
    bendSign: number,
    zBase: number,
    boneVein = false
  ): void {
    const bend = bendSign * L * 0.18;
    const maxR = Math.hypot(L * 1.05, W * 1.3 + Math.abs(bend)) + 0.015;
    const c0 = Math.max(this.minCol, Math.floor(wxToCol(ox - maxR)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(ox + maxR)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(oy - maxR)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(oy + maxR)));

    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);

    for (let row = row0; row <= row1; row++) {
      const wy = rowToWy(row);
      const dy = wy - oy;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const dx = wx - ox;
        const u = dx * cosA - dy * sinA;
        if (u < 0 || u > L) continue;
        const t = u / Math.max(1e-5, L);
        const vRaw = dx * sinA + dy * cosA;
        const v = vRaw - bend * t * t;
        const halfW = W * Math.sin(Math.pow(t, 0.78) * Math.PI);
        if (halfW < 0.0025 || Math.abs(v) > halfW) continue;

        const vFrac = Math.abs(v) / halfW;
        const z = zBase + (1 - vFrac) * 0.08;
        const shade = clamp(0.28 + t * 0.52 + (1 - vFrac) * 0.22, 0.1, 1.0);

        let ink = 1;
        let ch = FLOWERS_RAMP[shimmerIdx(col, row, this.flick, shade, FLOWERS_RAMP.length)];
        if (vFrac < 0.14 && t < 0.9) {
          ink = boneVein ? 7 : 3;
          ch = '-';
        } else if (vFrac > 0.78) {
          ink = t > 0.55 ? 2 : 0;
          ch = '~';
        } else if (t > 0.74) {
          ink = 3;
        } else if (t > 0.36) {
          ink = 2;
        } else {
          ink = 1;
        }
        this.plotCell(col, row, z, ch, ink);
      }
    }
  }

  /**
   * Draws a cubic Bezier stem/vine with optional thorns and lance leaves (asciiFlowers pattern).
   */
  drawBezierStem(
    pts: [number, number, number, number, number, number, number, number],
    rStart: number,
    rEnd: number,
    zBase: number,
    material: 'vine' | 'bone',
    steps = 12,
    thornCount = 0
  ): void {
    let [px, py] = bezPt(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], 0);
    for (let i = 1; i <= steps; i++) {
      const t0 = (i - 1) / steps;
      const t1 = i / steps;
      const [nx, ny] = bezPt(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t1);
      this.fillCapsule(
        px,
        py,
        nx,
        ny,
        lerp(rStart, rEnd, t0),
        lerp(rStart, rEnd, t1),
        zBase,
        material
      );
      if (thornCount > 0 && i % Math.max(1, Math.floor(steps / thornCount)) === 0 && i < steps) {
        const ang = bezAng(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t1);
        const side = i % 2 === 0 ? 1 : -1;
        const tAng = ang + side * 1.15;
        const tLen = 0.045 + 0.015 * (1 - t1);
        this.fillCapsule(
          nx,
          ny,
          nx + Math.cos(tAng) * tLen,
          ny + Math.sin(tAng) * tLen,
          0.011,
          0.003,
          zBase + 0.06,
          'thorn'
        );
      }
      px = nx;
      py = ny;
    }
  }
}

/** Sway helper adapted directly from chernobayv/asciiFlowers `sway(x, y)` anchored at roots */
function applyBotanicalSway(
  wx: number,
  wy: number,
  swayPhase: number,
  swayAmp: number,
  trembleX: number,
  trembleY: number
): [number, number] {
  // Roots sit near wy = +0.72; lift increases toward the blooming skull crown at wy = -0.45
  const lift = clamp((0.72 - wy) / 1.25, 0, 1);
  const liftCurve = lift * lift;
  const dx =
    (Math.sin(swayPhase + wy * 2.2) * 0.048 + Math.sin(swayPhase * 0.52 + wx * 1.9) * 0.022) *
      swayAmp *
      liftCurve +
    trembleX * (0.35 + 0.65 * lift);
  const dy = Math.cos(swayPhase * 1.4 + wx * 1.6) * 0.012 * swayAmp * lift + trembleY * lift;
  return [wx + dx, wy + dy];
}

/**
 * Draws a complete secondary 6-tepal asciiFlowers bone-lily bloom with stamens & bone core!
 */
function drawBoneLilyBloom(
  ras: AsciiRaster,
  cx: number,
  cy: number,
  dir: number,
  size: number,
  open: number,
  zBase: number,
  seed: number,
  hasMiniSkull = false
): void {
  const L = size * (0.65 + 0.42 * open);
  const W = size * (0.20 + 0.16 * open);

  // Calyx receptacle
  ras.fillDisk(cx, cy, size * 0.16, zBase + 0.02, 2, 0, 'O', '#');

  // 6 tepals in classic asciiFlowers order: back three, then front three
  const backOffsets = [-2.25, 2.25, Math.PI];
  const frontOffsets = [-0.95, 0.95, 0];

  for (let i = 0; i < backOffsets.length; i++) {
    const a = dir + backOffsets[i] * (0.42 + 0.58 * open);
    ras.drawAsciiTepal(cx, cy, a, L * 0.96, W * 0.94, i % 2 === 0 ? 0.55 : -0.55, open, zBase + 0.06, {
      boneRim: true,
      innerLayer: false,
      spots: true,
      seed: seed + i,
    });
  }

  for (let i = 0; i < frontOffsets.length; i++) {
    const a = dir + frontOffsets[i] * (0.38 + 0.62 * open);
    ras.drawAsciiTepal(cx, cy, a, L, W, i === 2 ? 0.15 : i === 0 ? -0.45 : 0.45, open, zBase + 0.24, {
      boneRim: false,
      innerLayer: true,
      spots: true,
      seed: seed + 10 + i,
    });
  }

  // Reaching stamens with golden anthers (from asciiFlowers!)
  if (open > 0.45) {
    for (let i = 0; i < 4; i++) {
      const a = dir + (i - 1.5) * 0.42;
      const sl = L * 0.68 * smoothstep(0.45, 1.0, open);
      const sx = cx + Math.cos(a) * sl;
      const sy = cy + Math.sin(a) * sl;
      ras.fillCapsule(cx, cy, sx, sy, 0.007, 0.004, zBase + 0.44, 'stamen');
      ras.fillDisk(sx, sy, 0.017, zBase + 0.48, 14, 15, '@', '*');
    }
  }

  // Optional tiny skull-bud center
  if (hasMiniSkull) {
    ras.fillDisk(cx, cy, size * 0.22, zBase + 0.42, 8, 6, '#', 'o');
    ras.fillDisk(cx - size * 0.08, cy - size * 0.03, size * 0.065, zBase + 0.52, 3, 4, 'O', '*');
    ras.fillDisk(cx + size * 0.08, cy - size * 0.03, size * 0.065, zBase + 0.52, 3, 4, 'O', '*');
  }
}

/**
 * Draws the centerpiece sculpted Ossuary Skull with cracked ivory cranium,
 * deep cheekbones, blazing toxic-emerald hollow eye sockets, nasal cavity,
 * grinning upper teeth, and articulated hinged lower skeletal mandible!
 */
function drawOssuarySkull(
  ras: AsciiRaster,
  cx: number,
  cy: number,
  tilt: number,
  jawOpen: number,
  sporeGlow: number,
  zBase: number
): [number, number] {
  const cosT = Math.cos(-tilt);
  const sinT = Math.sin(-tilt);
  const cosF = Math.cos(tilt);
  const sinF = Math.sin(tilt);

  const crRx = 0.255;
  const crRy = 0.205;
  const jawDrop = 0.025 + jawOpen * 0.145;

  // Bioluminescent spore furnace inside the unhinged oral cavity
  if (jawOpen > 0.08 || sporeGlow > 0.15) {
    const mawCenterX = cx - sinF * (0.12 + jawDrop * 0.42);
    const mawCenterY = cy + cosF * (0.12 + jawDrop * 0.42);
    const glowR = 0.095 + jawOpen * 0.085;
    ras.fillDisk(
      mawCenterX,
      mawCenterY,
      glowR,
      zBase + 0.04,
      sporeGlow > 0.55 ? 15 : 11,
      sporeGlow > 0.4 ? 12 : 9,
      sporeGlow > 0.65 ? '@' : '*',
      '~'
    );
  }

  // Upper cranium + cheekbones rasterization in tight bounding box
  const maxR = 0.34;
  const c0 = Math.max(ras.minCol, Math.floor(wxToCol(cx - maxR)));
  const c1 = Math.min(ras.maxCol, Math.ceil(wxToCol(cx + maxR)));
  const row0 = Math.max(ras.minRow, Math.floor(wyToRow(cy - maxR)));
  const row1 = Math.min(ras.maxRow, Math.ceil(wyToRow(cy + maxR)));

  for (let row = row0; row <= row1; row++) {
    const wy = rowToWy(row);
    const dy = wy - cy;
    for (let col = c0; col <= c1; col++) {
      const wx = colToWx(col);
      const dx = wx - cx;

      // Local skull space (lx right, ly down)
      const lx = dx * cosT - dy * sinT;
      const ly = dx * sinT + dy * cosT;

      // Upper cranium dome (wider above brow, narrows slightly at temples, flares at cheekbones)
      const domeY = ly + 0.045;
      const domeRad = Math.hypot(lx / crRx, domeY / crRy);
      // Cheekbone / maxilla extension
      const cheek = Math.hypot((Math.abs(lx) - 0.115) / 0.115, (ly - 0.075) / 0.082);
      const upperJaw = Math.hypot(lx / 0.165, (ly - 0.115) / 0.075);

      const inSkull = domeRad <= 1.0 || (ly > -0.02 && cheek <= 1.0) || (ly > 0.02 && upperJaw <= 1.0);
      if (!inSkull) continue;
      // Cut off flat/serrated bottom of upper teeth line
      if (ly > 0.168) continue;

      // Hollow eye sockets (sculpted dark orbital cavities with glowing emerald pupils)
      const eyeLX = -0.095;
      const eyeRX = 0.095;
      const eyeY = 0.008;
      const dEyeL = Math.hypot((lx - eyeLX) / 0.064, (ly - eyeY) / 0.056);
      const dEyeR = Math.hypot((lx - eyeRX) / 0.064, (ly - eyeY) / 0.056);
      const dEye = Math.min(dEyeL, dEyeR);

      // Triangular nasal cavity
      const inNose =
        ly > 0.048 &&
        ly < 0.112 &&
        Math.abs(lx) < (ly - 0.045) * 0.56;

      // Upper teeth serrations along bottom rim of maxilla
      const inTeethBand = ly > 0.128 && Math.abs(lx) < 0.142;

      if (dEye < 1.0) {
        const z = zBase + 0.36;
        if (dEye < 0.42) {
          // Blazing toxic emerald eye core + white pinpoint glint
          const glint = (lx - (lx < 0 ? eyeLX : eyeRX)) < -0.008 && (ly - eyeY) < -0.008;
          ras.plotCell(col, row, z + 0.12, glint ? '@' : 'O', glint ? 15 : 4);
        } else if (dEye < 0.72) {
          ras.plotCell(col, row, z + 0.06, '*', 3);
        } else {
          // Deep dark orbital rim
          ras.plotCell(col, row, z, ':', 5);
        }
        continue;
      }

      if (inNose) {
        ras.plotCell(col, row, zBase + 0.25, ly > 0.088 ? '^' : ':', 5);
        continue;
      }

      if (inTeethBand) {
        const toothWave = Math.sin(lx * 135);
        if (toothWave > -0.25) {
          ras.plotCell(col, row, zBase + 0.34, ly > 0.152 ? 'V' : 'H', toothWave > 0.45 ? 15 : 8);
        } else {
          ras.plotCell(col, row, zBase + 0.22, '|', 5);
        }
        continue;
      }

      // Cranial suture cracks + 3D dome shading
      const bestDist = Math.min(domeRad, cheek, upperJaw);
      const nz = Math.sqrt(Math.max(0.06, 1 - clamp(bestDist * bestDist, 0, 0.96)));
      // Dramatic forehead bone crack & temple ridges
      const crack =
        ly < -0.03 &&
        Math.abs(lx - 0.055 - Math.sin(ly * 26) * 0.018) < 0.011;
      const browRidge = Math.abs(ly + 0.052) < 0.022 && Math.abs(lx) < 0.19;
      const shade = clamp(
        0.34 + nz * 0.56 - (lx / crRx) * 0.18 - (domeY / crRy) * 0.22 + (browRidge ? 0.16 : 0),
        0.08,
        1.0
      );

      const z = zBase + 0.18 + nz * 0.16;
      if (crack) {
        ras.plotCell(col, row, z + 0.02, '/', 5);
      } else if (bestDist > 0.87) {
        ras.plotCell(col, row, z, Math.abs(lx) > Math.abs(ly) ? '|' : '=', shade > 0.55 ? 7 : 5);
      } else if (shade > 0.80) {
        ras.plotCell(col, row, z, BONE_RAMP[clamp(Math.round(shade * (BONE_RAMP.length - 1)), 13, 17)], 8);
      } else if (shade > 0.52) {
        ras.plotCell(col, row, z, BONE_RAMP[clamp(Math.round(shade * (BONE_RAMP.length - 1)), 9, 15)], 7);
      } else if (shade > 0.28) {
        ras.plotCell(col, row, z, BONE_RAMP[clamp(Math.round(shade * (BONE_RAMP.length - 1)), 5, 11)], 6);
      } else {
        ras.plotCell(col, row, z, ':', 5);
      }
    }
  }

  // Articulated Hinged Lower Mandible (jawbone + lower fangs)
  const jawLocalY = 0.165 + jawDrop;
  const jawLeftX = cx + (-0.145 * cosF - (jawLocalY - 0.04) * sinF);
  const jawLeftY = cy + (-0.145 * sinF + (jawLocalY - 0.04) * cosF);
  const jawRightX = cx + (0.145 * cosF - (jawLocalY - 0.04) * sinF);
  const jawRightY = cy + (0.145 * sinF + (jawLocalY - 0.04) * cosF);
  const chinX = cx - (jawLocalY + 0.055) * sinF;
  const chinY = cy + (jawLocalY + 0.055) * cosF;

  // Hinge struts connecting temples to mandible
  const hingeLX = cx + (-0.165 * cosF - 0.075 * sinF);
  const hingeLY = cy + (-0.165 * sinF + 0.075 * cosF);
  const hingeRX = cx + (0.165 * cosF - 0.075 * sinF);
  const hingeRY = cy + (0.165 * sinF + 0.075 * cosF);

  ras.fillCapsule(hingeLX, hingeLY, jawLeftX, jawLeftY, 0.028, 0.032, zBase + 0.26, 'bone');
  ras.fillCapsule(hingeRX, hingeRY, jawRightX, jawRightY, 0.028, 0.032, zBase + 0.26, 'bone');
  ras.fillCapsule(jawLeftX, jawLeftY, chinX, chinY, 0.034, 0.038, zBase + 0.30, 'bone', 0.12);
  ras.fillCapsule(jawRightX, jawRightY, chinX, chinY, 0.034, 0.038, zBase + 0.30, 'bone', 0.12);

  // Lower fang row along the mandible rim
  for (let i = -2; i <= 2; i++) {
    const t = i * 0.046;
    const tx = cx + (t * cosF - (jawLocalY + 0.01) * sinF);
    const ty = cy + (t * sinF + (jawLocalY + 0.01) * cosF);
    ras.plotWorld(tx, ty, zBase + 0.44, '^', i === 0 ? 15 : 8);
  }

  // Exact mouth spawn center (between upper maxilla & hinged lower mandible)
  const mouthWX = cx - (0.14 + jawDrop * 0.48) * sinF;
  const mouthWY = cy + (0.14 + jawDrop * 0.48) * cosF;
  return [mouthWX, mouthWY];
}

/**
 * Renders one full ultra-detailed Skeleton-Bone-Flower Calyx of Bone ASCII frame!
 */
export function renderCalyxFrame(pose: CalyxPose): CalyxRenderedGrid {
  const ras = new AsciiRaster(pose.phase);
  const r = makeRng(42);
  const trembleX = pose.tremble > 0.01 ? Math.sin(pose.phase * Math.PI * 22) * 0.016 * pose.tremble : 0;
  const trembleY = pose.tremble > 0.01 ? Math.cos(pose.phase * Math.PI * 18) * 0.012 * pose.tremble : 0;

  const sway = (wx: number, wy: number): [number, number] =>
    applyBotanicalSway(wx, wy, pose.swayPhase, pose.swayAmp, trembleX, trembleY);

  // =========================================================================
  // 1. BACKGROUND RUSCUS THORNY SPRIGS & BABY'S-BREATH BONE FLORETS (asciiFlowers)
  // =========================================================================
  const ruscusEnds: Array<[number, number, number]> = [
    [-0.92, -0.18, -1],
    [-0.84, -0.50, -1],
    [-0.50, -0.73, -1],
    [0.50, -0.73, 1],
    [0.84, -0.50, 1],
    [0.92, -0.18, 1],
  ];
  for (let i = 0; i < ruscusEnds.length; i++) {
    const [ex, ey, side] = ruscusEnds[i];
    const [bx, by] = sway(side * 0.06, 0.36 + pose.spineLift * 0.3);
    const [tx, ty] = sway(ex, ey + pose.spineLift * 0.8);
    const bend = side * 0.14;
    const pts: [number, number, number, number, number, number, number, number] = [
      bx,
      by,
      lerp(bx, tx, 0.32) + bend,
      lerp(by, ty, 0.35),
      lerp(bx, tx, 0.72) + bend * 0.4,
      lerp(by, ty, 0.72),
      tx,
      ty,
    ];
    ras.drawBezierStem(pts, 0.016, 0.008, 1.1, 'vine', 8, 2);
    // Alternating lance leaves along ruscus sprig (asciiFlowers pattern)
    for (let k = 0; k < 4; k++) {
      const t = 0.28 + k * 0.21;
      const [lx, ly] = bezPt(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t);
      const ang = bezAng(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t);
      const lSide = k % 2 === 0 ? 1 : -1;
      ras.drawLanceLeaf(lx, ly, ang + lSide * 0.72, 0.125, 0.032, lSide, 1.25, k === 3);
    }
  }

  // Delicate branching baby's-breath / ivory bone-floret clouds (from asciiFlowers `drawGyp`)
  const gypClusters: Array<[number, number]> = [
    [-0.64, -0.56],
    [0.64, -0.56],
    [-0.78, -0.04],
    [0.78, -0.04],
    [-0.44, 0.14],
    [0.44, 0.14],
  ];
  for (let i = 0; i < gypClusters.length; i++) {
    const [gx0, gy0] = gypClusters[i];
    const [gx, gy] = sway(gx0, gy0 + pose.spineLift * 0.65);
    const outAng = Math.atan2(gy + 0.15, gx);
    for (let b = 0; b < 5; b++) {
      const a = outAng + (b - 2) * 0.38 + (r() - 0.5) * 0.18;
      const dist = 0.06 + r() * 0.075;
      const fx = gx + Math.cos(a) * dist;
      const fy = gy + Math.sin(a) * dist;
      ras.fillCapsule(gx, gy, fx, fy, 0.006, 0.004, 1.4, 'vine');
      // Tiny ivory-bone baby's-breath floret puff
      const tw = 0.85 + 0.15 * Math.sin(pose.swayPhase * 2 + i + b);
      ras.fillDisk(fx, fy, 0.020 * tw, 1.55, b % 2 === 0 ? 8 : 13, 7, '*', '.');
    }
  }

  // =========================================================================
  // 2. GRASPING FEMUR & PHALANGEAL ROOT CLAW PEDESTAL (5 articulated roots)
  // =========================================================================
  const rootBaseY = 0.50 + pose.spineLift * 0.25 - pose.rootHeave * 0.35;
  const rootAnchorX = trembleX * 0.3;
  const rootAngles = [-1.05, -0.54, 0.0, 0.54, 1.05];
  for (let i = 0; i < rootAngles.length; i++) {
    const side = i < 2 ? -1 : i > 2 ? 1 : 0;
    const spread = rootAngles[i];
    const liftLift = Math.abs(i - 2) === 1 ? pose.rootHeave * 0.45 : pose.rootHeave * 0.25;
    const kneeX = rootAnchorX + Math.sin(spread) * 0.34;
    const kneeY = rootBaseY + 0.14 - liftLift;
    const clawX = rootAnchorX + Math.sin(spread) * (0.58 + (i === 0 || i === 4 ? 0.14 : 0.02));
    const clawY = clamp(0.755 - liftLift * 1.1 + (Math.abs(i - 2) === 2 ? -0.025 : 0.015), 0.55, 0.78);

    // Upper femur root segment + knuckled knee condyle + grasping phalangeal claw tip
    ras.fillCapsule(rootAnchorX + side * 0.06, rootBaseY - 0.04, kneeX, kneeY, 0.056, 0.042, 5.2 + (i === 2 ? 0.3 : 0), 'bone', 0.06);
    ras.fillDisk(kneeX, kneeY, 0.044, 5.45, 8, 6, 'O', '#');
    ras.fillCapsule(kneeX, kneeY, clawX, clawY, 0.036, 0.013, 5.3 + (i === 2 ? 0.25 : 0), 'bone', 0.12);
    // Razor bone-thorn spur off each root knuckle
    ras.fillCapsule(
      kneeX,
      kneeY - 0.01,
      kneeX + (side || 1) * 0.095,
      kneeY - 0.075,
      0.014,
      0.004,
      5.55,
      'thorn'
    );
  }
  // Pelvic Sacrum Calyx Collar fusing roots into the spine
  ras.fillDisk(rootAnchorX, rootBaseY - 0.02, 0.105, 5.65, 7, 5, '#', '=');
  ras.fillDisk(rootAnchorX - 0.095, rootBaseY + 0.02, 0.058, 5.6, 7, 6, 'o', ':');
  ras.fillDisk(rootAnchorX + 0.095, rootBaseY + 0.02, 0.058, 5.6, 7, 6, 'o', ':');

  // =========================================================================
  // 3. CURVING VERTEBRAL SPINE, OPEN OSSUARY RIBCAGE & THORNY VINES
  // =========================================================================
  const skullCenterRawX = 0.0;
  const skullCenterRawY = -0.34 + pose.spineLift;
  const [crownX, crownY] = sway(skullCenterRawX, skullCenterRawY);

  // 8 articulated ivory vertebrae rising from pelvic sacrum to skull atlas
  const spinePts: Array<[number, number]> = [];
  const VERTEBRAE = 8;
  for (let i = 0; i <= VERTEBRAE; i++) {
    const t = i / VERTEBRAE;
    const rawX = Math.sin(t * Math.PI * 1.15) * 0.045;
    const rawY = lerp(rootBaseY - 0.04, skullCenterRawY + 0.19, t);
    const pt = sway(rawX, rawY);
    spinePts.push(pt);
    if (i > 0) {
      const prev = spinePts[i - 1];
      ras.fillCapsule(prev[0], prev[1], pt[0], pt[1], 0.044 - t * 0.008, 0.038 - t * 0.006, 5.75, 'bone');
      // Vertebral transverse processes (spiny horizontal bone knobs)
      ras.fillCapsule(pt[0] - 0.068, pt[1], pt[0] + 0.068, pt[1], 0.015, 0.015, 5.82, 'bone', 0.14);
    }
  }

  // Bioluminescent floral heart-ovary pulsing inside the open ribcage
  const [heartX, heartY] = spinePts[4];
  ras.fillDisk(
    heartX,
    heartY,
    0.072 + pose.sporeGlow * 0.025,
    5.45,
    pose.sporeGlow > 0.5 ? 12 : 3,
    pose.sporeGlow > 0.5 ? 11 : 1,
    pose.sporeGlow > 0.5 ? '@' : '*',
    '~'
  );

  // 5 Pairs of Curving Ossuary Ribs flanking the spine like a skeletal calyx basket
  const bloomNodes: Array<[number, number]> = [];
  for (let rIdx = 0; rIdx < 5; rIdx++) {
    const [sx, sy] = spinePts[2 + rIdx];
    const widthScale = Math.sin(((rIdx + 0.7) / 5.4) * Math.PI);
    const ribSpan = 0.18 + widthScale * 0.16;
    for (const side of [-1, 1]) {
      const midX = sx + side * ribSpan * 0.78;
      const midY = sy - 0.028;
      const tipX = sx + side * (ribSpan * 0.62);
      const tipY = sy + 0.065;
      ras.fillCapsule(sx + side * 0.03, sy, midX, midY, 0.024, 0.020, 6.05, 'bone', 0.12);
      ras.fillCapsule(midX, midY, tipX, tipY, 0.020, 0.011, 6.18, 'bone', 0.18);
      // Tiny emerald thorn bud sprouting off mid-rib
      if (rIdx === 1 || rIdx === 3) {
        ras.drawLanceLeaf(midX, midY, side > 0 ? -0.35 : Math.PI + 0.35, 0.12, 0.032, side, 6.0, true);
      }
    }
  }

  // Entwined spiraling thorny emerald vine climbing up the vertebral column
  for (let s = 0; s < 2; s++) {
    const sign = s === 0 ? 1 : -1;
    const p0 = spinePts[0];
    const p1 = spinePts[3];
    const p2 = spinePts[5];
    const p3 = spinePts[7];
    ras.drawBezierStem(
      [
        p0[0] + sign * 0.11,
        p0[1] + 0.06,
        p1[0] - sign * 0.19,
        p1[1],
        p2[0] + sign * 0.21,
        p2[1],
        p3[0] - sign * 0.08,
        p3[1],
      ],
      0.022,
      0.014,
      6.35,
      'vine',
      12,
      4
    );
  }

  // =========================================================================
  // 4. FLANKING SECONDARY asciiFlowers BONE-LILIES & SKULL-BUDS (Bouquet!)
  // =========================================================================
  const sideBlooms: Array<{
    tx: number;
    ty: number;
    dir: number;
    size: number;
    open: number;
    miniSkull: boolean;
  }> = [
    { tx: -0.66, ty: -0.22, dir: -2.42, size: 0.22, open: clamp(0.88 * pose.sideBloom, 0.5, 1.15), miniSkull: true },
    { tx: 0.66, ty: -0.22, dir: -0.72, size: 0.22, open: clamp(0.88 * pose.sideBloom, 0.5, 1.15), miniSkull: true },
    { tx: -0.52, ty: 0.12, dir: -2.75, size: 0.165, open: clamp(0.55 * pose.sideBloom, 0.3, 0.95), miniSkull: false },
    { tx: 0.52, ty: 0.12, dir: -0.39, size: 0.165, open: clamp(0.55 * pose.sideBloom, 0.3, 0.95), miniSkull: false },
  ];

  for (let i = 0; i < sideBlooms.length; i++) {
    const sb = sideBlooms[i];
    const side = sb.tx < 0 ? -1 : 1;
    const base = spinePts[i < 2 ? 4 : 2];
    const [tx, ty] = sway(sb.tx, sb.ty + pose.spineLift * 0.85);
    bloomNodes.push(worldToNorm(tx, ty));
    const stemPts: [number, number, number, number, number, number, number, number] = [
      base[0] + side * 0.05,
      base[1],
      lerp(base[0], tx, 0.35),
      base[1] - 0.04,
      lerp(base[0], tx, 0.72),
      ty + 0.14,
      tx,
      ty,
    ];
    // Bone-plated stem with spiraling lance leaves
    ras.drawBezierStem(stemPts, 0.024, 0.014, 3.8, i < 2 ? 'bone' : 'vine', 10, 3);
    for (let lf = 0; lf < 2; lf++) {
      const t = 0.38 + lf * 0.28;
      const [lx, ly] = bezPt(stemPts[0], stemPts[1], stemPts[2], stemPts[3], stemPts[4], stemPts[5], stemPts[6], stemPts[7], t);
      const ang = bezAng(stemPts[0], stemPts[1], stemPts[2], stemPts[3], stemPts[4], stemPts[5], stemPts[6], stemPts[7], t);
      ras.drawLanceLeaf(lx, ly, ang + (lf === 0 ? side : -side) * 0.75, 0.15, 0.036, side, 3.95, true);
    }
    drawBoneLilyBloom(ras, tx, ty, sb.dir + pose.skullTilt * 0.4, sb.size, sb.open, 4.15, i * 17 + 3, sb.miniSkull);
  }

  // =========================================================================
  // 5. COLOSSAL BLOOMING CALYX CROWN (2-tier 10-tepal asciiFlowers Rose-Lily
  //    + 6 Feathered Bone-Sepal Gill Fronds + Reaching Stamens!)
  // =========================================================================
  const outerCount = 10;
  const outerL = 0.375 * (0.86 + 0.24 * pose.bloomOpen);
  const outerW = 0.118 * (0.88 + 0.18 * pose.bloomOpen);
  for (let i = 0; i < outerCount; i++) {
    const pAngle = (i / outerCount) * Math.PI * 2 + pose.petalSpin + pose.skullTilt * 0.6;
    const ox = crownX + Math.cos(pAngle) * 0.125;
    const oy = crownY + Math.sin(pAngle) * 0.105;
    const curl = (i % 2 === 0 ? 1 : -1) * 0.42;
    ras.drawAsciiTepal(ox, oy, pAngle, outerL, outerW, curl, pose.bloomOpen, 2.75 + (i % 2) * 0.18, {
      boneRim: true,
      innerLayer: false,
      spots: true,
      seed: i + 1,
      brightBoost: pose.sporeGlow * 0.45,
    });
  }

  // 6 Feathered Bone-Sepal Frills (3 per side honoring Thorn Garden's iconic silhouette)
  for (const side of [-1, 1]) {
    for (let g = 0; g < 3; g++) {
      const gAng =
        (side < 0 ? Math.PI : 0) +
        side * (-0.52 + g * 0.46) +
        Math.sin(pose.swayPhase * 1.5 + g) * 0.08 +
        pose.skullTilt * 0.5;
      const gx0 = crownX + Math.cos(gAng) * 0.18;
      const gy0 = crownY + Math.sin(gAng) * 0.14;
      const gx1 = crownX + Math.cos(gAng) * 0.49;
      const gy1 = crownY + Math.sin(gAng) * 0.41;
      ras.fillCapsule(gx0, gy0, gx1, gy1, 0.017, 0.006, 4.9, 'bone', 0.15);
      // Pair of luminous rose-thorn pinnae off each bone frond
      for (let f = 1; f <= 2; f++) {
        const ft = f * 0.36;
        const fx = lerp(gx0, gx1, ft);
        const fy = lerp(gy0, gy1, ft);
        ras.fillCapsule(
          fx,
          fy,
          fx + Math.cos(gAng + 0.65) * 0.085,
          fy + Math.sin(gAng + 0.65) * 0.085,
          0.011,
          0.004,
          4.95,
          'thorn'
        );
        ras.fillCapsule(
          fx,
          fy,
          fx + Math.cos(gAng - 0.65) * 0.085,
          fy + Math.sin(gAng - 0.65) * 0.085,
          0.011,
          0.004,
          4.95,
          'thorn'
        );
      }
    }
  }

  // Inner 8-tepal luminous blush-pink crown framing the skull face
  const innerCount = 8;
  const innerL = 0.255 * (0.85 + 0.26 * pose.bloomOpen);
  const innerW = 0.086 * (0.88 + 0.18 * pose.bloomOpen);
  for (let i = 0; i < innerCount; i++) {
    const pAngle = (i / innerCount) * Math.PI * 2 + 0.39 - pose.petalSpin * 0.65 + pose.skullTilt * 0.8;
    const ox = crownX + Math.cos(pAngle) * 0.105;
    const oy = crownY + Math.sin(pAngle) * 0.085;
    ras.drawAsciiTepal(ox, oy, pAngle, innerL, innerW, i % 2 === 0 ? -0.35 : 0.35, pose.bloomOpen, 6.45 + (i % 2) * 0.1, {
      boneRim: false,
      innerLayer: true,
      spots: true,
      seed: i + 31,
      brightBoost: pose.sporeGlow * 0.6,
    });
  }

  // 6 Reaching Bone-Tipped Stamens & Golden Pollen Anthers crowning the skull (from asciiFlowers!)
  for (let i = 0; i < 6; i++) {
    const sAng = -Math.PI * 0.88 + (i / 5) * Math.PI * 0.76 + pose.skullTilt * 0.7;
    const sLen = 0.35 + (i === 2 || i === 3 ? 0.06 : 0) + pose.bloomOpen * 0.04;
    const midX = crownX + Math.cos(sAng) * (sLen * 0.56);
    const midY = crownY + Math.sin(sAng) * (sLen * 0.56) - 0.04;
    const tipX = crownX + Math.cos(sAng) * sLen;
    const tipY = crownY + Math.sin(sAng) * sLen;
    ras.fillCapsule(crownX + Math.cos(sAng) * 0.15, crownY + Math.sin(sAng) * 0.12, midX, midY, 0.010, 0.007, 7.1, 'stamen');
    ras.fillCapsule(midX, midY, tipX, tipY, 0.007, 0.005, 7.15, 'stamen');
    ras.fillDisk(tipX, tipY, 0.025, 7.25, 14, 15, '@', '*');
  }

  // =========================================================================
  // 6. CENTERPIECE SCULPTED OSSUARY SKULL & HINGED MANDIBLE
  // =========================================================================
  const [mouthWX, mouthWY] = drawOssuarySkull(
    ras,
    crownX,
    crownY,
    pose.skullTilt,
    pose.jawOpen,
    pose.sporeGlow,
    7.4
  );

  // =========================================================================
  // 7. TWIN FOREGROUND ARTICULATED BRIAR-BONE WHIP VINES (Delayed-Gratification Lag)
  // =========================================================================
  const shoulderLPos: [number, number] = [spinePts[4][0] - 0.16, spinePts[4][1] + 0.02];
  const shoulderRPos: [number, number] = [spinePts[4][0] + 0.16, spinePts[4][1] + 0.02];

  const drawBriarWhip = (side: -1 | 1): [number, number] => {
    const bx = side < 0 ? shoulderLPos[0] : shoulderRPos[0];
    const by = side < 0 ? shoulderLPos[1] : shoulderRPos[1];

    const swing = pose.whipSwing;
    const lag = pose.whipLag;
    const ext = 0.62 + Math.abs(swing) * 0.34;
    const baseAng = side > 0 ? 0.18 - swing * 0.82 : Math.PI - 0.18 + swing * 0.82;

    const p1x = bx + Math.cos(baseAng + side * 0.35) * (ext * 0.42);
    const p1y = by + Math.sin(baseAng + side * 0.35) * (ext * 0.42) - 0.08 * Math.abs(swing);
    const p2x = bx + Math.cos(baseAng - side * 0.42 * (1 + lag * 0.5)) * (ext * 0.78);
    const p2y = by + Math.sin(baseAng - side * 0.42 * (1 + lag * 0.5)) * (ext * 0.78) + lag * 0.16;
    const tipX = clamp(bx + Math.cos(baseAng + side * lag * 0.48) * ext, -1.16, 1.16);
    const tipY = clamp(by + Math.sin(baseAng + side * lag * 0.48) * ext + lag * 0.12, -0.74, 0.72);

    const pts: [number, number, number, number, number, number, number, number] = [
      bx,
      by,
      p1x,
      p1y,
      p2x,
      p2y,
      tipX,
      tipY,
    ];
    const tipAng = bezAng(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], 1);
    const scytheX = clamp(tipX + Math.cos(tipAng + side * 0.32) * 0.115, -1.18, 1.18);
    const scytheY = clamp(tipY + Math.sin(tipAng + side * 0.32) * 0.115, -0.76, 0.75);

    if (!pose.hideBriarArms) {
      ras.drawBezierStem(pts, 0.032, 0.011, 8.6, 'vine', 14, 6);
      // Razor curved ivory bone-scythe blade at each whip tip!
      ras.fillCapsule(tipX, tipY, scytheX, scytheY, 0.022, 0.005, 8.85, 'bone', 0.25);

      // Dodge glint star during coiled anticipation
      if (pose.tremble > 0.35) {
        ras.fillDisk(scytheX, scytheY, 0.032 * pose.tremble, 9.2, 15, 13, '@', '*');
      }
    }
    return [scytheX, scytheY];
  };

  const [vineLX, vineLY] = drawBriarWhip(-1);
  const [vineRX, vineRY] = drawBriarWhip(1);

  // =========================================================================
  // 8. ACTIVE ATTACK ASCII VFX LAYERS (Strictly inside safe bounds!)
  // =========================================================================
  if (pose.sporeBurst > 0.05) {
    const count = Math.round(18 + pose.sporeBurst * 22);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + pose.phase * 4.5;
      const dist = 0.10 + ((i * 0.17 + pose.phase * 1.4) % 1) * (0.34 * pose.sporeBurst);
      const sx = mouthWX + Math.cos(a) * dist * 1.15;
      const sy = mouthWY + Math.sin(a) * dist * 0.85;
      ras.plotWorld(sx, sy, 9.4, i % 3 === 0 ? '*' : i % 2 === 0 ? 'o' : '+', i % 2 === 0 ? 12 : 3);
    }
  }

  if (pose.whipSlash > 0.05) {
    for (const side of [-1, 1]) {
      const arcSteps = 18;
      for (let i = 0; i < arcSteps; i++) {
        const t = i / (arcSteps - 1);
        const a = (side > 0 ? -0.95 : Math.PI + 0.95) + side * (t * 2.15 - 0.55);
        const rad = 0.78 + Math.sin(t * Math.PI) * 0.24;
        const sx = clamp(crownX + Math.cos(a) * rad, -1.18, 1.18);
        const sy = clamp(crownY + 0.22 + Math.sin(a) * rad * 0.72, -0.74, 0.74);
        ras.plotWorld(
          sx,
          sy,
          9.5,
          t > 0.3 && t < 0.75 ? (side > 0 ? ')' : '(') : '~',
          t > 0.35 && t < 0.7 ? 15 : 12
        );
      }
    }
  }

  if (pose.rootShock > 0.05) {
    const ringW = 0.35 + pose.rootShock * 0.72;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const rx = clamp(rootAnchorX + Math.cos(a) * ringW, -1.18, 1.18);
      const ry = clamp(0.73 + Math.sin(a) * 0.055, -0.76, 0.78);
      ras.plotWorld(rx, ry, 9.3, i % 3 === 0 ? '^' : '=', i % 2 === 0 ? 3 : 12);
    }
  }

  if (pose.petalVortex > 0.05) {
    const pCount = 24;
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2 + pose.petalSpin * 2.2;
      const rSpiral = 0.42 + ((i * 0.11 + pose.phase) % 0.65) * 0.68 * pose.petalVortex;
      const px = clamp(crownX + Math.cos(a) * rSpiral, -1.18, 1.18);
      const py = clamp(crownY + Math.sin(a) * rSpiral * 0.75, -0.76, 0.75);
      ras.plotWorld(px, py, 9.45, i % 2 === 0 ? '*' : '~', i % 3 === 0 ? 13 : 11);
    }
  }

  // Finalize lines & counts
  const lines: string[] = new Array(CALYX_ROWS);
  let nonSpaceCount = 0;
  let boneCellCount = 0;
  let floraCellCount = 0;

  for (let row = 0; row < CALYX_ROWS; row++) {
    let s = '';
    const off = row * CALYX_COLS;
    for (let col = 0; col < CALYX_COLS; col++) {
      const code = ras.chBuf[off + col];
      s += String.fromCharCode(code);
      if (code !== 32) {
        nonSpaceCount++;
        const ink = ras.inkBuf[off + col];
        if (ink >= 5 && ink <= 8) boneCellCount++;
        else floraCellCount++;
      }
    }
    lines[row] = s;
  }

  return {
    cols: CALYX_COLS,
    rows: CALYX_ROWS,
    lines,
    paletteCodes: ras.inkBuf,
    mouth: worldToNorm(mouthWX, mouthWY),
    crown: worldToNorm(crownX, crownY),
    shoulderL: worldToNorm(shoulderLPos[0], shoulderLPos[1]),
    shoulderR: worldToNorm(shoulderRPos[0], shoulderRPos[1]),
    vineL: worldToNorm(vineLX, vineLY),
    vineR: worldToNorm(vineRX, vineRY),
    roots: worldToNorm(rootAnchorX, 0.72),
    bloomNodes,
    nonSpaceCount,
    boneCellCount,
    floraCellCount,
  };
}

function compactFrame(grid: CalyxRenderedGrid): CompactCalyxFrame {
  const rows: Array<[number, Array<[number, string, string]>]> = [];
  for (let row = 0; row < grid.rows; row++) {
    const line = grid.lines[row];
    const off = row * grid.cols;
    const segs: Array<[number, string, string]> = [];
    let col = 0;
    while (col < grid.cols) {
      if (line.charCodeAt(col) === 32) {
        col++;
        continue;
      }
      const start = col;
      let chars = '';
      let inks = '';
      while (col < grid.cols && line.charCodeAt(col) !== 32) {
        chars += line[col];
        inks += grid.paletteCodes[off + col].toString(16);
        col++;
      }
      segs.push([start, chars, inks]);
    }
    if (segs.length > 0) {
      rows.push([row, segs]);
    }
  }
  return {
    w: grid.cols,
    h: grid.rows,
    r: rows,
    mouth: grid.mouth,
    crown: grid.crown,
    shoulderL: grid.shoulderL,
    shoulderR: grid.shoulderR,
    vineL: grid.vineL,
    vineR: grid.vineR,
    roots: grid.roots,
    bloomNodes: grid.bloomNodes,
  };
}

// =========================================================================
// 5 ARTICULATED ANIMATION BANKS (82 Total Baked Frames)
// =========================================================================
function poseForIdle(p: number): CalyxPose {
  const a = p * Math.PI * 2;
  return {
    phase: p,
    swayPhase: a,
    swayAmp: 1.0,
    spineLift: Math.sin(a) * 0.022,
    skullTilt: Math.sin(a - 0.5) * 0.065,
    jawOpen: 0.08 + (Math.sin(a) * 0.5 + 0.5) * 0.14,
    bloomOpen: 0.90 + Math.sin(a) * 0.08,
    petalSpin: Math.sin(a) * 0.05,
    sporeGlow: 0.25 + (Math.sin(a) * 0.5 + 0.5) * 0.20,
    whipSwing: Math.sin(a) * 0.22,
    whipLag: Math.sin(a - 0.9) * 0.25,
    rootHeave: Math.sin(a) * 0.03,
    sideBloom: 0.92 + Math.sin(a + 1.1) * 0.08,
    tremble: 0,
    sporeBurst: 0,
    whipSlash: 0,
    rootShock: 0,
    petalVortex: 0,
  };
}

function poseForSpore(p: number): CalyxPose {
  // Delayed inhale -> jaw unhinges wide + petals flare -> bioluminescent spore exhalation
  const inhale = smoothstep(0.0, 0.34, p) * (1 - smoothstep(0.34, 0.55, p));
  const exhale = smoothstep(0.34, 0.56, p) * (1 - smoothstep(0.84, 1.0, p));
  return {
    phase: p,
    swayPhase: p * Math.PI * 2,
    swayAmp: 0.55,
    spineLift: -inhale * 0.045 + exhale * 0.055,
    skullTilt: -inhale * 0.12 + exhale * 0.10,
    jawOpen: 0.10 + inhale * 0.22 + exhale * 0.95,
    bloomOpen: 0.85 - inhale * 0.18 + exhale * 0.35,
    petalSpin: exhale * 0.18,
    sporeGlow: clamp(0.28 + inhale * 0.45 + exhale * 0.72, 0, 1),
    whipSwing: -inhale * 0.38 + exhale * 0.32,
    whipLag: -inhale * 0.3 + exhale * 0.25,
    rootHeave: inhale * 0.06,
    sideBloom: 0.88 + exhale * 0.28,
    tremble: inhale * 0.65 + exhale * 0.28,
    sporeBurst: exhale,
    whipSlash: 0,
    rootShock: 0,
    petalVortex: 0,
  };
}

function poseForVineWhip(p: number): CalyxPose {
  // Delayed-gratification coil back (0..0.42) -> trembling glint hold (0.36..0.48) -> explosive S-lash (0.48..0.78) -> follow-through
  let swing = 0;
  let lag = 0;
  let tremble = 0;
  let slash = 0;
  if (p < 0.38) {
    const t = smoothstep(0, 0.38, p);
    swing = -1.18 * t;
    lag = -0.85 * t;
    tremble = smoothstep(0.20, 0.38, p) * 0.85;
  } else if (p < 0.48) {
    swing = -1.22;
    lag = -0.95;
    tremble = 1.0;
  } else if (p < 0.76) {
    const t = smoothstep(0.48, 0.76, p);
    swing = lerp(-1.22, 1.32, t);
    lag = lerp(-0.95, 1.15, Math.pow(t, 0.72));
    slash = Math.sin(t * Math.PI);
    tremble = 0.25 * (1 - t);
  } else {
    const t = smoothstep(0.76, 1.0, p);
    swing = lerp(1.32, 0, t);
    lag = lerp(1.15, 0, t);
  }

  return {
    phase: p,
    swayPhase: p * Math.PI * 2,
    swayAmp: 0.85,
    spineLift: swing < 0 ? 0.045 * Math.abs(swing) : -0.04 * swing,
    skullTilt: swing * 0.14,
    jawOpen: 0.15 + Math.max(0, slash) * 0.55,
    bloomOpen: 0.90 + Math.abs(swing) * 0.14,
    petalSpin: swing * 0.12,
    sporeGlow: 0.35 + tremble * 0.55 + slash * 0.45,
    whipSwing: swing,
    whipLag: lag,
    rootHeave: swing < 0 ? -0.06 : 0.08 * slash,
    sideBloom: 0.92 + slash * 0.18,
    tremble,
    sporeBurst: 0,
    whipSlash: slash,
    rootShock: 0,
    petalVortex: 0,
  };
}

function poseForRootSlam(p: number): CalyxPose {
  // Roots rear up high (0..0.44) -> trembling suspension -> seismic ground slam (0.50..0.72) -> shockwave recovery
  let heave = 0;
  let lift = 0;
  let shock = 0;
  let tremble = 0;
  if (p < 0.42) {
    const t = smoothstep(0, 0.42, p);
    heave = 0.22 * t;
    lift = -0.06 * t;
    tremble = smoothstep(0.24, 0.42, p) * 0.9;
  } else if (p < 0.52) {
    heave = 0.23;
    lift = -0.065;
    tremble = 1.0;
  } else if (p < 0.74) {
    const t = smoothstep(0.52, 0.74, p);
    heave = lerp(0.23, -0.18, t);
    lift = lerp(-0.065, 0.055, t);
    shock = Math.sin(t * Math.PI);
    tremble = 0.4 * (1 - t);
  } else {
    const t = smoothstep(0.74, 1.0, p);
    heave = lerp(-0.18, 0, t);
    lift = lerp(0.055, 0, t);
  }

  return {
    phase: p,
    swayPhase: p * Math.PI * 2,
    swayAmp: 0.65,
    spineLift: lift,
    skullTilt: heave * 0.45,
    jawOpen: 0.18 + shock * 0.78,
    bloomOpen: 0.88 + shock * 0.26,
    petalSpin: shock * 0.25,
    sporeGlow: 0.30 + tremble * 0.45 + shock * 0.65,
    whipSwing: heave * 2.4,
    whipLag: -heave * 1.8,
    rootHeave: heave,
    sideBloom: 0.85 + shock * 0.32,
    tremble,
    sporeBurst: 0,
    whipSlash: 0,
    rootShock: shock,
    petalVortex: 0,
  };
}

function poseForPetalStorm(p: number): CalyxPose {
  // Full-bloom spinning rose calyx vortex (0..1 continuous crescendo)
  const bloomRamp = smoothstep(0, 0.22, p) * (1 - smoothstep(0.86, 1.0, p));
  return {
    phase: p,
    swayPhase: p * Math.PI * 4,
    swayAmp: 1.15,
    spineLift: Math.sin(p * Math.PI * 2) * 0.04,
    skullTilt: Math.sin(p * Math.PI * 4) * 0.11,
    jawOpen: 0.22 + bloomRamp * 0.82,
    bloomOpen: 0.96 + bloomRamp * 0.36,
    petalSpin: p * Math.PI * 2 * 0.4,
    sporeGlow: 0.45 + bloomRamp * 0.55,
    whipSwing: Math.sin(p * Math.PI * 4) * 0.68,
    whipLag: Math.cos(p * Math.PI * 4) * 0.55,
    rootHeave: Math.sin(p * Math.PI * 2) * 0.06,
    sideBloom: 1.0 + bloomRamp * 0.26,
    tremble: bloomRamp * 0.35,
    sporeBurst: bloomRamp * 0.45,
    whipSlash: 0,
    rootShock: 0,
    petalVortex: bloomRamp,
  };
}

export function buildAllCalyxBanks(): CalyxBanks {
  const bake = (n: number, poseFn: (p: number) => CalyxPose, loop: boolean): CompactCalyxFrame[] => {
    const out: CompactCalyxFrame[] = [];
    for (let i = 0; i < n; i++) {
      const p = loop ? i / n : i / Math.max(1, n - 1);
      out.push(compactFrame(renderCalyxFrame(poseFn(p))));
    }
    return out;
  };
  return {
    idle: bake(16, poseForIdle, true),
    spore: bake(16, poseForSpore, false),
    vinewhip: bake(18, poseForVineWhip, false),
    rootslam: bake(16, poseForRootSlam, false),
    petalstorm: bake(16, poseForPetalStorm, true),
    armlessSpore: bake(12, (p) => ({ ...poseForSpore(p), hideBriarArms: true }), true),
  };
}

/**
 * Generates the pure 7-bit ASCII 48-frame animation sheet (`FRAME 0`..`FRAME 47`)
 * showcasing the Skeleton-Bone-Flower mashup across idle sway, spore unhinge,
 * briar-bone whip lash, femur-root slam, and full-bloom petal storm.
 */
export function generateCalyxOfBoneTxt48(frameCount = 48): string {
  const parts: string[] = [];
  for (let f = 0; f < frameCount; f++) {
    let pose: CalyxPose;
    if (f < 16) {
      pose = poseForIdle(f / 16);
    } else if (f < 24) {
      pose = poseForSpore((f - 16) / 7);
    } else if (f < 32) {
      pose = poseForVineWhip((f - 24) / 7);
    } else if (f < 40) {
      pose = poseForRootSlam((f - 32) / 7);
    } else {
      pose = poseForPetalStorm((f - 40) / Math.max(1, frameCount - 40));
    }
    const grid = renderCalyxFrame(pose);
    parts.push(`FRAME ${f}\n` + grid.lines.join('\n'));
  }
  return parts.join('\n\n') + '\n';
}

/**
 * Generates the standalone playable `Calyx_of_Bone.html` encounter file:
 * - Instant-loading baked 16-ink Skeleton-Bone-Flower ASCII canvas (94 frames, 6 banks incl. armlessSpore)
 * - Seamless elliptical bioluminescent aura (pink/emerald, zero rectangular clipping)
 * - Pure canvas-baked botanical-bone projectile sprites (zero raw emojis, zero external 404s)
 * - All 5 reworked Thorn Garden attacks with delayed gratification, locked telegraphs,
 *   whip ribbon trails, seismic screenshakes, slower expanding-orbit Petal Storm,
 *   and live rigged ASCII stretched Briar-Bone Vine Bump Walls
 * - Exact Thorn Garden lore quotes, orbiting bone-leaves that release on engagement,
 *   WPBossTime (with setPaused), Purgatory window.game/MIMIC_CORE/ws-shattered sync,
 *   BOSS_ARENA_CMD Studio bridge, and __bossArenaDebug.
 */
export function generateCalyxOfBoneBossHtml(): string {
  const banks = buildAllCalyxBanks();
  const payload = safeJsonForScriptTag({
    cols: CALYX_COLS,
    rows: CALYX_ROWS,
    inks: CALYX_INKS,
    banks,
    worldSpanX: WORLD_SPAN_X,
    worldSpanY: WORLD_SPAN_Y,
    monoW: MONO_WIDTH_RATIO,
    monoH: MONO_LINE_HEIGHT_RATIO,
  });

  const title = escapeHtmlText('Calyx of Bone — Reliquary Overgrown');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    :root { --flash: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 50% 62%, #0e1e11 0%, #071009 48%, #030704 100%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f4efe2;
      user-select: none;
    }

    #arena-fx {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 6;
      pointer-events: none;
    }

    #boss-canvas {
      position: fixed;
      left: 50%;
      top: 52%;
      transform: translate(-50%, -50%);
      z-index: 12;
      pointer-events: auto;
      background: transparent;
      will-change: transform, left, top;
    }

    #vine-arms-canvas {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 14;
      pointer-events: none;
    }

    #flash-overlay {
      position: fixed;
      inset: 0;
      z-index: 40;
      pointer-events: none;
      background: radial-gradient(circle at 50% 50%, rgba(255, 110, 185, 0.36), rgba(51, 255, 102, 0.16) 62%, transparent 100%);
      opacity: var(--flash);
    }

    .vignette {
      position: fixed;
      inset: 0;
      z-index: 20;
      pointer-events: none;
      background: radial-gradient(circle at center, transparent 42%, rgba(3, 8, 4, 0.88) 100%);
    }

    .matrix-image {
      position: fixed;
      top: 0;
      left: 0;
      pointer-events: auto;
      will-change: transform, opacity;
      transform-origin: center center;
    }

    #narrative-container {
      --hud-accent-rgb: 255, 100, 180;
      position: fixed;
      left: 50%;
      bottom: clamp(56px, 10vh, 96px);
      transform: translateX(-50%);
      width: min(88vw, 860px);
      text-align: center;
      pointer-events: none;
      z-index: 52;
      transition: opacity 0.55s ease;
    }

    #narrative {
      display: inline-block;
      max-width: 100%;
      margin: 0 auto;
      padding: 4px 10px;
      font-size: clamp(0.86rem, min(1.7vw, 2.8vh), 1.22rem);
      line-height: 1.44;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: #f6f1e6;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 18px rgba(255, 92, 168, 0.42);
      transition: opacity 0.55s ease, color 0.35s ease;
    }

    #narrative[data-tone="muted"] { color: #c7d2cb; }
    #narrative[data-tone="danger"] { color: #ffd4e5; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 18px rgba(255, 61, 142, 0.65); }
    #narrative[data-tone="success"] { color: #c6ffd6; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(51, 255, 102, 0.55); }

    #timer-container {
      position: fixed;
      bottom: 22px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 50;
      pointer-events: none;
    }

    #progress-bar-bg {
      width: min(400px, 82vw);
      height: 8px;
      background: rgba(8, 22, 11, 0.85);
      border: 1px solid rgba(51, 255, 102, 0.68);
      border-radius: 999px;
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #33ff66, #ff6eb4, #ff3888);
      box-shadow: 0 0 12px rgba(255, 110, 180, 0.8);
      transition: width 0.2s linear;
    }
  </style>
</head>
<body>
  <canvas id="arena-fx"></canvas>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="vine-arms-canvas"></canvas>
  <div id="flash-overlay"></div>
  <div class="vignette"></div>

  <div id="narrative-container">
    <div id="narrative">&quot;Tread soft, O stray. My thorns drink bitter glare.&quot;</div>
  </div>
  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <script id="calyx-data" type="application/json">${payload}</script>

  <script>
    /* Shared WPBossLoading immediate readiness handshake */
    (function () {
      document.documentElement.setAttribute('data-boss-load', 'ready');
      window.WPBossLoading = {
        ready: true,
        setProgress: function () {},
        setStatus: function () {},
        finish: function () {
          try { window.dispatchEvent(new CustomEvent('wp-boss-ready')); } catch (_) {}
          try { window.postMessage({ action: 'WS_BOSS_READY', source: 'boss-page' }, '*'); } catch (_) {}
        }
      };
    })();
  </script>

  <script>
    /* Shared WPBossTime clock with setPaused support for smooth deterministic inspection */
    var wpDt = 0;
    var wpStep = 1;
    window.WPBossTime = (function () {
      var FRAME = 1 / 60;
      var MAX_DT = 0.08;
      var MAX_SCALE = 64;
      var MAX_STEPS = 12;
      var last = 0;
      var manualPaused = false;
      var clock = { dt: 0, step: 1, frames: 0, embedded: false, paused: false, scale: 1, wall: 0 };

      function stampOf(now) {
        if (typeof now === 'number' && now > 0) return now;
        return (window.performance && performance.now) ? performance.now() : Date.now();
      }
      function tick(now) {
        var stamp = stampOf(now);
        var wall = last ? (stamp - last) / 1000 : FRAME;
        last = stamp;
        if (!(wall > 0)) wall = 0;
        if (wall > MAX_DT) wall = MAX_DT;

        var game = window.game;
        var embedded = !!(game && typeof game.time === 'number');
        var scale = 1;
        var paused = manualPaused;
        if (embedded) {
          scale = Number(game.timeScale);
          if (!isFinite(scale) || scale === 0) scale = 1;
          scale = Math.max(0, Math.min(MAX_SCALE, scale));
          if (game.paused === true) paused = true;
        }
        var dt = Math.min(wall * scale, MAX_STEPS * FRAME);
        clock.wall = wall;
        clock.embedded = embedded;
        clock.paused = paused;
        clock.scale = scale;
        clock.dt = paused ? 0 : dt;
        clock.step = clock.dt / FRAME;
        clock.frames++;
        wpDt = clock.dt;
        wpStep = clock.step;
        return clock;
      }
      function reset() {
        last = 0;
        clock.dt = 0;
        clock.step = 1;
        clock.frames = 0;
        wpDt = 0;
        wpStep = 1;
      }
      function setPaused(p) {
        manualPaused = Boolean(p);
        if (!manualPaused) last = 0;
      }
      return { tick: tick, reset: reset, setPaused: setPaused, clock: clock };
    })();
  </script>

  <script>
    (function () {
      const DATA = JSON.parse(document.getElementById('calyx-data').textContent);
      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');
      const vineCanvas = document.getElementById('vine-arms-canvas');
      const vineCtx = vineCanvas.getContext('2d');
      const narrEl = document.getElementById('narrative');
      const progBar = document.getElementById('progress-bar-fill');

      const COLS = DATA.cols;
      const ROWS = DATA.rows;
      const INKS = DATA.inks;
      const WORLD_SPAN_X = DATA.worldSpanX || 2.54;
      const WORLD_SPAN_Y = DATA.worldSpanY || 1.72;
      const FLOWERS_RAMP = ' .:-=+*cxoaX#%&@';
      const BONE_RAMP = ' .,:;-~=+*oO0HNM#@';
      const CELL_W = 5.4;
      const CELL_H = 9.4;
      const BASE_W = Math.ceil(COLS * CELL_W);
      const BASE_H = Math.ceil(ROWS * CELL_H);
      canvas.width = BASE_W;
      canvas.height = BASE_H;

      let vw = window.innerWidth;
      let vh = window.innerHeight;
      let bossX = vw * 0.5;
      let bossY = vh * 0.54;
      let curShakeX = 0;
      let curShakeY = 0;
      let mouseX = vw * 0.5;
      let mouseY = vh * 0.34;

      const layout = { dispW: BASE_W, dispH: BASE_H, arenaScale: 1 };

      function computeLayout() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        fxCanvas.width = vw;
        fxCanvas.height = vh;
        vineCanvas.width = vw;
        vineCanvas.height = vh;
        const maxW = vw * 0.64;
        const maxH = vh * 0.78;
        const scale = Math.min(maxW / BASE_W, maxH / BASE_H, 1.05);
        layout.dispW = Math.round(BASE_W * scale);
        layout.dispH = Math.round(BASE_H * scale);
        layout.arenaScale = Math.max(0.65, Math.min(1.25, Math.min(vw, vh) / 860));
        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
        bossX = vw * 0.5;
        bossY = vh * 0.52;
      }
      window.addEventListener('resize', computeLayout);
      computeLayout();

      window.addEventListener('mousemove', function (e) {
        mouseX = e.clientX;
        mouseY = e.clientY;
      });

      function getPlayerPos() {
        try {
          if (window.game && window.game.player && typeof window.game.player.x === 'number') {
            return { x: window.game.player.x, y: window.game.player.y };
          }
        } catch (_) {}
        return { x: mouseX, y: mouseY };
      }

      // Lazy frame canvas cache: bakes each requested ASCII frame once with batched ink fills!
      const renderedCache = {};
      function getFrameCanvas(bankName, idx) {
        const list = DATA.banks[bankName] || DATA.banks.idle;
        const safeIdx = ((idx % list.length) + list.length) % list.length;
        const key = bankName + ':' + safeIdx;
        if (renderedCache[key]) return renderedCache[key];

        const frame = list[safeIdx];
        const off = document.createElement('canvas');
        off.width = BASE_W;
        off.height = BASE_H;
        const octx = off.getContext('2d');
        octx.font = 'bold ' + CELL_H.toFixed(1) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        octx.textBaseline = 'top';

        // Group cells by ink index -> max 16 fillStyle switches per frame!
        const buckets = new Array(16);
        for (let i = 0; i < 16; i++) buckets[i] = [];

        for (let r = 0; r < frame.r.length; r++) {
          const rowIdx = frame.r[r][0];
          const segs = frame.r[r][1];
          const y = rowIdx * CELL_H;
          for (let s = 0; s < segs.length; s++) {
            const startCol = segs[s][0];
            const chars = segs[s][1];
            const inks = segs[s][2];
            let runStart = 0;
            while (runStart < chars.length) {
              const inkCode = parseInt(inks[runStart], 16) & 15;
              let runEnd = runStart + 1;
              while (runEnd < chars.length && (parseInt(inks[runEnd], 16) & 15) === inkCode) {
                runEnd++;
              }
              buckets[inkCode].push([
                (startCol + runStart) * CELL_W,
                y,
                chars.slice(runStart, runEnd)
              ]);
              runStart = runEnd;
            }
          }
        }

        for (let k = 0; k < 16; k++) {
          const runs = buckets[k];
          if (runs.length === 0) continue;
          octx.fillStyle = INKS[k];
          for (let i = 0; i < runs.length; i++) {
            octx.fillText(runs[i][2], runs[i][0], runs[i][1]);
          }
        }

        const entry = { canvas: off, frame: frame };
        renderedCache[key] = entry;
        return entry;
      }

      // Warm first idle frame immediately for instant first paint
      getFrameCanvas('idle', 0);

      // Lightweight procedural WebAudio synth SFX (zero external files)
      let audioCtx = null;
      function playSfx(kind) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          if (!audioCtx) audioCtx = new AC();
          if (audioCtx.state === 'suspended') return;
          const now = audioCtx.currentTime;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          if (kind === 'spore') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.exponentialRampToValueAtTime(72, now + 0.36);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
            osc.start(now); osc.stop(now + 0.42);
          } else if (kind === 'glint') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(720, now);
            osc.frequency.exponentialRampToValueAtTime(1540, now + 0.18);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            osc.start(now); osc.stop(now + 0.24);
          } else if (kind === 'whip') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(420, now);
            osc.frequency.exponentialRampToValueAtTime(110, now + 0.24);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
            osc.start(now); osc.stop(now + 0.28);
          } else if (kind === 'slam') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(98, now);
            osc.frequency.exponentialRampToValueAtTime(34, now + 0.42);
            gain.gain.setValueAtTime(0.20, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
            osc.start(now); osc.stop(now + 0.48);
          } else if (kind === 'petal') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
            gain.gain.setValueAtTime(0.10, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now); osc.stop(now + 0.26);
          }
        } catch (_) {}
      }

      // Pure Canvas-Baked Botanical-Bone Projectile Sprites (zero raw emojis, zero external 404s!)
      const spriteCache = {};
      (function bakeSprites() {
        function makeSprite(drawFn, w, h) {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          drawFn(c.getContext('2d'), w, h);
          return c.toDataURL();
        }

        // 1: Homing Spore Skull-Pod (toxic emerald core + glowing pink spore halo + tiny bone skull)
        spriteCache.sporePod = makeSprite(function (o, s) {
          const c = s / 2;
          o.save(); o.translate(c, c);
          const g = o.createRadialGradient(0, 0, 4, 0, 0, 34);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.28, '#33ff66');
          g.addColorStop(0.65, '#ff3d8e');
          g.addColorStop(1, 'rgba(110,18,59,0)');
          o.fillStyle = g;
          o.beginPath(); o.arc(0, 0, 34, 0, Math.PI * 2); o.fill();
          // Tiny ivory skull medallion
          o.fillStyle = '#f7f2e6';
          o.beginPath(); o.arc(0, -2, 13, 0, Math.PI * 2); o.fill();
          o.fillStyle = '#13351d';
          o.beginPath(); o.arc(-5, -3, 3.2, 0, Math.PI * 2); o.arc(5, -3, 3.2, 0, Math.PI * 2); o.fill();
          o.fillStyle = '#33ff66';
          o.beginPath(); o.arc(-5, -3, 1.6, 0, Math.PI * 2); o.arc(5, -3, 1.6, 0, Math.PI * 2); o.fill();
          o.restore();
        }, 84, 84);

        // 2: Briar-Bone Vine Crescent Slash (curving emerald thorn-vine with bleached bone edge)
        spriteCache.vineCrescent = makeSprite(function (o, s) {
          const c = s / 2;
          o.save(); o.translate(c, c);
          o.fillStyle = '#2da852';
          o.beginPath();
          o.arc(0, 0, 40, -Math.PI * 0.45, Math.PI * 0.45, false);
          o.arc(-14, 0, 34, Math.PI * 0.36, -Math.PI * 0.36, true);
          o.closePath(); o.fill();
          o.fillStyle = '#f7f2e6';
          o.beginPath();
          o.arc(3, 0, 38, -Math.PI * 0.38, Math.PI * 0.38, false);
          o.arc(-6, 0, 33, Math.PI * 0.31, -Math.PI * 0.31, true);
          o.closePath(); o.fill();
          o.strokeStyle = '#ff6eb4';
          o.lineWidth = 2.5;
          o.beginPath(); o.arc(4, 0, 40, -Math.PI * 0.34, Math.PI * 0.34); o.stroke();
          o.restore();
        }, 104, 104);

        // 3: Erupting Femur-Thorn Root Spire (ivory spear entwined with emerald briars)
        spriteCache.rootSpire = makeSprite(function (o, w, h) {
          const cx = w / 2;
          o.save();
          o.fillStyle = '#d9d0be';
          o.beginPath();
          o.moveTo(cx, 6);
          o.lineTo(cx + 16, h - 18);
          o.lineTo(cx, h - 6);
          o.lineTo(cx - 16, h - 18);
          o.closePath(); o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.moveTo(cx, 10);
          o.lineTo(cx + 5, h - 22);
          o.lineTo(cx - 5, h - 22);
          o.closePath(); o.fill();
          // Entwined emerald-pink thorn ring
          o.strokeStyle = '#33ff66';
          o.lineWidth = 4;
          o.beginPath();
          o.moveTo(cx - 18, h - 28);
          o.quadraticCurveTo(cx + 20, h * 0.56, cx - 10, h * 0.34);
          o.quadraticCurveTo(cx + 14, h * 0.22, cx, 14);
          o.stroke();
          o.strokeStyle = '#ff3d8e';
          o.lineWidth = 2;
          o.stroke();
          o.restore();
        }, 72, 116);

        // 4: Razor Bone-Rose Petal (asciiFlowers curled tepal silhouette with bone rib)
        spriteCache.bonePetal = makeSprite(function (o, s) {
          const c = s / 2;
          o.save(); o.translate(c, c);
          const g = o.createLinearGradient(-28, 0, 28, 0);
          g.addColorStop(0, '#6e123b');
          g.addColorStop(0.45, '#ff3d8e');
          g.addColorStop(0.85, '#ffc2e2');
          g.addColorStop(1, '#ffffff');
          o.fillStyle = g;
          o.beginPath();
          o.moveTo(-26, 0);
          o.bezierCurveTo(-12, -22, 12, -20, 28, -4);
          o.bezierCurveTo(12, 20, -12, 22, -26, 0);
          o.fill();
          o.strokeStyle = '#f7f2e6';
          o.lineWidth = 2.5;
          o.stroke();
          o.strokeStyle = '#33ff66';
          o.lineWidth = 1.6;
          o.beginPath(); o.moveTo(-20, 0); o.quadraticCurveTo(2, -3, 22, -3); o.stroke();
          o.restore();
        }, 76, 76);

        // 5: Orbiting Bone-Leaf Bud
        spriteCache.orbitLeaf = makeSprite(function (o, s) {
          const c = s / 2;
          o.save(); o.translate(c, c);
          o.fillStyle = '#1f6132';
          o.beginPath();
          o.moveTo(-22, 0);
          o.bezierCurveTo(-8, -16, 10, -14, 24, 0);
          o.bezierCurveTo(10, 14, -8, 16, -22, 0);
          o.fill();
          o.strokeStyle = '#33ff66';
          o.lineWidth = 2.2;
          o.stroke();
          o.fillStyle = '#f7f2e6';
          o.beginPath(); o.arc(0, 0, 5.5, 0, Math.PI * 2); o.fill();
          o.fillStyle = '#ff6eb4';
          o.beginPath(); o.arc(0, 0, 2.6, 0, Math.PI * 2); o.fill();
          o.restore();
        }, 64, 64);

        // 6: Attached Briar-Root Bump Wall Hitbox Node (transparent so the live rigged ASCII arm art shines cleanly!)
        spriteCache.vineWallNode = makeSprite(function (o, s) {
          o.clearRect(0, 0, s, s);
        }, 36, 36);
      })();

      // Exact lore phases from Thorn_Garden_213afdab.html (5 calm-to-frenzied pacing tiers)
      const LORE_PHASES = [
        { time: 0,   name: 'Phase 1 · Dormant Reliquary',   text: '"We choked the rusted valves to steal the noon."',          pattern: 'spore_cloud', cooldown: 3.1, density: 0.72, speed: 0.85 },
        { time: 30,  name: 'Phase 1 · Briars Waking',       text: '"Even weeds hunger beneath a forged sky."',                 pattern: 'vine_slash',  cooldown: 2.9, density: 0.78, speed: 0.90 },
        { time: 60,  name: 'Phase 2 · Root Binding',        text: '"My vines bind tighter than sworn iron."',                  pattern: 'vine_wall',   cooldown: 2.8, density: 0.88, speed: 0.96 },
        { time: 90,  name: 'Phase 2 · Pale Blossom',        text: '"Smell the sweet rot upon my pale blossom?"',               pattern: 'petal_storm', cooldown: 2.4, density: 0.95, speed: 1.02 },
        { time: 120, name: 'Phase 3 · Reliquary Overgrown', text: '"Tarry a breath, and take root among the pipes."',          pattern: 'root_burst',  cooldown: 2.1, density: 1.06, speed: 1.08 },
        { time: 150, name: 'Phase 3 · Spire Thorns',        text: '"Prick thy heel upon the spire\\'s garden!"',               pattern: 'vine_slash',  cooldown: 1.9, density: 1.15, speed: 1.14 },
        { time: 180, name: 'Phase 4 · Severed Stem',        text: '"Khh! Thou severest my drinking stem!"',                    pattern: 'root_burst',  cooldown: 1.7, density: 1.24, speed: 1.20 },
        { time: 210, name: 'Phase 4 · Briar Tempest',       text: '"Hngh—lash him back from the reliquary!"',                  pattern: 'vine_wall',   cooldown: 1.8, density: 1.32, speed: 1.26 },
        { time: 240, name: 'Phase 4 · Bitter Sap',          text: '"Agh! Bitter sap weepeth from the bark!"',                  pattern: 'spore_cloud', cooldown: 1.35, density: 1.40, speed: 1.30 },
        { time: 270, name: 'Phase 5 · Harvest of Ash',      text: '"Darest thou harvest what the ash spared?"',                pattern: 'petal_storm', cooldown: 1.25, density: 1.48, speed: 1.35 },
        { time: 300, name: 'Phase 5 · Slackened Tangle',    text: '"Tch… my tangle slackeneth in the wind."',                  pattern: 'vine_wall',   cooldown: 1.3, density: 1.55, speed: 1.40 },
        { time: 330, name: 'Phase 5 · Grey Pollen',         text: '"Hrk… pollen scattereth like grey dust…"',                  pattern: 'petal_storm', cooldown: 0.95, density: 1.65, speed: 1.45 },
        { time: 360, name: 'Phase 5 · Cold Brass',          text: '"My roots loosen from the cold brass…"',                    pattern: 'root_burst',  cooldown: 0.90, density: 1.72, speed: 1.50 },
        { time: 390, name: 'Phase 5 · Dry Heat',            text: '"Alas… no bloom outliveth the dry heat…"',                  pattern: 'spore_cloud', cooldown: 0.82, density: 1.80, speed: 1.55 },
        { time: 420, name: 'Phase 5 · Final Slumber',       text: '"Be still… let the petals sleep…"',                         pattern: 'petal_storm', cooldown: 0.72, density: 1.90, speed: 1.62 }
      ];

      // Ambient drifting spores on FX canvas (zero heavy DOM animations!)
      const ambientSpores = [];
      for (let i = 0; i < 28; i++) {
        ambientSpores.push({
          x: Math.random() * vw,
          y: Math.random() * vh,
          vx: (Math.random() - 0.35) * 0.45,
          vy: 0.35 + Math.random() * 0.65,
          r: 1.8 + Math.random() * 2.4,
          pink: i % 3 !== 0,
          phase: Math.random() * Math.PI * 2
        });
      }

      // Encounter State
      let gameTime = 0;
      let timelineStarted = false;
      let prePhaseActive = true;
      let isBossDead = false;
      let bossState = 'idle'; // idle | spore_cloud | vine_slash | root_burst | petal_storm | vine_wall
      let animBank = 'idle';
      let animIdx = 0;
      let stateTimer = 0;
      let stateStage = 0;
      let nextAttackTime = 2.0;
      let currentPhaseIdx = 0;
      let forcedPhaseIdx = -1;
      let screenShake = 0;
      let peakScreenShake = 0;
      let flashAmt = 0;
      let lastSpawnOrigin = 'none';
      let spawnedFromBodyCount = 0;
      let offBodySpawnCount = 0;

      // Petal Storm tuning: 20% slower speed + expanding orbit range every attack
      const PETAL_SPEED_MULT = 0.80;
      let petalOrbitTier = 0;
      let petalOrbitRangeScale = 1.0;

      // =========================================================================
      // NOTE FOR OTHER AGENTS — BUMP WALL MECHANIC (VINE_WALL / BRIAR ROOT WALL)
      // Like Kraken tentacles, the vine arms target the player with attached ws
      // attack segments, stretch out, HOLD stretched for a long duration while
      // Calyx fires Spore Cloud, then retract the roots and repeat a second time.
      // Each stretched vine/root arm acts as a physical BUMP WALL for the player:
      // - Attached DOM segments carry:
      //     data-ws-mimic="true"
      //     data-ws-bump-wall="true"
      //     data-ws-wall-role="bump-wall"
      //     data-ws-wall-id="vine-wall-L" | "vine-wall-R"
      //     data-ws-wall-state="extending" | "holding" | "retracting"
      // - Live bump-wall line segments are published every frame on:
      //     window.__CALYX_BUMP_WALLS = [{ id, role: 'bump-wall', active, state, x1, y1, x2, y2, thickness }]
      // =========================================================================
      const VINE_WALL_SEGMENTS = 9;
      const VINE_WALL_HOLD_STEPS = 150; // ~2.5s long stretched hold while firing Spore Cloud
      let vineWallCycle = 0;
      let vineWallPhase = 'idle'; // idle | windup | extending | holding | retracting
      let vineWallPhaseTimer = 0;
      let vineWallSporeWave = 0;
      const vineWallArms = [];
      window.__CALYX_BUMP_WALLS = [];

      const mimics = [];
      const telegraphs = [];
      const whipRibbons = [];
      const shockRings = [];

      const ORBIT_COUNT = 10;

      function setNarrative(txt, tone) {
        if (!narrEl) return;
        narrEl.innerText = txt;
        if (tone) narrEl.dataset.tone = tone;
        else narrEl.removeAttribute('data-tone');
      }

      function getActivePhase() {
        if (forcedPhaseIdx >= 0) return LORE_PHASES[forcedPhaseIdx];
        let idx = 0;
        for (let i = 0; i < LORE_PHASES.length; i++) {
          if (gameTime >= LORE_PHASES[i].time) idx = i;
        }
        return LORE_PHASES[idx];
      }

      function getAnchorWorld(normPt) {
        const left = bossX - layout.dispW * 0.5;
        const top = bossY - layout.dispH * 0.5;
        return {
          x: left + normPt[0] * layout.dispW,
          y: top + normPt[1] * layout.dispH
        };
      }

      function getCurrentEntry() {
        return getFrameCanvas(animBank, Math.floor(animIdx));
      }

      function getMouthPos() { return getAnchorWorld(getCurrentEntry().frame.mouth); }
      function getCrownPos() { return getAnchorWorld(getCurrentEntry().frame.crown); }
      function getShoulderLPos() { return getAnchorWorld(getCurrentEntry().frame.shoulderL); }
      function getShoulderRPos() { return getAnchorWorld(getCurrentEntry().frame.shoulderR); }
      function getVineLPos() { return getAnchorWorld(getCurrentEntry().frame.vineL); }
      function getVineRPos() { return getAnchorWorld(getCurrentEntry().frame.vineR); }
      function getRootsPos() { return getAnchorWorld(getCurrentEntry().frame.roots); }

      function recordOrigin(originName, isBodyAnchored) {
        lastSpawnOrigin = originName;
        if (isBodyAnchored) spawnedFromBodyCount++;
        else offBodySpawnCount++;
      }

      function spawnOrbiters() {
        const crown = getCrownPos();
        for (let i = 0; i < ORBIT_COUNT; i++) {
          const img = document.createElement('img');
          img.src = spriteCache.orbitLeaf;
          img.className = 'matrix-image';
          img.setAttribute('data-ws-mimic', 'true');
          const sz = Math.round(38 * layout.arenaScale);
          img.style.width = sz + 'px';
          img.style.height = sz + 'px';
          img.style.zIndex = String(18 + i);
          img.style.opacity = '0.88';
          document.body.appendChild(img);

          const ang = (i / ORBIT_COUNT) * Math.PI * 2;
          const dist = (135 + (i % 3) * 32) * layout.arenaScale;
          mimics.push({
            el: img,
            kind: 'orbiter',
            isOrbit: true,
            orbitAngle: ang,
            orbitDist: dist,
            orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.014 + (i % 3) * 0.003),
            x: crown.x + Math.cos(ang) * dist,
            y: crown.y + Math.sin(ang) * dist,
            vx: 0, vy: 0,
            w: sz, h: sz,
            scale: 1, targetScale: 1,
            angle: ang, spin: 0,
            friction: 1, gravity: 0, homing: 0, spiralTurn: 0,
            age: 0, life: 99999
          });
        }
      }

      function releaseOrbiters() {
        const player = getPlayerPos();
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (m.isOrbit) {
            m.isOrbit = false;
            const a = Math.atan2(player.y - m.y, player.x - m.x);
            const spd = 6.8 * layout.arenaScale;
            m.vx = Math.cos(a) * spd;
            m.vy = Math.sin(a) * spd;
            m.spin = 0.14;
            m.life = 150;
          }
        }
      }

      function spawnProjectile(kind, ox, oy, vx, vy, opts) {
        opts = opts || {};
        const img = document.createElement('img');
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');

        let src = spriteCache.sporePod;
        let w = 46, h = 46;
        if (kind === 'vine_slash') { src = spriteCache.vineCrescent; w = 54; h = 54; }
        else if (kind === 'root_burst') { src = spriteCache.rootSpire; w = 44; h = 72; }
        else if (kind === 'petal_storm') { src = spriteCache.bonePetal; w = 44; h = 44; }

        w = Math.round(w * layout.arenaScale * (opts.sizeScale || 1));
        h = Math.round(h * layout.arenaScale * (opts.sizeScale || 1));
        img.src = src;
        img.style.width = w + 'px';
        img.style.height = h + 'px';
        img.style.zIndex = String(24 + (mimics.length % 40));
        img.style.opacity = '1';
        document.body.appendChild(img);

        mimics.push({
          el: img,
          kind: kind,
          isOrbit: false,
          isPetalOrbit: Boolean(opts.isPetalOrbit),
          orbitCx: opts.orbitCx || ox,
          orbitCy: opts.orbitCy || oy,
          orbitR: opts.orbitR || 0,
          maxOrbitR: opts.maxOrbitR || 0,
          orbitRadialSpeed: opts.orbitRadialSpeed || 0,
          orbitAng: opts.orbitAng || 0,
          orbitAngSpeed: opts.orbitAngSpeed || 0,
          x: ox,
          y: oy,
          vx: vx,
          vy: vy,
          w: w,
          h: h,
          scale: 0.28,
          targetScale: 1.0,
          angle: Math.atan2(vy, vx),
          spin: opts.spin || 0,
          friction: opts.friction || 1.0,
          gravity: opts.gravity || 0,
          homing: opts.homing || 0,
          spiralTurn: opts.spiralTurn || 0,
          age: 0,
          life: opts.life || 240
        });
      }

      function addTelegraph(x, y, radius, durationSteps, onFire) {
        telegraphs.push({
          x: x,
          y: y,
          radius: radius,
          life: durationSteps,
          maxLife: durationSteps,
          onFire: onFire
        });
      }

      function addShockRing(x, y, maxR, color) {
        shockRings.push({ x: x, y: y, r: 16, maxR: maxR, color: color, alpha: 0.92 });
      }

      function clearVineWallArms() {
        for (let i = 0; i < vineWallArms.length; i++) {
          const arm = vineWallArms[i];
          for (let j = 0; j < arm.segEls.length; j++) {
            if (arm.segEls[j] && arm.segEls[j].isConnected) arm.segEls[j].remove();
          }
        }
        vineWallArms.length = 0;
        vineWallPhase = 'idle';
        vineWallPhaseTimer = 0;
        vineWallSporeWave = 0;
        window.__CALYX_BUMP_WALLS = [];
        if (vineCtx) vineCtx.clearRect(0, 0, vw, vh);
      }

      // Exact math helpers matching calyxOfBoneGenerator.ts drawBriarWhip / drawBezierStem / fillCapsule!
      function lerpNum(a, b, t) { return a + (b - a) * t; }
      function smoothstepNum(e0, e1, x) {
        const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      }
      function bezPtLive(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t) {
        const u = 1 - t;
        const uu = u * u;
        const tt = t * t;
        return [
          uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x,
          uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y
        ];
      }
      function bezAngLive(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t) {
        const u = 1 - t;
        const dx = 3 * u * u * (p1x - p0x) + 6 * u * t * (p2x - p1x) + 3 * t * t * (p3x - p2x);
        const dy = 3 * u * u * (p1y - p0y) + 6 * u * t * (p2y - p1y) + 3 * t * t * (p3y - p2y);
        return Math.atan2(dy, dx);
      }
      function shimmerIdxLive(col, row, flick, val, rampLen) {
        let h = Math.imul((col + 256) * 374761393 + (row + 256) * 668265263, 1274126177);
        h = (h ^ (h >>> 13)) >>> 0;
        const jitter = ((h % 100) / 100 - 0.5) * 0.06 * Math.sin(flick + col * 0.35 + row * 0.5);
        return clamp(Math.round((val + jitter) * (rampLen - 1)), 1, rampLen - 1);
      }
      function bossWorldToScreen(wx, wy) {
        const left = bossX + curShakeX - layout.dispW * 0.5;
        const top = bossY + curShakeY - layout.dispH * 0.5;
        return {
          x: left + (wx / WORLD_SPAN_X + 0.5) * layout.dispW,
          y: top + (wy / WORLD_SPAN_Y + 0.5) * layout.dispH
        };
      }
      function screenToBossWorld(sx, sy) {
        const left = bossX + curShakeX - layout.dispW * 0.5;
        const top = bossY + curShakeY - layout.dispH * 0.5;
        return {
          wx: ((sx - left) / Math.max(1, layout.dispW) - 0.5) * WORLD_SPAN_X,
          wy: ((sy - top) / Math.max(1, layout.dispH) - 0.5) * WORLD_SPAN_Y
        };
      }
      function normToBossWorld(normPt) {
        return {
          wx: (normPt[0] - 0.5) * WORLD_SPAN_X,
          wy: (normPt[1] - 0.5) * WORLD_SPAN_Y
        };
      }

      /**
       * Computes the exact live cubic Bezier of one of Calyx's ACTUAL briar-bone arms
       * from its shoulder root (shoulderL / shoulderR) out to its current stretched reach!
       * Uses the exact geometry & control-point math of drawBriarWhip().
       */
      function computeRiggedVineArmCurve(arm) {
        const frame = getCurrentEntry().frame;
        const shoulderNorm = arm.side < 0 ? frame.shoulderL : frame.shoulderR;
        const shW = normToBossWorld(shoulderNorm);
        const bx = shW.wx;
        const by = shW.wy;
        const side = arm.side;

        // 1) Coiled/resting curve using the exact drawBriarWhip formula
        let coilAmt = 0;
        let tremble = 0;
        if (vineWallPhase === 'windup') {
          const p = clamp(vineWallPhaseTimer / 24, 0, 1);
          coilAmt = smoothstepNum(0, 1, p);
          tremble = smoothstepNum(0.32, 1, p);
        } else if (vineWallPhase === 'extending') {
          coilAmt = Math.max(0, 1 - arm.extT * 2.5);
        }
        const swing = -0.92 * coilAmt;
        const lag = -0.72 * coilAmt;
        const restExt = 0.62 + Math.abs(swing) * 0.34;
        const restAng = side > 0 ? 0.18 - swing * 0.82 : Math.PI - 0.18 + swing * 0.82;

        const rP1x = bx + Math.cos(restAng + side * 0.35) * (restExt * 0.42);
        const rP1y = by + Math.sin(restAng + side * 0.35) * (restExt * 0.42) - 0.08 * Math.abs(swing);
        const rP2x = bx + Math.cos(restAng - side * 0.42 * (1 + lag * 0.5)) * (restExt * 0.78);
        const rP2y = by + Math.sin(restAng - side * 0.42 * (1 + lag * 0.5)) * (restExt * 0.78) + lag * 0.16;
        const rTipX = bx + Math.cos(restAng + side * lag * 0.48) * restExt;
        const rTipY = by + Math.sin(restAng + side * lag * 0.48) * restExt + lag * 0.12;

        // 2) Fully stretched reaching curve toward player target (arm.tx, arm.ty) in boss world coords
        const tgtW = screenToBossWorld(arm.tx, arm.ty);
        const extT = clamp(arm.extT, 0, 1);
        const tipX = lerpNum(rTipX, tgtW.wx, extT);
        const tipY = lerpNum(rTipY, tgtW.wy, extT);

        const dx = tipX - bx;
        const dy = tipY - by;
        const reachLen = Math.max(0.2, Math.hypot(dx, dy));
        const reachAng = Math.atan2(dy, dx);
        const perpX = -Math.sin(reachAng);
        const perpY = Math.cos(reachAng);

        // Organic briar S-curve + living botanical breathing sway along stretched length
        const bowScale = Math.min(0.26, reachLen * 0.12);
        const holdBreath = Math.sin(gameTime * 3.1 + side * 1.5) * (vineWallPhase === 'holding' ? 0.055 : 0.11);
        const sP1x = bx + dx * 0.34 + perpX * (side * bowScale * 0.92 + holdBreath);
        const sP1y = by + dy * 0.34 + perpY * (side * bowScale * 0.92 + holdBreath);
        const sP2x = bx + dx * 0.72 + perpX * (-side * bowScale * 0.78 - holdBreath * 0.85);
        const sP2y = by + dy * 0.72 + perpY * (-side * bowScale * 0.78 - holdBreath * 0.85);

        const p1x = lerpNum(rP1x, sP1x, smoothstepNum(0, 0.45, extT));
        const p1y = lerpNum(rP1y, sP1y, smoothstepNum(0, 0.45, extT));
        const p2x = lerpNum(rP2x, sP2x, smoothstepNum(0, 0.55, extT));
        const p2y = lerpNum(rP2y, sP2y, smoothstepNum(0, 0.55, extT));

        const pts = [bx, by, p1x, p1y, p2x, p2y, tipX, tipY];
        const tipAng = bezAngLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], 1);
        const scytheLen = 0.145;
        const scytheX = tipX + Math.cos(tipAng + side * 0.32) * scytheLen;
        const scytheY = tipY + Math.sin(tipAng + side * 0.32) * scytheLen;

        return {
          pts: pts,
          bx: bx, by: by,
          tipX: tipX, tipY: tipY,
          scytheX: scytheX, scytheY: scytheY,
          reachLen: reachLen,
          tremble: tremble
        };
      }

      /**
       * Renders both live stretched actual briar-bone vine arms onto #vine-arms-canvas
       * using the EXACT ASCII rasterizer (fillCapsule, drawBezierStem, thorns, ivory bone-scythe)
       * on the exact same cell grid & 16-ink palette as #boss-canvas!
       */
      function renderLiveRiggedVineArms() {
        if (!vineCtx) return;
        vineCtx.clearRect(0, 0, vw, vh);
        if (vineWallArms.length === 0) return;

        const cw = layout.dispW / COLS;
        const ch = layout.dispH / ROWS;
        const originX = bossX + curShakeX - layout.dispW * 0.5;
        const originY = bossY + curShakeY - layout.dispH * 0.5;
        const minCol = Math.floor(-originX / cw) - 1;
        const maxCol = Math.ceil((vw - originX) / cw) + 1;
        const minRow = Math.floor(-originY / ch) - 1;
        const maxRow = Math.ceil((vh - originY) / ch) + 1;
        const flick = gameTime * 2.4;

        // Sparse Z-buffered cell map for just the 2 stretched arms (~1,200-1,800 cells total!)
        const cells = new Map();
        function plotCell(col, row, z, charStr, ink) {
          if (col < minCol || col > maxCol || row < minRow || row > maxRow) return;
          const key = (row + 2048) * 8192 + (col + 2048);
          const prev = cells.get(key);
          if (!prev || z >= prev.z) {
            cells.set(key, { col: col, row: row, z: z, ch: charStr, ink: ink });
          }
        }

        function fillCapsuleLive(ax, ay, bx, by, r0, r1, zBase, material, extraBias) {
          extraBias = extraBias || 0;
          const rMax = Math.max(r0, r1) + 0.018;
          const c0 = Math.max(minCol, Math.floor(((Math.min(ax, bx) - rMax) / WORLD_SPAN_X + 0.5) * COLS - 0.5));
          const c1 = Math.min(maxCol, Math.ceil(((Math.max(ax, bx) + rMax) / WORLD_SPAN_X + 0.5) * COLS - 0.5));
          const row0 = Math.max(minRow, Math.floor(((Math.min(ay, by) - rMax) / WORLD_SPAN_Y + 0.5) * ROWS - 0.5));
          const row1 = Math.min(maxRow, Math.ceil(((Math.max(ay, by) + rMax) / WORLD_SPAN_Y + 0.5) * ROWS - 0.5));

          const bax = bx - ax;
          const bay = by - ay;
          const dot = bax * bax + bay * bay;
          const len = Math.sqrt(dot) || 1;
          const ang = ((Math.atan2(bay, bax) % Math.PI) + Math.PI) % Math.PI;
          const dirCh = ang < 0.28 || ang > Math.PI - 0.28 ? '=' : ang < 1.15 ? '\\\\' : ang < 1.98 ? '|' : '/';

          for (let row = row0; row <= row1; row++) {
            const wy = ((row + 0.5) / ROWS - 0.5) * WORLD_SPAN_Y;
            const pay = wy - ay;
            for (let col = c0; col <= c1; col++) {
              const wx = ((col + 0.5) / COLS - 0.5) * WORLD_SPAN_X;
              const pax = wx - ax;
              const t = dot > 1e-8 ? clamp((pax * bax + pay * bay) / dot, 0, 1) : 0;
              const dx = pax - bax * t;
              const dy = pay - bay * t;
              const rad = r0 + (r1 - r0) * t;
              const dist = Math.hypot(dx, dy);
              if (dist > rad) continue;

              const normR = dist / Math.max(1e-5, rad);
              const nx = dx / Math.max(1e-5, rad);
              const ny = dy / Math.max(1e-5, rad);
              const nz = Math.sqrt(Math.max(0.04, 1 - normR * normR));
              const light = clamp(0.32 + nz * 0.56 - nx * 0.24 - ny * 0.28 + extraBias, 0, 1);
              const z = zBase + nz * 0.14;

              let ink = 6;
              let chStr = '#';
              if (material === 'bone') {
                const isOutline = normR > 0.78;
                const striation = Math.sin(t * len * 42 + normR * 5) * 0.08;
                const sh = clamp(light + striation, 0, 1);
                if (isOutline) { ink = sh > 0.55 ? 7 : 5; chStr = dirCh; }
                else if (sh > 0.78) { ink = 8; chStr = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 12, BONE_RAMP.length - 1)]; }
                else if (sh > 0.50) { ink = 7; chStr = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 8, 15)]; }
                else if (sh > 0.28) { ink = 6; chStr = BONE_RAMP[clamp(Math.round(sh * (BONE_RAMP.length - 1)), 4, 11)]; }
                else { ink = 5; chStr = ':'; }
              } else if (material === 'vine') {
                const isOutline = normR > 0.75;
                const rib = Math.sin(t * 28 + normR * 4) > 0.55;
                if (isOutline) { ink = light > 0.52 ? 2 : 0; chStr = dirCh; }
                else if (light > 0.72 || rib) { ink = light > 0.82 ? 3 : 2; chStr = FLOWERS_RAMP[shimmerIdxLive(col, row, flick, light, FLOWERS_RAMP.length)]; }
                else if (light > 0.38) { ink = 1; chStr = FLOWERS_RAMP[shimmerIdxLive(col, row, flick, light * 0.85, FLOWERS_RAMP.length)]; }
                else { ink = 0; chStr = ':'; }
              } else if (material === 'thorn') {
                ink = t > 0.62 ? 8 : t > 0.32 ? 3 : 2;
                chStr = t > 0.72 ? '^' : dirCh;
              }
              plotCell(col, row, z, chStr, ink);
            }
          }
        }

        function fillDiskLive(cx, cy, r, zBase, coreInk, rimInk, coreCh, rimCh) {
          const c0 = Math.max(minCol, Math.floor(((cx - r) / WORLD_SPAN_X + 0.5) * COLS - 0.5));
          const c1 = Math.min(maxCol, Math.ceil(((cx + r) / WORLD_SPAN_X + 0.5) * COLS - 0.5));
          const row0 = Math.max(minRow, Math.floor(((cy - r) / WORLD_SPAN_Y + 0.5) * ROWS - 0.5));
          const row1 = Math.min(maxRow, Math.ceil(((cy + r) / WORLD_SPAN_Y + 0.5) * ROWS - 0.5));
          for (let row = row0; row <= row1; row++) {
            const wy = ((row + 0.5) / ROWS - 0.5) * WORLD_SPAN_Y;
            for (let col = c0; col <= c1; col++) {
              const wx = ((col + 0.5) / COLS - 0.5) * WORLD_SPAN_X;
              const d = Math.hypot(wx - cx, wy - cy);
              if (d > r) continue;
              const nr = d / Math.max(1e-5, r);
              plotCell(col, row, zBase + (1 - nr) * 0.1, nr < 0.58 ? coreCh : rimCh, nr < 0.58 ? coreInk : rimInk);
            }
          }
        }

        for (let a = 0; a < vineWallArms.length; a++) {
          const arm = vineWallArms[a];
          const curve = arm.curve || computeRiggedVineArmCurve(arm);
          const pts = curve.pts;
          const lenRatio = Math.max(1, curve.reachLen / 0.62);
          const steps = Math.min(44, Math.max(14, Math.round(14 * lenRatio)));
          const thornCount = Math.min(20, Math.max(6, Math.round(6 * lenRatio)));
          const thornEvery = Math.max(1, Math.floor(steps / thornCount));

          // Exact drawBezierStem(pts, 0.042, 0.020, 8.6, 'vine', steps, thornCount) scaled to read solidly as a bump wall
          let prev = bezPtLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], 0);
          for (let i = 1; i <= steps; i++) {
            const t0 = (i - 1) / steps;
            const t1 = i / steps;
            const next = bezPtLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t1);
            fillCapsuleLive(prev[0], prev[1], next[0], next[1], lerpNum(0.042, 0.020, t0), lerpNum(0.042, 0.020, t1), 8.6, 'vine', 0);
            if (i % thornEvery === 0 && i < steps) {
              const ang = bezAngLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], t1);
              const sgn = i % 2 === 0 ? 1 : -1;
              const tAng = ang + sgn * 1.15;
              const tLen = 0.056 + 0.018 * (1 - t1);
              fillCapsuleLive(next[0], next[1], next[0] + Math.cos(tAng) * tLen, next[1] + Math.sin(tAng) * tLen, 0.013, 0.004, 8.66, 'thorn', 0);
            }
            prev = next;
          }

          // Exact curved ivory bone-scythe blade at each reaching arm tip!
          fillCapsuleLive(curve.tipX, curve.tipY, curve.scytheX, curve.scytheY, 0.028, 0.007, 8.85, 'bone', 0.25);

          // Exact dodge glint star during coiled anticipation
          if (curve.tremble > 0.35) {
            fillDiskLive(curve.scytheX, curve.scytheY, 0.032 * curve.tremble, 9.2, 15, 13, '@', '*');
          }
        }

        // Batch flush all cells by ink color (max 16 fillStyle switches!)
        const buckets = new Array(16);
        for (let k = 0; k < 16; k++) buckets[k] = [];
        cells.forEach(function (cell) {
          buckets[cell.ink & 15].push(cell);
        });

        vineCtx.font = 'bold ' + ch.toFixed(1) + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        vineCtx.textBaseline = 'top';
        vineCtx.textAlign = 'left';
        for (let k = 0; k < 16; k++) {
          const list = buckets[k];
          if (list.length === 0) continue;
          vineCtx.fillStyle = INKS[k];
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            vineCtx.fillText(c.ch, originX + c.col * cw, originY + c.row * ch);
          }
        }
      }

      function createVineWallSegmentEl(wallId) {
        const img = document.createElement('img');
        img.src = spriteCache.vineWallNode;
        img.className = 'matrix-image calyx-bump-wall-seg';
        img.setAttribute('data-ws-mimic', 'true');
        img.setAttribute('data-ws-bump-wall', 'true');
        img.setAttribute('data-ws-wall-role', 'bump-wall');
        img.setAttribute('data-ws-wall-id', wallId);
        img.setAttribute('data-ws-wall-state', 'extending');
        const sz = Math.round(34 * layout.arenaScale);
        img.style.width = sz + 'px';
        img.style.height = sz + 'px';
        img.style.zIndex = '22';
        img.style.opacity = '1';
        document.body.appendChild(img);
        return img;
      }

      function armVineWallCycle(cycleIdx) {
        clearVineWallArms();
        const player = getPlayerPos();
        const sL = getShoulderLPos();
        const sR = getShoulderRPos();
        const reach = Math.min(vw, vh) * 0.66;

        // Primary arm targets directly through player from its true shoulder; secondary arm flanks at a framing wall angle
        const playerOnRight = player.x >= bossX;
        const primarySide = playerOnRight ? 1 : -1;
        const primaryAnchor = primarySide > 0 ? sR : sL;
        const flankAnchor = primarySide > 0 ? sL : sR;

        const angToPlayer = Math.atan2(player.y - primaryAnchor.y, player.x - primaryAnchor.x);
        const flankAngle = Math.atan2(player.y - flankAnchor.y, player.x - flankAnchor.x) + (cycleIdx % 2 === 0 ? -0.78 : 0.78) * primarySide;

        const buildTarget = function (anchor, ang) {
          return {
            tx: clamp(anchor.x + Math.cos(ang) * reach, 44, vw - 44),
            ty: clamp(anchor.y + Math.sin(ang) * reach, 44, vh - 44)
          };
        };

        const pTgt = buildTarget(primaryAnchor, angToPlayer);
        const fTgt = buildTarget(flankAnchor, flankAngle);

        const specs = [
          { id: primarySide > 0 ? 'vine-wall-R' : 'vine-wall-L', side: primarySide, anchorFn: primarySide > 0 ? getShoulderRPos : getShoulderLPos, tx: pTgt.tx, ty: pTgt.ty },
          { id: primarySide > 0 ? 'vine-wall-L' : 'vine-wall-R', side: -primarySide, anchorFn: primarySide > 0 ? getShoulderLPos : getShoulderRPos, tx: fTgt.tx, ty: fTgt.ty }
        ];

        for (let i = 0; i < specs.length; i++) {
          const sp = specs[i];
          const a0 = sp.anchorFn();
          vineWallArms.push({
            id: sp.id,
            side: sp.side,
            anchorFn: sp.anchorFn,
            x1: a0.x,
            y1: a0.y,
            tx: sp.tx,
            ty: sp.ty,
            curX: a0.x,
            curY: a0.y,
            extT: 0,
            thickness: Math.round(34 * layout.arenaScale),
            curve: null,
            segEls: []
          });
        }
        vineWallPhase = 'windup';
        vineWallPhaseTimer = 0;
        vineWallSporeWave = 0;
        animBank = 'armlessSpore';
        animIdx = 0;
        playSfx('glint');
      }

      function syncVineWallSegments(stateLabel) {
        const wallsSummary = [];
        for (let i = 0; i < vineWallArms.length; i++) {
          const arm = vineWallArms[i];
          const curve = computeRiggedVineArmCurve(arm);
          arm.curve = curve;
          const baseScr = bossWorldToScreen(curve.bx, curve.by);
          const tipScr = bossWorldToScreen(curve.scytheX, curve.scytheY);
          arm.x1 = baseScr.x;
          arm.y1 = baseScr.y;
          arm.curX = tipScr.x;
          arm.curY = tipScr.y;

          const easeExt = clamp(arm.extT, 0, 1);
          const active = easeExt > 0.08 && (stateLabel === 'extending' || stateLabel === 'holding' || stateLabel === 'retracting');
          const desiredSegs = active ? Math.max(1, Math.round(VINE_WALL_SEGMENTS * easeExt)) : 0;

          while (arm.segEls.length < desiredSegs) {
            arm.segEls.push(createVineWallSegmentEl(arm.id));
            recordOrigin(arm.side < 0 ? 'shoulderL' : 'shoulderR', true);
          }
          while (arm.segEls.length > desiredSegs) {
            const popped = arm.segEls.pop();
            if (popped && popped.isConnected) popped.remove();
          }

          const sz = Math.round(34 * layout.arenaScale);
          const pts = curve.pts;
          const polyPoints = [];

          for (let j = 0; j < arm.segEls.length; j++) {
            const u = (j + 1) / (arm.segEls.length + 0.25);
            const bp = bezPtLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], u);
            const scr = bossWorldToScreen(bp[0], bp[1]);
            const segAng = bezAngLive(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5], pts[6], pts[7], u);
            const el = arm.segEls[j];
            el.setAttribute('data-ws-wall-state', stateLabel);
            el.style.transform =
              'translate3d(' + (scr.x - sz * 0.5).toFixed(1) + 'px,' + (scr.y - sz * 0.5).toFixed(1) + 'px,0) rotate(' + segAng.toFixed(3) + 'rad)';
            polyPoints.push({ x: Math.round(scr.x), y: Math.round(scr.y) });
          }

          wallsSummary.push({
            id: arm.id,
            role: 'bump-wall',
            active: active,
            state: stateLabel,
            x1: Math.round(arm.x1),
            y1: Math.round(arm.y1),
            x2: Math.round(arm.curX),
            y2: Math.round(arm.curY),
            thickness: arm.thickness,
            points: polyPoints
          });
        }
        window.__CALYX_BUMP_WALLS = wallsSummary;
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearVineWallArms();
        bossState = pat;
        stateTimer = 0;
        stateStage = 0;
        animIdx = 0;
        if (pat === 'spore_cloud') {
          animBank = 'spore';
          setNarrative('"Smell the sweet rot upon my pale blossom?"');
        } else if (pat === 'vine_slash') {
          animBank = 'vinewhip';
          setNarrative('"My vines bind tighter than sworn iron."', 'danger');
        } else if (pat === 'root_burst') {
          animBank = 'rootslam';
          setNarrative('"Prick thy heel upon the spire\\'s garden!"', 'danger');
        } else if (pat === 'petal_storm') {
          petalOrbitTier++;
          petalOrbitRangeScale = Number(Math.min(2.6, 1 + (petalOrbitTier - 1) * 0.24).toFixed(3));
          // Also expand ambient orbiting bone-leaf ring outward on each petal attack!
          const maxOrbitCap = Math.min(vw, vh) * 0.44;
          for (let i = 0; i < mimics.length; i++) {
            if (mimics[i].isOrbit) {
              mimics[i].orbitDist = Math.min(maxOrbitCap, mimics[i].orbitDist * 1.14);
            }
          }
          animBank = 'petalstorm';
          setNarrative('"Hrk… pollen scattereth like grey dust…"', 'danger');
        } else if (pat === 'vine_wall') {
          vineWallCycle = 0;
          armVineWallCycle(0);
          setNarrative('"My vines bind tighter than sworn iron."', 'danger');
        }
      }

      function stepAttackLogic(step) {
        const ph = getActivePhase();
        const player = getPlayerPos();
        stateTimer += step;

        if (bossState === 'spore_cloud') {
          // Anticipation inhale (0..22 steps) -> unhinged mouth & flanking blooms launch homing spore pods!
          if (stateStage === 0 && stateTimer >= 20) {
            stateStage = 1;
            playSfx('spore');
            flashAmt = Math.max(flashAmt, 0.28);
            const mPos = getMouthPos();
            addShockRing(mPos.x, mPos.y, 145 * layout.arenaScale, '#33ff66');
          }
          if (stateStage >= 1 && stateStage <= 4 && stateTimer >= 20 + (stateStage - 1) * 9) {
            const mPos = getMouthPos();
            const count = Math.max(3, Math.round(4 * ph.density));
            const baseAng = Math.atan2(player.y - mPos.y, player.x - mPos.x);
            for (let i = 0; i < count; i++) {
              const spread = (i - (count - 1) / 2) * 0.42 + (stateStage - 2) * 0.14;
              const spd = (3.4 + (i % 2) * 1.1) * ph.speed * layout.arenaScale;
              spawnProjectile('spore_cloud', mPos.x, mPos.y, Math.cos(baseAng + spread) * spd, Math.sin(baseAng + spread) * spd, {
                friction: 0.985,
                homing: 170,
                spin: 0.05,
                life: 260
              });
              recordOrigin('mouth', true);
            }
            stateStage++;
          }
          if (stateTimer >= 66) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'vine_slash') {
          // Delayed-gratification whip coil (0..26) -> glint telegraph -> dual briar-bone crescent sweep!
          if (stateStage === 0 && stateTimer >= 22) {
            stateStage = 1;
            playSfx('glint');
            const vL = getVineLPos();
            const vR = getVineRPos();
            addShockRing(vL.x, vL.y, 76 * layout.arenaScale, '#ffffff');
            addShockRing(vR.x, vR.y, 76 * layout.arenaScale, '#ffffff');
          }
          if (stateStage === 1 && stateTimer >= 34) {
            stateStage = 2;
            playSfx('whip');
            screenShake = Math.max(screenShake, 16);
            peakScreenShake = Math.max(peakScreenShake, screenShake);
            flashAmt = Math.max(flashAmt, 0.35);

            const vL = getVineLPos();
            const vR = getVineRPos();
            const origins = [vL, vR];
            const perSide = Math.max(3, Math.round(4 * ph.density));
            for (let s = 0; s < origins.length; s++) {
              const o = origins[s];
              const aim = Math.atan2(player.y - o.y, player.x - o.x);
              whipRibbons.push({
                ox: o.x, oy: o.y,
                angle: aim,
                radius: 210 * layout.arenaScale,
                life: 24, maxLife: 24,
                side: s === 0 ? -1 : 1
              });
              for (let i = 0; i < perSide; i++) {
                const off = (i - (perSide - 1) / 2) * 0.24;
                const spd = (7.2 + (i % 2) * 1.4) * ph.speed * layout.arenaScale;
                spawnProjectile('vine_slash', o.x, o.y, Math.cos(aim + off) * spd, Math.sin(aim + off) * spd, {
                  friction: 1.006,
                  life: 165
                });
                recordOrigin(s === 0 ? 'vineL' : 'vineR', true);
              }
            }
          }
          if (stateTimer >= 64) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'root_burst') {
          // Femur roots rear up -> lock crimson-emerald circle telegraphs -> seismic slam erupts bone-thorn spires!
          if (stateStage === 0 && stateTimer >= 16) {
            stateStage = 1;
            playSfx('glint');
            const zoneCount = Math.min(4, Math.max(2, Math.round(2 * ph.density)));
            for (let z = 0; z < zoneCount; z++) {
              const tx = z === 0 ? player.x : clamp(player.x + (z % 2 === 0 ? -1 : 1) * (150 + z * 55) * layout.arenaScale, 110, vw - 110);
              const ty = z === 0 ? player.y : clamp(player.y + (z - 1) * 70 * layout.arenaScale, 110, vh - 110);
              const rad = 86 * layout.arenaScale;
              addTelegraph(tx, ty, rad, 38, function (fx, fy) {
                playSfx('slam');
                screenShake = Math.max(screenShake, 22);
                peakScreenShake = Math.max(peakScreenShake, screenShake);
                flashAmt = Math.max(flashAmt, 0.34);
                addShockRing(fx, fy, rad * 1.65, '#ff3d8e');
                const spires = Math.max(3, Math.round(3.5 * ph.density));
                for (let k = 0; k < spires; k++) {
                  const spreadX = (k - (spires - 1) / 2) * (rad * 0.48);
                  const vx = (spreadX * 0.035);
                  const vy = -(8.6 + (k % 2) * 1.8) * ph.speed * layout.arenaScale;
                  spawnProjectile('root_burst', fx + spreadX, fy + 26, vx, vy, {
                    gravity: 0.24 * layout.arenaScale,
                    friction: 0.99,
                    life: 145
                  });
                  recordOrigin('root_telegraph', true);
                }
              });
            }
          }
          if (stateStage === 1 && stateTimer >= 36) {
            stateStage = 2;
            const rPos = getRootsPos();
            addShockRing(rPos.x, rPos.y, 190 * layout.arenaScale, '#33ff66');
            screenShake = Math.max(screenShake, 12);
          }
          if (stateTimer >= 68) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'petal_storm') {
          // 20% slower expanding-orbit Petal Storm: every attack expands orbit radius further!
          if (stateStage < 7 && stateTimer >= 12 + stateStage * 9) {
            if (stateStage === 0) {
              playSfx('petal');
              flashAmt = Math.max(flashAmt, 0.30);
              const c0 = getCrownPos();
              addShockRing(c0.x, c0.y, (130 * petalOrbitRangeScale) * layout.arenaScale, '#ff6eb4');
            }
            const cPos = getCrownPos();
            const arms = Math.min(6, Math.max(3, Math.round(3.4 * ph.density)));
            const baseRot = stateStage * 0.46;
            const startR = (42 + stateStage * 12) * petalOrbitRangeScale * layout.arenaScale;
            const radialSpd = 2.05 * PETAL_SPEED_MULT * ph.speed * (0.85 + 0.18 * petalOrbitRangeScale) * layout.arenaScale;
            const angSpd = 0.036 * PETAL_SPEED_MULT * (stateStage % 2 === 0 ? 1 : -1);
            const maxR = Math.max(vw, vh) * Math.min(0.92, 0.38 + petalOrbitTier * 0.14);
            for (let a = 0; a < arms; a++) {
              const ang = baseRot + (a / arms) * Math.PI * 2;
              const sx = cPos.x + Math.cos(ang) * startR;
              const sy = cPos.y + Math.sin(ang) * startR;
              spawnProjectile('petal_storm', sx, sy, Math.cos(ang) * radialSpd, Math.sin(ang) * radialSpd, {
                isPetalOrbit: true,
                orbitCx: cPos.x,
                orbitCy: cPos.y,
                orbitR: startR,
                maxOrbitR: maxR,
                orbitRadialSpeed: radialSpd,
                orbitAng: ang,
                orbitAngSpeed: angSpd,
                spin: 0.14,
                life: Math.round(245 * (0.88 + 0.18 * petalOrbitRangeScale))
              });
              recordOrigin('crown', true);
            }
            stateStage++;
          }
          if (stateTimer >= 86) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'vine_wall') {
          // Kraken-style Stretched Briar-Root Bump Wall -> LONG HOLD + Spore Cloud -> Retract -> Repeat (2 Cycles!)
          vineWallPhaseTimer += step;
          if (vineWallPhase === 'windup') {
            syncVineWallSegments('windup');
            if (vineWallPhaseTimer >= 24) {
              vineWallPhase = 'extending';
              vineWallPhaseTimer = 0;
              playSfx('whip');
            }
          } else if (vineWallPhase === 'extending') {
            const p = clamp(vineWallPhaseTimer / 22, 0, 1);
            const eased = 1 - Math.pow(1 - p, 3);
            for (let i = 0; i < vineWallArms.length; i++) vineWallArms[i].extT = eased;
            syncVineWallSegments('extending');
            if (p >= 1) {
              vineWallPhase = 'holding';
              vineWallPhaseTimer = 0;
              vineWallSporeWave = 0;
              animBank = 'armlessSpore';
              animIdx = 0;
              playSfx('slam');
              screenShake = Math.max(screenShake, 15);
              peakScreenShake = Math.max(peakScreenShake, screenShake);
              flashAmt = Math.max(flashAmt, 0.30);
              for (let i = 0; i < vineWallArms.length; i++) {
                addShockRing(vineWallArms[i].tx, vineWallArms[i].ty, 96 * layout.arenaScale, '#33ff66');
              }
              setNarrative('"Tarry a breath, and take root among the pipes."', 'danger');
            }
          } else if (vineWallPhase === 'holding') {
            // Keep both stretched rigged briar-bone vine arms extended for a long time while firing Spore Cloud!
            for (let i = 0; i < vineWallArms.length; i++) vineWallArms[i].extT = 1;
            syncVineWallSegments('holding');

            if (vineWallSporeWave < 3 && vineWallPhaseTimer >= 18 + vineWallSporeWave * 44) {
              playSfx('spore');
              const mPos = getMouthPos();
              addShockRing(mPos.x, mPos.y, 130 * layout.arenaScale, '#33ff66');
              const count = Math.max(3, Math.round(4 * ph.density));
              const baseAng = Math.atan2(player.y - mPos.y, player.x - mPos.x);
              for (let k = 0; k < count; k++) {
                const spread = (k - (count - 1) / 2) * 0.44 + (vineWallSporeWave - 1) * 0.14;
                const spd = (3.2 + (k % 2) * 0.9) * ph.speed * layout.arenaScale;
                spawnProjectile('spore_cloud', mPos.x, mPos.y, Math.cos(baseAng + spread) * spd, Math.sin(baseAng + spread) * spd, {
                  friction: 0.985,
                  homing: 175,
                  spin: 0.05,
                  life: 260
                });
                recordOrigin('mouth', true);
              }
              vineWallSporeWave++;
            }

            if (vineWallPhaseTimer >= VINE_WALL_HOLD_STEPS) {
              vineWallPhase = 'retracting';
              vineWallPhaseTimer = 0;
              animBank = 'armlessSpore';
              playSfx('whip');
            }
          } else if (vineWallPhase === 'retracting') {
            const p = clamp(vineWallPhaseTimer / 32, 0, 1);
            const eased = 1 - p * p;
            for (let i = 0; i < vineWallArms.length; i++) vineWallArms[i].extT = eased;
            syncVineWallSegments('retracting');
            if (p >= 1) {
              clearVineWallArms();
              if (vineWallCycle === 0) {
                // Repeat a second time re-targeting the player's new position!
                vineWallCycle = 1;
                armVineWallCycle(1);
                setNarrative('"My vines bind tighter than sworn iron."', 'danger');
              } else {
                bossState = 'idle';
                animBank = 'idle';
                animIdx = 0;
              }
            }
          }
        }
      }

      function clearAllEntities() {
        clearVineWallArms();
        for (let i = 0; i < mimics.length; i++) {
          if (mimics[i].el && mimics[i].el.isConnected) mimics[i].el.remove();
        }
        mimics.length = 0;
        telegraphs.length = 0;
        whipRibbons.length = 0;
        shockRings.length = 0;
      }

      function resetEncounter() {
        clearAllEntities();
        isBossDead = false;
        prePhaseActive = true;
        timelineStarted = false;
        gameTime = 0;
        currentPhaseIdx = 0;
        bossState = 'idle';
        animBank = 'idle';
        animIdx = 0;
        stateTimer = 0;
        stateStage = 0;
        petalOrbitTier = 0;
        petalOrbitRangeScale = 1.0;
        vineWallCycle = 0;
        nextAttackTime = 2.0;
        screenShake = 0;
        flashAmt = 0;
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        canvas.style.display = '';
        if (progBar) progBar.style.width = '0%';
        setNarrative('"Tread soft, O stray. My thorns drink bitter glare."');
        spawnOrbiters();
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearAllEntities();
        setNarrative('"My pale petals fold… into quiet ash…"', 'muted');
      }

      function startTimedPhases() {
        if (!prePhaseActive) return;
        prePhaseActive = false;
        timelineStarted = true;
        nextAttackTime = gameTime + 1.8;
        releaseOrbiters();
      }

      const shatterObserver = new MutationObserver(function () {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // Ambient drifting pink/emerald spores
        for (let i = 0; i < ambientSpores.length; i++) {
          const sp = ambientSpores[i];
          sp.phase += 0.03 * step;
          sp.x += (sp.vx + Math.sin(sp.phase) * 0.25) * step;
          sp.y += sp.vy * step;
          if (sp.y > vh + 12) { sp.y = -12; sp.x = Math.random() * vw; }
          if (sp.x > vw + 12) sp.x = -12;
          if (sp.x < -12) sp.x = vw + 12;
          fxCtx.fillStyle = sp.pink ? 'rgba(255, 110, 180, 0.42)' : 'rgba(51, 255, 102, 0.36)';
          fxCtx.beginPath();
          fxCtx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          fxCtx.fill();
        }

        // Locked Root Burst dashed circle telegraphs
        for (let i = telegraphs.length - 1; i >= 0; i--) {
          const t = telegraphs[i];
          t.life -= step;
          const p = clamp(1 - t.life / t.maxLife, 0, 1);

          fxCtx.save();
          fxCtx.translate(t.x, t.y);
          // Expanding interior danger fill
          fxCtx.fillStyle = 'rgba(255, 61, 142, ' + (0.14 + p * 0.24).toFixed(3) + ')';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, t.radius * p, 0, Math.PI * 2);
          fxCtx.fill();
          // Outer dashed rose-pink perimeter
          fxCtx.strokeStyle = 'rgba(255, 110, 180, 0.92)';
          fxCtx.lineWidth = 3;
          fxCtx.setLineDash([10, 8]);
          fxCtx.beginPath();
          fxCtx.arc(0, 0, t.radius, 0, Math.PI * 2);
          fxCtx.stroke();
          // Shrinking emerald lock ring
          fxCtx.setLineDash([]);
          fxCtx.strokeStyle = 'rgba(51, 255, 102, 0.85)';
          fxCtx.lineWidth = 2;
          fxCtx.beginPath();
          fxCtx.arc(0, 0, t.radius * (1 - p * 0.72), 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();

          if (t.life <= 0) {
            t.onFire(t.x, t.y);
            telegraphs.splice(i, 1);
          }
        }

        // Briar-Bone Whip curved ribbon slash trails
        for (let i = whipRibbons.length - 1; i >= 0; i--) {
          const r = whipRibbons[i];
          r.life -= step;
          const a = clamp(r.life / r.maxLife, 0, 1);
          fxCtx.save();
          fxCtx.translate(r.ox, r.oy);
          fxCtx.strokeStyle = 'rgba(255, 110, 180, ' + (a * 0.75).toFixed(3) + ')';
          fxCtx.lineWidth = 10 * a;
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, r.radius, r.angle - 0.78, r.angle + 0.78);
          fxCtx.stroke();
          fxCtx.strokeStyle = 'rgba(247, 242, 230, ' + (a * 0.88).toFixed(3) + ')';
          fxCtx.lineWidth = 3.5 * a;
          fxCtx.beginPath();
          fxCtx.arc(0, 0, r.radius + 4, r.angle - 0.62, r.angle + 0.62);
          fxCtx.stroke();
          fxCtx.restore();
          if (r.life <= 0) whipRibbons.splice(i, 1);
        }

        // Subtle corridor aim telegraph during windup (the actual stretched rigged ASCII arms render above #boss-canvas on #vine-arms-canvas!)
        if (vineWallArms.length > 0 && vineWallPhase === 'windup') {
          fxCtx.save();
          const p = clamp(vineWallPhaseTimer / 24, 0, 1);
          for (let i = 0; i < vineWallArms.length; i++) {
            const arm = vineWallArms[i];
            fxCtx.strokeStyle = 'rgba(51, 255, 102, ' + (0.24 + p * 0.42).toFixed(3) + ')';
            fxCtx.lineWidth = Math.max(10, arm.thickness * 0.45);
            fxCtx.setLineDash([12, 10]);
            fxCtx.beginPath();
            fxCtx.moveTo(arm.x1, arm.y1);
            fxCtx.lineTo(arm.tx, arm.ty);
            fxCtx.stroke();
            fxCtx.setLineDash([]);
            fxCtx.strokeStyle = 'rgba(255, 110, 180, 0.85)';
            fxCtx.lineWidth = 2.5;
            fxCtx.beginPath();
            fxCtx.moveTo(arm.x1, arm.y1);
            fxCtx.lineTo(arm.x1 + (arm.tx - arm.x1) * p, arm.y1 + (arm.ty - arm.y1) * p);
            fxCtx.stroke();
          }
          fxCtx.restore();
        }

        // Expanding bioluminescent shock rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const s = shockRings[i];
          s.r += (s.maxR - s.r) * Math.min(1, 0.14 * step) + 2.2 * step;
          s.alpha *= Math.pow(0.88, step);
          fxCtx.save();
          fxCtx.globalAlpha = clamp(s.alpha, 0, 1);
          fxCtx.strokeStyle = s.color;
          fxCtx.lineWidth = 3;
          fxCtx.beginPath();
          fxCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (s.alpha < 0.04 || s.r >= s.maxR) shockRings.splice(i, 1);
        }
      }

      function drawBoss(wpNow) {
        requestAnimationFrame(drawBoss);
        const clk = window.WPBossTime.tick(wpNow);
        if (!canvas.isConnected) return;
        if (clk.paused) return;
        const step = clk.step;
        const dt = clk.dt;

        // Purgatory extension sync
        if (typeof window.game !== 'undefined' && window.game) {
          const rt = window.game.time;
          if (!window.game.active || (rt < 0.5 && (isBossDead || !prePhaseActive))) {
            if (isBossDead || !prePhaseActive || gameTime > 0) resetEncounter();
          } else {
            gameTime = rt;
            if (gameTime > 0.5 && prePhaseActive) startTimedPhases();
          }
        } else if (timelineStarted && !prePhaseActive) {
          gameTime += dt;
        }

        if (isBossDead || canvas.classList.contains('ws-shattered') || canvas.style.display === 'none') {
          if (!isBossDead && canvas.classList.contains('ws-shattered')) cleanseAndHalt();
          return;
        }

        // Advance phase timeline if engaged
        if (!prePhaseActive && !isBossDead) {
          if (progBar) progBar.style.width = Math.min(100, (gameTime / 450) * 100).toFixed(1) + '%';
          const activePhase = getActivePhase();
          const pIdx = LORE_PHASES.indexOf(activePhase);
          if (pIdx !== currentPhaseIdx) {
            currentPhaseIdx = pIdx;
            setNarrative(activePhase.text);
          }
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            triggerPattern(activePhase.pattern);
            nextAttackTime = gameTime + activePhase.cooldown;
          }
        }

        // Advance ASCII animation bank
        const bankList = DATA.banks[animBank] || DATA.banks.idle;
        const bankSpeed = animBank === 'idle' ? 0.24 : animBank === 'vinewhip' ? 0.34 : 0.28;
        animIdx += bankSpeed * step;
        if (animBank === 'idle' || animBank === 'petalstorm' || animBank === 'armlessSpore') {
          animIdx = animIdx % bankList.length;
        } else if (animIdx >= bankList.length) {
          animIdx = bankList.length - 1;
        }

        if (bossState !== 'idle' && step > 0) {
          stepAttackLogic(step);
        }

        // Render Boss Canvas: seamless elliptical bioluminescent aura (ZERO rectangular edges!) + crisp baked ASCII
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        ctx.save();
        ctx.translate(BASE_W * 0.5, BASE_H * 0.44);
        ctx.scale(1.0, BASE_H / BASE_W);
        const auraR = BASE_W * 0.46;
        const aura = ctx.createRadialGradient(0, 0, auraR * 0.08, 0, 0, auraR);
        aura.addColorStop(0, bossState === 'idle' ? 'rgba(255, 92, 168, 0.22)' : 'rgba(255, 61, 142, 0.34)');
        aura.addColorStop(0.55, 'rgba(51, 255, 102, 0.12)');
        aura.addColorStop(1, 'rgba(6, 13, 6, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const entry = getCurrentEntry();
        if (entry && entry.canvas) {
          ctx.drawImage(entry.canvas, 0, 0, BASE_W, BASE_H);
        }

        // Screenshake transform
        let sx = 0, sy = 0;
        if (screenShake > 0.2) {
          sx = (Math.random() - 0.5) * screenShake;
          sy = (Math.random() - 0.5) * screenShake;
          screenShake *= Math.pow(0.84, step);
        } else {
          screenShake = 0;
        }
        curShakeX = sx;
        curShakeY = sy;
        canvas.style.left = (bossX + sx).toFixed(1) + 'px';
        canvas.style.top = (bossY + sy).toFixed(1) + 'px';
        canvas.setAttribute('data-ws-bx', String(Math.round(bossX)));
        canvas.setAttribute('data-ws-by', String(Math.round(bossY)));
        canvas.setAttribute('data-ws-bw', String(Math.round(layout.dispW * 0.78)));
        canvas.setAttribute('data-ws-bh', String(Math.round(layout.dispH * 0.84)));

        // Render live rigged stretched briar-bone vine arms above #boss-canvas (glued to shoulders + screenshake!)
        renderLiveRiggedVineArms();

        if (flashAmt > 0.005) {
          flashAmt *= Math.pow(0.85, step);
          document.documentElement.style.setProperty('--flash', flashAmt.toFixed(3));
        } else if (flashAmt !== 0) {
          flashAmt = 0;
          document.documentElement.style.setProperty('--flash', '0');
        }

        // Update Orbiters & Projectiles
        const playerNow = getPlayerPos();
        const crownNow = getCrownPos();
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          if (m.isOrbit) {
            m.orbitAngle += m.orbitSpeed * step;
            const tx = crownNow.x + Math.cos(m.orbitAngle) * m.orbitDist;
            const ty = crownNow.y + Math.sin(m.orbitAngle) * m.orbitDist * 0.82;
            m.x += (tx - m.x) * Math.min(1, 0.14 * step);
            m.y += (ty - m.y) * Math.min(1, 0.14 * step);
            m.el.style.transform =
              'translate3d(' + (m.x - m.w * 0.5).toFixed(1) + 'px,' + (m.y - m.h * 0.5).toFixed(1) + 'px,0) rotate(' + (m.orbitAngle + Math.PI * 0.5).toFixed(3) + 'rad)';
            continue;
          }

          m.age += step;
          m.scale += (m.targetScale - m.scale) * Math.min(1, 0.22 * step);

          if (m.isPetalOrbit) {
            // 20% slower expanding spiral orbit around the Calyx crown
            m.orbitR = Math.min(m.maxOrbitR, m.orbitR + m.orbitRadialSpeed * step);
            const radiusDamp = Math.max(0.45, Math.min(1.15, 130 / Math.max(60, m.orbitR)));
            m.orbitAng += m.orbitAngSpeed * radiusDamp * step;
            m.x = m.orbitCx + Math.cos(m.orbitAng) * m.orbitR;
            m.y = m.orbitCy + Math.sin(m.orbitAng) * m.orbitR * 0.86;
            m.angle = m.orbitAng + Math.PI * 0.5;
          } else {
            if (m.friction !== 1) {
              const f = Math.pow(m.friction, step);
              m.vx *= f; m.vy *= f;
            }
            if (m.gravity) m.vy += m.gravity * step;

            if (m.homing > 0 && m.age > 12) {
              m.homing -= step;
              const a = Math.atan2(playerNow.y - m.y, playerNow.x - m.x);
              m.vx += Math.cos(a) * 0.18 * step;
              m.vy += Math.sin(a) * 0.18 * step;
              const maxS = 6.8 * layout.arenaScale;
              const mag = Math.hypot(m.vx, m.vy);
              if (mag > maxS) { m.vx = (m.vx / mag) * maxS; m.vy = (m.vy / mag) * maxS; }
            }

            if (m.spiralTurn) {
              const rot = m.spiralTurn * step;
              const cs = Math.cos(rot), sn = Math.sin(rot);
              const nvx = m.vx * cs - m.vy * sn;
              const nvy = m.vx * sn + m.vy * cs;
              m.vx = nvx; m.vy = nvy;
            }

            m.x += m.vx * step;
            m.y += m.vy * step;
            if (m.spin) m.angle += m.spin * step;
            else m.angle = Math.atan2(m.vy, m.vx) + (m.kind === 'root_burst' ? Math.PI * 0.5 : 0);
          }

          if (m.life < 24) m.el.style.opacity = Math.max(0, m.life / 24).toFixed(3);
          m.el.style.transform =
            'translate3d(' + (m.x - m.w * 0.5).toFixed(1) + 'px,' + (m.y - m.h * 0.5).toFixed(1) + 'px,0) scale(' + m.scale.toFixed(3) + ') rotate(' + m.angle.toFixed(3) + 'rad)';

          m.life -= step;
          if (m.life <= 0 || m.x < -220 || m.x > vw + 220 || m.y < -220 || m.y > vh + 220) {
            if (m.el && m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }

        drawArenaFx(step);
      }

      // Studio Parent Command Bridge
      window.addEventListener('message', function (ev) {
        const msg = ev.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'SPORE_CLOUD') { if (isBossDead) resetEncounter(); triggerPattern('spore_cloud'); }
        else if (msg.cmd === 'VINE_SLASH') { if (isBossDead) resetEncounter(); triggerPattern('vine_slash'); }
        else if (msg.cmd === 'ROOT_BURST') { if (isBossDead) resetEncounter(); triggerPattern('root_burst'); }
        else if (msg.cmd === 'PETAL_STORM') { if (isBossDead) resetEncounter(); triggerPattern('petal_storm'); }
        else if (msg.cmd === 'VINE_WALL') { if (isBossDead) resetEncounter(); triggerPattern('vine_wall'); }
      });

      window.__bossArenaDebug = {
        setPhase: function (idx) {
          forcedPhaseIdx = Math.max(0, Math.min(LORE_PHASES.length - 1, Math.floor(idx)));
          return LORE_PHASES[forcedPhaseIdx];
        },
        trigger: function (pat) {
          triggerPattern(pat);
        },
        getState: function () {
          const ph = getActivePhase();
          let bumpSegCount = 0;
          for (let i = 0; i < vineWallArms.length; i++) bumpSegCount += vineWallArms[i].segEls.length;
          return {
            bossState: bossState,
            animBank: animBank,
            animIdx: Math.floor(animIdx),
            bossX: Math.round(bossX),
            bossY: Math.round(bossY),
            dispW: layout.dispW,
            dispH: layout.dispH,
            vw: vw,
            vh: vh,
            phaseName: ph.name,
            mimicCount: mimics.length,
            telegraphCount: telegraphs.length,
            whipRibbonCount: whipRibbons.length,
            shockRingCount: shockRings.length,
            petalSpeedMult: PETAL_SPEED_MULT,
            petalOrbitTier: petalOrbitTier,
            petalOrbitRangeScale: petalOrbitRangeScale,
            vineWallPhase: vineWallPhase,
            vineWallCycle: vineWallCycle,
            bumpWallCount: window.__CALYX_BUMP_WALLS.length,
            bumpWallSegCount: bumpSegCount,
            bumpWalls: window.__CALYX_BUMP_WALLS,
            screenShake: Number(screenShake.toFixed(2)),
            peakScreenShake: Number(peakScreenShake.toFixed(2)),
            lastSpawnOrigin: lastSpawnOrigin,
            spawnedFromBodyCount: spawnedFromBodyCount,
            offBodySpawnCount: offBodySpawnCount,
            frameCounts: {
              idle: DATA.banks.idle.length,
              spore: DATA.banks.spore.length,
              vinewhip: DATA.banks.vinewhip.length,
              rootslam: DATA.banks.rootslam.length,
              petalstorm: DATA.banks.petalstorm.length
            },
            narrative: narrEl ? narrEl.innerText : ''
          };
        }
      };

      // Boot orbiters and start loop
      spawnOrbiters();
      window.WPBossLoading.finish();
      requestAnimationFrame(drawBoss);
    })();
  </script>
</body>
</html>
`;
}
