import fs from 'node:fs';
import path from 'node:path';
import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';
import { decodePngRgb, type DecodedRgbImage } from './voidSeraphGenerator';

export interface MalikethSourceAsset {
  width: number;
  height: number;
  /** Cropped upright bounding box inside source image (normalized 0..1) */
  bbox: { x0: number; y0: number; x1: number; y1: number };
  /** Raw RGB bytes */
  rgb: Uint8Array;
  /** Normalized luminance [0..1] */
  lum: Float32Array;
  /** Destined Death crimson chroma [0..1] */
  crimson: Float32Array;
  /** Erdtree tarnished gold chroma [0..1] */
  gold: Float32Array;
  /** Sobel edge magnitude [0..1] */
  edgeMag: Float32Array;
  /** Sobel edge normal angle (radians) */
  edgeAng: Float32Array;
  /** Anatomical bone part ID (0 = empty, 1..11 = rigged body parts) */
  partMask: Uint8Array;
}

export interface MalikethPose {
  /** 0..1 animation progress */
  phase: number;
  /** Vertical body bounce / leap offset (in normalized upright-model units, negative = up) */
  bodyLift: number;
  /** Horizontal lunge/prowl offset */
  bodyShiftX: number;
  /** Spine pitch rotation around spine pivot (radians, negative = rear up, positive = crouch) */
  torsoPitch: number;
  /** Breathing / growl chest heave (-1..1) */
  breathe: number;
  /** Micro-tremble shudder during delayed-gratification windups & growls (0..1) */
  tremble: number;
  /** Head/helm pitch around neck pivot (radians, negative = tilt up/back for roar) */
  headPitch: number;
  /** Hinged lower jaw opening (0..1, 1 = wide roaring snarl) */
  jawOpen: number;
  /** Roar breath / crimson fang glow intensity (0..1) */
  roarIntensity: number;
  /** Giant Black Blade rotation around grip/swing pivot (radians, positive = hoist overhead behind back, negative = cleave forward/down) */
  bladeRot: number;
  /** Giant Black Blade translation offset X & Y (normalized upright units) */
  bladeShiftX: number;
  bladeShiftY: number;
  /** 2.5D wide cleave transform (false in idle/roar for pure downward-stab pose; true during cleaves) */
  blade25DActive: boolean;
  blade25DWidth: number;
  blade25DLength: number;
  blade25DShear: number;
  /** Blade Destined Death crimson ignition glow (0..1) */
  bladeGlow: number;
  /** Giant Blade ASCII motion smear arc intensity (0..1) & angular sweep direction (-1 = downward cleave, +1 = rising uppercut) */
  bladeSmear: number;
  bladeSmearDir: number;
  /** Front-left blade-arm shoulder rotation (radians) */
  frontArmLRot: number;
  /** Front-right foreleg stride rotation (radians) */
  frontLegRRot: number;
  /** Front-right knee bend (radians) */
  frontLegRKnee: number;
  /** Far tucked hind leg stride rotation (radians) */
  hindLegFarRot: number;
  /** Near armored hind leg stride rotation (radians) */
  hindLegNearRot: number;
  /** Near hind knee bend (radians) */
  hindLegNearKnee: number;
  /** Flowing silver-white mane wind wave phase (radians) */
  hairWavePhase: number;
  /** Flowing silver-white mane wave amplitude (0..2.2) */
  hairWaveAmp: number;
  /** Hair blast-back wind offset (roar / gallop / dive) */
  hairWindPush: number;
  /** Tattered gold-trimmed cape cloth wave phase & amplitude */
  capeWavePhase: number;
  capeWaveAmp: number;
  /** Silver wolf tail whip phase & amplitude */
  tailWhipPhase: number;
  tailWhipAmp: number;
  /** Extra armored upper-shoulder claw arm angles & crimson talon glow (differentiates from base Maliketh) */
  extraArmShoulderRot: number;
  extraArmElbowRot: number;
  extraArmClawGlow: number;
}

export interface CompactMalikethFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized blade tip [nx, ny] */
  bladeTip: [number, number];
  /** Normalized blade hilt [nx, ny] */
  bladeHilt: [number, number];
  /** Normalized beast jaw/mouth origin [nx, ny] */
  jaw: [number, number];
  /** Normalized armored chest core [nx, ny] */
  chest: [number, number];
  /** Normalized extra armored claw hand origin [nx, ny] */
  extraClaw: [number, number];
}

export interface RiggedMalikethGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  bladeTipOrigin: [number, number];
  bladeHiltOrigin: [number, number];
  jawOrigin: [number, number];
  chestOrigin: [number, number];
  extraClawOrigin: [number, number];
  nonSpaceCount: number;
}

/**
 * 16-ink Maliketh, the Black Blade palette extracted from `image_3d942344.png`:
 *  0..3  : Blackened obsidian beast-knight armor
 *  4..7  : Tarnished Erdtree gold filigree & ornate crossguard
 *  8..11 : Flowing silver-white mane, wolf fur, paws & ribbon-bound tail
 * 12..15 : Destined Death crimson-black flame, fissures & incandescent slash arcs
 */
export const MALIKETH_INKS: readonly string[] = [
  '#4C3E57', // 0: deep obsidian armor shadow (lifted for crisp contrast on #080305)
  '#6A5878', // 1: dark forged steel plate
  '#8E7BA0', // 2: mid violet-slate armor bevel
  '#B8A6C9', // 3: bright steel armor rim
  '#6B5028', // 4: deep antique bronze-gold
  '#9E7A3C', // 5: tarnished Erdtree gold
  '#D2AA5A', // 6: gleaming gold filigree & crossguard
  '#F5DA92', // 7: incandescent gold glint highlight
  '#7D738A', // 8: deep silver-ash mane shadow
  '#ACA2BA', // 9: mid silver beast fur
  '#D9D2E4', // 10: bright moonlit mane & paws
  '#FFFFFF', // 11: pure white mane wisps & fang glints
  '#610B14', // 12: dark clotted Destined Death ember
  '#B01522', // 13: vivid blood-crimson fissure
  '#EE2A34', // 14: blazing Destined Death crimson flame
  '#FF8468', // 15: incandescent crimson-gold slash core
] as const;

/**
 * Balanced 1.47 visual-aspect grid accounting for monospace cell aspect ratio:
 * (192 * 0.60) / (68 * 1.15) = 1.473 — generous room for sweeping giant blade arcs,
 * rearing growling roars, billowing silver mane, and full-stride quadruped gallop
 * with ZERO cropping on any edge!
 */
export const MALIKETH_COLS = 192;
export const MALIKETH_ROWS = 68;

/** Fit scale inside grid leaving full overhead & horizontal forward sweep room for the colossal swinging blade + extra arm */
const MODEL_FIT = 0.50;

// Anatomical part IDs (12 independently rigged body parts — including extra upper claw arm!)
export const PART_EMPTY = 0;
export const PART_BLADE = 1;
export const PART_HAIR = 2;
export const PART_HEAD = 3;
export const PART_JAW = 4;
export const PART_TORSO = 5;
export const PART_FRONT_ARM_L = 6;
export const PART_FRONT_LEG_R = 7;
export const PART_HIND_LEG_FAR = 8;
export const PART_HIND_LEG_NEAR = 9;
export const PART_CAPE = 10;
export const PART_TAIL = 11;
export const PART_EXTRA_ARM = 12;

// Exact upright Maliketh bounding box inside 1332x954 source image (excludes reflection & floor pool)
const SRC_BBOX = {
  x0: 0.245,
  x1: 0.885,
  y0: 0.212,
  y1: 0.774,
} as const;

// Helper: convert full-image normalized coords to upright-bbox normalized coords [0..1]
function toLocal(nx: number, ny: number): readonly [number, number] {
  return [
    (nx - SRC_BBOX.x0) / (SRC_BBOX.x1 - SRC_BBOX.x0),
    (ny - SRC_BBOX.y0) / (SRC_BBOX.y1 - SRC_BBOX.y0),
  ] as const;
}

// Anatomical bone pivots measured directly from image_3d942344.png (in upright-bbox [0..1] coords)
const LANDMARKS = {
  spinePivot: toLocal(0.545, 0.560),
  neckPivot: toLocal(0.452, 0.555),
  jawPivot: toLocal(0.425, 0.614),
  jawTip: toLocal(0.402, 0.652),
  hairRoot: toLocal(0.435, 0.478),
  bladeHilt: toLocal(0.335, 0.318),
  bladeCrossguard: toLocal(0.318, 0.382),
  bladeTip: toLocal(0.268, 0.758),
  bladeSwingPivot: toLocal(0.438, 0.535),
  frontArmLShoulder: toLocal(0.475, 0.555),
  extraArmShoulder: toLocal(0.455, 0.585),
  frontLegRShoulder: toLocal(0.558, 0.592),
  frontLegRKnee: toLocal(0.565, 0.675),
  hindLegFarHip: toLocal(0.505, 0.618),
  hindLegNearHip: toLocal(0.625, 0.592),
  hindLegNearKnee: toLocal(0.692, 0.688),
  capeRoot: toLocal(0.585, 0.495),
  tailRoot: toLocal(0.645, 0.540),
};

const DENSITY_RAMP = [
  '.', '`', '\'', ',', ':', '-', '~', '^', ';', '"', '!',
  '|', '/', '\\', '(', ')', '<', '>', '+', '*', '=', '?',
  '[', ']', '{', '}', 'c', 's', 'z', 'x', 'o', 'L', 'C',
  'V', 'Y', 'A', 'Z', 'U', 'O', '0', 'K', 'R', 'X', 'H',
  'N', '%', '$', '8', 'B', 'Q', 'W', 'M', '&', '#', '@',
] as const;

let cachedAsset: MalikethSourceAsset | null = null;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Classifies each upright pixel of `image_3d942344.png` into its exact skeletal bone
 * (`PART_BLADE`, `PART_HAIR`, `PART_HEAD`, `PART_JAW`, `PART_TORSO`, 4 articulated limbs,
 * `PART_CAPE`, `PART_TAIL`), while cleanly stripping the static floor blood pool & reflection.
 */
function classifyMalikethPart(
  nx: number,
  ny: number,
  r: number,
  g: number,
  b: number
): number {
  // Exclude black backdrop and reflection below paws
  const maxC = Math.max(r, g, b);
  if (maxC < 20) return PART_EMPTY;
  if (nx < SRC_BBOX.x0 || nx > SRC_BBOX.x1 || ny < SRC_BBOX.y0 || ny > SRC_BBOX.y1) {
    return PART_EMPTY;
  }

  const isFloorRed = r > 72 && r > g * 1.42 && r > b * 1.42;
  const isSilverWhite = r > 145 && g > 138 && b > 148 && Math.abs(r - b) < 35;

  // Aggressively strip ALL flat crimson floor shadow/reflection lines along the feet (y >= 0.710)
  // while preserving clean white paws and the giant blade tip (x in [0.256, 0.296])!
  if (ny >= 0.710 && nx > 0.305 && isFloorRed) {
    return PART_EMPTY;
  }
  if (ny >= 0.734) {
    const onBladeTip = nx >= 0.256 && nx <= 0.296 && ny <= 0.766;
    const onFarPaw = nx >= 0.478 && nx <= 0.532 && ny <= 0.766 && !isFloorRed;
    const onFrontPaw = nx >= 0.534 && nx <= 0.610 && ny <= 0.768 && !isFloorRed;
    const onRearPaw = nx >= 0.770 && nx <= 0.834 && ny <= 0.766 && !isFloorRed;
    if (onBladeTip) return PART_BLADE;
    if (onFarPaw) return PART_HIND_LEG_FAR;
    if (onFrontPaw) return PART_FRONT_LEG_R;
    if (onRearPaw) return PART_HIND_LEG_NEAR;
    return PART_EMPTY;
  }

  // 1. GIANT BLACK BLADE OF DESTINED DEATH (clean left-side silhouette x <= 0.368)
  if (
    (nx <= 0.368 && ny >= 0.212 && ny < 0.428) ||
    (nx <= 0.354 && ny >= 0.428 && ny < 0.520) ||
    (nx <= 0.336 && ny >= 0.520 && ny < 0.740)
  ) {
    return PART_BLADE;
  }

  // 2. HINGED FANGED LOWER JAW (below upper wolf-helm cheekbone)
  if (nx >= 0.376 && nx <= 0.438 && ny >= 0.616 && ny <= 0.684) {
    return PART_JAW;
  }

  // 3. WOLF-KNIGHT HELM / HEAD (snarling black-and-gold helm + crimson ears)
  if (nx >= 0.352 && nx <= 0.448 && ny >= 0.506 && ny < 0.620) {
    // Upper-right edge of helm transitions into flowing white mane
    if (ny < 0.530 && isSilverWhite && nx > 0.388) return PART_HAIR;
    return PART_HEAD;
  }

  // 4. FLOWING SILVER-WHITE BEAST MANE / HAIR (sweeping tendrils behind helm & shoulders)
  const hairBottomSlope = 0.515 - Math.max(0, nx - 0.46) * 0.42;
  if (nx >= 0.350 && nx <= 0.658 && ny >= 0.230 && ny <= hairBottomSlope) {
    // Keep cape distinct if right of x=0.585 and dark-gold cloth
    if (nx >= 0.580 && ny >= 0.405 && !isSilverWhite) {
      return PART_CAPE;
    }
    return PART_HAIR;
  }
  // White mane drape tucked just behind the helm brow
  if (nx >= 0.354 && nx <= 0.452 && ny >= 0.440 && ny <= 0.520 && isSilverWhite) {
    return PART_HAIR;
  }

  // 5. RIBBON-BOUND SILVER-WHITE WOLF TAIL (far right behind cape)
  if (nx >= 0.652 && nx <= 0.884 && ny >= 0.478 && ny <= 0.628) {
    if (nx >= 0.758 || (isSilverWhite && ny >= 0.495)) {
      return PART_TAIL;
    }
  }

  // 6. TATTERED GOLD-TRIMMED CAPE / SASH (arching from back over hip)
  if (nx >= 0.568 && nx <= 0.768 && ny >= 0.398 && ny <= 0.578) {
    // Distal tail root poking under the cape arch
    if (nx >= 0.648 && ny >= 0.500 && isSilverWhite) return PART_TAIL;
    // Lower hip armor belongs to torso/near hind leg
    if (nx < 0.635 && ny > 0.500) return PART_TORSO;
    return PART_CAPE;
  }

  // 7. ARTICULATED LEGS & PAWS (y >= 0.605)
  if (ny >= 0.605) {
    // Far tucked hind leg under belly
    if (nx >= 0.468 && nx < 0.534) return PART_HIND_LEG_FAR;
    // Front-right planted/galloping foreleg
    if (nx >= 0.534 && nx < 0.614) return PART_FRONT_LEG_R;
    // Armored near hind leg stretching to rear paw
    if (nx >= 0.614 && nx <= 0.836) return PART_HIND_LEG_NEAR;
  }

  // 8. FRONT-LEFT ARM / FOREARM BRACE
  if (nx >= 0.468 && nx <= 0.558 && ny >= 0.560 && ny < 0.622) {
    return PART_FRONT_ARM_L;
  }

  // 9. ARMORED BEAST TORSO, PAULDRONS & HAUNCH
  if (nx >= 0.432 && nx <= 0.665 && ny >= 0.468 && ny <= 0.630) {
    return PART_TORSO;
  }

  // Fallback for any remaining stray hair/tail wisps
  if (nx > 0.650) return PART_TAIL;
  if (ny < 0.500) return PART_HAIR;
  return PART_TORSO;
}

