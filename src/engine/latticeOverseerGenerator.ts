/**
 * Lattice Overseer ("Apiary of Ash — Wax Cathedral of Stored LE")
 * Evolved, ultra-detailed, rigged pure-ASCII generator preserving the exact iconic
 * anatomy of Lattice_Overseer_1b4c90c6.html:
 * - Twin crossed tilted solar-crimson halos with gyroscopic rune rings
 * - Central golden-amber wax-honeycomb geometric core sphere & streaming crimson outer ring
 * - Darkened central ocular chamber with 3 LIVE player-tracking sculpted ASCII eyes
 * - Articulated mechanical crab mandibles (upper/lower pincers + inner teeth) that chatter & bite
 * - 6-feathered articulated mechanical wings on each side (armored crimson struts + amber vanes)
 * - 6 hanging braided circuit cables with glowing claw tips swaying underneath
 * - Keeps ALL 6 original attacks (`grid_lock`, `horizon_slash`, `diagonal_cross`, `prison_box`,
 *   `laser_beam`, `orbital_strike`) AND keeps the exact original fiery-gold emoji/icon projectiles
 * - Fixes EVERY telegraph so vector/trajectory, origin, angle, radius, and lane match the actual
 *   spawned emoji projectiles with 0px deviation!
 */

export interface LatticePose {
  phase: number;
  /** Wing flap angle (-1 .. +1) */
  wingFlap: number;
  /** Wing attack flare (0 idle .. 1 attack spread) */
  wingFlare: number;
  /** Mechanical crab mandible bite offset (-1 .. +1) */
  jawBite: number;
  /** Halo gyroscopic spin phase (radians) */
  haloSpin: number;
  /** Core amber honeycomb energy pulse (0..1) */
  corePulse: number;
  /** Hanging cable wave phase (radians) */
  cablePhase: number;
  /** High-energy attack glitch / windup intensity (0..1) */
  chargeGlow: number;
  /** Micro-shudder during windup (0..1) */
  tremble: number;
}

export interface CompactLatticeFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized core center [nx, ny] (exact eye-chamber & laser origin) */
  core: [number, number];
  /** Normalized 3 eye centers [nx, ny, normRad] */
  eyes: Array<[number, number, number]>;
}

export interface LatticeRenderedGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  core: [number, number];
  eyes: Array<[number, number, number]>;
  nonSpaceCount: number;
  chassisCellCount: number;
  auraCellCount: number;
}

export interface LatticeBanks {
  idle: CompactLatticeFrame[];
  windup: CompactLatticeFrame[];
  attack: CompactLatticeFrame[];
}

export const LATTICE_COLS = 188;
export const LATTICE_ROWS = 74;

/**
 * 16-ink Apiary of Ash / Solar Lattice Palette (evolved directly from Lattice_Overseer):
 * 0..3  : Deep Obsidian-Iron Socket & Dark Crimson Wing Struts
 * 4..7  : Blazing Crimson Circuitry, Outer Streaming Ring & Thermal Edge
 * 8..11 : Wax-Cathedral Amber, Honey-Gold Honeycomb Core & Feather Vanes
 * 12..15: Sculpted Silver-Steel Mandibles, Solar Halos & Incandescent White-Gold Specular
 */
export const LATTICE_INKS: readonly string[] = [
  '#1A0708', // 0: deep ocular socket & obsidian shadow
  '#4A0B0E', // 1: dark crimson wing-strut shadow
  '#8A1114', // 2: armored crimson strut midtone
  '#C91C1C', // 3: luminous crimson outer ring & cable core
  '#FF2424', // 4: blazing red streaming ring & hazard glow
  '#FF5E1A', // 5: molten ember orange transition
  '#CC6B00', // 6: deep aged beeswax amber
  '#FF9D00', // 7: warm honey-gold lattice & wing feathers
  '#FFD000', // 8: radiant solar wax-cathedral yellow
  '#FFF566', // 9: incandescent golden core highlight
  '#5A5D66', // 10: mandible dark steel shadow
  '#969BA6', // 11: brushed titanium mandible midtone
  '#D8DEE8', // 12: bright steel pincer & claw rim
  '#FFE6CC', // 13: warm halo inner ivory-gold
  '#FFF6D6', // 14: solar halo crest
  '#FFFFFF', // 15: blinding white-hot halo & tooth glint
] as const;

const WORLD_SPAN_X = 2.68; // wx in [-1.34, +1.34]
const WORLD_SPAN_Y = 1.84; // wy in [-0.92, +0.92]
const MONO_WIDTH_RATIO = 0.575;
const MONO_LINE_HEIGHT_RATIO = 1.0;

const METAL_RAMP = ' .,:;-~=+*xX#%&@HMW';
const MATRIX_RAMP = ' .:01+<>=*#X%01A8F@';
const WAX_RAMP = ' .:-=+*oO0#%&@W8M';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function wxToCol(wx: number): number {
  return (wx / WORLD_SPAN_X + 0.5) * LATTICE_COLS - 0.5;
}

function wyToRow(wy: number): number {
  return (wy / WORLD_SPAN_Y + 0.5) * LATTICE_ROWS - 0.5;
}

function colToWx(col: number): number {
  return ((col + 0.5) / LATTICE_COLS - 0.5) * WORLD_SPAN_X;
}

function rowToWy(row: number): number {
  return ((row + 0.5) / LATTICE_ROWS - 0.5) * WORLD_SPAN_Y;
}

function worldToNorm(wx: number, wy: number): [number, number] {
  return [
    Number(clamp(wx / WORLD_SPAN_X + 0.5, 0.04, 0.96).toFixed(4)),
    Number(clamp(wy / WORLD_SPAN_Y + 0.5, 0.04, 0.96).toFixed(4)),
  ];
}

function rot2d(px: number, py: number, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [px * c - py * s, px * s + py * c];
}

