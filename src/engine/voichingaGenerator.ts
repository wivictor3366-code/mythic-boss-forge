import fs from 'node:fs';
import path from 'node:path';
import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';
import { decodePngRgb, type DecodedRgbImage } from './voidSeraphGenerator';

export interface VoichingaSourceAsset {
  width: number;
  height: number;
  /** Cropped elephant bounding box inside source image (normalized 0..1) */
  bbox: { x0: number; y0: number; x1: number; y1: number };
  /** Raw RGB bytes */
  rgb: Uint8Array;
  /** Normalized luminance [0..1] */
  lum: Float32Array;
  /** Royal Dong Son hammered gold chroma [0..1] */
  gold: Float32Array;
  /** Polished ivory tusk / eyebrow / cloud motif chroma [0..1] */
  ivory: Float32Array;
  /** Rose-pink veined inner ear chroma [0..1] */
  rose: Float32Array;
  /** Sobel edge magnitude [0..1] */
  edgeMag: Float32Array;
  /** Sobel edge normal angle (radians) */
  edgeAng: Float32Array;
  /** Anatomical bone part ID (0 = empty/background, 1..14 = rigged elephant parts) */
  partMask: Uint8Array;
}

export interface VoichingaPose {
  /** 0..1 animation progress */
  phase: number;
  /** Vertical body lift/drop (normalized local units, negative = rear up / jump) */
  bodyLift: number;
  /** Horizontal body lunge/recoil offset */
  bodyShiftX: number;
  /** Massive spine pitch around spine pivot (radians, negative = rear up, positive = charge lean forward) */
  torsoPitch: number;
  /** Heavy chest breathing heave (-1..1) */
  breathe: number;
  /** Micro-tremble shudder during stomp apex hold & charge windup (0..1) */
  tremble: number;
  /** Head/crown dome pitch around neck pivot (radians, negative = tilt skyward, positive = lower tusks for gore) */
  headPitch: number;
  /** Head lateral bob/sway during tusk gore cleave */
  headShiftX: number;
  /** Left rose-pink ear flap angle (radians) */
  earLFlap: number;
  /** Right rose-pink ear flap angle (radians) */
  earRFlap: number;
  /** Trunk base swing angle (radians, negative = swing left/up, positive = coil right/down) */
  trunkBaseRot: number;
  /** Trunk mid-to-tip progressive curl/whip bend (radians, negative = curl high up/out, positive = whip right/inward) */
  trunkBend: number;
  /** Trunk S-wave lateral whip oscillation amplitude */
  trunkWaveAmp: number;
  /** Trunk S-wave phase (radians) */
  trunkWavePhase: number;
  /** Trunk length stretch factor during explosive whip cleave (1.0 neutral, up to 1.26 during lash) */
  trunkStretch: number;
  /** All 9 tusks flare/spread rotation (radians) */
  tuskSpread: number;
  /** Left main tusks independent cleave rotation (radians) */
  tuskLCleaveRot: number;
  /** Right main tusks independent cleave rotation (radians) */
  tuskRCleaveRot: number;
  /** 2.5D perspective widening of the 9 tusks during sweeping gore cleave (1.0 neutral -> 1.28 wide) */
  tuskScaleX: number;
  /** Golden tusk rings & ivory spirit glow intensity (0..1) */
  tuskGlow: number;
  /** Raised front-left stomping leg hip rotation (radians) */
  frontLegLRot: number;
  /** Raised front-left stomping leg knee bend (radians) */
  frontLegLKnee: number;
  /** Raised front-left vertical stomp hoist/slam offset */
  frontLegLLift: number;
  /** Planted front-right pillar leg hip rotation (radians) */
  frontLegRRot: number;
  /** Planted front-right pillar leg knee bend (radians) */
  frontLegRKnee: number;
  /** Front-right vertical stomp hoist/slam offset */
  frontLegRLift: number;
  /** Far recessed hind leg hip rotation (radians) */
  hindLegFarRot: number;
  /** Near Dong Son hind leg hip rotation (radians) */
  hindLegNearRot: number;
  /** Near hind leg knee bend (radians) */
  hindLegNearKnee: number;
  /** Tufted tail whip wave phase & amplitude */
  tailWhipPhase: number;
  tailWhipAmp: number;
  /** Seismic stomp impact ground-shatter ASCII VFX intensity (0..1) */
  stompImpact: number;
  /** 9-Tusk sweeping gore cleave ASCII smear arc intensity (0..1) */
  tuskSmear: number;
  /** Trunk-whip cleave ASCII motion trail intensity (0..1) */
  trunkSmear: number;
  /** Royal war-trumpet sonic wave ASCII rings intensity (0..1) */
  trumpetIntensity: number;
  /** Stampede charge wind-streak & dust ASCII intensity (0..1) */
  chargeWind: number;
}

export interface CompactVoichingaFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized trunk tip [nx, ny] */
  trunkTip: [number, number];
  /** Normalized central 9-tusk gore apex [nx, ny] */
  tuskApex: [number, number];
  /** Normalized front stomping foot impact point [nx, ny] */
  stompFoot: [number, number];
  /** Normalized Dong Son forehead crown center [nx, ny] */
  crown: [number, number];
  /** Normalized chest/torso core [nx, ny] */
  chest: [number, number];
}

export interface RiggedVoichingaGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  trunkTipOrigin: [number, number];
  tuskApexOrigin: [number, number];
  stompFootOrigin: [number, number];
  crownOrigin: [number, number];
  chestOrigin: [number, number];
  nonSpaceCount: number;
}

/**
 * 16-ink palette extracted directly from `image_86693ea4.png` (Voi Chín Ngà — Voichinga):
 *  0..3  : Thunder-slate mythic elephant hide, trunk wrinkles & Dong Son silver thigh arcs
 *  4..7  : Nine sacred ivory tusks, glowing white eyes & cloud-flame eyebrows
 *  8..11 : Royal Dong Son hammered gold (tusk rings, brow crown, cloud tattoos & bell anklets)
 * 12..13 : Rose-pink veined inner elephant ears
 * 14..15 : Sacred Son Tinh mountain-jade seismic fissure & spirit-thunder accents
 */
export const VOICHINGA_INKS: readonly string[] = [
  '#4E5D78', // 0: deep thunder-slate hide shadow (crisp contrast on #060910)
  '#7082A3', // 1: sculpted elephant hide mid-shadow
  '#96A8C9', // 2: mid slate hide & ringed trunk highlight
  '#CAD7EE', // 3: moonlit hide rim & Dong Son geometric silver arcs
  '#B09E82', // 4: warm ivory tusk crevice shadow
  '#DCC8A6', // 5: sculpted ivory tusk midtone
  '#F4E8CD', // 6: bright polished ivory tusk & cloud-scroll motif
  '#FFFFFF', // 7: pure white fierce eyes, eyebrows & tusk tip glints
  '#A66A1B', // 8: deep antique bronze-gold shadow
  '#D99729', // 9: rich hammered royal gold
  '#F7C44D', // 10: gleaming Dong Son gold rings, crown & bell anklets
  '#FFF2B2', // 11: incandescent golden-white glint & cleave flash
  '#C4728A', // 12: deep rose-plum inner ear fold
  '#F5ACC0', // 13: warm rose-pink veined inner ear highlight
  '#32A89D', // 14: sacred Son Tinh mountain-jade seismic fissure
  '#96FFF0', // 15: bright spirit-jade lightning & shockwave core
] as const;

/**
 * Balanced 1.39 visual-aspect grid accounting for monospace cell aspect ratio:
 * (186 * 0.60) / (70 * 1.15) = 1.386 — generous room for all 9 wide-sweeping ivory tusks,
 * high-rearing seismic stomps, overhead war-trumpet trunk curls, and full-body gallop charges
 * with ZERO cropping on any edge!
 */
export const VOICHINGA_COLS = 186;
export const VOICHINGA_ROWS = 70;

/** Uniform safe framing fit maximizing 9-tusk, trunk, crown & anklet detail with zero border cropping */
const MODEL_FIT = 0.78;

// 14 independently rigged anatomical bone part IDs
export const PART_EMPTY = 0;
export const PART_TAIL = 1;
export const PART_HIND_LEG_FAR = 2;
export const PART_EAR_L = 3;
export const PART_FRONT_LEG_L = 4;
export const PART_TORSO = 5;
export const PART_HIND_LEG_NEAR = 6;
export const PART_FRONT_LEG_R = 7;
export const PART_HEAD = 8;
export const PART_EAR_R = 9;
export const PART_TUSKS_L_BACK = 10;
export const PART_TUSKS_L_MAIN = 11;
export const PART_TRUNK = 12;
export const PART_TUSKS_R_BACK = 13;
export const PART_TUSKS_R_MAIN = 14;

// Tight foreground bounding box of Voi Chin Nga inside 423x725 source image (100% excludes sky, banner, cliffs, pedestal & seal)
const SRC_BBOX = {
  x0: 0.006,
  x1: 0.994,
  y0: 0.262,
  y1: 0.812,
} as const;

function toLocal(nx: number, ny: number): readonly [number, number] {
  return [
    (nx - SRC_BBOX.x0) / (SRC_BBOX.x1 - SRC_BBOX.x0),
    (ny - SRC_BBOX.y0) / (SRC_BBOX.y1 - SRC_BBOX.y0),
  ] as const;
}

// Anatomical bone pivots measured directly from image_86693ea4.png (in cropped local [0..1] coords)
const LANDMARKS = {
  spinePivot: toLocal(0.615, 0.545),
  neckPivot: toLocal(0.455, 0.420),
  crownCenter: toLocal(0.430, 0.320),
  earLPivot: toLocal(0.305, 0.395),
  earRPivot: toLocal(0.562, 0.395),
  trunkRoot: toLocal(0.392, 0.408),
  trunkTip: toLocal(0.428, 0.632),
  tuskLPivot: toLocal(0.328, 0.472),
  tuskLTip: toLocal(0.025, 0.455),
  tuskRPivot: toLocal(0.495, 0.462),
  tuskRTip: toLocal(0.775, 0.472),
  tuskApex: toLocal(0.285, 0.540),
  frontLegLHip: toLocal(0.348, 0.570),
  frontLegLKnee: toLocal(0.318, 0.665),
  frontLegLFoot: toLocal(0.375, 0.748),
  frontLegRHip: toLocal(0.535, 0.590),
  frontLegRKnee: toLocal(0.530, 0.700),
  frontLegRFoot: toLocal(0.525, 0.800),
  hindLegFarHip: toLocal(0.680, 0.662),
  hindLegNearHip: toLocal(0.870, 0.595),
  hindLegNearKnee: toLocal(0.885, 0.710),
  tailRoot: toLocal(0.810, 0.678),
};

const DENSITY_RAMP = [
  '.', '`', '\'', ',', ':', '-', '~', '^', ';', '"', '!',
  '|', '/', '\\', '(', ')', '<', '>', '+', '*', '=', '?',
  '[', ']', '{', '}', 'c', 's', 'z', 'x', 'o', 'L', 'C',
  'V', 'Y', 'A', 'Z', 'U', 'O', '0', 'K', 'R', 'X', 'H',
  'N', '%', '$', '8', 'B', 'Q', 'W', 'M', '&', '#', '@',
] as const;

let cachedAsset: VoichingaSourceAsset | null = null;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

type Pt = readonly [number, number];

function pointInPoly2D(px: number, py: number, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-7) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface BezierTube {
  p0: Pt;
  p1: Pt;
  p2: Pt;
  r0: number;
  r1: number;
  r2: number;
}

// Precomputed sampled polyline cache for ultra-fast Bezier tube membership tests (aspect-corrected for 423x725!)
const IMG_ASPECT = 423 / 725; // ~0.5834

function distToTube(px: number, py: number, tube: BezierTube): number {
  const maxR = Math.max(tube.r0, tube.r1, tube.r2) + 0.004;
  const maxRX = maxR / IMG_ASPECT;
  const minX = Math.min(tube.p0[0], tube.p1[0], tube.p2[0]) - maxRX;
  const maxX = Math.max(tube.p0[0], tube.p1[0], tube.p2[0]) + maxRX;
  if (px < minX || px > maxX) return 1e9;
  const minY = Math.min(tube.p0[1], tube.p1[1], tube.p2[1]) - maxR;
  const maxY = Math.max(tube.p0[1], tube.p1[1], tube.p2[1]) + maxR;
  if (py < minY || py > maxY) return 1e9;

  const steps = 10;
  let best = 1e9;
  let prevX = tube.p0[0];
  let prevY = tube.p0[1];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const omt = 1 - t;
    const qx = omt * omt * tube.p0[0] + 2 * omt * t * tube.p1[0] + t * t * tube.p2[0];
    const qy = omt * omt * tube.p0[1] + 2 * omt * t * tube.p1[1] + t * t * tube.p2[1];

    const dx = (qx - prevX) * IMG_ASPECT;
    const dy = qy - prevY;
    const wx = (px - prevX) * IMG_ASPECT;
    const wy = py - prevY;
    const len2 = dx * dx + dy * dy;
    const u = len2 > 1e-9 ? clamp01((wx * dx + wy * dy) / len2) : 0;
    const cx = prevX + (qx - prevX) * u;
    const cy = prevY + (qy - prevY) * u;
    const d = Math.hypot((px - cx) * IMG_ASPECT, py - cy);
    const tEff = (i - 1 + u) / steps;
    const rad =
      (1 - tEff) * (1 - tEff) * tube.r0 +
      2 * (1 - tEff) * tEff * tube.r1 +
      tEff * tEff * tube.r2;
    const signed = d - rad;
    if (signed < best) best = signed;
    prevX = qx;
    prevY = qy;
  }
  return best;
}

// --- Surgical Foreground Polygons & 9 Individual Tusk Bezier Tubes (measured directly from image_86693ea4.png) ---

const POLY_HEAD: readonly Pt[] = [
  [0.375, 0.285],
  [0.422, 0.264],
  [0.495, 0.266],
  [0.548, 0.292],
  [0.590, 0.340],
  [0.580, 0.405],
  [0.542, 0.456],
  [0.455, 0.468],
  [0.332, 0.456],
  [0.292, 0.402],
  [0.300, 0.342],
  [0.328, 0.304],
];

const POLY_EAR_L: readonly Pt[] = [
  [0.308, 0.348],
  [0.254, 0.350],
  [0.214, 0.375],
  [0.180, 0.408],
  [0.212, 0.416],
  [0.236, 0.442],
  [0.256, 0.460],
  [0.295, 0.454],
  [0.312, 0.422],
];

const POLY_EAR_R: readonly Pt[] = [
  [0.562, 0.344],
  [0.620, 0.348],
  [0.678, 0.370],
  [0.715, 0.398],
  [0.692, 0.426],
  [0.664, 0.452],
  [0.608, 0.462],
  [0.558, 0.452],
  [0.552, 0.400],
];

const POLY_TRUNK: readonly Pt[] = [
  [0.350, 0.390],
  [0.436, 0.390],
  [0.458, 0.445],
  [0.454, 0.525],
  [0.450, 0.594],
  [0.464, 0.634],
  [0.428, 0.644],
  [0.382, 0.624],
  [0.350, 0.578],
  [0.332, 0.514],
  [0.332, 0.444],
];

const POLY_TORSO: readonly Pt[] = [
  [0.575, 0.350],
  [0.710, 0.368],
  [0.810, 0.414],
  [0.888, 0.474],
  [0.936, 0.544],
  [0.948, 0.624],
  [0.925, 0.674],
  [0.802, 0.676],
  [0.742, 0.684],
  [0.622, 0.676],
  [0.580, 0.646],
  [0.440, 0.644],
  [0.345, 0.604],
  [0.320, 0.468],
  [0.460, 0.420],
];

const POLY_FRONT_LEG_L: readonly Pt[] = [
  [0.294, 0.562],
  [0.418, 0.588],
  [0.435, 0.645],
  [0.422, 0.684],
  [0.444, 0.698],
  [0.428, 0.742],
  [0.398, 0.760],
  [0.342, 0.758],
  [0.310, 0.734],
  [0.278, 0.718],
  [0.270, 0.680],
  [0.260, 0.642],
  [0.280, 0.594],
];

const POLY_FRONT_LEG_R: readonly Pt[] = [
  [0.466, 0.582],
  [0.616, 0.604],
  [0.606, 0.704],
  [0.620, 0.748],
  [0.588, 0.762],
  [0.588, 0.798],
  [0.556, 0.810],
  [0.474, 0.808],
  [0.456, 0.785],
  [0.462, 0.755],
  [0.442, 0.748],
  [0.460, 0.708],
  [0.468, 0.645],
];

const POLY_HIND_LEG_FAR: readonly Pt[] = [
  [0.622, 0.660],
  [0.746, 0.662],
  [0.734, 0.724],
  [0.742, 0.752],
  [0.730, 0.784],
  [0.688, 0.792],
  [0.630, 0.788],
  [0.620, 0.758],
  [0.624, 0.715],
];

const POLY_HIND_LEG_NEAR: readonly Pt[] = [
  [0.804, 0.576],
  [0.942, 0.542],
  [0.952, 0.634],
  [0.940, 0.714],
  [0.950, 0.754],
  [0.944, 0.792],
  [0.900, 0.800],
  [0.848, 0.794],
  [0.830, 0.764],
  [0.822, 0.718],
  [0.798, 0.662],
];