export function loadMalikethSourceAsset(imagePath?: string): MalikethSourceAsset {
  if (!imagePath && cachedAsset) return cachedAsset;

  const resolvedPath =
    imagePath ||
    path.resolve(process.cwd(), 'public/assets/aistudio/image_3d942344.png');
  const pngBuffer = fs.readFileSync(resolvedPath);
  const decoded: DecodedRgbImage = decodePngRgb(pngBuffer);
  const { width, height, rgb } = decoded;
  const total = width * height;

  const lum = new Float32Array(total);
  const crimson = new Float32Array(total);
  const gold = new Float32Array(total);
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

      const part = classifyMalikethPart(nx, ny, r, g, b);
      partMask[idx] = part;
      if (part === PART_EMPTY) continue;

      const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      lum[idx] = l;

      // Destined Death crimson detection
      const redDom = (r - Math.max(g, b)) / 255;
      crimson[idx] = r > 70 && redDom > 0.14 ? clamp01(redDom * 2.15) : 0;

      // Tarnished Erdtree gold detection (warm yellow-ochre: R > G > B, low B)
      const warmSpan = (Math.min(r, g * 1.15) - b) / 255;
      gold[idx] = r > 85 && g > 60 && r > b * 1.32 && crimson[idx] < 0.35
        ? clamp01(warmSpan * 2.2)
        : 0;
    }
  }

  // Sobel edge magnitude + tangent angle for crisp pixel-art armor/blade/hair ASCII strokes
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
      edgeMag[idx] = Math.min(1, Math.hypot(gx, gy) * 1.25);
      edgeAng[idx] = Math.atan2(gy, gx);
    }
  }

  const asset: MalikethSourceAsset = {
    width,
    height,
    bbox: { ...SRC_BBOX },
    rgb,
    lum,
    crimson,
    gold,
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

function pickStrokeChar(lum: number, edgeMag: number, edgeAng: number, part: number): string {
  // Flowing mane, cape & tail favor directional wind-stroke glyphs!
  if ((part === PART_HAIR || part === PART_CAPE || part === PART_TAIL) && edgeMag > 0.24) {
    let tang = edgeAng + Math.PI * 0.5;
    while (tang < 0) tang += Math.PI;
    while (tang >= Math.PI) tang -= Math.PI;
    if (tang < Math.PI * 0.16 || tang >= Math.PI * 0.84) return lum > 0.65 ? '=' : '~';
    if (tang < Math.PI * 0.42) return '/';
    if (tang < Math.PI * 0.62) return '|';
    return '\\';
  }
  if (edgeMag > 0.36 && lum > 0.14 && lum < 0.88) {
    let tang = edgeAng + Math.PI * 0.5;
    while (tang < 0) tang += Math.PI;
    while (tang >= Math.PI) tang -= Math.PI;
    if (tang < Math.PI * 0.16 || tang >= Math.PI * 0.84) return lum > 0.52 ? '=' : '-';
    if (tang < Math.PI * 0.42) return '/';
    if (tang < Math.PI * 0.62) return '|';
    return '\\';
  }
  const boostedLum = Math.pow(clamp01(lum * 1.38 + 0.14), 0.78);
  const idx = Math.min(
    DENSITY_RAMP.length - 1,
    Math.max(4, Math.floor(boostedLum * (DENSITY_RAMP.length - 1)))
  );
  return DENSITY_RAMP[idx];
}

function pickInkCode(
  lum: number,
  crimson: number,
  gold: number,
  part: number,
  pose: MalikethPose
): number {
  // Destined Death crimson fissures & flames on blade / helm ears / roar glow
  const bladeIgnite = part === PART_BLADE ? pose.bladeGlow * 0.48 : 0;
  const roarBoost = (part === PART_JAW || part === PART_HEAD) ? pose.roarIntensity * 0.32 : 0;
  const crimGate = part === PART_BLADE ? 0.13 : 0.18;
  const crimEff = clamp01(crimson + (crimson > crimGate ? bladeIgnite + roarBoost : 0));

  if (crimEff > (part === PART_BLADE ? 0.19 : 0.24)) {
    if (crimEff > 0.70 || (part === PART_BLADE && pose.bladeGlow > 0.70 && crimEff > 0.42)) return 15;
    if (crimEff > 0.46) return 14;
    if (crimEff > 0.28) return 13;
    return 12;
  }

  // Tarnished Erdtree gold trim & crossguard
  if (gold > 0.25) {
    if (lum > 0.76) return 7;
    if (lum > 0.54) return 6;
    if (lum > 0.34) return 5;
    return 4;
  }

  // Silver-white beast mane, tail, fur & white paws
  if (part === PART_HAIR || part === PART_TAIL || lum > 0.56) {
    if (lum > 0.84) return 11;
    if (lum > 0.64) return 10;
    if (lum > 0.42) return 9;
    return 8;
  }

  // Blackened obsidian beast-knight armor plates
  if (lum > 0.44) return 3;
  if (lum > 0.28) return 2;
  if (lum > 0.15) return 1;
  return 0;
}

/**
 * Inverse-samples one anatomically articulated Maliketh frame with Z-layered bone sorting:
 *  - Back to front: Tail -> Cape -> Far Hind Leg -> Flowing Mane -> Front Foreleg -> Torso
 *    -> Near Hind Leg -> Front-Left Arm -> Head & Hinged Jaw -> Giant Black Blade!
 *  - Also stamps live ASCII Destined Death Crimson Smear-Arcs when the giant blade cleaves
 *    and Roar Fang/Breath Shockwaves when Maliketh unleashes his growling roar!
 */
export function renderRiggedMalikethFrame(
  asset: MalikethSourceAsset,
  pose: MalikethPose,
  cols = MALIKETH_COLS,
  rows = MALIKETH_ROWS
): RiggedMalikethGrid {
  const { width, height, bbox, lum, crimson, gold, edgeMag, edgeAng, partMask } = asset;
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;
  // Aspect ratio of the upright cropped Maliketh box
  const srcAspect = (bw * width) / (bh * height);
  const gridAspect = (cols * MONO_WIDTH_RATIO) / (rows * MONO_LINE_HEIGHT_RATIO);

  const chars = new Array<string>(rows * cols).fill(' ');
  const paletteCodes = new Uint8Array(rows * cols);
  let nonSpaceCount = 0;

  // Z-order back -> front so swinging giant blade & near limbs cleanly overlap body without tearing;
  // PART_EXTRA_ARM sits on the under layer behind torso, mane, head, jaw, legs & blade!
  const partOrder = [
    PART_TAIL,
    PART_CAPE,
    PART_EXTRA_ARM,
    PART_HIND_LEG_FAR,
    PART_HAIR,
    PART_FRONT_LEG_R,
    PART_TORSO,
    PART_HIND_LEG_NEAR,
    PART_FRONT_ARM_L,
    PART_JAW,
    PART_HEAD,
    PART_BLADE,
  ] as const;

  // Subtle deterministic micro-tremble during delayed-gratification holds & low growls
  const jitterX = pose.tremble > 0.01 ? Math.sin(pose.phase * Math.PI * 26) * 0.0055 * pose.tremble : 0;
  const jitterY = pose.tremble > 0.01 ? Math.cos(pose.phase * Math.PI * 34) * 0.0045 * pose.tremble : 0;

  // Map grid cell [gx, gy] -> local upright model coordinates [mx, my] (centered cleanly with full overhead & forward swing room!)
  const centerX = 0.48;
  const centerY = 0.57;

  const gridToModel = (gx: number, gy: number): [number, number] => {
    const mx = centerX + ((gx - 0.5) * (gridAspect / srcAspect)) / MODEL_FIT;
    const my = centerY + (gy - 0.57) / MODEL_FIT;
    return [mx, my];
  };

  const modelToGrid = (mx: number, my: number): [number, number] => {
    const gx = 0.5 + ((mx - centerX) * MODEL_FIT * srcAspect) / gridAspect;
    const gy = 0.57 + (my - centerY) * MODEL_FIT;
    return [clamp01(gx), clamp01(gy)];
  };

  // Sample pixel in upright local model coords [u, v] in [0..1]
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
  const [jawX, jawY] = LANDMARKS.jawPivot;
  const [hairRootX, hairRootY] = LANDMARKS.hairRoot;
  const [bladePivotX, bladePivotY] = LANDMARKS.bladeSwingPivot;
  const [bladeHiltX, bladeHiltY] = LANDMARKS.bladeHilt;
  const [bladeTipLX, bladeTipLY] = LANDMARKS.bladeTip;
  const [armLX, armLY] = LANDMARKS.frontArmLShoulder;
  const [extraShX, extraShY] = LANDMARKS.extraArmShoulder;
  const [legRX, legRY] = LANDMARKS.frontLegRShoulder;
  const [legRKX, legRKY] = LANDMARKS.frontLegRKnee;
  const [hindFarX, hindFarY] = LANDMARKS.hindLegFarHip;
  const [hindNearX, hindNearY] = LANDMARKS.hindLegNearHip;
  const [hindNearKX, hindNearKY] = LANDMARKS.hindLegNearKnee;
  const [capeRX, capeRY] = LANDMARKS.capeRoot;
  const [tailRX, tailRY] = LANDMARKS.tailRoot;

  // Rest spine & flat-width orthonormal basis of PART_BLADE in aspect-corrected local coords
  const spineDX = (bladeTipLX - bladeHiltX) * srcAspect;
  const spineDY = bladeTipLY - bladeHiltY;
  const spineLen = Math.max(0.001, Math.hypot(spineDX, spineDY));
  const sxU = spineDX / spineLen;
  const syU = spineDY / spineLen;
  const wxU = -syU;
  const wyU = sxU;

  // Under-layer 2-bone third arm endpoints in torso-local space (sleek proportions matching the leg-side arm!)
  const extraUpperLen = 0.155;
  const extraForeLen = 0.175;
  const extraShAng = pose.extraArmShoulderRot;
  const extraForeAng = extraShAng + pose.extraArmElbowRot;
  const extraElX = extraShX + (Math.cos(extraShAng) * extraUpperLen) / srcAspect;
  const extraElY = extraShY + Math.sin(extraShAng) * extraUpperLen;
  const extraPawX = extraElX + (Math.cos(extraForeAng) * extraForeLen) / srcAspect;
  const extraPawY = extraElY + Math.sin(extraForeAng) * extraForeLen;

  const projectSeg = (
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ): { u: number; dist: number; signedPerp: number } => {
    const abx = (bx - ax) * srcAspect;
    const aby = by - ay;
    const apx = (px - ax) * srcAspect;
    const apy = py - ay;
    const lenSq = Math.max(1e-6, abx * abx + aby * aby);
    const u = clamp01((apx * abx + apy * aby) / lenSq);
    const rx = apx - abx * u;
    const ry = apy - aby * u;
    const len = Math.sqrt(lenSq);
    const signedPerp = (apx * -aby + apy * abx) / len;
    return { u, dist: Math.hypot(rx, ry), signedPerp };
  };

  for (let row = 1; row < rows - 1; row++) {
    const gy = (row + 0.5) / rows;
    for (let col = 1; col < cols - 1; col++) {
      const gx = (col + 0.5) / cols;
      const [mxRaw, myRaw] = gridToModel(gx, gy);

      // Remove global body leap/lunge + tremble
      const bx = mxRaw - pose.bodyShiftX - jitterX;
      const by = myRaw - pose.bodyLift - jitterY;

      let chosenIdx = -1;
      let chosenPart = PART_EMPTY;
      let chosenExtraSegAng = 0;

      // Test parts top-down (front to back) so front layers occlude rear layers cleanly!
      for (let pi = partOrder.length - 1; pi >= 0; pi--) {
        const part = partOrder[pi];
        let u = bx;
        let v = by;

        if (part === PART_BLADE) {
          if (!pose.blade25DActive) {
            // Exact commit 0cc4965 downward-stabbing stance around shoulder swing pivot!
            let [tx, ty] = invRotateAround(
              u - pose.bladeShiftX,
              v - pose.bladeShiftY,
              spineX,
              spineY,
              pose.torsoPitch * 0.55,
              srcAspect
            );
            [tx, ty] = invRotateAround(tx, ty, bladePivotX, bladePivotY, pose.bladeRot, srcAspect);
            u = tx;
            v = ty;
          } else {
            // 2.5D wide cleave transform: foreshortening & oblique plane shear around bladeHilt!
            let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.45, srcAspect);
            tx -= pose.bladeShiftX;
            ty -= pose.bladeShiftY;
            [tx, ty] = invRotateAround(tx, ty, bladeHiltX, bladeHiltY, pose.bladeRot, srcAspect);
            const dx0 = (tx - bladeHiltX) * srcAspect;
            const dy0 = ty - bladeHiltY;
            const qsPrime = dx0 * sxU + dy0 * syU;
            const qwPrime = dx0 * wxU + dy0 * wyU;
            const wScale = Math.max(0.25, pose.blade25DWidth);
            const lScale = Math.max(0.25, pose.blade25DLength);
            const qw = qwPrime / wScale;
            const qs = (qsPrime - qw * pose.blade25DShear) / lScale;
            u = bladeHiltX + (qs * sxU + qw * wxU) / srcAspect;
            v = bladeHiltY + (qs * syU + qw * wyU);
          }
        } else if (part === PART_EXTRA_ARM) {
          // Under-layer third arm cloned from the actual leg-side black/gold vambrace & white wolf paw!
          const [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.85, srcAspect);
          const s1 = projectSeg(tx, ty, extraShX, extraShY, extraElX, extraElY);
          const s2 = projectSeg(tx, ty, extraElX, extraElY, extraPawX, extraPawY);
          const useS1 = s1.dist <= s2.dist;
          const dist = useS1 ? s1.dist : s2.dist;
          const tArm = useS1 ? s1.u * 0.46 : 0.46 + s2.u * 0.54;
          const signedPerp = useS1 ? s1.signedPerp : s2.signedPerp;
          const segAng = useS1 ? extraShAng : extraForeAng;

          let rad: number;
          if (tArm < 0.76) {
            rad = 0.033 - 0.007 * (tArm / 0.76);
          } else if (tArm < 0.88) {
            rad = 0.026 + 0.003 * Math.sin(((tArm - 0.76) / 0.12) * Math.PI);
          } else {
            rad = 0.027 * Math.sqrt(Math.max(0, 1 - Math.pow((tArm - 0.88) / 0.12, 2)));
          }

          if (dist <= rad && rad > 0.002) {
            const normPerp = (signedPerp / rad) * (Math.cos(segAng) < 0 ? -1 : 1);
            const srcNX = 0.478 + tArm * (0.604 - 0.478);
            const srcNY = 0.594 + 0.013 * tArm + normPerp * 0.017;
            const sx = Math.floor(srcNX * (width - 1));
            const sy = Math.floor(srcNY * (height - 1));
            if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
              const srcIdx = sy * width + sx;
              if (partMask[srcIdx] !== PART_EMPTY) {
                chosenIdx = srcIdx;
                chosenPart = PART_EXTRA_ARM;
                chosenExtraSegAng = segAng;
                break;
              }
            }
          }
          continue;
        } else if (part === PART_HEAD) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, neckX, neckY, pose.headPitch, srcAspect);
          u = tx;
          v = ty;
        } else if (part === PART_JAW) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, neckX, neckY, pose.headPitch, srcAspect);
          const jawAngle = -pose.jawOpen * 0.55;
          [tx, ty] = invRotateAround(tx, ty - pose.jawOpen * 0.032, jawX, jawY, jawAngle, srcAspect);
          u = tx;
          v = ty;
        } else if (part === PART_HAIR) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.85, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, neckX, neckY, pose.headPitch * 0.45, srcAspect);
          const distFromRoot = Math.max(0, Math.hypot((tx - hairRootX) * srcAspect, ty - hairRootY));
          const flex = smoothstep(0.05, 0.42, distFromRoot);
          const waveY =
            (Math.sin(distFromRoot * 14.0 - pose.hairWavePhase) * 0.048 +
              Math.sin(distFromRoot * 24.0 - pose.hairWavePhase * 1.65 + 1.1) * 0.022) *
            flex *
            pose.hairWaveAmp;
          const waveX =
            (Math.cos(distFromRoot * 11.5 - pose.hairWavePhase) * 0.026 + pose.hairWindPush * 0.065) *
            flex;
          u = tx - waveX;
          v = ty - waveY;
        } else if (part === PART_FRONT_ARM_L) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, armLX, armLY, pose.frontArmLRot, srcAspect);
          u = tx;
          v = ty;
        } else if (part === PART_FRONT_LEG_R) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.65, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, legRX, legRY, pose.frontLegRRot, srcAspect);
          if (ty > legRKY) {
            const kBlend = smoothstep(legRKY - 0.03, legRKY + 0.05, ty);
            [tx, ty] = invRotateAround(tx, ty, legRKX, legRKY, pose.frontLegRKnee * kBlend, srcAspect);
          }
          u = tx;
          v = ty;
        } else if (part === PART_HIND_LEG_FAR) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.72, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, hindFarX, hindFarY, pose.hindLegFarRot, srcAspect);
          u = tx;
          v = ty;
        } else if (part === PART_HIND_LEG_NEAR) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.72, srcAspect);
          [tx, ty] = invRotateAround(tx, ty, hindNearX, hindNearY, pose.hindLegNearRot, srcAspect);
          if (ty > hindNearKY) {
            const kBlend = smoothstep(hindNearKY - 0.03, hindNearKY + 0.05, ty);
            [tx, ty] = invRotateAround(tx, ty, hindNearKX, hindNearKY, pose.hindLegNearKnee * kBlend, srcAspect);
          }
          u = tx;
          v = ty;
        } else if (part === PART_CAPE) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.85, srcAspect);
          const dist = Math.max(0, Math.hypot((tx - capeRX) * srcAspect, ty - capeRY));
          const flex = smoothstep(0.04, 0.34, dist);
          const waveY = Math.sin(dist * 15.0 - pose.capeWavePhase) * 0.052 * flex * pose.capeWaveAmp;
          const waveX = (Math.cos(dist * 12.0 - pose.capeWavePhase) * 0.025 + pose.hairWindPush * 0.05) * flex;
          u = tx - waveX;
          v = ty - waveY;
        } else if (part === PART_TAIL) {
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch * 0.85, srcAspect);
          const dist = Math.max(0, Math.hypot((tx - tailRX) * srcAspect, ty - tailRY));
          const flex = smoothstep(0.03, 0.32, dist);
          const waveY = Math.sin(dist * 13.0 - pose.tailWhipPhase) * 0.068 * flex * pose.tailWhipAmp;
          const waveX = Math.cos(dist * 10.0 - pose.tailWhipPhase) * 0.024 * flex * pose.tailWhipAmp;
          u = tx - waveX;
          v = ty - waveY;
        } else {
          // PART_TORSO with breathing chest expansion
          let [tx, ty] = invRotateAround(u, v, spineX, spineY, pose.torsoPitch, srcAspect);
          const heave = 1 - pose.breathe * 0.032;
          tx = spineX + (tx - spineX) * heave;
          ty = spineY + (ty - spineY) * heave;
          u = tx;
          v = ty;
        }

        const idx = sampleLocal(u, v, part);
        if (idx >= 0) {
          chosenIdx = idx;
          chosenPart = part;
          break;
        }
      }

      if (chosenIdx >= 0) {
        const isExtraArm = chosenPart === PART_EXTRA_ARM;
        const l = isExtraArm ? lum[chosenIdx] * 0.88 : lum[chosenIdx];
        const c = isExtraArm ? crimson[chosenIdx] * 0.45 : crimson[chosenIdx];
        const g = gold[chosenIdx];
        const eAng = isExtraArm ? edgeAng[chosenIdx] + (chosenExtraSegAng - 0.08) : edgeAng[chosenIdx];
        const stylePart = isExtraArm ? PART_FRONT_ARM_L : chosenPart;
        const ch = pickStrokeChar(l, edgeMag[chosenIdx], eAng, stylePart);
        const ink = pickInkCode(l, c, g, stylePart, pose);
        const cell = row * cols + col;
        chars[cell] = ch;
        paletteCodes[cell] = ink;
        nonSpaceCount++;
      }
    }
  }

  // Forward-transform exact live anatomical anchor coordinates for VFX & projectiles
  const transformBladePoint = (lx: number, ly: number): [number, number] => {
    if (!pose.blade25DActive) {
      let [x, y] = fwdRotateAround(lx, ly, bladePivotX, bladePivotY, pose.bladeRot, srcAspect);
      [x, y] = fwdRotateAround(x, y, spineX, spineY, pose.torsoPitch * 0.55, srcAspect);
      x += pose.bladeShiftX + pose.bodyShiftX + jitterX;
      y += pose.bladeShiftY + pose.bodyLift + jitterY;
      return [x, y];
    }
    const dx0 = (lx - bladeHiltX) * srcAspect;
    const dy0 = ly - bladeHiltY;
    const qs = dx0 * sxU + dy0 * syU;
    const qw = dx0 * wxU + dy0 * wyU;
    const qsPrime = qs * pose.blade25DLength + qw * pose.blade25DShear;
    const qwPrime = qw * pose.blade25DWidth;
    let x = bladeHiltX + (qsPrime * sxU + qwPrime * wxU) / srcAspect;
    let y = bladeHiltY + (qsPrime * syU + qwPrime * wyU);
    [x, y] = fwdRotateAround(x, y, bladeHiltX, bladeHiltY, pose.bladeRot, srcAspect);
    x += pose.bladeShiftX;
    y += pose.bladeShiftY;
    [x, y] = fwdRotateAround(x, y, spineX, spineY, pose.torsoPitch * 0.45, srcAspect);
    x += pose.bodyShiftX + jitterX;
    y += pose.bodyLift + jitterY;
    return [x, y];
  };

  const [bTipMX, bTipMY] = transformBladePoint(LANDMARKS.bladeTip[0], LANDMARKS.bladeTip[1]);
  const [bHiltMX, bHiltMY] = transformBladePoint(LANDMARKS.bladeHilt[0], LANDMARKS.bladeHilt[1]);

  // Forward-transform jaw origin
  let [jawMX, jawMY] = fwdRotateAround(
    LANDMARKS.jawTip[0],
    LANDMARKS.jawTip[1] + pose.jawOpen * 0.025,
    jawX,
    jawY,
    -pose.jawOpen * 0.45,
    srcAspect
  );
  [jawMX, jawMY] = fwdRotateAround(jawMX, jawMY, neckX, neckY, pose.headPitch, srcAspect);
  [jawMX, jawMY] = fwdRotateAround(jawMX, jawMY, spineX, spineY, pose.torsoPitch, srcAspect);
  jawMX += pose.bodyShiftX;
  jawMY += pose.bodyLift;

  const chestMX = spineX + pose.bodyShiftX;
  const chestMY = spineY + pose.bodyLift;

  // Forward-transform under-layer third arm paw tip anchor
  let [eaClawTipMX, eaClawTipMY] = fwdRotateAround(
    extraPawX,
    extraPawY,
    spineX,
    spineY,
    pose.torsoPitch * 0.85,
    srcAspect
  );
  eaClawTipMX += pose.bodyShiftX + jitterX;
  eaClawTipMY += pose.bodyLift + jitterY;

  // STAMP LIVE ASCII CRIMSON DESTINED-DEATH BLADE SMEAR ARC during explosive 2.5D wide sword swings!
  if (pose.bladeSmear > 0.08) {
    const tipAng = Math.atan2(bTipMY - bHiltMY, (bTipMX - bHiltMX) * srcAspect);
    const bladeRadius = Math.hypot((bTipMX - bHiltMX) * srcAspect, bTipMY - bHiltMY);
    const arcSpan = 1.65 * pose.bladeSmear;
    const steps = 46;
    const radialLayers = 5;
    const smearScaleX = pose.blade25DActive ? 1.14 : 1.0;
    const smearScaleY = pose.blade25DActive ? 0.80 : 1.0;
    for (let si = 0; si <= steps; si++) {
      const frac = si / steps;
      const a = tipAng - pose.bladeSmearDir * frac * arcSpan;
      const fade = (1 - frac) * pose.bladeSmear;
      if (fade < 0.08) continue;
      for (let ri = 0; ri < radialLayers; ri++) {
        const rad = bladeRadius * (0.52 + ri * 0.12);
        const smX = bHiltMX + (Math.cos(a) * rad * smearScaleX) / srcAspect;
        const smY = bHiltMY + Math.sin(a) * rad * smearScaleY;
        const [ggx, ggy] = modelToGrid(smX, smY);
        const col = Math.round(ggx * (cols - 1));
        const row = Math.round(ggy * (rows - 1));
        if (col <= 1 || col >= cols - 2 || row <= 1 || row >= rows - 2) continue;
        const cell = row * cols + col;
        if (chars[cell] === ' ' || frac > 0.14) {
          const smearGlyph =
            ri === radialLayers - 1
              ? fade > 0.55 ? '#' : '='
              : fade > 0.65 ? '@' : fade > 0.38 ? '%' : '~';
          const smearInk =
            ri === radialLayers - 1 && fade > 0.55
              ? 15
              : fade > 0.45 ? 14 : fade > 0.22 ? 13 : 12;
          if (chars[cell] === ' ') nonSpaceCount++;
          chars[cell] = smearGlyph;
          paletteCodes[cell] = smearInk;
        }
      }
    }
  }

  // STAMP LIVE ASCII GROWLING ROAR SHOCKWAVE ARCS & FANG EMBERS during roar peak!
  if (pose.roarIntensity > 0.25) {
    const roarOrigin = modelToGrid(jawMX, jawMY);
    const ox = roarOrigin[0] * cols;
    const oy = roarOrigin[1] * rows;
    for (let ring = 0; ring < 3; ring++) {
      const rCols = (6 + ring * 7 + (pose.phase * 14) % 9) * pose.roarIntensity;
      const rRows = rCols * (MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO);
      for (let k = -8; k <= 8; k++) {
        const ang = Math.PI + (k / 8) * 0.95; // roar blasts forward-left from beast maw!
        const c = Math.round(ox + Math.cos(ang) * rCols);
        const r = Math.round(oy + Math.sin(ang) * rRows);
        if (c <= 1 || c >= cols - 2 || r <= 1 || r >= rows - 2) continue;
        const cell = r * cols + c;
        if (chars[cell] !== ' ') continue;
        chars[cell] = Math.abs(k) <= 2 ? '(' : k < 0 ? '/' : '\\';
        paletteCodes[cell] = ring === 0 ? 15 : ring === 1 ? 14 : 6;
        nonSpaceCount++;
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
    bladeTipOrigin: modelToGrid(bTipMX, bTipMY),
    bladeHiltOrigin: modelToGrid(bHiltMX, bHiltMY),
    jawOrigin: modelToGrid(jawMX, jawMY),
    chestOrigin: modelToGrid(chestMX, chestMY),
    extraClawOrigin: modelToGrid(eaClawTipMX, eaClawTipMY),
    nonSpaceCount,
  };
}

/**
 * Pose choreographers for all 5 Maliketh animation banks (84 total frames):
 *  1. `idle` (16f)         : Predatory quadruped running/prowling idle + continuous mane/cape/tail wind + sword carry
 *  2. `roar` (16f)         : Crouched rumbling growl -> rearing helm + wide-open fanged jaw roar + wind blast!
 *  3. `bladeCleave` (18f)  : Signature Elden Ring delayed-gratification hoist -> trembling hold -> explosive 215° crimson cleave!
 *  4. `destinedDeath` (18f): Quadruped leap -> delayed aerial poise -> colossal vertical blade plunge & Destined Death eruption!
 *  5. `bladeWaves` (16f)   : Delayed twin reverse-grip crescent slashes -> overhead guillotine arc!
 */
export function buildMalikethPose(
  bank: 'idle' | 'roar' | 'bladeCleave' | 'destinedDeath' | 'bladeWaves',
  frameIdx: number,
  totalFrames: number
): MalikethPose {
  const phase = frameIdx / Math.max(1, totalFrames);
  const tau = phase * Math.PI * 2;

  // Base neutral pose (iconic downward-stabbing Black Blade from commit 0cc4965 + under-layer leg-side-style third arm!)
  const p: MalikethPose = {
    phase,
    bodyLift: 0,
    bodyShiftX: 0,
    torsoPitch: 0,
    breathe: Math.sin(tau),
    tremble: 0,
    headPitch: 0,
    jawOpen: 0,
    roarIntensity: 0,
    bladeRot: 0,
    bladeShiftX: 0,
    bladeShiftY: 0,
    blade25DActive: false,
    blade25DWidth: 1,
    blade25DLength: 1,
    blade25DShear: 0,
    bladeGlow: 0.25 + 0.12 * Math.sin(tau),
    bladeSmear: 0,
    bladeSmearDir: -1,
    frontArmLRot: 0,
    frontLegRRot: 0,
    frontLegRKnee: 0,
    hindLegFarRot: 0,
    hindLegNearRot: 0,
    hindLegNearKnee: 0,
    hairWavePhase: tau,
    hairWaveAmp: 1.0,
    hairWindPush: 0.3,
    capeWavePhase: tau - 0.6,
    capeWaveAmp: 1.0,
    tailWhipPhase: tau - 1.1,
    tailWhipAmp: 1.0,
    extraArmShoulderRot: 2.06,
    extraArmElbowRot: 0.88,
    extraArmClawGlow: 0,
  };

  if (bank === 'idle') {
    // PREDATORY QUADRUPED RUNNING IDLE: Giant Black Blade in iconic downward-stabbing pose (exact commit 0cc4965!),
    // 4 legs bounding in lupine stride, flowing mane & cape, AND sleek under-layer third arm prowling beneath chest!
    const gallop = Math.sin(tau);
    const gallopCos = Math.cos(tau);
    const doubleBeat = Math.sin(tau * 2);

    p.bodyLift = -0.022 + Math.abs(gallop) * -0.042;
    p.bodyShiftX = gallopCos * 0.022;
    p.torsoPitch = gallop * 0.085 - 0.02;
    p.headPitch = -gallop * 0.065 + 0.02;
    p.jawOpen = 0.08 + Math.max(0, Math.sin(tau - 0.6)) * 0.12;

    // 4-leg lupine bounding gait
    p.frontLegRRot = gallop * 0.42;
    p.frontLegRKnee = Math.max(0, -gallopCos) * 0.48;
    p.frontArmLRot = -gallop * 0.24;

    p.hindLegNearRot = -gallop * 0.44;
    p.hindLegNearKnee = Math.max(0, gallopCos) * 0.42;
    p.hindLegFarRot = Math.sin(tau + 0.95) * 0.38;

    // Giant Black Blade held in downward-stabbing stance, bobbing & canting with every stride (exact 0cc4965)!
    p.blade25DActive = false;
    p.bladeRot = 0.14 + gallop * 0.16 + doubleBeat * 0.04;
    p.bladeShiftX = gallopCos * 0.015;
    p.bladeShiftY = -0.02 + gallop * 0.022;
    p.bladeGlow = 0.32 + 0.18 * (0.5 + 0.5 * Math.sin(tau));

    // Under-layer third arm prowling naturally beneath chest/throat
    p.extraArmShoulderRot = 2.06 + gallop * 0.24;
    p.extraArmElbowRot = 0.88 + gallopCos * 0.22;

    // Continuous streaming silver-white mane, billowing cape & counter-whipping tail
    p.hairWavePhase = tau * 2.0;
    p.hairWaveAmp = 1.35;
    p.hairWindPush = 0.65 + 0.25 * Math.abs(gallop);
    p.capeWavePhase = tau * 2.0 - 0.7;
    p.capeWaveAmp = 1.35;
    p.tailWhipPhase = tau * 2.0 - 1.3;
    p.tailWhipAmp = 1.25;
    return p;
  }

  if (bank === 'roar') {
    // GROWLING ROAR ANIMATION: crouched rumbling growl -> rearing helm + wide-open fanged jaw (downward-stabbing sword from 0cc4965!)
    p.blade25DActive = false;
    if (phase < 0.28) {
      const t = phase / 0.28;
      p.bodyLift = 0.045 * t;
      p.torsoPitch = 0.16 * t;
      p.headPitch = 0.12 * t;
      p.jawOpen = 0.22 * t;
      p.tremble = 0.55 * t;
      p.roarIntensity = 0.18 * t;
      p.bladeRot = -0.14 * t;
      p.frontLegRRot = 0.22 * t;
      p.hindLegNearRot = -0.22 * t;
      p.extraArmShoulderRot = 2.06 + 0.18 * t;
      p.extraArmElbowRot = 0.88 - 0.20 * t;
      p.hairWaveAmp = 1.0 + 0.4 * t;
      p.hairWindPush = 0.2;
    } else if (phase < 0.76) {
      const t = (phase - 0.28) / 0.48;
      const env = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85);
      p.bodyLift = -0.075 * env;
      p.torsoPitch = -0.28 * env;
      p.headPitch = -0.36 * env;
      p.jawOpen = 0.92 * env;
      p.tremble = 0.90 * env;
      p.roarIntensity = 1.0 * env;
      p.bladeRot = 0.52 * env;
      p.bladeShiftY = -0.05 * env;
      p.bladeGlow = 0.45 + 0.55 * env;
      p.frontArmLRot = -0.38 * env;
      p.frontLegRRot = -0.26 * env;
      p.hindLegNearRot = 0.28 * env;
      p.hindLegFarRot = 0.18 * env;
      p.extraArmShoulderRot = 2.06 - 0.46 * env;
      p.extraArmElbowRot = 0.88 + 0.20 * env;
      p.hairWavePhase = tau * 3.0;
      p.hairWaveAmp = 2.05;
      p.hairWindPush = 1.45 * env;
      p.capeWavePhase = tau * 3.0 - 0.5;
      p.capeWaveAmp = 1.85;
      p.tailWhipPhase = tau * 3.0 - 1.0;
      p.tailWhipAmp = 1.6;
    } else {
      const t = (phase - 0.76) / 0.24;
      const inv = 1 - t;
      p.bodyLift = -0.03 * inv;
      p.torsoPitch = -0.12 * inv;
      p.headPitch = -0.14 * inv;
      p.jawOpen = 0.35 * inv;
      p.roarIntensity = 0.25 * inv;
      p.bladeRot = 0.20 * inv;
      p.extraArmShoulderRot = 2.06 - 0.18 * inv;
      p.extraArmElbowRot = 0.88 + 0.08 * inv;
      p.hairWaveAmp = 1.15;
      p.hairWindPush = 0.45;
    }
    return p;
  }

  if (bank === 'bladeCleave') {
    // DELAYED GRATIFICATION 2.5D WIDE CLEAVE:
    // Starts from downward stab (0) -> hoists back into 2.5D edge-on poise -> whips 2.5D-wide across camera -> settles back to downward stab (-2π)!
    p.blade25DActive = true;
    if (phase < 0.22) {
      const t = smoothstep(0, 1, phase / 0.22);
      p.bodyLift = -0.04 * t;
      p.bodyShiftX = 0.04 * t;
      p.torsoPitch = -0.22 * t;
      p.headPitch = 0.10 * t;
      p.bladeRot = -2.85 * t;
      p.bladeShiftX = 0.24 * t;
      p.bladeShiftY = 0.14 * t;
      p.blade25DWidth = 1.0 - 0.44 * t;
      p.blade25DLength = 1.0 - 0.10 * t;
      p.blade25DShear = -0.26 * t;
      p.bladeGlow = 0.40 + 0.35 * t;
      p.frontArmLRot = -0.85 * t;
      p.frontLegRRot = -0.22 * t;
      p.hindLegNearRot = 0.22 * t;
      p.extraArmShoulderRot = 2.06 + 1.15 * t;
      p.extraArmElbowRot = 0.88 - 0.52 * t;
      p.hairWaveAmp = 1.3;
      p.hairWindPush = 0.85 * t;
    } else if (phase < 0.56) {
      const t = (phase - 0.22) / 0.34;
      p.bodyLift = -0.04 - 0.025 * t;
      p.bodyShiftX = 0.04 + 0.02 * t;
      p.torsoPitch = -0.22 - 0.08 * t;
      p.headPitch = 0.12 + 0.05 * t;
      p.jawOpen = 0.40 * t;
      p.tremble = 0.40 + 0.60 * t;
      p.bladeRot = -2.85 - 0.27 * t;
      p.bladeShiftX = 0.24 + 0.02 * t;
      p.bladeShiftY = 0.14 - 0.03 * t;
      p.blade25DWidth = 0.56 - 0.06 * t;
      p.blade25DLength = 0.90 - 0.02 * t;
      p.blade25DShear = -0.26 - 0.06 * t;
      p.bladeGlow = 0.75 + 0.25 * t;
      p.frontArmLRot = -0.85 - 0.15 * t;
      p.frontLegRRot = -0.25;
      p.hindLegNearRot = 0.26;
      p.extraArmShoulderRot = 3.21 + 0.18 * t;
      p.extraArmElbowRot = 0.36 - 0.10 * t;
      p.hairWavePhase = tau * 2.5;
      p.hairWaveAmp = 1.65;
      p.hairWindPush = 0.95;
      p.capeWaveAmp = 1.5;
    } else if (phase < 0.82) {
      // EXPLOSIVE 2.5D WIDE HORIZONTAL CLEAVE!
      const t = (phase - 0.56) / 0.26;
      const snap = 1 - Math.pow(1 - t, 2.5);
      const bell = Math.sin(t * Math.PI);
      p.bodyLift = -0.065 + 0.105 * snap;
      p.bodyShiftX = 0.06 - 0.12 * snap;
      p.torsoPitch = -0.30 + 0.54 * snap;
      p.headPitch = 0.16 - 0.18 * snap;
      p.jawOpen = 0.68 * (1 - t * 0.4);
      p.bladeRot = -3.12 - 3.28 * snap; // -3.12 -> -4.76 (wide horizontal!) -> -6.40 (downward stab follow-through!)
      p.bladeShiftX = 0.26 * (1 - snap) - 0.06 * bell;
      p.bladeShiftY = 0.11 * (1 - snap) + 0.03 * bell;
      p.blade25DWidth = 0.50 + 0.50 * snap + 0.36 * bell;
      p.blade25DLength = 0.88 + 0.12 * snap + 0.09 * bell;
      p.blade25DShear = -0.32 * (1 - snap) + 0.34 * bell;
      p.bladeGlow = 1.0;
      p.bladeSmear = bell;
      p.bladeSmearDir = -1;
      p.frontArmLRot = -1.00 + 1.55 * snap;
      p.frontLegRRot = -0.25 + 0.62 * snap;
      p.hindLegNearRot = 0.26 - 0.56 * snap;
      p.extraArmShoulderRot = 3.39 - 2.15 * snap;
      p.extraArmElbowRot = 0.26 + 0.48 * snap;
      p.hairWavePhase = tau * 3.5;
      p.hairWaveAmp = 1.9;
      p.hairWindPush = -0.55;
      p.capeWaveAmp = 1.9;
    } else {
      const t = smoothstep(0, 1, (phase - 0.82) / 0.18);
      const inv = 1 - t;
      p.bodyLift = 0.04 * inv;
      p.bodyShiftX = -0.06 * inv;
      p.torsoPitch = 0.24 * inv;
      // Settle cleanly back into exact downward-stabbing stance (-2π === 0)
      p.bladeRot = -Math.PI * 2 - 0.117 * inv;
      p.bladeShiftX = 0;
      p.bladeShiftY = 0.02 * inv;
      p.blade25DWidth = 1.0;
      p.blade25DLength = 1.0;
      p.blade25DShear = 0;
      p.bladeGlow = 0.35 + 0.55 * inv;
      p.frontArmLRot = 0.55 * inv;
      p.frontLegRRot = 0.37 * inv;
      p.hindLegNearRot = -0.30 * inv;
      p.extraArmShoulderRot = 1.24 + 0.82 * t;
      p.extraArmElbowRot = 0.74 + 0.14 * t;
      p.hairWaveAmp = 1.25;
      p.hairWindPush = 0.35;
    }
    return p;
  }

  if (bank === 'destinedDeath') {
    // AERIAL LEAP -> DELAYED 2.5D SKYWARD POISE -> COLOSSAL 2.5D WIDE PLUNGE CLEAVE -> DOWNWARD STAB!
    p.blade25DActive = true;
    if (phase < 0.24) {
      const t = smoothstep(0, 1, phase / 0.24);
      p.bodyLift = 0.055 * t;
      p.torsoPitch = 0.20 * t;
      p.bladeRot = -2.40 * t;
      p.bladeShiftX = 0.22 * t;
      p.bladeShiftY = 0.22 * t;
      p.blade25DWidth = 1.0 - 0.42 * t;
      p.blade25DLength = 1.0 - 0.08 * t;
      p.blade25DShear = -0.22 * t;
      p.bladeGlow = 0.45 + 0.35 * t;
      p.frontLegRRot = 0.35 * t;
      p.frontLegRKnee = 0.45 * t;
      p.hindLegNearRot = -0.38 * t;
      p.hindLegNearKnee = 0.42 * t;
      p.extraArmShoulderRot = 2.06 + 0.46 * t;
      p.extraArmElbowRot = 0.88 - 0.30 * t;
      p.tremble = 0.4 * t;
    } else if (phase < 0.58) {
      const t = (phase - 0.24) / 0.34;
      const rise = smoothstep(0, 0.45, t);
      p.bodyLift = 0.055 - 0.165 * rise;
      p.torsoPitch = 0.20 - 0.46 * rise;
      p.headPitch = 0.22 * rise;
      p.jawOpen = 0.55 * rise;
      p.tremble = 0.75 * rise;
      p.bladeRot = -2.40 - 0.90 * rise;
      p.bladeShiftX = 0.22 + 0.04 * rise;
      p.bladeShiftY = 0.22 - 0.12 * rise;
      p.blade25DWidth = 0.58 - 0.08 * rise;
      p.blade25DLength = 0.92 - 0.04 * rise;
      p.blade25DShear = -0.22 - 0.10 * rise;
      p.bladeGlow = 0.85 + 0.15 * rise;
      p.frontArmLRot = -0.90 * rise;
      p.frontLegRRot = -0.45 * rise;
      p.hindLegNearRot = 0.48 * rise;
      p.hindLegFarRot = 0.36 * rise;
      p.extraArmShoulderRot = 2.52 + 0.26 * rise;
      p.extraArmElbowRot = 0.58 - 0.16 * rise;
      p.hairWavePhase = tau * 3.0;
      p.hairWaveAmp = 1.9;
      p.hairWindPush = 1.25;
      p.capeWaveAmp = 1.9;
      p.tailWhipAmp = 1.7;
    } else if (phase < 0.78) {
      const t = (phase - 0.58) / 0.20;
      const slam = 1 - Math.pow(1 - t, 2.7);
      const bell = Math.sin(t * Math.PI);
      p.bodyLift = -0.11 + 0.15 * slam;
      p.bodyShiftX = -0.05 * slam;
      p.torsoPitch = -0.26 + 0.44 * slam;
      p.bladeRot = -3.30 - 3.08 * slam; // -3.30 -> wide 2.5D cleave -> -6.38 downward stab!
      p.bladeShiftX = 0.26 * (1 - slam) - 0.05 * bell;
      p.bladeShiftY = 0.10 * (1 - slam) + 0.04 * bell;
      p.blade25DWidth = 0.50 + 0.50 * slam + 0.34 * bell;
      p.blade25DLength = 0.88 + 0.12 * slam + 0.08 * bell;
      p.blade25DShear = -0.32 * (1 - slam) + 0.32 * bell;
      p.bladeGlow = 1.0;
      p.bladeSmear = bell;
      p.bladeSmearDir = -1;
      p.frontArmLRot = -0.90 + 1.25 * slam;
      p.frontLegRRot = -0.45 + 0.72 * slam;
      p.hindLegNearRot = 0.48 - 0.72 * slam;
      p.extraArmShoulderRot = 2.78 - 1.28 * slam;
      p.extraArmElbowRot = 0.42 + 0.32 * slam;
      p.hairWaveAmp = 1.95;
      p.hairWindPush = -0.65;
    } else {
      const t = smoothstep(0, 1, (phase - 0.78) / 0.22);
      const inv = 1 - t;
      p.bodyLift = 0.04 * inv;
      p.torsoPitch = 0.18 * inv;
      p.bladeRot = -Math.PI * 2 - 0.097 * inv;
      p.bladeShiftX = 0;
      p.bladeShiftY = 0.02 * inv;
      p.blade25DWidth = 1.0;
      p.blade25DLength = 1.0;
      p.blade25DShear = 0;
      p.bladeGlow = 0.45 + 0.55 * inv;
      p.tremble = 0.45 * inv;
      p.extraArmShoulderRot = 1.50 + 0.56 * t;
      p.extraArmElbowRot = 0.74 + 0.14 * t;
      p.hairWaveAmp = 1.5;
      p.hairWindPush = 0.8 * inv;
    }
    return p;
  }

  // bank === 'bladeWaves' (16f): TWIN 2.5D WIDE CLEAVE COMBO (Downward Stab -> Forehand Wide Cleave -> Rising Wide Uppercut -> Downward Stab!)
  p.blade25DActive = true;
  if (phase < 0.26) {
    const t = smoothstep(0, 1, phase / 0.26);
    p.bodyLift = -0.03 * t;
    p.torsoPitch = -0.18 * t;
    p.bladeRot = -2.90 * t;
    p.bladeShiftX = 0.25 * t;
    p.bladeShiftY = 0.16 * t;
    p.blade25DWidth = 1.0 - 0.46 * t;
    p.blade25DLength = 1.0 - 0.10 * t;
    p.blade25DShear = -0.28 * t;
    p.bladeGlow = 0.55 + 0.45 * t;
    p.tremble = 0.55 * t;
    p.frontArmLRot = -0.72 * t;
    p.extraArmShoulderRot = 2.06 + 0.58 * t;
    p.extraArmElbowRot = 0.88 - 0.36 * t;
    p.hairWaveAmp = 1.5;
    p.hairWindPush = 0.8;
  } else if (phase < 0.46) {
    // SLASH 1: Explosive 2.5D Wide Forehand Cleave!
    const t = (phase - 0.26) / 0.20;
    const snap = 1 - Math.pow(1 - t, 2.5);
    const bell = Math.sin(t * Math.PI);
    p.bodyLift = -0.03 + 0.06 * snap;
    p.bodyShiftX = -0.06 * snap;
    p.torsoPitch = -0.18 + 0.38 * snap;
    p.bladeRot = -2.90 - 2.95 * snap; // -2.90 -> -5.85!
    p.bladeShiftX = 0.25 * (1 - snap) + 0.04 * snap - 0.05 * bell;
    p.bladeShiftY = 0.16 * (1 - snap) + 0.06 * snap + 0.02 * bell;
    p.blade25DWidth = 0.54 + 0.46 * snap + 0.34 * bell;
    p.blade25DLength = 0.90 + 0.10 * snap + 0.08 * bell;
    p.blade25DShear = -0.28 * (1 - snap) + 0.32 * bell;
    p.bladeGlow = 1.0;
    p.bladeSmear = bell;
    p.bladeSmearDir = -1;
    p.frontArmLRot = -0.72 + 1.28 * snap;
    p.extraArmShoulderRot = 2.64 - 1.08 * snap;
    p.extraArmElbowRot = 0.52 + 0.24 * snap;
    p.hairWaveAmp = 1.8;
    p.hairWindPush = -0.4;
  } else if (phase < 0.68) {
    // DELAYED LOW REVERSE-GRIP HOLD before soaring rising 2.5D uppercut!
    const t = (phase - 0.46) / 0.22;
    p.bodyLift = 0.03 + 0.025 * t;
    p.bodyShiftX = -0.06;
    p.torsoPitch = 0.20 + 0.06 * t;
    p.bladeRot = -5.85 - 0.18 * t;
    p.bladeShiftX = 0.04;
    p.bladeShiftY = 0.06;
    p.blade25DWidth = 1.0 - 0.42 * t;
    p.blade25DLength = 1.0 - 0.08 * t;
    p.blade25DShear = 0.24 * t;
    p.bladeGlow = 0.80 + 0.20 * t;
    p.tremble = 0.72;
    p.frontArmLRot = 0.56;
    p.extraArmShoulderRot = 1.56 + 0.92 * t;
    p.extraArmElbowRot = 0.76 - 0.28 * t;
    p.hairWaveAmp = 1.65;
    p.hairWindPush = 0.65;
  } else if (phase < 0.90) {
    // SLASH 2: EXPLOSIVE 2.5D RISING WIDE UPPERCUT!
    const t = (phase - 0.68) / 0.22;
    const snap = 1 - Math.pow(1 - t, 2.5);
    const bell = Math.sin(t * Math.PI);
    p.bodyLift = 0.055 - 0.125 * snap;
    p.bodyShiftX = -0.06 + 0.09 * snap;
    p.torsoPitch = 0.26 - 0.52 * snap;
    p.headPitch = -0.22 * snap;
    p.jawOpen = 0.58 * snap;
    p.bladeRot = -6.03 + 3.28 * snap; // massive rising 2.5D uppercut!
    p.bladeShiftX = 0.04 + 0.18 * snap - 0.05 * bell;
    p.bladeShiftY = 0.06 + 0.10 * snap;
    p.blade25DWidth = 0.58 + 0.42 * snap + 0.34 * bell;
    p.blade25DLength = 0.92 + 0.08 * snap + 0.08 * bell;
    p.blade25DShear = 0.24 * (1 - snap) - 0.32 * bell;
    p.bladeGlow = 1.0;
    p.bladeSmear = bell;
    p.bladeSmearDir = 1;
    p.frontArmLRot = 0.56 - 1.32 * snap;
    p.extraArmShoulderRot = 2.48 - 0.86 * snap;
    p.extraArmElbowRot = 0.48 + 0.32 * snap;
    p.hairWaveAmp = 1.95;
    p.hairWindPush = 1.1;
  } else {
    // Settle cleanly back into downward stab (0)
    const t = smoothstep(0, 1, (phase - 0.90) / 0.10);
    const inv = 1 - t;
    p.bodyLift = -0.07 * inv;
    p.torsoPitch = -0.26 * inv;
    p.bladeRot = -2.75 * inv;
    p.bladeShiftX = 0.22 * inv;
    p.bladeShiftY = 0.16 * inv;
    p.blade25DWidth = 1.0;
    p.blade25DLength = 1.0;
    p.blade25DShear = 0;
    p.bladeGlow = 0.4 + 0.5 * inv;
    p.extraArmShoulderRot = 1.62 + 0.44 * t;
    p.extraArmElbowRot = 0.80 + 0.08 * t;
    p.hairWaveAmp = 1.3;
  }

  return p;
}