function hashVal(col: number, row: number, seed: number): number {
  let h = Math.imul((col + 31) * 374761393 + (row + 17) * 668265263 + seed * 1442695041, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  return (h % 1000) / 1000;
}

/** Fast Z-buffered pure 7-bit ASCII rasterizer with 2-cell safe margin on every side */
class LatticeRaster {
  readonly chBuf: Uint8Array;
  readonly inkBuf: Uint8Array;
  readonly zBuf: Float32Array;
  readonly minCol = 2;
  readonly maxCol = LATTICE_COLS - 3;
  readonly minRow = 2;
  readonly maxRow = LATTICE_ROWS - 3;
  readonly phase: number;

  constructor(phase: number) {
    const n = LATTICE_COLS * LATTICE_ROWS;
    this.chBuf = new Uint8Array(n);
    this.chBuf.fill(32);
    this.inkBuf = new Uint8Array(n);
    this.zBuf = new Float32Array(n);
    this.zBuf.fill(-1e6);
    this.phase = phase;
  }

  plotCell(col: number, row: number, z: number, ch: string, ink: number): void {
    if (col < this.minCol || col > this.maxCol || row < this.minRow || row > this.maxRow) return;
    const idx = row * LATTICE_COLS + col;
    if (z >= this.zBuf[idx]) {
      this.zBuf[idx] = z;
      this.chBuf[idx] = ch.charCodeAt(0) & 0x7f;
      this.inkBuf[idx] = ink & 15;
    }
  }

  plotWorld(wx: number, wy: number, z: number, ch: string, ink: number): void {
    this.plotCell(Math.round(wxToCol(wx)), Math.round(wyToRow(wy)), z, ch, ink);
  }

  /** Sculpted 3D cylindrical capsule (struts, wing feathers, mandibles, teeth, cables) */
  fillCapsule(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    r0: number,
    r1: number,
    zBase: number,
    material: 'strut' | 'feather' | 'mandible' | 'tooth' | 'cable' | 'halo' | 'claw',
    streamPhase = 0
  ): void {
    const rMax = Math.max(r0, r1) + 0.015;
    const c0 = Math.max(this.minCol, Math.floor(wxToCol(Math.min(ax, bx) - rMax)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(Math.max(ax, bx) + rMax)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(Math.min(ay, by) - rMax)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(Math.max(ay, by) + rMax)));

    const bax = bx - ax;
    const bay = by - ay;
    const dot = bax * bax + bay * bay;
    const len = Math.sqrt(dot) || 1;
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
        const nx = dx / Math.max(1e-5, rad);
        const ny = dy / Math.max(1e-5, rad);
        const nz = Math.sqrt(Math.max(0.04, 1 - normR * normR));
        const light = clamp(0.32 + nz * 0.56 - nx * 0.22 - ny * 0.26, 0, 1);
        const z = zBase + nz * 0.14;

        let ink = 7;
        let ch = '#';

        if (material === 'strut') {
          const rib = Math.sin(t * len * 36) > 0.62;
          if (normR > 0.78) {
            ink = light > 0.52 ? 4 : 1;
            ch = dirCh;
          } else if (rib) {
            ink = 4;
            ch = '+';
          } else if (light > 0.68) {
            ink = 3;
            ch = METAL_RAMP[clamp(Math.round(light * (METAL_RAMP.length - 1)), 8, METAL_RAMP.length - 1)];
          } else if (light > 0.36) {
            ink = 2;
            ch = METAL_RAMP[clamp(Math.round(light * (METAL_RAMP.length - 1)), 4, 11)];
          } else {
            ink = 1;
            ch = ':';
          }
        } else if (material === 'feather') {
          const stream = ((t * 4.5 + streamPhase * 2.2) % 1 + 1) % 1;
          const isRim = normR > 0.72;
          const hexNotch = Math.sin(t * len * 30 + normR * 4) > 0.58;
          if (isRim) {
            ink = light > 0.55 ? 9 : 6;
            ch = dirCh;
          } else if (stream > 0.78 || hexNotch) {
            ink = 9;
            ch = MATRIX_RAMP[clamp(Math.round(light * (MATRIX_RAMP.length - 1)), 10, MATRIX_RAMP.length - 1)];
          } else if (light > 0.55) {
            ink = 8;
            ch = MATRIX_RAMP[clamp(Math.round((light * 0.8 + stream * 0.2) * (MATRIX_RAMP.length - 1)), 6, 15)];
          } else {
            ink = 7;
            ch = ':';
          }
        } else if (material === 'mandible') {
          const panel = Math.sin(t * 24) > 0.72;
          if (normR > 0.78) {
            ink = light > 0.5 ? 12 : 10;
            ch = dirCh;
          } else if (panel) {
            ink = 4; // glowing crimson hydraulic seam!
            ch = '=';
          } else if (light > 0.74) {
            ink = 15;
            ch = METAL_RAMP[clamp(Math.round(light * (METAL_RAMP.length - 1)), 12, METAL_RAMP.length - 1)];
          } else if (light > 0.45) {
            ink = 12;
            ch = METAL_RAMP[clamp(Math.round(light * (METAL_RAMP.length - 1)), 8, 15)];
          } else {
            ink = 11;
            ch = METAL_RAMP[clamp(Math.round(light * (METAL_RAMP.length - 1)), 3, 9)];
          }
        } else if (material === 'tooth') {
          ink = t > 0.55 ? 15 : 12;
          ch = t > 0.65 ? '^' : dirCh;
        } else if (material === 'cable') {
          const pulse = Math.sin(t * 20 - streamPhase * Math.PI * 4) > 0.62;
          if (pulse) {
            ink = 8;
            ch = '*';
          } else if (normR > 0.68) {
            ink = 2;
            ch = dirCh;
          } else {
            ink = light > 0.55 ? 4 : 3;
            ch = MATRIX_RAMP[clamp(Math.round(light * (MATRIX_RAMP.length - 1)), 4, 14)];
          }
        } else if (material === 'claw') {
          ink = light > 0.62 ? 15 : 12;
          ch = light > 0.72 ? '@' : '#';
        } else {
          // halo
          ink = light > 0.7 ? 15 : 14;
          ch = '#';
        }
        this.plotCell(col, row, z, ch, ink);
      }
    }
  }

  /** Draws a tilted 3D gyroscopic halo ellipse with front/back Z-depth split! */
  drawTiltedHalo(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rotRad: number,
    thickness: number,
    spinPhase: number,
    zFront: number,
    zBack: number,
    chargeGlow: number
  ): void {
    const pad = Math.max(rx, ry) + thickness + 0.06;
    const c0 = Math.max(this.minCol, Math.floor(wxToCol(cx - pad)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(cx + pad)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(cy - pad)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(cy + pad)));

    const cr = Math.cos(-rotRad);
    const sr = Math.sin(-rotRad);

    for (let row = row0; row <= row1; row++) {
      const wy = rowToWy(row);
      const dy0 = wy - cy;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const dx0 = wx - cx;
        const lx = dx0 * cr - dy0 * sr;
        const ly = dx0 * sr + dy0 * cr;

        // Uniform-thickness Euclidean SDF approximation to the tilted ellipse (f / |grad f|)
        const ex = lx / rx;
        const ey = ly / ry;
        const eLen = Math.hypot(ex, ey);
        const gradLen = Math.max(1e-5, Math.hypot(ex / rx, ey / ry));
        const sd = Math.abs(eLen - 1) / gradLen;
        if (sd > thickness * 1.9) continue;

        const ang = Math.atan2(ey, ex);
        // Front arc (lower half of tilted ellipse) passes in front of core; upper half crowns behind core
        const isFront = ly > 0;
        const z = (isFront ? zFront : zBack) + (1 - sd / (thickness * 1.9)) * 0.28;

        const runeTick = Math.sin(ang * 16 + spinPhase * 3) > 0.58;
        if (sd <= thickness) {
          const coreFrac = 1 - sd / thickness;
          let ink: number;
          let ch: string;
          if (coreFrac > 0.55 || runeTick) {
            ink = chargeGlow > 0.45 && runeTick ? 9 : 15;
            ch = runeTick ? '@' : '#';
          } else if (coreFrac > 0.22) {
            ink = 14;
            ch = '=';
          } else {
            ink = 13; // warm ivory-gold outer ring edge for high contrast
            ch = '+';
          }
          this.plotCell(col, row, z, ch, ink);
        } else {
          // Outer crimson-amber halo corona shimmer
          const gt = 1 - (sd - thickness) / (thickness * 0.9);
          if (gt > 0.28 && ((col + row) & 1) === 0) {
            this.plotCell(col, row, z - 0.12, gt > 0.62 ? ':' : '.', gt > 0.55 ? 4 : 8);
          }
        }
      }
    }
  }

  /** Draws the sculpted central Solar-Amber Wax-Honeycomb Core + Dark Socket + Streaming Ring */
  drawCathedralCore(
    cx: number,
    cy: number,
    outerR: number,
    ringR: number,
    socketR: number,
    pulse: number,
    streamPhase: number,
    chargeGlow: number
  ): void {
    const pad = outerR + 0.08;
    const c0 = Math.max(this.minCol, Math.floor(wxToCol(cx - pad)));
    const c1 = Math.min(this.maxCol, Math.ceil(wxToCol(cx + pad)));
    const row0 = Math.max(this.minRow, Math.floor(wyToRow(cy - pad)));
    const row1 = Math.min(this.maxRow, Math.ceil(wyToRow(cy + pad)));

    for (let row = row0; row <= row1; row++) {
      const wy = rowToWy(row);
      const dy = wy - cy;
      for (let col = c0; col <= c1; col++) {
        const wx = colToWx(col);
        const dx = wx - cx;
        const dist = Math.hypot(dx, dy);
        if (dist > outerR + 0.055) continue;

        // 1. Subtle outer fiery amber-crimson corona
        if (dist > outerR) {
          const gt = 1 - (dist - outerR) / 0.055;
          if (gt > 0.22 && ((col + row) % 2 === 0)) {
            this.plotCell(col, row, 4.6, gt > 0.6 ? '+' : '.', gt > 0.55 ? 5 : 4);
          }
          continue;
        }

        const normR = dist / outerR;
        const nx = dx / outerR;
        const ny = dy / outerR;
        const nz = Math.sqrt(Math.max(0.05, 1 - normR * normR));
        const light = clamp(0.30 + nz * 0.52 - nx * 0.22 - ny * 0.26 + pulse * 0.12, 0, 1);

        // 2. Wax-Cathedral Hexagonal Honeycomb Lattice Pattern across the Solar Sphere!
        const hx = dx * 15.5;
        const hy = dy * 13.5;
        const hexCell = Math.max(Math.abs(hx % 1 - 0.5) * 2, Math.abs(hy % 1 - 0.5) * 1.15 + Math.abs(((hx + 0.5) % 1) - 0.5));
        const isHexSeam = hexCell > 0.78;
        const wave = Math.sin(dx * 16 + dy * 12 + streamPhase * Math.PI * 2) * 0.5 + 0.5;

        // 3. Darkened inner ocular socket (for the 3 live tracking ASCII eyes!)
        if (dist < socketR) {
          const sockNorm = dist / socketR;
          const isInnerBevel = sockNorm > 0.88;
          if (isInnerBevel) {
            this.plotCell(col, row, 5.45, sockNorm > 0.94 ? '#' : '=', 3);
          } else {
            // Deep obsidian honeycomb chamber so the 3 tracking eyes pop dramatically!
            const chamberGrid = ((col % 4 === 0) && (row % 3 === 0));
            const ch = chamberGrid ? '.' : (sockNorm > 0.68 ? ':' : ' ');
            const ink = chamberGrid ? 1 : 0;
            this.plotCell(col, row, 5.35, ch === ' ' ? '.' : ch, ink);
          }
        } else {
          // Outer golden-amber to blazing-crimson radial shell (Circle 31 evolved!)
          const radialT = clamp((dist - socketR) / Math.max(0.01, outerR - socketR), 0, 1);
          let ink: number;
          let ch: string;
          if (radialT > 0.88) {
            // Crimson-iron geometric outer bezel
            ink = light > 0.55 ? 4 : 2;
            ch = radialT > 0.94 ? '#' : '=';
          } else if (isHexSeam) {
            // Glowing wax honeycomb cell divider!
            ink = chargeGlow > 0.4 ? 9 : (radialT > 0.55 ? 5 : 8);
            ch = wave > 0.55 ? '+' : ':';
          } else if (radialT < 0.42) {
            ink = light > 0.68 ? 9 : 8;
            ch = WAX_RAMP[clamp(Math.round((light * 0.72 + wave * 0.28) * (WAX_RAMP.length - 1)), 6, WAX_RAMP.length - 1)];
          } else if (radialT < 0.72) {
            ink = light > 0.62 ? 7 : 6;
            ch = MATRIX_RAMP[clamp(Math.round((light * 0.65 + wave * 0.35) * (MATRIX_RAMP.length - 1)), 5, 16)];
          } else {
            ink = light > 0.55 ? 5 : 4;
            ch = WAX_RAMP[clamp(Math.round(light * (WAX_RAMP.length - 1)), 4, 13)];
          }
          this.plotCell(col, row, 5.2 + nz * 0.15, ch, ink);
        }

        // 4. Streaming Crimson-Gold Outer Ring (`Outer Ring` id: 220 evolved with mechanical notches!)
        const ringSd = Math.abs(dist - ringR);
        if (ringSd <= 0.036) {
          const ang = Math.atan2(dy, dx);
          const notch = Math.sin(ang * 12 - streamPhase * Math.PI * 2) > 0.52;
          const streamIdx = Math.floor(((Math.abs(ang / (Math.PI * 2)) * 8 + streamPhase * 3) % 1) * 7);
          const streamChars = ['@', '%', '#', '*', '+', '=', ':'];
          const ink = notch ? (chargeGlow > 0.4 ? 15 : 8) : (ringSd < 0.016 ? 4 : 3);
          this.plotCell(col, row, 6.2, notch ? '@' : streamChars[streamIdx % streamChars.length], ink);
        }
      }
    }
  }
}

