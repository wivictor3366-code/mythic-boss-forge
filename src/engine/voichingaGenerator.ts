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
  /** Underlying occluded body/leg part ID behind tusks or trunk so legs never become hollow when tusks move */
  underPartMask: Uint8Array;
  /** Inpainted luminance for occluded underlying leg/torso pixels */
  underLum: Float32Array;
  /** Inpainted ornament chroma for occluded underlying leg/torso pixels */
  underGold: Float32Array;
  /** Inpainted ivory chroma for occluded underlying pixels */
  underIvory: Float32Array;
  /** Inpainted edge magnitude for occluded underlying pixels */
  underEdgeMag: Float32Array;
  /** Inpainted edge normal angle for occluded underlying pixels */
  underEdgeAng: Float32Array;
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
 * 16-ink Ivory Ward ("Voichinga — Petrified Bastion of the Fen") palette:
 *  0..3  : Luminous alabaster-silver & petrified fen-stone elephant hide (Ivory Ward rgb(200,210,215))
 *  4..7  : Nine sacred pearl-ivory tusks, glowing white rims & tusk tip glints
 *  8..11 : Glowing Ivory Ward Emerald-Jade (#00ff99) Dong Son crown, tusk rings, cloud tattoos, anklets & idle eyes
 *  12..14 : Radiant Lotus-Pink (#ff64c8) veined inner ears, blast/glint eyes & lotus surge
 *  15    : Incandescent white-mint spirit flash core
 */
export const VOICHINGA_INKS: readonly string[] = [
  '#5A6E6B', // 0: deep petrified fen-stone hide shadow (crisp contrast on #020503)
  '#8AA09D', // 1: sculpted alabaster-stone hide mid-shadow
  '#BDCECC', // 2: luminous pale alabaster hide & ringed trunk midtone
  '#ECF5F3', // 3: radiant white-silver fen rim & Dong Son geometric arcs
  '#B4B0A2', // 4: warm pearl-ivory tusk crevice shadow
  '#DDD6C4', // 5: sculpted pearl-ivory tusk midtone
  '#F7F1E1', // 6: bright polished sacred ivory tusk & cloud-scroll motif
  '#FFFFFF', // 7: pure white fierce glint, eyebrows & tusk highlights
  '#007D50', // 8: deep emerald-jade rune shadow
  '#00BF76', // 9: glowing fen-jade Dong Son band midtone
  '#00FF99', // 10: radiant Ivory Ward emerald (#00ff99) crown, tusk rings & bell anklets
  '#A8FFDC', // 11: incandescent emerald-white spirit surge
  '#B83B82', // 12: deep lotus-magenta inner ear fold
  '#FF64C8', // 13: vibrant Ivory Ward lotus-pink (#ff64c8) inner ears & blast eyes
  '#FFB8E6', // 14: incandescent lotus-blossom pink-white highlight
  '#E8FFF8', // 15: pure spirit-mint flash core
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

  // 0. MUSCULAR RINGED TRUNK — TOP-MOST LAYER (never notched by tusks!)
  if (pointInPoly2D(nx, ny, POLY_TRUNK)) {
    return PART_TRUNK;
  }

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

  // 5. RIGHT EAR (flared near lotus-pink ear)
  if (pointInPoly2D(nx, ny, POLY_EAR_R)) {
    if (isBlueSky) return PART_EMPTY;
    return PART_EAR_R;
  }

  // 6. CROWNED HEAD, DONG SON BROW, GLOWING EYES & CLOUD EYEBROWS
  if (pointInPoly2D(nx, ny, POLY_HEAD)) {
    if (ny < 0.300 && isBlueSky) return PART_EMPTY;
    return PART_HEAD;
  }

  // 7. LEFT EAR (flared left lotus-pink ear)
  if (pointInPoly2D(nx, ny, POLY_EAR_L)) {
    if (isBlueSky) return PART_EMPTY;
    return PART_EAR_L;
  }

  // 8. FRONT-RIGHT PLANTED PILLAR LEG (with bell anklet & 4 toenails)
  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_R)) {
    if (ny > 0.798 && isCoolMist && !isDarkOutline) return PART_EMPTY;
    return PART_FRONT_LEG_R;
  }

  // 9. FRONT-LEFT RAISED STOMPING LEG (with hammered bell anklet)
  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_L)) {
    if (nx < 0.285 && isCoolMist) return PART_EMPTY;
    return PART_FRONT_LEG_L;
  }

  // 10. HIND-NEAR PILLAR LEG (with Dong Son concentric thigh pattern & anklet)
  if (pointInPoly2D(nx, ny, POLY_HIND_LEG_NEAR)) {
    if (nx > 0.942 && isCoolMist && !isDarkOutline) return PART_EMPTY;
    return PART_HIND_LEG_NEAR;
  }

  // 11. HIND-FAR LEG (recessed rear-left pillar under belly)
  if (pointInPoly2D(nx, ny, POLY_HIND_LEG_FAR)) {
    return PART_HIND_LEG_FAR;
  }

  // 12. MASSIVE ARCHED TORSO & CLOUD FLANK TATTOOS
  if (pointInPoly2D(nx, ny, POLY_TORSO)) {
    if (ny < 0.42 && nx > 0.78 && isBlueSky) return PART_EMPTY;
    return PART_TORSO;
  }

  // 13. CURVED TUFTED TAIL
  const dTail = insideAnyTube(nx, ny, TAIL_TUBES);
  if (dTail <= 0) {
    if (isBlueSky || (isCoolMist && !isDarkOutline && nx > 0.955)) return PART_EMPTY;
    return PART_TAIL;
  }

  return PART_EMPTY;
}

/**
 * Classifies the underlying body/leg layer occluded behind front tusks or trunk
 * so legs and chest NEVER turn hollow when tusks spread/cleave or legs hoist!
 */
function classifyVoichingaUnderPart(nx: number, ny: number, primaryPart: number): number {
  const isFrontOverlay =
    primaryPart === PART_TRUNK ||
    primaryPart === PART_TUSKS_L_MAIN ||
    primaryPart === PART_TUSKS_L_BACK ||
    primaryPart === PART_TUSKS_R_MAIN ||
    primaryPart === PART_TUSKS_R_BACK;
  if (!isFrontOverlay) return PART_EMPTY;

  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_L)) return PART_FRONT_LEG_L;
  if (pointInPoly2D(nx, ny, POLY_FRONT_LEG_R)) return PART_FRONT_LEG_R;
  if (pointInPoly2D(nx, ny, POLY_HEAD)) return PART_HEAD;
  if (pointInPoly2D(nx, ny, POLY_TORSO)) return PART_TORSO;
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
  const underPartMask = new Uint8Array(total);
  const underLum = new Float32Array(total);
  const underGold = new Float32Array(total);
  const underIvory = new Float32Array(total);
  const underEdgeMag = new Float32Array(total);
  const underEdgeAng = new Float32Array(total);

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

      const underPart = classifyVoichingaUnderPart(nx, ny, part);
      if (underPart !== PART_EMPTY) {
        underPartMask[idx] = underPart;
      }

      let l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Gentle localized de-haze on mist-softened rear legs so emerald anklets & toenails stay razor-sharp
      if (
        (part === PART_HIND_LEG_FAR || part === PART_HIND_LEG_NEAR) &&
        ny > 0.715
      ) {
        l = clamp01((l - 0.12) * 1.16);
      }
      lum[idx] = l;

      // Ornate Dong Son rune bands (tusk rings, brow crown, cloud flank tattoos, bell anklets)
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

      // Polished pearl-ivory tusks, glowing eyes, cloud eyebrows & ivory tattoos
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
        // Glowing eyes & curling cloud-flame eyebrows
        ivory[idx] = clamp01((l - 0.55) * 2.2);
      }

      // Lotus-pink veined inner elephant ears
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

  // Fast horizontal-first scanline inpainting for occluded leg/head/torso pixels behind overlapping tusks & trunk
  // Preserves solid legs, horizontal bell anklet bands, and seamless torso hide with ZERO hollow cutouts!
  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = rowOff + x;
      const targetPart = underPartMask[idx];
      if (targetPart === PART_EMPTY) continue;

      let leftIdx = -1;
      let leftDist = 999;
      for (let dx = 1; dx <= 52 && x - dx >= 0; dx++) {
        const cand = rowOff + (x - dx);
        if (partMask[cand] === targetPart) {
          leftIdx = cand;
          leftDist = dx;
          break;
        }
      }

      let rightIdx = -1;
      let rightDist = 999;
      for (let dx = 1; dx <= 52 && x + dx < width; dx++) {
        const cand = rowOff + (x + dx);
        if (partMask[cand] === targetPart) {
          rightIdx = cand;
          rightDist = dx;
          break;
        }
      }

      if (leftIdx >= 0 && rightIdx >= 0) {
        const wR = leftDist / (leftDist + rightDist);
        const wL = 1 - wR;
        underLum[idx] = lum[leftIdx] * wL + lum[rightIdx] * wR;
        underGold[idx] = gold[leftIdx] * wL + gold[rightIdx] * wR;
        underIvory[idx] = ivory[leftIdx] * wL + ivory[rightIdx] * wR;
        underEdgeMag[idx] = Math.min(0.32, (edgeMag[leftIdx] * wL + edgeMag[rightIdx] * wR) * 0.72);
        underEdgeAng[idx] = wL >= wR ? edgeAng[leftIdx] : edgeAng[rightIdx];
      } else if (leftIdx >= 0 || rightIdx >= 0) {
        const refIdx = leftIdx >= 0 ? leftIdx : rightIdx;
        underLum[idx] = lum[refIdx];
        underGold[idx] = gold[refIdx];
        underIvory[idx] = ivory[refIdx];
        underEdgeMag[idx] = Math.min(0.28, edgeMag[refIdx] * 0.65);
        underEdgeAng[idx] = edgeAng[refIdx];
      } else {
        // Vertical fallback when an entire horizontal slice of a leg/chest is covered
        let foundIdx = -1;
        for (let dy = 1; dy <= 34; dy++) {
          if (y - dy >= 0 && partMask[(y - dy) * width + x] === targetPart) {
            foundIdx = (y - dy) * width + x;
            break;
          }
          if (y + dy < height && partMask[(y + dy) * width + x] === targetPart) {
            foundIdx = (y + dy) * width + x;
            break;
          }
        }
        if (foundIdx >= 0) {
          underLum[idx] = lum[foundIdx];
          underGold[idx] = gold[foundIdx];
          underIvory[idx] = ivory[foundIdx];
          underEdgeMag[idx] = Math.min(0.25, edgeMag[foundIdx] * 0.5);
          underEdgeAng[idx] = edgeAng[foundIdx];
        } else {
          // Safe solid fen-stone fallback so an occluded leg pixel is NEVER empty
          underLum[idx] = 0.44;
          underGold[idx] = 0;
          underIvory[idx] = 0;
          underEdgeMag[idx] = 0.12;
          underEdgeAng[idx] = 0;
        }
      }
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
    underPartMask,
    underLum,
    underGold,
    underIvory,
    underEdgeMag,
    underEdgeAng,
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

  // Ivory Ward blast/charge lotus-pink surge (matches Ivory Ward's emerald -> pink rune/eye shift!)
  const isPinkSurge =
    pose.tuskSmear > 0.12 ||
    pose.trunkSmear > 0.12 ||
    pose.trumpetIntensity > 0.45 ||
    (pose.tremble > 0.85 && pose.tuskGlow > 0.85);

  // 1. Glowing Ivory Ward Emerald-Jade runes (Dong Son crown, tusk bands, cloud tattoos & bell anklets)
  //    Ignite into Lotus-Pink during cleaves, trunk lotus blasts & charge glint!
  const runeBoost = isTusk ? pose.tuskGlow * 0.34 : part === PART_HEAD ? pose.trumpetIntensity * 0.24 : 0;
  if (gold > 0.25) {
    const gVal = clamp01(lum + runeBoost);
    if (isPinkSurge && (isTusk || part === PART_HEAD || gVal > 0.62)) {
      return gVal > 0.72 ? 14 : 13;
    }
    if (gVal > 0.76 || (isTusk && pose.tuskGlow > 0.75)) return 11;
    if (gVal > 0.52) return 10;
    if (gVal > 0.32) return 9;
    return 8;
  }

  // 2. Radiant Lotus-Pink veined inner elephant ears
  if ((part === PART_EAR_L || part === PART_EAR_R) && rose > 0.18) {
    if (lum > 0.72) return 14;
    return lum > 0.48 ? 13 : 12;
  }

  // 3. Glowing Emerald -> Lotus-Pink Eyes on Head (brightest pixels in eye sockets)
  if (part === PART_HEAD && ivory > 0.52 && lum > 0.82) {
    return isPinkSurge ? 13 : 10;
  }

  // 4. Nine sacred pearl-ivory tusks & curling cloud eyebrows
  if (isTusk || ivory > 0.28) {
    const ivLum = clamp01(lum + (isTusk ? pose.tuskGlow * 0.18 : 0));
    if (ivLum > 0.82) return 7;
    if (ivLum > 0.62) return 6;
    if (ivLum > 0.40) return 5;
    return 4;
  }

  // 5. Luminous Ivory Ward alabaster-silver / petrified fen-stone elephant hide
  if (lum > 0.62) return 3;
  if (lum > 0.42) return 2;
  if (lum > 0.22) return 1;
  return 0;
}

