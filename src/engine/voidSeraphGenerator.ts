import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';
import { SOURCE_CHAR_DENSITY } from './parser';

export interface DecodedRgbImage {
  width: number;
  height: number;
  /** Packed RGB Uint8Array (3 bytes per pixel) */
  rgb: Uint8Array;
}

export interface SeraphSourceAsset {
  width: number;
  height: number;
  /** Normalized luminance [0..1] per pixel */
  lum: Float32Array;
  /** Electric-violet chroma strength [0..1] per pixel */
  violet: Float32Array;
  /** Sobel edge magnitude [0..1] per pixel */
  edgeMag: Float32Array;
  /** Sobel edge normal angle (radians) per pixel */
  edgeAng: Float32Array;
  /** Anatomical bone part ID (0 = empty, 1..9 = rigged body parts) */
  partMask: Uint8Array;
  /** Soft edge feather alpha [0..1] for background ink-curtain so no hard rectangle appears */
  feather: Float32Array;
}

export interface VoidSeraphPose {
  /** 0..1 animation progress */
  phase: number;
  /** Gentle hover vertical bob (-1..1) */
  hover: number;
  /** Breathing chest/torso heave (-1..1) */
  breathe: number;
  /** Spine tilt / lean (radians) */
  torsoTilt: number;
  /** Halo vertical bob offset */
  haloLift: number;
  /** Halo tilt angle (radians) */
  haloTilt: number;
  /** Halo radial pulse scale (1.0 = default) */
  haloScale: number;
  /** Halo & glowing violet eye intensity boost (0..1) */
  haloGlow: number;
  /** Head rotation around neck pivot (radians) */
  headRot: number;
  /** Head subtle vertical nod */
  headNod: number;
  /** Left arm shoulder rotation (radians, positive = swing down, negative = raise high) */
  armLRot: number;
  /** Left elbow secondary bend (radians) */
  elbowLRot: number;
  /** Right arm shoulder rotation (radians, positive = swing down, negative = raise high) */
  armRRot: number;
  /** Right elbow secondary bend (radians) */
  elbowRRot: number;
  /** Gown/skirt cloth wave phase (radians) */
  skirtWavePhase: number;
  /** Gown/skirt cloth wave amplitude */
  skirtWaveAmp: number;
  /** Gown lateral wind sway */
  skirtSway: number;
  /** Electric-violet thread whip wave phase (radians) */
  threadWavePhase: number;
  /** Electric-violet thread whip amplitude */
  threadWhipAmp: number;
  /** Violet thread surge glow pulse (0..1) */
  threadGlow: number;
  /** Background ink-curtain vertical drift & surge */
  curtainDrift: number;
  /** Eye glow flare intensity (0..1) */
  eyeFlare: number;
}

export interface CompactVoidSeraphFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized glowing violet eye origin [nx, ny] */
  eye: [number, number];
  /** Normalized halo crown center [nx, ny] */
  halo: [number, number];
  /** Normalized left outstretched palm origin [nx, ny] */
  handL: [number, number];
  /** Normalized right outstretched palm origin [nx, ny] */
  handR: [number, number];
}

export interface RiggedVoidSeraphGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  eyeOrigin: [number, number];
  haloOrigin: [number, number];
  handLOrigin: [number, number];
  handROrigin: [number, number];
  nonSpaceCount: number;
}

/**
 * 16-ink Monochrome Manga Pen-and-Ink + Electric Violet palette matching
 * `image_9453e257.png` bit for bit:
 * 0..6  : Manga ink crosshatch -> cool ash -> paper-white figure highlights
 * 7..12 : Deep indigo-violet -> electric violet -> incandescent lavender-white threads/halo/eye
 * 13..15: Ethereal ink-curtain & celestial starlight accents
 */
export const VOID_SERAPH_INKS: readonly string[] = [
  '#231C33', // 0: deep shadow ink hatch
  '#3D3457', // 1: dark crosshatch shade
  '#5F5580', // 2: mid-dark manga ink tone
  '#867BA8', // 3: mid silver-lavender hatch
  '#B2A9CC', // 4: bright silver-ink tone
  '#DFDAEE', // 5: soft paper highlight
  '#FFFFFF', // 6: pure manga paper white (face, palms, billowing gown, stars)
  '#3B0E8C', // 7: deep electric-indigo thread shadow
  '#5E1BE6', // 8: saturated royal violet
  '#8234FF', // 9: signature electric violet (threads, halo, eye)
  '#A864FF', // 10: vivid radiant violet highlight
  '#D2A6FF', // 11: bright lavender surge
  '#F7ECFF', // 12: incandescent white-violet flash (eye/halo core)
  '#2D1E4B', // 13: deep subtle ink-curtain streak
  '#4F3585', // 14: muted violet ink-rain shimmer
  '#947AC9', // 15: soft floating ink-petal highlight
] as const;

/**
 * Exact 16:9 visual aspect grid accounting for monospace cell aspect ratio:
 * (216 * 0.60) / (64 * 1.15) = 1.761 ≈ 16/9 (1.778) — zero horizontal squash!
 */
export const VOID_SERAPH_COLS = 216;
export const VOID_SERAPH_ROWS = 64;

/**
 * Safe uniform framing fit inside the 216×64 grid so outstretched hands,
 * halo crown, sweeping gown, and whipping violet threads stay 100% uncropped
 * on all 4 edges across every articulated attack pose.
 */
const MODEL_FIT = 0.70;

// Anatomical part IDs
export const PART_EMPTY = 0;
export const PART_HALO = 1;
export const PART_HEAD = 2;
export const PART_ARM_L = 3;
export const PART_ARM_R = 4;
export const PART_TORSO = 5;
export const PART_SKIRT = 6;
export const PART_THREADS_L = 7;
export const PART_THREADS_R = 8;
export const PART_INK_CURTAIN = 9;

// Exact normalized landmarks measured directly from public/assets/aistudio/image_9453e257.png
const LANDMARKS = {
  haloCenter: [0.514, 0.105] as const,
  eyeCenter: [0.5187, 0.1314] as const,
  neckPivot: [0.495, 0.312] as const,
  shoulderL: [0.388, 0.365] as const,
  elbowL: [0.238, 0.290] as const,
  handL: [0.088, 0.205] as const,
  shoulderR: [0.592, 0.392] as const,
  elbowR: [0.742, 0.478] as const,
  handR: [0.915, 0.502] as const,
  waistPivot: [0.462, 0.642] as const,
  threadRootL: [0.425, 0.345] as const,
  threadRootR: [0.575, 0.355] as const,
};

const DENSITY_RAMP = [
  '.', '`', '\'', ',', ':', '-', '~', '^', ';', '"', '!',
  '|', '/', '\\', '(', ')', '<', '>', '+', '*', '=', '?',
  '[', ']', '{', '}', 'c', 's', 'z', 'x', 'o', 'L', 'C',
  'V', 'Y', 'A', 'Z', 'U', 'O', '0', 'K', 'R', 'X', 'H',
  'N', '%', '$', '8', 'B', 'Q', 'W', 'M', '&', '#', '@',
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function rot2(x: number, y: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [x * c - y * s, x * s + y * c];
}

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; t: number } {
  const bax = bx - ax;
  const bay = by - ay;
  const len2 = bax * bax + bay * bay;
  const t = len2 > 1e-8 ? clamp01(((px - ax) * bax + (py - ay) * bay) / len2) : 0;
  const dx = px - (ax + bax * t);
  const dy = py - (ay + bay * t);
  return { dist: Math.hypot(dx, dy), t };
}

function pickStrokeGlyph(edgeAng: number, density: number, isThinLine: boolean): string {
  // Tangent is perpendicular to Sobel gradient normal
  const tan = ((edgeAng + Math.PI * 0.5) % Math.PI + Math.PI) % Math.PI;
  if (isThinLine) {
    if (tan < 0.28 || tan > Math.PI - 0.28) return density > 0.58 ? '=' : '-';
    if (tan < 0.98) return '\\';
    if (tan < 1.35) return density > 0.62 ? ')' : '|';
    if (tan < 1.79) return '|';
    if (tan < 2.16) return density > 0.62 ? '(' : '|';
    return '/';
  }
  const idx = Math.max(0, Math.min(DENSITY_RAMP.length - 1, Math.floor(Math.pow(clamp01(density), 0.9) * (DENSITY_RAMP.length - 1))));
  return DENSITY_RAMP[idx];
}

/**
 * Pure zero-dependency PNG decoder (supports 8-bit RGB / RGBA / Grayscale).
 */
export function decodePngRgb(pngBuffer: Buffer): DecodedRgbImage {
  if (pngBuffer.length < 33 || pngBuffer.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
    throw new Error('Invalid PNG signature');
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks: Buffer[] = [];

  while (pos + 12 <= pngBuffer.length) {
    const len = pngBuffer.readUInt32BE(pos);
    const type = pngBuffer.toString('ascii', pos + 4, pos + 8);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (type === 'IHDR') {
      width = pngBuffer.readUInt32BE(dataStart);
      height = pngBuffer.readUInt32BE(dataStart + 4);
      bitDepth = pngBuffer[dataStart + 8];
      colorType = pngBuffer[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    pos = dataEnd + 4;
  }

  if (!width || !height || bitDepth !== 8) {
    throw new Error(`Unsupported PNG format: ${width}x${height} depth=${bitDepth} colorType=${colorType}`);
  }

  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const stride = width * bpp;
  const unpacked = new Uint8Array(height * stride);

  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcOff = y * (stride + 1) + 1;
    const dstOff = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[srcOff + i];
      const a = i >= bpp ? unpacked[dstOff + i - bpp] : 0;
      const b = y > 0 ? unpacked[dstOff - stride + i] : 0;
      const c = y > 0 && i >= bpp ? unpacked[dstOff - stride + i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 255;
      else if (filter === 2) v = (x + b) & 255;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (x + paeth(a, b, c)) & 255;
      unpacked[dstOff + i] = v;
    }
  }

  const rgb = new Uint8Array(width * height * 3);
  for (let p = 0; p < width * height; p++) {
    const src = p * bpp;
    const dst = p * 3;
    if (bpp >= 3) {
      rgb[dst] = unpacked[src];
      rgb[dst + 1] = unpacked[src + 1];
      rgb[dst + 2] = unpacked[src + 2];
    } else {
      const g = unpacked[src];
      rgb[dst] = g;
      rgb[dst + 1] = g;
      rgb[dst + 2] = g;
    }
  }
  return { width, height, rgb };
}

/**
 * Classifies a pixel `(nx, ny)` of `image_9453e257.png` into its exact rigged
 * anatomical bone layer so every stroke of the original artwork moves with the
 * right limb, head, halo, gown, or electric-violet thread wing.
 */
export function classifySeraphPixel(
  nx: number,
  ny: number,
  lum: number,
  violet: number
): { part: number; feather: number } {
  const isVisible = lum > 0.085 || violet > 0.14;
  if (!isVisible) return { part: PART_EMPTY, feather: 0 };

  const isPurple = violet > 0.30 && lum < 0.76;

  // 1. Glowing Violet Eye (always locked to HEAD!)
  const eyeDist = Math.hypot((nx - LANDMARKS.eyeCenter[0]) / 0.032, (ny - LANDMARKS.eyeCenter[1]) / 0.030);
  if (eyeDist < 1.0) return { part: PART_HEAD, feather: 1 };

  // 2. Floating Double Electric-Violet Halo above crown
  const haloEllipse = Math.hypot((nx - 0.514) / 0.108, (ny - 0.102) / 0.095);
  if (isPurple && ny < 0.21 && haloEllipse > 0.52 && haloEllipse < 1.18) {
    return { part: PART_HALO, feather: 1 };
  }

  // 3. Tilted Angelic Head, Curly Hair & Shaded Neck
  const headOval = Math.hypot((nx - 0.506) / 0.096, (ny - 0.155) / 0.115);
  const neckSeg = distToSegmentSq(nx, ny, 0.498, 0.225, 0.492, 0.335);
  if (!isPurple && (headOval < 1.0 || neckSeg.dist < 0.044)) {
    return { part: PART_HEAD, feather: 1 };
  }
  if (headOval < 0.78) {
    // Inner face/hair violet tint stays attached to head
    return { part: PART_HEAD, feather: 1 };
  }

  // 4. Outstretched Left Arm + Upturned Palm + Floating Shard (viewer's LEFT)
  const armLUpper = distToSegmentSq(nx, ny, 0.392, 0.368, 0.238, 0.288);
  const armLFore = distToSegmentSq(nx, ny, 0.238, 0.288, 0.045, 0.192);
  const shardDist = Math.hypot((nx - 0.078) / 0.032, (ny - 0.168) / 0.035);
  if (
    !isPurple &&
    (armLUpper.dist < 0.068 || armLFore.dist < 0.056 || shardDist < 1.0) &&
    nx < 0.405 &&
    ny > 0.135 &&
    ny < 0.445
  ) {
    return { part: PART_ARM_L, feather: 1 };
  }

  // 5. Flared Winged Right Sleeve + Outstretched Right Arm & Open Palm (viewer's RIGHT)
  const armRSleeve = distToSegmentSq(nx, ny, 0.578, 0.382, 0.692, 0.352);
  const armRUpper = distToSegmentSq(nx, ny, 0.585, 0.405, 0.742, 0.478);
  const armRFore = distToSegmentSq(nx, ny, 0.742, 0.478, 0.985, 0.515);
  if (
    !isPurple &&
    (armRSleeve.dist < 0.078 || armRUpper.dist < 0.066 || armRFore.dist < 0.064) &&
    nx > 0.575 &&
    ny > 0.31 &&
    ny < 0.595
  ) {
    return { part: PART_ARM_R, feather: 1 };
  }

  // 6. Central Sculpted Crosshatched Torso & Drape (neck -> waist)
  const torsoSeg = distToSegmentSq(nx, ny, 0.492, 0.330, 0.460, 0.650);
  const torsoHalfW = 0.125 * (1 - torsoSeg.t * 0.36);
  if (!isPurple && torsoSeg.dist < torsoHalfW && ny >= 0.315 && ny <= 0.665) {
    return { part: PART_TORSO, feather: 1 };
  }

  // 7. Sweeping White & Ink-Hatched Lower Gown / Skirt
  if (ny > 0.625) {
    // Gown flares gracefully from waist (x=0.46, y=0.63) down to x∈[0.05..0.60] at bottom
    const skirtT = clamp01((ny - 0.625) / 0.375);
    const leftEdge = 0.39 - skirtT * 0.38;
    const rightEdge = 0.54 + skirtT * 0.08;
    if (!isPurple && nx >= leftEdge && nx <= rightEdge) {
      // Soft feather only on the extreme bottom 4% so the gown ends organically without harsh edge
      const bottomFeather = 1 - smoothstep(0.955, 1.0, ny) * 0.55;
      return { part: PART_SKIRT, feather: bottomFeather };
    }
  }

  // 8. Electric-Violet Energy Threads erupting from behind both shoulders!
  if (isPurple) {
    // Softly taper threads right near outer 4% of frame so they end like sharp lightning wisps
    const edgeDistX = Math.min(nx, 1 - nx);
    const edgeDistY = Math.min(ny, 1 - ny);
    const edgeFade = smoothstep(0.015, 0.07, edgeDistX) * smoothstep(0.015, 0.07, edgeDistY);
    if (edgeFade < 0.16) return { part: PART_EMPTY, feather: 0 };
    return {
      part: nx < 0.49 ? PART_THREADS_L : PART_THREADS_R,
      feather: edgeFade,
    };
  }

  // 9. Upper-Left Celestial Star Dots & Subtle Lower-Background Manga Ink Curtain
  // Keep upper 68% sky PITCH BLACK so the white outstretched arms, flared right sleeve,
  // pure-white upturned face, glowing violet eye, and diagonal violet threads pop crisply!
  const isStarZone = nx < 0.23 && ny < 0.43 && lum > 0.72;
  if (isStarZone) {
    return { part: PART_INK_CURTAIN, feather: 1.0 };
  }
  if (ny < 0.68) {
    return { part: PART_EMPTY, feather: 0 };
  }
  const lowerRamp = smoothstep(0.68, 0.80, ny);
  const cornerCrop =
    smoothstep(0.04, 0.18, nx) *
    smoothstep(0.04, 0.18, 1 - nx) *
    smoothstep(0.04, 0.18, 1 - ny);
  const curtainFeather = clamp01(lowerRamp * cornerCrop * 0.56);
  if (curtainFeather < 0.16) {
    return { part: PART_EMPTY, feather: 0 };
  }
  return { part: PART_INK_CURTAIN, feather: curtainFeather };
}

let cachedAsset: SeraphSourceAsset | null = null;
let cachedAssetPath = '';

export function resolveDefaultSeraphImagePath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'public/assets/aistudio/image_9453e257.png'),
    path.resolve(process.cwd(), 'assets/aistudio/image_9453e257.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

/**
 * Loads, decodes, computes Sobel ink-stroke gradients, and anatomically
 * segments `image_9453e257.png` once (cached in memory for fast frame baking).
 */
export function loadSeraphSourceAsset(imagePath = resolveDefaultSeraphImagePath()): SeraphSourceAsset {
  if (cachedAsset && cachedAssetPath === imagePath) return cachedAsset;
  const buf = fs.readFileSync(imagePath);
  const img = decodePngRgb(buf);
  const { width, height, rgb } = img;
  const total = width * height;

  const lum = new Float32Array(total);
  const violet = new Float32Array(total);
  const partMask = new Uint8Array(total);
  const feather = new Float32Array(total);

  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) / height;
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const nx = (x + 0.5) / width;
      const idx = rowOff + x;
      const o = idx * 3;
      const r = rgb[o] / 255;
      const g = rgb[o + 1] / 255;
      const b = rgb[o + 2] / 255;

      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      // Electric-violet chroma score (peaks strongly when blue/purple dominate over green)
      const v = clamp01((b - g) * 1.45 + Math.max(0, r - g) * 0.45) * clamp01(b * 1.35);

      lum[idx] = l;
      violet[idx] = v;

      const cls = classifySeraphPixel(nx, ny, l, v);
      partMask[idx] = cls.part;
      feather[idx] = cls.feather;
    }
  }

  // Sobel gradient over combined visual intensity (luminance + violet prominence)
  const edgeMag = new Float32Array(total);
  const edgeAng = new Float32Array(total);
  const valAt = (px: number, py: number) => {
    const cx = px < 0 ? 0 : px >= width ? width - 1 : px;
    const cy = py < 0 ? 0 : py >= height ? height - 1 : py;
    const k = cy * width + cx;
    return Math.max(lum[k], violet[k] * 0.92);
  };

  for (let y = 1; y < height - 1; y++) {
    const rowOff = y * width;
    for (let x = 1; x < width - 1; x++) {
      const tl = valAt(x - 1, y - 1);
      const tc = valAt(x, y - 1);
      const tr = valAt(x + 1, y - 1);
      const ml = valAt(x - 1, y);
      const mr = valAt(x + 1, y);
      const bl = valAt(x - 1, y + 1);
      const bc = valAt(x, y + 1);
      const br = valAt(x + 1, y + 1);

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const idx = rowOff + x;
      edgeMag[idx] = clamp01(Math.hypot(gx, gy) * 0.65);
      edgeAng[idx] = Math.atan2(gy, gx);
    }
  }

  cachedAsset = { width, height, lum, violet, edgeMag, edgeAng, partMask, feather };
  cachedAssetPath = imagePath;
  return cachedAsset;
}