export function renderLatticeFrame(pose: LatticePose): LatticeRenderedGrid {
  const ras = new LatticeRaster(pose.phase);
  const trX = pose.tremble > 0 ? Math.sin(pose.phase * 57) * 0.018 * pose.tremble : 0;
  const trY = pose.tremble > 0 ? Math.cos(pose.phase * 49) * 0.014 * pose.tremble : 0;

  const coreX = trX;
  const coreY = -0.10 + Math.sin(pose.phase * Math.PI * 2) * 0.025 + trY;
  const pulseScale = 1 + Math.sin(pose.phase * Math.PI * 2) * 0.035 + pose.corePulse * 0.04;

  const outerR = 0.44 * pulseScale;
  const socketR = 0.255 * pulseScale;
  const ringR = 0.285 * pulseScale;

  // =========================================================================
  // 1. TWIN ARTICULATED 6-FEATHER MECHANICAL WINGS (Evolved from sdLimbs)
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const wAng = (-0.36 + pose.wingFlap * 0.14 - pose.wingFlare * 0.22) * side;
    const shX = coreX + side * 0.34;
    const shY = coreY - 0.10;

    // Armored primary crimson wing strut with dual elbow hinge
    const [e1x, e1y] = rot2d(side * 0.48, -0.08, wAng);
    const [e2x, e2y] = rot2d(side * 0.90, -0.18 - pose.wingFlare * 0.10, wAng * 1.15);
    const elbowX = clamp(shX + e1x, -1.24, 1.24);
    const elbowY = clamp(shY + e1y, -0.82, 0.72);
    const tipX = clamp(shX + e2x, -1.25, 1.25);
    const tipY = clamp(shY + e2y, -0.82, 0.72);

    ras.fillCapsule(shX, shY, elbowX, elbowY, 0.042, 0.030, 3.4, 'strut', pose.phase);
    ras.fillCapsule(elbowX, elbowY, tipX, tipY, 0.030, 0.016, 3.45, 'strut', pose.phase);
    // Glowing elbow mechanical knuckle joint
    ras.plotWorld(elbowX, elbowY, 3.8, '@', 8);

    // 6 sculpted golden-amber streaming cyber-feathers fanning off each wing strut
    for (let i = 1; i <= 6; i++) {
      const u = i / 6.3;
      const fx0 = u < 0.52 ? lerp(shX, elbowX, u / 0.52) : lerp(elbowX, tipX, (u - 0.52) / 0.48);
      const fy0 = u < 0.52 ? lerp(shY, elbowY, u / 0.52) : lerp(elbowY, tipY, (u - 0.52) / 0.48);
      const fLen = (0.52 - i * 0.048) + pose.wingFlare * 0.14;
      const fanAng = (side > 0 ? Math.PI * 0.46 : Math.PI * 0.54) - side * (0.28 + i * 0.085) + pose.wingFlap * 0.09 * side;
      const fx1 = clamp(fx0 + Math.cos(fanAng) * fLen, -1.25, 1.25);
      const fy1 = clamp(fy0 + Math.sin(fanAng) * fLen, -0.80, 0.74);

      ras.fillCapsule(fx0, fy0, fx1, fy1, 0.025, 0.008, 3.1 - i * 0.04, 'feather', pose.phase + i * 0.13);
      // Secondary lower winglet blade on first 4 primaries for cathedral richness
      if (i <= 4) {
        const subX = clamp(fx0 + Math.cos(fanAng - side * 0.22) * (fLen * 0.58), -1.24, 1.24);
        const subY = clamp(fy0 + Math.sin(fanAng - side * 0.22) * (fLen * 0.58), -0.80, 0.74);
        ras.fillCapsule(fx0, fy0, subX, subY, 0.014, 0.005, 2.75, 'strut', pose.phase);
      }
    }
  }

  // =========================================================================
  // 2. HANGING CIRCUIT CABLES & GLOWING MECHANICAL CLAW TIPS (6 cables)
  // =========================================================================
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const baseOff = 0.14 + i * 0.125;
      const cx0 = coreX + side * baseOff;
      const cy0 = coreY + outerR * 0.72;
      const segs = 6;
      const totalH = 0.44 + i * 0.085;
      let px = cx0;
      let py = cy0;
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const sway = Math.sin(t * 4.2 - pose.cablePhase + i * 1.1 + side) * (0.042 + pose.wingFlare * 0.065) * t;
        const nx = clamp(cx0 + side * (t * 0.11 + i * 0.03 * t) + sway, -1.22, 1.22);
        const ny = clamp(cy0 + t * totalH, -0.78, 0.80);
        ras.fillCapsule(px, py, nx, ny, 0.016, 0.012, 3.8 + i * 0.05, 'cable', pose.phase + i * 0.2);
        px = nx;
        py = ny;
      }
      // Articulated 3-prong mechanical glowing claw tip!
      ras.fillCapsule(px, py, clamp(px - side * 0.03, -1.22, 1.22), clamp(py + 0.045, -0.78, 0.82), 0.015, 0.005, 4.15, 'claw');
      ras.fillCapsule(px, py, clamp(px + side * 0.035, -1.22, 1.22), clamp(py + 0.04, -0.78, 0.82), 0.015, 0.005, 4.15, 'claw');
      ras.plotWorld(px, py, 4.3, '@', 15);
    }
  }

  // =========================================================================
  // 3. TWIN CROSSED TILTED SOLAR-CRIMSON HALOS (Halo Back + Halo Front)
  // =========================================================================
  // Iconic crossed white-gold seraphic halos arching proudly around & above the core!
  ras.drawTiltedHalo(coreX, coreY - 0.08, 0.90 * pulseScale, 0.22, 0.36, 0.026, pose.haloSpin, 7.8, 5.2, pose.chargeGlow);
  ras.drawTiltedHalo(coreX, coreY - 0.08, 0.90 * pulseScale, 0.22, -0.36, 0.026, -pose.haloSpin * 1.1, 7.6, 5.0, pose.chargeGlow);

  // =========================================================================
  // 4. CENTRAL SOLAR-AMBER WAX-HONEYCOMB CORE + SOCKET + STREAMING RING
  // =========================================================================
  ras.drawCathedralCore(coreX, coreY, outerR, ringR, socketR, pose.corePulse, pose.phase, pose.chargeGlow);

  // =========================================================================
  // 5. ARTICULATED MECHANICAL CRAB MANDIBLES / SIDE PINCER JAWS (Chattering)
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const pivX = coreX + side * 0.28;
    const pivY = coreY + 0.24;
    const biteAng = pose.jawBite * 0.24;
    // Upper armored pincer segment angling outward & downward
    const a1 = (side > 0 ? 0.82 : Math.PI - 0.82) - side * biteAng;
    const k1x = pivX + Math.cos(a1) * 0.23;
    const k1y = pivY + Math.sin(a1) * 0.23;
    // Lower curved pincer tip snapping inward toward chin center
    const a2 = a1 + side * (0.98 + biteAng * 0.6);
    const tipX = clamp(k1x + Math.cos(a2) * 0.22, -1.20, 1.20);
    const tipY = clamp(k1y + Math.sin(a2) * 0.22, -0.78, 0.80);

    ras.fillCapsule(pivX, pivY, k1x, k1y, 0.044, 0.032, 8.2, 'mandible');
    ras.fillCapsule(k1x, k1y, tipX, tipY, 0.030, 0.011, 8.35, 'mandible');

    // Inner razor serrated teeth (3 teeth per mandible)
    for (let t = 0; t < 3; t++) {
      const u = 0.28 + t * 0.26;
      const tx0 = lerp(k1x, tipX, u);
      const ty0 = lerp(k1y, tipY, u);
      const tAng = a2 + side * 1.15;
      const tx1 = tx0 + Math.cos(tAng) * (0.055 - t * 0.008);
      const ty1 = ty0 + Math.sin(tAng) * (0.055 - t * 0.008);
      ras.fillCapsule(tx0, ty0, tx1, ty1, 0.012, 0.004, 8.5, 'tooth');
    }
    // Mechanical jaw pivot hinge jewel
    ras.plotWorld(pivX, pivY, 8.6, '@', 4);
    ras.plotWorld(k1x, k1y, 8.6, '*', 15);
  }

  // =========================================================================
  // 6. SUBTLE FLOATING SOLAR WAX MOTES AROUND CROWN (Never touches borders!)
  // =========================================================================
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + pose.haloSpin * 0.7;
    const rx = 0.96 + Math.sin(a * 3) * 0.08;
    const ry = 0.56 + Math.cos(a * 2) * 0.08;
    const mx = clamp(coreX + Math.cos(a) * rx, -1.20, 1.20);
    const my = clamp(coreY + Math.sin(a) * ry, -0.78, 0.74);
    if (hashVal(i, 7, Math.floor(pose.phase * 16)) > 0.2) {
      ras.plotWorld(mx, my, 8.9, i % 2 === 0 ? '*' : '+', i % 3 === 0 ? 15 : 8);
    }
  }

  // Extract pure 7-bit ASCII lines + density counts
  const lines: string[] = new Array(LATTICE_ROWS);
  let nonSpaceCount = 0;
  let chassisCellCount = 0;
  let auraCellCount = 0;
  for (let r = 0; r < LATTICE_ROWS; r++) {
    let line = '';
    const off = r * LATTICE_COLS;
    for (let c = 0; c < LATTICE_COLS; c++) {
      const code = ras.chBuf[off + c];
      line += String.fromCharCode(code);
      if (code !== 32) {
        nonSpaceCount++;
        const ink = ras.inkBuf[off + c];
        if (ink >= 6 && ink <= 9) auraCellCount++;
        else chassisCellCount++;
      }
    }
    lines[r] = line;
  }

  // 3 Eye anchor coordinates (exact layout of Lattice_Overseer: main center + left + right inside socket!)
  const mainEye = worldToNorm(coreX, coreY + 0.055);
  const leftEye = worldToNorm(coreX - 0.135, coreY - 0.035);
  const rightEye = worldToNorm(coreX + 0.135, coreY - 0.035);

  return {
    cols: LATTICE_COLS,
    rows: LATTICE_ROWS,
    lines,
    paletteCodes: ras.inkBuf,
    core: worldToNorm(coreX, coreY),
    eyes: [
      [mainEye[0], mainEye[1], 0.044],
      [leftEye[0], leftEye[1], 0.030],
      [rightEye[0], rightEye[1], 0.030],
    ],
    nonSpaceCount,
    chassisCellCount,
    auraCellCount,
  };
}