// ALL 9 SACRED IVORY TUSKS (4 Left + 5 Right = Chín Ngà)
const TUSKS_L_MAIN: readonly BezierTube[] = [
  // Tusk #1: Upper-left colossal sweeping hook with double gold bands (exact pixel-matched arch!)
  { p0: [0.322, 0.468], p1: [0.145, 0.570], p2: [0.020, 0.442], r0: 0.027, r1: 0.023, r2: 0.010 },
  // Tusk #2: Mid-left sweeping long ivory tusk with gold ring
  { p0: [0.322, 0.512], p1: [0.182, 0.586], p2: [0.036, 0.560], r0: 0.022, r1: 0.018, r2: 0.009 },
];

const TUSKS_L_BACK: readonly BezierTube[] = [
  // Tusk #3: Lower-left curved tusk
  { p0: [0.326, 0.542], p1: [0.248, 0.596], p2: [0.150, 0.606], r0: 0.019, r1: 0.015, r2: 0.008 },
  // Tusk #4: Inner-left downward tusk hugging trunk toward front-left gold anklet
  { p0: [0.354, 0.562], p1: [0.312, 0.642], p2: [0.370, 0.716], r0: 0.017, r1: 0.014, r2: 0.007 },
];

const TUSKS_R_MAIN: readonly BezierTube[] = [
  // Tusk #5: Upper-right colossal sweeping hook with hammered gold bands
  { p0: [0.506, 0.448], p1: [0.642, 0.574], p2: [0.784, 0.466], r0: 0.025, r1: 0.022, r2: 0.006 },
  // Tusk #6: Upper-mid-right sweeping ivory tusk with gold ring
  { p0: [0.482, 0.492], p1: [0.562, 0.568], p2: [0.728, 0.575], r0: 0.020, r1: 0.015, r2: 0.005 },
];

const TUSKS_R_BACK: readonly BezierTube[] = [
  // Tusk #7: Mid-right curved tusk
  { p0: [0.472, 0.528], p1: [0.546, 0.594], p2: [0.656, 0.626], r0: 0.017, r1: 0.013, r2: 0.005 },
  // Tusk #8: Lower-right curved tusk
  { p0: [0.466, 0.556], p1: [0.502, 0.625], p2: [0.592, 0.638], r0: 0.015, r1: 0.011, r2: 0.005 },
  // Tusk #9: Inner-right downward tusk hugging right of trunk toward front-right gold anklet
  { p0: [0.456, 0.566], p1: [0.494, 0.650], p2: [0.436, 0.718], r0: 0.015, r1: 0.012, r2: 0.005 },
];

const TAIL_TUBES: readonly BezierTube[] = [
  // Lower tail loop curling between rear legs
  { p0: [0.808, 0.678], p1: [0.730, 0.758], p2: [0.838, 0.748], r0: 0.016, r1: 0.014, r2: 0.013 },
  // Far-right tufted tail tip flicking behind rear thigh
  { p0: [0.928, 0.712], p1: [0.968, 0.714], p2: [0.988, 0.682], r0: 0.015, r1: 0.014, r2: 0.009 },
];

function insideAnyTube(nx: number, ny: number, tubes: readonly BezierTube[]): number {
  let best = 1e9;
  for (let i = 0; i < tubes.length; i++) {
    const d = distToTube(nx, ny, tubes[i]);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Classifies every pixel of `image_86693ea4.png` into its exact rigged elephant part (1..14)
 * while stripping 100% of the background (blue sky, mist clouds, cliffs, pedestal, calligraphy
 * scroll, and red seal stamp).
 */
function classifyVoichingaPart(
  nx: number,
  ny: number,
  r: number,
  g: number,
  b: number
): number {
  if (nx < SRC_BBOX.x0 || nx > SRC_BBOX.x1 || ny < SRC_BBOX.y0 || ny > SRC_BBOX.y1) {
    return PART_EMPTY;
  }

  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const isBlueSky = b > r + 14 && b > 125 && lum > 0.45;
  const isCoolMist = b >= r - 2 && lum > 0.74 && Math.abs(r - b) < 20;
  const isWarmIvoryOrGold = r > b + 10 && lum > 0.34;
  const isDarkOutline = lum < 0.32;

  // 1. RIGHT MAIN TUSKS (#5 & #6) — frontmost right tusks
  const dTRMain = insideAnyTube(nx, ny, TUSKS_R_MAIN);
  if (dTRMain <= 0) {
    if (dTRMain > -0.0055 && isBlueSky) return PART_EMPTY;
    return PART_TUSKS_R_MAIN;
  }

  // 2. LEFT MAIN TUSKS (#1 & #2) — sweeping far left across open sky/cliff (keep 100% solid to curved ivory tips!)
  const dTLMain = insideAnyTube(nx, ny, TUSKS_L_MAIN);
  if (dTLMain <= 0) {
    if (nx < 0.28 && isBlueSky) return PART_EMPTY;
    return PART_TUSKS_L_MAIN;
  }

  // 3. RIGHT LOWER/INNER TUSKS (#7, #8, #9)
  const dTRBack = insideAnyTube(nx, ny, TUSKS_R_BACK);
  if (dTRBack <= 0) {
    if (dTRBack > -0.0045 && isBlueSky) return PART_EMPTY;
    return PART_TUSKS_R_BACK;
  }

  // 4. LEFT LOWER/INNER TUSKS (#3 & #4)
  const dTLBack = insideAnyTube(nx, ny, TUSKS_L_BACK);
  if (dTLBack <= 0) {
    if (nx < 0.29 && dTLBack > -0.0045 && !isWarmIvoryOrGold && !isDarkOutline && isBlueSky) {
      return PART_EMPTY;
    }
    return PART_TUSKS_L_BACK;
  }

  // 5. MUSCULAR RINGED TRUNK
  if (pointInPoly2D(nx, ny, POLY_TRUNK)) {
    return PART_TRUNK;
  }

  // 6. RIGHT EAR (flared near rose-pink ear)
  if (pointInPoly2D(nx, ny, POLY_EAR_R)) {
    if (isBlueSky) return PART_EMPTY;
    return PART_EAR_R;
  }

  // 7. CROWNED HEAD, DONG SON BROW, GLOWING WHITE EYES & CLOUD EYEBROWS
  if (pointInPoly2D(nx, ny, POLY_HEAD)) {
    if (ny < 0.300 && isBlueSky) return PART_EMPTY;
    return PART_HEAD;
  }

  // 8. LEFT EAR (flared left rose-pink ear)
  if (pointInPoly2D(nx, ny, POLY_EAR_L)) {
    if (isBlueSky) return PART_EMPTY;
    return PART_EAR_L;
  }

  // 9. FRONT-RIGHT PLANTED PILLAR LEG (with gold bell anklet & 4 toenails)
  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_R)) {
    if (ny > 0.798 && isCoolMist && !isDarkOutline) return PART_EMPTY;
    return PART_FRONT_LEG_R;
  }

  // 10. FRONT-LEFT RAISED STOMPING LEG (with hammered gold bell anklet)
  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_L)) {
    if (nx < 0.285 && isCoolMist) return PART_EMPTY;
    return PART_FRONT_LEG_L;
  }

  // 11. HIND-NEAR PILLAR LEG (with Dong Son concentric thigh pattern & gold anklet)
  if (pointInPoly2D(nx, ny, POLY_HIND_LEG_NEAR)) {
    if (nx > 0.942 && isCoolMist && !isDarkOutline) return PART_EMPTY;
    return PART_HIND_LEG_NEAR;
  }

  // 12. HIND-FAR LEG (recessed rear-left pillar under belly)
  if (pointInPoly2D(nx, ny, POLY_HIND_LEG_FAR)) {
    return PART_HIND_LEG_FAR;
  }

  // 13. MASSIVE ARCHED TORSO & GOLDEN CLOUD FLANK TATTOOS
  if (pointInPoly2D(nx, ny, POLY_TORSO)) {
    if (ny < 0.42 && nx > 0.78 && isBlueSky) return PART_EMPTY;
    return PART_TORSO;
  }

  // 14. CURVED TUFTED TAIL
  const dTail = insideAnyTube(nx, ny, TAIL_TUBES);
  if (dTail <= 0) {
    if (isBlueSky || (isCoolMist && !isDarkOutline && nx > 0.955)) return PART_EMPTY;
    return PART_TAIL;
  }

  return PART_EMPTY;
}

export function loadVoichingaSourceAsset(imagePath?: string): VoichingaSourceAsset {
  if (!imagePath && cachedAsset) return cachedAsset;

  const resolvedPath =
    imagePath ||
    path.resolve(process.cwd(), 'public/assets/aistudio/image_86693ea4.png');
  const pngBuffer = fs.readFileSync(resolvedPath);
  const decoded: DecodedRgbImage = decodePngRgb(pngBuffer);
  const { width, height, rgb } = decoded;
  const total = width * height;

  const lum = new Float32Array(total);
  const gold = new Float32Array(total);
  const ivory = new Float32Array(total);
  const rose = new Float32Array(total);
  const partMask = new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    const ny = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const nx = x / (width - 1);
      const idx = y * width + x;
      const p = idx * 3;
      const r = rgb[p];
      const g = rgb[p + 1];
      const b = rgb[p + 2];

      const part = classifyVoichingaPart(nx, ny, r, g, b);
      partMask[idx] = part;
      if (part === PART_EMPTY) continue;

      let l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Gentle localized de-haze on mist-softened rear legs so golden anklets & toenails stay razor-sharp
      if (
        (part === PART_HIND_LEG_FAR || part === PART_HIND_LEG_NEAR) &&
        ny > 0.715
      ) {
        l = clamp01((l - 0.12) * 1.16);
      }
      lum[idx] = l;

      // Hammered Dong Son gold (tusk rings, brow crown bands, cloud flank tattoos, golden bell anklets)
      const warmSpan = (Math.min(r, g * 1.18) - b) / 255;
      const isStrongGold = r > 120 && g > 82 && r > b * 1.38 && g > b * 1.12;
      const isAnkletGold =
        (part === PART_FRONT_LEG_L ||
          part === PART_FRONT_LEG_R ||
          part === PART_HIND_LEG_FAR ||
          part === PART_HIND_LEG_NEAR) &&
        ny > 0.69 &&
        r > 115 &&
        g > 85 &&
        r - b > 24;
      gold[idx] = isStrongGold || isAnkletGold ? clamp01(warmSpan * 2.4 + (isAnkletGold ? 0.25 : 0)) : 0;

      // Polished ivory tusks, glowing eyes, cloud eyebrows & ivory tattoos
      const ivorySpan = (r - b) / 255;
      const isTuskPart =
        part === PART_TUSKS_L_MAIN ||
        part === PART_TUSKS_L_BACK ||
        part === PART_TUSKS_R_MAIN ||
        part === PART_TUSKS_R_BACK;
      if (isTuskPart && gold[idx] < 0.36 && l > 0.28) {
        ivory[idx] = clamp01(0.45 + l * 0.55);
      } else if (r > 152 && g > 142 && b > 105 && ivorySpan > 0.04 && gold[idx] < 0.38) {
        ivory[idx] = clamp01(0.35 + ivorySpan * 3.0);
      } else if (part === PART_HEAD && l > 0.72) {
        // Glowing white eyes & curling cloud-flame eyebrows
        ivory[idx] = clamp01((l - 0.55) * 2.2);
      }

      // Rose-pink veined inner elephant ears
      if (part === PART_EAR_L || part === PART_EAR_R) {
        const pinkDom = (r - g * 0.94) / 255;
        if (r > 118 && pinkDom > 0.075 && b > 85) {
          rose[idx] = clamp01(pinkDom * 4.2);
        }
      }
    }
  }

  // Sobel edge magnitude & tangent angle for crisp dark-ink linework, trunk wrinkles & Dong Son markings
  const edgeMag = new Float32Array(total);
  const edgeAng = new Float32Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (partMask[idx] === PART_EMPTY) continue;
      const tl = lum[idx - width - 1];
      const t = lum[idx - width];
      const tr = lum[idx - width + 1];
      const l = lum[idx - 1];
      const r = lum[idx + 1];
      const bl = lum[idx + width - 1];
      const b = lum[idx + width];
      const br = lum[idx + width + 1];
      const gx = -tl - 2 * l - bl + tr + 2 * r + br;
      const gy = -tl - 2 * t - tr + bl + 2 * b + br;
      edgeMag[idx] = Math.min(1, Math.hypot(gx, gy) * 1.35);
      edgeAng[idx] = Math.atan2(gy, gx);
    }
  }

  const asset: VoichingaSourceAsset = {
    width,
    height,
    bbox: { ...SRC_BBOX },
    rgb,
    lum,
    gold,
    ivory,
    rose,
    edgeMag,
    edgeAng,
    partMask,
  };

  if (!imagePath) cachedAsset = asset;
  return asset;
}

function invRotateAround(
  x: number,
  y: number,
  px: number,
  py: number,
  angle: number,
  aspect: number
): [number, number] {
  const dx = (x - px) * aspect;
  const dy = y - py;
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return [px + rx / aspect, py + ry];
}

function fwdRotateAround(
  x: number,
  y: number,
  px: number,
  py: number,
  angle: number,
  aspect: number
): [number, number] {
  const dx = (x - px) * aspect;
  const dy = y - py;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return [px + rx / aspect, py + ry];
}

function pickStrokeChar(
  lum: number,
  edgeMag: number,
  edgeAng: number,
  part: number
): string {
  const isTusk =
    part === PART_TUSKS_L_MAIN ||
    part === PART_TUSKS_L_BACK ||
    part === PART_TUSKS_R_MAIN ||
    part === PART_TUSKS_R_BACK;

  // Trunk horizontal wrinkles & curved ivory tusks use crisp edge-tangent contour strokes
  if ((part === PART_TRUNK || isTusk || part === PART_TAIL) && edgeMag > 0.25) {
    let tang = edgeAng + Math.PI * 0.5;
    while (tang < 0) tang += Math.PI;
    while (tang >= Math.PI) tang -= Math.PI;
    if (tang < Math.PI * 0.18 || tang >= Math.PI * 0.82) return lum > 0.56 ? '=' : '-';
    if (tang < Math.PI * 0.42) return '/';
    if (tang < Math.PI * 0.62) return '|';
    return '\\';
  }
  if (edgeMag > 0.36 && lum > 0.12 && lum < 0.88) {
    let tang = edgeAng + Math.PI * 0.5;
    while (tang < 0) tang += Math.PI;
    while (tang >= Math.PI) tang -= Math.PI;
    if (tang < Math.PI * 0.16 || tang >= Math.PI * 0.84) return lum > 0.52 ? '=' : '-';
    if (tang < Math.PI * 0.42) return '/';
    if (tang < Math.PI * 0.62) return '|';
    return '\\';
  }

  // Lift dark ink outlines slightly so the massive elephant silhouette pops with sculpted volume
  const boostedLum = Math.pow(clamp01(lum * 1.18 + 0.16), 0.84);
  const idx = Math.min(
    DENSITY_RAMP.length - 1,
    Math.max(5, Math.floor(boostedLum * (DENSITY_RAMP.length - 1)))
  );
  return DENSITY_RAMP[idx];
}

function pickInkCode(
  lum: number,
  gold: number,
  ivory: number,
  rose: number,
  part: number,
  pose: VoichingaPose
): number {
  const isTusk =
    part === PART_TUSKS_L_MAIN ||
    part === PART_TUSKS_L_BACK ||
    part === PART_TUSKS_R_MAIN ||
    part === PART_TUSKS_R_BACK;

  // 1. Royal Dong Son gold rings, forehead crown, cloud tattoos & golden bell anklets
  const goldBoost = isTusk ? pose.tuskGlow * 0.34 : part === PART_HEAD ? pose.trumpetIntensity * 0.22 : 0;
  if (gold > 0.26) {
    const gVal = clamp01(lum + goldBoost);
    if (gVal > 0.78 || (isTusk && pose.tuskGlow > 0.75)) return 11;
    if (gVal > 0.56) return 10;
    if (gVal > 0.34) return 9;
    return 8;
  }

  // 2. Rose-pink veined inner elephant ears
  if ((part === PART_EAR_L || part === PART_EAR_R) && rose > 0.20) {
    return lum > 0.56 ? 13 : 12;
  }

  // 3. Nine sacred ivory tusks, glowing white eyes & curling cloud eyebrows
  if (isTusk || ivory > 0.28) {
    const ivLum = clamp01(lum + (isTusk ? pose.tuskGlow * 0.18 : 0));
    if (ivLum > 0.84) return 7;
    if (ivLum > 0.64) return 6;
    if (ivLum > 0.42) return 5;
    return 4;
  }

  // 4. Thunder-slate elephant hide & Dong Son geometric silver arcs
  if (lum > 0.64) return 3;
  if (lum > 0.44) return 2;
  if (lum > 0.24) return 1;
  return 0;
}

/**
 * Inverse-samples one anatomically articulated 14-bone Voi Chín Ngà frame with Z-layered sorting:
 *  - Back to front: Tail -> Far Hind Leg -> Left Ear -> Front-Left Stomping Leg -> Torso
 *    -> Near Hind Leg -> Front-Right Pillar Leg -> Crowned Head -> Right Ear
 *    -> Left Back Tusks -> Left Main Tusks -> Ringed Muscular Trunk -> Right Back Tusks -> Right Main Tusks!
 *  - Also stamps live ASCII Seismic Stomp ripples, 9-Tusk Gore Smear Arcs, Trunk-Whip trails,
 *    War-Trumpet sonic rings, and Stampede Charge wind-streaks!
 */