interface SampledCell {
  part: number;
  lum: number;
  violet: number;
  edgeMag: number;
  edgeAng: number;
  feather: number;
  isEye: boolean;
}

/**
 * Supersamples a 3×3 neighborhood in the decoded 1280×720 artwork for a specific
 * anatomical bone part so even 1px manga pen-strokes and fine electric-violet
 * threads stay razor sharp after skeletal inverse warping!
 */
function samplePartFromSource(
  asset: SeraphSourceAsset,
  srcNx: number,
  srcNy: number,
  expectedPart: number
): SampledCell | null {
  if (srcNx < 0.004 || srcNx > 0.996 || srcNy < 0.004 || srcNy > 0.996) return null;
  const cx = Math.floor(srcNx * asset.width);
  const cy = Math.floor(srcNy * asset.height);
  const stepX = Math.max(1, Math.floor(asset.width / (VOID_SERAPH_COLS * 2.15)));
  const stepY = Math.max(1, Math.floor(asset.height / (VOID_SERAPH_ROWS * 2.15)));

  let maxScore = 0;
  let sumLum = 0;
  let sumViolet = 0;
  let sumFeather = 0;
  let hitCount = 0;
  let bestEdgeMag = 0;
  let bestEdgeAng = 0;
  let maxLum = 0;
  let maxViolet = 0;

  for (let dy = -1; dy <= 1; dy++) {
    const py = cy + dy * stepY;
    if (py < 0 || py >= asset.height) continue;
    const rowOff = py * asset.width;
    for (let dx = -1; dx <= 1; dx++) {
      const px = cx + dx * stepX;
      if (px < 0 || px >= asset.width) continue;
      const idx = rowOff + px;
      if (asset.partMask[idx] !== expectedPart) continue;
      const l = asset.lum[idx];
      const v = asset.violet[idx];
      const f = asset.feather[idx];
      const sc = Math.max(l, v * 1.12) * f;
      hitCount++;
      sumLum += l;
      sumViolet += v;
      sumFeather += f;
      if (l > maxLum) maxLum = l;
      if (v > maxViolet) maxViolet = v;
      if (sc > maxScore) maxScore = sc;
      if (asset.edgeMag[idx] > bestEdgeMag) {
        bestEdgeMag = asset.edgeMag[idx];
        bestEdgeAng = asset.edgeAng[idx];
      }
    }
  }

  if (hitCount === 0 || maxScore < 0.085) return null;

  // Preserve razor-thin 1px violet threads/halo with high peak weight, while keeping
  // delicate black ink outlines inside white manga face/hair/hands sharp via averaged lum!
  const isThreadOrHalo =
    expectedPart === PART_HALO || expectedPart === PART_THREADS_L || expectedPart === PART_THREADS_R;
  const peakW = isThreadOrHalo ? 0.78 : 0.24;
  const avgLum = sumLum / hitCount;
  const avgViolet = sumViolet / hitCount;
  const outLum = avgLum * (1 - peakW) + maxLum * peakW;
  const outViolet = avgViolet * (1 - peakW) + maxViolet * peakW;
  const outFeather = sumFeather / hitCount;
  const isEye =
    expectedPart === PART_HEAD &&
    Math.hypot((srcNx - LANDMARKS.eyeCenter[0]) / 0.026, (srcNy - LANDMARKS.eyeCenter[1]) / 0.024) < 1.0 &&
    outViolet > 0.22;

  return {
    part: expectedPart,
    lum: outLum,
    violet: outViolet,
    edgeMag: bestEdgeMag,
    edgeAng: bestEdgeAng,
    feather: outFeather,
    isEye,
  };
}

/**
 * Forward-transforms an anatomical landmark point through the exact same
 * skeletal chain used for inverse pixel lookup (so beams, shards, and VFX
 * originate pixel-perfectly from the rigged eye, halo, and both open palms!).
 */
function forwardTransformPoint(
  nx: number,
  ny: number,
  part: number,
  pose: VoidSeraphPose
): [number, number] {
  const aspect = 16 / 9;
  const rotAspect = (px: number, py: number, ox: number, oy: number, ang: number): [number, number] => {
    const dx = (px - ox) * aspect;
    const dy = py - oy;
    const [rx, ry] = rot2(dx, dy, ang);
    return [ox + rx / aspect, oy + ry];
  };

  let x = nx;
  let y = ny;

  if (part === PART_HALO) {
    const hx = LANDMARKS.haloCenter[0];
    const hy = LANDMARKS.haloCenter[1];
    x = hx + (x - hx) * pose.haloScale;
    y = hy + (y - hy) * pose.haloScale;
    [x, y] = rotAspect(x, y, hx, hy, pose.haloTilt);
    y += pose.haloLift;
  } else if (part === PART_HEAD) {
    [x, y] = rotAspect(x, y, LANDMARKS.neckPivot[0], LANDMARKS.neckPivot[1], pose.headRot);
    y += pose.headNod;
  } else if (part === PART_ARM_L) {
    const elbowT = distToSegmentSq(x, y, LANDMARKS.shoulderL[0], LANDMARKS.shoulderL[1], LANDMARKS.handL[0], LANDMARKS.handL[1]).t;
    if (elbowT > 0.42 && Math.abs(pose.elbowLRot) > 1e-4) {
      const w = smoothstep(0.42, 0.56, elbowT);
      [x, y] = rotAspect(x, y, LANDMARKS.elbowL[0], LANDMARKS.elbowL[1], pose.elbowLRot * w);
    }
    [x, y] = rotAspect(x, y, LANDMARKS.shoulderL[0], LANDMARKS.shoulderL[1], pose.armLRot);
  } else if (part === PART_ARM_R) {
    const elbowT = distToSegmentSq(x, y, LANDMARKS.shoulderR[0], LANDMARKS.shoulderR[1], LANDMARKS.handR[0], LANDMARKS.handR[1]).t;
    if (elbowT > 0.42 && Math.abs(pose.elbowRRot) > 1e-4) {
      const w = smoothstep(0.42, 0.56, elbowT);
      [x, y] = rotAspect(x, y, LANDMARKS.elbowR[0], LANDMARKS.elbowR[1], pose.elbowRRot * w);
    }
    [x, y] = rotAspect(x, y, LANDMARKS.shoulderR[0], LANDMARKS.shoulderR[1], pose.armRRot);
  }

  // Spine lean & breathing heave around waist
  [x, y] = rotAspect(x, y, LANDMARKS.waistPivot[0], LANDMARKS.waistPivot[1], pose.torsoTilt);
  y += pose.hover * 0.022 + pose.breathe * 0.008;

  // Map from [0..1] artwork space into padded [0..1] grid space via MODEL_FIT
  const gx = 0.5 + (x - 0.5) * MODEL_FIT;
  const gy = 0.5 + (y - 0.5) * MODEL_FIT;
  return [Number(clamp01(gx).toFixed(4)), Number(clamp01(gy).toFixed(4))];
}

/**
 * Renders one bit-faithful, skeletally rigged 152×82 ASCII frame directly from
 * `image_9453e257.png` via Z-layered backward-inverse kinematics.
 */
export function renderRiggedSeraphFrame(
  asset: SeraphSourceAsset,
  pose: VoidSeraphPose,
  cols = VOID_SERAPH_COLS,
  rows = VOID_SERAPH_ROWS
): RiggedVoidSeraphGrid {
  const aspect = asset.width / asset.height; // 16/9 = 1.7778
  const rotAspect = (px: number, py: number, ox: number, oy: number, ang: number): [number, number] => {
    if (Math.abs(ang) < 1e-5) return [px, py];
    const dx = (px - ox) * aspect;
    const dy = py - oy;
    const [rx, ry] = rot2(dx, dy, ang);
    return [ox + rx / aspect, oy + ry];
  };

  const lines: string[] = new Array(rows);
  const paletteCodes = new Uint8Array(cols * rows);
  paletteCodes.fill(255);
  let nonSpaceCount = 0;

  // Precompute layer test order from FRONT (topmost) to BACK so first valid hit wins cleanly!
  // Halo & Head -> Arms -> Torso -> Skirt -> Whipping Violet Threads -> Floating Ink Curtain
  const invHoverY = -(pose.hover * 0.022 + pose.breathe * 0.008);

  for (let r = 0; r < rows; r++) {
    let line = '';
    const gy = (r + 0.5) / rows;
    // Un-fit from padded grid coordinates back to [0..1] artwork coordinates
    const wy0 = 0.5 + (gy - 0.5) / MODEL_FIT;
    const rowBase = r * cols;

    for (let c = 0; c < cols; c++) {
      const gx = (c + 0.5) / cols;
      const wx0 = 0.5 + (gx - 0.5) / MODEL_FIT;

      // Global inverse hover & spine tilt (applied to figure & threads)
      const [wx, wy] = rotAspect(wx0, wy0 + invHoverY, LANDMARKS.waistPivot[0], LANDMARKS.waistPivot[1], -pose.torsoTilt);

      let hit: SampledCell | null = null;
      let extraGlow = 0;

      // 1. HALO (topmost floating crown)
      if (!hit && wy < 0.28 && wx > 0.34 && wx < 0.68) {
        const hx = LANDMARKS.haloCenter[0];
        const hy = LANDMARKS.haloCenter[1];
        const [rx, ry] = rotAspect(wx, wy - pose.haloLift, hx, hy, -pose.haloTilt);
        const sx = hx + (rx - hx) / Math.max(0.5, pose.haloScale);
        const sy = hy + (ry - hy) / Math.max(0.5, pose.haloScale);
        hit = samplePartFromSource(asset, sx, sy, PART_HALO);
        if (hit) extraGlow = pose.haloGlow;
      }

      // 2. HEAD & GLOWING VIOLET EYE (neck pivot)
      if (!hit && wy < 0.38 && wx > 0.34 && wx < 0.68) {
        const [sx, sy] = rotAspect(wx, wy - pose.headNod, LANDMARKS.neckPivot[0], LANDMARKS.neckPivot[1], -pose.headRot);
        hit = samplePartFromSource(asset, sx, sy, PART_HEAD);
        if (hit && hit.isEye) extraGlow = Math.max(pose.eyeFlare, pose.haloGlow * 0.85);
      }

      // 3. LEFT ARM + FLOATING SHARD (2-bone shoulder + elbow IK)
      if (!hit && wx < 0.48 && wy > 0.02 && wy < 0.65) {
        let [sx, sy] = rotAspect(wx, wy, LANDMARKS.shoulderL[0], LANDMARKS.shoulderL[1], -pose.armLRot);
        const armT = distToSegmentSq(sx, sy, LANDMARKS.shoulderL[0], LANDMARKS.shoulderL[1], LANDMARKS.handL[0], LANDMARKS.handL[1]).t;
        if (armT > 0.42 && Math.abs(pose.elbowLRot) > 1e-4) {
          const w = smoothstep(0.42, 0.56, armT);
          [sx, sy] = rotAspect(sx, sy, LANDMARKS.elbowL[0], LANDMARKS.elbowL[1], -pose.elbowLRot * w);
        }
        hit = samplePartFromSource(asset, sx, sy, PART_ARM_L);
      }

      // 4. RIGHT ARM + FLARED MANGA SLEEVE (2-bone shoulder + elbow IK)
      if (!hit && wx > 0.50 && wy > 0.14 && wy < 0.78) {
        let [sx, sy] = rotAspect(wx, wy, LANDMARKS.shoulderR[0], LANDMARKS.shoulderR[1], -pose.armRRot);
        const armT = distToSegmentSq(sx, sy, LANDMARKS.shoulderR[0], LANDMARKS.shoulderR[1], LANDMARKS.handR[0], LANDMARKS.handR[1]).t;
        if (armT > 0.42 && Math.abs(pose.elbowRRot) > 1e-4) {
          const w = smoothstep(0.42, 0.56, armT);
          [sx, sy] = rotAspect(sx, sy, LANDMARKS.elbowR[0], LANDMARKS.elbowR[1], -pose.elbowRRot * w);
        }
        hit = samplePartFromSource(asset, sx, sy, PART_ARM_R);
      }

      // 5. TORSO (gentle breathing expansion)
      if (!hit && wx > 0.30 && wx < 0.68 && wy > 0.28 && wy < 0.70) {
        const bScale = 1 + pose.breathe * 0.022;
        const sx = 0.48 + (wx - 0.48) / bScale;
        const sy = 0.48 + (wy - 0.48) / bScale;
        hit = samplePartFromSource(asset, sx, sy, PART_TORSO);
      }

      // 6. FLOWING CROSSHATCHED GOWN / SKIRT (traveling cloth waves!)
      if (!hit && wy > 0.58) {
        const distDown = Math.max(0, wy - LANDMARKS.waistPivot[1]);
        const wave =
          Math.sin(distDown * 13.0 - pose.skirtWavePhase) * pose.skirtWaveAmp * distDown +
          pose.skirtSway * distDown;
        const sy = wy - Math.cos(distDown * 10.0 - pose.skirtWavePhase) * pose.skirtWaveAmp * 0.22 * distDown;
        hit = samplePartFromSource(asset, wx - wave, sy, PART_SKIRT);
      }

      // 7. WHIPPING ELECTRIC-VIOLET THREAD WINGS (left & right shoulder roots!)
      if (!hit) {
        const isLeftSide = wx < 0.49;
        const root = isLeftSide ? LANDMARKS.threadRootL : LANDMARKS.threadRootR;
        const dRoot = Math.hypot((wx - root[0]) * aspect, wy - root[1]);
        const whipScale = smoothstep(0.06, 0.65, dRoot) * pose.threadWhipAmp;
        const angShift = Math.sin(dRoot * 8.5 - pose.threadWavePhase + (isLeftSide ? 0 : 1.7)) * whipScale;
        const [sx, sy] = rotAspect(wx, wy, root[0], root[1], angShift);
        const waveY = Math.cos(dRoot * 11.0 - pose.threadWavePhase * 1.4) * whipScale * 0.045;
        hit = samplePartFromSource(asset, sx, sy + waveY, isLeftSide ? PART_THREADS_L : PART_THREADS_R);
        if (hit) {
          const pulse = 0.5 + 0.5 * Math.sin(dRoot * 14.0 - pose.threadWavePhase * 2.0);
          extraGlow = pose.threadGlow * (0.45 + 0.55 * pulse);
        }
      }

      // 8. FLOATING MANGA INK CURTAIN & CELESTIAL STARS (subtle rising drift)
      if (!hit) {
        const sx = wx0;
        const sy = wy0 + pose.curtainDrift * 0.025;
        hit = samplePartFromSource(asset, sx, sy, PART_INK_CURTAIN);
      }

      if (!hit) {
        line += ' ';
        continue;
      }

      // Convert sampled artwork cell into crisp stroke-aligned ASCII glyph + 16-ink palette code!
      const isVioletCell =
        hit.isEye ||
        hit.part === PART_HALO ||
        hit.part === PART_THREADS_L ||
        hit.part === PART_THREADS_R ||
        (hit.violet > 0.28 && hit.violet > hit.lum * 0.65);

      const figureLum = Math.pow(clamp01(hit.lum), 0.76);
      const effStrength = clamp01(
        (isVioletCell ? Math.max(hit.violet * 1.15, hit.lum * 0.85) : figureLum) * hit.feather + extraGlow * 0.42
      );

      if (effStrength < 0.10) {
        line += ' ';
        continue;
      }

      let ch: string;
      let inkIdx: number;

      if (hit.isEye) {
        // Iconic glowing electric-violet eye inside pure white upturned manga face!
        ch = '@';
        inkIdx = extraGlow > 0.72 ? 11 : extraGlow > 0.35 ? 10 : 9;
      } else if (isVioletCell) {
        // Sleek, razor-sharp electric-violet threads & double halo (never muddy white @/Q blobs!)
        const isHalo = hit.part === PART_HALO;
        const isThread = hit.part === PART_THREADS_L || hit.part === PART_THREADS_R;
        if (isThread) {
          const ang = ((hit.edgeAng % Math.PI) + Math.PI) % Math.PI;
          const tang = (ang + Math.PI * 0.5) % Math.PI;
          if (tang < 0.32 || tang > Math.PI - 0.32) ch = effStrength > 0.55 ? '=' : '-';
          else if (tang < 1.18) ch = effStrength > 0.55 ? '/' : '~';
          else if (tang < 1.96) ch = '|';
          else ch = effStrength > 0.55 ? '\\' : '~';
          // Keep threads pure electric violet (never bleached white)
          if (effStrength > 0.82 && extraGlow > 0.55) inkIdx = 11;
          else if (effStrength > 0.56) inkIdx = 10;
          else if (effStrength > 0.36) inkIdx = 9;
          else if (effStrength > 0.20) inkIdx = 8;
          else inkIdx = 7;
        } else {
          ch = pickStrokeGlyph(hit.edgeAng, Math.min(0.75, effStrength), isHalo || hit.edgeMag > 0.14);
          if (effStrength > 0.86 && extraGlow > 0.55) inkIdx = 12;
          else if (effStrength > 0.65) inkIdx = 11;
          else if (effStrength > 0.45) inkIdx = 10;
          else if (effStrength > 0.28) inkIdx = 9;
          else inkIdx = 8;
        }
      } else if (hit.part === PART_INK_CURTAIN) {
        const isStar = hit.lum > 0.74 && wy0 < 0.44 && wx0 < 0.24;
        if (isStar) {
          ch = hit.lum > 0.90 ? 'O' : hit.lum > 0.82 ? 'o' : '*';
          inkIdx = 6;
        } else {
          ch = hit.edgeMag > 0.25 ? '|' : ':';
          inkIdx = effStrength > 0.48 ? 14 : 13;
        }
      } else {
        // High-contrast monochrome manga pen-and-ink figure (face, hair, arms, palms, torso, gown)
        const isContour = hit.edgeMag > 0.34 && effStrength < 0.76;
        ch = pickStrokeGlyph(hit.edgeAng, effStrength, isContour);
        if (effStrength > 0.80) inkIdx = 6;
        else if (effStrength > 0.65) inkIdx = 5;
        else if (effStrength > 0.50) inkIdx = 4;
        else if (effStrength > 0.38) inkIdx = 3;
        else if (effStrength > 0.26) inkIdx = 2;
        else if (effStrength > 0.16) inkIdx = 1;
        else inkIdx = 0;
      }

      line += ch;
      paletteCodes[rowBase + c] = inkIdx;
      nonSpaceCount++;
    }
    lines[r] = line;
  }

  return {
    cols,
    rows,
    lines,
    paletteCodes,
    eyeOrigin: forwardTransformPoint(LANDMARKS.eyeCenter[0], LANDMARKS.eyeCenter[1], PART_HEAD, pose),
    haloOrigin: forwardTransformPoint(LANDMARKS.haloCenter[0], LANDMARKS.haloCenter[1], PART_HALO, pose),
    handLOrigin: forwardTransformPoint(LANDMARKS.handL[0], LANDMARKS.handL[1], PART_ARM_L, pose),
    handROrigin: forwardTransformPoint(LANDMARKS.handR[0], LANDMARKS.handR[1], PART_ARM_R, pose),
    nonSpaceCount,
  };
}