export function encodeMalikethFrame(grid: RiggedMalikethGrid): CompactMalikethFrame {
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
    bladeTip: [
      Number(grid.bladeTipOrigin[0].toFixed(4)),
      Number(grid.bladeTipOrigin[1].toFixed(4)),
    ],
    bladeHilt: [
      Number(grid.bladeHiltOrigin[0].toFixed(4)),
      Number(grid.bladeHiltOrigin[1].toFixed(4)),
    ],
    jaw: [Number(grid.jawOrigin[0].toFixed(4)), Number(grid.jawOrigin[1].toFixed(4))],
    chest: [Number(grid.chestOrigin[0].toFixed(4)), Number(grid.chestOrigin[1].toFixed(4))],
    extraClaw: [
      Number(grid.extraClawOrigin[0].toFixed(4)),
      Number(grid.extraClawOrigin[1].toFixed(4)),
    ],
  };
}

export interface MalikethBanks {
  idle: CompactMalikethFrame[];
  roar: CompactMalikethFrame[];
  bladeCleave: CompactMalikethFrame[];
  destinedDeath: CompactMalikethFrame[];
  bladeWaves: CompactMalikethFrame[];
}

export function buildAllMalikethBanks(asset?: MalikethSourceAsset): MalikethBanks {
  const src = asset || loadMalikethSourceAsset();
  const buildBank = (
    bank: keyof MalikethBanks,
    count: number
  ): CompactMalikethFrame[] => {
    const out: CompactMalikethFrame[] = [];
    for (let i = 0; i < count; i++) {
      const pose = buildMalikethPose(bank, i, count);
      const grid = renderRiggedMalikethFrame(src, pose);
      out.push(encodeMalikethFrame(grid));
    }
    return out;
  };

  return {
    idle: buildBank('idle', 16),
    roar: buildBank('roar', 16),
    bladeCleave: buildBank('bladeCleave', 18),
    destinedDeath: buildBank('destinedDeath', 18),
    bladeWaves: buildBank('bladeWaves', 16),
  };
}