export function renderRiggedVoichingaFrame(
  asset: VoichingaSourceAsset,
  pose: VoichingaPose,
  cols = VOICHINGA_COLS,
  rows = VOICHINGA_ROWS
): RiggedVoichingaGrid {
  const { width, height, bbox, lum, gold, ivory, rose, edgeMag, edgeAng, partMask } = asset;
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;
  const srcAspect = (bw * width) / (bh * height);
  const gridAspect = (cols * MONO_WIDTH_RATIO) / (rows * MONO_LINE_HEIGHT_RATIO);

  const chars = new Array<string>(rows * cols).fill(' ');
  const paletteCodes = new Uint8Array(rows * cols);
  let nonSpaceCount = 0;

  const partOrder = [
    PART_TAIL,
    PART_HIND_LEG_FAR,
    PART_EAR_L,
    PART_FRONT_LEG_L,
    PART_TORSO,
    PART_HIND_LEG_NEAR,
    PART_FRONT_LEG_R,
    PART_HEAD,
    PART_EAR_R,
    PART_TUSKS_L_BACK,
    PART_TUSKS_L_MAIN,
    PART_TRUNK,
    PART_TUSKS_R_BACK,
    PART_TUSKS_R_MAIN,
  ] as const;

  const jitterX = pose.tremble > 0.01 ? Math.sin(pose.phase * Math.PI * 26) * 0.005 * pose.tremble : 0;
  const jitterY = pose.tremble > 0.01 ? Math.cos(pose.phase * Math.PI * 34) * 0.004 * pose.tremble : 0;

  const centerX = 0.50;
  const centerY = 0.54;

  const gridToModel = (gx: number, gy: number): [number, number] => {
    const mx = centerX + ((gx - 0.5) * (gridAspect / srcAspect)) / MODEL_FIT;
    const my = centerY + (gy - 0.54) / MODEL_FIT;
    return [mx, my];
  };

  const modelToGrid = (mx: number, my: number): [number, number] => {
    const gx = 0.5 + ((mx - centerX) * MODEL_FIT * srcAspect) / gridAspect;
    const gy = 0.54 + (my - centerY) * MODEL_FIT;
    return [clamp01(gx), clamp01(gy)];
  };

  const sampleLocal = (u: number, v: number, expectedPart: number): number => {
    if (u < 0 || u > 1 || v < 0 || v > 1) return -1;
    const sx = Math.floor((bbox.x0 + u * bw) * (width - 1));
    const sy = Math.floor((bbox.y0 + v * bh) * (height - 1));
    if (sx < 0 || sx >= width || sy < 0 || sy >= height) return -1;
    const idx = sy * width + sx;
    if (partMask[idx] !== expectedPart) return -1;
    return idx;
  };

  const [spineX, spineY] = LANDMARKS.spinePivot;
  const [neckX, neckY] = LANDMARKS.neckPivot;
  const [earLX, earLY] = LANDMARKS.earLPivot;
  const [earRX, earRY] = LANDMARKS.earRPivot;
  const [trunkRX, trunkRY] = LANDMARKS.trunkRoot;
  const [tuskLX, tuskLY] = LANDMARKS.tuskLPivot;
  const [tuskRX, tuskRY] = LANDMARKS.tuskRPivot;
  const [legLHX, legLHY] = LANDMARKS.frontLegLHip;
  const [legLKX, legLKY] = LANDMARKS.frontLegLKnee;
  const [legRHX, legRHY] = LANDMARKS.frontLegRHip;
  const [legRKX, legRKY] = LANDMARKS.frontLegRKnee;
  const [hindFarX, hindFarY] = LANDMARKS.hindLegFarHip;
  const [hindNearX, hindNearY] = LANDMARKS.hindLegNearHip;
  const [hindNearKX, hindNearKY] = LANDMARKS.hindLegNearKnee;
  const [tailRX, tailRY] = LANDMARKS.tailRoot;

  // Precompute per-frame rotation sin/cos ONCE outside the grid loop for 15x faster rendering!
  const invSrcAspect = 1 / srcAspect;
  const cSpine1 = Math.cos(-pose.torsoPitch), sSpine1 = Math.sin(-pose.torsoPitch);
  const cSpine72 = Math.cos(-pose.torsoPitch * 0.72), sSpine72 = Math.sin(-pose.torsoPitch * 0.72);
  const cSpine55 = Math.cos(-pose.torsoPitch * 0.55), sSpine55 = Math.sin(-pose.torsoPitch * 0.55);
  const cSpine48 = Math.cos(-pose.torsoPitch * 0.48), sSpine48 = Math.sin(-pose.torsoPitch * 0.48);
  const cNeck = Math.cos(-pose.headPitch), sNeck = Math.sin(-pose.headPitch);
  const cTrunkBase = Math.cos(-pose.trunkBaseRot), sTrunkBase = Math.sin(-pose.trunkBaseRot);
  const invTrunkStretch = 1 / Math.max(0.75, pose.trunkStretch);
  const cTuskLM = Math.cos(-(pose.tuskLCleaveRot - pose.tuskSpread)), sTuskLM = Math.sin(-(pose.tuskLCleaveRot - pose.tuskSpread));
  const cTuskLB = Math.cos(-(pose.tuskLCleaveRot * 0.65 - pose.tuskSpread * 0.6)), sTuskLB = Math.sin(-(pose.tuskLCleaveRot * 0.65 - pose.tuskSpread * 0.6));
  const cTuskRM = Math.cos(-(pose.tuskRCleaveRot + pose.tuskSpread)), sTuskRM = Math.sin(-(pose.tuskRCleaveRot + pose.tuskSpread));
  const cTuskRB = Math.cos(-(pose.tuskRCleaveRot * 0.65 + pose.tuskSpread * 0.6)), sTuskRB = Math.sin(-(pose.tuskRCleaveRot * 0.65 + pose.tuskSpread * 0.6));
  const invTuskScaleM = 1 / Math.max(0.5, pose.tuskScaleX);
  const invTuskScaleB = 1 / Math.max(0.5, 1 + (pose.tuskScaleX - 1) * 0.65);
  const cEarL = Math.cos(-pose.earLFlap), sEarL = Math.sin(-pose.earLFlap);
  const invEarLScale = 1 / (1 + Math.max(0, -pose.earLFlap) * 0.25);
  const cEarR = Math.cos(-pose.earRFlap), sEarR = Math.sin(-pose.earRFlap);
  const invEarRScale = 1 / (1 + Math.max(0, pose.earRFlap) * 0.25);
  const cLegL = Math.cos(-pose.frontLegLRot), sLegL = Math.sin(-pose.frontLegLRot);
  const cLegR = Math.cos(-pose.frontLegRRot), sLegR = Math.sin(-pose.frontLegRRot);
  const cHindFar = Math.cos(-pose.hindLegFarRot), sHindFar = Math.sin(-pose.hindLegFarRot);
  const cHindNear = Math.cos(-pose.hindLegNearRot), sHindNear = Math.sin(-pose.hindLegNearRot);
  const heaveScale = 1 - pose.breathe * 0.026;

  const rotFast = (x: number, y: number, px: number, py: number, c: number, s: number): [number, number] => {
    const dx = (x - px) * srcAspect;
    const dy = y - py;
    return [px + (dx * c - dy * s) * invSrcAspect, py + (dx * s + dy * c)];
  };

  for (let row = 1; row < rows - 1; row++) {
    const gy = (row + 0.5) / rows;
    for (let col = 1; col < cols - 1; col++) {
      const gx = (col + 0.5) / cols;
      const [mxRaw, myRaw] = gridToModel(gx, gy);

      const bx = mxRaw - pose.bodyShiftX - jitterX;
      const by = myRaw - pose.bodyLift - jitterY;

      // Fast global bounding cull before testing all 14 bones
      if (bx < -0.22 || bx > 1.22 || by < -0.22 || by > 1.22) continue;

      // Shared spine-rotated coordinates reused across multiple parts
      const [sp1X, sp1Y] = rotFast(bx, by, spineX, spineY, cSpine1, sSpine1);
      const [hdX, hdY] = rotFast(sp1X - pose.headShiftX, sp1Y, neckX, neckY, cNeck, sNeck);

      let chosenIdx = -1;
      let chosenPart = PART_EMPTY;

      for (let pi = partOrder.length - 1; pi >= 0; pi--) {
        const part = partOrder[pi];
        let u: number;
        let v: number;

        if (part === PART_TRUNK) {
          let [tx, ty] = rotFast(hdX, hdY, trunkRX, trunkRY, cTrunkBase, sTrunkBase);
          ty = trunkRY + (ty - trunkRY) * invTrunkStretch;
          const distDown = Math.hypot((tx - trunkRX) * srcAspect, ty - trunkRY);
          const flex = smoothstep(0.05, 0.44, distDown);
          if (Math.abs(pose.trunkBend) > 1e-4 && flex > 1e-4) {
            [tx, ty] = invRotateAround(tx, ty, trunkRX, trunkRY + 0.08, pose.trunkBend * flex, srcAspect);
          }
          const whipX =
            Math.sin(distDown * 11.0 - pose.trunkWavePhase) * 0.055 * flex * pose.trunkWaveAmp;
          const whipY =
            Math.cos(distDown * 9.0 - pose.trunkWavePhase) * 0.022 * flex * pose.trunkWaveAmp;
          u = tx - whipX;
          v = ty - whipY;
        } else if (part === PART_TUSKS_L_MAIN) {
          const sx = tuskLX + (hdX - tuskLX) * invTuskScaleM;
          [u, v] = rotFast(sx, hdY, tuskLX, tuskLY, cTuskLM, sTuskLM);
        } else if (part === PART_TUSKS_L_BACK) {
          const sx = tuskLX + (hdX - tuskLX) * invTuskScaleB;
          [u, v] = rotFast(sx, hdY, tuskLX, tuskLY, cTuskLB, sTuskLB);
        } else if (part === PART_TUSKS_R_MAIN) {
          const sx = tuskRX + (hdX - tuskRX) * invTuskScaleM;
          [u, v] = rotFast(sx, hdY, tuskRX, tuskRY, cTuskRM, sTuskRM);
        } else if (part === PART_TUSKS_R_BACK) {
          const sx = tuskRX + (hdX - tuskRX) * invTuskScaleB;
          [u, v] = rotFast(sx, hdY, tuskRX, tuskRY, cTuskRB, sTuskRB);
        } else if (part === PART_HEAD) {
          u = hdX;
          v = hdY;
        } else if (part === PART_EAR_L) {
          const sx = earLX + (hdX - earLX) * invEarLScale;
          [u, v] = rotFast(sx, hdY, earLX, earLY, cEarL, sEarL);
        } else if (part === PART_EAR_R) {
          const sx = earRX + (hdX - earRX) * invEarRScale;
          [u, v] = rotFast(sx, hdY, earRX, earRY, cEarR, sEarR);
        } else if (part === PART_FRONT_LEG_L) {
          let [tx, ty] = rotFast(bx, by, spineX, spineY, cSpine72, sSpine72);
          ty -= pose.frontLegLLift;
          [tx, ty] = rotFast(tx, ty, legLHX, legLHY, cLegL, sLegL);
          if (ty > legLKY && Math.abs(pose.frontLegLKnee) > 1e-4) {
            const kBlend = smoothstep(legLKY - 0.03, legLKY + 0.05, ty);
            [tx, ty] = invRotateAround(tx, ty, legLKX, legLKY, pose.frontLegLKnee * kBlend, srcAspect);
          }
          u = tx;
          v = ty;
        } else if (part === PART_FRONT_LEG_R) {
          let [tx, ty] = rotFast(bx, by, spineX, spineY, cSpine72, sSpine72);
          ty -= pose.frontLegRLift;
          [tx, ty] = rotFast(tx, ty, legRHX, legRHY, cLegR, sLegR);
          if (ty > legRKY && Math.abs(pose.frontLegRKnee) > 1e-4) {
            const kBlend = smoothstep(legRKY - 0.03, legRKY + 0.05, ty);
            [tx, ty] = invRotateAround(tx, ty, legRKX, legRKY, pose.frontLegRKnee * kBlend, srcAspect);
          }
          u = tx;
          v = ty;
        } else if (part === PART_HIND_LEG_FAR) {
          const [tx, ty] = rotFast(bx, by, spineX, spineY, cSpine48, sSpine48);
          [u, v] = rotFast(tx, ty, hindFarX, hindFarY, cHindFar, sHindFar);
        } else if (part === PART_HIND_LEG_NEAR) {
          let [tx, ty] = rotFast(bx, by, spineX, spineY, cSpine48, sSpine48);
          [tx, ty] = rotFast(tx, ty, hindNearX, hindNearY, cHindNear, sHindNear);
          if (ty > hindNearKY && Math.abs(pose.hindLegNearKnee) > 1e-4) {
            const kBlend = smoothstep(hindNearKY - 0.03, hindNearKY + 0.05, ty);
            [tx, ty] = invRotateAround(tx, ty, hindNearKX, hindNearKY, pose.hindLegNearKnee * kBlend, srcAspect);
          }
          u = tx;
          v = ty;
        } else if (part === PART_TAIL) {
          const [tx, ty] = rotFast(bx, by, spineX, spineY, cSpine55, sSpine55);
          const dist = Math.hypot((tx - tailRX) * srcAspect, ty - tailRY);
          const flex = smoothstep(0.02, 0.24, dist);
          const waveY = Math.sin(dist * 14.0 - pose.tailWhipPhase) * 0.052 * flex * pose.tailWhipAmp;
          const waveX = Math.cos(dist * 11.0 - pose.tailWhipPhase) * 0.024 * flex * pose.tailWhipAmp;
          u = tx - waveX;
          v = ty - waveY;
        } else {
          // PART_TORSO with heavy mythic breathing heave
          u = spineX + (sp1X - spineX) * heaveScale;
          v = spineY + (sp1Y - spineY) * heaveScale;
        }

        const idx = sampleLocal(u, v, part);
        if (idx >= 0) {
          chosenIdx = idx;
          chosenPart = part;
          break;
        }
      }

      if (chosenIdx >= 0) {
        const l = lum[chosenIdx];
        const ch = pickStrokeChar(l, edgeMag[chosenIdx], edgeAng[chosenIdx], chosenPart);
        const ink = pickInkCode(l, gold[chosenIdx], ivory[chosenIdx], rose[chosenIdx], chosenPart, pose);
        const cell = row * cols + col;
        chars[cell] = ch;
        paletteCodes[cell] = ink;
        nonSpaceCount++;
      }
    }
  }

  // --- Forward-transform live anatomical anchors for arena VFX & exact projectile origins ---
  const transformHeadPt = (lx: number, ly: number): [number, number] => {
    let [x, y] = fwdRotateAround(lx, ly, neckX, neckY, pose.headPitch, srcAspect);
    x += pose.headShiftX;
    [x, y] = fwdRotateAround(x, y, spineX, spineY, pose.torsoPitch, srcAspect);
    return [x + pose.bodyShiftX + jitterX, y + pose.bodyLift + jitterY];
  };

  // Trunk tip anchor
  let [trX, trY] = fwdRotateAround(
    LANDMARKS.trunkTip[0],
    LANDMARKS.trunkTip[1],
    trunkRX,
    trunkRY + 0.08,
    pose.trunkBend * 0.92,
    srcAspect
  );
  trY = trunkRY + (trY - trunkRY) * pose.trunkStretch;
  [trX, trY] = fwdRotateAround(trX, trY, trunkRX, trunkRY, pose.trunkBaseRot, srcAspect);
  trX += Math.sin(0.38 * 11.0 - pose.trunkWavePhase) * 0.048 * pose.trunkWaveAmp;
  const [trunkTipMX, trunkTipMY] = transformHeadPt(trX, trY);

  // Tusk gore apex anchor
  let [tkX, tkY] = fwdRotateAround(
    LANDMARKS.tuskApex[0],
    LANDMARKS.tuskApex[1],
    tuskLX,
    tuskLY,
    pose.tuskLCleaveRot - pose.tuskSpread * 0.7,
    srcAspect
  );
  tkX = tuskLX + (tkX - tuskLX) * pose.tuskScaleX;
  const [tuskApexMX, tuskApexMY] = transformHeadPt(tkX, tkY);

  // Front stomping foot anchor
  let [ftX, ftY] = fwdRotateAround(
    LANDMARKS.frontLegLFoot[0],
    LANDMARKS.frontLegLFoot[1],
    legLKX,
    legLKY,
    pose.frontLegLKnee,
    srcAspect
  );
  [ftX, ftY] = fwdRotateAround(ftX, ftY, legLHX, legLHY, pose.frontLegLRot, srcAspect);
  ftY += pose.frontLegLLift;
  [ftX, ftY] = fwdRotateAround(ftX, ftY, spineX, spineY, pose.torsoPitch * 0.72, srcAspect);
  ftX += pose.bodyShiftX + jitterX;
  ftY += pose.bodyLift + jitterY;

  const [crownMX, crownMY] = transformHeadPt(LANDMARKS.crownCenter[0], LANDMARKS.crownCenter[1]);
  const chestMX = spineX + pose.bodyShiftX;
  const chestMY = spineY + pose.bodyLift;

  // --- LIVE PROCEDURAL ASCII COMBAT VFX STAMPED INSIDE SAFE MARGIN (rows 2..rows-3, cols 2..cols-3) ---

  // 1. SEISMIC STOMP SHOCKWAVE RIPPLES & GOLDEN BELL SPARKS under slamming forelegs
  if (pose.stompImpact > 0.12) {
    const [fx, fy] = modelToGrid(0.45 + pose.bodyShiftX, 0.94 + pose.bodyLift * 0.2);
    const ox = fx * cols;
    const oy = Math.min(rows - 4, fy * rows);
    for (let ring = 0; ring < 3; ring++) {
      const rx = (12 + ring * 13 + (1 - pose.stompImpact) * 18) * (0.75 + 0.35 * pose.stompImpact);
      const ry = Math.max(2.2, rx * 0.19);
      const steps = 36;
      for (let s = 0; s <= steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const c = Math.round(ox + Math.cos(a) * rx);
        const r = Math.round(oy + Math.sin(a) * ry);
        if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
        const cell = r * cols + c;
        if (chars[cell] === ' ' || ring === 0) {
          if (chars[cell] === ' ') nonSpaceCount++;
          chars[cell] = ring === 0 ? '#' : ring === 1 ? '=' : '~';
          paletteCodes[cell] = ring === 0 ? 11 : ring === 1 ? 10 : 14;
        }
      }
    }
    // Upward seismic earth-shatter debris darts
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const c = Math.round(ox + k * 7.5);
      const r = Math.round(oy - (2 + Math.abs(k) * 0.9) * pose.stompImpact - 1);
      if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
      const cell = r * cols + c;
      if (chars[cell] === ' ') {
        chars[cell] = k < 0 ? '/' : '\\';
        paletteCodes[cell] = Math.abs(k) % 2 === 0 ? 15 : 10;
        nonSpaceCount++;
      }
    }
  }

  // 2. NINE-TUSK GORE CLEAVE 2.5D GOLDEN-IVORY SMEAR ARCS
  if (pose.tuskSmear > 0.10) {
    const [ax, ay] = modelToGrid(tuskApexMX, tuskApexMY);
    const ox = ax * cols;
    const oy = ay * rows;
    const steps = 42;
    for (let band = 0; band < 4; band++) {
      const rCol = (15 + band * 5.2) * (0.78 + 0.36 * pose.tuskSmear);
      const rRow = rCol * (MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO) * 0.72;
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const ang = Math.PI * 0.52 + frac * Math.PI * 1.15;
        const c = Math.round(ox + Math.cos(ang) * rCol);
        const r = Math.round(oy + Math.sin(ang) * rRow);
        if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
        const cell = r * cols + c;
        if (chars[cell] === ' ' || band === 3) {
          if (chars[cell] === ' ') nonSpaceCount++;
          chars[cell] = band === 3 ? '@' : band === 2 ? '#' : band === 1 ? '=' : '~';
          paletteCodes[cell] = band === 3 ? 11 : band === 2 ? 10 : band === 1 ? 6 : 14;
        }
      }
    }
  }

  // 3. TRUNK-WHIP CLEAVE RIBBON ARC
  if (pose.trunkSmear > 0.10) {
    const [tx, ty] = modelToGrid(trunkTipMX, trunkTipMY);
    const [rx, ry] = modelToGrid(trunkRX + pose.bodyShiftX, trunkRY + pose.bodyLift);
    const oCol = rx * cols;
    const oRow = ry * rows;
    const tipAng = Math.atan2((ty - ry) * rows, (tx - rx) * cols * (MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO));
    const baseRad = Math.hypot((tx - rx) * cols, (ty - ry) * rows * (MONO_LINE_HEIGHT_RATIO / MONO_WIDTH_RATIO));
    for (let i = 0; i <= 32; i++) {
      const frac = i / 32;
      const a = tipAng - frac * 1.45 * pose.trunkSmear;
      for (let w = 0; w < 3; w++) {
        const rad = Math.max(8, baseRad * (0.72 + w * 0.14));
        const c = Math.round(oCol + Math.cos(a) * rad);
        const r = Math.round(oRow + Math.sin(a) * rad * (MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO));
        if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
        const cell = r * cols + c;
        if (chars[cell] === ' ') {
          chars[cell] = w === 2 ? '#' : frac < 0.45 ? '=' : '~';
          paletteCodes[cell] = w === 2 ? 15 : w === 1 ? 11 : 14;
          nonSpaceCount++;
        }
      }
    }
  }

  // 4. ROYAL WAR-TRUMPET SONIC WAVE RINGS from skyward-curled trunk tip
  if (pose.trumpetIntensity > 0.22) {
    const [tx, ty] = modelToGrid(trunkTipMX, trunkTipMY);
    const ox = tx * cols;
    const oy = ty * rows;
    for (let ring = 0; ring < 3; ring++) {
      const rCols = (6 + ring * 6.5 + ((pose.phase * 14) % 8)) * pose.trumpetIntensity;
      const rRows = rCols * (MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO);
      for (let k = -7; k <= 7; k++) {
        const ang = -Math.PI * 0.72 + (k / 7) * 1.05;
        const c = Math.round(ox + Math.cos(ang) * rCols);
        const r = Math.round(oy + Math.sin(ang) * rRows);
        if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
        const cell = r * cols + c;
        if (chars[cell] !== ' ') continue;
        chars[cell] = Math.abs(k) <= 2 ? ')' : k < 0 ? '/' : '\\';
        paletteCodes[cell] = ring === 0 ? 11 : ring === 1 ? 10 : 15;
        nonSpaceCount++;
      }
    }
  }

  // 5. STAMPEDE CHARGE HORIZONTAL WIND & EARTH-DUST STREAKS
  if (pose.chargeWind > 0.20) {
    for (let s = 0; s < 14; s++) {
      const rowS = Math.round(14 + ((s * 3.7 + pose.phase * 19) % 44));
      const startCol = Math.round(cols * 0.68 + ((s * 11 + pose.phase * 40) % 28));
      const len = Math.round((4 + (s % 4) * 2) * pose.chargeWind);
      for (let k = 0; k < len; k++) {
        const c = startCol + k;
        if (c <= 2 || c >= cols - 3 || rowS <= 2 || rowS >= rows - 3) continue;
        const cell = rowS * cols + c;
        if (chars[cell] === ' ') {
          chars[cell] = k === 0 ? '>' : s % 3 === 0 ? '=' : '-';
          paletteCodes[cell] = s % 3 === 0 ? 10 : s % 3 === 1 ? 6 : 14;
          nonSpaceCount++;
        }
      }
    }
  }

  const lines: string[] = new Array(rows);
  for (let row = 0; row < rows; row++) {
    lines[row] = chars.slice(row * cols, (row + 1) * cols).join('');
  }

  return {
    cols,
    rows,
    lines,
    paletteCodes,
    trunkTipOrigin: modelToGrid(trunkTipMX, trunkTipMY),
    tuskApexOrigin: modelToGrid(tuskApexMX, tuskApexMY),
    stompFootOrigin: modelToGrid(ftX, ftY),
    crownOrigin: modelToGrid(crownMX, crownMY),
    chestOrigin: modelToGrid(chestMX, chestMY),
    nonSpaceCount,
  };
}