export function encodeVoidSeraphFrame(grid: RiggedVoidSeraphGrid): CompactVoidSeraphFrame {
  const rowsOut: Array<[number, Array<[number, string, string]>]> = [];
  const hexDigits = '0123456789abcdef';

  for (let r = 0; r < grid.rows; r++) {
    const line = grid.lines[r];
    const rowBase = r * grid.cols;
    const spans: Array<[number, string, string]> = [];
    let c = 0;
    while (c < grid.cols) {
      if (grid.paletteCodes[rowBase + c] === 255) {
        c++;
        continue;
      }
      const start = c;
      let text = '';
      let codes = '';
      while (c < grid.cols && grid.paletteCodes[rowBase + c] !== 255) {
        text += line[c] ?? ' ';
        codes += hexDigits[grid.paletteCodes[rowBase + c] & 15];
        c++;
      }
      spans.push([start, text, codes]);
    }
    if (spans.length > 0) {
      rowsOut.push([r, spans]);
    }
  }

  return {
    w: grid.cols,
    h: grid.rows,
    r: rowsOut,
    eye: grid.eyeOrigin,
    halo: grid.haloOrigin,
    handL: grid.handLOrigin,
    handR: grid.handROrigin,
  };
}

/**
 * Generates the genuine 48-frame pure-ASCII `.txt` asset (`--- 0` .. `--- 47`)
 * directly from `image_9453e257.png` matching the exact format of the other bosses.
 */
export function generateVoidSeraphTxtAsset(
  frameCount = 48,
  imagePath = resolveDefaultSeraphImagePath()
): string {
  const asset = loadSeraphSourceAsset(imagePath);
  const chunks: string[] = [];
  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount;
    const a = t * Math.PI * 2;
    const grid = renderRiggedSeraphFrame(asset, {
      phase: t,
      hover: Math.sin(a),
      breathe: Math.sin(a * 2) * 0.6,
      torsoTilt: Math.sin(a) * 0.03,
      haloLift: Math.sin(a + 0.5) * 0.016,
      haloTilt: Math.sin(a) * 0.08,
      haloScale: 1 + Math.sin(a * 2) * 0.03,
      haloGlow: 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(a * 2)),
      headRot: Math.sin(a) * 0.07,
      headNod: Math.cos(a) * 0.008,
      armLRot: Math.sin(a) * 0.14,
      elbowLRot: Math.cos(a) * 0.10,
      armRRot: -Math.sin(a) * 0.14,
      elbowRRot: -Math.cos(a) * 0.10,
      skirtWavePhase: a * 2,
      skirtWaveAmp: 0.065,
      skirtSway: Math.sin(a) * 0.04,
      threadWavePhase: a * 2,
      threadWhipAmp: 0.12,
      threadGlow: 0.30 + 0.25 * (0.5 + 0.5 * Math.sin(a * 2)),
      curtainDrift: Math.sin(a),
      eyeFlare: 0.30 + 0.25 * (0.5 + 0.5 * Math.sin(a * 2)),
    });
    const cleanLines = grid.lines.map((ln) =>
      ln.replace(/[^\x20-\x7E]/g, (ch) => (SOURCE_CHAR_DENSITY[ch] !== undefined ? ch : '*'))
    );
    chunks.push(`--- ${i}\n${cleanLines.join('\n')}\n`);
  }
  return chunks.join('\n');
}

export interface VoidSeraphBankSet {
  idle: CompactVoidSeraphFrame[];
  threadLash: CompactVoidSeraphFrame[];
  haloBeam: CompactVoidSeraphFrame[];
  shardVolley: CompactVoidSeraphFrame[];
  inkCataclysm: CompactVoidSeraphFrame[];
}

/**
 * Builds all 5 skeletally rigged animation banks (68 bit-faithful 152×82 frames)
 * sampled directly from `image_9453e257.png`.
 */
export function buildVoidSeraphAnimationBanks(
  imagePath = resolveDefaultSeraphImagePath()
): VoidSeraphBankSet {
  const asset = loadSeraphSourceAsset(imagePath);

  const idle: CompactVoidSeraphFrame[] = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const a = t * Math.PI * 2;
    idle.push(
      encodeVoidSeraphFrame(
        renderRiggedSeraphFrame(asset, {
          phase: t,
          hover: Math.sin(a),
          breathe: Math.sin(a * 2) * 0.55,
          torsoTilt: Math.sin(a) * 0.028,
          haloLift: Math.sin(a + 0.6) * 0.016,
          haloTilt: Math.sin(a) * 0.08,
          haloScale: 1.0 + Math.sin(a * 2) * 0.03,
          haloGlow: 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(a * 2)),
          headRot: Math.sin(a) * 0.065,
          headNod: Math.cos(a) * 0.008,
          armLRot: Math.sin(a) * 0.13,
          elbowLRot: Math.cos(a) * 0.09,
          armRRot: -Math.sin(a) * 0.13,
          elbowRRot: -Math.cos(a) * 0.09,
          skirtWavePhase: a * 2,
          skirtWaveAmp: 0.06,
          skirtSway: Math.sin(a) * 0.035,
          threadWavePhase: a * 2,
          threadWhipAmp: 0.11,
          threadGlow: 0.28 + 0.22 * (0.5 + 0.5 * Math.sin(a * 2)),
          curtainDrift: Math.sin(a) * 0.8,
          eyeFlare: 0.28 + 0.22 * (0.5 + 0.5 * Math.sin(a * 2)),
        })
      )
    );
  }

  // Attack 1: SEVERED THREADS (arms sweep wide -> alternating conductor whips + surging violet threads!)
  const threadLash: CompactVoidSeraphFrame[] = [];
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const isWindup = i < 6;
    const w = isWindup ? smoothstep(0, 1, i / 5) : 1;
    const strikeT = isWindup ? 0 : (i - 5) / 8;
    const whip = Math.sin(strikeT * Math.PI * 2);
    threadLash.push(
      encodeVoidSeraphFrame(
        renderRiggedSeraphFrame(asset, {
          phase: t,
          hover: isWindup ? -0.6 * w : 0.4 * Math.sin(strikeT * Math.PI),
          breathe: isWindup ? w : Math.cos(strikeT * Math.PI * 2),
          torsoTilt: isWindup ? -0.06 * w : 0.07 * whip,
          haloLift: -0.022 * w,
          haloTilt: isWindup ? -0.14 * w : 0.18 * whip,
          haloScale: 1.0 + 0.12 * w,
          haloGlow: isWindup ? 0.35 + 0.55 * w : 0.92,
          headRot: isWindup ? -0.14 * w : 0.16 * whip,
          headNod: isWindup ? -0.015 * w : 0.015,
          // Arms rise back during windup, then sweep sharply across in alternating conductor lashes!
          armLRot: isWindup ? -0.26 * w : -0.26 + 0.62 * Math.sin(strikeT * Math.PI),
          elbowLRot: isWindup ? -0.22 * w : 0.28 * whip,
          armRRot: isWindup ? 0.26 * w : 0.26 - 0.62 * Math.sin(Math.min(1, strikeT * 1.15) * Math.PI),
          elbowRRot: isWindup ? 0.22 * w : -0.28 * whip,
          skirtWavePhase: t * Math.PI * 4,
          skirtWaveAmp: 0.095,
          skirtSway: isWindup ? -0.05 * w : 0.09 * whip,
          threadWavePhase: t * Math.PI * 6,
          threadWhipAmp: isWindup ? 0.16 + 0.12 * w : 0.34,
          threadGlow: isWindup ? 0.45 + 0.5 * w : 1.0,
          curtainDrift: isWindup ? -1.0 * w : 1.2 * strikeT,
          eyeFlare: 0.95,
        })
      )
    );
  }

  // Attack 2: CROWN OF OBLIVION (arms lift high in ecstasy, head throws back, halo expands & fires eye/halo beam!)
  const haloBeam: CompactVoidSeraphFrame[] = [];
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const isCharge = i < 7;
    const c = isCharge ? smoothstep(0, 1, i / 6) : 1;
    const fireT = isCharge ? 0 : (i - 6) / 7;
    const shudder = isCharge ? Math.sin(c * Math.PI * 4) * 0.25 : Math.sin(fireT * Math.PI * 6);
    haloBeam.push(
      encodeVoidSeraphFrame(
        renderRiggedSeraphFrame(asset, {
          phase: t,
          hover: -0.45 * c + shudder * 0.14,
          breathe: c,
          torsoTilt: -0.06 * c + shudder * 0.018,
          haloLift: -0.014 * c,
          haloTilt: shudder * 0.08,
          haloScale: 1.0 + 0.10 * c + (isCharge ? 0 : 0.035 * Math.abs(shudder)),
          haloGlow: isCharge ? 0.35 + 0.65 * c : 1.0,
          headRot: -0.14 * c + shudder * 0.035,
          headNod: -0.014 * c,
          armLRot: -0.28 * c + shudder * 0.04,
          elbowLRot: -0.16 * c,
          armRRot: 0.26 * c - shudder * 0.04,
          elbowRRot: 0.16 * c,
          skirtWavePhase: t * Math.PI * 5,
          skirtWaveAmp: 0.095,
          skirtSway: shudder * 0.035,
          threadWavePhase: t * Math.PI * 6,
          threadWhipAmp: 0.24,
          threadGlow: 1.0,
          curtainDrift: -1.1 * c,
          eyeFlare: 1.0,
        })
      )
    );
  }

  // Attack 3: ASTRAL CONDUCTOR (left upturned hand w/ floating shard rises while right hand sweeps conducting volleys!)
  const shardVolley: CompactVoidSeraphFrame[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const a = t * Math.PI * 2;
    shardVolley.push(
      encodeVoidSeraphFrame(
        renderRiggedSeraphFrame(asset, {
          phase: t,
          hover: Math.sin(a) * 0.65,
          breathe: Math.cos(a) * 0.7,
          torsoTilt: Math.sin(a) * 0.065,
          haloLift: -0.015 + Math.cos(a) * 0.012,
          haloTilt: Math.sin(a) * 0.16,
          haloScale: 1.06,
          haloGlow: 0.65 + 0.3 * Math.sin(a * 2),
          headRot: Math.sin(a) * 0.14,
          headNod: Math.sin(a * 2) * 0.012,
          armLRot: -0.24 + Math.sin(a) * 0.28,
          elbowLRot: -0.22 + Math.cos(a) * 0.22,
          armRRot: 0.20 + Math.sin(a) * 0.28,
          elbowRRot: 0.22 - Math.cos(a) * 0.22,
          skirtWavePhase: a * 2,
          skirtWaveAmp: 0.085,
          skirtSway: Math.sin(a) * 0.07,
          threadWavePhase: a * 3,
          threadWhipAmp: 0.24,
          threadGlow: 0.80,
          curtainDrift: Math.cos(a),
          eyeFlare: 0.85,
        })
      )
    );
  }

  // Attack 4: CHOIR OF FALLEN INK (arms fold inward toward heart, head bows, then explosive cruciform release!)
  const inkCataclysm: CompactVoidSeraphFrame[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const gather = i < 6 ? smoothstep(0, 1, i / 5) : 1 - smoothstep(0, 1, (i - 5) / 6);
    const burst = i >= 6 ? smoothstep(0, 1, (i - 5) / 4) : 0;
    inkCataclysm.push(
      encodeVoidSeraphFrame(
        renderRiggedSeraphFrame(asset, {
          phase: t,
          hover: 0.38 * gather - 0.55 * burst,
          breathe: -0.55 * gather + 0.9 * burst,
          torsoTilt: 0.06 * gather - 0.05 * burst,
          haloLift: 0.012 * gather - 0.018 * burst,
          haloTilt: 0.12 * gather - 0.10 * burst,
          haloScale: 0.94 * gather + 1.10 * (1 - gather),
          haloGlow: 0.45 + 0.55 * burst,
          headRot: 0.13 * gather - 0.13 * burst,
          headNod: 0.018 * gather - 0.014 * burst,
          // Arms pull dramatically inward during gather, then fling wide open!
          armLRot: 0.32 * gather - 0.24 * burst,
          elbowLRot: 0.28 * gather - 0.16 * burst,
          armRRot: -0.32 * gather + 0.24 * burst,
          elbowRRot: -0.28 * gather + 0.16 * burst,
          skirtWavePhase: t * Math.PI * 5,
          skirtWaveAmp: 0.07 + 0.05 * burst,
          skirtSway: -0.04 * gather + 0.05 * burst,
          threadWavePhase: t * Math.PI * 6,
          threadWhipAmp: 0.14 + 0.20 * burst,
          threadGlow: 0.5 + 0.5 * burst,
          curtainDrift: 1.2 * gather - 1.5 * burst,
          eyeFlare: 0.6 + 0.4 * burst,
        })
      )
    );
  }

  return { idle, threadLash, haloBeam, shardVolley, inkCataclysm };
}