/**
 * Generates a 48-frame plain ASCII `.txt` asset (`public/assets/aistudio/black_blade_48f.txt`)
 * showcasing Maliketh's continuous quadruped running idle + flowing mane & cape cycle!
 */
export function generateMalikethTxt48(asset?: MalikethSourceAsset): string {
  const src = asset || loadMalikethSourceAsset();
  const total = 48;
  const blocks: string[] = [];
  for (let i = 0; i < total; i++) {
    const pose = buildMalikethPose('idle', i, total);
    const grid = renderRiggedMalikethFrame(src, pose);
    blocks.push(`FRAME ${i + 1}\n` + grid.lines.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}

export function generateMalikethBossHtml(options?: {
  title?: string;
  subtitle?: string;
  banks?: MalikethBanks;
}): string {
  const title = options?.title?.trim() || 'MALIKETH — THE BLACK BLADE';
  const subtitle = options?.subtitle?.trim() || 'DESTINED DEATH UNBOUND';
  const banks = options?.banks || buildAllMalikethBanks();

  const payload = {
    meta: {
      creature: 'maliketh-black-blade',
      title,
      subtitle,
      cols: MALIKETH_COLS,
      rows: MALIKETH_ROWS,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      inks: [...MALIKETH_INKS],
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
  <link id="wp-boss-favicon" rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%23090508'/%3E%3Cpath d='M16 48 L48 16 M34 14 L50 14 L50 30' stroke='%23ee2a34' stroke-width='5' stroke-linecap='round' fill='none'/%3E%3Ccircle cx='24' cy='40' r='5' fill='%23d2aa5a'/%3E%3C/svg%3E" />
  <style>
    :root {
      --bg-center: #16090d;
      --bg-edge: #050204;
      --accent: #ee2a34;
      --accent-gold: #d2aa5a;
      --accent-rgb: 238, 42, 52;
      --flash: 0;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }

    html, body {
      width: 100%;
      height: 100%;
      background:
        radial-gradient(circle at 50% 42%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 22% 76%, rgba(var(--accent-rgb), 0.14) 0%, transparent 45%),
        radial-gradient(circle at 80% 24%, rgba(210, 170, 90, 0.08) 0%, transparent 48%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f7ece8;
      user-select: none;
      -webkit-user-select: none;
      will-change: transform;
    }

    #boss-canvas {
      position: fixed;
      top: 46%;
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
      background: radial-gradient(circle at center, transparent 42%, rgba(5, 2, 4, 0.72) 100%);
      pointer-events: none;
      opacity: 0.92;
      transition: opacity 0.35s ease;
    }

    .flash-overlay {
      position: fixed;
      inset: 0;
      z-index: 18;
      background: radial-gradient(circle at var(--flash-x, 50%) var(--flash-y, 45%), rgba(255, 132, 104, 0.85), rgba(238, 42, 52, 0.42) 38%, transparent 72%);
      opacity: var(--flash);
      pointer-events: none;
    }

    .progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      height: 3px;
      width: 0%;
      background: linear-gradient(90deg, #610b14, #ee2a34, #f5da92);
      box-shadow: 0 0 12px rgba(238, 42, 52, 0.75);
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
      letter-spacing: 0.28em;
      text-transform: uppercase;
      color: #f5e6d8;
      text-shadow: 0 0 18px rgba(238, 42, 52, 0.75), 0 2px 6px rgba(0, 0, 0, 0.9);
      white-space: nowrap;
      pointer-events: none;
      text-align: center;
    }

    .narrative[data-tone="danger"] {
      color: #ff9c88;
      text-shadow: 0 0 22px rgba(238, 42, 52, 0.95), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="gold"] {
      color: #f5da92;
      text-shadow: 0 0 20px rgba(210, 170, 90, 0.85), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="success"] {
      color: #e6d5b8;
      text-shadow: 0 0 22px rgba(245, 218, 146, 0.7);
    }

    .matrix-image {
      position: fixed;
      top: 0;
      left: 0;
      z-index: 30;
      pointer-events: none;
      will-change: transform, opacity;
      transform-origin: center center;
    }

    .ws-telegraph-ring {
      position: fixed;
      top: 0;
      left: 0;
      border-radius: 50%;
      border: 2px dashed rgba(238, 42, 52, 0.85);
      box-shadow: 0 0 14px rgba(238, 42, 52, 0.55), inset 0 0 16px rgba(245, 218, 146, 0.25);
      pointer-events: none;
      z-index: 25;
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
    window.__MALIKETH_DATA__ = JSON.parse(${jsonPayload});
  </script>

  <script>
    (function () {
      const state = {
        lastNow: 0,
        accumulated: 0,
        paused: false
      };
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
      const DATA = window.__MALIKETH_DATA__;
      const INKS = DATA.meta.inks;
      const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace';
      const BASE_W = 1280;
      const BASE_H = 860;

      const canvas = document.getElementById('boss-canvas');
      canvas.width = BASE_W;
      canvas.height = BASE_H;
      const ctx = canvas.getContext('2d');

      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');

      const progBar = document.getElementById('progressBar');
      const narrEl = document.getElementById('narrative');

      // Custom canvas-baked Destined Death projectile sprites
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

        // 1: Colossal Destined Death Crimson-Black Crescent Blade Wave
        spriteCache.crimsonArc = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#ee2a34';
          o.shadowBlur = 16;
          // Outer blazing crimson crescent
          o.fillStyle = '#ee2a34';
          o.beginPath();
          o.arc(-6, 0, 50, -Math.PI * 0.44, Math.PI * 0.44);
          o.arc(-20, 0, 44, Math.PI * 0.42, -Math.PI * 0.42, true);
          o.closePath();
          o.fill();
          // Black-crimson core fissure
          o.fillStyle = '#190508';
          o.beginPath();
          o.arc(-10, 0, 42, -Math.PI * 0.36, Math.PI * 0.36);
          o.arc(-18, 0, 38, Math.PI * 0.34, -Math.PI * 0.34, true);
          o.closePath();
          o.fill();
          // Incandescent crimson-gold razor leading edge
          o.strokeStyle = '#ff9c78';
          o.lineWidth = 3.5;
          o.beginPath();
          o.arc(-5, 0, 49, -Math.PI * 0.42, Math.PI * 0.42);
          o.stroke();
          o.restore();
        });

        // 2: Destined Death Rune Slash Shard (razor diamond dagger)
        spriteCache.deathShard = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#ee2a34';
          o.shadowBlur = 14;
          o.fillStyle = '#1a0609';
          o.strokeStyle = '#ee2a34';
          o.lineWidth = 4;
          o.beginPath();
          o.moveTo(46, 0);
          o.lineTo(-8, 16);
          o.lineTo(-38, 0);
          o.lineTo(-8, -16);
          o.closePath();
          o.fill();
          o.stroke();
          o.fillStyle = '#ff8468';
          o.beginPath();
          o.moveTo(42, 0);
          o.lineTo(-2, 5);
          o.lineTo(-22, 0);
          o.lineTo(-2, -5);
          o.closePath();
          o.fill();
          o.restore();
        });

        // 3: Beast Claw Earth-Fissure Gold-Crimson Spike
        spriteCache.clawSpike = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#d2aa5a';
          o.shadowBlur = 14;
          o.fillStyle = '#2d1e1c';
          o.strokeStyle = '#f5da92';
          o.lineWidth = 3.2;
          o.beginPath();
          o.moveTo(44, 0);
          o.lineTo(-10, 20);
          o.lineTo(-34, 8);
          o.lineTo(-24, 0);
          o.lineTo(-34, -8);
          o.lineTo(-10, -20);
          o.closePath();
          o.fill();
          o.stroke();
          o.fillStyle = '#ee2a34';
          o.beginPath();
          o.moveTo(32, 0);
          o.lineTo(-6, 8);
          o.lineTo(-18, 0);
          o.lineTo(-6, -8);
          o.closePath();
          o.fill();
          o.restore();
        });

        // 4: Exact Polygon/Dome Destined Death Fracture Spark
        spriteCache.deathSpark = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          const g = o.createRadialGradient(0, 0, 2, 0, 0, 42);
          g.addColorStop(0, 'rgba(255, 224, 192, 0.94)');
          g.addColorStop(0.35, 'rgba(238, 42, 52, 0.65)');
          g.addColorStop(1, 'rgba(97, 11, 20, 0)');
          o.fillStyle = g;
          o.beginPath();
          o.arc(0, 0, 42, 0, Math.PI * 2);
          o.fill();
          o.fillStyle = '#ff9c78';
          o.strokeStyle = '#180508';
          o.lineWidth = 2.2;
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rad = i % 2 === 0 ? 34 : 8;
            if (i === 0) o.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else o.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          o.closePath();
          o.fill();
          o.stroke();
          o.restore();
        });
      })();

      // Prebake all 84 rigged ASCII frames across 5 animation banks
      const bakedBanks = { idle: [], roar: [], bladeCleave: [], destinedDeath: [], bladeWaves: [] };
      const bankKeys = ['idle', 'roar', 'bladeCleave', 'destinedDeath', 'bladeWaves'];

      function bakeFrame(enc) {
        const pad = 14;
        const wRatio = DATA.meta.monoWidthRatio || 0.60;
        const hRatio = DATA.meta.monoLineHeightRatio || 1.15;
        const cols = DATA.meta.cols || enc.w || 192;
        const rows = DATA.meta.rows || enc.h || 68;
        const fontSize = Math.max(4.0, Math.min((BASE_W - pad * 2) / (cols * wRatio), (BASE_H - pad * 2) / (rows * hRatio)));
        const charW = fontSize * wRatio;
        const lineH = fontSize * hRatio;
        const originX = (BASE_W - enc.w * charW) * 0.5;
        const originY = (BASE_H - enc.h * lineH) * 0.5;

        const off = document.createElement('canvas');
        off.width = BASE_W;
        off.height = BASE_H;
        const octx = off.getContext('2d');
        octx.font = '700 ' + fontSize.toFixed(2) + 'px ' + MONO_STACK;
        octx.textBaseline = 'top';
        octx.textAlign = 'left';

        const hexChars = '0123456789abcdef';
        for (let inkIdx = 0; inkIdx < INKS.length; inkIdx++) {
          const hexCode = hexChars[inkIdx];
          octx.fillStyle = INKS[inkIdx];
          for (let ri = 0; ri < enc.r.length; ri++) {
            const rowEntry = enc.r[ri];
            const y = originY + rowEntry[0] * lineH;
            const spans = rowEntry[1];
            for (let si = 0; si < spans.length; si++) {
              const span = spans[si];
              const startCol = span[0];
              const chars = Array.from(span[1]);
              const codes = span[2];
              for (let ci = 0; ci < chars.length; ci++) {
                if (codes[ci] !== hexCode) continue;
                octx.fillText(chars[ci], originX + (startCol + ci) * charW, y);
              }
            }
          }
        }
        return {
          canvas: off,
          bladeTip: enc.bladeTip || [0.30, 0.72],
          bladeHilt: enc.bladeHilt || [0.36, 0.34],
          jaw: enc.jaw || [0.42, 0.62],
          chest: enc.chest || [0.52, 0.56],
          geom: { originX, originY, charW, lineH, w: enc.w, h: enc.h }
        };
      }

      // Responsive Arena Layout (prominent monumental boss framing with room for prowling & leaping)
      let vw = Math.max(320, window.innerWidth || 1280);
      let vh = Math.max(240, window.innerHeight || 720);
      const layout = { dispW: BASE_W, dispH: BASE_H, displayScale: 1, arenaScale: 1, homeX: 640, homeY: 360 };

      function computeLayout() {
        vw = Math.max(320, window.innerWidth || 1280);
        vh = Math.max(240, window.innerHeight || 720);
        fxCanvas.width = vw;
        fxCanvas.height = vh;

        const isPortrait = vw < vh;
        const fitScale = isPortrait
          ? Math.min((vw * 1.18) / BASE_W, (vh * 0.72) / BASE_H)
          : Math.min((vw * 0.96) / BASE_W, (vh * 0.98) / BASE_H);
        const displayScale = Math.max(0.42, Math.min(1.65, fitScale));
        layout.displayScale = displayScale;
        layout.dispW = Math.round(BASE_W * displayScale);
        layout.dispH = Math.round(BASE_H * displayScale);
        layout.arenaScale = Math.max(0.55, Math.min(1.18, Math.min(vw / 1180, vh / 720)));
        layout.homeX = vw * 0.50;
        layout.homeY = vh * (isPortrait ? 0.40 : 0.46);

        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
      }
      computeLayout();
      window.addEventListener('resize', computeLayout);

      let bossX = layout.homeX;
      let bossY = layout.homeY;
      let bossFacing = 1; // 1 = facing left (native sprite), -1 = flipped facing right!
      let prowlPhase = 0;
      let mouseX = vw * 0.5;
      let mouseY = vh * 0.76;
      window.addEventListener('pointermove', (e) => { mouseX = e.clientX; mouseY = e.clientY; }, { passive: true });
      window.addEventListener('pointerdown', (e) => { mouseX = e.clientX; mouseY = e.clientY; }, { passive: true });

      function getPlayerPos() {
        if (window.game && window.game.active && window.game.player) {
          return { x: window.game.player.x, y: window.game.player.y };
        }
        return { x: mouseX, y: mouseY };
      }

      function readHostBossHpRatio(g) {
        if (!g || typeof g !== 'object') return null;
        if (Array.isArray(g.enemies)) {
          for (let i = 0; i < g.enemies.length; i++) {
            const e = g.enemies[i];
            if (!e) continue;
            if (e.type === 'MIMIC_CORE' || e.isBoss || e.id === 'boss') {
              const hp = Number(e.hp);
              const maxHp = Number(e.maxHp || e.maxHealth || 1);
              if (Number.isFinite(hp) && maxHp > 0) return Math.max(0, Math.min(1, hp / maxHp));
            }
          }
        }
        if (g.boss && Number.isFinite(Number(g.boss.hp)) && Number(g.boss.maxHp) > 0) {
          return Math.max(0, Math.min(1, Number(g.boss.hp) / Number(g.boss.maxHp)));
        }
        return null;
      }

      // Runtime Combat State
      const TOTAL_DURATION = 115;
      let gameTime = 0;
      let standaloneTime = 0;
      let prePhaseActive = true;
      let timelineStarted = false;
      let lastGameActive = false;
      let isBossDead = false;
      let currentPhase = -1;
      let nextAttackTime = 2.1;

      let bossState = 'idle'; // idle | delayed_cleave | beast_roar | destined_death | crimson_flurry
      let animBank = 'idle';
      let animIdx = 0;
      let idleAnimAccum = 0;
      let executeThrottle = 0;
      let flashAmt = 0;
      let screenShake = 0;

      // Dynamic VFX & Projectile Lists
      const mimics = [];
      const domTelegraphs = [];
      const activeZones = [];     // Accurate shrinking polygon/dome/crescent danger zones
      const zoneFlashes = [];     // Crimson-black Destined Death detonation bursts
      const slashWires = [];      // Razor Destined Death criss-crossing slash threads
      const shockRings = [];      // Expanding roar & impact shockwave rings
      const glintSparks = [];     // Signature Elden Ring delayed-gratification golden-red dodge glint!
      const clawLanes = [];       // 5 Beast Clergyman earth-fissure ground warning lanes
      const curvePreviews = [];   // Curved sightlines for triple delayed crimson blade waves
      const embers = [];          // Ambient floating Destined Death crimson embers

      // Attack beat counters (100% frame-rate independent!)
      let cleaveBeat = 0;
      let roarBeat = 0;
      let deathBeat = 0;
      let flurryBeat = 0;
      let cleaveTargetPos = { x: vw * 0.5, y: vh * 0.72 };
      let deathDomePos = { x: vw * 0.5, y: vh * 0.60 };
      let flurryAimAngle = Math.PI * 0.5;

      const phases = [
        { time: 0, text: 'MALIKETH — THE BLACK BLADE', pattern: 'delayed_cleave', cooldown: 3.4 },
        { time: 20, text: 'O DEATH, BECOME MY BLADE ONCE MORE', pattern: 'beast_roar', cooldown: 3.5 },
        { time: 44, text: 'DESTINED DEATH UNLEASHED', pattern: 'crimson_flurry', cooldown: 3.3 },
        { time: 72, text: 'WITLESS TARNISHED — WHY COVET DESTINED DEATH?', pattern: 'destined_death', cooldown: 3.1 },
        { time: 94, text: 'FINAL RECKONING OF THE BLACK BLADE', pattern: 'delayed_cleave', cooldown: 2.8 }
      ];

      function getCurrentEntry() {
        const arr = bakedBanks[animBank];
        if (!arr || arr.length === 0) return bakedBanks.idle[0] || null;
        return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(animIdx)))];
      }

      function mapAnchor(nx, ny) {
        const fx = bossFacing === -1 ? (1 - nx) : nx;
        const x = bossX + (fx - 0.5) * layout.dispW;
        const y = bossY + (ny - 0.5) * layout.dispH;
        return {
          x: Math.max(24, Math.min(vw - 24, x)),
          y: Math.max(24, Math.min(vh - 24, y))
        };
      }

      function getBladeTipPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.bladeTip[0], e.bladeTip[1]) : { x: bossX - 110, y: bossY + 60 };
      }
      function getBladeHiltPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.bladeHilt[0], e.bladeHilt[1]) : { x: bossX - 90, y: bossY - 60 };
      }
      function getJawPos() {
        const e = getCurrentEntry();
        return e ? mapAnchor(e.jaw[0], e.jaw[1]) : { x: bossX - 40, y: bossY + 20 };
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
        glintSparks.push({ x, y, life: 18, maxLife: 18, maxR: (maxR || 78) * layout.arenaScale });
      }

      // Exact polygon builders for accurate dodgable telegraphs & point-in-polygon hitboxes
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

      function queueDangerZone(kind, pts, cx, cy, warnFrames, color, onDetonate, meta) {
        activeZones.push({
          kind,
          pts,
          cx,
          cy,
          warnFrames,
          maxWarn: warnFrames,
          color: color || '#ee2a34',
          glinted: false,
          onDetonate: onDetonate || null,
          meta: meta || null
        });
      }

      function detonateDangerZone(z) {
        zoneFlashes.push({ kind: z.kind, pts: z.pts, cx: z.cx, cy: z.cy, life: 20, maxLife: 20 });
        setFlash(0.75, z.cx, z.cy);
        screenShake = Math.max(screenShake, 12);
        shockRings.push({ x: z.cx, y: z.cy, r0: 18, r1: 185 * layout.arenaScale, life: 22, maxLife: 22, color: '#ee2a34' });

        // Populate the EXACT warned telegraph geometry densely & symmetrically with .matrix-image fracture sparks!
        const sparkSize = Math.round(60 * layout.arenaScale);
        if (z.kind === 'crescent' && z.meta) {
          const { ox, oy, rIn, rOut, aimAng, halfArc } = z.meta;
          const rings = [
            { r: rIn + (rOut - rIn) * 0.16, count: 11 },
            { r: rIn + (rOut - rIn) * 0.40, count: 14 },
            { r: rIn + (rOut - rIn) * 0.65, count: 17 },
            { r: rIn + (rOut - rIn) * 0.88, count: 20 }
          ];
          for (let ri = 0; ri < rings.length; ri++) {
            const ring = rings[ri];
            for (let k = 0; k < ring.count; k++) {
              const frac = ring.count > 1 ? k / (ring.count - 1) : 0.5;
              const a = aimAng - halfArc * 0.94 + frac * (halfArc * 1.88);
              const px = ox + Math.cos(a) * ring.r;
              const py = oy + Math.sin(a) * ring.r;
              spawnProjectile('death_spark', px, py, a, 0, {
                size: sparkSize,
                life: 16,
                spin: 0.16
              });
            }
          }
        } else if (z.kind === 'dome' && z.meta) {
          const { ox, oy, r } = z.meta;
          spawnProjectile('death_spark', ox, oy, 0, 0, { size: sparkSize, life: 16, spin: 0.16 });
          const rings = [
            { rad: r * 0.28, count: 8 },
            { rad: r * 0.56, count: 14 },
            { rad: r * 0.84, count: 20 }
          ];
          for (let ri = 0; ri < rings.length; ri++) {
            for (let k = 0; k < rings[ri].count; k++) {
              const a = (k / rings[ri].count) * Math.PI * 2;
              spawnProjectile(
                'death_spark',
                ox + Math.cos(a) * rings[ri].rad,
                oy + Math.sin(a) * rings[ri].rad,
                a,
                0,
                { size: sparkSize, life: 16, spin: 0.16 }
              );
            }
          }
        } else {
          let minX = vw, maxX = 0, minY = vh, maxY = 0;
          for (let i = 0; i < z.pts.length; i++) {
            if (z.pts[i].x < minX) minX = z.pts[i].x;
            if (z.pts[i].x > maxX) maxX = z.pts[i].x;
            if (z.pts[i].y < minY) minY = z.pts[i].y;
            if (z.pts[i].y > maxY) maxY = z.pts[i].y;
          }
          const stepPx = Math.max(54, Math.round(64 * layout.arenaScale));
          let spawned = 0;
          for (let y = minY + stepPx * 0.45; y <= maxY - stepPx * 0.35 && spawned < 18; y += stepPx) {
            for (let x = minX + stepPx * 0.45; x <= maxX - stepPx * 0.35 && spawned < 18; x += stepPx) {
              if (pointInPoly(x, y, z.pts)) {
                spawnProjectile('death_spark', x, y, Math.random() * Math.PI * 2, 0, {
                  size: sparkSize,
                  life: 16,
                  spin: 0.16
                });
                spawned++;
              }
            }
          }
        }
        if (typeof z.onDetonate === 'function') z.onDetonate(z);
      }

      function spawnProjectile(kind, ox, oy, angle, speed, opts) {
        if (isBossDead || mimics.length > 260) return null;
        const cfg = opts || {};
        const img = document.createElement('img');
        let src = spriteCache.deathShard;
        let size = Math.round(74 * layout.arenaScale);
        let life = 220;
        let spin = 0;

        if (kind === 'crimson_arc') {
          src = spriteCache.crimsonArc;
          size = Math.round(138 * layout.arenaScale);
          life = 175;
        } else if (kind === 'claw_spike') {
          src = spriteCache.clawSpike;
          size = Math.round(68 * layout.arenaScale);
          life = 190;
        } else if (kind === 'death_spark') {
          src = spriteCache.deathSpark;
          size = Math.round(54 * layout.arenaScale);
          life = 14;
          spin = 0.15;
        } else {
          src = spriteCache.deathShard;
          size = Math.round(64 * layout.arenaScale);
          life = 210;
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
          accel: cfg.accel || 1.0,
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
        for (let i = domTelegraphs.length - 1; i >= 0; i--) {
          if (domTelegraphs[i].el && domTelegraphs[i].el.isConnected) domTelegraphs[i].el.remove();
        }
        domTelegraphs.length = 0;
        activeZones.length = 0;
        zoneFlashes.length = 0;
        slashWires.length = 0;
        shockRings.length = 0;
        glintSparks.length = 0;
        clawLanes.length = 0;
        curvePreviews.length = 0;
        cleaveBeat = 0;
        roarBeat = 0;
        deathBeat = 0;
        flurryBeat = 0;
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearDynamicEntities();
        executeThrottle = 0;
        const pp = getPlayerPos();
        bossFacing = pp.x > bossX + 35 ? -1 : 1;

        if (pat === 'delayed_cleave') {
          bossState = 'delayed_cleave';
          animBank = 'bladeCleave';
          animIdx = 0;
          cleaveBeat = 0;
          cleaveTargetPos = { x: pp.x, y: pp.y };
          if (narrEl) { narrEl.innerText = 'BLACK BLADE: DELAYED CLEAVE'; narrEl.dataset.tone = 'danger'; }
        } else if (pat === 'beast_roar') {
          bossState = 'beast_roar';
          animBank = 'roar';
          animIdx = 0;
          roarBeat = 0;
          if (narrEl) { narrEl.innerText = 'BEAST CLERGYMAN: GROWLING ROAR'; narrEl.dataset.tone = 'gold'; }
        } else if (pat === 'destined_death') {
          bossState = 'destined_death';
          animBank = 'destinedDeath';
          animIdx = 0;
          deathBeat = 0;
          deathDomePos = {
            x: Math.max(vw * 0.24, Math.min(vw * 0.76, pp.x)),
            y: Math.max(vh * 0.34, Math.min(vh * 0.74, pp.y))
          };
          if (narrEl) { narrEl.innerText = 'DESTINED DEATH: SPHERE OF SLASHES'; narrEl.dataset.tone = 'danger'; }
        } else if (pat === 'crimson_flurry') {
          bossState = 'crimson_flurry';
          animBank = 'bladeWaves';
          animIdx = 0;
          flurryBeat = 0;
          flurryAimAngle = Math.atan2(pp.y - bossY, pp.x - bossX);
          if (narrEl) { narrEl.innerText = 'BLACK BLADE: TRIPLE DELAYED ARCS'; narrEl.dataset.tone = 'danger'; }
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearDynamicEntities();
        canvas.style.opacity = '0.24';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.innerText = 'WITLESS TARNISHED... THE BLACK BLADE FALLS';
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
        nextAttackTime = 2.1;
        bossX = layout.homeX;
        bossY = layout.homeY;
        bossFacing = 1;
        clearDynamicEntities();
        canvas.style.opacity = '1';
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        if (progBar) progBar.style.width = '0%';
        if (narrEl) {
          narrEl.innerText = DATA.meta.title || 'MALIKETH — THE BLACK BLADE';
          delete narrEl.dataset.tone;
        }
        window.WPBossTime.reset();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function tracePoly(c, pts) {
        if (!pts || pts.length < 3) return;
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
        c.closePath();
      }

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // Ambient Destined Death embers rising from the swinging blade tip
        if (!isBossDead && Math.random() < 0.34 * step) {
          const tip = getBladeTipPos();
          embers.push({
            x: tip.x + (Math.random() - 0.5) * 30,
            y: tip.y + (Math.random() - 0.5) * 24,
            vx: (Math.random() - 0.5) * 1.1,
            vy: -0.9 - Math.random() * 1.5,
            life: 32 + Math.random() * 24,
            maxLife: 56,
            gold: Math.random() < 0.25
          });
        }
        for (let i = embers.length - 1; i >= 0; i--) {
          const em = embers[i];
          em.x += em.vx * step;
          em.y += em.vy * step;
          em.life -= step;
          const a = Math.max(0, em.life / em.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.85;
          fxCtx.fillStyle = em.gold ? '#f5da92' : '#ee2a34';
          fxCtx.beginPath();
          fxCtx.arc(em.x, em.y, (1.8 + a * 2.2) * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (em.life <= 0) embers.splice(i, 1);
        }

        // 1. Locked Exact-Trajectory Fissure & Radial Ray Telegraphs (clawLanes)
        // Exact fixed outer corridor width + speed-matched travelling chevrons + exact onFire release!
        for (let i = clawLanes.length - 1; i >= 0; i--) {
          const ln = clawLanes[i];
          ln.life -= step;
          ln.elapsed = (ln.elapsed || 0) + step;
          const prog = 1 - Math.max(0, ln.life / ln.maxLife);
          const nearFire = prog > 0.74;
          const len = Math.max(vw, vh) * 1.15;
          const cosA = Math.cos(ln.angle);
          const sinA = Math.sin(ln.angle);
          const ex = ln.x0 + cosA * len;
          const ey = ln.y0 + sinA * len;
          const perpX = -sinA * ln.halfW;
          const perpY = cosA * ln.halfW;

          fxCtx.save();
          // Exact outer hitbox corridor fill
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + perpX, ln.y0 + perpY);
          fxCtx.lineTo(ex + perpX, ey + perpY);
          fxCtx.lineTo(ex - perpX, ey - perpY);
          fxCtx.lineTo(ln.x0 - perpX, ln.y0 - perpY);
          fxCtx.closePath();
          fxCtx.fillStyle = nearFire
            ? 'rgba(245, 218, 146, ' + (0.16 + (prog - 0.74) * 0.52).toFixed(3) + ')'
            : 'rgba(238, 42, 52, ' + (0.07 + prog * 0.14).toFixed(3) + ')';
          fxCtx.fill();

          // Exact fixed outer boundary rails
          fxCtx.strokeStyle = nearFire ? '#f5da92' : 'rgba(238, 42, 52, 0.80)';
          fxCtx.lineWidth = nearFire ? 2.4 : 1.5;
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + perpX, ln.y0 + perpY);
          fxCtx.lineTo(ex + perpX, ey + perpY);
          fxCtx.moveTo(ln.x0 - perpX, ln.y0 - perpY);
          fxCtx.lineTo(ex - perpX, ey - perpY);
          fxCtx.stroke();

          // Converging inner timing rails showing exact launch instant
          const innerScale = Math.max(0.03, 1 - prog);
          const ipx = perpX * innerScale;
          const ipy = perpY * innerScale;
          fxCtx.strokeStyle = nearFire ? '#ffffff' : '#ff8468';
          fxCtx.lineWidth = 1.6;
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + ipx, ln.y0 + ipy);
          fxCtx.lineTo(ex + ipx, ey + ipy);
          fxCtx.moveTo(ln.x0 - ipx, ln.y0 - ipy);
          fxCtx.lineTo(ex - ipx, ey - ipy);
          fxCtx.stroke();

          // Speed-matched travelling chevrons (exact projectile speed px/frame!)
          const pxPerStep = (ln.speed || 11) * layout.arenaScale;
          const spacing = 108;
          const offset = (ln.elapsed * pxPerStep) % spacing;
          fxCtx.strokeStyle = nearFire ? '#ffffff' : '#f5da92';
          fxCtx.lineWidth = 2.0;
          for (let d = offset; d < len * 0.72; d += spacing) {
            const cx = ln.x0 + cosA * d;
            const cy = ln.y0 + sinA * d;
            fxCtx.beginPath();
            fxCtx.moveTo(cx - cosA * 12 + perpX * 0.55, cy - sinA * 12 + perpY * 0.55);
            fxCtx.lineTo(cx, cy);
            fxCtx.lineTo(cx - cosA * 12 - perpX * 0.55, cy - sinA * 12 - perpY * 0.55);
            fxCtx.stroke();
          }

          // Locked origin anchor dot
          fxCtx.fillStyle = nearFire ? '#ffffff' : '#f5da92';
          fxCtx.beginPath();
          fxCtx.arc(ln.x0, ln.y0, 4.5 * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();

          if (ln.life <= 0) {
            if (typeof ln.onFire === 'function') ln.onFire(ln);
            clawLanes.splice(i, 1);
          }
        }

        // 2. Locked Exact-Width / Exact-Speed Crimson Blade-Arc Corridors (curvePreviews)
        for (let i = curvePreviews.length - 1; i >= 0; i--) {
          const cv = curvePreviews[i];
          cv.life -= step;
          cv.elapsed = (cv.elapsed || 0) + step;
          const prog = 1 - Math.max(0, cv.life / cv.maxLife);
          const near = prog > 0.74;
          const len = Math.max(vw, vh) * 1.15;
          const cosA = Math.cos(cv.angle);
          const sinA = Math.sin(cv.angle);
          const ex = cv.x0 + cosA * len;
          const ey = cv.y0 + sinA * len;
          // FIXED exact outer half-width matching the exact crescent projectile hitbox!
          const px = -sinA * cv.halfW;
          const py = cosA * cv.halfW;

          fxCtx.save();
          // Soft crimson corridor fill showing exact sweep width
          fxCtx.beginPath();
          fxCtx.moveTo(cv.x0 + px, cv.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.lineTo(cv.x0 - px, cv.y0 - py);
          fxCtx.closePath();
          fxCtx.fillStyle = near
            ? 'rgba(255, 132, 104, ' + (0.16 + (prog - 0.74) * 0.55).toFixed(3) + ')'
            : 'rgba(176, 21, 34, ' + (0.07 + prog * 0.14).toFixed(3) + ')';
          fxCtx.fill();

          // Exact fixed outer rails
          fxCtx.strokeStyle = near ? '#f5da92' : '#ee2a34';
          fxCtx.lineWidth = near ? 3.2 : 2.1;
          fxCtx.setLineDash(near ? [] : [14, 9]);
          fxCtx.beginPath();
          fxCtx.moveTo(cv.x0 + px, cv.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.moveTo(cv.x0 - px, cv.y0 - py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.stroke();
          fxCtx.setLineDash([]);

          // Converging inner timing rails closing onto centerline at exact launch frame
          const innerScale = Math.max(0.03, 1 - prog);
          const ipx = px * innerScale;
          const ipy = py * innerScale;
          fxCtx.strokeStyle = near ? '#ffffff' : '#ff9c78';
          fxCtx.lineWidth = 1.8;
          fxCtx.beginPath();
          fxCtx.moveTo(cv.x0 + ipx, cv.y0 + ipy);
          fxCtx.lineTo(ex + ipx, ey + ipy);
          fxCtx.moveTo(cv.x0 - ipx, cv.y0 - ipy);
          fxCtx.lineTo(ex - ipx, ey - ipy);
          fxCtx.stroke();

          // Speed-matched curved blade chevrons moving at EXACT projectile velocity!
          const pxPerStep = (cv.speed || 14.5) * layout.arenaScale;
          const spacing = 128;
          const offset = (cv.elapsed * pxPerStep) % spacing;
          fxCtx.strokeStyle = near ? '#ffffff' : '#f5da92';
          fxCtx.lineWidth = 2.4;
          for (let d = offset; d < len * 0.72; d += spacing) {
            const cx = cv.x0 + cosA * d;
            const cy = cv.y0 + sinA * d;
            fxCtx.beginPath();
            fxCtx.moveTo(cx - cosA * 18 + px * 0.62, cy - sinA * 18 + py * 0.62);
            fxCtx.quadraticCurveTo(cx + cosA * 8, cy + sinA * 8, cx - cosA * 18 - px * 0.62, cy - sinA * 18 - py * 0.62);
            fxCtx.stroke();
          }

          // Locked origin anchor ring
          fxCtx.strokeStyle = near ? '#ffffff' : '#f5da92';
          fxCtx.lineWidth = 2.2;
          fxCtx.beginPath();
          fxCtx.arc(cv.x0, cv.y0, 7 * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();

          if (cv.life <= 0) {
            if (typeof cv.onFire === 'function') cv.onFire(cv);
            curvePreviews.splice(i, 1);
          }
        }

        // 3. ACCURATE SHRINKING-CONTOUR DANGER ZONES (Crescent Cleaves & Destined Death Sphere!)
        for (let i = activeZones.length - 1; i >= 0; i--) {
          const z = activeZones[i];
          z.warnFrames -= step;
          const prog = 1 - Math.max(0, z.warnFrames / z.maxWarn);
          const nearSnap = prog > 0.78;
          if (nearSnap && !z.glinted) {
            z.glinted = true;
            const tip = getBladeTipPos();
            spawnGlint(tip.x, tip.y, 92);
          }

          fxCtx.save();
          tracePoly(fxCtx, z.pts);
          fxCtx.fillStyle = nearSnap
            ? 'rgba(255, 132, 104, ' + (0.24 + (prog - 0.78) * 0.95).toFixed(3) + ')'
            : 'rgba(176, 21, 34, ' + (0.08 + prog * 0.20).toFixed(3) + ')';
          fxCtx.fill();

          // Clipped diagonal Destined Death crimson hatch inside danger shape
          fxCtx.save();
          tracePoly(fxCtx, z.pts);
          fxCtx.clip();
          fxCtx.strokeStyle = nearSnap ? 'rgba(245, 218, 146, 0.36)' : 'rgba(238, 42, 52, 0.24)';
          fxCtx.lineWidth = 1.3;
          for (let h = -vh; h < vw + vh; h += 20) {
            fxCtx.beginPath();
            fxCtx.moveTo(h, 0);
            fxCtx.lineTo(h - vh * 0.65, vh);
            fxCtx.stroke();
          }
          fxCtx.restore();

          // Accurate outer perimeter contour
          tracePoly(fxCtx, z.pts);
          fxCtx.strokeStyle = nearSnap ? '#f5da92' : z.color;
          fxCtx.lineWidth = nearSnap ? 3.5 : 2.3;
          fxCtx.setLineDash(nearSnap ? [] : [12, 8]);
          fxCtx.stroke();
          fxCtx.setLineDash([]);

          // Shrinking inner contour timing ring (shows exact delayed-gratification release moment!)
          const innerScale = Math.max(0.05, 1 - prog);
          fxCtx.beginPath();
          for (let k = 0; k < z.pts.length; k++) {
            const px = z.cx + (z.pts[k].x - z.cx) * innerScale;
            const py = z.cy + (z.pts[k].y - z.cy) * innerScale;
            if (k === 0) fxCtx.moveTo(px, py);
            else fxCtx.lineTo(px, py);
          }
          fxCtx.closePath();
          fxCtx.strokeStyle = nearSnap ? '#ffffff' : '#ff8468';
          fxCtx.lineWidth = 2.0;
          fxCtx.stroke();
          fxCtx.restore();

          if (z.warnFrames <= 0) {
            detonateDangerZone(z);
            activeZones.splice(i, 1);
          }
        }

        // 4. Detonated Crimson-Black Destined Death Zone Flashes
        for (let i = zoneFlashes.length - 1; i >= 0; i--) {
          const zf = zoneFlashes[i];
          zf.life -= step;
          const a = Math.max(0, zf.life / zf.maxLife);
          fxCtx.save();
          tracePoly(fxCtx, zf.pts);
          fxCtx.fillStyle = zf.kind === 'dome'
            ? 'rgba(22, 4, 8, ' + (a * 0.85).toFixed(3) + ')'
            : 'rgba(238, 42, 52, ' + (a * 0.72).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = '#ff9c78';
          fxCtx.lineWidth = (2.5 + a * 6.5) * layout.arenaScale;
          fxCtx.stroke();
          fxCtx.restore();
          if (zf.life <= 0) zoneFlashes.splice(i, 1);
        }

        // 5. Destined Death Criss-Crossing Crimson-Black Slash Wires
        for (let i = slashWires.length - 1; i >= 0; i--) {
          const w = slashWires[i];
          w.life -= step;
          const a = Math.max(0, w.life / w.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a;
          fxCtx.strokeStyle = '#ee2a34';
          fxCtx.lineWidth = (w.width || 8) * a * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.moveTo(w.x0, w.y0);
          fxCtx.lineTo(w.x1, w.y1);
          fxCtx.stroke();
          fxCtx.strokeStyle = '#180408';
          fxCtx.lineWidth = Math.max(1.2, (w.width || 8) * 0.42 * a * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.moveTo(w.x0, w.y0);
          fxCtx.lineTo(w.x1, w.y1);
          fxCtx.stroke();
          fxCtx.strokeStyle = '#f5da92';
          fxCtx.lineWidth = 1.4 * a;
          fxCtx.beginPath();
          fxCtx.moveTo(w.x0, w.y0);
          fxCtx.lineTo(w.x1, w.y1);
          fxCtx.stroke();
          fxCtx.restore();
          if (w.life <= 0) slashWires.splice(i, 1);
        }

        // 6. Expanding Roar & Impact Shockwave Rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const s = shockRings[i];
          s.life -= step;
          const prog = 1 - Math.max(0, s.life / s.maxLife);
          const rad = s.r0 + (s.r1 - s.r0) * prog;
          fxCtx.save();
          fxCtx.globalAlpha = (1 - prog) * 0.90;
          fxCtx.strokeStyle = s.color || '#ee2a34';
          fxCtx.lineWidth = Math.max(1.5, (1 - prog) * 6.5);
          fxCtx.beginPath();
          fxCtx.arc(s.x, s.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (s.life <= 0) shockRings.splice(i, 1);
        }

        // 7. Signature Delayed-Gratification Golden-Crimson Parry/Dodge Glint Spark!
        for (let i = glintSparks.length - 1; i >= 0; i--) {
          const gl = glintSparks[i];
          gl.life -= step;
          const prog = 1 - Math.max(0, gl.life / gl.maxLife);
          const flare = Math.sin(prog * Math.PI);
          const r = gl.maxR * flare;
          fxCtx.save();
          fxCtx.translate(gl.x, gl.y);
          fxCtx.globalAlpha = flare;
          fxCtx.strokeStyle = '#f5da92';
          fxCtx.lineWidth = 3.2;
          fxCtx.beginPath();
          fxCtx.moveTo(-r, 0); fxCtx.lineTo(r, 0);
          fxCtx.moveTo(0, -r * 0.72); fxCtx.lineTo(0, r * 0.72);
          fxCtx.stroke();
          fxCtx.fillStyle = '#ffffff';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, 8 * flare, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (gl.life <= 0) glintSparks.splice(i, 1);
        }

        // 8. Tapered Projectile Energy Contrails
        fxCtx.save();
        fxCtx.lineCap = 'round';
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (!m.trail || m.trail.length < 2) continue;
          const len = m.trail.length;
          const isArc = m.kind === 'crimson_arc';
          const baseW = (isArc ? 11 : 5) * layout.arenaScale;
          for (let k = 1; k < len; k++) {
            const t = k / (len - 1);
            fxCtx.strokeStyle = isArc
              ? 'rgba(238, 42, 52, ' + (t * t * 0.58).toFixed(3) + ')'
              : 'rgba(245, 218, 146, ' + (t * t * 0.48).toFixed(3) + ')';
            fxCtx.lineWidth = Math.max(1.0, baseW * t);
            fxCtx.beginPath();
            fxCtx.moveTo(m.trail[k - 1].x, m.trail[k - 1].y);
            fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
            fxCtx.stroke();
          }
        }
        fxCtx.restore();
      }

      function drawBoss(wpNow) {
        requestAnimationFrame(drawBoss);
        const t = window.WPBossTime.tick(wpNow);
        if (t.paused || !canvas.isConnected) return;
        const step = t.step;
        const dt = t.dt;

        const g = window.game;
        const isShattered = canvas.classList.contains('ws-shattered');

        if (typeof g !== 'undefined' && g && typeof g === 'object') {
          const isActive = g.active === true;
          const hostHpRatio = readHostBossHpRatio(g);
          const timeElapsed = Math.max(0, Number(g.time || 0) || 0);
          const isFreshRetry =
            !isShattered &&
            timeElapsed < 0.5 &&
            (hostHpRatio === null || hostHpRatio > 0.995) &&
            (isBossDead || !prePhaseActive || gameTime > 1);

          if (!isActive) {
            if (lastGameActive || isBossDead || !prePhaseActive || gameTime > 0) {
              lastGameActive = false;
              resetEncounter();
            }
            return;
          }
          if (!lastGameActive || isFreshRetry) {
            if (isBossDead || !prePhaseActive || gameTime > 0 || isShattered) resetEncounter();
            lastGameActive = true;
          }
          if ((hostHpRatio !== null && hostHpRatio <= 0) || canvas.classList.contains('ws-shattered')) {
            cleanseAndHalt();
            return;
          }
          if (prePhaseActive && (timeElapsed > 0.5 || (hostHpRatio !== null && hostHpRatio < 0.999))) {
            prePhaseActive = false;
            timelineStarted = true;
          }
          if (timelineStarted) {
            const hpTime = hostHpRatio !== null ? (1 - hostHpRatio) * TOTAL_DURATION : 0;
            gameTime = Math.max(gameTime, timeElapsed, hpTime);
          }
        } else {
          standaloneTime += dt;
          if (prePhaseActive && standaloneTime > 0.5) {
            prePhaseActive = false;
            timelineStarted = true;
          }
          if (timelineStarted && !isBossDead) {
            gameTime = standaloneTime;
          }
        }

        if (progBar && !isBossDead) {
          progBar.style.width = Math.min(100, (gameTime / TOTAL_DURATION) * 100).toFixed(2) + '%';
        }

        const pp = getPlayerPos();

        // Update Boss Combat State Machine (100% Frame-Rate Independent!)
        if (!isBossDead) {
          if (bossState === 'idle') {
            animBank = 'idle';
            // Running / Prowling Quadruped Idle: Maliketh stalks smoothly across the arena!
            prowlPhase += dt * 1.45;
            idleAnimAccum += dt * 14.5;
            animIdx = Math.floor(idleAnimAccum) % bakedBanks.idle.length;
            const prowlSpanX = Math.min(150, vw * 0.13);
            const targetX = layout.homeX + Math.sin(prowlPhase) * prowlSpanX;
            const targetY = layout.homeY + Math.sin(prowlPhase * 2) * 16 * layout.arenaScale;
            bossX += (targetX - bossX) * Math.min(1, 0.09 * step);
            bossY += (targetY - bossY) * Math.min(1, 0.09 * step);
            // Face direction of predatory run
            bossFacing = Math.cos(prowlPhase) < 0 ? 1 : -1;
          } else if (bossState === 'delayed_cleave') {
            // ATTACK 1: SUPER-RIGGED DELAYED GRATIFICATION GIANT BLADE CLEAVE!
            // 100% EXACT TELEGRAPH-TO-ATTACK PARITY:
            //   Beat 1: Exact locked Instant Crescent Cleave (detonates strictly inside the warned crescent on the exact snap frame!)
            //   Beat 2: Exact locked Follow-Up Crimson Blade-Arc Corridor (fires strictly from locked origin/angle/width/speed!)
            animBank = 'bladeCleave';
            executeThrottle += step;
            const totalF = 112;
            const fNorm = Math.min(0.999, executeThrottle / totalF);
            animIdx = Math.floor(fNorm * bakedBanks.bladeCleave.length);

            // Beat 1 (t >= 2): Lock exact crescent geometry & detonate at exact blade-snap frame (t = 64 -> phase 0.57)!
            if (cleaveBeat === 0 && executeThrottle >= 2) {
              cleaveBeat = 1;
              const lockX = bossX;
              const lockY = bossY + 12;
              const aimAng = Math.atan2(pp.y - lockY, pp.x - lockX);
              const rOut = Math.min(vw, vh) * 0.44;
              const rIn = Math.min(vw, vh) * 0.14;
              const halfArc = Math.PI * 0.42;
              const poly = buildCrescentPoly(lockX, lockY, rOut, rIn, aimAng, halfArc);
              queueDangerZone(
                'crescent',
                poly,
                lockX + Math.cos(aimAng) * ((rOut + rIn) * 0.5),
                lockY + Math.sin(aimAng) * ((rOut + rIn) * 0.5),
                62,
                '#ee2a34',
                () => {
                  // Instant detonation strictly inside the exact locked crescent polygon!
                  for (let k = 0; k < 7; k++) {
                    const a = aimAng - halfArc * 0.90 + (k / 6) * (halfArc * 1.80);
                    slashWires.push({
                      x0: lockX + Math.cos(a) * rIn,
                      y0: lockY + Math.sin(a) * rIn,
                      x1: lockX + Math.cos(a) * rOut,
                      y1: lockY + Math.sin(a) * rOut,
                      life: 22, maxLife: 22, width: 9
                    });
                  }
                },
                { ox: lockX, oy: lockY, rIn, rOut, aimAng, halfArc }
              );
            }

            // Beat 2 (t >= 80): Locked reverse-sweep corridor -> fires exact crimson_arc on exact corridor completion!
            if (cleaveBeat === 1 && executeThrottle >= 80) {
              cleaveBeat = 2;
              const origin = getChestPos();
              const aim2 = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const arcSize = Math.round(138 * layout.arenaScale);
              const halfW = arcSize * 0.42;
              const spd = 15.0;
              spawnGlint(origin.x, origin.y, 78);
              curvePreviews.push({
                x0: origin.x,
                y0: origin.y,
                angle: aim2,
                halfW,
                speed: spd,
                life: 24,
                maxLife: 24,
                onFire: (cv) => {
                  spawnProjectile('crimson_arc', cv.x0, cv.y0, cv.angle, cv.speed, {
                    size: arcSize,
                    trail: true,
                    life: 165
                  });
                  screenShake = Math.max(screenShake, 9);
                  setFlash(0.55, cv.x0, cv.y0);
                }
              });
            }

            if (executeThrottle >= 120) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'beast_roar') {
            // ATTACK 2: BEAST CLERGYMAN GROWLING ROAR + TWO EXACT TELEGRAPHED 5-CLAW FISSURE WAVES!
            animBank = 'roar';
            executeThrottle += step;
            const totalF = 114;
            animIdx = Math.min(bakedBanks.roar.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.roar.length));

            // Wave 1 (t >= 4, warns 30f -> fires at exact t = 34 along exact locked 5 lanes!)
            if (roarBeat === 0 && executeThrottle >= 4) {
              roarBeat = 1;
              const jaw = getJawPos();
              const baseAng = Math.atan2(pp.y - jaw.y, pp.x - jaw.x);
              const spikeSize = Math.round(68 * layout.arenaScale);
              const halfW = spikeSize * 0.29;
              const spd = 11.4;
              shockRings.push({ x: jaw.x, y: jaw.y, r0: 12, r1: 120 * layout.arenaScale, life: 24, maxLife: 24, color: '#f5da92' });
              for (let k = -2; k <= 2; k++) {
                const isCenter = k === 0;
                clawLanes.push({
                  x0: jaw.x,
                  y0: jaw.y,
                  angle: baseAng + k * 0.28,
                  halfW,
                  speed: spd,
                  life: 30,
                  maxLife: 30,
                  onFire: (ln) => {
                    spawnProjectile('claw_spike', ln.x0, ln.y0, ln.angle, ln.speed, {
                      size: spikeSize,
                      trail: true,
                      life: 185
                    });
                    if (isCenter) {
                      screenShake = Math.max(screenShake, 11);
                      setFlash(0.55, ln.x0, ln.y0);
                      shockRings.push({ x: ln.x0, y: ln.y0, r0: 18, r1: 270 * layout.arenaScale, life: 26, maxLife: 26, color: '#ee2a34' });
                    }
                  }
                });
              }
            }

            // Wave 2 (t >= 42, warns 26f -> fires staggered wave at exact t = 68 along exact locked 5 lanes!)
            if (roarBeat === 1 && executeThrottle >= 42) {
              roarBeat = 2;
              const jaw = getJawPos();
              const baseAng = Math.atan2(pp.y - jaw.y, pp.x - jaw.x) + 0.14;
              const spikeSize = Math.round(68 * layout.arenaScale);
              const halfW = spikeSize * 0.29;
              const spd = 12.6;
              for (let k = -2; k <= 2; k++) {
                const isCenter = k === 0;
                clawLanes.push({
                  x0: jaw.x,
                  y0: jaw.y,
                  angle: baseAng + k * 0.28,
                  halfW,
                  speed: spd,
                  life: 26,
                  maxLife: 26,
                  onFire: (ln) => {
                    spawnProjectile('claw_spike', ln.x0, ln.y0, ln.angle, ln.speed, {
                      size: spikeSize,
                      trail: true,
                      life: 185
                    });
                    if (isCenter) {
                      screenShake = Math.max(screenShake, 12);
                      setFlash(0.55, ln.x0, ln.y0);
                      shockRings.push({ x: ln.x0, y: ln.y0, r0: 18, r1: 320 * layout.arenaScale, life: 26, maxLife: 26, color: '#f5da92' });
                    }
                  }
                });
              }
            }

            if (executeThrottle >= 112) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'destined_death') {
            // ATTACK 3: AERIAL LEAP -> DELAYED POISE -> EXACT SPHERE OF DESTINED DEATH -> 8 TELEGRAPHED RADIAL RAYS!
            animBank = 'destinedDeath';
            executeThrottle += step;
            const totalF = 128;
            animIdx = Math.min(bakedBanks.destinedDeath.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.destinedDeath.length));

            // Rise smoothly into the air during delayed aerial poise, then plunge!
            if (executeThrottle >= 20 && executeThrottle < 70) {
              const targetY = Math.max(vh * 0.26, layout.homeY - 82 * layout.arenaScale);
              bossY += (targetY - bossY) * Math.min(1, 0.12 * step);
              bossX += (deathDomePos.x - bossX) * Math.min(1, 0.05 * step);
            } else if (executeThrottle >= 70 && executeThrottle < 96) {
              bossY += (layout.homeY + 14 - bossY) * Math.min(1, 0.28 * step);
            }

            // Stage 1 (t >= 16, warns 58f -> detonates at exact t = 74 plunge impact!)
            if (deathBeat === 0 && executeThrottle >= 16) {
              deathBeat = 1;
              deathDomePos = {
                x: Math.max(vw * 0.24, Math.min(vw * 0.76, pp.x)),
                y: Math.max(vh * 0.36, Math.min(vh * 0.74, pp.y))
              };
              const domeR = Math.min(vw, vh) * 0.25;
              const poly = buildCirclePoly(deathDomePos.x, deathDomePos.y, domeR, 28);
              queueDangerZone('dome', poly, deathDomePos.x, deathDomePos.y, 58, '#ee2a34', (z) => {
                // Instant dome slash whirlwind strictly inside the warned circle!
                for (let k = 0; k < 18; k++) {
                  const a1 = Math.random() * Math.PI * 2;
                  const a2 = a1 + Math.PI * (0.65 + Math.random() * 0.7);
                  slashWires.push({
                    x0: z.cx + Math.cos(a1) * domeR,
                    y0: z.cy + Math.sin(a1) * domeR,
                    x1: z.cx + Math.cos(a2) * domeR,
                    y1: z.cy + Math.sin(a2) * domeR,
                    life: 36, maxLife: 36, width: 7.5
                  });
                }
                // Stage 2: Queue 8 EXACT telegraphed radial fracture rays from dome center!
                const shardSize = Math.round(64 * layout.arenaScale);
                const halfW = shardSize * 0.28;
                const spd = 11.0;
                for (let k = 0; k < 8; k++) {
                  const a = (k / 8) * Math.PI * 2;
                  clawLanes.push({
                    x0: z.cx,
                    y0: z.cy,
                    angle: a,
                    halfW,
                    speed: spd,
                    life: 24,
                    maxLife: 24,
                    onFire: (ln) => {
                      spawnProjectile('death_spark', ln.x0, ln.y0, ln.angle, 0, { size: Math.round(44 * layout.arenaScale), life: 10, spin: 0.2 });
                      spawnProjectile('death_shard', ln.x0, ln.y0, ln.angle, ln.speed, {
                        size: shardSize,
                        trail: true,
                        life: 190
                      });
                    }
                  });
                }
              }, { ox: deathDomePos.x, oy: deathDomePos.y, r: domeR });
            }

            if (executeThrottle >= 132) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }
          } else if (bossState === 'crimson_flurry') {
            // ATTACK 4: TRIPLE DELAYED CRIMSON BLADE-ARCS — 100% LOCKED ORIGIN, ANGLE, WIDTH, SPEED & TIMING!
            animBank = 'bladeWaves';
            executeThrottle += step;
            const totalF = 128;
            animIdx = Math.min(bakedBanks.bladeWaves.length - 1, Math.floor((executeThrottle / totalF) * bakedBanks.bladeWaves.length));

            const queueLockedArc = (ox, oy, angle, arcSize, spd, warnF, isPrimary) => {
              curvePreviews.push({
                x0: ox,
                y0: oy,
                angle,
                halfW: arcSize * 0.42,
                speed: spd,
                life: warnF,
                maxLife: warnF,
                onFire: (cv) => {
                  spawnProjectile('crimson_arc', cv.x0, cv.y0, cv.angle, cv.speed, {
                    size: arcSize,
                    trail: true,
                    life: 170
                  });
                  if (isPrimary) {
                    screenShake = Math.max(screenShake, 10);
                    setFlash(0.60, cv.x0, cv.y0);
                  }
                }
              });
            };

            // Slash 1 (t = 4, warns 28f -> fires at exact t = 32 synced with Slash 1 snap!)
            if (flurryBeat === 0 && executeThrottle >= 4) {
              flurryBeat = 1;
              const origin = getChestPos();
              flurryAimAngle = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const arcSize = Math.round(138 * layout.arenaScale);
              spawnGlint(origin.x, origin.y, 82);
              queueLockedArc(origin.x, origin.y, flurryAimAngle, arcSize, 14.5, 28, true);
            }
            // Slash 2 (t = 44, warns 28f -> fires at exact t = 72 synced with Rising Uppercut!)
            if (flurryBeat === 1 && executeThrottle >= 44) {
              flurryBeat = 2;
              const origin = getChestPos();
              flurryAimAngle = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const arcSize = Math.round(138 * layout.arenaScale);
              spawnGlint(origin.x, origin.y, 82);
              queueLockedArc(origin.x, origin.y, flurryAimAngle, arcSize, 15.2, 28, true);
            }
            // Slash 3 Finisher (t = 82, warns 26f -> fires 3 exact telegraphed diverging blade-arcs at exact t = 108!)
            if (flurryBeat === 2 && executeThrottle >= 82) {
              flurryBeat = 3;
              const origin = getChestPos();
              flurryAimAngle = Math.atan2(pp.y - origin.y, pp.x - origin.x);
              const bigSize = Math.round(162 * layout.arenaScale);
              const wingSize = Math.round(118 * layout.arenaScale);
              spawnGlint(origin.x, origin.y, 96);
              queueLockedArc(origin.x, origin.y, flurryAimAngle, bigSize, 16.0, 26, true);
              queueLockedArc(origin.x, origin.y, flurryAimAngle - 0.34, wingSize, 13.5, 26, false);
              queueLockedArc(origin.x, origin.y, flurryAimAngle + 0.34, wingSize, 13.5, 26, false);
            }
            if (executeThrottle >= 132) {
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
            const cycle = ['delayed_cleave', 'beast_roar', 'crimson_flurry', 'destined_death'];
            const nextPat = cycle[Math.floor(gameTime / 5) % cycle.length];
            triggerPattern(nextPat);
            nextAttackTime = gameTime + activePhase.cooldown + 2.6;
          }
        }

        // Render Current Rigged Maliketh ASCII Frame (with crisp horizontal facing flip & screen-punch!)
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
        canvas.style.left = (bossX + sx).toFixed(1) + 'px';
        canvas.style.top = (bossY + sy).toFixed(1) + 'px';

        if (flashAmt > 0.005) {
          flashAmt *= Math.pow(0.86, step);
          document.documentElement.style.setProperty('--flash', flashAmt.toFixed(3));
        } else {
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
            if (m.trail.length > 10) m.trail.shift();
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
        else if (msg.cmd === 'DELAYED_CLEAVE') { if (isBossDead) resetEncounter(); triggerPattern('delayed_cleave'); }
        else if (msg.cmd === 'BEAST_ROAR') { if (isBossDead) resetEncounter(); triggerPattern('beast_roar'); }
        else if (msg.cmd === 'DESTINED_DEATH') { if (isBossDead) resetEncounter(); triggerPattern('destined_death'); }
        else if (msg.cmd === 'CRIMSON_FLURRY') { if (isBossDead) resetEncounter(); triggerPattern('crimson_flurry'); }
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
            clawLaneCount: clawLanes.length,
            curvePreviewCount: curvePreviews.length,
            slashWireCount: slashWires.length,
            shockRingCount: shockRings.length,
            frameCounts: {
              idle: bakedBanks.idle.length,
              roar: bakedBanks.roar.length,
              bladeCleave: bakedBanks.bladeCleave.length,
              destinedDeath: bakedBanks.destinedDeath.length,
              bladeWaves: bakedBanks.bladeWaves.length
            },
            bladeTipPos: getBladeTipPos(),
            jawPos: getJawPos(),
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
          setTimeout(bakeChunk, 0);
        }
      }
      bakeChunk();
    })();
  </script>
</body>
</html>`;
}