/**
 * Pose choreographers for all 5 Voi Chín Ngà (Voichinga) animation banks (84 total frames):
 *  1. `idle` (16f)    : Regal mythic stance with front-left stomping leg rhythmically lifting/tapping, swaying ringed trunk, flapping rose ears & breathing chest
 *  2. `stomp` (18f)   : Deep brace -> towering rear-up with raised forelegs & skyward trunk -> trembling apex hold -> earth-shattering double-foreleg seismic slam!
 *  3. `charge` (16f)  : Crowned head lowered, all 9 ivory tusks thrust forward gleaming gold, trunk tucked tight, thundering 4-leg quadruped stampede gallop!
 *  4. `cleave` (18f)  : Creative 2-beat combo — Beat 1: wide 2.5D horizontal Nine-Tusk Gore Cleave -> Beat 2: overhead-to-ground whipping Ringed-Trunk Cleave!
 *  5. `trumpet` (16f) : Majestic war-trumpet — head tilts skyward, trunk curls high above Dong Son crown blasting golden sonic waves, all 9 tusks blazing!
 */
export function buildVoichingaPose(
  bank: 'idle' | 'stomp' | 'charge' | 'cleave' | 'trumpet',
  frameIdx: number,
  totalFrames: number
): VoichingaPose {
  const phase = frameIdx / Math.max(1, totalFrames);
  const tau = phase * Math.PI * 2;

  const p: VoichingaPose = {
    phase,
    bodyLift: 0,
    bodyShiftX: 0,
    torsoPitch: 0,
    breathe: Math.sin(tau),
    tremble: 0,
    headPitch: 0,
    headShiftX: 0,
    earLFlap: 0,
    earRFlap: 0,
    trunkBaseRot: 0,
    trunkBend: 0,
    trunkWaveAmp: 0.45,
    trunkWavePhase: tau,
    trunkStretch: 1.0,
    tuskSpread: 0,
    tuskLCleaveRot: 0,
    tuskRCleaveRot: 0,
    tuskScaleX: 1.0,
    tuskGlow: 0.25 + 0.14 * Math.sin(tau),
    frontLegLRot: 0,
    frontLegLKnee: 0,
    frontLegLLift: 0,
    frontLegRRot: 0,
    frontLegRKnee: 0,
    frontLegRLift: 0,
    hindLegFarRot: 0,
    hindLegNearRot: 0,
    hindLegNearKnee: 0,
    tailWhipPhase: tau - 0.8,
    tailWhipAmp: 0.85,
    stompImpact: 0,
    tuskSmear: 0,
    trunkSmear: 0,
    trumpetIntensity: 0,
    chargeWind: 0,
  };

  if (bank === 'idle') {
    // Regal heavy mythic elephant idle preserving exact reference silhouette (front-left leg lifted mid-march!)
    const s = Math.sin(tau);
    const c = Math.cos(tau);
    p.bodyLift = -0.014 * Math.abs(s);
    p.bodyShiftX = c * 0.008;
    p.torsoPitch = s * 0.032;
    p.headPitch = -s * 0.045;
    p.earLFlap = -0.06 - Math.max(0, s) * 0.14;
    p.earRFlap = 0.06 + Math.max(0, s) * 0.16;
    p.trunkBaseRot = s * 0.12;
    p.trunkBend = c * 0.18;
    p.trunkWaveAmp = 0.55;
    p.trunkWavePhase = tau;
    p.tuskSpread = 0.03 + 0.03 * s;
    p.tuskGlow = 0.24 + 0.16 * (0.5 + 0.5 * s);
    // Rhythmic heavy march/stomp weight shift on raised front-left leg
    p.frontLegLRot = -0.05 + s * 0.14;
    p.frontLegLKnee = Math.max(0, s) * 0.16;
    p.frontLegLLift = -Math.max(0, s) * 0.032;
    p.frontLegRRot = -s * 0.06;
    p.hindLegNearRot = s * 0.07;
    p.hindLegFarRot = -s * 0.06;
    p.tailWhipPhase = tau * 2.0;
    p.tailWhipAmp = 1.05;
    return p;
  }

  if (bank === 'stomp') {
    // SEISMIC STOMP: deep brace (0..0.18) -> towering rear-up & high trunk curl (0.18..0.52) -> trembling apex hold (0.52..0.66) -> EXPLOSIVE SLAM (0.66..0.86) -> settle
    if (phase < 0.18) {
      const t = smoothstep(0, 1, phase / 0.18);
      p.bodyLift = 0.032 * t;
      p.torsoPitch = 0.09 * t;
      p.headPitch = 0.08 * t;
      p.earLFlap = 0.10 * t;
      p.earRFlap = -0.10 * t;
      p.trunkBaseRot = 0.14 * t;
      p.frontLegLRot = 0.12 * t;
      p.frontLegRRot = 0.12 * t;
      p.hindLegNearRot = -0.14 * t;
      p.tremble = 0.35 * t;
    } else if (phase < 0.54) {
      const t = smoothstep(0, 1, (phase - 0.18) / 0.36);
      p.bodyLift = 0.032 - 0.115 * t;
      p.bodyShiftX = 0.035 * t;
      p.torsoPitch = 0.09 - 0.31 * t;
      p.headPitch = 0.08 - 0.32 * t;
      p.earLFlap = -0.34 * t;
      p.earRFlap = 0.38 * t;
      p.trunkBaseRot = 0.14 - 0.72 * t;
      p.trunkBend = -0.78 * t;
      p.trunkWaveAmp = 0.85;
      p.tuskSpread = 0.16 * t;
      p.tuskGlow = 0.40 + 0.50 * t;
      // Both massive forelegs hoist high into the air!
      p.frontLegLRot = -0.36 * t;
      p.frontLegLKnee = 0.38 * t;
      p.frontLegLLift = -0.115 * t;
      p.frontLegRRot = -0.32 * t;
      p.frontLegRKnee = 0.34 * t;
      p.frontLegRLift = -0.095 * t;
      p.hindLegNearRot = 0.18 * t;
      p.hindLegNearKnee = 0.18 * t;
      p.hindLegFarRot = 0.16 * t;
      p.tremble = 0.35 + 0.55 * t;
      p.trumpetIntensity = 0.35 * t;
    } else if (phase < 0.68) {
      // Trembling delayed-gratification apex hold right before earth-shatter slam!
      const t = (phase - 0.54) / 0.14;
      p.bodyLift = -0.083 - 0.014 * t;
      p.bodyShiftX = 0.035;
      p.torsoPitch = -0.22 - 0.04 * t;
      p.headPitch = -0.24 - 0.05 * t;
      p.earLFlap = -0.36;
      p.earRFlap = 0.40;
      p.trunkBaseRot = -0.58 - 0.08 * t;
      p.trunkBend = -0.82;
      p.tuskSpread = 0.18;
      p.tuskGlow = 0.95;
      p.frontLegLRot = -0.38;
      p.frontLegLKnee = 0.42;
      p.frontLegLLift = -0.125;
      p.frontLegRRot = -0.34;
      p.frontLegRKnee = 0.38;
      p.frontLegRLift = -0.105;
      p.hindLegNearRot = 0.20;
      p.hindLegFarRot = 0.18;
      p.tremble = 1.0;
      p.trumpetIntensity = 0.55;
    } else if (phase < 0.86) {
      // EXPLOSIVE SEISMIC SLAM into the earth!
      const t = (phase - 0.68) / 0.18;
      const slam = 1 - Math.pow(1 - t, 2.8);
      p.bodyLift = -0.097 + 0.152 * slam;
      p.bodyShiftX = 0.035 - 0.065 * slam;
      p.torsoPitch = -0.26 + 0.42 * slam;
      p.headPitch = -0.29 + 0.44 * slam;
      p.earLFlap = -0.36 + 0.54 * slam;
      p.earRFlap = 0.40 - 0.52 * slam;
      p.trunkBaseRot = -0.66 + 0.88 * slam;
      p.trunkBend = -0.82 + 1.05 * slam;
      p.tuskSpread = 0.18 - 0.10 * slam;
      p.tuskGlow = 1.0;
      // Both golden-anklet forelegs hammer straight down!
      p.frontLegLRot = -0.38 + 0.52 * slam;
      p.frontLegLKnee = 0.42 * (1 - slam);
      p.frontLegLLift = -0.125 + 0.165 * slam;
      p.frontLegRRot = -0.34 + 0.48 * slam;
      p.frontLegRKnee = 0.38 * (1 - slam);
      p.frontLegRLift = -0.105 + 0.135 * slam;
      p.hindLegNearRot = 0.20 - 0.34 * slam;
      p.hindLegFarRot = 0.18 - 0.28 * slam;
      p.stompImpact = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      p.tremble = 0.85 * (1 - t);
      p.tailWhipAmp = 1.75;
    } else {
      const t = smoothstep(0, 1, (phase - 0.86) / 0.14);
      const inv = 1 - t;
      p.bodyLift = 0.055 * inv;
      p.bodyShiftX = -0.030 * inv;
      p.torsoPitch = 0.16 * inv;
      p.headPitch = 0.15 * inv;
      p.frontLegLLift = 0.040 * inv;
      p.frontLegRLift = 0.030 * inv;
      p.tuskGlow = 0.30 + 0.55 * inv;
      p.stompImpact = 0.25 * inv;
    }
    return p;
  }

  if (bank === 'charge') {
    // NINE-TUSK STAMPEDE CHARGE: Head lowered aggressively, all 9 tusks aimed forward gleaming gold, trunk coiled tight, pounding 4-leg gallop!
    const gallop = Math.sin(tau * 2.0);
    const gallopCos = Math.cos(tau * 2.0);
    p.bodyLift = 0.018 - Math.abs(gallop) * 0.042;
    p.bodyShiftX = -0.045 + gallopCos * 0.022;
    p.torsoPitch = 0.15 + gallop * 0.065;
    p.headPitch = 0.22 - gallop * 0.045;
    p.headShiftX = -0.032;
    // Ears pinned fiercely back during stampede!
    p.earLFlap = 0.26 + gallop * 0.08;
    p.earRFlap = -0.22 - gallop * 0.08;
    // Trunk tucked tight under chin while 9 tusks lead the gore!
    p.trunkBaseRot = 0.28 + gallop * 0.08;
    p.trunkBend = 0.42;
    p.trunkWaveAmp = 0.35;
    // All 9 tusks thrust forward & widened!
    p.tuskSpread = 0.14;
    p.tuskLCleaveRot = 0.14;
    p.tuskRCleaveRot = -0.14;
    p.tuskScaleX = 1.12;
    p.tuskGlow = 0.78 + 0.22 * (0.5 + 0.5 * gallop);
    // Thundering 4-leg quadruped stampede stride
    p.frontLegLRot = gallop * 0.36;
    p.frontLegLKnee = Math.max(0, -gallopCos) * 0.36;
    p.frontLegLLift = -Math.max(0, gallop) * 0.045;
    p.frontLegRRot = -gallop * 0.34;
    p.frontLegRKnee = Math.max(0, gallopCos) * 0.34;
    p.frontLegRLift = -Math.max(0, -gallop) * 0.042;
    p.hindLegNearRot = -gallop * 0.36;
    p.hindLegNearKnee = Math.max(0, gallopCos) * 0.30;
    p.hindLegFarRot = gallop * 0.34;
    p.tailWhipPhase = tau * 3.0;
    p.tailWhipAmp = 1.85;
    p.chargeWind = 0.85 + 0.15 * Math.abs(gallop);
    return p;
  }

  if (bank === 'cleave') {
    // CREATIVE 2-BEAT TUSK & TRUNK SWIPING CLEAVE!
    // 0.00..0.22: Coil head right & draw tusks back in delayed windup
    // 0.22..0.48: BEAT 1 — EXPLOSIVE 2.5D WIDE NINE-TUSK HORIZONTAL GORE CLEAVE!
    // 0.48..0.64: Hoist muscular ringed trunk high overhead & stretch taut
    // 0.64..0.88: BEAT 2 — COLOSSAL RINGED TRUNK-WHIP CLEAVE across the foreground!
    // 0.88..1.00: Heavy settle back to regal idle
    if (phase < 0.22) {
      const t = smoothstep(0, 1, phase / 0.22);
      p.bodyShiftX = 0.045 * t;
      p.torsoPitch = -0.10 * t;
      p.headPitch = -0.12 * t;
      p.headShiftX = 0.048 * t;
      p.earLFlap = -0.20 * t;
      p.earRFlap = 0.28 * t;
      p.tuskSpread = -0.06 * t;
      p.tuskLCleaveRot = 0.28 * t;
      p.tuskRCleaveRot = 0.24 * t;
      p.tuskScaleX = 1.0 - 0.10 * t;
      p.tuskGlow = 0.45 + 0.50 * t;
      p.trunkBaseRot = 0.26 * t;
      p.trunkBend = 0.34 * t;
      p.tremble = 0.60 * t;
      p.frontLegLRot = -0.18 * t;
    } else if (phase < 0.48) {
      // BEAT 1: WIDE 2.5D NINE-TUSK GORE CLEAVE!
      const t = (phase - 0.22) / 0.26;
      const snap = 1 - Math.pow(1 - t, 2.6);
      const wideEnv = Math.sin(t * Math.PI);
      p.bodyLift = -0.025 * wideEnv;
      p.bodyShiftX = 0.045 - 0.115 * snap;
      p.torsoPitch = -0.10 + 0.24 * snap;
      p.headPitch = -0.12 + 0.30 * snap;
      p.headShiftX = 0.048 - 0.125 * snap;
      p.earLFlap = -0.20 - 0.18 * wideEnv;
      p.earRFlap = 0.28 + 0.14 * wideEnv;
      p.tuskSpread = 0.28 * wideEnv;
      p.tuskLCleaveRot = 0.28 - 0.72 * snap;
      p.tuskRCleaveRot = 0.24 - 0.66 * snap;
      p.tuskScaleX = 0.90 + 0.36 * wideEnv;
      p.tuskGlow = 1.0;
      p.tuskSmear = wideEnv;
      p.trunkBaseRot = 0.26 - 0.52 * snap;
      p.trunkBend = 0.34 - 0.62 * snap;
      p.frontLegLRot = -0.18 + 0.42 * snap;
      p.frontLegRRot = -0.16 * snap;
      p.tailWhipAmp = 1.6;
    } else if (phase < 0.64) {
      // Coiling trunk high overhead for Beat 2 whip-cleave!
      const t = smoothstep(0, 1, (phase - 0.48) / 0.16);
      p.bodyLift = -0.048 * t;
      p.bodyShiftX = -0.070 + 0.095 * t;
      p.torsoPitch = 0.14 - 0.28 * t;
      p.headPitch = 0.18 - 0.38 * t;
      p.headShiftX = -0.077 + 0.085 * t;
      p.earLFlap = -0.32 * t;
      p.earRFlap = 0.36 * t;
      p.trunkBaseRot = -0.26 - 0.88 * t;
      p.trunkBend = -0.28 - 0.88 * t;
      p.trunkStretch = 1.0 + 0.18 * t;
      p.trunkWaveAmp = 1.2;
      p.tuskGlow = 0.85;
      p.tremble = 0.65 * t;
      p.frontLegLLift = -0.06 * t;
    } else if (phase < 0.88) {
      // BEAT 2: EXPLOSIVE RINGED TRUNK-WHIP CLEAVE!
      const t = (phase - 0.64) / 0.24;
      const snap = 1 - Math.pow(1 - t, 2.5);
      const whipEnv = Math.sin(t * Math.PI);
      p.bodyLift = -0.048 + 0.085 * snap;
      p.bodyShiftX = 0.025 - 0.085 * snap;
      p.torsoPitch = -0.14 + 0.32 * snap;
      p.headPitch = -0.20 + 0.40 * snap;
      p.headShiftX = 0.008 - 0.065 * snap;
      p.earLFlap = -0.32 + 0.48 * snap;
      p.earRFlap = 0.36 - 0.42 * snap;
      // Trunk lashes violently from overhead (-1.14) down & across (+0.62) with elastic stretch!
      p.trunkBaseRot = -1.14 + 1.76 * snap;
      p.trunkBend = -1.16 + 1.88 * snap;
      p.trunkStretch = 1.18 + 0.10 * whipEnv;
      p.trunkWaveAmp = 2.1 * whipEnv;
      p.trunkWavePhase = tau * 3.5;
      p.trunkSmear = whipEnv;
      p.tuskSpread = 0.14 * whipEnv;
      p.tuskGlow = 0.90;
      p.frontLegLRot = 0.24 * snap;
      p.frontLegLLift = -0.06 + 0.08 * snap;
      p.stompImpact = whipEnv * 0.45;
      p.tailWhipAmp = 1.9;
    } else {
      const t = smoothstep(0, 1, (phase - 0.88) / 0.12);
      const inv = 1 - t;
      p.bodyLift = 0.037 * inv;
      p.bodyShiftX = -0.060 * inv;
      p.torsoPitch = 0.18 * inv;
      p.headPitch = 0.20 * inv;
      p.trunkBaseRot = 0.62 * inv;
      p.trunkBend = 0.72 * inv;
      p.trunkStretch = 1.0 + 0.18 * inv;
      p.tuskGlow = 0.30 + 0.50 * inv;
    }
    return p;
  }

  // bank === 'trumpet' (16f): MAJESTIC WAR-TRUMPET — Trunk curled high skyward, Dong Son crown & all 9 tusks blazing!
  if (phase < 0.26) {
    const t = smoothstep(0, 1, phase / 0.26);
    p.bodyLift = 0.025 * t;
    p.torsoPitch = 0.08 * t;
    p.headPitch = 0.08 * t;
    p.trunkBaseRot = 0.16 * t;
    p.tremble = 0.45 * t;
    p.tuskGlow = 0.35 + 0.35 * t;
  } else if (phase < 0.78) {
    const t = (phase - 0.26) / 0.52;
    const env = Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.88);
    p.bodyLift = -0.062 * env;
    p.torsoPitch = -0.22 * env;
    p.headPitch = -0.34 * env;
    p.earLFlap = -0.40 * env;
    p.earRFlap = 0.42 * env;
    // Trunk curls high overhead in iconic trumpeting arc!
    p.trunkBaseRot = -0.96 * env;
    p.trunkBend = -1.05 * env;
    p.trunkStretch = 1.0 + 0.12 * env;
    p.trunkWaveAmp = 1.1 * env;
    p.trunkWavePhase = tau * 3.0;
    p.tuskSpread = 0.24 * env;
    p.tuskScaleX = 1.0 + 0.14 * env;
    p.tuskGlow = 0.65 + 0.35 * env;
    p.frontLegLRot = -0.26 * env;
    p.frontLegLKnee = 0.30 * env;
    p.frontLegLLift = -0.075 * env;
    p.hindLegNearRot = 0.16 * env;
    p.tremble = 0.85 * env;
    p.trumpetIntensity = env;
    p.tailWhipPhase = tau * 3.0;
    p.tailWhipAmp = 1.75;
  } else {
    const t = smoothstep(0, 1, (phase - 0.78) / 0.22);
    const inv = 1 - t;
    p.bodyLift = -0.024 * inv;
    p.torsoPitch = -0.10 * inv;
    p.headPitch = -0.14 * inv;
    p.trunkBaseRot = -0.38 * inv;
    p.trunkBend = -0.40 * inv;
    p.tuskSpread = 0.10 * inv;
    p.tuskGlow = 0.30 + 0.45 * inv;
    p.trumpetIntensity = 0.24 * inv;
  }
  return p;
}