export interface VoidSeraphHtmlOptions {
  bossTitle?: string;
  bossSubtitle?: string;
  banks?: VoidSeraphBankSet;
  imagePath?: string;
}

/**
 * Generates the standalone `Void_Seraph.html` boss encounter built bit-by-bit
 * from `image_9453e257.png` with 68 skeletally rigged 152×82 frames, 4 signature
 * attacks with boss-grade VFX warning telegraphs, Purgatory MIMIC_CORE HP sync,
 * #wp-boss-favicon, and MV3-CSP window.__VOID_SERAPH_DATA__ payload.
 */
export function generateVoidSeraphBossHtml(options: VoidSeraphHtmlOptions = {}): string {
  const bossTitle = (options.bossTitle ?? 'Void Seraph').trim() || 'Void Seraph';
  const bossSubtitle =
    (options.bossSubtitle ?? 'Choir of Severed Threads').trim() || 'Choir of Severed Threads';
  const banks = options.banks ?? buildVoidSeraphAnimationBanks(options.imagePath);

  const payload = {
    meta: {
      creature: 'void-seraph',
      title: bossTitle,
      subtitle: bossSubtitle,
      cols: VOID_SERAPH_COLS,
      rows: VOID_SERAPH_ROWS,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      totalDuration: 330,
      inks: VOID_SERAPH_INKS,
    },
    banks,
  };

  const escapedTitle = escapeHtmlText(bossTitle);
  const escapedSubtitle = escapeHtmlText(bossSubtitle);
  const encodedPayloadJsArg = safeJsonForScriptTag(JSON.stringify(payload));

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#05030a"/><ellipse cx="32" cy="18" rx="18" ry="6" fill="none" stroke="#8234ff" stroke-width="3"/><path d="M8 32 L32 28 L56 36 M32 28 L26 56 M32 28 L38 56" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/><circle cx="34" cy="24" r="3.5" fill="#a864ff"/></svg>`
  );

  return `<!DOCTYPE html>
<html lang="en" data-boss-load="loading">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapedTitle} — ${escapedSubtitle}</title>
  <link id="wp-boss-favicon" rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg}" />
  <style>
    :root {
      --bg-center: #120724;
      --bg-edge: #030207;
      --accent: #8234ff;
      --accent-bright: #f7ecff;
      --accent-rgb: 130, 52, 255;
      --hud-accent-rgb: 130, 52, 255;
      --flash: 0;
      --flash-x: 50%;
      --flash-y: 50%;
    }

    *, *::before, *::after { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background-color: var(--bg-edge);
      background-image:
        radial-gradient(circle at 50% 40%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 18% 22%, rgba(var(--accent-rgb), 0.16) 0%, transparent 45%),
        radial-gradient(circle at 82% 76%, rgba(var(--accent-rgb), 0.12) 0%, transparent 48%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #f5f8ff;
      user-select: none;
      -webkit-user-select: none;
      will-change: transform;
    }

    #boss-canvas {
      position: fixed;
      top: 50%;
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
      background: radial-gradient(circle at center, transparent 48%, rgba(3, 2, 7, 0.54) 100%);
      pointer-events: none;
      opacity: 0.9;
      transition: opacity 0.35s ease;
    }

    #flash-veil {
      position: fixed;
      inset: 0;
      z-index: 22;
      pointer-events: none;
      background: radial-gradient(circle at var(--flash-x) var(--flash-y), rgba(247, 236, 255, 0.88) 0%, rgba(130, 52, 255, 0.42) 38%, transparent 72%);
      opacity: var(--flash);
    }

    .ink-petal {
      position: fixed;
      width: 6px;
      height: 11px;
      background: #8234ff;
      border-radius: 50% 0 50% 0;
      pointer-events: none;
      z-index: 2;
      box-shadow: 0 0 10px #8234ff;
      opacity: 0.42;
      animation: inkDrift linear infinite;
    }

    @keyframes inkDrift {
      0% { transform: translateY(-10vh) translateX(0px) rotate(0deg); opacity: 0; }
      20% { opacity: 0.56; }
      80% { opacity: 0.56; }
      100% { transform: translateY(110vh) translateX(-44px) rotate(320deg); opacity: 0; }
    }

    #narrative-container {
      --hud-accent-rgb: 130, 52, 255;
      position: fixed;
      left: 50%;
      bottom: clamp(86px, 16vh, 178px);
      transform: translateX(-50%);
      z-index: 50;
      width: min(92vw, 1080px);
      text-align: center;
      pointer-events: none;
      transition: opacity 0.5s ease;
    }

    #narrative {
      display: inline-block;
      box-sizing: border-box;
      max-width: 100%;
      margin: 0;
      font-size: clamp(0.95rem, min(2.8vw, 5.2vh), 2.25rem);
      line-height: 1.2;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #f7ecff;
      padding: clamp(10px, 1.5vh, 18px) clamp(18px, 3.2vw, 48px);
      background: linear-gradient(180deg, rgba(12, 8, 22, 0.92) 0%, rgba(4, 3, 9, 0.96) 100%);
      border: max(2px, 0.22vh) solid rgba(var(--hud-accent-rgb), 0.86);
      border-radius: clamp(8px, 1vw, 14px);
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 0.55em rgba(var(--hud-accent-rgb), 0.65);
      box-shadow: 0 0 clamp(16px, 2.4vw, 44px) rgba(var(--hud-accent-rgb), 0.32),
        inset 0 0 clamp(12px, 1.8vw, 28px) rgba(var(--hud-accent-rgb), 0.16);
      transition: opacity 0.5s ease, border-color 0.35s ease, box-shadow 0.35s ease;
    }

    #narrative[data-tone="success"] { --hud-accent-rgb: 53, 224, 138; }

    #timer-container {
      position: fixed;
      bottom: 28px;
      left: 50%;
      transform: translateX(-50%);
      width: min(560px, 88vw);
      z-index: 50;
      pointer-events: none;
    }

    #progress-bar-bg {
      width: 100%;
      height: 8px;
      border-radius: 999px;
      background: rgba(8, 6, 16, 0.85);
      border: 1px solid rgba(var(--accent-rgb), 0.62);
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #5e1be6 0%, #a864ff 55%, #ffffff 100%);
      box-shadow: 0 0 14px rgba(130, 52, 255, 0.85);
      transition: width 0.12s linear;
    }

    .matrix-image {
      position: fixed;
      top: 0;
      left: 0;
      pointer-events: auto;
      will-change: transform, opacity;
      transform-origin: center center;
    }

    #loading-screen {
      --hud-accent-rgb: 130, 52, 255;
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: clamp(12px, 2.4vh, 26px);
      padding: clamp(16px, 6vw, 64px);
      text-align: center;
      background: #030207;
      color: rgb(var(--hud-accent-rgb));
      transition: opacity 0.45s ease;
    }

    #loading-title {
      font-size: clamp(1.05rem, min(3.4vw, 5.2vh), 2.5rem);
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #f7ecff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9), 0 0 0.6em rgba(var(--hud-accent-rgb), 0.85);
    }

    #loading-bar-bg {
      width: min(420px, 78vw);
      height: clamp(6px, 1.1vh, 11px);
      background: rgba(0, 0, 0, 0.72);
      border: 1px solid rgba(var(--hud-accent-rgb), 0.75);
      border-radius: 999px;
      overflow: hidden;
    }

    #loading-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.45), #f7ecff);
      box-shadow: 0 0 16px rgba(var(--accent-rgb), 0.88);
      transition: width 0.12s linear;
    }

    #loading-status {
      font-size: clamp(9px, 1.4vh, 12px);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(247, 236, 255, 0.72);
    }

    /* Boss-grade Kinetic Lane & Impact Circle VFX Warning Telegraphs */
    .telegraph {
      position: fixed;
      pointer-events: none;
      z-index: 9;
      box-sizing: border-box;
      will-change: transform, opacity;
    }

    .telegraph.lane {
      transform-origin: top center;
      border-left: 2px solid rgba(168, 100, 255, 0.95);
      border-right: 2px solid rgba(168, 100, 255, 0.95);
      background: linear-gradient(180deg, rgba(130, 52, 255, 0.28) 0%, rgba(130, 52, 255, 0.08) 100%);
      box-shadow: 0 0 22px rgba(130, 52, 255, 0.45), inset 0 0 16px rgba(168, 100, 255, 0.25);
      overflow: hidden;
    }

    .telegraph.lane.white {
      border-left-color: rgba(255, 255, 255, 0.95);
      border-right-color: rgba(255, 255, 255, 0.95);
      background: linear-gradient(180deg, rgba(247, 236, 255, 0.24) 0%, rgba(130, 52, 255, 0.08) 100%);
      box-shadow: 0 0 22px rgba(247, 236, 255, 0.42);
    }

    .telegraph.lane .telegraph-fill {
      position: absolute;
      inset: 0;
      transform-origin: top center;
      transform: scaleY(0);
      background: linear-gradient(180deg, rgba(247, 236, 255, 0.56) 0%, rgba(130, 52, 255, 0.28) 100%);
    }

    .telegraph.lane.locked {
      border-left-color: #ffffff;
      border-right-color: #ffffff;
      box-shadow: 0 0 38px rgba(168, 100, 255, 0.96), 0 0 16px #ffffff;
    }

    .telegraph.circle {
      border-radius: 50%;
      transform: translate(-50%, -50%);
      border: 2px dashed rgba(168, 100, 255, 0.95);
      background: radial-gradient(circle, rgba(130, 52, 255, 0.16) 0%, rgba(130, 52, 255, 0.03) 70%, transparent 100%);
      box-shadow: 0 0 20px rgba(130, 52, 255, 0.48), inset 0 0 16px rgba(168, 100, 255, 0.22);
    }

    .telegraph.circle .telegraph-fill {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      transform: scale(0.06);
      background: radial-gradient(circle, rgba(247, 236, 255, 0.36) 0%, rgba(130, 52, 255, 0.24) 72%, rgba(168, 100, 255, 0.62) 100%);
      border: 2px solid rgba(247, 236, 255, 0.9);
    }

    @media (max-width: 640px) {
      #narrative-container { bottom: clamp(82px, 15vh, 132px); width: 94vw; }
      #narrative { font-size: clamp(0.8rem, min(4.8vw, 4.4vh), 1.35rem); letter-spacing: 0.1em; padding: 8px 16px; }
    }
  </style>
</head>
<body data-ws-mimic-boss="true">
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="overlay"></div>
  <div id="flash-veil"></div>

  <div id="narrative-container">
    <div id="narrative">VOID SERAPH DESCENDS</div>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <div id="loading-screen">
    <div id="loading-title">UNRAVELING THE CHOIR</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status"></div>
  </div>

  <script>
    (function () {
      var root = document.documentElement;
      var screen = document.getElementById('loading-screen');
      var fill = document.getElementById('loading-bar-fill');
      var status = document.getElementById('loading-status');
      var done = false;

      root.setAttribute('data-boss-load', 'loading');
      if (screen) screen.setAttribute('data-boss-state', 'loading');

      window.WPBossLoading = {
        ready: false,
        setProgress: function (fraction) {
          if (fill) fill.style.width = (Math.max(0, Math.min(1, fraction || 0)) * 100) + '%';
        },
        setStatus: function (text) {
          if (status) status.textContent = text;
        },
        finish: function () {
          if (done) return;
          done = true;
          this.ready = true;
          this.setProgress(1);
          root.setAttribute('data-boss-load', 'ready');
          if (screen) {
            screen.setAttribute('data-boss-state', 'ready');
            screen.style.opacity = '0';
            setTimeout(function () {
              if (screen.parentNode) screen.parentNode.removeChild(screen);
              else screen.style.display = 'none';
            }, 460);
          }
          try { window.dispatchEvent(new CustomEvent('wp-boss-ready')); } catch (e) {}
          try { window.postMessage({ action: 'WS_BOSS_READY', source: 'boss-page' }, '*'); } catch (e) {}
        }
      };
    })();
  </script>

  <script>
    var wpDt = 0;
    var wpStep = 1;

    window.WPBossTime = (function () {
      var FRAME = 1 / 60;
      var MAX_DT = 0.1;
      var MAX_SCALE = 64;
      var MAX_STEPS = 12;
      var last = 0;
      var clock = { dt: 0, step: 1, frames: 0, embedded: false, paused: false, scale: 1, wall: 0 };

      function stampOf(now) {
        if (typeof now === 'number' && now > 0) return now;
        if (window.performance && typeof performance.now === 'function') return performance.now();
        return Date.now();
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
        var paused = false;
        if (embedded) {
          scale = Number(game.timeScale);
          if (!isFinite(scale) || scale === 0) scale = 1;
          if (scale < 0) scale = 0;
          if (scale > MAX_SCALE) scale = MAX_SCALE;
          paused = game.paused === true;
        }

        var dt = wall * scale;
        if (dt > MAX_STEPS * FRAME) dt = MAX_STEPS * FRAME;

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

      function crossed(value, every) {
        if (!(every > 0)) return false;
        return Math.floor(value / every) !== Math.floor((value - wpStep) / every);
      }

      function reset() {
        last = 0;
        clock.dt = 0;
        clock.step = 1;
        clock.frames = 0;
        wpDt = 0;
        wpStep = 1;
      }

      return { tick: tick, reset: reset, crossed: crossed, clock: clock, FRAME: FRAME, MAX_DT: MAX_DT, MAX_SCALE: MAX_SCALE, MAX_STEPS: MAX_STEPS };
    })();
  </script>

  <!-- Bit-Faithful Rigged 68-Frame Void Seraph Payload (MV3-CSP Safe Assignment) -->
  <script>window.__VOID_SERAPH_DATA__ = JSON.parse(${encodedPayloadJsArg});</script>

  <script>
    (function () {
      const DATA = window.__VOID_SERAPH_DATA__;
      const INKS = DATA.meta.inks;
      const TOTAL_DURATION = DATA.meta.totalDuration || 330;
      const MONO_STACK = '"JetBrains Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace';

      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');
      const narrEl = document.getElementById('narrative');
      const progBar = document.getElementById('progress-bar-fill');

      const BASE_W = 1280;
      const BASE_H = 720;
      canvas.width = BASE_W;
      canvas.height = BASE_H;

      // Ambient manga ink & violet petals
      for (let i = 0; i < 24; i++) {
        const p = document.createElement('div');
        p.className = 'ink-petal';
        p.style.left = (Math.random() * 100).toFixed(2) + 'vw';
        p.style.animationDuration = (6 + Math.random() * 9).toFixed(2) + 's';
        p.style.animationDelay = (Math.random() * 9).toFixed(2) + 's';
        if (i % 3 === 0) {
          p.style.background = '#ffffff';
          p.style.boxShadow = '0 0 10px #d2a6ff';
        }
        document.body.appendChild(p);
      }

      // Custom rendered manga-ink & electric-violet projectile sprites (no generic off-theme icons!)
      const spriteCache = {};
      (function bakeProjectileSprites() {
        const makeSprite = (drawFn) => {
          const s = 144;
          const off = document.createElement('canvas');
          off.width = s;
          off.height = s;
          drawFn(off.getContext('2d'), s);
          return off.toDataURL('image/png');
        };

        // 0: Electric-violet thread spear
        spriteCache.threadSpear = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#8234ff';
          o.shadowBlur = 18;
          o.fillStyle = '#a864ff';
          o.beginPath();
          o.moveTo(58, 0);
          o.lineTo(12, -13);
          o.lineTo(-56, 0);
          o.lineTo(12, 13);
          o.closePath();
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.moveTo(52, 0);
          o.lineTo(14, -5);
          o.lineTo(-34, 0);
          o.lineTo(14, 5);
          o.closePath();
          o.fill();
          o.restore();
        });

        // 1: Floating white manga crystal shard (from the Seraph's upturned left palm!)
        spriteCache.whiteShard = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#a864ff';
          o.shadowBlur = 20;
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.moveTo(0, -48);
          o.lineTo(26, -6);
          o.lineTo(0, 48);
          o.lineTo(-26, -6);
          o.closePath();
          o.fill();
          o.strokeStyle = '#8234ff';
          o.lineWidth = 4;
          o.stroke();
          o.restore();
        });

        // 2: Halo beam plasma bolt
        spriteCache.beamBolt = makeSprite((o, s) => {
          const c = s / 2;
          const g = o.createRadialGradient(c, c, 4, c, c, 54);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, '#d2a6ff');
          g.addColorStop(0.7, 'rgba(130,52,255,0.65)');
          g.addColorStop(1, 'rgba(130,52,255,0)');
          o.fillStyle = g;
          o.beginPath();
          o.arc(c, c, 54, 0, Math.PI * 2);
          o.fill();
        });

        // 3: Falling black-and-violet manga ink blade
        spriteCache.inkBlade = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#8234ff';
          o.shadowBlur = 16;
          o.fillStyle = '#0a0614';
          o.strokeStyle = '#f7ecff';
          o.lineWidth = 4;
          o.beginPath();
          o.moveTo(0, 56);
          o.lineTo(18, -12);
          o.lineTo(0, -54);
          o.lineTo(-18, -12);
          o.closePath();
          o.fill();
          o.stroke();
          o.strokeStyle = '#8234ff';
          o.lineWidth = 3;
          o.beginPath();
          o.moveTo(0, -40);
          o.lineTo(0, 44);
          o.stroke();
          o.restore();
        });

        // 4: Itano Circus Homing Needle (nose points along +X so velocity angle aligns cleanly)
        spriteCache.homingNeedle = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#9b52ff';
          o.shadowBlur = 18;
          o.fillStyle = '#8234ff';
          o.beginPath();
          o.moveTo(58, 0);
          o.lineTo(-10, -14);
          o.lineTo(-46, -6);
          o.lineTo(-30, 0);
          o.lineTo(-46, 6);
          o.lineTo(-10, 14);
          o.closePath();
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.moveTo(54, 0);
          o.lineTo(-2, -6);
          o.lineTo(-26, 0);
          o.lineTo(-2, 6);
          o.closePath();
          o.fill();
          o.restore();
        });

        // 5: Geometric Bullet Dance Celestial 4-Point Star
        spriteCache.roseStar = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#a864ff';
          o.shadowBlur = 18;
          o.fillStyle = '#d2a6ff';
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4;
            const r = i % 2 === 0 ? 48 : 16;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (i === 0) o.moveTo(px, py);
            else o.lineTo(px, py);
          }
          o.closePath();
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const ang = (i * Math.PI) / 4;
            const r = i % 2 === 0 ? 32 : 9;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (i === 0) o.moveTo(px, py);
            else o.lineTo(px, py);
          }
          o.closePath();
          o.fill();
          o.restore();
        });

        // 6: Exact Shape Detonation Fracture Sigil (crisp 4-point star-spark hitbox inside snapped polygons)
        spriteCache.shapeBurst = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          const g = o.createRadialGradient(0, 0, 2, 0, 0, 38);
          g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          g.addColorStop(0.35, 'rgba(182, 118, 255, 0.52)');
          g.addColorStop(1, 'rgba(120, 48, 255, 0)');
          o.fillStyle = g;
          o.beginPath();
          o.arc(0, 0, 38, 0, Math.PI * 2);
          o.fill();

          o.fillStyle = '#ffffff';
          o.strokeStyle = '#c88cff';
          o.lineWidth = 2.5;
          o.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rad = i % 2 === 0 ? 32 : 7;
            if (i === 0) o.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else o.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          o.closePath();
          o.fill();
          o.stroke();
          o.restore();
        });
      })();

      // Prebake all 68 bit-faithful rigged ASCII canvases
      const bakedBanks = { idle: [], threadLash: [], haloBeam: [], shardVolley: [], inkCataclysm: [] };
      const bankKeys = ['idle', 'threadLash', 'haloBeam', 'shardVolley', 'inkCataclysm'];

      function bakeFrame(enc) {
        const pad = 16;
        const wRatio = DATA.meta.monoWidthRatio || 0.60;
        const hRatio = DATA.meta.monoLineHeightRatio || 1.15;
        const cols = DATA.meta.cols || enc.w || 216;
        const rows = DATA.meta.rows || enc.h || 64;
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
          eye: enc.eye || [0.51, 0.22],
          halo: enc.halo || [0.51, 0.19],
          handL: enc.handL || [0.18, 0.28],
          handR: enc.handR || [0.82, 0.50],
          geom: { originX, originY, charW, lineH, w: enc.w, h: enc.h }
        };
      }

      // Full-Screen Living Wallpaper Layout (stationary, edge-to-edge monumental framing)
      let vw = Math.max(320, window.innerWidth || 1280);
      let vh = Math.max(240, window.innerHeight || 720);
      const layout = { dispW: BASE_W, dispH: BASE_H, displayScale: 1, arenaScale: 1, homeY: 360 };

      function computeLayout() {
        vw = Math.max(320, window.innerWidth || 1280);
        vh = Math.max(240, window.innerHeight || 720);
        fxCanvas.width = vw;
        fxCanvas.height = vh;

        const isPortrait = vw < vh;
        // Because the uncropped artwork inside BASE_W x BASE_H uses MODEL_FIT = 0.70,
        // scaling by ~1/0.74 makes the Void Seraph fill the entire screen like an animated wallpaper
        // while keeping halo, glowing violet eye, both palms, and sweeping gown grandly framed!
        const coverScale = isPortrait
          ? Math.max(vw / (BASE_W * 0.68), vh / (BASE_H * 0.82))
          : Math.max(vw / (BASE_W * 0.79), vh / (BASE_H * 0.79));
        const displayScale = Math.max(0.55, Math.min(3.2, coverScale));
        layout.displayScale = displayScale;
        layout.dispW = Math.round(BASE_W * displayScale);
        layout.dispH = Math.round(BASE_H * displayScale);
        layout.arenaScale = Math.max(0.52, Math.min(1.18, Math.min(vw / 1180, vh / 700)));
        layout.homeY = vh * 0.515;

        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
        canvas.style.left = (vw * 0.5).toFixed(1) + 'px';
        canvas.style.top = layout.homeY.toFixed(1) + 'px';
      }
      computeLayout();
      window.addEventListener('resize', computeLayout);

      // Void Seraph stands dead-still at viewport center like a living monumental wallpaper
      let bossX = vw * 0.5;
      let bossY = layout.homeY;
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
            if (!e || typeof e !== 'object') continue;
            const tag = e.type || e.id || e.name || e.kind;
            if (tag === 'MIMIC_CORE') {
              const hp = Number(typeof e.hp === 'number' ? e.hp : e.health);
              const maxHp = Number(typeof e.maxHp === 'number' ? e.maxHp : e.maxHealth);
              if (Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0) {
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
          const hp = Number(pairs[i][0]);
          const maxHp = Number(pairs[i][1]);
          if (Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0) {
            return Math.max(0, Math.min(1, hp / maxHp));
          }
        }
        return null;
      }

      let gameTime = 0;
      let standaloneTime = 0;
      let timelineStarted = false;
      let prePhaseActive = true;
      let isBossDead = false;
      let lastGameActive = false;
      let currentPhase = -1;
      let bossState = 'idle';
      let animBank = 'idle';
      let animIdx = 0;
      let animTimer = 0;
      let executeThrottle = 0;
      let nextAttackTime = 2.0;
      let flashAmt = 0;

      const mimics = [];
      const domTelegraphs = [];
      const shockRings = [];
      const threadWires = [];
      const chargeMotes = [];
      const pendingTimers = [];
      const activeShapes = [];
      const shapeFlashes = [];
      const formationGroups = [];
      const itanoPreviewArcs = [];
      const helixPreviewRails = [];
      const roseBlueprints = [];

      let prismRays = [];
      let prismLocked = false;
      let cradleBeat = 0;
      let itanoLockPos = { x: vw * 0.5, y: vh * 0.76 };
      let itanoWaveCount = 0;
      let roseWavesFired = 0;
      let prismVolleyCount = 0;
      let inkOrgDetonated = false;
      let helixSpawned = 0;

      const phases = [
        { time: 0, text: 'SACRED GEOMETRY: CATS CRADLE', pattern: 'thread_lash', cooldown: 2.8 },
        { time: 30, text: 'ITANO CIRCUS: CHOIR OF NEEDLES', pattern: 'shard_volley', cooldown: 3.0 },
        { time: 60, text: 'SERAPHIC ROSE: BULLET DANCE', pattern: 'halo_beam', cooldown: 3.2 },
        { time: 90, text: 'CALLIGRAPHY OF VOID', pattern: 'ink_cataclysm', cooldown: 3.2 },
        { time: 120, text: 'FRACTURED PRISM TRIANGLES', pattern: 'thread_lash', cooldown: 2.2 },
        { time: 150, text: 'SYMPHONY OF HOMING NEEDLES', pattern: 'shard_volley', cooldown: 2.2 },
        { time: 180, text: 'CONSTELLATION WALTZ', pattern: 'halo_beam', cooldown: 2.4 },
        { time: 210, text: 'LIVING INK BLOSSOMS', pattern: 'ink_cataclysm', cooldown: 2.4 },
        { time: 240, text: 'UNBOUND SERAPHIM', pattern: 'thread_lash', cooldown: 1.8 },
        { time: 270, text: 'CROWN OF OBLIVION', pattern: 'halo_beam', cooldown: 1.9 },
        { time: 300, text: 'FINAL CHORD OF VOID', pattern: 'ink_cataclysm', cooldown: 1.6 }
      ];

      function setFlash(amt, px, py) {
        flashAmt = Math.max(flashAmt, amt);
        document.documentElement.style.setProperty('--flash-x', Math.max(0, Math.min(100, (px / Math.max(1, vw)) * 100)).toFixed(1) + '%');
        document.documentElement.style.setProperty('--flash-y', Math.max(0, Math.min(100, (py / Math.max(1, vh)) * 100)).toFixed(1) + '%');
      }

      function getCurrentEntry() {
        const list = bakedBanks[animBank] || bakedBanks.idle;
        if (!list.length) return null;
        return list[Math.max(0, Math.min(list.length - 1, Math.floor(animIdx)))];
      }

      function mapAnchor(anchorNorm, fallbackX, fallbackY, clampPad) {
        const pad = clampPad == null ? 28 : clampPad;
        const entry = getCurrentEntry();
        let rx = bossX + fallbackX;
        let ry = bossY + fallbackY;
        if (entry && entry.geom && anchorNorm) {
          const g = entry.geom;
          const lx = (g.originX + anchorNorm[0] * g.w * g.charW - BASE_W * 0.5) * layout.displayScale;
          const ly = (g.originY + anchorNorm[1] * g.h * g.lineH - BASE_H * 0.5) * layout.displayScale;
          rx = bossX + lx;
          ry = bossY + ly;
        }
        return {
          x: Math.max(pad, Math.min(vw - pad, rx)),
          y: Math.max(pad, Math.min(vh - pad, ry))
        };
      }

      function getEyePos() {
        const e = getCurrentEntry();
        return mapAnchor(e && e.eye, 0, -vh * 0.30, 24);
      }

      function getHaloPos() {
        const e = getCurrentEntry();
        return mapAnchor(e && e.halo, 0, -vh * 0.36, 24);
      }

      function getHandLPos() {
        const e = getCurrentEntry();
        return mapAnchor(e && e.handL, -vw * 0.40, -vh * 0.24, 34);
      }

      function getHandRPos() {
        const e = getCurrentEntry();
        return mapAnchor(e && e.handR, vw * 0.40, vh * 0.02, 34);
      }

      // ---- Geometric & Organic Polygon Builders + Exact Point-in-Polygon Collision ----
      function buildTrianglePoly(cx, cy, radius, rot) {
        const pts = [];
        for (let i = 0; i < 3; i++) {
          const a = rot + (i * Math.PI * 2) / 3;
          pts.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
        }
        return pts;
      }

      function buildCrescentPoly(cx, cy, outerR, innerR, rot, arcSpan) {
        const pts = [];
        const steps = 16;
        const startA = rot - arcSpan * 0.5;
        for (let i = 0; i <= steps; i++) {
          const a = startA + (i / steps) * arcSpan;
          pts.push({ x: cx + Math.cos(a) * outerR, y: cy + Math.sin(a) * outerR });
        }
        // Offset inner concave arc slightly toward outer side so tips taper razor-sharp!
        const tip0 = pts[0];
        const tip1 = pts[pts.length - 1];
        const midA = rot;
        const inCx = cx + Math.cos(midA) * (outerR - innerR) * 0.42;
        const inCy = cy + Math.sin(midA) * (outerR - innerR) * 0.42;
        for (let i = steps - 1; i >= 1; i--) {
          const t = i / steps;
          const a = startA + t * arcSpan;
          const r = innerR + (outerR - innerR) * Math.pow(Math.abs(t - 0.5) * 2, 2.1) * 0.85;
          pts.push({ x: inCx + Math.cos(a) * r * 0.92, y: inCy + Math.sin(a) * r * 0.92 });
        }
        void tip0;
        void tip1;
        return pts;
      }

      function buildOrganicInkPoly(cx, cy, baseR, seed) {
        const pts = [];
        const steps = 36;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const mod = 1 + 0.25 * Math.sin(3 * a + seed) + 0.14 * Math.cos(5 * a - seed * 1.4) + 0.07 * Math.sin(2 * a + seed * 0.7);
          const r = baseR * mod;
          pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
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

      function queueInstantShape(kind, pts, cx, cy, warnFrames, accentColor) {
        activeShapes.push({
          kind,
          pts,
          cx,
          cy,
          warnFrames,
          maxWarn: warnFrames,
          detonated: false,
          accentColor: accentColor || '#a864ff'
        });
      }

      function detonateShape(shape) {
        if (shape.detonated || isBossDead) return;
        shape.detonated = true;
        shapeFlashes.push({
          kind: shape.kind,
          pts: shape.pts,
          cx: shape.cx,
          cy: shape.cy,
          life: 24,
          maxLife: 24,
          accentColor: shape.accentColor
        });
        setFlash(0.46, shape.cx, shape.cy);
        shockRings.push({ x: shape.cx, y: shape.cy, r0: 18, r1: 165 * layout.arenaScale, life: 22, maxLife: 22, color: '#ffffff' });

        // Compute tight bounding box and place exact brief Purgatory hitboxes strictly INSIDE the polygon!
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < shape.pts.length; i++) {
          const p = shape.pts[i];
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        const cell = Math.max(46, Math.round(58 * layout.arenaScale));
        let spawned = 0;
        for (let gy = minY + cell * 0.45; gy <= maxY - cell * 0.25 && spawned < 18; gy += cell) {
          for (let gx = minX + cell * 0.45; gx <= maxX - cell * 0.25 && spawned < 18; gx += cell) {
            if (pointInPoly(gx, gy, shape.pts)) {
              spawnProjectile('shape_burst', gx, gy, 0, 0, { life: 15, size: Math.round(54 * layout.arenaScale), spin: 0.16 });
              spawned++;
            }
          }
        }
        if (spawned === 0 && pointInPoly(shape.cx, shape.cy, shape.pts)) {
          spawnProjectile('shape_burst', shape.cx, shape.cy, 0, 0, { life: 15, size: Math.round(64 * layout.arenaScale), spin: 0.16 });
        }
      }

      function spawnLaneWarning(x, y, angle, length, widthPx, cls) {
        const el = document.createElement('div');
        el.className = 'telegraph lane' + (cls ? ' ' + cls : '');
        el.style.left = (x - widthPx * 0.5) + 'px';
        el.style.top = y + 'px';
        el.style.width = widthPx + 'px';
        el.style.height = Math.round(length) + 'px';
        el.style.transform = 'rotate(' + (angle - Math.PI * 0.5).toFixed(4) + 'rad)';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);
        const obj = { el, fill };
        domTelegraphs.push(obj);
        return obj;
      }

      function spawnCircleWarning(x, y, radiusPx, durationMs) {
        const el = document.createElement('div');
        el.className = 'telegraph circle';
        const d = Math.round(radiusPx * 2);
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.style.width = d + 'px';
        el.style.height = d + 'px';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);
        const obj = { el, fill, life: durationMs / 16.6667, maxLife: durationMs / 16.6667, isCircle: true };
        domTelegraphs.push(obj);
        return obj;
      }

      function removeDomTelegraph(obj) {
        if (!obj) return;
        if (obj.el && obj.el.isConnected) obj.el.remove();
        const idx = domTelegraphs.indexOf(obj);
        if (idx >= 0) domTelegraphs.splice(idx, 1);
      }

      function spawnProjectile(kind, ox, oy, angle, speed, opts) {
        if (isBossDead || mimics.length > 180) return null;
        const cfg = opts || {};
        const img = document.createElement('img');
        let src = spriteCache.whiteShard;
        let size = Math.round(78 * layout.arenaScale);
        let life = 260;
        let spin = 0;

        if (kind === 'homing_needle') {
          src = spriteCache.homingNeedle;
          size = Math.round(76 * layout.arenaScale);
          life = 210;
        } else if (kind === 'rose_star') {
          src = spriteCache.roseStar;
          size = Math.round(62 * layout.arenaScale);
          life = 240;
          spin = 0.08;
        } else if (kind === 'shape_burst') {
          src = spriteCache.shapeBurst;
          size = Math.round(58 * layout.arenaScale);
          life = 15;
          spin = 0.14;
        } else if (kind === 'thread_spear') {
          src = spriteCache.threadSpear;
          size = Math.round(92 * layout.arenaScale);
          life = 140;
        } else if (kind === 'white_shard') {
          src = spriteCache.whiteShard;
          size = Math.round(64 * layout.arenaScale);
          life = 240;
          spin = 0.11;
        } else if (kind === 'beam_bolt') {
          src = spriteCache.beamBolt;
          size = Math.round(92 * layout.arenaScale);
          life = 68;
        } else if (kind === 'ink_blade') {
          src = spriteCache.inkBlade;
          size = Math.round(72 * layout.arenaScale);
          life = 220;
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
          behavior: cfg.behavior || 'linear',
          trail: cfg.trail ? [{ x: ox, y: oy }] : null,
          // Itano Circus homing params
          curlDir: cfg.curlDir || 1,
          curlDur: cfg.curlDur || 24,
          homingEnd: cfg.homingEnd || 82,
          curSpeed: speed * layout.arenaScale,
          maxSpeed: (cfg.maxSpeed || 13.4) * layout.arenaScale,
          maxTurn: cfg.maxTurn || 0.052,
          lockReleased: false,
          // Bullet Dance formation params
          group: cfg.group || null,
          localX: cfg.localX || 0,
          localY: cfg.localY || 0,
          // Braided Helix Waltz params
          helixDir: cfg.helixDir || 1,
          helixSpeed: (cfg.helixSpeed || 8.4) * layout.arenaScale,
          helixBaseY: cfg.helixBaseY || oy,
          helixAmp: cfg.helixAmp || 72 * layout.arenaScale,
          helixFreq: cfg.helixFreq || 0.011,
          helixPhase: cfg.helixPhase || 0,
          helixStartX: ox
        };
        mimics.push(m);
        return m;
      }

      // Spawns an intact rotating geometric formation (Triangle or Diamond constellation!)
      function spawnGeometricFormation(shapeKind, ox, oy, dirAngle, speed, radiusPx, rotSpeed) {
        const grp = {
          cx: ox,
          cy: oy,
          vx: Math.cos(dirAngle) * speed * layout.arenaScale,
          vy: Math.sin(dirAngle) * speed * layout.arenaScale,
          rot: dirAngle,
          rotSpeed: rotSpeed || 0.045,
          pulsePhase: 0,
          life: 210
        };
        formationGroups.push(grp);

        const localPts = [];
        if (shapeKind === 'triangle') {
          // 3 vertices + 3 edge midpoints = unmistakable glowing flying triangle!
          const verts = [];
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3;
            verts.push({ x: Math.cos(a) * radiusPx, y: Math.sin(a) * radiusPx });
          }
          for (let i = 0; i < 3; i++) {
            const v0 = verts[i];
            const v1 = verts[(i + 1) % 3];
            localPts.push(v0);
            localPts.push({ x: (v0.x + v1.x) * 0.5, y: (v0.y + v1.y) * 0.5 });
          }
        } else {
          // Diamond Kite formation (4 vertices + 2 inner stars)
          localPts.push(
            { x: radiusPx * 1.15, y: 0 },
            { x: 0, y: radiusPx * 0.72 },
            { x: -radiusPx * 1.15, y: 0 },
            { x: 0, y: -radiusPx * 0.72 },
            { x: radiusPx * 0.45, y: 0 },
            { x: -radiusPx * 0.45, y: 0 }
          );
        }

        for (let i = 0; i < localPts.length; i++) {
          const lp = localPts[i];
          spawnProjectile('rose_star', ox + lp.x, oy + lp.y, dirAngle, 0, {
            behavior: 'formation',
            group: grp,
            localX: lp.x,
            localY: lp.y,
            life: 210,
            size: Math.round(52 * layout.arenaScale)
          });
        }
      }

      function clearDynamicEntities() {
        while (mimics.length) {
          const m = mimics.pop();
          if (m.el && m.el.isConnected) m.el.remove();
        }
        while (pendingTimers.length) clearTimeout(pendingTimers.pop());
        while (domTelegraphs.length) {
          const t = domTelegraphs.pop();
          if (t && t.el && t.el.isConnected) t.el.remove();
        }
        activeShapes.length = 0;
        shapeFlashes.length = 0;
        formationGroups.length = 0;
        itanoPreviewArcs.length = 0;
        helixPreviewRails.length = 0;
        roseBlueprints.length = 0;
        prismRays = [];
        prismLocked = false;
        cradleBeat = 0;
        itanoWaveCount = 0;
        roseWavesFired = 0;
        prismVolleyCount = 0;
        inkOrgDetonated = false;
        helixSpawned = 0;
        shockRings.length = 0;
        threadWires.length = 0;
        chargeMotes.length = 0;
        document.querySelector('.overlay').style.opacity = '0.9';
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearDynamicEntities();
        executeThrottle = 0;
        if (pat === 'thread_lash') {
          bossState = 'cradle_geometry';
          animBank = 'threadLash';
          animIdx = 0;
          cradleBeat = 0;
        } else if (pat === 'halo_beam') {
          bossState = 'rose_dance';
          animBank = 'haloBeam';
          animIdx = 0;
          prismLocked = false;
          roseWavesFired = 0;
          prismVolleyCount = 0;
        } else if (pat === 'shard_volley') {
          bossState = 'itano_circus';
          animBank = 'shardVolley';
          animIdx = 0;
          itanoWaveCount = 0;
        } else if (pat === 'ink_cataclysm') {
          bossState = 'ink_calligraphy';
          animBank = 'inkCataclysm';
          animIdx = 0;
          inkOrgDetonated = false;
          helixSpawned = 0;
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearDynamicEntities();
        canvas.style.opacity = '0.26';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.innerText = 'THE THREADS FALL SILENT';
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
        animTimer = 0;
        executeThrottle = 0;
        nextAttackTime = 2.0;
        bossX = vw * 0.5;
        bossY = layout.homeY;
        clearDynamicEntities();
        canvas.style.opacity = '1';
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        canvas.style.display = '';
        if (progBar) progBar.style.width = '0%';
        if (narrEl) {
          narrEl.innerText = 'VOID SERAPH DESCENDS';
          delete narrEl.dataset.tone;
        }
        window.WPBossTime.reset();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function tracePolyPath(c, pts) {
        if (!pts || pts.length < 3) return;
        c.beginPath();
        c.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
        c.closePath();
      }

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // 1. Expanding violet/white shockwave rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const s = shockRings[i];
          s.life -= step;
          const prog = 1 - Math.max(0, s.life / s.maxLife);
          const rad = s.r0 + (s.r1 - s.r0) * prog;
          fxCtx.save();
          fxCtx.globalAlpha = (1 - prog) * 0.88;
          fxCtx.strokeStyle = s.color || '#a864ff';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 16;
          fxCtx.lineWidth = Math.max(1.5, (1 - prog) * 5);
          fxCtx.beginPath();
          fxCtx.arc(s.x, s.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (s.life <= 0) shockRings.splice(i, 1);
        }

        // 2. Active snapped electric-violet thread wires connecting palms to geometric shapes
        for (let i = threadWires.length - 1; i >= 0; i--) {
          const w = threadWires[i];
          w.life -= step;
          const alpha = Math.max(0, w.life / w.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = alpha;
          fxCtx.strokeStyle = '#8234ff';
          fxCtx.shadowColor = '#a864ff';
          fxCtx.shadowBlur = 18;
          fxCtx.lineWidth = 7 * alpha * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.moveTo(w.x0, w.y0);
          fxCtx.lineTo(w.x1, w.y1);
          fxCtx.stroke();
          fxCtx.strokeStyle = '#ffffff';
          fxCtx.lineWidth = 2.2 * alpha * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.moveTo(w.x0, w.y0);
          fxCtx.lineTo(w.x1, w.y1);
          fxCtx.stroke();
          fxCtx.restore();
          if (w.life <= 0) threadWires.splice(i, 1);
        }

        // 3. Converging charge motes into Halo & Violet Eye
        for (let i = chargeMotes.length - 1; i >= 0; i--) {
          const cm = chargeMotes[i];
          cm.life -= step;
          const orig = getEyePos();
          const prog = 1 - Math.max(0, cm.life / cm.maxLife);
          const d = cm.dist * (1 - prog);
          const mx = orig.x + Math.cos(cm.ang + prog * 1.4) * d;
          const my = orig.y + Math.sin(cm.ang + prog * 1.4) * d;
          fxCtx.save();
          fxCtx.globalAlpha = Math.sin(prog * Math.PI) * 0.92;
          fxCtx.fillStyle = cm.white ? '#ffffff' : '#c48bff';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 12;
          fxCtx.beginPath();
          fxCtx.arc(mx, my, (2.2 + (1 - prog) * 3) * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (cm.life <= 0) chargeMotes.splice(i, 1);
        }

        // 4. ACCURATE GEOMETRIC & ORGANIC SHAPE TELEGRAPHS (Triangles, Crescents, Organic Ink-Blossoms!)
        for (let i = activeShapes.length - 1; i >= 0; i--) {
          const sh = activeShapes[i];
          sh.warnFrames -= step;
          const prog = 1 - Math.max(0, sh.warnFrames / sh.maxWarn);
          const nearSnap = prog > 0.78;

          fxCtx.save();
          // Translucent accurate fill showing exact danger zone
          tracePolyPath(fxCtx, sh.pts);
          fxCtx.fillStyle = nearSnap
            ? 'rgba(247, 236, 255, ' + (0.24 + (prog - 0.78) * 0.9).toFixed(3) + ')'
            : 'rgba(130, 52, 255, ' + (0.07 + prog * 0.21).toFixed(3) + ')';
          fxCtx.fill();

          // Subtle clipped manga diagonal crosshatching inside the warning shape
          fxCtx.save();
          tracePolyPath(fxCtx, sh.pts);
          fxCtx.clip();
          fxCtx.strokeStyle = nearSnap ? 'rgba(255,255,255,0.28)' : 'rgba(168,100,255,0.22)';
          fxCtx.lineWidth = 1.2;
          const hatchStep = 18;
          for (let h = -vh; h < vw + vh; h += hatchStep) {
            fxCtx.beginPath();
            fxCtx.moveTo(h, 0);
            fxCtx.lineTo(h - vh * 0.65, vh);
            fxCtx.stroke();
          }
          fxCtx.restore();

          // Crisp accurate outer perimeter contour
          tracePolyPath(fxCtx, sh.pts);
          fxCtx.strokeStyle = nearSnap ? '#ffffff' : sh.accentColor;
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = nearSnap ? 22 : 12;
          fxCtx.lineWidth = nearSnap ? 3.4 : 2.2;
          fxCtx.setLineDash(nearSnap ? [] : [12, 8]);
          fxCtx.stroke();
          fxCtx.setLineDash([]);

          // Shrinking inner echo contour counting down visually to exact detonation (scale 1 -> 0)
          const innerScale = Math.max(0.04, 1 - prog);
          fxCtx.beginPath();
          for (let k = 0; k < sh.pts.length; k++) {
            const px = sh.cx + (sh.pts[k].x - sh.cx) * innerScale;
            const py = sh.cy + (sh.pts[k].y - sh.cy) * innerScale;
            if (k === 0) fxCtx.moveTo(px, py);
            else fxCtx.lineTo(px, py);
          }
          fxCtx.closePath();
          fxCtx.strokeStyle = nearSnap ? '#ffffff' : '#d2a6ff';
          fxCtx.globalAlpha = 0.55 + prog * 0.45;
          fxCtx.lineWidth = 1.8;
          fxCtx.stroke();

          // Glowing vertex rune markers for triangles
          if (sh.kind === 'triangle') {
            fxCtx.fillStyle = '#ffffff';
            for (let k = 0; k < sh.pts.length; k++) {
              const p = sh.pts[k];
              fxCtx.beginPath();
              fxCtx.arc(p.x, p.y, 4.5 * layout.arenaScale, 0, Math.PI * 2);
              fxCtx.fill();
            }
          }
          fxCtx.restore();

          if (sh.warnFrames <= 0) {
            detonateShape(sh);
            activeShapes.splice(i, 1);
          }
        }

        // 5. DETONATED SHAPE FLASH BURSTS (Razor Manga Ink-Violet Instant Cutouts)
        for (let i = shapeFlashes.length - 1; i >= 0; i--) {
          const sf = shapeFlashes[i];
          sf.life -= step;
          const alpha = Math.max(0, sf.life / sf.maxLife);
          const expand = 1 + (1 - alpha) * 0.08;
          fxCtx.save();
          tracePolyPath(fxCtx, sf.pts);
          fxCtx.fillStyle = sf.kind === 'organic'
            ? 'rgba(14, 6, 30, ' + (alpha * 0.86).toFixed(3) + ')'
            : 'rgba(247, 236, 255, ' + (alpha * 0.78).toFixed(3) + ')';
          fxCtx.fill();

          fxCtx.strokeStyle = '#ffffff';
          fxCtx.shadowColor = '#9b52ff';
          fxCtx.shadowBlur = 26;
          fxCtx.lineWidth = (2 + alpha * 6) * layout.arenaScale;
          fxCtx.stroke();

          // Expanding outer silhouette echo
          fxCtx.globalAlpha = alpha * 0.72;
          fxCtx.beginPath();
          for (let k = 0; k < sf.pts.length; k++) {
            const px = sf.cx + (sf.pts[k].x - sf.cx) * expand;
            const py = sf.cy + (sf.pts[k].y - sf.cy) * expand;
            if (k === 0) fxCtx.moveTo(px, py);
            else fxCtx.lineTo(px, py);
          }
          fxCtx.closePath();
          fxCtx.strokeStyle = '#a864ff';
          fxCtx.lineWidth = 2.4;
          fxCtx.stroke();
          fxCtx.restore();
          if (sf.life <= 0) shapeFlashes.splice(i, 1);
        }

        // 6. ITANO CIRCUS LAUNCH ARC TELEGRAPHS & PLAYER LOCK-ON RETICLE
        for (let i = itanoPreviewArcs.length - 1; i >= 0; i--) {
          const arc = itanoPreviewArcs[i];
          arc.life -= step;
          const prog = 1 - Math.max(0, arc.life / arc.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = Math.sin(prog * Math.PI) * 0.82;
          fxCtx.strokeStyle = prog > 0.65 ? '#ffffff' : '#c48bff';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 12;
          fxCtx.lineWidth = 2;
          fxCtx.setLineDash([8, 7]);
          fxCtx.beginPath();
          fxCtx.moveTo(arc.x0, arc.y0);
          fxCtx.quadraticCurveTo(arc.cx, arc.cy, arc.x1, arc.y1);
          fxCtx.stroke();
          fxCtx.restore();
          if (arc.life <= 0) itanoPreviewArcs.splice(i, 1);
        }

        if (bossState === 'itano_circus' && executeThrottle < 42) {
          const prog = Math.min(1, executeThrottle / 36);
          const locked = prog > 0.75;
          const r = (58 - prog * 28) * layout.arenaScale;
          fxCtx.save();
          fxCtx.translate(itanoLockPos.x, itanoLockPos.y);
          fxCtx.rotate(prog * Math.PI * 0.75);
          fxCtx.strokeStyle = locked ? '#ffffff' : '#c48bff';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 16;
          fxCtx.lineWidth = locked ? 3 : 2;
          fxCtx.beginPath();
          fxCtx.moveTo(0, -r);
          fxCtx.lineTo(r, 0);
          fxCtx.lineTo(0, r);
          fxCtx.lineTo(-r, 0);
          fxCtx.closePath();
          fxCtx.stroke();
          fxCtx.beginPath();
          fxCtx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
        }

        // 7. SERAPHIC ROSE MATHEMATICAL MANDALA BLUEPRINT TELEGRAPHS (r = cos(3θ) + Triangle Wireframes)
        for (let i = roseBlueprints.length - 1; i >= 0; i--) {
          const rb = roseBlueprints[i];
          rb.life -= step;
          const prog = 1 - Math.max(0, rb.life / rb.maxLife);
          const rad = rb.radius * (0.42 + prog * 0.58);
          fxCtx.save();
          fxCtx.globalAlpha = Math.sin(prog * Math.PI) * 0.86;
          fxCtx.strokeStyle = prog > 0.7 ? '#ffffff' : '#c48bff';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 14;
          fxCtx.lineWidth = 2;
          fxCtx.beginPath();
          for (let s = 0; s <= 72; s++) {
            const a = (s / 72) * Math.PI * 2;
            const rr = rad * (0.42 + 0.58 * Math.abs(Math.cos(3 * (a + rb.rot + prog * 0.6))));
            const px = rb.x + Math.cos(a) * rr;
            const py = rb.y + Math.sin(a) * rr;
            if (s === 0) fxCtx.moveTo(px, py);
            else fxCtx.lineTo(px, py);
          }
          fxCtx.closePath();
          fxCtx.stroke();

          // Rotating equilateral triangle blueprint showing formation spawn vertices!
          const tri = buildTrianglePoly(rb.x, rb.y, rad * 0.92, rb.rot - prog * 1.1);
          tracePolyPath(fxCtx, tri);
          fxCtx.setLineDash([9, 7]);
          fxCtx.strokeStyle = '#ffffff';
          fxCtx.stroke();
          fxCtx.restore();
          if (rb.life <= 0) roseBlueprints.splice(i, 1);
        }

        // 8. 3-RAY PRISM FAN WARNINGS & ACTIVE INCANDESCENT EYE BEAMS (Attack 3 Act 2)
        if (prismRays.length > 0 && (bossState === 'rose_dance' || bossState === 'prism_fire')) {
          const orig = getEyePos();
          const reach = Math.hypot(vw, vh) * 1.15;
          if (bossState === 'rose_dance') {
            const warnProg = Math.max(0, Math.min(1, (executeThrottle - 72) / 50));
            fxCtx.save();
            for (let ri = 0; ri < prismRays.length; ri++) {
              const ang = prismRays[ri];
              const cosA = Math.cos(ang);
              const sinA = Math.sin(ang);
              const px = -sinA;
              const py = cosA;
              const halfW = Math.max(6, (30 - warnProg * 14) * layout.arenaScale);
              fxCtx.fillStyle = prismLocked
                ? 'rgba(247, 236, 255, 0.24)'
                : 'rgba(130, 52, 255, ' + (0.08 + warnProg * 0.16).toFixed(3) + ')';
              fxCtx.beginPath();
              fxCtx.moveTo(orig.x + px * halfW, orig.y + py * halfW);
              fxCtx.lineTo(orig.x + cosA * reach + px * halfW, orig.y + sinA * reach + py * halfW);
              fxCtx.lineTo(orig.x + cosA * reach - px * halfW, orig.y + sinA * reach - py * halfW);
              fxCtx.lineTo(orig.x - px * halfW, orig.y - py * halfW);
              fxCtx.closePath();
              fxCtx.fill();

              fxCtx.strokeStyle = prismLocked ? '#ffffff' : '#c48bff';
              fxCtx.lineWidth = prismLocked ? 2.6 : 1.6;
              fxCtx.setLineDash(prismLocked ? [] : [12, 10]);
              fxCtx.beginPath();
              fxCtx.moveTo(orig.x, orig.y);
              fxCtx.lineTo(orig.x + cosA * reach, orig.y + sinA * reach);
              fxCtx.stroke();
              fxCtx.setLineDash([]);

              // Flowing chevron arrows along each prism lane
              const shift = (executeThrottle * 7) % 92;
              fxCtx.strokeStyle = prismLocked ? '#ffffff' : '#e5caff';
              fxCtx.lineWidth = 2;
              for (let k = 0; k < 8; k++) {
                const d = 64 + k * 92 + shift;
                if (d > reach) break;
                const cx = orig.x + cosA * d;
                const cy = orig.y + sinA * d;
                const hw = 13 * layout.arenaScale;
                fxCtx.beginPath();
                fxCtx.moveTo(cx - cosA * 10 + px * hw, cy - sinA * 10 + py * hw);
                fxCtx.lineTo(cx + cosA * 7, cy + sinA * 7);
                fxCtx.lineTo(cx - cosA * 10 - px * hw, cy - sinA * 10 - py * hw);
                fxCtx.stroke();
              }
            }
            fxCtx.restore();
          } else if (bossState === 'prism_fire') {
            const pulse = 1 + Math.sin(executeThrottle * 1.4) * 0.14;
            fxCtx.save();
            fxCtx.lineCap = 'round';
            for (let ri = 0; ri < prismRays.length; ri++) {
              const ang = prismRays[ri];
              const ex = orig.x + Math.cos(ang) * reach;
              const ey = orig.y + Math.sin(ang) * reach;
              fxCtx.strokeStyle = 'rgba(130, 52, 255, 0.56)';
              fxCtx.lineWidth = Math.max(20, 44 * layout.arenaScale * pulse);
              fxCtx.beginPath();
              fxCtx.moveTo(orig.x, orig.y);
              fxCtx.lineTo(ex, ey);
              fxCtx.stroke();

              fxCtx.strokeStyle = 'rgba(247, 236, 255, 0.96)';
              fxCtx.lineWidth = Math.max(8, 15 * layout.arenaScale * pulse);
              fxCtx.beginPath();
              fxCtx.moveTo(orig.x, orig.y);
              fxCtx.lineTo(ex, ey);
              fxCtx.stroke();
            }
            const g = fxCtx.createRadialGradient(orig.x, orig.y, 4, orig.x, orig.y, 68 * layout.arenaScale);
            g.addColorStop(0, 'rgba(255,255,255,0.99)');
            g.addColorStop(0.42, 'rgba(168,100,255,0.85)');
            g.addColorStop(1, 'rgba(130,52,255,0)');
            fxCtx.fillStyle = g;
            fxCtx.beginPath();
            fxCtx.arc(orig.x, orig.y, 68 * layout.arenaScale, 0, Math.PI * 2);
            fxCtx.fill();
            fxCtx.restore();
          }
        }

        // 9. BRAIDED DOUBLE-HELIX CALLIGRAPHY RAIL TELEGRAPHS (Attack 4 Act 2)
        for (let i = helixPreviewRails.length - 1; i >= 0; i--) {
          const hr = helixPreviewRails[i];
          hr.life -= step;
          const alpha = Math.min(1, hr.life / 20) * 0.72;
          fxCtx.save();
          fxCtx.globalAlpha = alpha;
          fxCtx.strokeStyle = hr.color || '#c48bff';
          fxCtx.lineWidth = 2;
          fxCtx.setLineDash([10, 8]);
          fxCtx.beginPath();
          for (let sx = 0; sx <= vw; sx += 22) {
            const sy = hr.baseY + Math.sin(sx * hr.freq + hr.phase) * hr.amp;
            if (sx === 0) fxCtx.moveTo(sx, sy);
            else fxCtx.lineTo(sx, sy);
          }
          fxCtx.stroke();
          fxCtx.restore();
          if (hr.life <= 0) helixPreviewRails.splice(i, 1);
        }

        // 10. ITANO CIRCUS LUMINOUS RIBBON CONTRAILS + FORMATION GEOMETRY LINKS!
        fxCtx.save();
        fxCtx.lineCap = 'round';
        fxCtx.lineJoin = 'round';
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (!m.trail || m.trail.length < 2) continue;
          // Outer neon electric-violet smoke-ribbon trail
          fxCtx.strokeStyle = m.behavior === 'itano_homing' ? 'rgba(155, 82, 255, 0.72)' : 'rgba(196, 139, 255, 0.52)';
          fxCtx.shadowColor = '#8234ff';
          fxCtx.shadowBlur = 12;
          fxCtx.lineWidth = (m.behavior === 'itano_homing' ? 6.5 : 4.2) * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.moveTo(m.trail[0].x, m.trail[0].y);
          for (let k = 1; k < m.trail.length; k++) fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
          fxCtx.stroke();

          // Crisp white inner contrail thread
          fxCtx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
          fxCtx.shadowBlur = 0;
          fxCtx.lineWidth = (m.behavior === 'itano_homing' ? 2.1 : 1.4) * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.moveTo(m.trail[0].x, m.trail[0].y);
          for (let k = 1; k < m.trail.length; k++) fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
          fxCtx.stroke();
        }

        // Draw delicate glowing constellation edges linking bullets inside each active geometric Formation!
        for (let gi = 0; gi < formationGroups.length; gi++) {
          const g = formationGroups[gi];
          const members = [];
          for (let mi = 0; mi < mimics.length; mi++) {
            if (mimics[mi].group === g) members.push(mimics[mi]);
          }
          if (members.length < 3) continue;
          fxCtx.strokeStyle = 'rgba(210, 166, 255, 0.42)';
          fxCtx.lineWidth = 1.6;
          fxCtx.beginPath();
          fxCtx.moveTo(members[0].x, members[0].y);
          for (let k = 1; k < members.length; k++) fxCtx.lineTo(members[k].x, members[k].y);
          fxCtx.closePath();
          fxCtx.stroke();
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
            gameTime = TOTAL_DURATION;
            cleanseAndHalt();
            return;
          }
          if (prePhaseActive && (timeElapsed > 0.5 || (hostHpRatio !== null && hostHpRatio < 0.999))) {
            prePhaseActive = false;
            timelineStarted = true;
            nextAttackTime = gameTime + 1.6;
          }
          gameTime = hostHpRatio !== null
            ? Math.max(0, Math.min(TOTAL_DURATION, Math.max(timeElapsed, (1 - hostHpRatio) * TOTAL_DURATION)))
            : timeElapsed;
        } else {
          if (lastGameActive) {
            lastGameActive = false;
            resetEncounter();
            return;
          }
          if (isShattered) {
            cleanseAndHalt();
            return;
          }
          if (isBossDead) return;
          standaloneTime += dt;
          if (prePhaseActive && standaloneTime >= 0.7) {
            prePhaseActive = false;
            timelineStarted = true;
            nextAttackTime = standaloneTime + 1.4;
          }
          if (timelineStarted && !prePhaseActive) gameTime = standaloneTime;
        }

        if (isBossDead) return;

        // Keep Void Seraph locked stationary at exact viewport center (living full-screen wallpaper!)
        bossX = vw * 0.5;
        bossY = layout.homeY;
        const pp = getPlayerPos();

        // Update circular DOM warning telegraphs
        for (let i = domTelegraphs.length - 1; i >= 0; i--) {
          const dtg = domTelegraphs[i];
          if (!dtg.isCircle) continue;
          dtg.life -= step;
          const prog = 1 - Math.max(0, dtg.life / dtg.maxLife);
          if (dtg.fill) {
            dtg.fill.style.transform = 'scale(' + (0.06 + prog * 0.94).toFixed(3) + ')';
            dtg.fill.style.opacity = (0.35 + prog * 0.65).toFixed(3);
          }
          if (dtg.life <= 0) {
            if (dtg.el && dtg.el.isConnected) dtg.el.remove();
            domTelegraphs.splice(i, 1);
          }
        }

        // ---- AI STATE MACHINE (4 Choreographed Signature Attacks + Full Rigged Animations) ----
        if (bossState === 'idle') {
          animBank = 'idle';
          animTimer += step;
          if (animTimer >= 4.4) {
            animTimer -= 4.4;
            animIdx = (animIdx + 1) % bakedBanks.idle.length;
          }
        } else if (bossState === 'cradle_geometry') {
          // ATTACK 1: SACRED GEOMETRY: CAT'S CRADLE (3-Beat Instant Triangles & Organic Sweeping Crescent!)
          animBank = 'threadLash';
          executeThrottle += step;
          const beatLen = 52;
          const beatProg = (executeThrottle % beatLen) / beatLen;
          animIdx = Math.min(bakedBanks.threadLash.length - 1, Math.floor(beatProg * bakedBanks.threadLash.length));

          const hl = getHandLPos();
          const hr = getHandRPos();
          const unitR = Math.min(vw, vh);

          if (cradleBeat === 0 && executeThrottle >= 1) {
            cradleBeat = 1;
            // Beat 1: Inverted Sacred Triangle anchored near player's quadrant with clear outer dodge space
            const cx = Math.max(vw * 0.22, Math.min(vw * 0.78, pp.x));
            const cy = Math.max(vh * 0.26, Math.min(vh * 0.78, pp.y));
            const tri = buildTrianglePoly(cx, cy, unitR * 0.25, Math.PI * 0.5);
            queueInstantShape('triangle', tri, cx, cy, 48, '#a864ff');
            threadWires.push({ x0: hl.x, y0: hl.y, x1: tri[0].x, y1: tri[0].y, life: 48, maxLife: 48 });
            threadWires.push({ x0: hr.x, y0: hr.y, x1: tri[1].x, y1: tri[1].y, life: 48, maxLife: 48 });
          } else if (cradleBeat === 1 && executeThrottle >= 52) {
            cradleBeat = 2;
            // Beat 2: Twin Interlocking Hourglass Triangles leaving an unmistakable vertical/horizontal safe lane!
            const r = unitR * 0.23;
            const leftTri = buildTrianglePoly(vw * 0.30, vh * 0.58, r, 0);
            const rightTri = buildTrianglePoly(vw * 0.70, vh * 0.58, r, Math.PI);
            queueInstantShape('triangle', leftTri, vw * 0.30, vh * 0.58, 48, '#c48bff');
            queueInstantShape('triangle', rightTri, vw * 0.70, vh * 0.58, 48, '#c48bff');
            threadWires.push({ x0: hl.x, y0: hl.y, x1: leftTri[0].x, y1: leftTri[0].y, life: 48, maxLife: 48 });
            threadWires.push({ x0: hr.x, y0: hr.y, x1: rightTri[0].x, y1: rightTri[0].y, life: 48, maxLife: 48 });
          } else if (cradleBeat === 2 && executeThrottle >= 104) {
            cradleBeat = 3;
            // Beat 3: Sweeping Organic Seraph Moon-Crescent curving gracefully around the player with safe inner concavity!
            const angToPlayer = Math.atan2(pp.y - vh * 0.52, pp.x - vw * 0.5);
            const cx = vw * 0.5;
            const cy = vh * 0.54;
            const cresc = buildCrescentPoly(cx, cy, unitR * 0.42, unitR * 0.27, angToPlayer, Math.PI * 1.12);
            queueInstantShape('crescent', cresc, cx + Math.cos(angToPlayer) * unitR * 0.34, cy + Math.sin(angToPlayer) * unitR * 0.34, 50, '#f0d8ff');
            const halo = getHaloPos();
            shockRings.push({ x: halo.x, y: halo.y, r0: 16, r1: 150 * layout.arenaScale, life: 28, maxLife: 28, color: '#ffffff' });
          }

          if (executeThrottle >= 166) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'itano_circus') {
          // ATTACK 2: ITANO CIRCUS: CHOIR OF HOMING NEEDLES (Looping Anime Homing Missiles + Ribbon Contrails!)
          animBank = 'shardVolley';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          animIdx = Math.floor((executeThrottle / 68) * bakedBanks.shardVolley.length * 1.6) % bakedBanks.shardVolley.length;

          if (prevTick === 0 && curTick >= 1) {
            itanoLockPos = { x: pp.x, y: pp.y };
            const hl = getHandLPos();
            const hr = getHandRPos();
            spawnCircleWarning(hl.x, hl.y, Math.round(44 * layout.arenaScale), 580);
            spawnCircleWarning(hr.x, hr.y, Math.round(44 * layout.arenaScale), 580);
            // Draw 10 sweeping Macross curved launch-arc previews from both palms!
            for (let k = 0; k < 5; k++) {
              const aL = -Math.PI * 0.85 + k * 0.28;
              itanoPreviewArcs.push({
                x0: hl.x, y0: hl.y,
                cx: hl.x + Math.cos(aL) * 190 * layout.arenaScale,
                cy: hl.y + Math.sin(aL) * 190 * layout.arenaScale,
                x1: itanoLockPos.x + (k - 2) * 34, y1: itanoLockPos.y,
                life: 36, maxLife: 36
              });
              const aR = -Math.PI * 0.15 - k * 0.28;
              itanoPreviewArcs.push({
                x0: hr.x, y0: hr.y,
                cx: hr.x + Math.cos(aR) * 190 * layout.arenaScale,
                cy: hr.y + Math.sin(aR) * 190 * layout.arenaScale,
                x1: itanoLockPos.x + (k - 2) * 34, y1: itanoLockPos.y,
                life: 36, maxLife: 36
              });
            }
          }
          if (executeThrottle < 28) {
            itanoLockPos.x += (pp.x - itanoLockPos.x) * 0.16;
            itanoLockPos.y += (pp.y - itanoLockPos.y) * 0.16;
          }

          // Launch 2 staggered Macross pod ripples (14 homing needles total, frame-rate independent!)
          while (itanoWaveCount < 14 && executeThrottle >= 36 + itanoWaveCount * 4) {
            const idx = itanoWaveCount++;
            const fromLeft = idx % 2 === 0;
            const hand = fromLeft ? getHandLPos() : getHandRPos();
            const fanIdx = Math.floor(idx / 2) % 7;
            // Launch dramatically upward & outward so needles loop across the whole screen like Macross/Itano Circus!
            const launchAngle = fromLeft
              ? -Math.PI * 0.92 + fanIdx * 0.27
              : -Math.PI * 0.08 - fanIdx * 0.27;
            const curlDir = fromLeft ? (fanIdx % 2 === 0 ? 1 : -1) : (fanIdx % 2 === 0 ? -1 : 1);
            spawnProjectile('homing_needle', hand.x, hand.y, launchAngle, 9.2, {
              behavior: 'itano_homing',
              trail: true,
              curlDir,
              curlDur: 20 + (fanIdx % 3) * 5,
              homingEnd: 74 + (fanIdx % 3) * 6,
              maxSpeed: 13.6,
              maxTurn: 0.052,
              life: 210
            });
            if (idx % 4 === 0) {
              shockRings.push({ x: hand.x, y: hand.y, r0: 10, r1: 72 * layout.arenaScale, life: 16, maxLife: 16, color: '#ffffff' });
            }
          }

          if (executeThrottle >= 122) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'rose_dance') {
          // ATTACK 3 ACT 1: SERAPHIC ROSE: BULLET DANCE CONSTELLATION + 3-RAY PRISM PREP!
          animBank = 'haloBeam';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          animIdx = Math.min(6, Math.floor((Math.min(1, executeThrottle / 122)) * 7));

          const eye = getEyePos();
          if (prevTick === 0 && curTick >= 1) {
            roseBlueprints.push({ x: eye.x, y: eye.y, radius: 155 * layout.arenaScale, rot: 0, life: 42, maxLife: 42 });
            shockRings.push({ x: eye.x, y: eye.y, r0: 14, r1: 140 * layout.arenaScale, life: 24, maxLife: 24, color: '#c48bff' });
          }

          if (curTick > prevTick && curTick % 4 === 0) {
            chargeMotes.push({
              ang: Math.random() * Math.PI * 2,
              dist: (95 + Math.random() * 55) * layout.arenaScale,
              life: 18,
              maxLife: 18,
              white: Math.random() > 0.5
            });
          }

          // Wave 1..3: Rotating Intact Triangle & Diamond Bullet Formations + 6-Petal Rose Spiral (frame-rate independent!)
          const roseWaveTimes = [36, 62, 88];
          while (roseWavesFired < roseWaveTimes.length && executeThrottle >= roseWaveTimes[roseWavesFired]) {
            const wIdx = roseWavesFired++;
            const baseAng = Math.atan2(pp.y - eye.y, pp.x - eye.x);
            // Launch 3 intact rotating geometric constellations (Triangle or Diamond!) in a graceful fan
            const shapeKind = wIdx % 2 === 0 ? 'triangle' : 'diamond';
            for (let s = -1; s <= 1; s++) {
              const ang = baseAng + s * 0.52 + (wIdx === 1 ? 0.18 : 0);
              spawnGeometricFormation(shapeKind, eye.x, eye.y, ang, 6.2, 42 * layout.arenaScale, s >= 0 ? 0.048 : -0.048);
            }
            // Interleaved 6-arm rose-petal spiral waltz
            const spinOff = wIdx * 0.42;
            for (let k = 0; k < 6; k++) {
              const a = spinOff + (k * Math.PI * 2) / 6;
              spawnProjectile('white_shard', eye.x, eye.y, a, 5.8, { life: 220, size: Math.round(54 * layout.arenaScale) });
            }
            shockRings.push({ x: eye.x, y: eye.y, r0: 18, r1: 125 * layout.arenaScale, life: 20, maxLife: 20, color: '#ffffff' });
          }

          // Act 2 Telegraph (t = 72..122): 3-Ray Eye Prism Fan tracks then locks on player!
          if (executeThrottle >= 72) {
            if (executeThrottle < 108) {
              const aim = Math.atan2(pp.y - eye.y, pp.x - eye.x);
              prismRays = [aim - 0.44, aim, aim + 0.44];
              prismLocked = false;
            } else {
              prismLocked = true;
            }
          }

          if (executeThrottle >= 122) {
            bossState = 'prism_fire';
            executeThrottle = 0;
            setFlash(0.80, eye.x, eye.y);
            shockRings.push({ x: eye.x, y: eye.y, r0: 20, r1: 185 * layout.arenaScale, life: 26, maxLife: 26, color: '#ffffff' });
          }
        } else if (bossState === 'prism_fire') {
          animBank = 'haloBeam';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          const prog = Math.min(1, executeThrottle / 36);
          animIdx = Math.min(bakedBanks.haloBeam.length - 1, 7 + Math.floor(prog * 7));

          while (prismVolleyCount < 12 && executeThrottle >= prismVolleyCount * 3) {
            prismVolleyCount++;
            const orig = getEyePos();
            for (let ri = 0; ri < prismRays.length; ri++) {
              spawnProjectile('beam_bolt', orig.x, orig.y, prismRays[ri], 27, { size: Math.round(74 * layout.arenaScale), life: 60 });
            }
          }
          if (executeThrottle >= 36) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
            prismRays = [];
          }
        } else if (bossState === 'ink_calligraphy') {
          // ATTACK 4: CALLIGRAPHY OF VOID (Organic 5-Lobed Ink-Blossoms + Braided Sine Double-Helix Waltz!)
          animBank = 'inkCataclysm';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);

          if (executeThrottle < 54) {
            animIdx = Math.min(5, Math.floor((executeThrottle / 54) * 6));
          } else {
            animIdx = Math.min(bakedBanks.inkCataclysm.length - 1, 6 + Math.floor(Math.min(1, (executeThrottle - 54) / 76) * 6));
          }

          if (prevTick === 0 && curTick >= 1) {
            document.querySelector('.overlay').style.opacity = '0.94';
            const unitR = Math.min(vw, vh);
            const orgR = unitR * 0.145;
            // 4 Organic Multi-Lobed Ink-Blossoms positioned with generous clear dodge corridors between them!
            const anchors = [
              { x: Math.max(vw * 0.18, Math.min(vw * 0.82, pp.x)), y: Math.max(vh * 0.24, Math.min(vh * 0.80, pp.y)) },
              { x: vw * 0.21, y: vh * 0.34 },
              { x: vw * 0.79, y: vh * 0.34 },
              { x: pp.x < vw * 0.5 ? vw * 0.76 : vw * 0.24, y: vh * 0.74 }
            ];
            for (let i = 0; i < anchors.length; i++) {
              // Avoid stacking any organic blob on top of anchors[0] so safe corridors always stay clean
              if (i > 0 && Math.hypot(anchors[i].x - anchors[0].x, anchors[i].y - anchors[0].y) < orgR * 2.3) {
                anchors[i].x = anchors[i].x < vw * 0.5 ? vw * 0.80 : vw * 0.20;
                anchors[i].y = anchors[i].y < vh * 0.5 ? vh * 0.76 : vh * 0.28;
              }
              const poly = buildOrganicInkPoly(anchors[i].x, anchors[i].y, orgR, i * 1.7 + gameTime);
              queueInstantShape('organic', poly, anchors[i].x, anchors[i].y, 52, '#c48bff');
            }
          }

          // Act 2 Telegraph (t = 44): Dotted Double-Helix Calligraphy Rails preview exact braided sine paths!
          if (prevTick < 44 && curTick >= 44) {
            const amp = Math.min(96, vh * 0.12);
            const freq = (Math.PI * 2) / Math.max(420, vw * 0.46);
            helixPreviewRails.push(
              { baseY: vh * 0.36, amp, freq, phase: 0, life: 42, color: '#ffffff' },
              { baseY: vh * 0.36, amp, freq, phase: Math.PI, life: 42, color: '#a864ff' },
              { baseY: vh * 0.70, amp, freq, phase: Math.PI * 0.5, life: 42, color: '#ffffff' },
              { baseY: vh * 0.70, amp, freq, phase: Math.PI * 1.5, life: 42, color: '#a864ff' }
            );
          }

          // Launch twin counter-phase Braided Helix Ribbon Bullet Dances (frame-rate independent!)
          while (helixSpawned < 8 && executeThrottle >= 58 + helixSpawned * 8) {
            const hi = helixSpawned++;
            const amp = Math.min(96, vh * 0.12);
            const freq = (Math.PI * 2) / Math.max(420, vw * 0.46);
            const isEven = hi % 2 === 0;
            // Upper braid flowing left -> right
            spawnProjectile(isEven ? 'ink_blade' : 'white_shard', -24, vh * 0.36, 0, 0, {
              behavior: 'sine_helix',
              trail: true,
              helixDir: 1,
              helixSpeed: 8.6,
              helixBaseY: vh * 0.36,
              helixAmp: amp,
              helixFreq: freq,
              helixPhase: isEven ? 0 : Math.PI,
              size: Math.round(62 * layout.arenaScale),
              life: 240
            });
            // Lower braid flowing right -> left
            spawnProjectile(isEven ? 'white_shard' : 'ink_blade', vw + 24, vh * 0.70, Math.PI, 0, {
              behavior: 'sine_helix',
              trail: true,
              helixDir: -1,
              helixSpeed: 8.6,
              helixBaseY: vh * 0.70,
              helixAmp: amp,
              helixFreq: freq,
              helixPhase: isEven ? Math.PI * 0.5 : Math.PI * 1.5,
              size: Math.round(62 * layout.arenaScale),
              life: 240
            });
          }

          if (executeThrottle >= 142) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
            document.querySelector('.overlay').style.opacity = '0.9';
          }
        }

        // Phase Director
        if (!prePhaseActive && !isBossDead) {
          if (progBar) progBar.style.width = Math.min(100, (gameTime / TOTAL_DURATION) * 100).toFixed(2) + '%';
          let activePhase = phases[0];
          for (let i = 0; i < phases.length; i++) {
            if (gameTime >= phases[i].time) activePhase = phases[i];
          }
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            if (narrEl) narrEl.innerText = activePhase.text;
          }
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            triggerPattern(activePhase.pattern);
            nextAttackTime = gameTime + activePhase.cooldown + 2.8;
          }
        }

        // Render Current Rigged Bit-Faithful ASCII Frame (stationary full-screen wallpaper!)
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        const entry = getCurrentEntry();
        if (entry && entry.canvas) {
          ctx.drawImage(entry.canvas, 0, 0, BASE_W, BASE_H);
        }
        canvas.style.left = bossX.toFixed(1) + 'px';
        canvas.style.top = bossY.toFixed(1) + 'px';

        if (flashAmt > 0.005) {
          flashAmt *= Math.pow(0.86, step);
          document.documentElement.style.setProperty('--flash', flashAmt.toFixed(3));
        } else {
          flashAmt = 0;
          document.documentElement.style.setProperty('--flash', '0');
        }

        // Update Geometric Formation Groups (rotating constellations!)
        for (let gi = formationGroups.length - 1; gi >= 0; gi--) {
          const grp = formationGroups[gi];
          grp.cx += grp.vx * step;
          grp.cy += grp.vy * step;
          grp.rot += grp.rotSpeed * step;
          grp.pulsePhase += 0.08 * step;
          grp.life -= step;
          if (grp.life <= 0 || grp.cx < -260 || grp.cx > vw + 260 || grp.cy < -260 || grp.cy > vh + 260) {
            formationGroups.splice(gi, 1);
          }
        }

        // Update Projectiles (Linear, Itano Circus Homing, Formation Constellations, Braided Sine Helix)
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          m.age += step;

          if (m.behavior === 'itano_homing') {
            if (m.age < m.curlDur) {
              // Phase 1: Iconic sweeping Macross/Itano curl loop outward!
              const curlFactor = 1 - m.age / m.curlDur;
              m.angle += m.curlDir * 0.095 * curlFactor * step;
              m.curSpeed = Math.min(m.maxSpeed * 0.9, m.curSpeed + 0.08 * step);
            } else if (m.age < m.homingEnd) {
              // Phase 2: Turn-rate-capped homing (smooth & genuinely juke-able!)
              const desired = Math.atan2(pp.y - m.y, pp.x - m.x);
              let diff = desired - m.angle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              const maxTurn = m.maxTurn * step;
              m.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
              m.curSpeed = Math.min(m.maxSpeed, m.curSpeed + 0.14 * step);
            } else if (!m.lockReleased) {
              // Phase 3: Ballistic Lock Release — commits straight so last-second jukes feel crisp!
              m.lockReleased = true;
              shockRings.push({ x: m.x, y: m.y, r0: 4, r1: 28 * layout.arenaScale, life: 10, maxLife: 10, color: '#ffffff' });
            }
            m.vx = Math.cos(m.angle) * m.curSpeed;
            m.vy = Math.sin(m.angle) * m.curSpeed;
            m.x += m.vx * step;
            m.y += m.vy * step;
          } else if (m.behavior === 'formation' && m.group) {
            const breathe = 1 + Math.sin(m.group.pulsePhase) * 0.14;
            const cR = Math.cos(m.group.rot);
            const sR = Math.sin(m.group.rot);
            m.x = m.group.cx + (m.localX * cR - m.localY * sR) * breathe;
            m.y = m.group.cy + (m.localX * sR + m.localY * cR) * breathe;
            m.angle += 0.09 * step;
          } else if (m.behavior === 'sine_helix') {
            const prevX = m.x;
            const prevY = m.y;
            m.x = m.helixStartX + m.helixDir * m.age * m.helixSpeed;
            m.y = m.helixBaseY + Math.sin(m.x * m.helixFreq + m.helixPhase) * m.helixAmp;
            m.angle = Math.atan2(m.y - prevY, m.x - prevX);
          } else {
            m.x += m.vx * step;
            m.y += m.vy * step;
            if (m.spin) m.angle += m.spin * step;
          }

          if (m.trail) {
            m.trail.push({ x: m.x, y: m.y });
            if (m.trail.length > (m.behavior === 'itano_homing' ? 18 : 12)) m.trail.shift();
          }

          const ox = m.w * 0.5;
          const oy = m.h * 0.5;
          m.el.style.transform = 'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy).toFixed(1) + 'px,0) rotate(' + m.angle.toFixed(3) + 'rad)';
          m.life -= step;
          if (m.life <= 0 || m.x < -280 || m.x > vw + 280 || m.y < -280 || m.y > vh + 280) {
            if (m.el && m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }

        drawArenaFx(step);
      }

      window.addEventListener('purgatory-boss-reset', resetEncounter);
      window.addEventListener('message', (event) => {
        const msg = event && event.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'THREAD_LASH') { if (isBossDead) resetEncounter(); triggerPattern('thread_lash'); }
        else if (msg.cmd === 'HALO_BEAM') { if (isBossDead) resetEncounter(); triggerPattern('halo_beam'); }
        else if (msg.cmd === 'SHARD_VOLLEY') { if (isBossDead) resetEncounter(); triggerPattern('shard_volley'); }
        else if (msg.cmd === 'INK_CATACLYSM') { if (isBossDead) resetEncounter(); triggerPattern('ink_cataclysm'); }
      });

      window.__bossArenaDebug = {
        triggerPattern: (pat) => { if (isBossDead) resetEncounter(); triggerPattern(pat); },
        setBankFrame: (bank, idx) => {
          bossState = 'idle';
          animBank = bank;
          animIdx = idx || 0;
        },
        getState: () => ({
          bossState,
          animBank,
          animIdx: Math.floor(animIdx),
          bossX: Math.round(bossX),
          bossY: Math.round(bossY),
          dispW: layout.dispW,
          dispH: layout.dispH,
          vw,
          vh,
          gameTime: Number(gameTime.toFixed(2)),
          prePhaseActive,
          isBossDead,
          mimicCount: mimics.length,
          activeShapeCount: activeShapes.length,
          formationCount: formationGroups.length,
          telegraphCount: domTelegraphs.length,
          frameCounts: bankKeys.reduce((acc, k) => { acc[k] = bakedBanks[k].length; return acc; }, {}),
          eyePos: getEyePos(),
          haloPos: getHaloPos(),
          handLPos: getHandLPos(),
          handRPos: getHandRPos(),
          narrative: narrEl ? narrEl.innerText : ''
        })
      };

      // Async batched prebake of all 68 rigged bit-faithful ASCII frames
      const queue = [];
      for (let bi = 0; bi < bankKeys.length; bi++) {
        const k = bankKeys[bi];
        const list = DATA.banks[k] || [];
        for (let i = 0; i < list.length; i++) queue.push({ k, enc: list[i] });
      }
      let qIdx = 0;
      function bakeBatch() {
        const end = Math.min(qIdx + 6, queue.length);
        for (; qIdx < end; qIdx++) {
          const item = queue[qIdx];
          bakedBanks[item.k].push(bakeFrame(item.enc));
        }
        window.WPBossLoading.setProgress(qIdx / Math.max(1, queue.length));
        if (qIdx < queue.length) {
          requestAnimationFrame(bakeBatch);
        } else {
          resetEncounter();
          window.WPBossLoading.finish();
          requestAnimationFrame(drawBoss);
        }
      }
      requestAnimationFrame(bakeBatch);
    })();
  </script>
</body>
</html>
`;
}