function compactFrame(grid: LatticeRenderedGrid): CompactLatticeFrame {
  const rows: Array<[number, Array<[number, string, string]>]> = [];
  for (let r = 0; r < grid.rows; r++) {
    const line = grid.lines[r];
    const off = r * grid.cols;
    const segs: Array<[number, string, string]> = [];
    let c = 0;
    while (c < grid.cols) {
      if (line.charCodeAt(c) === 32) {
        c++;
        continue;
      }
      const start = c;
      let chars = '';
      let inks = '';
      while (c < grid.cols && line.charCodeAt(c) !== 32) {
        chars += line[c];
        inks += grid.paletteCodes[off + c].toString(16);
        c++;
      }
      segs.push([start, chars, inks]);
    }
    if (segs.length > 0) rows.push([r, segs]);
  }
  return {
    w: grid.cols,
    h: grid.rows,
    r: rows,
    core: grid.core,
    eyes: grid.eyes,
  };
}

function poseForIdle(p: number): LatticePose {
  const a = p * Math.PI * 2;
  return {
    phase: p,
    wingFlap: Math.sin(a),
    wingFlare: 0,
    jawBite: Math.sin(a * 2) * 0.32,
    haloSpin: a,
    corePulse: Math.sin(a) * 0.5 + 0.5,
    cablePhase: a,
    chargeGlow: 0.15,
    tremble: 0,
  };
}

function poseForWindup(p: number): LatticePose {
  const a = p * Math.PI * 2;
  return {
    phase: p,
    wingFlap: Math.sin(a * 3) * 0.85,
    wingFlare: 0.55 + p * 0.45,
    jawBite: Math.sin(a * 4) * 0.95,
    haloSpin: a * 2.5,
    corePulse: 0.75 + Math.sin(a * 4) * 0.25,
    cablePhase: a * 2,
    chargeGlow: 0.55 + p * 0.45,
    tremble: 0.4 + p * 0.6,
  };
}

function poseForAttack(p: number): LatticePose {
  const a = p * Math.PI * 2;
  return {
    phase: p,
    wingFlap: Math.sin(a * 2) * 1.0,
    wingFlare: 0.95,
    jawBite: Math.sin(a * 5) * 1.0,
    haloSpin: a * 3,
    corePulse: 0.95,
    cablePhase: a * 2.5,
    chargeGlow: 0.9,
    tremble: 0.5,
  };
}

export function buildAllLatticeBanks(): LatticeBanks {
  const bake = (n: number, fn: (p: number) => LatticePose): CompactLatticeFrame[] => {
    const out: CompactLatticeFrame[] = [];
    for (let i = 0; i < n; i++) {
      out.push(compactFrame(renderLatticeFrame(fn(i / n))));
    }
    return out;
  };
  return {
    idle: bake(20, poseForIdle),
    windup: bake(14, poseForWindup),
    attack: bake(14, poseForAttack),
  };
}

/** Generates the pure 7-bit ASCII 48-frame animation sheet (`FRAME 0`..`FRAME 47`) */
export function generateLatticeOverseerTxt48(frameCount = 48): string {
  const parts: string[] = [];
  for (let f = 0; f < frameCount; f++) {
    let pose: LatticePose;
    if (f < 24) pose = poseForIdle(f / 24);
    else if (f < 36) pose = poseForWindup((f - 24) / 12);
    else pose = poseForAttack((f - 36) / Math.max(1, frameCount - 36));
    const grid = renderLatticeFrame(pose);
    parts.push(`FRAME ${f}\n` + grid.lines.join('\n'));
  }
  return parts.join('\n\n') + '\n';
}

function escapeHtmlText(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function safeJsonForScriptTag(obj: unknown): string {
  return JSON.stringify(obj).replace(/<\//g, '<\\/');
}

/**
 * Generates the standalone playable `Lattice_Overseer.html` ("Apiary of Ash — Wax Cathedral of Stored LE"):
 * - Evolved ultra-detailed pure-ASCII visual (48 baked frames across idle/windup/attack, instant load)
 * - 3 LIVE player-tracking sculpted ASCII eyes inside the obsidian ocular chamber
 * - Keeps the EXACT original emoji/icon projectiles (`🔶💠👁️🔺🟡⚡✨🔸🔻🔲`) with fiery-golden filter
 * - Keeps ALL 6 original attacks (`grid_lock`, `horizon_slash`, `diagonal_cross`, `prison_box`,
 *   `laser_beam`, `orbital_strike`) with 100% EXACT vector/trajectory-matched telegraphs!
 */
export function generateLatticeOverseerBossHtml(): string {
  const banks = buildAllLatticeBanks();
  const payload = safeJsonForScriptTag({
    cols: LATTICE_COLS,
    rows: LATTICE_ROWS,
    inks: LATTICE_INKS,
    banks,
    monoW: MONO_WIDTH_RATIO,
    monoH: MONO_LINE_HEIGHT_RATIO,
  });

  const title = escapeHtmlText('Apiary of Ash — Wax Cathedral of Stored LE');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 50% 42%, #180905 0%, #090508 55%, #040306 100%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f5f1e8;
      user-select: none;
    }

    #telegraph-canvas {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      z-index: 35;
      pointer-events: none;
    }

    #boss-canvas {
      position: fixed;
      left: 50%;
      top: 38%;
      transform: translate(-50%, -50%);
      z-index: 12;
      pointer-events: auto;
      background: transparent;
      will-change: transform, left, top;
      filter: drop-shadow(0 0 14px rgba(255, 196, 0, 0.32)) drop-shadow(0 0 6px rgba(255, 32, 32, 0.55));
    }

    .overlay {
      position: fixed;
      inset: 0;
      z-index: 20;
      background: radial-gradient(circle at center, transparent 40%, rgba(5, 4, 8, 0.90) 100%);
      pointer-events: none;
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
      --hud-accent-rgb: 255, 176, 32;
      position: fixed;
      left: 50%;
      bottom: clamp(64px, 12vh, 124px);
      transform: translateX(-50%);
      width: min(88vw, 860px);
      text-align: center;
      pointer-events: none;
      z-index: 52;
      transition: opacity 0.65s ease;
    }

    #narrative {
      display: inline-block;
      max-width: 100%;
      margin: 0 auto;
      padding: 0 8px;
      font-size: clamp(0.88rem, min(1.8vw, 3.0vh), 1.28rem);
      line-height: 1.46;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: #f5f1e8;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 16px rgba(255, 176, 32, 0.45);
      transition: opacity 0.6s ease, color 0.35s ease;
    }
    #narrative[data-tone="danger"] { color: #fee2e2; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 18px rgba(248, 113, 113, 0.65); }
    #narrative[data-tone="warn"] { color: #fef3c7; }
    #narrative[data-tone="muted"] { color: #cbd5e1; }

    #timer-container {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 50;
      pointer-events: none;
    }

    #progress-bar-bg {
      width: min(400px, 84vw);
      height: 10px;
      background: rgba(50, 0, 0, 0.82);
      border: 1px solid #ffff00;
      border-radius: 999px;
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #ff0000, #ffff00, #ffffff);
      box-shadow: 0 0 10px #ffff00;
      transition: width 0.2s linear;
    }

    /* Invisible DOM marker hook so Purgatory WPBossAudio telegraph SFX still detects every telegraph */
    .ws-telegraph-hook {
      position: fixed;
      pointer-events: none;
      opacity: 0;
      width: 4px;
      height: 4px;
      z-index: 1;
    }
  </style>