/**
 * Inverse-samples one anatomically articulated 14-bone Voi Chín Ngà frame with Z-layered sorting:
 *  - Back to front: Tail -> Far Hind Leg -> Left Ear -> Front-Left Stomping Leg -> Torso
 *    -> Near Hind Leg -> Front-Right Pillar Leg -> Crowned Head -> Right Ear
 *    -> Left Back Tusks -> Left Main Tusks -> Right Back Tusks -> Right Main Tusks -> RINGED MUSCULAR TRUNK (STRICTLY ON TOP OF EVERYTHING!)
 *  - Occluded front leg & chest pixels behind tusks/trunk are restored via `underPartMask` so NO leg ever looks hollow!
 *  - Stamps live Ivory Ward Emerald (#00ff99) & Lotus-Pink (#ff64c8) ASCII combat VFX!
 */
export function renderRiggedVoichingaFrame(
  asset: VoichingaSourceAsset,
  pose: VoichingaPose,
  cols = VOICHINGA_COLS,
  rows = VOICHINGA_ROWS
): RiggedVoichingaGrid {
  const {
    width,
    height,
    bbox,
    lum,
    gold,
    ivory,
    rose,
    edgeMag,
    edgeAng,
    partMask,
    underPartMask,
    underLum,
    underGold,
    underIvory,
    underEdgeMag,
    underEdgeAng,
  } = asset;
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;
  const srcAspect = (bw * width) / (bh * height);
  const gridAspect = (cols * MONO_WIDTH_RATIO) / (rows * MONO_LINE_HEIGHT_RATIO);

  const chars = new Array<string>(rows * cols).fill(' ');
  const paletteCodes = new Uint8Array(rows * cols);
  let nonSpaceCount = 0;

  // Back-to-front Z-order (checked in reverse so PART_TRUNK is ALWAYS strictly on top of everything!)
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
    PART_TUSKS_R_BACK,
    PART_TUSKS_R_MAIN,
    PART_TRUNK,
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

  // Returns positive idx for primary partMask hit, or -(idx + 2) for inpainted solid underPartMask hit, or -1 for miss
  const sampleLocal = (u: number, v: number, expectedPart: number): number => {
    if (u < 0 || u > 1 || v < 0 || v > 1) return -1;
    const sx = Math.floor((bbox.x0 + u * bw) * (width - 1));
    const sy = Math.floor((bbox.y0 + v * bh) * (height - 1));
    if (sx < 0 || sx >= width || sy < 0 || sy >= height) return -1;
    const idx = sy * width + sx;
    if (partMask[idx] === expectedPart) return idx;
    if (underPartMask[idx] === expectedPart) return -(idx + 2);
    return -1;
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

        const hit = sampleLocal(u, v, part);
        if (hit !== -1) {
          chosenIdx = hit;
          chosenPart = part;
          break;
        }
      }

      if (chosenIdx !== -1) {
        const isUnder = chosenIdx < -1;
        const idx = isUnder ? -(chosenIdx + 2) : chosenIdx;
        const l = isUnder ? underLum[idx] : lum[idx];
        const eMag = isUnder ? underEdgeMag[idx] : edgeMag[idx];
        const eAng = isUnder ? underEdgeAng[idx] : edgeAng[idx];
        const gVal = isUnder ? underGold[idx] : gold[idx];
        const ivVal = isUnder ? underIvory[idx] : ivory[idx];
        const rVal = isUnder ? 0 : rose[idx];
        const ch = pickStrokeChar(l, eMag, eAng, chosenPart);
        const ink = pickInkCode(l, gVal, ivVal, rVal, chosenPart, pose);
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

  // 1. JADE QUAKE STOMP SHOCKWAVE RIPPLES & EMERALD-LOTUS SPARKS under slamming forelegs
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
          paletteCodes[cell] = ring === 0 ? 11 : ring === 1 ? 10 : 13;
        }
      }
    }
    // Upward fen-quake emerald & lotus debris darts
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const c = Math.round(ox + k * 7.5);
      const r = Math.round(oy - (2 + Math.abs(k) * 0.9) * pose.stompImpact - 1);
      if (c <= 2 || c >= cols - 3 || r <= 2 || r >= rows - 3) continue;
      const cell = r * cols + c;
      if (chars[cell] === ' ') {
        chars[cell] = k < 0 ? '/' : '\\';
        paletteCodes[cell] = Math.abs(k) % 2 === 0 ? 13 : 10;
        nonSpaceCount++;
      }
    }
  }

  // 2. NINE-TUSK GORE CLEAVE 2.5D IVORY-LOTUS SMEAR ARCS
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
          paletteCodes[cell] = band === 3 ? 14 : band === 2 ? 13 : band === 1 ? 7 : 10;
        }
      }
    }
  }

  // 3. TOP-LAYER TRUNK-WHIP CLEAVE & PINK LOTUS BLAST MUZZLE RIBBON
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
          paletteCodes[cell] = w === 2 ? 14 : w === 1 ? 13 : 10;
          nonSpaceCount++;
        }
      }
    }
  }

  // 4. FEN ROOT TRUMPET SONIC WAVE RINGS from skyward-curled trunk tip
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
        paletteCodes[cell] = ring === 0 ? 14 : ring === 1 ? 13 : 10;
        nonSpaceCount++;
      }
    }
  }

  // 5. STAMPEDE CHARGE HORIZONTAL EMERALD-LOTUS WIND & FEN-MIST STREAKS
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
          paletteCodes[cell] = s % 3 === 0 ? 10 : s % 3 === 1 ? 13 : 11;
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
    // 4-PHASE ANTICIPATED STAMPEDE CHARGE WITH DELAYED GRATIFICATION:
    //  0.00..0.375 (frames 0..5)  : Deep coil-back + front-left ground pawing anticipation
    //  0.375..0.50 (frames 6..7)  : Frozen delayed-gratification glint hold (taut recoil + lotus-pink flash!)
    //  0.50..0.875 (frames 8..13) : Explosive full-arena stampede gallop with all 9 tusks aimed forward
    //  0.875..1.00 (frames 14..15): Skidding seismic brake digging forelegs into the fen
    if (phase < 0.375) {
      const t = smoothstep(0, 1, phase / 0.375);
      const paw = Math.sin(t * Math.PI * 3.0);
      // Recoil strongly backward (+X) and hunker low while pawing the mire
      p.bodyLift = 0.032 * t;
      p.bodyShiftX = 0.092 * t;
      p.torsoPitch = 0.14 * t;
      p.headPitch = 0.24 * t;
      p.headShiftX = 0.020 * t;
      p.earLFlap = 0.24 * t;
      p.earRFlap = -0.22 * t;
      // Top-layer trunk curls taut up & back above the tusks
      p.trunkBaseRot = -0.32 * t;
      p.trunkBend = -0.45 * t;
      p.trunkWaveAmp = 0.28;
      // Tusks flare slightly and charge with emerald/lotus energy
      p.tuskSpread = 0.12 * t;
      p.tuskLCleaveRot = 0.10 * t;
      p.tuskRCleaveRot = -0.10 * t;
      p.tuskScaleX = 1.0 + 0.08 * t;
      p.tuskGlow = 0.40 + 0.42 * t;
      // Aggressive ground-pawing front-left foreleg!
      p.frontLegLRot = -0.16 + paw * 0.30;
      p.frontLegLKnee = Math.max(0, paw) * 0.34;
      p.frontLegLLift = -Math.max(0, paw) * 0.048;
      p.frontLegRRot = 0.18 * t;
      p.hindLegNearRot = -0.24 * t;
      p.hindLegNearKnee = 0.24 * t;
      p.hindLegFarRot = -0.18 * t;
      p.tremble = 0.42 + 0.36 * t;
      p.tailWhipAmp = 1.4;
      p.chargeWind = 0.14 * t;
      return p;
    }

    if (phase < 0.50) {
      // DELAYED GRATIFICATION FROZEN GLINT HOLD — taut coiled apex right before explosion!
      const t = (phase - 0.375) / 0.125;
      p.bodyLift = 0.036;
      p.bodyShiftX = 0.095 + 0.008 * t;
      p.torsoPitch = 0.18;
      p.headPitch = 0.28;
      p.headShiftX = 0.015;
      p.earLFlap = 0.34;
      p.earRFlap = -0.30;
      p.trunkBaseRot = -0.44;
      p.trunkBend = -0.58;
      p.trunkWaveAmp = 0.15;
      p.tuskSpread = 0.20;
      p.tuskLCleaveRot = 0.14;
      p.tuskRCleaveRot = -0.14;
      p.tuskScaleX = 1.12;
      p.tuskGlow = 1.0;
      p.frontLegLRot = -0.26;
      p.frontLegLKnee = 0.32;
      p.frontLegLLift = -0.042;
      p.frontLegRRot = 0.24;
      p.hindLegNearRot = -0.30;
      p.hindLegNearKnee = 0.28;
      p.hindLegFarRot = -0.22;
      p.tremble = 1.0;
      p.tailWhipAmp = 1.8;
      p.chargeWind = 0.28;
      return p;
    }

    if (phase < 0.875) {
      // EXPLOSIVE FULL-ARENA STAMPEDE GALLOP!
      const gPhase = ((phase - 0.50) / 0.375) * Math.PI * 4.0;
      const gallop = Math.sin(gPhase);
      const gallopCos = Math.cos(gPhase);
      p.bodyLift = 0.014 - Math.abs(gallop) * 0.044;
      p.bodyShiftX = -0.068 + gallopCos * 0.022;
      p.torsoPitch = 0.17 + gallop * 0.065;
      p.headPitch = 0.24 - gallop * 0.045;
      p.headShiftX = -0.036;
      p.earLFlap = 0.30 + gallop * 0.08;
      p.earRFlap = -0.26 - gallop * 0.08;
      // Top-layer trunk tucked tightly high-forward while all 9 tusks gore ahead
      p.trunkBaseRot = 0.24 + gallop * 0.08;
      p.trunkBend = 0.34;
      p.trunkWaveAmp = 0.32;
      p.tuskSpread = 0.18;
      p.tuskLCleaveRot = 0.16;
      p.tuskRCleaveRot = -0.16;
      p.tuskScaleX = 1.16;
      p.tuskGlow = 0.86 + 0.14 * (0.5 + 0.5 * gallop);
      p.frontLegLRot = gallop * 0.38;
      p.frontLegLKnee = Math.max(0, -gallopCos) * 0.36;
      p.frontLegLLift = -Math.max(0, gallop) * 0.048;
      p.frontLegRRot = -gallop * 0.36;
      p.frontLegRKnee = Math.max(0, gallopCos) * 0.34;
      p.frontLegRLift = -Math.max(0, -gallop) * 0.044;
      p.hindLegNearRot = -gallop * 0.36;
      p.hindLegNearKnee = Math.max(0, gallopCos) * 0.30;
      p.hindLegFarRot = gallop * 0.34;
      p.tailWhipPhase = gPhase * 1.5;
      p.tailWhipAmp = 1.9;
      p.chargeWind = 0.88 + 0.12 * Math.abs(gallop);
      return p;
    }

    // SKIDDING SEISMIC BRAKE (frames 14..15)
    const t = smoothstep(0, 1, (phase - 0.875) / 0.125);
    const inv = 1 - t;
    p.bodyLift = 0.028 * inv;
    p.bodyShiftX = -0.045 * inv;
    p.torsoPitch = -0.14 * inv;
    p.headPitch = -0.12 * inv;
    p.earLFlap = -0.24 * inv;
    p.earRFlap = 0.26 * inv;
    p.trunkBaseRot = -0.28 * inv;
    p.trunkBend = -0.32 * inv;
    p.frontLegLRot = -0.30 * inv;
    p.frontLegRRot = -0.26 * inv;
    p.hindLegNearRot = 0.20 * inv;
    p.tuskSpread = 0.14 * inv;
    p.tuskGlow = 0.45 + 0.45 * inv;
    p.stompImpact = 0.78 * (0.4 + 0.6 * inv);
    p.chargeWind = 0.35 * inv;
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
  const title = options?.title?.trim() || 'VOICHINGA — PETRIFIED BASTION OF THE FEN';
  const subtitle = options?.subtitle?.trim() || 'NINE-TUSKED IVORY WARD OF THE MIRE';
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
  <link id="wp-boss-favicon" rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23020503'/%3E%3Cpath d='M12 40 Q26 48 32 28 Q38 48 52 40' stroke='%2300ff99' stroke-width='5' stroke-linecap='round' fill='none'/%3E%3Ccircle cx='32' cy='23' r='7' fill='%23ff64c8'/%3E%3C/svg%3E" />
  <style>
    :root {
      --bg-center: #081812;
      --bg-edge: #020503;
      --accent: #00ff99;
      --accent-pink: #ff64c8;
      --accent-rgb: 0, 255, 150;
      --hud-accent-rgb: 0, 255, 153;
      --flash: 0;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      width: 100%;
      height: 100%;
      background:
        radial-gradient(circle at 50% 45%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 22% 76%, rgba(0, 255, 150, 0.12) 0%, transparent 48%),
        radial-gradient(circle at 80% 24%, rgba(255, 100, 200, 0.10) 0%, transparent 48%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f5f1e8;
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
      background: radial-gradient(circle at center, transparent 40%, rgba(2, 5, 3, 0.86) 100%);
      pointer-events: none;
      opacity: 0.90;
      transition: opacity 0.35s ease;
    }

    .flash-overlay {
      position: fixed;
      inset: 0;
      z-index: 18;
      background: radial-gradient(circle at var(--flash-x, 50%) var(--flash-y, 45%), rgba(255, 184, 230, 0.82), rgba(0, 255, 150, 0.34) 38%, transparent 72%);
      opacity: var(--flash);
      pointer-events: none;
    }

    .progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      height: 4px;
      width: 0%;
      background: linear-gradient(90deg, #00ff99, #ffffff, #ff66b2);
      box-shadow: 0 0 14px rgba(0, 255, 153, 0.85);
      z-index: 100;
      transition: width 0.25s linear;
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

  <!-- ==== BOSS STORY - typewriter lore HUD ==== -->
  <style id="wp-boss-story-style">
    #narrative-container {
      position: fixed !important;
      left: 50% !important;
      bottom: clamp(78px, 14vh, 148px) !important;
      transform: translateX(-50%) !important;
      width: min(88vw, 860px) !important;
      max-width: min(88vw, 860px) !important;
      padding: 0 !important;
      margin: 0 !important;
      background: transparent !important;
      background-image: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      text-align: center !important;
      pointer-events: none !important;
      z-index: 110 !important;
      transition: opacity 0.65s ease !important;
    }
    #narrative {
      display: inline-block !important;
      max-width: 100% !important;
      margin: 0 auto !important;
      padding: 0 6px !important;
      background: transparent !important;
      background-image: none !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      outline: none !important;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace !important;
      font-size: clamp(0.9rem, min(1.85vw, 3.1vh), 1.32rem) !important;
      line-height: 1.48 !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      text-transform: none !important;
      text-align: center !important;
      white-space: normal !important;
      overflow-wrap: break-word !important;
      color: #f5f1e8 !important;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 14px rgba(0, 0, 0, 0.92), 0 0 24px rgba(var(--hud-accent-rgb, 0, 255, 153), 0.38) !important;
      transition: opacity 0.7s ease, color 0.35s ease !important;
    }
    #narrative[data-tone="success"] { color: #d1fae5 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(52,211,153,0.5) !important; }
    #narrative[data-tone="danger"] { color: #fee2e2 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 18px rgba(248,113,113,0.55) !important; }
    #narrative[data-tone="warn"] { color: #fef3c7 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(251,191,36,0.48) !important; }
    #narrative[data-tone="muted"] { color: #cbd5e1 !important; }
    #narrative[data-typing="1"]::after {
      content: "▍";
      display: inline-block;
      margin-left: 3px;
      color: rgba(var(--hud-accent-rgb, 0, 255, 153), 0.95);
      opacity: 0.9;
      animation: wpStoryCaret 0.72s steps(1, end) infinite;
    }
    @keyframes wpStoryCaret {
      0%, 49% { opacity: 0.95; }
      50%, 100% { opacity: 0.08; }
    }
    @media (max-width: 640px) {
      #narrative-container {
        bottom: clamp(46px, 9vh, 88px) !important;
        width: 92vw !important;
        max-width: 92vw !important;
      }
      #narrative {
        font-size: clamp(0.76rem, min(3.7vw, 3.0vh), 1.02rem) !important;
        line-height: 1.38 !important;
        letter-spacing: 0.015em !important;
      }
    }
    @media (max-height: 480px) and (orientation: landscape) {
      #narrative-container {
        bottom: clamp(26px, 8vh, 52px) !important;
        width: min(82vw, 760px) !important;
      }
      #narrative {
        font-size: clamp(0.72rem, min(2.4vh, 2.6vw), 0.94rem) !important;
        line-height: 1.3 !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      #narrative[data-typing="1"]::after { animation: none; opacity: 0; }
    }
  </style>
  <script>
    (function () {
      if (window.WPBossStory) return;
      var CFG = JSON.parse(${safeJsonForScriptTag(JSON.stringify({
        slug: 'voi chin nga',
        isLight: false,
        intro: '"Alas… thou wakest the nine-tusked bastion of the fen."',
        defeat: '"Lay me down… soft moss shall veil my crimson cloth."',
        phases: [
          '"Nine ivory tusks have guarded this marsh road an age."',
          '"Crimson silk and gold grow heavy upon my weathered back."',
          '"Pass not, O stray. The mire lieth deep beneath my feet."',
          '"My golden diadem dimmeth in the endless mist."',
          '"I recall not the king who bound this sun-cloth to my spine."',
          '"Thy steel ringeth sorrowful against my nine curved tusks."',
          '"Hngh… why dost thou bruise an ancient royal ward?"',
          '"Khh! A tusk splintereth above the peat!"',
          '"Even sacred ivory remembereth the weight of war."',
          '"Tch… my foreleg bendeth toward the reeds."',
          '"Strike on, if thy road granteth no mercy."',
          '"Hrk… my gilded brow sinketh into the mud…"',
          '"Agh… hear the old bronze bells give way."',
          '"Blessed stillness… cometh at long last."',
          '"Pass, O wanderer… tread gently by my tusks."',
        ],
        extra: {},
        autoCycleSec: 0,
      }))});
      var CHARS_PER_SEC = 42;
      var HOLD_SEC = 5.8;
      var DIM_OPACITY = 0.22;

      var el = null;
      var currentFull = '';
      var shownLen = 0;
      var typingActive = false;
      var charAcc = 0;
      var holdElapsed = 0;
      var lastStamp = 0;
      var rafId = 0;
      var autoCycleAcc = 0;
      var autoCycleIdx = 0;
      var writingInternal = false;
      var rawDesc = null;
      var speakSeq = 0;
      var pendingLiveSpeak = false;
      var lastSpeakAt = -10;

      function getRawSetter() {
        if (rawDesc) return rawDesc;
        var proto = window.HTMLElement && HTMLElement.prototype;
        var nodeProto = window.Node && Node.prototype;
        rawDesc = {
          innerText: proto ? Object.getOwnPropertyDescriptor(proto, 'innerText') : null,
          textContent: nodeProto ? Object.getOwnPropertyDescriptor(nodeProto, 'textContent') : null,
        };
        return rawDesc;
      }

      function writeRaw(node, text) {
        var desc = getRawSetter();
        writingInternal = true;
        try {
          if (desc.textContent && desc.textContent.set) {
            desc.textContent.set.call(node, text);
          } else {
            node.nodeValue = text;
          }
        } finally {
          writingInternal = false;
        }
      }

      function normalizeInput(txt) {
        var s = String(txt == null ? '' : txt).replace(/\\s+/g, ' ').trim();
        if (!s) return '';
        var upper = s.toUpperCase();
        if (CFG.extra) {
          if (Object.prototype.hasOwnProperty.call(CFG.extra, upper)) return CFG.extra[upper];
          if (Object.prototype.hasOwnProperty.call(CFG.extra, s)) return CFG.extra[s];
        }
        if (upper === 'CHALLENGE PASSED' || upper === 'VICTORY') return CFG.defeat || s;
        if (upper === 'EXIT SIGNAL FOUND' || upper === 'BOSS DEFEATED' || upper === 'SYSTEM OFFLINE') return CFG.defeat || s;
        if (upper === 'PUNISHMENT!') return 'Entropy exacts its toll in blinding weight.';
        return s;
      }

      function isPaused() {
        try {
          return Boolean(window.game && window.game.active === true && window.game.paused === true);
        } catch (_) {
          return false;
        }
      }

      function isCombatLive() {
        try {
          var g = window.game;
          if (g) {
            if (g.active !== true || g.paused === true) return false;
            if (g.launchOpen || g.armoryOpen || g.levelUpOpen || g.victoryOpen || g.defeatOpen || g.bossPrologueActive) return false;
            return true;
          }
          return !window.WPBossLoading || window.WPBossLoading.ready !== false;
        } catch (_) {
          return false;
        }
      }

      function prefersReducedMotion() {
        try {
          return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_) {
          return false;
        }
      }

      function triggerSpeakRoarAndJiggle(text, seq) {
        var nowSec = ((window.performance && typeof performance.now === 'function') ? performance.now() : Date.now()) / 1000;
        if (nowSec - lastSpeakAt < 0.42) return;
        lastSpeakAt = nowSec;
        try {
          window.dispatchEvent(new CustomEvent('wp-boss-speak', {
            detail: { slug: CFG.slug, text: text, seq: seq }
          }));
        } catch (_) {}
        if (prefersReducedMotion()) return;
        try {
          var bosses = document.querySelectorAll('[data-ws-mimic-boss="true"]');
          for (var i = 0; i < bosses.length; i++) {
            var bEl = bosses[i];
            if (bEl && typeof bEl.animate === 'function') {
              bEl.animate([
                { scale: '1 1', translate: '0px 0px' },
                { scale: '1.06 0.94', translate: '-6px 3px' },
                { scale: '0.95 1.05', translate: '6px -4px' },
                { scale: '1.03 0.98', translate: '-3px 2px' },
                { scale: '1 1', translate: '0px 0px' }
              ], { duration: 460, easing: 'ease-out' });
            }
          }
        } catch (_) {}
        try {
          if (document.body && typeof document.body.animate === 'function') {
            document.body.animate([
              { translate: '0px 0px' },
              { translate: '4px -3px' },
              { translate: '-4px 3px' },
              { translate: '2px -2px' },
              { translate: '0px 0px' }
            ], { duration: 380, easing: 'ease-out' });
          }
        } catch (_) {}
      }

      function ensureLoop() {
        if (rafId) return;
        lastStamp = (window.performance && typeof performance.now === 'function') ? performance.now() : Date.now();
        rafId = requestAnimationFrame(step);
      }

      function startTyping(text) {
        var target = normalizeInput(text);
        if (!el || !target) return;
        if (target === currentFull && (typingActive || shownLen >= target.length)) return;

        currentFull = target;
        shownLen = 0;
        charAcc = 0;
        holdElapsed = 0;
        typingActive = true;
        el.dataset.fullText = target;
        el.dataset.typing = '1';
        el.style.opacity = '1';
        writeRaw(el, '');
        if (isCombatLive()) {
          pendingLiveSpeak = false;
          triggerSpeakRoarAndJiggle(target, speakSeq++);
        } else {
          pendingLiveSpeak = true;
        }
        ensureLoop();
      }

      function step(now) {
        rafId = requestAnimationFrame(step);
        if (!el || !el.isConnected) {
          bind();
          if (!el) return;
        }
        var stamp = typeof now === 'number' ? now : Date.now();
        var dt = Math.max(0, Math.min(0.1, (stamp - lastStamp) / 1000));
        lastStamp = stamp;
        if (isPaused()) return;

        if (pendingLiveSpeak && currentFull && isCombatLive()) {
          pendingLiveSpeak = false;
          triggerSpeakRoarAndJiggle(currentFull, speakSeq++);
        }

        if (CFG.autoCycleSec > 0 && CFG.phases && CFG.phases.length > 0) {
          autoCycleAcc += dt;
          if (autoCycleAcc >= CFG.autoCycleSec) {
            autoCycleAcc = 0;
            startTyping(CFG.phases[autoCycleIdx % CFG.phases.length]);
            autoCycleIdx++;
          }
        }

        if (!currentFull) return;

        if (typingActive) {
          charAcc += dt * CHARS_PER_SEC;
          var nextLen = Math.min(currentFull.length, Math.floor(charAcc));
          if (nextLen !== shownLen) {
            shownLen = nextLen;
            writeRaw(el, currentFull.slice(0, shownLen));
          }
          if (shownLen >= currentFull.length) {
            typingActive = false;
            holdElapsed = 0;
            el.dataset.typing = '0';
          }
        } else if (holdElapsed < HOLD_SEC + 1.2) {
          holdElapsed += dt;
          if (holdElapsed >= HOLD_SEC && el.style.opacity !== String(DIM_OPACITY)) {
            el.style.opacity = String(DIM_OPACITY);
          }
        }
      }

      function bind() {
        var node = document.getElementById('narrative');
        if (!node) return;
        el = node;
        if (!node.__wpStoryBound) {
          node.__wpStoryBound = true;
          var desc = getRawSetter();
          var readFull = function () { return currentFull; };
          var intercept = function (val) {
            if (writingInternal) {
              if (desc.textContent && desc.textContent.set) desc.textContent.set.call(node, val);
              return;
            }
            startTyping(val);
          };
          try {
            Object.defineProperty(node, 'innerText', {
              configurable: true,
              enumerable: true,
              get: readFull,
              set: intercept,
            });
          } catch (_) {}
          try {
            Object.defineProperty(node, 'textContent', {
              configurable: true,
              enumerable: true,
              get: readFull,
              set: intercept,
            });
          } catch (_) {}
        }
        var seed = (node.dataset && node.dataset.fullText) || (getRawSetter().textContent && getRawSetter().textContent.get.call(node)) || CFG.intro || '';
        if (seed && !currentFull) {
          startTyping(seed);
        } else {
          ensureLoop();
        }
      }

      window.addEventListener('purgatory-boss-reset', function () {
        currentFull = '';
        shownLen = 0;
        typingActive = false;
        autoCycleAcc = 0;
        autoCycleIdx = 0;
        if (CFG.intro) startTyping(CFG.intro);
      });

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind, { once: true });
      } else {
        bind();
      }

      window.WPBossStory = {
        config: CFG,
        say: startTyping,
        getCurrentLine: function () { return currentFull; },
        isTyping: function () { return typingActive; },
        getPhaseLine: function (phaseIndex) {
          var idx = Math.max(0, Math.min(CFG.phases.length - 1, phaseIndex));
          return CFG.phases[idx];
        },
        reset: function () {
          currentFull = '';
          shownLen = 0;
          typingActive = false;
          if (CFG.intro) startTyping(CFG.intro);
        },
        bind: bind,
      };
    })();
  </script>
  <!-- ==== /BOSS STORY ==== -->