export function encodeVoichingaFrame(grid: RiggedVoichingaGrid): CompactVoichingaFrame {
  const r: Array<[number, Array<[number, string, string]>]> = [];
  const hex = '0123456789abcdef';
  for (let row = 0; row < grid.rows; row++) {
    const line = grid.lines[row];
    const spans: Array<[number, string, string]> = [];
    let col = 0;
    while (col < grid.cols) {
      while (col < grid.cols && line[col] === ' ') col++;
      if (col >= grid.cols) break;
      const start = col;
      let text = '';
      let codes = '';
      while (col < grid.cols && line[col] !== ' ') {
        text += line[col];
        codes += hex[grid.paletteCodes[row * grid.cols + col] & 15];
        col++;
      }
      spans.push([start, text, codes]);
    }
    if (spans.length > 0) r.push([row, spans]);
  }
  return {
    w: grid.cols,
    h: grid.rows,
    r,
    trunkTip: [
      Number(grid.trunkTipOrigin[0].toFixed(4)),
      Number(grid.trunkTipOrigin[1].toFixed(4)),
    ],
    tuskApex: [
      Number(grid.tuskApexOrigin[0].toFixed(4)),
      Number(grid.tuskApexOrigin[1].toFixed(4)),
    ],
    stompFoot: [
      Number(grid.stompFootOrigin[0].toFixed(4)),
      Number(grid.stompFootOrigin[1].toFixed(4)),
    ],
    crown: [
      Number(grid.crownOrigin[0].toFixed(4)),
      Number(grid.crownOrigin[1].toFixed(4)),
    ],
    chest: [
      Number(grid.chestOrigin[0].toFixed(4)),
      Number(grid.chestOrigin[1].toFixed(4)),
    ],
  };
}

export interface VoichingaBanks {
  idle: CompactVoichingaFrame[];
  stomp: CompactVoichingaFrame[];
  charge: CompactVoichingaFrame[];
  cleave: CompactVoichingaFrame[];
  trumpet: CompactVoichingaFrame[];
}

export function buildAllVoichingaBanks(asset?: VoichingaSourceAsset): VoichingaBanks {
  const src = asset || loadVoichingaSourceAsset();
  const buildBank = (
    bank: keyof VoichingaBanks,
    count: number
  ): CompactVoichingaFrame[] => {
    const out: CompactVoichingaFrame[] = [];
    for (let i = 0; i < count; i++) {
      const pose = buildVoichingaPose(bank, i, count);
      const grid = renderRiggedVoichingaFrame(src, pose);
      out.push(encodeVoichingaFrame(grid));
    }
    return out;
  };

  return {
    idle: buildBank('idle', 16),
    stomp: buildBank('stomp', 18),
    charge: buildBank('charge', 16),
    cleave: buildBank('cleave', 18),
    trumpet: buildBank('trumpet', 16),
  };
}

/**
 * Generates a 48-frame plain ASCII `.txt` asset (`public/assets/aistudio/voichinga_48f.txt`)
 * matching the exact `FRAME 1..48` format of all other Mythic Boss Forge bosses.
 */