</head>
<body>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="telegraph-canvas"></canvas>
  <div class="overlay"></div>

  <div id="narrative-container">
    <div id="narrative">&quot;Behold my cathedral of warm wax and stolen sun.&quot;</div>
  </div>
  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <script id="lattice-data" type="application/json">${payload}</script>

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
    /* Shared WPBossTime clock with setPaused support */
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
      const DATA = JSON.parse(document.getElementById('lattice-data').textContent);
      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const teleCanvas = document.getElementById('telegraph-canvas');
      const teleCtx = teleCanvas.getContext('2d');
      const narrEl = document.getElementById('narrative');
      const progBar = document.getElementById('progress-bar-fill');

      // --- 1. EXACT ORIGINAL EMOJI/ICON GLYPH CACHE (DO NOT REPLACE!) ---
      const monsterEmojis = ['🔶', '💠', '👁️', '🔺', '🟡', '⚡', '✨', '🔸', '🔻', '🔲'];
      const emojiCache = [];
      (function preRenderEmojis() {
        const size = 128;
        for (let i = 0; i < monsterEmojis.length; i++) {
          const emoji = monsterEmojis[i];
          const off = document.createElement('canvas');
          off.width = size;
          off.height = size;
          const octx = off.getContext('2d');
          octx.font = (size * 0.7) + 'px serif';
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          octx.filter = 'sepia(100%) hue-rotate(330deg) saturate(500%) contrast(150%) brightness(1.3) drop-shadow(0 0 8px rgba(255, 0, 0, 0.8))';
          octx.fillText(emoji, size / 2, size / 2);
          octx.filter = 'none';
          octx.fillStyle = 'rgba(255, 255, 0, 0.2)';
          octx.fillRect(size / 2 - 2, 0, 4, size);
          octx.fillRect(0, size / 2 - 2, size, 4);
          emojiCache.push(off.toDataURL());
        }
      })();

      // --- 2. EVOLVED BAKED ASCII BOSS CANVAS + LIVE TRACKING EYES ---
      const COLS = DATA.cols;
      const ROWS = DATA.rows;
      const INKS = DATA.inks;
      const CELL_W = 5.2;
      const CELL_H = 9.2;
      const BASE_W = Math.ceil(COLS * CELL_W);
      const BASE_H = Math.ceil(ROWS * CELL_H);
      canvas.width = BASE_W;
      canvas.height = BASE_H;

      let width = window.innerWidth;
      let height = window.innerHeight;
      let bossX = width * 0.5;
      let bossY = height * 0.36;
      let mouseX = width * 0.5;
      let mouseY = height * 0.68;
      let visualTime = 0;

      const layout = { dispW: BASE_W, dispH: BASE_H, arenaScale: 1 };

      function resize() {
        width = window.innerWidth;
        height = window.innerHeight;
        teleCanvas.width = width;
        teleCanvas.height = height;
        const maxW = width * 0.62;
        const maxH = height * 0.66;
        const sc = Math.min(maxW / BASE_W, maxH / BASE_H, 0.96);
        layout.dispW = Math.round(BASE_W * sc);
        layout.dispH = Math.round(BASE_H * sc);
        layout.arenaScale = Math.max(0.65, Math.min(1.25, Math.min(width, height) / 860));
        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
      }
      window.addEventListener('resize', resize);
      resize();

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

      // Lazy cached frame renderer (batched by 16 inks)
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
              while (runEnd < chars.length && (parseInt(inks[runEnd], 16) & 15) === inkCode) runEnd++;
              buckets[inkCode].push([(startCol + runStart) * CELL_W, y, chars.slice(runStart, runEnd)]);
              runStart = runEnd;
            }
          }
        }

        for (let k = 0; k < 16; k++) {
          const runs = buckets[k];
          if (runs.length === 0) continue;
          octx.fillStyle = INKS[k];
          for (let i = 0; i < runs.length; i++) octx.fillText(runs[i][2], runs[i][0], runs[i][1]);
        }

        const entry = { canvas: off, frame: frame };
        renderedCache[key] = entry;
        return entry;
      }
      getFrameCanvas('idle', 0);

      // --- 3. EXACT ORIGINAL 15 LORE PHASES & 6 ATTACK PATTERNS ---
      const phases = [
        { time: 0,   text: '"Peasants kneel before my glowing amber cells."',      pattern: 'grid_lock',      cooldown: 2.0, speed: 1.0, count: 0 },
        { time: 30,  text: '"We hoard the stray noon lest winter starve us."',     pattern: 'horizon_slash',  cooldown: 2.5, speed: 1.5, count: 1 },
        { time: 60,  text: '"Thou bringest cold iron into our quiet arch."',       pattern: 'diagonal_cross', cooldown: 3.0, speed: 1.5, count: 1 },
        { time: 90,  text: '"Taste not our honey, O stray—it burneth."',           pattern: 'prison_box',     cooldown: 3.0, speed: 1.2, count: 1 },
        { time: 120, text: '"Every hum keepeth the dark one breath away."',        pattern: 'grid_lock',      cooldown: 1.5, speed: 1.5, count: 0 },
        { time: 150, text: '"Swarm, my children! Guard the golden wax!"',          pattern: 'laser_beam',     cooldown: 1.5, speed: 2.0, count: 2 },
        { time: 180, text: '"Khh! Thou crackest the outer lattice!"',              pattern: 'horizon_slash',  cooldown: 2.0, speed: 2.0, count: 2 },
        { time: 210, text: '"Tch—stay thy hand from our stored light!"',           pattern: 'diagonal_cross', cooldown: 2.5, speed: 2.0, count: 1 },
        { time: 240, text: '"Hngh—our amber bleedeth upon the stone!"',            pattern: 'orbital_strike', cooldown: 2.5, speed: 1.5, count: 2 },
        { time: 270, text: '"Darest thou shatter a desperate vessel?"',            pattern: 'horizon_slash',  cooldown: 1.5, speed: 2.5, count: 3 },
        { time: 300, text: '"Agh! Sparks eat through the sacred comb!"',           pattern: 'laser_beam',     cooldown: 0.8, speed: 3.0, count: 3 },
        { time: 330, text: '"Hrk… our chorus loseth its true note…"',              pattern: 'prison_box',     cooldown: 2.0, speed: 2.5, count: 1 },
        { time: 360, text: '"We stored it only for the long cold…"',               pattern: 'orbital_strike', cooldown: 1.0, speed: 3.5, count: 4 },
        { time: 390, text: '"Drip… drip… warm wax turneth grey…"',                 pattern: 'diagonal_cross', cooldown: 1.5, speed: 3.0, count: 2 },
        { time: 420, text: '"Alas… the arch lieth bare to night…"',                pattern: 'grid_lock',      cooldown: 0.8, speed: 3.0, count: 0 }
      ];

      let gameTime = 0;
      let timelineStarted = false;
      let currentPhase = null;
      let isBossDead = false;
      let prePhaseActive = true;

      let bossState = 'idle'; // idle | winding_up | attacking
      let windUpTimer = 0;
      let attackAnimTimer = 0;
      let pendingAttack = null;
      let animBank = 'idle';
      let animIdx = 0;

      const mimics = [];
      const activeTelegraphs = [];
      const scheduledSpawns = [];
      let nextAttackTime = 0;
      let lastPatternName = 'none';
      let lastTrajectoryLog = null;

      function setNarrative(txt, tone) {
        if (!narrEl) return;
        narrEl.innerText = txt;
        if (tone) narrEl.dataset.tone = tone;
        else narrEl.removeAttribute('data-tone');
      }

      function getCurrentEntry() {
        return getFrameCanvas(animBank, Math.floor(animIdx));
      }

      let currentBobY = 0;

      function getCoreWorldPos() {
        const entry = getCurrentEntry();
        const cNorm = entry && entry.frame ? entry.frame.core : [0.5, 0.45];
        return {
          x: bossX + (cNorm[0] - 0.5) * layout.dispW,
          y: bossY + currentBobY + (cNorm[1] - 0.5) * layout.dispH
        };
      }

      // Emit a lightweight DOM hook so Purgatory WPBossAudio telegraph SFX triggers cleanly
      function emitAudioTelegraphHook(x, wide) {
        const el = document.createElement('div');
        el.className = 'ws-telegraph-hook telegraph-line';
        el.dataset.wsTelegraph = 'true';
        el.style.left = Math.round(x) + 'px';
        el.style.width = wide ? '420px' : '140px';
        document.body.appendChild(el);
        return el;
      }

      function addTimedTelegraph(spec) {
        spec.elapsed = 0;
        spec.hookEl = emitAudioTelegraphHook(spec.hookX != null ? spec.hookX : width * 0.5, Boolean(spec.wide));
        activeTelegraphs.push(spec);
      }

      function scheduleSpawn(delaySec, fn) {
        scheduledSpawns.push({ remaining: delaySec, fn: fn });
      }

      function clearTelegraphsAndSchedules() {
        for (let i = 0; i < activeTelegraphs.length; i++) {
          if (activeTelegraphs[i].hookEl && activeTelegraphs[i].hookEl.isConnected) {
            activeTelegraphs[i].hookEl.remove();
          }
        }
        activeTelegraphs.length = 0;
        scheduledSpawns.length = 0;
        teleCtx.clearRect(0, 0, width, height);
      }

      function spawnMinion(ox, oy, pattern, vx, vy, life, tx, ty) {
        const img = document.createElement('img');
        img.src = emojiCache[Math.floor(Math.random() * emojiCache.length)];
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');

        const scale = 0.34 + Math.random() * 0.14;
        const size = 128 * scale;
        const zIndex = 1000 + Math.floor(Math.random() * 100);

        const data = {
          el: img,
          x: ox, y: oy,
          vx: vx, vy: vy,
          w: size, h: size,
          scale: scale,
          life: life,
          pattern: pattern,
          targetX: tx || 0,
          targetY: ty || 0
        };

        img.style.cssText = 'position:fixed; pointer-events:auto; width:' + size + 'px; height:' + size + 'px; z-index:' + zIndex + '; opacity:1; will-change:transform;';
        img.style.transform = 'translate3d(' + (ox - size / 2).toFixed(1) + 'px,' + (oy - size / 2).toFixed(1) + 'px,0)';
        document.body.appendChild(img);
        mimics.push(data);
        return data;
      }

      /**
       * EXACT VECTOR / TRAJECTORY-MATCHED ATTACK EXECUTOR
       * Every telegraph stores the exact geometry (origin, angle, vectors, spawn points)
       * and the spawned emoji projectiles consume that EXACT same geometry (0px deviation!).
       */
      function executeAttackSpawn(activePhase) {
        const pat = activePhase.pattern;
        const spd = activePhase.speed;
        const cnt = activePhase.count;
        const player = getPlayerPos();
        const targetX = player.x;
        const targetY = player.y;
        lastPatternName = pat;
        attackAnimTimer = 0.75;

        if (pat === 'diagonal_cross') {
          // EXACT FIX: Both diagonals pivot squarely through (targetX, targetY) at exact +45deg and -45deg!
          const halfSpan = Math.hypot(width, height) * 0.85;
          const step = 80;
          const angles = [Math.PI / 4, -Math.PI / 4];
          const spawnPlan = [];
          for (let aIdx = 0; aIdx < angles.length; aIdx++) {
            const ang = angles[aIdx];
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            for (let d = -halfSpan; d <= halfSpan; d += step) {
              if (Math.abs(d) < 80) continue; // Exact center gap
              const sx = targetX + ca * d;
              const sy = targetY + sa * d;
              if (sx < -120 || sx > width + 120 || sy < -120 || sy > height + 120) continue;
              const toCenterAng = Math.atan2(targetY - sy, targetX - sx);
              spawnPlan.push({
                x: sx, y: sy,
                vx: Math.cos(toCenterAng) * spd * 2.5,
                vy: Math.sin(toCenterAng) * spd * 2.5
              });
            }
          }
          lastTrajectoryLog = { pattern: pat, cx: targetX, cy: targetY, angles: angles, plannedSpawns: spawnPlan.length };

          addTimedTelegraph({
            kind: 'diagonal_cross',
            duration: 0.8,
            cx: targetX, cy: targetY,
            halfSpan: halfSpan,
            gap: 80,
            angles: angles,
            spawnPlan: spawnPlan,
            hookX: targetX,
            wide: true,
            onFire: function () {
              for (let i = 0; i < spawnPlan.length; i++) {
                const sp = spawnPlan[i];
                spawnMinion(sp.x, sp.y, 'implode_linear', sp.vx, sp.vy, 999, targetX, targetY);
              }
            }
          });
        } else if (pat === 'horizon_slash') {
          // EXACT VECTOR MATCH: Full-width corridor centered at exact y = targetY with inward arrows from both edges
          const waveCount = cnt * 3 + 1;
          lastTrajectoryLog = { pattern: pat, y: targetY, waves: waveCount, vxLeft: spd * 3.5, vxRight: -spd * 3.5 };
          addTimedTelegraph({
            kind: 'horizon_slash',
            duration: 0.8,
            y: targetY,
            laneHeight: 54,
            hookX: width * 0.5,
            wide: true,
            onFire: function () {
              for (let i = 0; i < waveCount; i++) {
                scheduleSpawn(i * 0.25, function () {
                  if (isBossDead) return;
                  spawnMinion(-60, targetY, 'linear', spd * 3.5, 0, 420);
                  spawnMinion(width + 60, targetY, 'linear', -spd * 3.5, 0, 420);
                });
              }
            }
          });
        } else if (pat === 'grid_lock') {
          // EXACT NODE MATCH: Horizontal y = targetY & vertical x = targetX lanes with exact 60px spawn reticles!
          const nodes = [];
          for (let x = 0; x < width; x += 60) nodes.push({ x: x, y: targetY });
          for (let y = 0; y < height; y += 60) {
            if (Math.abs(y - targetY) > 10) nodes.push({ x: targetX, y: y });
          }
          lastTrajectoryLog = { pattern: pat, x: targetX, y: targetY, plannedSpawns: nodes.length };

          addTimedTelegraph({
            kind: 'grid_lock',
            duration: 0.8,
            x: targetX, y: targetY,
            laneWidth: 52,
            nodes: nodes,
            hookX: targetX,
            wide: true,
            onFire: function () {
              for (let i = 0; i < nodes.length; i++) {
                spawnMinion(nodes[i].x, nodes[i].y, 'static', 0, 0, 80 + Math.random() * 20);
              }
            }
          });
        } else if (pat === 'orbital_strike') {
          // EXACT CIRCUMFERENCE & RADIAL IMPLOSION MATCH!
          const centers = [{ x: targetX, y: targetY }];
          for (let i = 0; i < cnt; i++) {
            centers.push({
              x: Math.max(120, Math.min(width - 120, targetX + (Math.random() - 0.5) * 560)),
              y: Math.max(120, Math.min(height - 120, targetY + (Math.random() - 0.5) * 440))
            });
          }
          const r = 200;
          const projCount = 16 + cnt * 4;
          lastTrajectoryLog = { pattern: pat, centers: centers, radius: r, projCount: projCount };

          for (let cIdx = 0; cIdx < centers.length; cIdx++) {
            (function (c) {
              const rays = [];
              for (let i = 0; i < projCount; i++) {
                const angle = (i / projCount) * Math.PI * 2;
                const sx = c.x + Math.cos(angle) * r;
                const sy = c.y + Math.sin(angle) * r;
                rays.push({
                  x: sx, y: sy,
                  vx: -Math.cos(angle) * spd * 3,
                  vy: -Math.sin(angle) * spd * 3
                });
              }
              addTimedTelegraph({
                kind: 'orbital_strike',
                duration: 1.0,
                cx: c.x, cy: c.y,
                radius: r,
                rays: rays,
                hookX: c.x,
                wide: false,
                onFire: function () {
                  for (let i = 0; i < rays.length; i++) {
                    const ray = rays[i];
                    spawnMinion(ray.x, ray.y, 'implode_linear', ray.vx, ray.vy, 999, c.x, c.y);
                  }
                }
              });
            })(centers[cIdx]);
          }
        } else if (pat === 'laser_beam') {
          // EXACT FIX: Lock origin at boss's EXACT core coordinates AND spawn all 8 stream emojis from that EXACT locked origin & angle!
          const origin = getCoreWorldPos();
          const ox = origin.x;
          const oy = origin.y;
          const baseAng = Math.atan2(targetY - oy, targetX - ox);
          const beamLen = Math.hypot(width, height) * 1.25;
          const beams = [];
          for (let i = 0; i <= cnt; i++) {
            const angOffset = i === 0 ? 0 : (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.4;
            const ang = baseAng + angOffset;
            beams.push({ ox: ox, oy: oy, angle: ang, vx: Math.cos(ang) * spd * 8, vy: Math.sin(ang) * spd * 8 });
          }
          lastTrajectoryLog = { pattern: pat, ox: Math.round(ox), oy: Math.round(oy), beams: beams.map(function (b) { return Number(b.angle.toFixed(4)); }) };

          addTimedTelegraph({
            kind: 'laser_beam',
            duration: 0.8,
            ox: ox, oy: oy,
            beamLen: beamLen,
            beamWidth: 46,
            beams: beams,
            hookX: ox,
            wide: true,
            onFire: function () {
              for (let bIdx = 0; bIdx < beams.length; bIdx++) {
                (function (b) {
                  for (let j = 0; j < 8; j++) {
                    scheduleSpawn(j * 0.06, function () {
                      if (isBossDead) return;
                      spawnMinion(b.ox, b.oy, 'linear', b.vx, b.vy, 200);
                    });
                  }
                })(beams[bIdx]);
              }
            }
          });
        } else if (pat === 'prison_box') {
          // EXACT BOX PERIMETER & ORTHOGONAL COLLAPSE VECTOR MATCH!
          const size = 300 + cnt * 50;
          const half = size / 2;
          const step = 40;
          const walls = [];
          for (let x = targetX - half; x <= targetX + half; x += step) {
            walls.push({ x: x, y: targetY - half, vx: 0, vy: spd * 2, tx: x, ty: targetY });
            walls.push({ x: x, y: targetY + half, vx: 0, vy: -spd * 2, tx: x, ty: targetY });
          }
          for (let y = targetY - half + step; y < targetY + half; y += step) {
            walls.push({ x: targetX - half, y: y, vx: spd * 2, vy: 0, tx: targetX, ty: y });
            walls.push({ x: targetX + half, y: y, vx: -spd * 2, vy: 0, tx: targetX, ty: y });
          }
          lastTrajectoryLog = { pattern: pat, cx: targetX, cy: targetY, size: size, plannedSpawns: walls.length };

          addTimedTelegraph({
            kind: 'prison_box',
            duration: 1.0,
            cx: targetX, cy: targetY,
            size: size,
            walls: walls,
            hookX: targetX,
            wide: true,
            onFire: function () {
              for (let i = 0; i < walls.length; i++) {
                const w = walls[i];
                spawnMinion(w.x, w.y, 'implode_linear', w.vx, w.vy, 999, w.tx, w.ty);
              }
            }
          });
        }
      }

      function drawArrowChevron(c, x, y, ang, sz, color) {
        c.save();
        c.translate(x, y);
        c.rotate(ang);
        c.strokeStyle = color;
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(-sz, -sz * 0.65);
        c.lineTo(0, 0);
        c.lineTo(-sz, sz * 0.65);
        c.stroke();
        c.restore();
      }

      function renderTelegraphs(dt) {
        teleCtx.clearRect(0, 0, width, height);

        // Process scheduled staggered spawns (e.g., laser_beam stream & horizon_slash waves)
        for (let i = scheduledSpawns.length - 1; i >= 0; i--) {
          scheduledSpawns[i].remaining -= dt;
          if (scheduledSpawns[i].remaining <= 0) {
            const fn = scheduledSpawns[i].fn;
            scheduledSpawns.splice(i, 1);
            fn();
          }
        }

        // Render & advance active exact-vector telegraphs
        for (let i = activeTelegraphs.length - 1; i >= 0; i--) {
          const t = activeTelegraphs[i];
          t.elapsed += dt;
          const p = Math.max(0, Math.min(1, t.elapsed / t.duration));
          const flash = p > 0.85 ? 1 : (0.35 + p * 0.55);
          const strokeMain = p > 0.86 ? 'rgba(255,255,255,0.98)' : 'rgba(255, 52, 32, ' + (0.55 + p * 0.45).toFixed(3) + ')';
          const strokeGold = p > 0.86 ? 'rgba(255,255,255,0.95)' : 'rgba(255, 220, 40, ' + (0.45 + p * 0.50).toFixed(3) + ')';
          const fillLane = p > 0.86 ? 'rgba(255,255,255,0.34)' : 'rgba(255, 36, 20, ' + (0.08 + p * 0.16).toFixed(3) + ')';

          teleCtx.save();
          if (t.kind === 'diagonal_cross') {
            for (let aIdx = 0; aIdx < t.angles.length; aIdx++) {
              const ang = t.angles[aIdx];
              const ca = Math.cos(ang), sa = Math.sin(ang);
              // Exact corridor lane passing straight through (t.cx, t.cy)
              teleCtx.save();
              teleCtx.translate(t.cx, t.cy);
              teleCtx.rotate(ang);
              teleCtx.fillStyle = fillLane;
              teleCtx.fillRect(-t.halfSpan, -24, t.halfSpan * 2, 48);
              teleCtx.strokeStyle = strokeMain;
              teleCtx.lineWidth = 2.5;
              teleCtx.beginPath();
              teleCtx.moveTo(-t.halfSpan, -24); teleCtx.lineTo(t.halfSpan, -24);
              teleCtx.moveTo(-t.halfSpan, 24); teleCtx.lineTo(t.halfSpan, 24);
              teleCtx.stroke();
              // Exact center line
              teleCtx.setLineDash([12, 8]);
              teleCtx.strokeStyle = strokeGold;
              teleCtx.lineWidth = 2;
              teleCtx.beginPath();
              teleCtx.moveTo(-t.halfSpan, 0); teleCtx.lineTo(-t.gap, 0);
              teleCtx.moveTo(t.gap, 0); teleCtx.lineTo(t.halfSpan, 0);
              teleCtx.stroke();
              teleCtx.setLineDash([]);
              teleCtx.restore();

              // Animated inward trajectory chevrons pointing straight into (t.cx, t.cy)
              for (let sgn = -1; sgn <= 1; sgn += 2) {
                for (let stepIdx = 1; stepIdx <= 4; stepIdx++) {
                  const d = t.gap + stepIdx * 110 - ((p * 110) % 110);
                  const ax = t.cx + ca * d * sgn;
                  const ay = t.cy + sa * d * sgn;
                  const inAng = Math.atan2(t.cy - ay, t.cx - ax);
                  drawArrowChevron(teleCtx, ax, ay, inAng, 10, strokeGold);
                }
              }
            }
            // Exact center safe-gap reticle
            teleCtx.strokeStyle = strokeGold;
            teleCtx.lineWidth = 2;
            teleCtx.beginPath();
            teleCtx.arc(t.cx, t.cy, t.gap * (1 - p * 0.25), 0, Math.PI * 2);
            teleCtx.stroke();
          } else if (t.kind === 'horizon_slash') {
            const halfH = t.laneHeight * 0.5;
            teleCtx.fillStyle = fillLane;
            teleCtx.fillRect(0, t.y - halfH, width, t.laneHeight);
            teleCtx.strokeStyle = strokeMain;
            teleCtx.lineWidth = 2.5;
            teleCtx.beginPath();
            teleCtx.moveTo(0, t.y - halfH); teleCtx.lineTo(width, t.y - halfH);
            teleCtx.moveTo(0, t.y + halfH); teleCtx.lineTo(width, t.y + halfH);
            teleCtx.stroke();
            teleCtx.setLineDash([14, 10]);
            teleCtx.strokeStyle = strokeGold;
            teleCtx.beginPath();
            teleCtx.moveTo(0, t.y); teleCtx.lineTo(width, t.y);
            teleCtx.stroke();
            teleCtx.setLineDash([]);
            // Opposing inward trajectory arrows from left edge & right edge
            const shift = (p * 120) % 120;
            for (let x = shift; x < width * 0.46; x += 120) {
              drawArrowChevron(teleCtx, x, t.y, 0, 11, strokeGold);
              drawArrowChevron(teleCtx, width - x, t.y, Math.PI, 11, strokeGold);
            }
          } else if (t.kind === 'grid_lock') {
            const halfW = t.laneWidth * 0.5;
            teleCtx.fillStyle = fillLane;
            teleCtx.fillRect(0, t.y - halfW, width, t.laneWidth);
            teleCtx.fillRect(t.x - halfW, 0, t.laneWidth, height);
            teleCtx.strokeStyle = strokeMain;
            teleCtx.lineWidth = 2;
            teleCtx.strokeRect(-2, t.y - halfW, width + 4, t.laneWidth);
            teleCtx.strokeRect(t.x - halfW, -2, t.laneWidth, height + 4);
            // Exact 60px spawn node markers along both lines!
            teleCtx.strokeStyle = strokeGold;
            teleCtx.lineWidth = 1.8;
            const nodeR = 14 * (1.3 - p * 0.45);
            for (let n = 0; n < t.nodes.length; n++) {
              const nd = t.nodes[n];
              teleCtx.beginPath();
              teleCtx.arc(nd.x, nd.y, nodeR, 0, Math.PI * 2);
              teleCtx.stroke();
            }
          } else if (t.kind === 'orbital_strike') {
            // Exact radius-200 lock circumference + contracting countdown ring + inward rays!
            teleCtx.fillStyle = 'rgba(255, 36, 20, ' + (0.05 + p * 0.14).toFixed(3) + ')';
            teleCtx.beginPath();
            teleCtx.arc(t.cx, t.cy, t.radius, 0, Math.PI * 2);
            teleCtx.fill();

            teleCtx.strokeStyle = strokeMain;
            teleCtx.lineWidth = 3;
            teleCtx.beginPath();
            teleCtx.arc(t.cx, t.cy, t.radius, 0, Math.PI * 2);
            teleCtx.stroke();

            // Contracting timing ring (1.45r -> 1.0r exact lock!)
            teleCtx.strokeStyle = strokeGold;
            teleCtx.lineWidth = 2;
            teleCtx.setLineDash([8, 6]);
            teleCtx.beginPath();
            teleCtx.arc(t.cx, t.cy, t.radius * (1.45 - 0.45 * p), 0, Math.PI * 2);
            teleCtx.stroke();
            teleCtx.setLineDash([]);

            // Exact inward trajectory rays from each circumference spawn point to (t.cx, t.cy)
            teleCtx.strokeStyle = 'rgba(255, 210, 60, ' + (0.28 + p * 0.45).toFixed(3) + ')';
            teleCtx.lineWidth = 1.4;
            for (let rIdx = 0; rIdx < t.rays.length; rIdx++) {
              const ray = t.rays[rIdx];
              teleCtx.beginPath();
              teleCtx.moveTo(ray.x, ray.y);
              teleCtx.lineTo(t.cx + (ray.x - t.cx) * 0.35, t.cy + (ray.y - t.cy) * 0.35);
              teleCtx.stroke();
              teleCtx.fillStyle = strokeGold;
              teleCtx.beginPath();
              teleCtx.arc(ray.x, ray.y, 4, 0, Math.PI * 2);
              teleCtx.fill();
            }
          } else if (t.kind === 'laser_beam') {
            // Exact beam corridor from locked core origin (t.ox, t.oy) along exact angle b.angle!
            const halfB = t.beamWidth * 0.5;
            for (let bIdx = 0; bIdx < t.beams.length; bIdx++) {
              const b = t.beams[bIdx];
              teleCtx.save();
              teleCtx.translate(b.ox, b.oy);
              teleCtx.rotate(b.angle);
              teleCtx.fillStyle = fillLane;
              teleCtx.fillRect(0, -halfB, t.beamLen, t.beamWidth);
              teleCtx.strokeStyle = strokeMain;
              teleCtx.lineWidth = 2.5;
              teleCtx.beginPath();
              teleCtx.moveTo(0, -halfB); teleCtx.lineTo(t.beamLen, -halfB);
              teleCtx.moveTo(0, halfB); teleCtx.lineTo(t.beamLen, halfB);
              teleCtx.stroke();
              // Central lock-on beam axis narrowing to firing flash
              teleCtx.strokeStyle = strokeGold;
              teleCtx.lineWidth = Math.max(2, (1 - p) * 10 + 2);
              teleCtx.beginPath();
              teleCtx.moveTo(0, 0); teleCtx.lineTo(t.beamLen, 0);
              teleCtx.stroke();
              // Forward trajectory chevrons along exact firing vector
              const shift = (p * 130) % 130;
              for (let dist = 70 + shift; dist < t.beamLen; dist += 130) {
                drawArrowChevron(teleCtx, dist, 0, 0, 10, strokeGold);
              }
              teleCtx.restore();
            }
            // Glowing origin lock circle right on boss core
            teleCtx.strokeStyle = strokeGold;
            teleCtx.lineWidth = 3;
            teleCtx.beginPath();
            teleCtx.arc(t.ox, t.oy, 24 * (1.2 - p * 0.4), 0, Math.PI * 2);
            teleCtx.stroke();
          } else if (t.kind === 'prison_box') {
            const half = t.size * 0.5;
            teleCtx.fillStyle = 'rgba(255, 220, 0, ' + (0.05 + p * 0.12).toFixed(3) + ')';
            teleCtx.fillRect(t.cx - half, t.cy - half, t.size, t.size);
            teleCtx.strokeStyle = strokeGold;
            teleCtx.lineWidth = 3;
            teleCtx.setLineDash([12, 8]);
            teleCtx.strokeRect(t.cx - half, t.cy - half, t.size, t.size);
            teleCtx.setLineDash([]);
            // Shrinking inner collapse preview box + inward orthogonal arrows matching exact emoji travel!
            const shrink = half * (1 - p * 0.25);
            teleCtx.strokeStyle = strokeMain;
            teleCtx.lineWidth = 2;
            teleCtx.strokeRect(t.cx - shrink, t.cy - shrink, shrink * 2, shrink * 2);
            for (let k = -2; k <= 2; k++) {
              const off = k * (t.size * 0.18);
              drawArrowChevron(teleCtx, t.cx + off, t.cy - half + 20, Math.PI * 0.5, 9, strokeGold);
              drawArrowChevron(teleCtx, t.cx + off, t.cy + half - 20, -Math.PI * 0.5, 9, strokeGold);
              drawArrowChevron(teleCtx, t.cx - half + 20, t.cy + off, 0, 9, strokeGold);
              drawArrowChevron(teleCtx, t.cx + half - 20, t.cy + off, Math.PI, 9, strokeGold);
            }
          }
          teleCtx.restore();

          if (t.elapsed >= t.duration) {
            if (t.hookEl && t.hookEl.isConnected) t.hookEl.remove();
            const fireFn = t.onFire;
            activeTelegraphs.splice(i, 1);
            if (!isBossDead && fireFn) fireFn();
          }
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        for (let i = 0; i < mimics.length; i++) {
          if (mimics[i].el && mimics[i].el.isConnected) mimics[i].el.remove();
        }
        mimics.length = 0;
        clearTelegraphsAndSchedules();
        setNarrative('"The comb breaketh… let the light spill free…"', 'muted');
      }

      function resetEncounter() {
        isBossDead = false;
        prePhaseActive = true;
        timelineStarted = false;
        gameTime = 0;
        currentPhase = null;
        bossState = 'idle';
        windUpTimer = 0;
        attackAnimTimer = 0;
        pendingAttack = null;
        animBank = 'idle';
        animIdx = 0;
        nextAttackTime = 0;
        for (let i = mimics.length - 1; i >= 0; i--) {
          if (mimics[i].el && mimics[i].el.isConnected) mimics[i].el.remove();
        }
        mimics.length = 0;
        clearTelegraphsAndSchedules();
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        canvas.style.display = '';
        if (progBar) progBar.style.width = '0%';
        setNarrative('"Behold my cathedral of warm wax and stolen sun."');
      }

      function startTimedPhases() {
        if (!prePhaseActive) return;
        prePhaseActive = false;
        timelineStarted = true;
        nextAttackTime = gameTime + 2.0;
        currentPhase = null;
        setNarrative('"Peasants kneel before my glowing amber cells."');
      }

      const shatterObserver = new MutationObserver(function () {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function updateLogic(dt, step) {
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

        if (progBar) progBar.style.width = Math.min(100, (gameTime / 450) * 100).toFixed(1) + '%';

        if (!prePhaseActive && !isBossDead) {
          let activePhase = phases[0];
          for (let i = 0; i < phases.length; i++) {
            if (gameTime >= phases[i].time) activePhase = phases[i];
          }
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            setNarrative(activePhase.text);
          }
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            bossState = 'winding_up';
            windUpTimer = 0.72;
            pendingAttack = activePhase;
          }
        }

        if (bossState === 'winding_up') {
          windUpTimer -= dt;
          if (windUpTimer <= 0) {
            bossState = 'attacking';
            if (pendingAttack) executeAttackSpawn(pendingAttack);
            nextAttackTime = gameTime + (pendingAttack ? pendingAttack.cooldown : 2.0);
            pendingAttack = null;
          }
        } else if (bossState === 'attacking') {
          attackAnimTimer -= dt;
          if (attackAnimTimer <= 0) bossState = 'idle';
        }

        // Projectile physics (exact original velocities & implode_linear arrival check)
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          if (m.pattern === 'implode_linear') {
            const dx = m.targetX - m.x;
            const dy = m.targetY - m.y;
            const distSq = dx * dx + dy * dy;
            const dot = dx * m.vx + dy * m.vy;
            if (distSq < 100 || dot < 0) m.life = 0;
          }

          m.x += m.vx * step * 0.65;
          m.y += m.vy * step * 0.65;
          m.life -= step;
          m.el.style.transform = 'translate3d(' + (m.x - m.w / 2).toFixed(1) + 'px,' + (m.y - m.h / 2).toFixed(1) + 'px,0)';

          const oob = m.x < -200 || m.x > width + 200 || m.y < -200 || m.y > height + 200;
          if (m.life <= 0 || oob) {
            if (m.el && m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }
      }

      // Draw the 3 LIVE player-tracking sculpted ASCII eyes inside the boss canvas ocular chamber!
      function drawTrackingAsciiEyes(entry, bobY) {
        const eyes = entry && entry.frame ? entry.frame.eyes : [[0.5, 0.48, 0.044], [0.44, 0.44, 0.030], [0.56, 0.44, 0.030]];
        const player = getPlayerPos();
        const eyeCharSet = ' .:-=+*#%@';
        const isAttacking = bossState !== 'idle';

        const corePos = getCoreWorldPos();
        const lookDx = player.x - corePos.x;
        const lookDy = player.y - corePos.y;
        const dist = Math.hypot(lookDx, lookDy) || 1;

        ctx.save();
        ctx.font = 'bold 7px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let eIdx = 0; eIdx < eyes.length; eIdx++) {
          const e = eyes[eIdx];
          const cx = e[0] * BASE_W;
          const cy = e[1] * BASE_H;
          const rad = e[2] * BASE_W;
          const maxLook = rad * 0.42;
          const pX = (lookDx / dist) * Math.min(dist * 0.14, maxLook);
          const pY = (lookDy / dist) * Math.min(dist * 0.14, maxLook);

          // Crisp crimson-gold eye rim
          const stepPx = 5.5;
          for (let dy = -rad; dy <= rad; dy += stepPx) {
            for (let dx = -rad; dx <= rad; dx += stepPx) {
              const dC = Math.hypot(dx, dy);
              if (dC > rad) continue;
              const dP = Math.hypot(dx - pX, dy - pY);
              let colStr = '#2b0505';
              let charIdx = 1;

              if (dP < rad * 0.34) {
                charIdx = 9; // '@' blinding white-hot pupil
                colStr = '#ffffff';
              } else if (dP < rad * 0.78) {
                const t = (dP - rad * 0.34) / (rad * 0.44);
                charIdx = Math.max(2, 8 - Math.floor(t * 6));
                colStr = isAttacking ? (t < 0.45 ? '#ffd000' : '#ff2e2e') : (t < 0.35 ? '#ff9d00' : '#ff1a1a');
              } else if (dC > rad * 0.85) {
                charIdx = 5;
                colStr = '#ff6622';
              } else {
                charIdx = 1;
                colStr = '#3b0909';
              }

              if (isAttacking && Math.random() > 0.88) {
                colStr = '#ffff55';
                charIdx = Math.floor(Math.random() * 10);
              }
              ctx.fillStyle = colStr;
              ctx.fillText(eyeCharSet[charIdx], cx + dx, cy + dy);
            }
          }
        }
        ctx.restore();
      }

      function drawBoss(wpNow) {
        requestAnimationFrame(drawBoss);
        const clk = window.WPBossTime.tick(wpNow);
        if (!canvas.isConnected) return;
        if (clk.paused) return;
        const dt = clk.dt;
        const step = clk.step;
        visualTime += dt;

        updateLogic(dt, step);
        if (isBossDead || canvas.classList.contains('ws-shattered') || canvas.style.display === 'none') {
          if (!isBossDead && canvas.classList.contains('ws-shattered')) cleanseAndHalt();
          return;
        }

        // Advance evolved ASCII animation bank
        const desiredBank = bossState === 'winding_up' ? 'windup' : bossState === 'attacking' ? 'attack' : 'idle';
        if (desiredBank !== animBank) {
          animBank = desiredBank;
          animIdx = 0;
        }
        const bankList = DATA.banks[animBank] || DATA.banks.idle;
        animIdx = (animIdx + (bossState === 'idle' ? 0.28 : 0.46) * step) % bankList.length;

        // Smooth Lissajous Patrol (locks chassis steady during laser_beam charge & firing so beams stay dead-center on core!)
        const isLaserLocked = activeTelegraphs.some(function (t) { return t.kind === 'laser_beam'; }) || lastPatternName === 'laser_beam' && scheduledSpawns.length > 0;
        const patrolRate = isLaserLocked ? 0.0 : 1.0;
        const patrolT = visualTime * 0.40;
        const targetX = width * 0.5 + Math.cos(patrolT * 1.3) * (width * 0.22);
        const targetY = height * 0.34 + Math.sin(patrolT * 0.8) * (height * 0.12);
        const lerpF = (1 - Math.exp(-0.015 * 60 * dt)) * patrolRate;
        bossX += (targetX - bossX) * lerpF;
        bossY += (targetY - bossY) * lerpF;

        const bobY = isLaserLocked ? currentBobY : Math.sin(visualTime * 2.0) * 14;
        currentBobY = bobY;
        const shakeX = bossState === 'winding_up' ? (Math.random() - 0.5) * 10 : 0;
        const shakeY = bossState === 'winding_up' ? (Math.random() - 0.5) * 10 : 0;

        // Render Boss Canvas: seamless elliptical solar-crimson aura + crisp evolved ASCII + 3 live tracking eyes
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        ctx.save();
        ctx.translate(BASE_W * 0.5, BASE_H * 0.44);
        ctx.scale(1.0, BASE_H / BASE_W);
        const auraR = BASE_W * 0.45;
        const aura = ctx.createRadialGradient(0, 0, auraR * 0.08, 0, 0, auraR);
        aura.addColorStop(0, bossState === 'idle' ? 'rgba(255, 190, 0, 0.20)' : 'rgba(255, 64, 16, 0.34)');
        aura.addColorStop(0.55, 'rgba(255, 20, 20, 0.10)');
        aura.addColorStop(1, 'rgba(8, 4, 6, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const entry = getCurrentEntry();
        if (entry && entry.canvas) {
          ctx.drawImage(entry.canvas, 0, 0, BASE_W, BASE_H);
        }
        drawTrackingAsciiEyes(entry, bobY);

        canvas.style.left = (bossX + shakeX).toFixed(1) + 'px';
        canvas.style.top = (bossY + bobY + shakeY).toFixed(1) + 'px';
        canvas.setAttribute('data-ws-bx', String(Math.round(bossX)));
        canvas.setAttribute('data-ws-by', String(Math.round(bossY + bobY)));
        canvas.setAttribute('data-ws-bw', String(Math.round(layout.dispW * 0.72)));
        canvas.setAttribute('data-ws-bh', String(Math.round(layout.dispH * 0.78)));

        renderTelegraphs(dt);
      }

      // Studio Parent Command Bridge (all 6 original attacks + RESET)
      function triggerCommandPattern(pat) {
        if (isBossDead) resetEncounter();
        const preset = phases.find(function (p) { return p.pattern === pat; }) || phases[0];
        clearTelegraphsAndSchedules();
        bossState = 'attacking';
        setNarrative(preset.text, 'warn');
        executeAttackSpawn({ pattern: pat, speed: Math.max(1.5, preset.speed), count: Math.max(1, preset.count), cooldown: preset.cooldown });
      }

      window.addEventListener('message', function (ev) {
        const msg = ev.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'GRID_LOCK') triggerCommandPattern('grid_lock');
        else if (msg.cmd === 'HORIZON_SLASH') triggerCommandPattern('horizon_slash');
        else if (msg.cmd === 'DIAGONAL_CROSS') triggerCommandPattern('diagonal_cross');
        else if (msg.cmd === 'PRISON_BOX') triggerCommandPattern('prison_box');
        else if (msg.cmd === 'LASER_BEAM') triggerCommandPattern('laser_beam');
        else if (msg.cmd === 'ORBITAL_STRIKE') triggerCommandPattern('orbital_strike');
      });

      window.__bossArenaDebug = {
        trigger: function (pat) { triggerCommandPattern(pat); },
        getState: function () {
          return {
            bossState: bossState,
            animBank: animBank,
            animIdx: Math.floor(animIdx),
            bossX: Math.round(bossX),
            bossY: Math.round(bossY),
            dispW: layout.dispW,
            dispH: layout.dispH,
            mimicCount: mimics.length,
            activeTelegraphCount: activeTelegraphs.length,
            scheduledSpawnCount: scheduledSpawns.length,
            emojiCacheCount: emojiCache.length,
            lastPatternName: lastPatternName,
            lastTrajectoryLog: lastTrajectoryLog,
            frameCounts: {
              idle: DATA.banks.idle.length,
              windup: DATA.banks.windup.length,
              attack: DATA.banks.attack.length
            },
            narrative: narrEl ? narrEl.innerText : ''
          };
        }
      };

      window.WPBossLoading.finish();
      requestAnimationFrame(drawBoss);
    })();
  </script>
</body>
</html>
`;
}