</head>
<body>
  <div class="progress-bar" id="progressBar"></div>
  <div id="narrative-container">
    <div id="narrative">&quot;Alas… thou wakest the nine-tusked bastion of the fen.&quot;</div>
  </div>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="flash-overlay"></div>
  <div class="overlay"></div>

  <script>
    window.__VOICHINGA_DATA__ = JSON.parse(${jsonPayload});
  </script>

  <!-- ==== BOSS TIME ==== -->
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
  <!-- ==== /BOSS TIME ==== -->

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

      // Procedural Web Audio SFX (fen quake stomp, delayed charge glint chime, lotus blast, root eruption)
      let audioCtx = null;
      function unlockAudio() {
        if (!audioCtx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) audioCtx = new AC();
        }
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      }
      window.addEventListener('pointerdown', unlockAudio, { passive: true });

      function playSfx(kind, xOrPan, extra) {
        const ba = window.WPBossAudio;
        if (ba) {
          const px = typeof xOrPan === 'number' ? xOrPan : bossX;
          if (kind === 'stomp') { ba.slam(px, extra || 380); return; }
          if (kind === 'glint' || kind === 'telegraph') { ba.telegraph(px, extra || 1); return; }
          if (kind === 'trumpet') { ba.windup(px); ba.charge(px, 2); return; }
          if (kind === 'cleave') { ba.slash(px, extra || 210); return; }
          if (kind === 'charge') { ba.dash(px, extra || 740); return; }
          if (kind === 'charge_coil') { ba.charge(px, extra || 1); return; }
          if (kind === 'root_spike') { ba.pop(px, extra || 165); return; }
          if (kind === 'shot') { ba.shot(px, extra || 90); return; }
          if (kind === 'windup') { ba.windup(px); return; }
          if (kind === 'roar') { ba.roar(px); return; }
          if (kind === 'defeat') { ba.defeat(); return; }
        }
        if (!audioCtx || audioCtx.state !== 'running') return;
        const now = audioCtx.currentTime;
        try {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          if (kind === 'stomp') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(112, now);
            osc.frequency.exponentialRampToValueAtTime(26, now + 0.36);
            gain.gain.setValueAtTime(0.28, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
            osc.start(now);
            osc.stop(now + 0.42);
          } else if (kind === 'glint') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(1240, now + 0.22);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
            osc.start(now);
            osc.stop(now + 0.28);
          } else if (kind === 'trumpet') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, now);
            osc.frequency.exponentialRampToValueAtTime(480, now + 0.18);
            osc.frequency.exponentialRampToValueAtTime(340, now + 0.52);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
            osc.start(now);
            osc.stop(now + 0.58);
          } else if (kind === 'cleave') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(680, now);
            osc.frequency.exponentialRampToValueAtTime(175, now + 0.22);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now);
            osc.stop(now + 0.27);
          } else if (kind === 'charge') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(98, now);
            osc.frequency.exponentialRampToValueAtTime(42, now + 0.30);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
            osc.start(now);
            osc.stop(now + 0.34);
          }
        } catch (e) {}
      }

      // Custom canvas-baked Ivory Ward + Voi Chin Nga projectile sprites (zero external 404s!)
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

        // 1: Ivory-Pink Tusk Blade Crescent (1 for each of the 9 tusks!)
        spriteCache.tuskCrescent = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#ff64c8';
          o.shadowBlur = 16;
          o.fillStyle = '#ff64c8';
          o.beginPath();
          o.arc(-6, 0, 48, -Math.PI * 0.44, Math.PI * 0.44);
          o.arc(-20, 0, 42, Math.PI * 0.40, -Math.PI * 0.40, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#f7f1e1';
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

        // 2: Sweeping Ringed Trunk-Whip Emerald-Lotus Shock Arc
        spriteCache.trunkWhip = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ff99';
          o.shadowBlur = 18;
          o.fillStyle = '#00ff99';
          o.beginPath();
          o.arc(-10, 0, 54, -Math.PI * 0.48, Math.PI * 0.48);
          o.arc(-24, 0, 46, Math.PI * 0.44, -Math.PI * 0.44, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#ffb8e6';
          o.beginPath();
          o.arc(-8, 0, 48, -Math.PI * 0.36, Math.PI * 0.36);
          o.arc(-18, 0, 42, Math.PI * 0.34, -Math.PI * 0.34, true);
          o.closePath();
          o.fill();
          o.strokeStyle = '#ffffff';
          o.lineWidth = 3;
          o.beginPath();
          o.arc(-12, 0, 45, -Math.PI * 0.32, Math.PI * 0.32);
          o.stroke();
          o.restore();
        }, 136, 136);

        // 3: Ivory Ward Glowing Homing Pink Lotus Blossom (lotus_fan)
        spriteCache.lotusBlossom = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#ff64c8';
          o.shadowBlur = 16;
          for (let i = 0; i < 6; i++) {
            o.save();
            o.rotate((i / 6) * Math.PI * 2);
            o.fillStyle = i % 2 === 0 ? '#ff64c8' : '#ffb8e6';
            o.beginPath();
            o.moveTo(0, 0);
            o.quadraticCurveTo(16, -22, 0, -40);
            o.quadraticCurveTo(-16, -22, 0, 0);
            o.fill();
            o.restore();
          }
          o.shadowColor = '#00ff99';
          o.shadowBlur = 10;
          o.fillStyle = '#00ff99';
          o.beginPath();
          o.arc(0, 0, 12, 0, Math.PI * 2);
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(0, 0, 6, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 108, 108);

        // 4: Ivory Ward Jade Quake Emerald Leaf Shard (jade_quake)
        spriteCache.jadeQuake = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ff99';
          o.shadowBlur = 14;
          o.fillStyle = '#00bf76';
          o.strokeStyle = '#a8ffdc';
          o.lineWidth = 2.8;
          o.beginPath();
          o.moveTo(38, 0);
          o.quadraticCurveTo(8, -24, -34, 0);
          o.quadraticCurveTo(8, 24, 38, 0);
          o.closePath();
          o.fill();
          o.stroke();
          o.strokeStyle = '#ffffff';
          o.lineWidth = 2;
          o.beginPath();
          o.moveTo(-26, 0);
          o.lineTo(30, 0);
          o.stroke();
          o.restore();
        }, 96, 96);

        // 5: Spiked Bamboo Root Spear (pillar_hazard — domino fen root eruption!)
        spriteCache.rootPillar = makeSprite((o, s, sh) => {
          const cx = s / 2;
          o.save();
          o.shadowColor = '#00ff99';
          o.shadowBlur = 16;

          // Flared tangled fen root spurs at base
          o.fillStyle = '#005c3b';
          o.beginPath();
          o.moveTo(cx - 30, sh - 8);
          o.lineTo(cx - 14, sh - 34);
          o.lineTo(cx + 14, sh - 34);
          o.lineTo(cx + 30, sh - 8);
          o.closePath();
          o.fill();

          // Tapered spiked bamboo culm spear shaft
          const grad = o.createLinearGradient(0, sh, 0, 8);
          grad.addColorStop(0, '#006b44');
          grad.addColorStop(0.5, '#00ff99');
          grad.addColorStop(0.84, '#ffb8e6');
          grad.addColorStop(1, '#ffffff');
          o.fillStyle = grad;
          o.beginPath();
          o.moveTo(cx, 6);
          o.lineTo(cx + 17, sh * 0.30);
          o.lineTo(cx + 21, sh - 12);
          o.lineTo(cx - 21, sh - 12);
          o.lineTo(cx - 17, sh * 0.30);
          o.closePath();
          o.fill();

          // Sharp diagonal side-thorns / bamboo root spikes jutting from culm nodes
          const nodeYs = [sh * 0.32, sh * 0.54, sh * 0.76];
          for (let ni = 0; ni < nodeYs.length; ni++) {
            const ny = nodeYs[ni];
            const hw = 16 + ni * 2.5;
            // Left barb
            o.fillStyle = ni === 0 ? '#ffb8e6' : '#00ff99';
            o.beginPath();
            o.moveTo(cx - hw + 2, ny + 8);
            o.lineTo(cx - hw - 15, ny - 12);
            o.lineTo(cx - hw + 5, ny - 4);
            o.closePath();
            o.fill();
            // Right barb
            o.beginPath();
            o.moveTo(cx + hw - 2, ny + 8);
            o.lineTo(cx + hw + 15, ny - 12);
            o.lineTo(cx + hw - 5, ny - 4);
            o.closePath();
            o.fill();
            // Crisp bamboo culm ring ridge
            o.strokeStyle = '#ffffff';
            o.lineWidth = 3;
            o.beginPath();
            o.moveTo(cx - hw - 2, ny);
            o.lineTo(cx + hw + 2, ny);
            o.stroke();
          }

          // Center spear-edge highlight
          o.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          o.lineWidth = 2.4;
          o.beginPath();
          o.moveTo(cx, 10);
          o.lineTo(cx, sh - 18);
          o.stroke();
          o.restore();
        }, 96, 192);

        // 6: Sacred Emerald-Banded Pearl-Ivory Spirit Tusk Lance
        spriteCache.spiritTusk = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ff99';
          o.shadowBlur = 14;
          o.fillStyle = '#f7f1e1';
          o.beginPath();
          o.moveTo(42, 0);
          o.quadraticCurveTo(10, -14, -34, -10);
          o.lineTo(-36, 10);
          o.quadraticCurveTo(10, 14, 42, 0);
          o.closePath();
          o.fill();
          // Twin glowing emerald & lotus rings around spirit tusk
          o.fillStyle = '#00ff99';
          o.fillRect(-24, -11, 8, 22);
          o.fillStyle = '#ff64c8';
          o.fillRect(-8, -10, 7, 20);
          o.fillStyle = '#ffffff';
          o.fillRect(-22, -11, 3, 22);
          o.fillRect(-6, -10, 3, 20);
          o.restore();
        }, 104, 104);

        // 7: Emerald-Lotus Impact Spark
        spriteCache.impactSpark = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#ff64c8';
          o.shadowBlur = 12;
          o.fillStyle = '#00ff99';
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            const r = i % 2 === 0 ? 32 : 11;
            if (i === 0) o.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else o.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          o.closePath();
          o.fill();
          o.fillStyle = '#ffb8e6';
          o.beginPath();
          o.arc(0, 0, 12, 0, Math.PI * 2);
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(0, 0, 6, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 84, 84);
      })();

      // Offscreen ASCII frame baker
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
                octx.fillStyle = INKS[inkIdx] || '#f7f1e1';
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

      // Boss & Arena State (Ivory Ward — Petrified Bastion of the Fen 15 poetic phases)
      const TOTAL_DURATION = 480;
      const phases = [
        { time: 0, cooldown: 2.4, pattern: 'seismic_stomp', text: '"Nine ivory tusks have guarded this marsh road an age."' },
        { time: 32, cooldown: 2.3, pattern: 'trunk_tusk_cleave', text: '"Crimson silk and gold grow heavy upon my weathered back."' },
        { time: 64, cooldown: 2.2, pattern: 'trumpet_barrage', text: '"Pass not, O stray. The mire lieth deep beneath my feet."' },
        { time: 96, cooldown: 2.1, pattern: 'tusk_charge', text: '"My golden diadem dimmeth in the endless mist."' },
        { time: 128, cooldown: 2.0, pattern: 'seismic_stomp', text: '"I recall not the king who bound this sun-cloth to my spine."' },
        { time: 160, cooldown: 1.9, pattern: 'trunk_tusk_cleave', text: '"Thy steel ringeth sorrowful against my nine curved tusks."' },
        { time: 192, cooldown: 1.8, pattern: 'trumpet_barrage', text: '"Hngh… why dost thou bruise an ancient royal ward?"' },
        { time: 224, cooldown: 1.7, pattern: 'tusk_charge', text: '"Khh! A tusk splintereth above the peat!"' },
        { time: 256, cooldown: 1.6, pattern: 'seismic_stomp', text: '"Even sacred ivory remembereth the weight of war."' },
        { time: 288, cooldown: 1.5, pattern: 'trunk_tusk_cleave', text: '"Tch… my foreleg bendeth toward the reeds."' },
        { time: 320, cooldown: 1.4, pattern: 'trumpet_barrage', text: '"Strike on, if thy road granteth no mercy."' },
        { time: 352, cooldown: 1.3, pattern: 'tusk_charge', text: '"Hrk… my gilded brow sinketh into the mud…"' },
        { time: 384, cooldown: 1.2, pattern: 'seismic_stomp', text: '"Agh… hear the old bronze bells give way."' },
        { time: 416, cooldown: 1.1, pattern: 'trunk_tusk_cleave', text: '"Blessed stillness… cometh at long last."' },
        { time: 448, cooldown: 0.95, pattern: 'trumpet_barrage', text: '"Pass, O wanderer… tread gently by my tusks."' }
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

      // Pattern beat trackers & anticipated charge state machine
      let stompBeat = 0;
      let chargeBeat = 0;
      let chargePhase = 'idle'; // 'idle' | 'coil' | 'glint' | 'dash' | 'brake'
      let chargePhaseTimer = 0;
      let chargePhaseDur = 1;
      let chargeOrigin = { x: 0, y: 0 };
      let chargeCoilPos = { x: 0, y: 0 };
      let chargeEnd = { x: 0, y: 0 };
      let chargeAngle = 0;
      let chargeDashProg = 0;
      let cleaveBeat = 0;
      let trumpetBeat = 0;

      const mimics = [];
      const activeZones = [];
      const zoneFlashes = [];
      const fissureLanes = [];
      const chargeCorridors = [];
      const circleTelegraphs = [];
      const rootTelegraphs = [];
      const shockRings = [];
      const glintSparks = [];
      const dustMotes = [];
      const muzzleFlashes = [];
      const delayedTasks = [];

      function scheduleTask(frames, fn) {
        delayedTasks.push({ life: frames, fn });
      }

      function getPlayerPos() {
        const g = window.game;
        if (g && g.player && typeof g.player.x === 'number' && typeof g.player.y === 'number') {
          return { x: g.player.x, y: g.player.y };
        }
        return { x: vw * 0.5 + Math.cos(standaloneTime * 0.7) * vw * 0.24, y: vh * 0.74 };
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

      function setFlash(intensity, fx, fy) {
        flashAmt = Math.max(flashAmt, intensity);
        if (fx != null) document.documentElement.style.setProperty('--flash-x', ((fx / vw) * 100).toFixed(1) + '%');
        if (fy != null) document.documentElement.style.setProperty('--flash-y', ((fy / vh) * 100).toFixed(1) + '%');
      }

      function spawnGlint(x, y, maxR, color) {
        glintSparks.push({ x, y, life: 20, maxLife: 20, maxR: (maxR || 86) * layout.arenaScale, color: color || '#ffb8e6' });
      }

      function spawnMuzzleFlash(x, y, maxR) {
        muzzleFlashes.push({ x, y, life: 16, maxLife: 16, maxR: (maxR || 64) * layout.arenaScale });
      }

      function spawnCircleTelegraph(x, y, radius, durationFrames, onTrigger) {
        circleTelegraphs.push({
          x: Math.max(radius * 0.5, Math.min(vw - radius * 0.5, x)),
          y: Math.max(radius * 0.5, Math.min(vh - radius * 0.5, y)),
          radius: radius * layout.arenaScale,
          life: durationFrames,
          maxLife: durationFrames,
          onTrigger
        });
      }

      const DOMINO_STEP_FRAMES = 5;

      function spawnDominoRootChain(x0, y0, angle, count, warnFrames) {
        const n = Math.max(4, count || 9);
        const pillarW = Math.round(76 * layout.arenaScale);
        const pillarH = Math.round(168 * layout.arenaScale);
        const stepDist = Math.round(68 * layout.arenaScale);
        const marginX = pillarW * 0.6;
        const marginY = pillarH * 0.52;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const slots = [];
        for (let k = 0; k < n; k++) {
          const rawX = x0 + cosA * (k * stepDist);
          const rawY = y0 + sinA * (k * stepDist);
          const sx = Math.max(marginX, Math.min(vw - marginX, rawX));
          const sy = Math.max(marginY, Math.min(vh - marginY, rawY));
          slots.push({ x: sx, y: sy, w: pillarW, h: pillarH });
        }
        const first = slots[0];
        const last = slots[slots.length - 1];
        rootTelegraphs.push({
          x0: first.x,
          y0: first.y,
          x1: last.x,
          y1: last.y,
          angle: Math.atan2(last.y - first.y, last.x - first.x),
          halfW: pillarW * 0.48,
          slots,
          phase: 'warn',
          warnLife: warnFrames,
          maxWarn: warnFrames,
          glinted: false,
          nextIdx: 0,
          dominoTimer: 0,
          stepFrames: DOMINO_STEP_FRAMES
        });
        playSfx('telegraph', first.x, n);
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
          color: color || '#00ff99',
          glinted: false,
          onDetonate: onDetonate || null
        });
      }

      function detonateDangerZone(z) {
        zoneFlashes.push({ kind: z.kind, pts: z.pts, cx: z.cx, cy: z.cy, life: 20, maxLife: 20, color: z.color });
        setFlash(0.68, z.cx, z.cy);
        screenShake = Math.max(screenShake, 14);
        shockRings.push({ x: z.cx, y: z.cy, r0: 20, r1: 215 * layout.arenaScale, life: 24, maxLife: 24, color: z.color || '#00ff99' });

        let minX = vw, maxX = 0, minY = vh, maxY = 0;
        for (let i = 0; i < z.pts.length; i++) {
          if (z.pts[i].x < minX) minX = z.pts[i].x;
          if (z.pts[i].x > maxX) maxX = z.pts[i].x;
          if (z.pts[i].y < minY) minY = z.pts[i].y;
          if (z.pts[i].y > maxY) maxY = z.pts[i].y;
        }
        const stepPx = Math.max(76, Math.round(92 * layout.arenaScale));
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
        let src = spriteCache.jadeQuake;
        let w = Math.round(64 * layout.arenaScale);
        let h = w;
        let life = 190;
        let spin = 0;

        if (kind === 'tusk_crescent') {
          src = spriteCache.tuskCrescent;
          w = h = Math.round(106 * layout.arenaScale);
          life = 175;
        } else if (kind === 'trunk_whip') {
          src = spriteCache.trunkWhip;
          w = h = Math.round(142 * layout.arenaScale);
          life = 165;
        } else if (kind === 'lotus_fan') {
          src = spriteCache.lotusBlossom;
          w = h = Math.round(74 * layout.arenaScale);
          life = 215;
          spin = 0.10;
        } else if (kind === 'jade_quake') {
          src = spriteCache.jadeQuake;
          w = h = Math.round(64 * layout.arenaScale);
          life = 155;
          spin = 0.06;
        } else if (kind === 'pillar_hazard') {
          src = spriteCache.rootPillar;
          w = Math.round(84 * layout.arenaScale);
          h = Math.round(168 * layout.arenaScale);
          life = 185;
          spin = 0;
        } else if (kind === 'spirit_tusk') {
          src = spriteCache.spiritTusk;
          w = h = Math.round(86 * layout.arenaScale);
          life = 185;
        } else if (kind === 'impact_spark') {
          src = spriteCache.impactSpark;
          w = h = Math.round(50 * layout.arenaScale);
          life = 14;
          spin = 0.16;
        }

        if (cfg.size) {
          w = cfg.size;
          h = kind === 'pillar_hazard' ? Math.round(cfg.size * 2) : cfg.size;
        }
        if (cfg.life) life = cfg.life;
        if (cfg.spin != null) spin = cfg.spin;

        img.src = src;
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.style.width = w + 'px';
        img.style.height = h + 'px';
        img.style.opacity = '1';
        img.style.transform = 'translate3d(' + (ox - w * 0.5).toFixed(1) + 'px,' + (oy - h * 0.5).toFixed(1) + 'px,0) rotate(' + angle.toFixed(3) + 'rad)';
        img.style.zIndex = String(Math.floor(1000 + Math.random() * 60));
        document.body.appendChild(img);

        const m = {
          el: img,
          x: ox,
          y: oy,
          vx: Math.cos(angle) * speed * layout.arenaScale,
          vy: Math.sin(angle) * speed * layout.arenaScale,
          w,
          h,
          scale: 1,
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
        circleTelegraphs.length = 0;
        rootTelegraphs.length = 0;
        shockRings.length = 0;
        glintSparks.length = 0;
        muzzleFlashes.length = 0;
        delayedTasks.length = 0;
        stompBeat = 0;
        chargeBeat = 0;
        chargePhase = 'idle';
        chargePhaseTimer = 0;
        chargeDashProg = 0;
        cleaveBeat = 0;
        trumpetBeat = 0;
      }

      function beginAnticipatedChargeDash(coilDur, glintDur) {
        const target = getPlayerPos();
        const ang = Math.atan2(target.y - bossY, target.x - bossX);
        bossFacing = Math.cos(ang) > 0 ? -1 : 1;
        chargeAngle = ang;
        chargeOrigin = { x: bossX, y: bossY };

        // Recoil backward during anticipation coil for unmistakable wind-up!
        const recoilDist = 52 * layout.arenaScale;
        chargeCoilPos = {
          x: Math.max(vw * 0.12, Math.min(vw * 0.88, bossX - Math.cos(ang) * recoilDist)),
          y: Math.max(vh * 0.22, Math.min(vh * 0.78, bossY - Math.sin(ang) * recoilDist))
        };

        const dashDist = Math.min(
          Math.max(vw, vh) * 0.66,
          Math.hypot(target.x - chargeCoilPos.x, target.y - chargeCoilPos.y) + 190 * layout.arenaScale
        );
        chargeEnd = {
          x: Math.max(vw * 0.13, Math.min(vw * 0.87, chargeCoilPos.x + Math.cos(ang) * dashDist)),
          y: Math.max(vh * 0.22, Math.min(vh * 0.80, chargeCoilPos.y + Math.sin(ang) * dashDist))
        };

        chargePhase = 'coil';
        chargePhaseTimer = 0;
        chargePhaseDur = coilDur;
        const totalWarn = coilDur + glintDur;
        const halfW = Math.round(76 * layout.arenaScale);

        chargeCorridors.push({
          x0: chargeCoilPos.x,
          y0: chargeCoilPos.y,
          x1: chargeEnd.x,
          y1: chargeEnd.y,
          halfW,
          life: totalWarn,
          maxLife: totalWarn,
          glintThreshold: coilDur / totalWarn
        });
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
          playSfx('windup', bossX);
        } else if (pat === 'tusk_charge') {
          bossState = 'tusk_charge';
          animBank = 'charge';
          animIdx = 0;
          chargeBeat = 1;
          beginAnticipatedChargeDash(40, 16);
          playSfx('charge_coil', bossX, 1);
        } else if (pat === 'trunk_tusk_cleave') {
          bossState = 'trunk_tusk_cleave';
          animBank = 'cleave';
          animIdx = 0;
          cleaveBeat = 0;
          playSfx('windup', bossX);
        } else if (pat === 'trumpet_barrage' || pat === 'root_eruption') {
          bossState = 'trumpet_barrage';
          animBank = 'trumpet';
          animIdx = 0;
          trumpetBeat = 0;
          playSfx('windup', bossX);
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        playSfx('defeat', bossX);
        clearDynamicEntities();
        canvas.style.opacity = '0.24';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.dataset.tone = 'success';
          narrEl.innerText = (window.WPBossStory && window.WPBossStory.config && window.WPBossStory.config.defeat)
            ? window.WPBossStory.config.defeat
            : '"Lay me down… soft moss shall veil my crimson cloth."';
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
        if (window.WPBossStory && typeof window.WPBossStory.reset === 'function') {
          window.WPBossStory.reset();
        } else if (narrEl) {
          narrEl.innerText = '"Alas… thou wakest the nine-tusked bastion of the fen."';
          delete narrEl.dataset.tone;
        }
        window.WPBossTime.reset();
      }
      window.addEventListener('purgatory-boss-reset', resetEncounter);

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

        // Ambient Ivory Ward emerald & lotus-pink fen spores drifting around Voichinga
        if (!isBossDead && Math.random() < 0.34 * step) {
          const tk = getTuskApexPos();
          dustMotes.push({
            x: tk.x + (Math.random() - 0.5) * 160,
            y: tk.y + (Math.random() - 0.5) * 100,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -0.6 - Math.random() * 1.1,
            life: 36 + Math.random() * 24,
            maxLife: 60,
            pink: Math.random() < 0.42
          });
        }
        for (let i = dustMotes.length - 1; i >= 0; i--) {
          const d = dustMotes[i];
          d.x += d.vx * step;
          d.y += d.vy * step;
          d.life -= step;
          const a = Math.max(0, d.life / d.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.80;
          fxCtx.fillStyle = d.pink ? '#ff64c8' : '#00ff99';
          fxCtx.beginPath();
          fxCtx.arc(d.x, d.y, (1.7 + a * 2.1) * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (d.life <= 0) dustMotes.splice(i, 1);
        }

        // 0A. Domino Spiked Bamboo Root Eruption Telegraphs (full range + one-by-one domino eruption!)
        for (let i = rootTelegraphs.length - 1; i >= 0; i--) {
          const rt = rootTelegraphs[i];
          const slots = rt.slots || [];
          const n = slots.length;
          if (n === 0) { rootTelegraphs.splice(i, 1); continue; }

          if (rt.phase === 'warn') {
            rt.warnLife -= step;
            const prog = Math.min(1, 1 - Math.max(0, rt.warnLife / Math.max(1, rt.maxWarn)));
            const near = prog > 0.78;
            if (near && !rt.glinted) {
              rt.glinted = true;
              spawnGlint(slots[0].x, slots[0].y, 92, '#ffb8e6');
            }

            // Draw full-range domino corridor from first slot to last slot
            const dx = rt.x1 - rt.x0;
            const dy = rt.y1 - rt.y0;
            const len = Math.max(1, Math.hypot(dx, dy));
            const cosA = dx / len;
            const sinA = dy / len;
            const px = -sinA * rt.halfW;
            const py = cosA * rt.halfW;

            fxCtx.save();
            fxCtx.beginPath();
            fxCtx.moveTo(rt.x0 - cosA * rt.halfW + px, rt.y0 - sinA * rt.halfW + py);
            fxCtx.lineTo(rt.x1 + cosA * rt.halfW + px, rt.y1 + sinA * rt.halfW + py);
            fxCtx.lineTo(rt.x1 + cosA * rt.halfW - px, rt.y1 + sinA * rt.halfW - py);
            fxCtx.lineTo(rt.x0 - cosA * rt.halfW - px, rt.y0 - sinA * rt.halfW - py);
            fxCtx.closePath();
            fxCtx.fillStyle = near
              ? 'rgba(255, 100, 200, ' + (0.18 + (prog - 0.78) * 0.52).toFixed(3) + ')'
              : 'rgba(0, 255, 150, ' + (0.09 + prog * 0.12).toFixed(3) + ')';
            fxCtx.fill();

            fxCtx.setLineDash([12, 8]);
            fxCtx.lineDashOffset = -prog * 64;
            fxCtx.strokeStyle = near ? '#ffffff' : '#00ff99';
            fxCtx.lineWidth = near ? 3.2 : 2.1;
            fxCtx.stroke();
            fxCtx.setLineDash([]);

            // Draw each domino bamboo spike slot marker & directional charge sweep across full range
            for (let k = 0; k < n; k++) {
              const s = slots[k];
              const slotFrac = n > 1 ? k / (n - 1) : 0;
              const charged = prog >= slotFrac * 0.88;
              fxCtx.beginPath();
              fxCtx.arc(s.x, s.y, rt.halfW * 0.52, 0, Math.PI * 2);
              fxCtx.fillStyle = charged
                ? (near ? 'rgba(255, 255, 255, 0.34)' : 'rgba(255, 100, 200, 0.30)')
                : 'rgba(0, 255, 153, 0.14)';
              fxCtx.fill();
              fxCtx.strokeStyle = charged ? '#ffb8e6' : 'rgba(0, 255, 153, 0.72)';
              fxCtx.lineWidth = charged ? 2.4 : 1.5;
              fxCtx.stroke();

              // Faint spiked bamboo spear tip indicator at each slot
              const tipH = s.h * (charged ? 0.36 : 0.22);
              fxCtx.beginPath();
              fxCtx.moveTo(s.x, s.y - tipH);
              fxCtx.lineTo(s.x + 10, s.y + 4);
              fxCtx.lineTo(s.x - 10, s.y + 4);
              fxCtx.closePath();
              fxCtx.fillStyle = charged ? 'rgba(255, 184, 230, 0.55)' : 'rgba(0, 255, 153, 0.28)';
              fxCtx.fill();

              // Directional domino chevron pointing to next spike
              if (k < n - 1) {
                const ns = slots[k + 1];
                const mx = (s.x + ns.x) * 0.5;
                const my = (s.y + ns.y) * 0.5;
                fxCtx.strokeStyle = charged ? '#ffffff' : 'rgba(0, 255, 153, 0.65)';
                fxCtx.lineWidth = 2.0;
                fxCtx.beginPath();
                fxCtx.moveTo(mx - cosA * 9 + px * 0.22, my - sinA * 9 + py * 0.22);
                fxCtx.lineTo(mx + cosA * 6, my + sinA * 6);
                fxCtx.lineTo(mx - cosA * 9 - px * 0.22, my - sinA * 9 - py * 0.22);
                fxCtx.stroke();
              }
            }
            fxCtx.restore();

            if (rt.warnLife <= 0) {
              rt.phase = 'erupting';
              rt.nextIdx = 0;
              rt.dominoTimer = 0;
            }
          } else {
            // Active domino eruption: spawn one spiked bamboo root every stepFrames!
            rt.dominoTimer -= step;
            while (rt.dominoTimer <= 0 && rt.nextIdx < n) {
              const s = slots[rt.nextIdx];
              rt.nextIdx++;
              rt.dominoTimer += rt.stepFrames || DOMINO_STEP_FRAMES;
              if (!isBossDead) {
                spawnProjectile('pillar_hazard', s.x, s.y, 0, 0, { life: 165, size: s.w });
                shockRings.push({ x: s.x, y: s.y, r0: 10, r1: s.w * 1.15, life: 18, maxLife: 18, color: rt.nextIdx % 2 === 0 ? '#ff64c8' : '#00ff99' });
                spawnProjectile('impact_spark', s.x, s.y, Math.random() * Math.PI * 2, 0, { size: Math.round(44 * layout.arenaScale), life: 12, spin: 0.18 });
                screenShake = Math.max(screenShake, 5.5);
                playSfx('root_spike', s.x, 165);
              }
            }

            // Keep telegraphing remaining un-erupted tail slots so full range stays readable
            if (rt.nextIdx < n) {
              fxCtx.save();
              for (let k = rt.nextIdx; k < n; k++) {
                const s = slots[k];
                const isNext = k === rt.nextIdx;
                fxCtx.beginPath();
                fxCtx.arc(s.x, s.y, rt.halfW * (isNext ? 0.62 : 0.46), 0, Math.PI * 2);
                fxCtx.fillStyle = isNext ? 'rgba(255, 184, 230, 0.42)' : 'rgba(255, 100, 200, 0.18)';
                fxCtx.fill();
                fxCtx.strokeStyle = isNext ? '#ffffff' : '#00ff99';
                fxCtx.lineWidth = isNext ? 2.8 : 1.6;
                fxCtx.stroke();
              }
              fxCtx.restore();
            } else {
              rootTelegraphs.splice(i, 1);
            }
          }
        }

        // 0B. Ivory Ward Pulsing Pink-Dashed Ground Circle Telegraphs (Jade Quake Stomp!)
        for (let i = circleTelegraphs.length - 1; i >= 0; i--) {
          const ct = circleTelegraphs[i];
          ct.life -= step;
          const prog = Math.min(1, 1 - Math.max(0, ct.life / ct.maxLife));
          const near = prog > 0.78;

          fxCtx.save();
          // Growing inner pink-lotus fill
          fxCtx.fillStyle = near
            ? 'rgba(255, 184, 230, ' + (0.34 + (prog - 0.78) * 0.5).toFixed(3) + ')'
            : 'rgba(255, 100, 200, 0.28)';
          fxCtx.beginPath();
          fxCtx.arc(ct.x, ct.y, Math.max(4, ct.radius * prog), 0, Math.PI * 2);
          fxCtx.fill();

          // Outer pulsing dashed pink ring
          fxCtx.setLineDash([12, 8]);
          fxCtx.lineDashOffset = -prog * 60;
          fxCtx.strokeStyle = near ? '#ffffff' : 'rgba(255, 100, 200, 0.88)';
          fxCtx.lineWidth = near ? 3.5 : 2.8;
          fxCtx.beginPath();
          fxCtx.arc(ct.x, ct.y, ct.radius, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();

          if (ct.life <= 0) {
            if (typeof ct.onTrigger === 'function') ct.onTrigger(ct.x, ct.y);
            circleTelegraphs.splice(i, 1);
          }
        }

        // 1. Locked Anticipated Stampede Charge Corridors (coil -> frozen white-pink glint!)
        for (let i = chargeCorridors.length - 1; i >= 0; i--) {
          const cc = chargeCorridors[i];
          cc.life -= step;
          cc.elapsed = (cc.elapsed || 0) + step;
          const prog = 1 - Math.max(0, cc.life / cc.maxLife);
          const inGlint = prog >= (cc.glintThreshold || 0.70);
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
          fxCtx.fillStyle = inGlint
            ? 'rgba(255, 184, 230, ' + (0.28 + (prog - 0.7) * 0.65).toFixed(3) + ')'
            : 'rgba(0, 255, 150, ' + (0.07 + prog * 0.16).toFixed(3) + ')';
          fxCtx.fill();

          fxCtx.strokeStyle = inGlint ? '#ffffff' : '#00ff99';
          fxCtx.lineWidth = inGlint ? 3.8 : 2.0;
          fxCtx.beginPath();
          fxCtx.moveTo(cc.x0 + px, cc.y0 + py);
          fxCtx.lineTo(cc.x1 + px, cc.y1 + py);
          fxCtx.moveTo(cc.x0 - px, cc.y0 - py);
          fxCtx.lineTo(cc.x1 - px, cc.y1 - py);
          fxCtx.stroke();

          // Converging inner timing rails showing exact dodge release moment!
          const inner = inGlint ? 0.04 : Math.max(0.06, 1 - prog / (cc.glintThreshold || 0.7));
          fxCtx.strokeStyle = inGlint ? '#ff64c8' : '#ffb8e6';
          fxCtx.lineWidth = inGlint ? 2.6 : 1.6;
          fxCtx.beginPath();
          fxCtx.moveTo(cc.x0 + px * inner, cc.y0 + py * inner);
          fxCtx.lineTo(cc.x1 + px * inner, cc.y1 + py * inner);
          fxCtx.moveTo(cc.x0 - px * inner, cc.y0 - py * inner);
          fxCtx.lineTo(cc.x1 - px * inner, cc.y1 - py * inner);
          fxCtx.stroke();

          // Travelling stampede chevrons rushing down the locked lane (freeze crisp white during glint!)
          const spacing = 84;
          const offset = inGlint ? 24 : (cc.elapsed * 14) % spacing;
          fxCtx.strokeStyle = inGlint ? '#ffffff' : '#00ff99';
          fxCtx.lineWidth = inGlint ? 3.0 : 2.2;
          for (let d = offset; d < len; d += spacing) {
            const cx = cc.x0 + cosA * d;
            const cy = cc.y0 + sinA * d;
            fxCtx.beginPath();
            fxCtx.moveTo(cx - cosA * 18 + px * 0.52, cy - sinA * 18 + py * 0.52);
            fxCtx.lineTo(cx, cy);
            fxCtx.lineTo(cx - cosA * 18 - px * 0.52, cy - sinA * 18 - py * 0.52);
            fxCtx.stroke();
          }
          fxCtx.restore();

          if (cc.life <= 0) {
            chargeCorridors.splice(i, 1);
          }
        }

        // 2. Locked Fault-Fissure & Spirit-Tusk & Trunk-Whip Lanes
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
          const baseCol = ln.color || '#00ff99';

          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px, ln.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.lineTo(ln.x0 - px, ln.y0 - py);
          fxCtx.closePath();
          fxCtx.fillStyle = near
            ? 'rgba(255, 184, 230, ' + (0.18 + (prog - 0.74) * 0.48).toFixed(3) + ')'
            : baseCol === '#ff64c8'
              ? 'rgba(255, 100, 200, ' + (0.08 + prog * 0.14).toFixed(3) + ')'
              : 'rgba(0, 255, 153, ' + (0.07 + prog * 0.13).toFixed(3) + ')';
          fxCtx.fill();

          fxCtx.strokeStyle = near ? '#ffffff' : baseCol;
          fxCtx.lineWidth = near ? 2.4 : 1.5;
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px, ln.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.moveTo(ln.x0 - px, ln.y0 - py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.stroke();

          const inner = Math.max(0.03, 1 - prog);
          fxCtx.strokeStyle = near ? '#ffffff' : '#ffb8e6';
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

        // 3. Polygon Danger Zones (Stomp Ring & 9-Tusk Cleave Crescent)
        for (let i = activeZones.length - 1; i >= 0; i--) {
          const z = activeZones[i];
          z.warnFrames -= step;
          const prog = 1 - Math.max(0, z.warnFrames / z.maxWarn);
          const near = prog > 0.74;
          if (near && !z.glinted) {
            z.glinted = true;
            spawnGlint(z.cx, z.cy, 88, '#ffb8e6');
          }
          fxCtx.save();
          tracePoly(fxCtx, z.pts);
          fxCtx.fillStyle = near
            ? 'rgba(255, 184, 230, ' + (0.14 + (prog - 0.74) * 0.28).toFixed(3) + ')'
            : 'rgba(0, 255, 153, ' + (0.06 + prog * 0.10).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = near ? '#ffffff' : z.color || '#00ff99';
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
          fxCtx.fillStyle = 'rgba(255, 184, 230, ' + (a * 0.24).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = 'rgba(0, 255, 153, ' + (a * 0.85).toFixed(3) + ')';
          fxCtx.lineWidth = 3.5 * a;
          fxCtx.stroke();
          fxCtx.restore();
          if (f.life <= 0) zoneFlashes.splice(i, 1);
        }

        // 5. Expanding Emerald & Lotus Shockwave Rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const r = shockRings[i];
          r.life -= step;
          const prog = 1 - Math.max(0, r.life / r.maxLife);
          const rad = r.r0 + (r.r1 - r.r0) * prog;
          const a = Math.max(0, 1 - prog);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.92;
          fxCtx.strokeStyle = r.color || '#00ff99';
          fxCtx.lineWidth = Math.max(1.5, 6.5 * a);
          fxCtx.beginPath();
          fxCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (r.life <= 0) shockRings.splice(i, 1);
        }

        // 6. Trunk-Tip Pink Lotus Muzzle Flashes (Ivory Ward signature!)
        for (let i = muzzleFlashes.length - 1; i >= 0; i--) {
          const mf = muzzleFlashes[i];
          mf.life -= step;
          const a = Math.max(0, mf.life / mf.maxLife);
          const rad = mf.maxR * (0.45 + 0.65 * (1 - a));
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.72;
          fxCtx.fillStyle = '#ff64c8';
          fxCtx.beginPath();
          fxCtx.arc(mf.x, mf.y, rad, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.globalAlpha = a;
          fxCtx.fillStyle = '#ffffff';
          fxCtx.beginPath();
          fxCtx.arc(mf.x, mf.y, rad * 0.42, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (mf.life <= 0) muzzleFlashes.splice(i, 1);
        }

        // 7. Delayed-Gratification Dodge-Timing Glint Stars
        for (let i = glintSparks.length - 1; i >= 0; i--) {
          const g = glintSparks[i];
          g.life -= step;
          const a = Math.max(0, g.life / g.maxLife);
          const rad = g.maxR * Math.sin((1 - a) * Math.PI);
          fxCtx.save();
          fxCtx.translate(g.x, g.y);
          fxCtx.globalAlpha = a;
          fxCtx.strokeStyle = g.color || '#ffb8e6';
          fxCtx.lineWidth = 3.6;
          fxCtx.beginPath();
          fxCtx.moveTo(-rad, 0); fxCtx.lineTo(rad, 0);
          fxCtx.moveTo(0, -rad); fxCtx.lineTo(0, rad);
          fxCtx.moveTo(-rad * 0.55, -rad * 0.55); fxCtx.lineTo(rad * 0.55, rad * 0.55);
          fxCtx.moveTo(rad * 0.55, -rad * 0.55); fxCtx.lineTo(-rad * 0.55, rad * 0.55);
          fxCtx.stroke();
          fxCtx.fillStyle = '#ffffff';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, Math.max(3, rad * 0.16), 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (g.life <= 0) glintSparks.splice(i, 1);
        }

        // 8. Projectile Motion Trails
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (!m.trail || m.trail.length < 2) continue;
          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(m.trail[0].x, m.trail[0].y);
          for (let k = 1; k < m.trail.length; k++) fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
          fxCtx.strokeStyle =
            m.kind === 'lotus_fan' || m.kind === 'tusk_crescent'
              ? 'rgba(255, 100, 200, 0.45)'
              : 'rgba(0, 255, 153, 0.45)';
          fxCtx.lineWidth = Math.max(3, m.w * 0.16);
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

        // Tick frame-scheduled delayed tasks (staggered circle telegraphs, etc.)
        for (let i = delayedTasks.length - 1; i >= 0; i--) {
          delayedTasks[i].life -= step;
          if (delayedTasks[i].life <= 0) {
            const fn = delayedTasks[i].fn;
            delayedTasks.splice(i, 1);
            if (!isBossDead) fn();
          }
        }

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
            bossX += (layout.homeX - bossX) * Math.min(1, 0.07 * step);
            bossY += (layout.homeY - bossY) * Math.min(1, 0.07 * step);
            bossFacing = pp.x > bossX + 45 ? -1 : 1;
          } else if (bossState === 'seismic_stomp') {
            // ATTACK 1: IVORY WARD JADE QUAKE STOMP
            // Double rearing slam spawning 3 staggered pulsing pink-dashed ground circles erupting into radial Jade Quake leaf rings + 6 emerald fault fissures!
            animBank = 'stomp';
            executeThrottle += step;
            const totalF = 122;
            const cycleF = executeThrottle < 64 ? executeThrottle / 64 : (executeThrottle - 64) / 58;
            animIdx = Math.min(bakedBanks.stomp.length - 1, Math.floor(cycleF * bakedBanks.stomp.length));

            const queueStompWave = (angleOffset, warnF) => {
              const foot = getStompFootPos();
              const slamR = Math.min(vw, vh) * 0.22;
              const poly = buildCirclePoly(foot.x, foot.y, slamR, 28);
              spawnGlint(foot.x, foot.y - 36, 84, '#00ff99');
              queueDangerZone('stomp_ring', poly, foot.x, foot.y, warnF, '#00ff99', (z) => {
                playSfx('stomp');
                shockRings.push({ x: z.cx, y: z.cy, r0: 24, r1: slamR * 1.9, life: 28, maxLife: 28, color: '#00ff99' });
                shockRings.push({ x: z.cx, y: z.cy, r0: 14, r1: slamR * 1.4, life: 22, maxLife: 22, color: '#ff64c8' });

                // Ivory Ward signature: 3 staggered pulsing pink-dashed circle telegraphs around player -> radial Jade Quake emerald leaf rings!
                for (let cIdx = 0; cIdx < 3; cIdx++) {
                  scheduleTask(cIdx * 16, () => {
                    const tp = getPlayerPos();
                    const spread = 240 * layout.arenaScale;
                    const tx = tp.x + (Math.random() - 0.5) * spread;
                    const ty = tp.y + (Math.random() - 0.5) * spread;
                    spawnCircleTelegraph(tx, ty, 138, 42, (cx, cy) => {
                      playSfx('stomp');
                      screenShake = Math.max(screenShake, 10);
                      shockRings.push({ x: cx, y: cy, r0: 16, r1: 165 * layout.arenaScale, life: 22, maxLife: 22, color: '#00ff99' });
                      const leaves = 10;
                      for (let j = 0; j < leaves; j++) {
                        const ang = angleOffset + (Math.PI * 2 / leaves) * j;
                        spawnProjectile('jade_quake', cx, cy, ang, 8.6, { life: 145 });
                      }
                    });
                  });
                }

                // Plus 6 emerald fault-fissure lanes radiating directly from Voichinga's slamming forelegs
                const shardSize = Math.round(62 * layout.arenaScale);
                for (let k = 0; k < 6; k++) {
                  const a = angleOffset + (k / 6) * Math.PI * 2;
                  fissureLanes.push({
                    x0: z.cx,
                    y0: z.cy,
                    angle: a,
                    halfW: shardSize * 0.34,
                    life: 20,
                    maxLife: 20,
                    color: '#00ff99',
                    onFire: (ln) => {
                      spawnProjectile('jade_quake', ln.x0, ln.y0, ln.angle, 11.4, {
                        size: shardSize,
                        trail: true,
                        life: 165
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
            if (stompBeat === 1 && executeThrottle >= 66) {
              stompBeat = 2;
              queueStompWave(Math.PI / 6, 32);
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'tusk_charge') {
            // ATTACK 2: ANTICIPATED NINE-TUSK STAMPEDE CHARGE WITH DELAYED GRATIFICATION!
            // Explicit 4-phase state machine: COIL (pull-back + pawing sparks) -> GLINT (frozen taut white-pink hold!) -> DASH (explosive rush) -> BRAKE (skidding slam)
            animBank = 'charge';
            executeThrottle += step;
            chargePhaseTimer += step;

            if (chargePhase === 'coil') {
              const p = Math.min(1, chargePhaseTimer / Math.max(1, chargePhaseDur));
              // Play coil & pawing frames 0..5 while smoothly pulling Voichinga BACKWARD into coil!
              animIdx = Math.min(5, Math.floor(p * 5.99));
              const easeOut = 1 - Math.pow(1 - p, 2.2);
              bossX = chargeOrigin.x + (chargeCoilPos.x - chargeOrigin.x) * easeOut;
              bossY = chargeOrigin.y + (chargeCoilPos.y - chargeOrigin.y) * easeOut;

              // Kick up ground-pawing emerald/pink fen sparks twice during anticipation!
              if (Math.random() < 0.24 * step) {
                const foot = getStompFootPos();
                spawnProjectile('impact_spark', foot.x, foot.y, chargeAngle + Math.PI + (Math.random() - 0.5) * 0.7, 3.2, {
                  size: Math.round(36 * layout.arenaScale),
                  life: 12,
                  spin: 0.2
                });
              }

              if (chargePhaseTimer >= chargePhaseDur) {
                // Enter DELAYED-GRATIFICATION FROZEN GLINT HOLD!
                chargePhase = 'glint';
                chargePhaseTimer = 0;
                chargePhaseDur = 16;
                const tk = getTuskApexPos();
                playSfx('glint');
                spawnGlint(tk.x, tk.y, 128, '#ffb8e6');
                spawnMuzzleFlash(tk.x, tk.y, 54);
                setFlash(0.45, tk.x, tk.y);
                shockRings.push({ x: tk.x, y: tk.y, r0: 14, r1: 155 * layout.arenaScale, life: 16, maxLife: 16, color: '#ff64c8' });
              }
            } else if (chargePhase === 'glint') {
              // Taut frozen coiled stillness (frames 6..7) building tension right before launch!
              const p = Math.min(1, chargePhaseTimer / Math.max(1, chargePhaseDur));
              animIdx = p < 0.5 ? 6 : 7;
              bossX = chargeCoilPos.x;
              bossY = chargeCoilPos.y;

              if (chargePhaseTimer >= chargePhaseDur) {
                // EXPLOSIVE STAMPEDE RELEASE!
                chargePhase = 'dash';
                chargePhaseTimer = 0;
                chargeDashProg = 0;
                playSfx('charge');
                screenShake = Math.max(screenShake, 16);
                setFlash(0.75, bossX, bossY);
                shockRings.push({ x: bossX, y: bossY, r0: 22, r1: 215 * layout.arenaScale, life: 22, maxLife: 22, color: '#00ff99' });
              }
            } else if (chargePhase === 'dash') {
              // Cycle pounding quadruped gallop frames 8..13 during explosive full-arena rush!
              const prevProg = chargeDashProg;
              chargeDashProg = Math.min(1, chargeDashProg + step * 0.062);
              animIdx = 8 + Math.floor((chargeDashProg * 12) % 6);
              const ease = 1 - Math.pow(1 - chargeDashProg, 2.35);
              bossX = chargeCoilPos.x + (chargeEnd.x - chargeCoilPos.x) * ease;
              bossY = chargeCoilPos.y + (chargeEnd.y - chargeCoilPos.y) * ease;

              // Emit ivory-pink tusk-ram crescents + perpendicular Jade Quake leaves along charge wake!
              if (Math.floor(chargeDashProg * 6) > Math.floor(prevProg * 6)) {
                spawnProjectile('tusk_crescent', bossX, bossY, chargeAngle, 8.8, {
                  size: Math.round(92 * layout.arenaScale),
                  life: 48,
                  trail: true
                });
                const perpL = chargeAngle - Math.PI * 0.5;
                const perpR = chargeAngle + Math.PI * 0.5;
                spawnProjectile('jade_quake', bossX, bossY, perpL, 8.2, { size: Math.round(56 * layout.arenaScale), life: 130 });
                spawnProjectile('jade_quake', bossX, bossY, perpR, 8.2, { size: Math.round(56 * layout.arenaScale), life: 130 });
              }

              if (chargeDashProg >= 1) {
                // Skidding seismic brake with emerald-pink cross-burst!
                chargePhase = 'brake';
                chargePhaseTimer = 0;
                chargePhaseDur = 14;
                playSfx('stomp');
                screenShake = Math.max(screenShake, 14);
                shockRings.push({ x: bossX, y: bossY, r0: 18, r1: 195 * layout.arenaScale, life: 22, maxLife: 22, color: '#ff64c8' });
                for (let k = 0; k < 4; k++) {
                  const a = chargeAngle + Math.PI * 0.25 + k * (Math.PI * 0.5);
                  spawnProjectile('jade_quake', bossX, bossY, a, 7.6, { size: Math.round(54 * layout.arenaScale), life: 120 });
                }
              }
            } else if (chargePhase === 'brake') {
              const p = Math.min(1, chargePhaseTimer / Math.max(1, chargePhaseDur));
              animIdx = p < 0.5 ? 14 : 15;
              if (chargePhaseTimer >= chargePhaseDur) {
                if (chargeBeat < 2) {
                  chargeBeat = 2;
                  beginAnticipatedChargeDash(32, 14);
                } else {
                  chargePhase = 'idle';
                  bossState = 'idle';
                  animBank = 'idle';
                  animIdx = 0;
                }
              }
            }
          } else if (bossState === 'trunk_tusk_cleave') {
            // ATTACK 3: NINE-TUSK GORE SWEEP (9 ivory-pink crescents) + TOP-LAYER TRUNK-WHIP & IVORY WARD HOMING PINK LOTUS CONE!
            animBank = 'cleave';
            executeThrottle += step;
            const totalF = 118;
            animIdx = Math.min(bakedBanks.cleave.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.cleave.length));

            // Beat 1: Wide Crescent Gore Zone + 9 diverging ivory-pink tusk crescents (1 per sacred tusk!)
            if (cleaveBeat === 0 && executeThrottle >= 4) {
              cleaveBeat = 1;
              const origin = getTuskApexPos();
              const aim = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              bossFacing = Math.cos(aim) > 0 ? -1 : 1;
              const rOut = Math.min(vw, vh) * 0.34;
              const rIn = rOut * 0.28;
              const poly = buildCrescentPoly(origin.x, origin.y, rOut, rIn, aim, 0.92);
              spawnGlint(origin.x, origin.y, 96, '#ff64c8');
              queueDangerZone('tusk_cleave', poly, origin.x, origin.y, 28, '#ff64c8', () => {
                playSfx('cleave');
                const size = Math.round(90 * layout.arenaScale);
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

            // Beat 2: Top-layer ringed trunk-whip cleave + Ivory Ward Homing Pink Lotus Blossom Cone from live trunkTipPos!
            if (cleaveBeat === 1 && executeThrottle >= 52) {
              cleaveBeat = 2;
              const origin = getTrunkTipPos();
              const aim = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const whipSize = Math.round(144 * layout.arenaScale);
              spawnGlint(origin.x, origin.y, 92, '#ffb8e6');
              for (let k = -1; k <= 1; k++) {
                const isMain = k === 0;
                fissureLanes.push({
                  x0: origin.x,
                  y0: origin.y,
                  angle: aim + k * 0.24,
                  halfW: (isMain ? whipSize : whipSize * 0.72) * 0.36,
                  life: 24,
                  maxLife: 24,
                  color: '#ff64c8',
                  onFire: (ln) => {
                    if (isMain) {
                      playSfx('cleave');
                      screenShake = Math.max(screenShake, 12);
                      setFlash(0.65, ln.x0, ln.y0);
                      spawnMuzzleFlash(ln.x0, ln.y0, 74);
                      // Ivory Ward signature: Cone fan of 9 spinning, gently homing Pink Lotus Blossoms!
                      const lotusCount = 9;
                      const spread = 1.05;
                      for (let j = 0; j < lotusCount; j++) {
                        const lAng = ln.angle - spread * 0.5 + spread * (j / (lotusCount - 1));
                        spawnProjectile('lotus_fan', ln.x0, ln.y0, lAng, 8.8, {
                          trail: j % 2 === 0,
                          life: 210
                        });
                      }
                    }
                    spawnProjectile('trunk_whip', ln.x0, ln.y0, ln.angle, isMain ? 14.8 : 12.6, {
                      size: isMain ? whipSize : Math.round(whipSize * 0.74),
                      trail: true,
                      life: 160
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
            // ATTACK 4: IVORY WARD FEN ROOT PILLAR ERUPTION + NINE-TUSK SPIRIT CROWN
            // Beat 1: Rising vertical emerald-to-pink root pillar telegraphs erupting instantly into towering lingering Fen Root Pillars!
            // Beat 2: War-trumpet 9-Tusk Spirit Crown converging around the player!
            animBank = 'trumpet';
            executeThrottle += step;
            const totalF = 118;
            animIdx = Math.min(bakedBanks.trumpet.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.trumpet.length));

            if (trumpetBeat === 0 && executeThrottle >= 12) {
              trumpetBeat = 1;
              const tr = getTrunkTipPos();
              const foot = getStompFootPos();
              playSfx('trumpet', tr.x);
              shockRings.push({ x: tr.x, y: tr.y, r0: 16, r1: 270 * layout.arenaScale, life: 30, maxLife: 30, color: '#00ff99' });
              shockRings.push({ x: tr.x, y: tr.y, r0: 10, r1: 200 * layout.arenaScale, life: 24, maxLife: 24, color: '#ff64c8' });

              // Domino Fen Root Eruption: 2 full-range telegraphed bamboo root chains erupting one by one!
              const target = getPlayerPos();
              const aim1 = Math.atan2(target.y - foot.y, target.x - foot.x);
              spawnDominoRootChain(foot.x, foot.y, aim1, 9, 44);
              const crossAng = aim1 + (target.x > vw * 0.5 ? -0.62 : 0.62);
              const start2X = Math.max(vw * 0.14, Math.min(vw * 0.86, target.x - Math.cos(crossAng) * 240 * layout.arenaScale));
              const start2Y = Math.max(vh * 0.22, Math.min(vh * 0.84, target.y - Math.sin(crossAng) * 240 * layout.arenaScale));
              spawnDominoRootChain(start2X, start2Y, crossAng, 8, 56);
            }

            if (trumpetBeat === 1 && executeThrottle >= 58) {
              trumpetBeat = 2;
              const target = getPlayerPos();
              const tr = getTrunkTipPos();
              playSfx('trumpet');
              shockRings.push({ x: tr.x, y: tr.y, r0: 16, r1: 260 * layout.arenaScale, life: 28, maxLife: 28, color: '#ff64c8' });
              const ringR = Math.min(vw, vh) * 0.34;
              const tuskSize = Math.round(82 * layout.arenaScale);
              for (let k = 0; k < 9; k++) {
                const a = Math.PI / 9 + (k / 9) * Math.PI * 2;
                const sx = target.x + Math.cos(a) * ringR;
                const sy = target.y + Math.sin(a) * ringR;
                const inward = a + Math.PI;
                fissureLanes.push({
                  x0: sx,
                  y0: sy,
                  angle: inward,
                  length: ringR * 2.1,
                  halfW: tuskSize * 0.24,
                  life: 28,
                  maxLife: 28,
                  color: k % 2 === 0 ? '#00ff99' : '#ff64c8',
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
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          }

          // Autonomous Phase Progression (15 HP/time-bound Getig Lore 2.0 phases)
          let activePhase = phases[0];
          let activeIdx = 0;
          for (let i = 0; i < phases.length; i++) {
            if (gameTime >= phases[i].time) {
              activePhase = phases[i];
              activeIdx = i;
            }
          }
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            const phaseLine = (window.WPBossStory && typeof window.WPBossStory.getPhaseLine === 'function')
              ? window.WPBossStory.getPhaseLine(activeIdx)
              : activePhase.text;
            if (narrEl && phaseLine) {
              delete narrEl.dataset.tone;
              narrEl.innerText = phaseLine;
            }
          }
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            const cycle = ['seismic_stomp', 'tusk_charge', 'trunk_tusk_cleave', 'trumpet_barrage'];
            const nextPat = cycle[Math.floor(gameTime / 5.5) % cycle.length];
            triggerPattern(nextPat);
            nextAttackTime = gameTime + activePhase.cooldown + 2.4;
          }
        }

        // Render Current Rigged Voi Chin Nga ASCII Frame with lightweight Ivory Ward emerald/pink luminescence
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        const auraG = ctx.createRadialGradient(BASE_W * 0.5, BASE_H * 0.48, BASE_W * 0.06, BASE_W * 0.5, BASE_H * 0.48, BASE_W * 0.48);
        if (bossState === 'tusk_charge' && chargePhase === 'glint') {
          auraG.addColorStop(0, 'rgba(255, 224, 245, 0.34)');
          auraG.addColorStop(0.45, 'rgba(255, 100, 200, 0.24)');
          auraG.addColorStop(1, 'rgba(0, 255, 153, 0)');
        } else {
          auraG.addColorStop(0, 'rgba(0, 255, 153, 0.16)');
          auraG.addColorStop(0.55, 'rgba(255, 100, 200, 0.10)');
          auraG.addColorStop(1, 'rgba(0, 255, 153, 0)');
        }
        ctx.fillStyle = auraG;
        ctx.fillRect(0, 0, BASE_W, BASE_H);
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

        // Update Active Projectiles (including Ivory Ward homing lotus_fan, decelerating jade_quake, fading pillar_hazard)
        const playerNow = getPlayerPos();
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          m.age += step;

          if (m.kind === 'lotus_fan') {
            // Gentle homing curve toward player + spinning blossom
            const angToP = Math.atan2(playerNow.y - m.y, playerNow.x - m.x);
            m.vx += Math.cos(angToP) * 0.22 * step;
            m.vy += Math.sin(angToP) * 0.22 * step;
            const maxSpd = 11.5 * layout.arenaScale;
            const mag = Math.hypot(m.vx, m.vy);
            if (mag > maxSpd) {
              m.vx = (m.vx / mag) * maxSpd;
              m.vy = (m.vy / mag) * maxSpd;
            }
          } else if (m.kind === 'jade_quake') {
            const drag = Math.pow(0.985, step);
            m.vx *= drag;
            m.vy *= drag;
            m.scale = Math.max(0.42, m.scale * Math.pow(0.994, step));
          } else if (m.kind === 'pillar_hazard') {
            // Domino spiked bamboo root thrusting upward from ground base!
            const tPop = Math.min(1, m.age / 9);
            const overshoot = tPop < 0.7 ? (0.14 + (tPop / 0.7) * 0.96) : (1.10 - ((tPop - 0.7) / 0.3) * 0.10);
            m.scaleX = 0.72 + 0.28 * tPop;
            m.scaleY = Math.max(0.14, overshoot);
            if (m.life < 32) {
              m.el.style.opacity = Math.max(0, m.life / 32).toFixed(3);
            }
          }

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
          if (m.kind === 'pillar_hazard') {
            const sy = m.scaleY || 1;
            const sx = m.scaleX || 1;
            const baseShiftY = oy * (1 - sy);
            m.el.style.transform =
              'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy + baseShiftY).toFixed(1) + 'px,0) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
          } else {
            m.el.style.transform =
              'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy).toFixed(1) + 'px,0) scale(' + m.scale.toFixed(3) + ') rotate(' + m.angle.toFixed(3) + 'rad)';
          }
          m.life -= step;
          if (m.life <= 0 || m.x < -260 || m.x > vw + 260 || m.y < -260 || m.y > vh + 260) {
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
        else if (msg.cmd === 'TRUMPET_BARRAGE' || msg.cmd === 'ROOT_ERUPTION') { if (isBossDead) resetEncounter(); triggerPattern('trumpet_barrage'); }
      });

      window.__bossArenaDebug = {
        getState() {
          return {
            bossState,
            chargePhase,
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
            circleTelegraphCount: circleTelegraphs.length,
            rootTelegraphCount: rootTelegraphs.length,
            dominoRootChainCount: rootTelegraphs.length,
            rootTelegraphSlots: rootTelegraphs.map((rt) => (rt.slots ? rt.slots.length : 0)),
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