export function generateVoichingaTxt48(
  asset?: VoichingaSourceAsset,
  frameCount = 48
): string {
  const src = asset || loadVoichingaSourceAsset();
  const total = Math.max(1, frameCount);
  const blocks: string[] = [];
  for (let i = 0; i < total; i++) {
    const pose = buildVoichingaPose('idle', i, total);
    const grid = renderRiggedVoichingaFrame(src, pose);
    blocks.push(`FRAME ${i + 1}\n` + grid.lines.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

export function generateVoichingaBossHtml(options?: {
  title?: string;
  subtitle?: string;
  banks?: VoichingaBanks;
}): string {
  const title = options?.title?.trim() || 'VOI CHÍN NGÀ — VOICHINGA';
  const subtitle = options?.subtitle?.trim() || 'NINE-TUSKED SOVEREIGN OF TẢN VIÊN';
  const banks = options?.banks || buildAllVoichingaBanks();

  const payload = {
    meta: {
      creature: 'voichinga-nine-tusk',
      title,
      subtitle,
      cols: VOICHINGA_COLS,
      rows: VOICHINGA_ROWS,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      inks: [...VOICHINGA_INKS],
    },
    banks,
  };

  const jsonPayload = safeJsonForScriptTag(JSON.stringify(payload));
  const safeTitle = escapeHtmlText(title);
  const safeSubtitle = escapeHtmlText(subtitle);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>${safeTitle} — ${safeSubtitle}</title>
  <link id="wp-boss-favicon" rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23070b12'/%3E%3Cpath d='M12 40 Q26 48 32 30 Q38 48 52 40' stroke='%23f2bc46' stroke-width='5' stroke-linecap='round' fill='none'/%3E%3Ccircle cx='32' cy='24' r='7' fill='%23ede0c2'/%3E%3C/svg%3E" />
  <style>
    :root {
      --bg-center: #0e1622;
      --bg-edge: #04070c;
      --accent: #f2bc46;
      --accent-jade: #32a89d;
      --accent-rgb: 242, 188, 70;
      --flash: 0;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      width: 100%;
      height: 100%;
      background:
        radial-gradient(circle at 50% 44%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 22% 76%, rgba(50, 168, 157, 0.12) 0%, transparent 48%),
        radial-gradient(circle at 80% 24%, rgba(var(--accent-rgb), 0.10) 0%, transparent 48%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f6efe0;
      user-select: none;
      -webkit-user-select: none;
    }

    #boss-canvas {
      position: fixed;
      top: 47%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 5;
      background: transparent;
      pointer-events: auto;
      transition: opacity 0.35s ease;
    }

    #arena-fx {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      z-index: 8;
      pointer-events: none;
    }

    .overlay {
      position: fixed;
      inset: 0;
      z-index: 20;
      background: radial-gradient(circle at center, transparent 42%, rgba(4, 7, 12, 0.72) 100%);
      pointer-events: none;
      opacity: 0.92;
      transition: opacity 0.35s ease;
    }

    .flash-overlay {
      position: fixed;
      inset: 0;
      z-index: 18;
      background: radial-gradient(circle at var(--flash-x, 50%) var(--flash-y, 45%), rgba(255, 240, 168, 0.82), rgba(242, 188, 70, 0.38) 38%, transparent 72%);
      opacity: var(--flash);
      pointer-events: none;
    }

    .progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      height: 3px;
      width: 0%;
      background: linear-gradient(90deg, #32a89d, #f2bc46, #fff0a8);
      box-shadow: 0 0 12px rgba(242, 188, 70, 0.75);
      z-index: 100;
      transition: width 0.25s linear;
    }

    .narrative {
      position: fixed;
      top: 22px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 60;
      font-size: clamp(11px, 1.35vw, 15px);
      font-weight: 700;
      letter-spacing: 0.26em;
      text-transform: uppercase;
      color: #f6efe0;
      text-shadow: 0 0 18px rgba(242, 188, 70, 0.75), 0 2px 6px rgba(0, 0, 0, 0.92);
      white-space: nowrap;
      pointer-events: none;
      text-align: center;
    }

    .narrative[data-tone="danger"] {
      color: #fff0a8;
      text-shadow: 0 0 22px rgba(242, 188, 70, 0.95), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="jade"] {
      color: #96fff0;
      text-shadow: 0 0 20px rgba(50, 168, 157, 0.92), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="success"] {
      color: #ede0c2;
      text-shadow: 0 0 22px rgba(255, 240, 168, 0.75);
    }

    .matrix-image {
      position: fixed;
      top: 0;
      left: 0;
      z-index: 30;
      pointer-events: none;
      transform-origin: center center;
    }

    .ws-shattered {
      opacity: 0.22 !important;
      filter: grayscale(0.75) !important;
    }
  </style>
</head>
<body>
  <div class="progress-bar" id="progressBar"></div>
  <div class="narrative" id="narrative">${safeTitle}</div>
  <canvas id="boss-canvas"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="flash-overlay"></div>
  <div class="overlay"></div>

  <script>
    window.__VOICHINGA_DATA__ = JSON.parse(${jsonPayload});
  </script>

  <script>
    (function () {
      const state = { lastNow: 0, accumulated: 0, paused: false };
      window.WPBossTime = {
        tick(now) {
          if (state.paused) {
            state.lastNow = now;
            return { dt: 0, step: 0, paused: true, total: state.accumulated };
          }
          if (!state.lastNow) state.lastNow = now;
          const rawDt = Math.max(0, Math.min(0.05, (now - state.lastNow) / 1000));
          state.lastNow = now;
          state.accumulated += rawDt;
          return { dt: rawDt, step: rawDt * 60, paused: false, total: state.accumulated };
        },
        setPaused(p) { state.paused = Boolean(p); },
        reset() { state.accumulated = 0; state.lastNow = 0; }
      };
    })();
  </script>

  <script>
    (function () {
      const DATA = window.__VOICHINGA_DATA__;
      const INKS = DATA.meta.inks;
      const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace';
      const BASE_W = 1280;
      const BASE_H = 880;

      const canvas = document.getElementById('boss-canvas');
      canvas.width = BASE_W;
      canvas.height = BASE_H;
      const ctx = canvas.getContext('2d');

      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');

      const progBar = document.getElementById('progressBar');
      const narrEl = document.getElementById('narrative');

      // Procedural Web Audio SFX (elephant war-trumpet, seismic bass stomp, ivory-gold cleave)
      let audioCtx = null;
      function unlockAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      }
      window.addEventListener('pointerdown', unlockAudio, { passive: true });

      function playSfx(kind) {
        if (!audioCtx || audioCtx.state !== 'running') return;
        const now = audioCtx.currentTime;
        try {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          if (kind === 'stomp') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(115, now);
            osc.frequency.exponentialRampToValueAtTime(28, now + 0.34);
            gain.gain.setValueAtTime(0.28, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
            osc.start(now);
            osc.stop(now + 0.40);
          } else if (kind === 'trumpet') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);
            osc.frequency.exponentialRampToValueAtTime(360, now + 0.55);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
            osc.start(now);
            osc.stop(now + 0.60);
          } else if (kind === 'cleave') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(640, now);
            osc.frequency.exponentialRampToValueAtTime(160, now + 0.22);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now);
            osc.stop(now + 0.27);
          } else if (kind === 'charge') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(92, now);
            osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
            osc.start(now);
            osc.stop(now + 0.32);
          }
        } catch (e) {}
      }

      // Custom canvas-baked Voi Chin Nga projectile sprites (zero external 404s!)
      const spriteCache = {};
      (function bakeProjectileSprites() {
        function makeSprite(drawFn, w, h) {
          const s = w || 128;
          const sh = h || s;
          const c = document.createElement('canvas');
          c.width = s;
          c.height = sh;
          const o = c.getContext('2d');
          drawFn(o, s, sh);
          return c.toDataURL('image/png');
        }

        // 1: Curved Ivory-Gold Tusk Blade Crescent (1 for each of the 9 tusks!)
        spriteCache.tuskCrescent = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#f2bc46';
          o.shadowBlur = 14;
          o.fillStyle = '#f2bc46';
          o.beginPath();
          o.arc(-6, 0, 48, -Math.PI * 0.44, Math.PI * 0.44);
          o.arc(-20, 0, 42, Math.PI * 0.40, -Math.PI * 0.40, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#ede0c2';
          o.beginPath();
          o.arc(-8, 0, 42, -Math.PI * 0.36, Math.PI * 0.36);
          o.arc(-18, 0, 38, Math.PI * 0.34, -Math.PI * 0.34, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(-5, 0, 45, -Math.PI * 0.22, Math.PI * 0.22);
          o.arc(-9, 0, 42, Math.PI * 0.20, -Math.PI * 0.20, true);
          o.closePath();
          o.fill();
          o.restore();
        }, 128, 128);

        // 2: Sweeping Ringed Trunk-Whip Jade-Gold Shock Arc
        spriteCache.trunkWhip = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#32a89d';
          o.shadowBlur = 18;
          o.fillStyle = '#32a89d';
          o.beginPath();
          o.arc(-10, 0, 54, -Math.PI * 0.48, Math.PI * 0.48);
          o.arc(-24, 0, 46, Math.PI * 0.44, -Math.PI * 0.44, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#96fff0';
          o.beginPath();
          o.arc(-8, 0, 48, -Math.PI * 0.36, Math.PI * 0.36);
          o.arc(-18, 0, 42, Math.PI * 0.34, -Math.PI * 0.34, true);
          o.closePath();
          o.fill();
          o.strokeStyle = '#fff0a8';
          o.lineWidth = 3;
          o.beginPath();
          o.arc(-12, 0, 45, -Math.PI * 0.32, Math.PI * 0.32);
          o.stroke();
          o.restore();
        }, 136, 136);

        // 3: Seismic Earth-Shatter Mountain Boulder Shard
        spriteCache.boulderShard = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#f2bc46';
          o.shadowBlur = 12;
          o.fillStyle = '#4a556c';
          o.strokeStyle = '#f2bc46';
          o.lineWidth = 3.5;
          o.beginPath();
          o.moveTo(36, 0);
          o.lineTo(8, -22);
          o.lineTo(-26, -16);
          o.lineTo(-36, 4);
          o.lineTo(-14, 24);
          o.lineTo(18, 18);
          o.closePath();
          o.fill();
          o.stroke();
          o.strokeStyle = '#96fff0';
          o.lineWidth = 2.4;
          o.beginPath();
          o.moveTo(-16, -6);
          o.lineTo(6, 2);
          o.lineTo(24, 0);
          o.stroke();
          o.restore();
        }, 96, 96);

        // 4: Sacred Gold-Banded Ivory Spirit Tusk Lance
        spriteCache.spiritTusk = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#f2bc46';
          o.shadowBlur = 14;
          o.fillStyle = '#ede0c2';
          o.beginPath();
          o.moveTo(42, 0);
          o.quadraticCurveTo(10, -14, -34, -10);
          o.lineTo(-36, 10);
          o.quadraticCurveTo(10, 14, 42, 0);
          o.closePath();
          o.fill();
          // Twin hammered Dong Son gold rings around spirit tusk
          o.fillStyle = '#f2bc46';
          o.fillRect(-24, -11, 8, 22);
          o.fillRect(-8, -10, 7, 20);
          o.fillStyle = '#fff0a8';
          o.fillRect(-22, -11, 3, 22);
          o.fillRect(-6, -10, 3, 20);
          o.restore();
        }, 104, 104);

        // 5: Seismic Gold-Jade Impact Spark
        spriteCache.impactSpark = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#fff0a8';
          o.shadowBlur = 12;
          o.fillStyle = '#f2bc46';
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const r = i % 2 === 0 ? 32 : 11;
            if (i === 0) o.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else o.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          o.closePath();
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(0, 0, 10, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 84, 84);
      })();

      // Offscreen ASCII frame baker (identical crisp performance to Black Blade)
      const bankKeys = ['idle', 'stomp', 'charge', 'cleave', 'trumpet'];
      const bakedBanks = { idle: [], stomp: [], charge: [], cleave: [], trumpet: [] };

      function bakeFrame(frame) {
        const off = document.createElement('canvas');
        off.width = BASE_W;
        off.height = BASE_H;
        const octx = off.getContext('2d');
        const cols = frame.w;
        const rows = frame.h;
        const charW = BASE_W / cols;
        const lineH = BASE_H / rows;
        const fontSize = Math.min(charW / DATA.meta.monoWidthRatio, lineH / DATA.meta.monoLineHeightRatio) * 1.06;
        octx.font = '700 ' + fontSize.toFixed(2) + 'px ' + MONO_STACK;
        octx.textBaseline = 'top';
        octx.textAlign = 'left';

        const rList = frame.r || [];
        for (let i = 0; i < rList.length; i++) {
          const rowIdx = rList[i][0];
          const spans = rList[i][1];
          const py = rowIdx * lineH;
          for (let j = 0; j < spans.length; j++) {
            const startCol = spans[j][0];
            const text = spans[j][1];
            const codes = spans[j][2];
            let runStart = 0;
            let runCode = codes[0];
            for (let k = 1; k <= text.length; k++) {
              if (k === text.length || codes[k] !== runCode) {
                const inkIdx = parseInt(runCode, 16) & 15;
                octx.fillStyle = INKS[inkIdx] || '#ede0c2';
                octx.fillText(text.slice(runStart, k), (startCol + runStart) * charW, py);
                if (k < text.length) {
                  runStart = k;
                  runCode = codes[k];
                }
              }
            }
          }
        }
        return {
          canvas: off,
          trunkTip: frame.trunkTip,
          tuskApex: frame.tuskApex,
          stompFoot: frame.stompFoot,
          crown: frame.crown,
          chest: frame.chest
        };
      }

      let vw = window.innerWidth;
      let vh = window.innerHeight;
      let layout = { dispW: 720, dispH: 495, homeX: vw * 0.5, homeY: vh * 0.48, arenaScale: 1 };

      function computeLayout() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        fxCanvas.width = vw;
        fxCanvas.height = vh;
        const aspect = BASE_W / BASE_H;
        const maxW = vw * 0.86;
        const maxH = vh * 0.82;
        let dispW = Math.min(maxW, maxH * aspect);
        let dispH = dispW / aspect;
        layout = {
          dispW: Math.round(dispW),
          dispH: Math.round(dispH),
          homeX: vw * 0.5,
          homeY: vh * 0.49,
          arenaScale: Math.max(0.62, Math.min(1.25, Math.min(vw, vh) / 760))
        };
        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
      }
      computeLayout();
      window.addEventListener('resize', computeLayout);

      // Boss & Arena State
      const TOTAL_DURATION = 480;
      const phases = [
        { time: 0, cooldown: 2.5, text: 'VOI CHÍN NGÀ AWAKENS ON TẢN VIÊN PEAK' },
        { time: 38, cooldown: 2.2, text: 'EARTH TREMBLES BENEATH GOLDEN BELL ANKLETS' },
        { time: 82, cooldown: 2.0, text: 'NINE SACRED TUSKS LOWER FOR THE STAMPEDE' },
        { time: 132, cooldown: 1.85, text: 'TRUNK AND IVORY CLEAVE THE MOUNTAIN MIST' },
        { time: 190, cooldown: 1.65, text: 'SONIC WAR-TRUMPET SHAKES THE HEAVENS' },
        { time: 255, cooldown: 1.45, text: 'NINE-TUSK SOVEREIGN ENTERS FURY' },
        { time: 330, cooldown: 1.25, text: 'TẢN VIÊN CATACLYSM — UNBROKEN MIGHT' },
        { time: 405, cooldown: 1.0, text: 'FINAL STAND OF VOI CHÍN NGÀ' }
      ];

      let bossX = layout.homeX;
      let bossY = layout.homeY;
      let bossFacing = 1; // 1 = natural left-facing artwork, -1 = mirrored right-facing
      let bossState = 'idle';
      let animBank = 'idle';
      let animIdx = 0;
      let executeThrottle = 0;
      let gameTime = 0;
      let standaloneTime = 0;
      let prePhaseActive = true;
      let timelineStarted = false;
      let isBossDead = false;
      let currentPhase = -1;
      let nextAttackTime = 2.0;
      let screenShake = 0;
      let flashAmt = 0;

      // Pattern beat trackers & charge physics
      let stompBeat = 0;
      let chargeBeat = 0;
      let chargeStart = { x: 0, y: 0 };
      let chargeEnd = { x: 0, y: 0 };
      let chargeAngle = 0;
      let chargeDashing = false;
      let chargeDashProg = 0;
      let cleaveBeat = 0;
      let trumpetBeat = 0;

      const mimics = [];
      const activeZones = [];
      const zoneFlashes = [];
      const fissureLanes = [];
      const chargeCorridors = [];
      const shockRings = [];
      const glintSparks = [];
      const dustMotes = [];

      function getPlayerPos() {
        const g = window.game;
        if (g && g.player && typeof g.player.x === 'number' && typeof g.player.y === 'number') {
          return { x: g.player.x, y: g.player.y };
        }
        return { x: vw * 0.5 + Math.cos(standaloneTime * 0.7) * vw * 0.24, y: vh * 0.76 };
      }

      function getCurrentEntry() {
        const arr = bakedBanks[animBank];
        if (!arr || arr.length === 0) return bakedBanks.idle[0] || null;
        return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(animIdx)))];
      }

      function mapAnchor(nx, ny) {
        const effX = bossFacing === -1 ? 1 - nx : nx;
        return {
          x: bossX + (effX - 0.5) * layout.dispW,
          y: bossY + (ny - 0.5) * layout.dispH
        };
      }

      function getTrunkTipPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.trunkTip[0], e.trunkTip[1]) : { x: bossX, y: bossY };
      }
      function getTuskApexPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.tuskApex[0], e.tuskApex[1]) : { x: bossX, y: bossY };
      }
      function getStompFootPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.stompFoot[0], e.stompFoot[1]) : { x: bossX, y: bossY + layout.dispH * 0.25 };
      }
      function getChestPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.chest[0], e.chest[1]) : { x: bossX, y: bossY };
      }

      function setFlash(intensity, fx, fy) {
        flashAmt = Math.max(flashAmt, intensity);
        if (fx != null) document.documentElement.style.setProperty('--flash-x', ((fx / vw) * 100).toFixed(1) + '%');
        if (fy != null) document.documentElement.style.setProperty('--flash-y', ((fy / vh) * 100).toFixed(1) + '%');
      }

      function spawnGlint(x, y, maxR) {
        glintSparks.push({ x, y, life: 18, maxLife: 18, maxR: (maxR || 76) * layout.arenaScale });
      }

      function buildCrescentPoly(cx, cy, rOuter, rInner, centerAng, halfArc) {
        const pts = [];
        const steps = 20;
        for (let i = 0; i <= steps; i++) {
          const a = centerAng - halfArc + (i / steps) * (halfArc * 2);
          pts.push({ x: cx + Math.cos(a) * rOuter, y: cy + Math.sin(a) * rOuter });
        }
        for (let i = steps; i >= 0; i--) {
          const a = centerAng - halfArc + (i / steps) * (halfArc * 2);
          pts.push({ x: cx + Math.cos(a) * rInner, y: cy + Math.sin(a) * rInner });
        }
        return pts;
      }

      function buildCirclePoly(cx, cy, rad, segs) {
        const pts = [];
        const n = segs || 28;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
        }
        return pts;
      }

      function pointInPoly(px, py, pts) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i].x, yi = pts[i].y;
          const xj = pts[j].x, yj = pts[j].y;
          const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-6) + xi);
          if (intersect) inside = !inside;
        }
        return inside;
      }

      function queueDangerZone(kind, pts, cx, cy, warnFrames, color, onDetonate) {
        activeZones.push({
          kind,
          pts,
          cx,
          cy,
          warnFrames,
          maxWarn: warnFrames,
          color: color || '#f2bc46',
          glinted: false,
          onDetonate: onDetonate || null
        });
      }

      function detonateDangerZone(z) {
        zoneFlashes.push({ kind: z.kind, pts: z.pts, cx: z.cx, cy: z.cy, life: 20, maxLife: 20, color: z.color });
        setFlash(0.72, z.cx, z.cy);
        screenShake = Math.max(screenShake, 14);
        shockRings.push({ x: z.cx, y: z.cy, r0: 20, r1: 210 * layout.arenaScale, life: 24, maxLife: 24, color: z.color || '#f2bc46' });

        let minX = vw, maxX = 0, minY = vh, maxY = 0;
        for (let i = 0; i < z.pts.length; i++) {
          if (z.pts[i].x < minX) minX = z.pts[i].x;
          if (z.pts[i].x > maxX) maxX = z.pts[i].x;
          if (z.pts[i].y < minY) minY = z.pts[i].y;
          if (z.pts[i].y > maxY) maxY = z.pts[i].y;
        }
        const stepPx = Math.max(72, Math.round(88 * layout.arenaScale));
        let spawned = 0;
        for (let y = minY + stepPx * 0.45; y <= maxY - stepPx * 0.35 && spawned < 8; y += stepPx) {
          for (let x = minX + stepPx * 0.45; x <= maxX - stepPx * 0.35 && spawned < 8; x += stepPx) {
            if (pointInPoly(x, y, z.pts)) {
              spawnProjectile('impact_spark', x, y, Math.random() * Math.PI * 2, 0, {
                size: Math.round(50 * layout.arenaScale),
                life: 14,
                spin: 0.16
              });
              spawned++;
            }
          }
        }
        if (typeof z.onDetonate === 'function') z.onDetonate(z);
      }

      function spawnProjectile(kind, ox, oy, angle, speed, opts) {
        if (isBossDead || mimics.length > 175) return null;
        const cfg = opts || {};
        const img = document.createElement('img');
        let src = spriteCache.boulderShard;
        let size = Math.round(66 * layout.arenaScale);
        let life = 200;
        let spin = 0;

        if (kind === 'tusk_crescent') {
          src = spriteCache.tuskCrescent;
          size = Math.round(108 * layout.arenaScale);
          life = 175;
        } else if (kind === 'trunk_whip') {
          src = spriteCache.trunkWhip;
          size = Math.round(142 * layout.arenaScale);
          life = 165;
        } else if (kind === 'spirit_tusk') {
          src = spriteCache.spiritTusk;
          size = Math.round(86 * layout.arenaScale);
          life = 185;
        } else if (kind === 'impact_spark') {
          src = spriteCache.impactSpark;
          size = Math.round(50 * layout.arenaScale);
          life = 14;
          spin = 0.16;
        } else {
          src = spriteCache.boulderShard;
          size = Math.round(64 * layout.arenaScale);
          life = 195;
          spin = 0.08;
        }

        if (cfg.size) size = cfg.size;
        if (cfg.life) life = cfg.life;
        if (cfg.spin != null) spin = cfg.spin;

        img.src = src;
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.style.width = size + 'px';
        img.style.height = size + 'px';
        img.style.transform = 'translate3d(' + (ox - size * 0.5).toFixed(1) + 'px,' + (oy - size * 0.5).toFixed(1) + 'px,0) rotate(' + angle.toFixed(3) + 'rad)';
        img.style.zIndex = String(Math.floor(1000 + Math.random() * 60));
        document.body.appendChild(img);

        const m = {
          el: img,
          x: ox,
          y: oy,
          vx: Math.cos(angle) * speed * layout.arenaScale,
          vy: Math.sin(angle) * speed * layout.arenaScale,
          w: size,
          h: size,
          angle,
          spin,
          life,
          maxLife: life,
          age: 0,
          kind,
          gravity: cfg.gravity || 0,
          trail: cfg.trail ? [{ x: ox, y: oy }] : null
        };
        mimics.push(m);
        return m;
      }

      function clearDynamicEntities() {
        for (let i = mimics.length - 1; i >= 0; i--) {
          if (mimics[i].el && mimics[i].el.isConnected) mimics[i].el.remove();
        }
        mimics.length = 0;
        activeZones.length = 0;
        zoneFlashes.length = 0;
        fissureLanes.length = 0;
        chargeCorridors.length = 0;
        shockRings.length = 0;
        glintSparks.length = 0;
        stompBeat = 0;
        chargeBeat = 0;
        chargeDashing = false;
        chargeDashProg = 0;
        cleaveBeat = 0;
        trumpetBeat = 0;
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearDynamicEntities();
        executeThrottle = 0;
        const pp = getPlayerPos();
        bossFacing = pp.x > bossX + 32 ? -1 : 1;

        if (pat === 'seismic_stomp') {
          bossState = 'seismic_stomp';
          animBank = 'stomp';
          animIdx = 0;
          stompBeat = 0;
          if (narrEl) { narrEl.innerText = 'VOI CHÍN NGÀ: SEISMIC EARTH-SHATTER STOMP'; narrEl.dataset.tone = 'danger'; }
        } else if (pat === 'tusk_charge') {
          bossState = 'tusk_charge';
          animBank = 'charge';
          animIdx = 0;
          chargeBeat = 0;
          chargeDashing = false;
          if (narrEl) { narrEl.innerText = 'VOI CHÍN NGÀ: NINE-TUSK STAMPEDE CHARGE'; narrEl.dataset.tone = 'danger'; }
        } else if (pat === 'trunk_tusk_cleave') {
          bossState = 'trunk_tusk_cleave';
          animBank = 'cleave';
          animIdx = 0;
          cleaveBeat = 0;
          if (narrEl) { narrEl.innerText = 'VOI CHÍN NGÀ: NINE-TUSK & TRUNK-WHIP CLEAVE'; narrEl.dataset.tone = 'jade'; }
        } else if (pat === 'trumpet_barrage') {
          bossState = 'trumpet_barrage';
          animBank = 'trumpet';
          animIdx = 0;
          trumpetBeat = 0;
          if (narrEl) { narrEl.innerText = 'VOI CHÍN NGÀ: ROYAL WAR-TRUMPET CROWN'; narrEl.dataset.tone = 'jade'; }
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearDynamicEntities();
        canvas.style.opacity = '0.24';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.innerText = 'THE NINE-TUSKED SOVEREIGN BOWS IN HONOR';
          narrEl.dataset.tone = 'success';
        }
      }

      function resetEncounter() {
        computeLayout();
        isBossDead = false;
        prePhaseActive = true;
        timelineStarted = false;
        gameTime = 0;
        standaloneTime = 0;
        currentPhase = -1;
        bossState = 'idle';
        animBank = 'idle';
        animIdx = 0;
        executeThrottle = 0;
        nextAttackTime = 2.0;
        bossX = layout.homeX;
        bossY = layout.homeY;
        bossFacing = 1;
        clearDynamicEntities();
        canvas.style.opacity = '1';
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        if (progBar) progBar.style.width = '0%';
        if (narrEl) {
          narrEl.innerText = DATA.meta.title || 'VOI CHÍN NGÀ — VOICHINGA';
          delete narrEl.dataset.tone;
        }
        window.WPBossTime.reset();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function extractHostHpRatio(g) {
        if (!g || typeof g !== 'object') return null;
        if (Array.isArray(g.enemies)) {
          for (let i = 0; i < g.enemies.length; i++) {
            const e = g.enemies[i];
            if (!e) continue;
            const tag = e.type || e.id || e.name || e.kind;
            if (tag === 'MIMIC_CORE') {
              const hp = typeof e.hp === 'number' ? e.hp : e.health;
              const maxHp = typeof e.maxHp === 'number' ? e.maxHp : e.maxHealth;
              if (typeof hp === 'number' && typeof maxHp === 'number' && maxHp > 0) {
                return Math.max(0, Math.min(1, hp / maxHp));
              }
            }
          }
        }
        const pairs = [
          [g.bossHp, g.bossMaxHp],
          [g.boss && g.boss.hp, g.boss && g.boss.maxHp],
          [g.enemyHp, g.enemyMaxHp],
          [g.hp, g.maxHp]
        ];
        for (let i = 0; i < pairs.length; i++) {
          const hp = pairs[i][0], maxHp = pairs[i][1];
          if (typeof hp === 'number' && typeof maxHp === 'number' && maxHp > 0) {
            return Math.max(0, Math.min(1, hp / maxHp));
          }
        }
        return null;
      }

      function tracePoly(c, pts) {
        if (!pts || pts.length < 3) return;
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
        c.closePath();
      }

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // Ambient sacred gold & mountain-jade dust motes drifting around Voi Chin Nga
        if (!isBossDead && Math.random() < 0.30 * step) {
          const tk = getTuskApexPos();
          dustMotes.push({
            x: tk.x + (Math.random() - 0.5) * 140,
            y: tk.y + (Math.random() - 0.5) * 90,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -0.6 - Math.random() * 1.1,
            life: 36 + Math.random() * 24,
            maxLife: 60,
            jade: Math.random() < 0.32
          });
        }
        for (let i = dustMotes.length - 1; i >= 0; i--) {
          const d = dustMotes[i];
          d.x += d.vx * step;
          d.y += d.vy * step;
          d.life -= step;
          const a = Math.max(0, d.life / d.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.78;
          fxCtx.fillStyle = d.jade ? '#96fff0' : '#f2bc46';
          fxCtx.beginPath();
          fxCtx.arc(d.x, d.y, (1.6 + a * 2.0) * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (d.life <= 0) dustMotes.splice(i, 1);
        }

        // 1. Locked Exact-Trajectory Stampede Charge Corridors
        for (let i = chargeCorridors.length - 1; i >= 0; i--) {
          const cc = chargeCorridors[i];
          cc.life -= step;
          cc.elapsed = (cc.elapsed || 0) + step;
          const prog = 1 - Math.max(0, cc.life / cc.maxLife);
          const near = prog > 0.72;
          const dx = cc.x1 - cc.x0;
          const dy = cc.y1 - cc.y0;
          const len = Math.max(1, Math.hypot(dx, dy));
          const cosA = dx / len;
          const sinA = dy / len;
          const px = -sinA * cc.halfW;
          const py = cosA * cc.halfW;

          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(cc.x0 + px, cc.y0 + py);
          fxCtx.lineTo(cc.x1 + px, cc.y1 + py);
          fxCtx.lineTo(cc.x1 - px, cc.y1 - py);
          fxCtx.lineTo(cc.x0 - px, cc.y0 - py);
          fxCtx.closePath();
          fxCtx.fillStyle = near
            ? 'rgba(255, 240, 168, ' + (0.20 + (prog - 0.72) * 0.45).toFixed(3) + ')'
            : 'rgba(242, 188, 70, ' + (0.08 + prog * 0.14).toFixed(3) + ')';
          fxCtx.fill();

          fxCtx.strokeStyle = near ? '#ffffff' : '#f2bc46';
          fxCtx.lineWidth = near ? 3.2 : 2.0;
          fxCtx.beginPath();
          fxCtx.moveTo(cc.x0 + px, cc.y0 + py);
          fxCtx.lineTo(cc.x1 + px, cc.y1 + py);
          fxCtx.moveTo(cc.x0 - px, cc.y0 - py);
          fxCtx.lineTo(cc.x1 - px, cc.y1 - py);
          fxCtx.stroke();

          // Travelling stampede chevrons rushing down the locked lane
          const spacing = 86;
          const offset = (cc.elapsed * 16) % spacing;
          fxCtx.strokeStyle = near ? '#ffffff' : '#96fff0';
          fxCtx.lineWidth = 2.6;
          for (let d = offset; d < len; d += spacing) {
            const cx = cc.x0 + cosA * d;
            const cy = cc.y0 + sinA * d;
            fxCtx.beginPath();
            fxCtx.moveTo(cx - cosA * 18 + px * 0.55, cy - sinA * 18 + py * 0.55);
            fxCtx.lineTo(cx, cy);
            fxCtx.lineTo(cx - cosA * 18 - px * 0.55, cy - sinA * 18 - py * 0.55);
            fxCtx.stroke();
          }
          fxCtx.restore();

          if (cc.life <= 0) {
            if (typeof cc.onFire === 'function') cc.onFire(cc);
            chargeCorridors.splice(i, 1);
          }
        }

        // 2. Locked Fault-Fissure & Spirit-Tusk & Tusk-Wave Lanes
        for (let i = fissureLanes.length - 1; i >= 0; i--) {
          const ln = fissureLanes[i];
          ln.life -= step;
          ln.elapsed = (ln.elapsed || 0) + step;
          const prog = 1 - Math.max(0, ln.life / ln.maxLife);
          const near = prog > 0.74;
          const len = ln.length || Math.max(vw, vh) * 1.1;
          const cosA = Math.cos(ln.angle);
          const sinA = Math.sin(ln.angle);
          const ex = ln.x0 + cosA * len;
          const ey = ln.y0 + sinA * len;
          const px = -sinA * ln.halfW;
          const py = cosA * ln.halfW;
          const baseCol = ln.color || '#f2bc46';

          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px, ln.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.lineTo(ln.x0 - px, ln.y0 - py);
          fxCtx.closePath();
          fxCtx.fillStyle = near
            ? 'rgba(255, 240, 168, ' + (0.18 + (prog - 0.74) * 0.48).toFixed(3) + ')'
            : baseCol === '#32a89d'
              ? 'rgba(50, 168, 157, ' + (0.08 + prog * 0.14).toFixed(3) + ')'
              : 'rgba(242, 188, 70, ' + (0.07 + prog * 0.13).toFixed(3) + ')';
          fxCtx.fill();

          fxCtx.strokeStyle = near ? '#ffffff' : baseCol;
          fxCtx.lineWidth = near ? 2.4 : 1.5;
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px, ln.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.moveTo(ln.x0 - px, ln.y0 - py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.stroke();

          // Converging inner timing rails
          const inner = Math.max(0.03, 1 - prog);
          fxCtx.strokeStyle = near ? '#ffffff' : '#96fff0';
          fxCtx.lineWidth = 1.4;
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px * inner, ln.y0 + py * inner);
          fxCtx.lineTo(ex + px * inner, ey + py * inner);
          fxCtx.moveTo(ln.x0 - px * inner, ln.y0 - py * inner);
          fxCtx.lineTo(ex - px * inner, ey - py * inner);
          fxCtx.stroke();
          fxCtx.restore();

          if (ln.life <= 0) {
            if (typeof ln.onFire === 'function') ln.onFire(ln);
            fissureLanes.splice(i, 1);
          }
        }

        // 3. Polygon Danger Zones (Seismic Stomp Ring & 9-Tusk Cleave Crescent)
        for (let i = activeZones.length - 1; i >= 0; i--) {
          const z = activeZones[i];
          z.warnFrames -= step;
          const prog = 1 - Math.max(0, z.warnFrames / z.maxWarn);
          const near = prog > 0.74;
          if (near && !z.glinted) {
            z.glinted = true;
            spawnGlint(z.cx, z.cy, 88);
          }
          fxCtx.save();
          tracePoly(fxCtx, z.pts);
          fxCtx.fillStyle = near
            ? 'rgba(255, 240, 168, ' + (0.12 + (prog - 0.74) * 0.28).toFixed(3) + ')'
            : 'rgba(242, 188, 70, ' + (0.05 + prog * 0.10).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = near ? '#ffffff' : z.color || '#f2bc46';
          fxCtx.lineWidth = near ? 3.0 : 1.8;
          fxCtx.stroke();
          fxCtx.restore();

          if (z.warnFrames <= 0) {
            detonateDangerZone(z);
            activeZones.splice(i, 1);
          }
        }

        // 4. Detonated Zone Flashes
        for (let i = zoneFlashes.length - 1; i >= 0; i--) {
          const f = zoneFlashes[i];
          f.life -= step;
          const a = Math.max(0, f.life / f.maxLife);
          fxCtx.save();
          tracePoly(fxCtx, f.pts);
          fxCtx.fillStyle = 'rgba(255, 240, 168, ' + (a * 0.24).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = 'rgba(150, 255, 240, ' + (a * 0.85).toFixed(3) + ')';
          fxCtx.lineWidth = 3.5 * a;
          fxCtx.stroke();
          fxCtx.restore();
          if (f.life <= 0) zoneFlashes.splice(i, 1);
        }

        // 5. Expanding Seismic & War-Trumpet Shockwave Rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const r = shockRings[i];
          r.life -= step;
          const prog = 1 - Math.max(0, r.life / r.maxLife);
          const rad = r.r0 + (r.r1 - r.r0) * prog;
          const a = Math.max(0, 1 - prog);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.92;
          fxCtx.strokeStyle = r.color || '#f2bc46';
          fxCtx.lineWidth = Math.max(1.5, 6.5 * a);
          fxCtx.beginPath();
          fxCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (r.life <= 0) shockRings.splice(i, 1);
        }

        // 6. Golden Dodge-Timing Glint Stars
        for (let i = glintSparks.length - 1; i >= 0; i--) {
          const g = glintSparks[i];
          g.life -= step;
          const a = Math.max(0, g.life / g.maxLife);
          const rad = g.maxR * Math.sin((1 - a) * Math.PI);
          fxCtx.save();
          fxCtx.translate(g.x, g.y);
          fxCtx.globalAlpha = a;
          fxCtx.strokeStyle = '#fff0a8';
          fxCtx.lineWidth = 3.2;
          fxCtx.beginPath();
          fxCtx.moveTo(-rad, 0); fxCtx.lineTo(rad, 0);
          fxCtx.moveTo(0, -rad); fxCtx.lineTo(0, rad);
          fxCtx.stroke();
          fxCtx.restore();
          if (g.life <= 0) glintSparks.splice(i, 1);
        }

        // 7. Projectile Motion Trails
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (!m.trail || m.trail.length < 2) continue;
          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(m.trail[0].x, m.trail[0].y);
          for (let k = 1; k < m.trail.length; k++) fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
          fxCtx.strokeStyle = m.kind === 'trunk_whip' ? 'rgba(150, 255, 240, 0.48)' : 'rgba(242, 188, 70, 0.45)';
          fxCtx.lineWidth = Math.max(3, m.w * 0.18);
          fxCtx.lineCap = 'round';
          fxCtx.stroke();
          fxCtx.restore();
        }
      }

      function drawBoss(now) {
        requestAnimationFrame(drawBoss);
        const tInfo = window.WPBossTime.tick(now);
        const dt = tInfo.dt;
        const step = tInfo.step;
        if (tInfo.paused) return;
        standaloneTime += dt;

        // Sync with Purgatory host window.game & MIMIC_CORE HP timeline when embedded
        const g = window.game;
        if (g && typeof g === 'object') {
          const hpRatio = extractHostHpRatio(g);
          const isActive = g.active === true;
          const remoteTime = typeof g.time === 'number' && Number.isFinite(g.time) ? g.time : 0;
          const hpProg = hpRatio !== null ? Math.max(0, Math.min(1, 1 - hpRatio)) : null;
          if (!isActive || (remoteTime < 0.5 && (hpProg === null || hpProg < 0.005) && (isBossDead || !prePhaseActive))) {
            if (isBossDead || !prePhaseActive || gameTime > 0) resetEncounter();
          } else {
            const hpTime = hpProg !== null ? hpProg * TOTAL_DURATION : 0;
            gameTime = Math.max(remoteTime, hpTime);
            if (prePhaseActive && (remoteTime > 0.5 || (hpProg !== null && hpProg > 0.005))) {
              prePhaseActive = false;
              timelineStarted = true;
            }
            if (hpRatio !== null && hpRatio <= 0) cleanseAndHalt();
          }
        } else if (!isBossDead) {
          if (prePhaseActive && standaloneTime > 1.2) {
            prePhaseActive = false;
            timelineStarted = true;
          }
          if (timelineStarted) gameTime += dt;
        }

        if (progBar) {
          progBar.style.width = Math.min(100, (gameTime / TOTAL_DURATION) * 100).toFixed(2) + '%';
        }

        if (!isBossDead) {
          const pp = getPlayerPos();

          if (bossState === 'idle') {
            animBank = 'idle';
            animIdx = (animIdx + step * 0.22) % Math.max(1, bakedBanks.idle.length);
            // Smooth regal return to arena center
            bossX += (layout.homeX - bossX) * Math.min(1, 0.07 * step);
            bossY += (layout.homeY - bossY) * Math.min(1, 0.07 * step);
            bossFacing = pp.x > bossX + 45 ? -1 : 1;
          } else if (bossState === 'seismic_stomp') {
            // ATTACK 1: SEISMIC EARTH-SHATTER STOMP (2 heavy slams with shockwave rings & locked 6-way rock fissure lanes!)
            animBank = 'stomp';
            executeThrottle += step;
            const totalF = 118;
            const cycleF = executeThrottle < 62 ? executeThrottle / 62 : (executeThrottle - 62) / 56;
            animIdx = Math.min(bakedBanks.stomp.length - 1, Math.floor(cycleF * bakedBanks.stomp.length));

            const queueStompWave = (angleOffset, warnF) => {
              const foot = getStompFootPos();
              const slamR = Math.min(vw, vh) * 0.23;
              const poly = buildCirclePoly(foot.x, foot.y, slamR, 28);
              spawnGlint(foot.x, foot.y - 40, 82);
              queueDangerZone('stomp_ring', poly, foot.x, foot.y, warnF, '#f2bc46', (z) => {
                playSfx('stomp');
                shockRings.push({ x: z.cx, y: z.cy, r0: 24, r1: slamR * 1.85, life: 28, maxLife: 28, color: '#32a89d' });
                const shardSize = Math.round(64 * layout.arenaScale);
                for (let k = 0; k < 6; k++) {
                  const a = angleOffset + (k / 6) * Math.PI * 2;
                  fissureLanes.push({
                    x0: z.cx,
                    y0: z.cy,
                    angle: a,
                    halfW: shardSize * 0.34,
                    life: 20,
                    maxLife: 20,
                    color: '#32a89d',
                    onFire: (ln) => {
                      spawnProjectile('boulder_shard', ln.x0, ln.y0, ln.angle, 11.2, {
                        size: shardSize,
                        trail: true,
                        life: 180
                      });
                    }
                  });
                }
              });
            };

            if (stompBeat === 0 && executeThrottle >= 6) {
              stompBeat = 1;
              queueStompWave(0, 38);
            }
            if (stompBeat === 1 && executeThrottle >= 64) {
              stompBeat = 2;
              queueStompWave(Math.PI / 6, 32);
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'tusk_charge') {
            // ATTACK 2: NINE-TUSK STAMPEDE CHARGE AT PLAYER (2 locked full-body arena dashes + perpendicular debris!)
            animBank = 'charge';
            executeThrottle += step;
            animIdx = (animIdx + step * 0.42) % Math.max(1, bakedBanks.charge.length);

            const queueStampedeDash = (warnF) => {
              const target = getPlayerPos();
              const ang = Math.atan2(target.y - bossY, target.x - bossX);
              bossFacing = Math.cos(ang) > 0 ? -1 : 1;
              const dist = Math.min(Math.max(vw, vh) * 0.62, Math.hypot(target.x - bossX, target.y - bossY) + 170 * layout.arenaScale);
              const ex = Math.max(vw * 0.14, Math.min(vw * 0.86, bossX + Math.cos(ang) * dist));
              const ey = Math.max(vh * 0.24, Math.min(vh * 0.80, bossY + Math.sin(ang) * dist));
              const halfW = Math.round(74 * layout.arenaScale);
              spawnGlint(getTuskApexPos().x, getTuskApexPos().y, 88);
              chargeCorridors.push({
                x0: bossX,
                y0: bossY,
                x1: ex,
                y1: ey,
                halfW,
                life: warnF,
                maxLife: warnF,
                onFire: (cc) => {
                  playSfx('charge');
                  chargeStart = { x: cc.x0, y: cc.y0 };
                  chargeEnd = { x: cc.x1, y: cc.y1 };
                  chargeAngle = Math.atan2(cc.y1 - cc.y0, cc.x1 - cc.x0);
                  chargeDashing = true;
                  chargeDashProg = 0;
                  screenShake = Math.max(screenShake, 14);
                  setFlash(0.65, cc.x0, cc.y0);
                  shockRings.push({ x: cc.x0, y: cc.y0, r0: 20, r1: 190 * layout.arenaScale, life: 22, maxLife: 22, color: '#f2bc46' });
                }
              });
            };

            if (chargeBeat === 0 && executeThrottle >= 4) {
              chargeBeat = 1;
              queueStampedeDash(30);
            }
            if (chargeBeat === 1 && executeThrottle >= 66 && !chargeDashing) {
              chargeBeat = 2;
              queueStampedeDash(26);
            }

            if (chargeDashing) {
              const prevProg = chargeDashProg;
              chargeDashProg = Math.min(1, chargeDashProg + step * 0.052);
              const ease = 1 - Math.pow(1 - chargeDashProg, 2.1);
              bossX = chargeStart.x + (chargeEnd.x - chargeStart.x) * ease;
              bossY = chargeStart.y + (chargeEnd.y - chargeStart.y) * ease;

              // Emit tusk-ram shock wake & kicked-up boulders perpendicular to charge path!
              if (Math.floor(chargeDashProg * 6) > Math.floor(prevProg * 6)) {
                spawnProjectile('tusk_crescent', bossX, bossY, chargeAngle, 8.2, {
                  size: Math.round(92 * layout.arenaScale),
                  life: 48,
                  trail: true
                });
                const perpL = chargeAngle - Math.PI * 0.5;
                const perpR = chargeAngle + Math.PI * 0.5;
                spawnProjectile('boulder_shard', bossX, bossY, perpL, 7.6, { size: Math.round(54 * layout.arenaScale), life: 130 });
                spawnProjectile('boulder_shard', bossX, bossY, perpR, 7.6, { size: Math.round(54 * layout.arenaScale), life: 130 });
              }
              if (chargeDashProg >= 1) {
                chargeDashing = false;
                screenShake = Math.max(screenShake, 12);
                shockRings.push({ x: bossX, y: bossY, r0: 18, r1: 180 * layout.arenaScale, life: 22, maxLife: 22, color: '#96fff0' });
              }
            }

            if (executeThrottle >= 134 && !chargeDashing) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'trunk_tusk_cleave') {
            // ATTACK 3: CREATIVE NINE-TUSK GORE SWEEP (9 ivory crescents!) + RINGED TRUNK-WHIP CLEAVE!
            animBank = 'cleave';
            executeThrottle += step;
            const totalF = 116;
            animIdx = Math.min(bakedBanks.cleave.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.cleave.length));

            // Beat 1 (t=4): Wide Crescent Gore Zone + 9 diverging ivory-gold tusk crescents (1 per tusk!)
            if (cleaveBeat === 0 && executeThrottle >= 4) {
              cleaveBeat = 1;
              const origin = getTuskApexPos();
              const aim = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              bossFacing = Math.cos(aim) > 0 ? -1 : 1;
              const rOut = Math.min(vw, vh) * 0.34;
              const rIn = rOut * 0.28;
              const poly = buildCrescentPoly(origin.x, origin.y, rOut, rIn, aim, 0.92);
              spawnGlint(origin.x, origin.y, 92);
              queueDangerZone('tusk_cleave', poly, origin.x, origin.y, 28, '#f2bc46', () => {
                playSfx('cleave');
                const size = Math.round(92 * layout.arenaScale);
                for (let k = -4; k <= 4; k++) {
                  const a = aim + k * 0.17;
                  spawnProjectile('tusk_crescent', origin.x, origin.y, a, 12.2 - Math.abs(k) * 0.45, {
                    size,
                    trail: Math.abs(k) % 2 === 0,
                    life: 165
                  });
                }
              });
            }

            // Beat 2 (t=52): Lashing Ringed Trunk-Whip Cleave (colossal curved whip shock-arc along locked lane!)
            if (cleaveBeat === 1 && executeThrottle >= 52) {
              cleaveBeat = 2;
              const origin = getTrunkTipPos();
              const aim = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const whipSize = Math.round(148 * layout.arenaScale);
              spawnGlint(origin.x, origin.y, 88);
              for (let k = -1; k <= 1; k++) {
                const isMain = k === 0;
                fissureLanes.push({
                  x0: origin.x,
                  y0: origin.y,
                  angle: aim + k * 0.24,
                  halfW: (isMain ? whipSize : whipSize * 0.72) * 0.38,
                  life: 24,
                  maxLife: 24,
                  color: '#32a89d',
                  onFire: (ln) => {
                    if (isMain) {
                      playSfx('cleave');
                      screenShake = Math.max(screenShake, 12);
                      setFlash(0.62, ln.x0, ln.y0);
                    }
                    spawnProjectile('trunk_whip', ln.x0, ln.y0, ln.angle, isMain ? 15.2 : 12.8, {
                      size: isMain ? whipSize : Math.round(whipSize * 0.74),
                      trail: true,
                      life: 165
                    });
                  }
                });
              }
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'trumpet_barrage') {
            // ATTACK 4: ROYAL WAR-TRUMPET + 9-TUSK SPIRIT CROWN (9 sacred tusks converge around player!)
            animBank = 'trumpet';
            executeThrottle += step;
            const totalF = 114;
            animIdx = Math.min(bakedBanks.trumpet.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.trumpet.length));

            const summonNineTuskCrown = (rotOff, warnF) => {
              const target = getPlayerPos();
              const tr = getTrunkTipPos();
              playSfx('trumpet');
              shockRings.push({ x: tr.x, y: tr.y, r0: 16, r1: 280 * layout.arenaScale, life: 30, maxLife: 30, color: '#f2bc46' });
              shockRings.push({ x: tr.x, y: tr.y, r0: 10, r1: 210 * layout.arenaScale, life: 24, maxLife: 24, color: '#96fff0' });
              const ringR = Math.min(vw, vh) * 0.34;
              const tuskSize = Math.round(82 * layout.arenaScale);
              for (let k = 0; k < 9; k++) {
                const a = rotOff + (k / 9) * Math.PI * 2;
                const sx = target.x + Math.cos(a) * ringR;
                const sy = target.y + Math.sin(a) * ringR;
                const inward = a + Math.PI;
                fissureLanes.push({
                  x0: sx,
                  y0: sy,
                  angle: inward,
                  length: ringR * 2.1,
                  halfW: tuskSize * 0.24,
                  life: warnF,
                  maxLife: warnF,
                  color: k % 2 === 0 ? '#f2bc46' : '#32a89d',
                  onFire: (ln) => {
                    spawnProjectile('spirit_tusk', ln.x0, ln.y0, ln.angle, 12.6, {
                      size: tuskSize,
                      trail: true,
                      life: 145
                    });
                    if (k === 0) {
                      screenShake = Math.max(screenShake, 10);
                      setFlash(0.55, target.x, target.y);
                    }
                  }
                });
              }
            };

            if (trumpetBeat === 0 && executeThrottle >= 12) {
              trumpetBeat = 1;
              summonNineTuskCrown(0, 32);
            }
            if (trumpetBeat === 1 && executeThrottle >= 58) {
              trumpetBeat = 2;
              summonNineTuskCrown(Math.PI / 9, 28);
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          }

          // Autonomous Phase Progression
          let activePhase = phases[0];
          for (let i = 0; i < phases.length; i++) {
            if (gameTime >= phases[i].time) activePhase = phases[i];
          }
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            if (narrEl) {
              narrEl.innerText = activePhase.text;
              delete narrEl.dataset.tone;
            }
          }
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            const cycle = ['seismic_stomp', 'tusk_charge', 'trunk_tusk_cleave', 'trumpet_barrage'];
            const nextPat = cycle[Math.floor(gameTime / 5) % cycle.length];
            triggerPattern(nextPat);
            nextAttackTime = gameTime + activePhase.cooldown + 2.4;
          }
        }

        // Render Current Rigged Voi Chin Nga ASCII Frame
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        const entry = getCurrentEntry();
        if (entry && entry.canvas) {
          if (bossFacing === -1) {
            ctx.save();
            ctx.translate(BASE_W, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(entry.canvas, 0, 0, BASE_W, BASE_H);
            ctx.restore();
          } else {
            ctx.drawImage(entry.canvas, 0, 0, BASE_W, BASE_H);
          }
        }

        let sx = 0, sy = 0;
        if (screenShake > 0.2) {
          sx = (Math.random() - 0.5) * screenShake;
          sy = (Math.random() - 0.5) * screenShake;
          screenShake *= Math.pow(0.84, step);
        } else {
          screenShake = 0;
        }
        const nextLeft = (bossX + sx).toFixed(1) + 'px';
        const nextTop = (bossY + sy).toFixed(1) + 'px';
        if (canvas.style.left !== nextLeft) canvas.style.left = nextLeft;
        if (canvas.style.top !== nextTop) canvas.style.top = nextTop;

        if (flashAmt > 0.005) {
          flashAmt *= Math.pow(0.86, step);
          document.documentElement.style.setProperty('--flash', flashAmt.toFixed(3));
        } else if (flashAmt !== 0) {
          flashAmt = 0;
          document.documentElement.style.setProperty('--flash', '0');
        }

        // Update Active Projectiles
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          m.age += step;
          m.x += m.vx * step;
          m.y += m.vy * step;
          if (m.gravity) m.vy += m.gravity * step;
          if (m.spin) m.angle += m.spin * step;
          if (m.trail) {
            m.trail.push({ x: m.x, y: m.y });
            if (m.trail.length > 9) m.trail.shift();
          }
          const ox = m.w * 0.5;
          const oy = m.h * 0.5;
          m.el.style.transform = 'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy).toFixed(1) + 'px,0) rotate(' + m.angle.toFixed(3) + 'rad)';
          m.life -= step;
          if (m.life <= 0 || m.x < -240 || m.x > vw + 240 || m.y < -240 || m.y > vh + 240) {
            if (m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }

        drawArenaFx(step);
      }

      // Listen for Host / Boss Arena Preview Trigger Commands
      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'SEISMIC_STOMP') { if (isBossDead) resetEncounter(); triggerPattern('seismic_stomp'); }
        else if (msg.cmd === 'TUSK_CHARGE') { if (isBossDead) resetEncounter(); triggerPattern('tusk_charge'); }
        else if (msg.cmd === 'TRUNK_TUSK_CLEAVE') { if (isBossDead) resetEncounter(); triggerPattern('trunk_tusk_cleave'); }
        else if (msg.cmd === 'TRUMPET_BARRAGE') { if (isBossDead) resetEncounter(); triggerPattern('trumpet_barrage'); }
      });

      window.__bossArenaDebug = {
        getState() {
          return {
            bossState,
            animBank,
            animIdx: Math.floor(animIdx),
            bossX: Math.round(bossX),
            bossY: Math.round(bossY),
            bossFacing,
            dispW: layout.dispW,
            dispH: layout.dispH,
            vw,
            vh,
            gameTime: Number(gameTime.toFixed(2)),
            prePhaseActive,
            isBossDead,
            mimicCount: mimics.length,
            activeZoneCount: activeZones.length,
            fissureLaneCount: fissureLanes.length,
            chargeCorridorCount: chargeCorridors.length,
            shockRingCount: shockRings.length,
            frameCounts: {
              idle: bakedBanks.idle.length,
              stomp: bakedBanks.stomp.length,
              charge: bakedBanks.charge.length,
              cleave: bakedBanks.cleave.length,
              trumpet: bakedBanks.trumpet.length
            },
            trunkTipPos: getTrunkTipPos(),
            tuskApexPos: getTuskApexPos(),
            stompFootPos: getStompFootPos(),
            narrative: narrEl ? narrEl.innerText : ''
          };
        }
      };

      // Asynchronous chunked frame baking so first paint is instant
      let bakeBankIdx = 0;
      let bakeFrameIdx = 0;
      let loopStarted = false;
      function bakeChunk() {
        const start = performance.now();
        while (bakeBankIdx < bankKeys.length && performance.now() - start < 14) {
          const key = bankKeys[bakeBankIdx];
          const srcFrames = DATA.banks[key] || [];
          if (bakeFrameIdx < srcFrames.length) {
            bakedBanks[key].push(bakeFrame(srcFrames[bakeFrameIdx]));
            bakeFrameIdx++;
          } else {
            bakeBankIdx++;
            bakeFrameIdx = 0;
          }
        }
        if (!loopStarted && bakedBanks.idle.length >= 2) {
          loopStarted = true;
          requestAnimationFrame(drawBoss);
          try { window.postMessage({ action: 'WS_BOSS_READY', source: 'boss-page' }, '*'); } catch (e) {}
        }
        if (bakeBankIdx < bankKeys.length) {
          setTimeout(bakeChunk, 4);
        }
      }
      bakeChunk();
    })();
  </script>
</body>
</html>`;
}
