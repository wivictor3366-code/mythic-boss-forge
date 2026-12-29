import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';
import { SOURCE_CHAR_DENSITY } from './parser';

export interface WebBloomFramePose {
  /** 0..1 normalized animation progress within its clip */
  phase: number;
  /** Subtle breathing & vertical float oscillation (-1..1) */
  breathe: number;
  /** Subtle 3D layer parallax turn (radians) — never squashes/skews the sprite */
  yaw: number;
  /** Gentle 2D body roll angle (radians) */
  roll: number;
  /** Forward/back pitch lean (-0.35 lean back .. +0.25 curl forward) */
  pitch: number;
  /** Rose bloom petal expansion (0 = resting bloom, 1 = wide incandescent bloom) */
  roseExpand: number;
  /** Rose spiral rotation offset (radians) */
  roseTwist: number;
  /** Default symmetric scythe opening: -1.1 = crossed guard shield, 0 = poised, +0.9 = flared wide */
  scytheFold: number;
  /** Glowing plasma core intensity inside rose chalice (0..1) */
  coreCharge: number;
  /** True when firing plasma beam */
  isFiringBeam: boolean;
  /** Silk web tension/shimmer pulse (0..1) */
  webPulse: number;
  /** Leg gait cycle phase (radians) */
  legCycle: number;

  // --- Independent Per-Body-Part Articulation Controls ---
  /** Mantis head lateral turn (-0.3..+0.3) */
  headTurn?: number;
  /** Mantis head vertical nod (-0.2..+0.2) */
  headNod?: number;
  /** Mandible snap/spread (0..1) */
  mandibleOpen?: number;
  /** Plumed antennae whip oscillation (-1..+1) */
  antennaWhip?: number;
  /** Segmented abdomen S-curve lateral sway (-0.42..+0.42) */
  abdomenSway?: number;
  /** Abdomen/spinneret forward curl lift (-0.25..+0.35) */
  abdomenCurl?: number;
  /** Independent left scythe fold override */
  leftScytheFold?: number;
  /** Independent right scythe fold override */
  rightScytheFold?: number;
  /** Independent left shoulder elevation (-0.4..+0.45) */
  leftScytheLift?: number;
  /** Independent right shoulder elevation (-0.4..+0.45) */
  rightScytheLift?: number;
  /** Leg stride amplitude multiplier (default 1.0) */
  legGaitAmp?: number;
  /** Leg lateral flare/tuck (-0.25 tuck .. +0.25 brace wide) */
  legSpread?: number;
  /** Tail spinneret glow & sculpted ASCII silk stream intensity (0..1) */
  spinneretGlow?: number;
  /** Counter-rotating inner rose tier spin offset (radians) */
  roseInnerTwist?: number;
}

export interface CompactWebBloomFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Normalized rose core origin [nx, ny] in [0..1] frame space */
  core: [number, number];
  /** Normalized abdomen spinneret origin [nx, ny] in [0..1] frame space */
  spinneret: [number, number];
}

export interface SculptedWebBloomGrid {
  cols: number;
  rows: number;
  /** Plain ASCII lines for .txt export (identical format to the other 4 boss .txt assets) */
  lines: string[];
  /** Palette ink index 0..15 per cell, 255 = empty */
  paletteCodes: Uint8Array;
  /** Normalized rose core origin [nx, ny] in [0..1] */
  coreOrigin: [number, number];
  /** Normalized abdomen spinneret origin [nx, ny] in [0..1] */
  spinneretOrigin: [number, number];
  /** Total non-space glyph cells */
  nonSpaceCount: number;
}

/**
 * 16-ink palette tailored specifically for Web Bloom — Entanglement Guard:
 * 0..4  : Sculpted 3D Cyber-Rose (deep velvet plum -> crimson -> satin rose -> neon pink -> incandescent core)
 * 5..8  : Armored Mantis/Arachnid Chitin (cobalt-obsidian -> steel-violet -> cerulean-teal -> luminous cyan neural vein)
 * 9..12 : Raptor-Scythe Blades & Compound Jewel Eyes (deep teal bevel -> vivid cyan -> plasma mint -> pure edge glint)
 * 13..15: Gossamer Silk Web & Dewdrop Nodes (silver-violet thread -> taut shimmer silk -> sparkling node)
 */
export const WEB_BLOOM_INKS: readonly string[] = [
  '#5C114B', // 0: deep rose crevice velvet
  '#9E175C', // 1: dark crimson petal shadow
  '#DB2278', // 2: mid rose satin
  '#FF45AA', // 3: vivid neon rose highlight
  '#FFE6F9', // 4: incandescent white-pink bloom core
  '#253A5E', // 5: sculpted cobalt-obsidian chitin shadow
  '#3E5E8A', // 6: armored steel-violet carapace midtone
  '#5BA0C2', // 7: iridescent cerulean-teal carapace highlight
  '#7CFFE6', // 8: bioluminescent cyan neural vein
  '#148894', // 9: scythe shadow bevel
  '#22DCE0', // 10: scythe blade body
  '#7DFFF2', // 11: scythe plasma edge highlight
  '#F0FFFF', // 12: pure white-cyan specular glint / eye gleam
  '#4E6591', // 13: soft gossamer web strand
  '#85C4E8', // 14: taut silk thread highlight
  '#D4FFF9', // 15: glowing web dewdrop node
] as const;

export const WEB_BLOOM_GRID_COLS = 124;
export const WEB_BLOOM_GRID_ROWS = 70;

/**
 * Uniform safe framing fit so all petals, sepals, sweeping scythes, antennae,
 * articulated legs, and outer silk web keep generous uncropped breathing room
 * on all 4 borders across every animation pose.
 */
const MODEL_FIT = 0.76;

// Calibrated optical density ramp sorted cleanly from sparse to dense (matching parser.ts SOURCE_CHAR_DENSITY)
const DENSITY_RAMP = [
  '.', '`', '\'', ',', ':', '-', '~', '^', ';', '"', '!',
  '|', '/', '\\', '(', ')', '<', '>', '+', '*', '=', '?',
  '[', ']', '{', '}', 'c', 's', 'z', 'x', 'o', 'L', 'C',
  'V', 'Y', 'A', 'Z', 'U', 'O', '0', 'K', 'R', 'X', 'H',
  'N', '%', '$', '8', 'B', 'Q', 'W', 'M', '&', '#', '@',
] as const;

function pickContourGlyph(gx: number, gy: number, shade: number): string {
  const ang = Math.atan2(gy, gx);
  const tan = ((ang + Math.PI * 0.5) % Math.PI + Math.PI) % Math.PI;
  if (shade < 0.24) {
    if (tan < 0.28 || tan > Math.PI - 0.28) return '~';
    if (tan < 1.15) return '`';
    if (tan < 1.98) return ':';
    return '\'';
  }
  if (tan < 0.26 || tan > Math.PI - 0.26) return shade > 0.62 ? '=' : '-';
  if (tan < 0.92) return '\\';
  if (tan < 1.32) return shade > 0.55 ? ')' : '|';
  if (tan < 1.82) return '|';
  if (tan < 2.22) return shade > 0.55 ? '(' : '|';
  return '/';
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; t: number; signedSide: number } {
  const bax = bx - ax;
  const bay = by - ay;
  const pax = px - ax;
  const pay = py - ay;
  const len2 = bax * bax + bay * bay;
  const t = len2 > 1e-8 ? clamp01((pax * bax + pay * bay) / len2) : 0;
  const cx = ax + bax * t;
  const cy = ay + bay * t;
  const dx = px - cx;
  const dy = py - cy;
  const dist = Math.hypot(dx, dy);
  const cross = bax * pay - bay * pax;
  return { dist, t, signedSide: cross >= 0 ? 1 : -1 };
}

function distToQuadBezier(
  px: number,
  py: number,
  ax: number,
  ay: number,
  cx: number,
  cy: number,
  bx: number,
  by: number,
  steps = 12
): { dist: number; t: number; nx: number; ny: number } {
  let bestD = 1e9;
  let bestT = 0;
  let bestNx = 0;
  let bestNy = 0;
  let prevX = ax;
  let prevY = ay;
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    const omt = 1 - u;
    const qx = omt * omt * ax + 2 * omt * u * cx + u * u * bx;
    const qy = omt * omt * ay + 2 * omt * u * cy + u * u * by;
    const seg = distToSegment(px, py, prevX, prevY, qx, qy);
    if (seg.dist < bestD) {
      bestD = seg.dist;
      bestT = (i - 1 + seg.t) / steps;
      const sx = prevX + (qx - prevX) * seg.t;
      const sy = prevY + (qy - prevY) * seg.t;
      const ddx = px - sx;
      const ddy = py - sy;
      const dlen = Math.max(1e-5, Math.hypot(ddx, ddy));
      bestNx = ddx / dlen;
      bestNy = ddy / dlen;
    }
    prevX = qx;
    prevY = qy;
  }
  return { dist: bestD, t: bestT, nx: bestNx, ny: bestNy };
}

function rot2(x: number, y: number, a: number): [number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

// Material IDs for Z-buffered 3D sculpting
const MAT_EMPTY = 0;
const MAT_WEB = 1;
const MAT_CALYX = 2;
const MAT_ROSE = 3;
const MAT_CORE = 4;
const MAT_CHITIN = 5;
const MAT_NEURAL = 6;
const MAT_SCYTHE = 7;
const MAT_EYE = 8;

interface SampleHit {
  z: number;
  mat: number;
  nx: number;
  ny: number;
  nz: number;
  ao: number;
  detail: number;
  emissive: number;
}

interface AnchorCoords {
  roseCx: number;
  roseCy: number;
  headX: number;
  headY: number;
  thoraxTopX: number;
  thoraxTopY: number;
  thoraxBotX: number;
  thoraxBotY: number;
  abdMidX: number;
  abdMidY: number;
  spinneretX: number;
  spinneretY: number;
}

function computeBodyAnchors(pose: WebBloomFramePose): AnchorCoords {
  const parallax = Math.sin(pose.yaw) * 0.06;
  const headTurn = pose.headTurn ?? 0;
  const headNod = pose.headNod ?? 0;
  const abdSway = pose.abdomenSway ?? 0;
  const abdCurl = pose.abdomenCurl ?? 0;

  const roseCx = -parallax * 0.85;
  const roseCy = -0.38 - pose.roseExpand * 0.015;

  const headX = parallax * 0.9 + headTurn * 0.24;
  const headY = -0.14 + headNod * 0.12;

  const thoraxTopX = parallax * 0.55 + headTurn * 0.06;
  const thoraxTopY = -0.05;
  const thoraxBotX = parallax * 0.35 + abdSway * 0.18;
  const thoraxBotY = 0.25 - abdCurl * 0.08;

  const abdMidX = thoraxBotX + abdSway * 0.55;
  const abdMidY = 0.51 - abdCurl * 0.16;
  const spinneretX = thoraxBotX + abdSway * 1.15;
  const spinneretY = 0.76 - abdCurl * 0.28;

  return {
    roseCx,
    roseCy,
    headX,
    headY,
    thoraxTopX,
    thoraxTopY,
    thoraxBotX,
    thoraxBotY,
    abdMidX,
    abdMidY,
    spinneretX,
    spinneretY,
  };
}

/**
 * Evaluates the sculpted 3D Cyber-Rose + Mantis-Arachnid Entanglement Guard
 * with true independent body-part articulation (head, mandibles, antennae,
 * thorax, whipping segmented abdomen + spinneret, twin scythes, 6 arachnid legs,
 * 4-tier counter-rotating rose bloom, and gossamer silk web) and zero global skew.
 */
function sampleWebBloomSurface(
  rawUx: number,
  rawUy: number,
  pose: WebBloomFramePose,
  anchors: AnchorCoords
): SampleHit {
  // Uniform safe framing inside the grid — guarantees zero border cropping across all animations
  const scaledUx = rawUx / MODEL_FIT;
  const scaledUy = rawUy / MODEL_FIT;
  const [rx, ry] = rot2(scaledUx, scaledUy - pose.breathe * 0.032, pose.roll);

  // Subtle vertical pitch shift without any horizontal skewing/squashing
  const x = rx;
  const y = ry - pose.pitch * 0.095;

  const headTurn = pose.headTurn ?? 0;
  const mandibleOpen = pose.mandibleOpen ?? 0;
  const antennaWhip = pose.antennaWhip ?? 0;
  const legGaitAmp = pose.legGaitAmp ?? 1.0;
  const legSpread = pose.legSpread ?? 0;
  const spinneretGlow = pose.spinneretGlow ?? 0;
  const roseInnerTwist = pose.roseInnerTwist ?? 0;

  let bestZ = -999;
  let mat = MAT_EMPTY;
  let bnx = 0;
  let bny = 0;
  let bnz = 1;
  let bao = 1;
  let bDetail = 0;
  let bEmissive = 0;

  const commit = (
    z: number,
    m: number,
    nx: number,
    ny: number,
    nz: number,
    ao: number,
    detail: number,
    emissive: number
  ) => {
    if (z > bestZ) {
      bestZ = z;
      mat = m;
      const inv = 1 / Math.max(1e-5, Math.hypot(nx, ny, nz));
      bnx = nx * inv;
      bny = ny * inv;
      bnz = nz * inv;
      bao = clamp01(ao);
      bDetail = detail;
      bEmissive = clamp01(emissive);
    }
  };

  const rdx = x - anchors.roseCx;
  const rdy = y - anchors.roseCy;
  const rDist = Math.hypot(rdx, rdy);
  const rAng = Math.atan2(rdy, rdx);

  // =========================================================================
  // 1. GOSSAMER SILK WEB ARCHITECTURE (crisp 12-spoke + 4 pulsing catenary rings)
  // =========================================================================
  const webDist = Math.hypot(x, y + 0.02);
  if (webDist > 0.25 && webDist < 0.94) {
    const spokes = 12;
    const wAng = Math.atan2(y + 0.02, x) + pose.roseTwist * 0.14;
    const spokePhase = ((wAng / (Math.PI * 2)) * spokes + spokes) % 1;
    const spokeDist = Math.min(spokePhase, 1 - spokePhase) * ((2 * Math.PI * webDist) / spokes);

    const ringRadiusStep = 0.205;
    const droop = Math.sin(spokePhase * Math.PI) * 0.024;
    const pulseShift = pose.webPulse * 0.045;
    const effR = webDist + droop - pulseShift;
    const ringMod = ((effR % ringRadiusStep) + ringRadiusStep) % ringRadiusStep / ringRadiusStep;
    const ringDist = Math.min(ringMod, 1 - ringMod) * ringRadiusStep;

    const webFade = (1 - smoothstep(0.79, 0.94, webDist)) * smoothstep(0.25, 0.35, webDist);
    const isNode = spokeDist < 0.019 && ringDist < 0.019;
    if ((spokeDist < 0.013 || ringDist < 0.012) && webFade > 0.12) {
      const shimmer = 0.5 + 0.5 * Math.sin(wAng * 4 - webDist * 14 + pose.webPulse * 6.28);
      commit(
        -0.52,
        MAT_WEB,
        Math.cos(wAng) * 0.3,
        Math.sin(wAng) * 0.3,
        0.9,
        0.82,
        isNode ? 1.0 : shimmer * webFade,
        isNode ? 0.92 : 0.36 + pose.webPulse * 0.38
      );
    }
  }

  // =========================================================================
  // 2. THORNY CALYX SEPALS (behind the outer rose petals)
  // =========================================================================
  const roseScale = 1 + pose.roseExpand * 0.14;
  for (let s = 0; s < 5; s++) {
    const sa = -Math.PI * 0.5 + (s / 5) * Math.PI * 2 + 0.31 + pose.roseTwist * 0.22;
    const ca = Math.cos(sa);
    const saSin = Math.sin(sa);
    const lx = rdx * ca + rdy * saSin;
    const ly = -rdx * saSin + rdy * ca;
    const sepalLen = 0.56 * roseScale;
    if (lx > 0.17 && lx < sepalLen) {
      const u = (lx - 0.17) / (sepalLen - 0.17);
      const halfW = (1 - u) * Math.pow(u, 0.45) * 0.17 * roseScale;
      const sway = Math.sin(u * 5.2) * 0.014;
      const dEdge = Math.abs(ly - sway);
      if (dEdge < halfW) {
        const across = (ly - sway) / Math.max(1e-4, halfW);
        const ridge = 1 - Math.abs(across);
        const z = -0.32 + ridge * 0.09 - u * 0.06;
        commit(
          z,
          MAT_CALYX,
          -saSin * across * 0.7,
          ca * across * 0.7,
          0.72,
          0.58 + u * 0.38,
          Math.abs(Math.sin(u * 14 + across * 3)),
          0.22
        );
      }
    }
  }

  // =========================================================================
  // 3. MASSIVE 4-TIER SCULPTED 3D CYBER-ROSE BLOOM
  // =========================================================================
  const tiers = [
    { count: 7, innerR: 0.15, outerR: 0.46 * roseScale, spread: 0.55, twist: 0.14 + pose.roseTwist * 0.28, zBase: -0.22, cup: 0.14, tierIdx: 0 },
    { count: 6, innerR: 0.11, outerR: 0.37 * roseScale, spread: 0.60, twist: 0.68 + pose.roseTwist * 0.45 - roseInnerTwist * 0.4, zBase: -0.10, cup: 0.16, tierIdx: 1 },
    { count: 5, innerR: 0.065, outerR: 0.26 * roseScale, spread: 0.68, twist: 1.25 + pose.roseTwist * 0.68 + roseInnerTwist * 0.7, zBase: 0.02, cup: 0.17, tierIdx: 2 },
    { count: 4, innerR: 0.02, outerR: 0.165 * roseScale, spread: 0.80, twist: 1.95 + pose.roseTwist * 1.05 - roseInnerTwist * 1.1, zBase: 0.12, cup: 0.16, tierIdx: 3 },
  ];

  if (rDist < 0.60 * roseScale) {
    for (let ti = 0; ti < tiers.length; ti++) {
      const tier = tiers[ti];
      const stepAng = (Math.PI * 2) / tier.count;
      for (let pi = 0; pi < tier.count; pi++) {
        const pAng = pi * stepAng + tier.twist + Math.sin(rDist * 6 + ti) * 0.12;
        const da = Math.atan2(Math.sin(rAng - pAng), Math.cos(rAng - pAng));
        if (Math.abs(da) > tier.spread * 1.15) continue;

        const uAng = da / tier.spread;
        const ruffle =
          Math.cos(uAng * Math.PI * 0.5) *
          (1.0 + 0.12 * Math.cos(uAng * 3.0) - 0.06 * Math.abs(uAng));
        const petalOuter = tier.outerR * (0.72 + 0.32 * ruffle);
        const petalInner = tier.innerR * (0.82 + 0.2 * Math.abs(uAng));

        if (rDist >= petalInner && rDist <= petalOuter) {
          const uRad = clamp01((rDist - petalInner) / Math.max(0.02, petalOuter - petalInner));
          const baseTaper = smoothstep(0.0, 0.26, uRad);
          if (Math.abs(uAng) > 0.36 + 0.64 * baseTaper) continue;

          const curlLip = Math.sin(uRad * Math.PI * 0.88) + 0.26 * Math.pow(uRad, 3);
          const acrossCup = Math.cos(uAng * Math.PI * 0.5);
          const vein = Math.sin(uAng * 13.0) * 0.015 * uRad + Math.sin(uRad * 16.0 - Math.abs(uAng) * 4) * 0.008;
          const spiralOverlap = (pi * 0.004) + (uAng * 0.026);
          const z = tier.zBase + curlLip * tier.cup * (0.55 + 0.45 * acrossCup) + spiralOverlap + vein;

          const ca = Math.cos(rAng);
          const sa = Math.sin(rAng);
          const radSlope = (0.55 - uRad * 1.05) * (pose.isFiringBeam ? 1.25 : 0.92);
          const tanSlope = uAng * 0.72 + Math.cos(uAng * 13.0) * 0.15;
          const nx = ca * radSlope - sa * tanSlope;
          const ny = sa * radSlope + ca * tanSlope;
          const nz = 0.82;

          const rimFactor = smoothstep(0.60, 1.0, uRad) * (0.62 + 0.38 * acrossCup);
          const ao = 0.38 + 0.62 * Math.pow(uRad, 0.58) * (0.62 + 0.38 * acrossCup);
          const emissive =
            rimFactor * (0.48 + pose.roseExpand * 0.42) +
            (tier.tierIdx >= 2 ? (1 - uRad) * (0.28 + pose.coreCharge * 0.65) : 0);

          commit(z, MAT_ROSE, nx, ny, nz, ao, rimFactor + vein * 12, emissive);
        }
      }
    }

    const coreR = (0.095 + pose.coreCharge * 0.075 + (pose.isFiringBeam ? 0.045 : 0)) * roseScale;
    if (rDist < coreR) {
      const u = rDist / coreR;
      const domeZ = 0.28 + Math.sqrt(Math.max(0, 1 - u * u)) * 0.16;
      const pulse = 0.6 + 0.4 * Math.sin(rAng * 6 - rDist * 30 + pose.phase * 12);
      commit(
        domeZ,
        MAT_CORE,
        (rdx / Math.max(0.01, coreR)) * 0.6,
        (rdy / Math.max(0.01, coreR)) * 0.6,
        0.88,
        1.0,
        pulse,
        0.72 + pose.coreCharge * 0.32 + (pose.isFiringBeam ? 0.35 : 0)
      );
    }
  }

  // =========================================================================
  // 4. SIX ARTICULATED ARACHNID / MANTIS LEGS (Tripod gait, pluck & brace!)
  // =========================================================================
  const legConfigs = [
    {
      hipX: 0.11, hipY: 0.15,
      kneeX: 0.38, kneeY: 0.05,
      footX: 0.64, footY: 0.34,
      zHip: 0.16, zKnee: 0.25, zFoot: 0.14,
      amp: 0.042, phaseOff: 0.0,
    },
    {
      hipX: 0.10, hipY: 0.26,
      kneeX: 0.44, kneeY: 0.28,
      footX: 0.64, footY: 0.68,
      zHip: 0.14, zKnee: 0.26, zFoot: 0.10,
      amp: 0.052, phaseOff: 2.1,
    },
    {
      hipX: 0.08, hipY: 0.36,
      kneeX: 0.32, kneeY: 0.54,
      footX: 0.42, footY: 0.85,
      zHip: 0.12, zKnee: 0.22, zFoot: 0.08,
      amp: 0.048, phaseOff: 4.2,
    },
  ];

  const avgScytheFold = ((pose.leftScytheFold ?? pose.scytheFold) + (pose.rightScytheFold ?? pose.scytheFold)) * 0.5;
  const tuck = Math.max(0, avgScytheFold < -0.4 ? Math.abs(avgScytheFold + 0.4) * 0.18 : 0) - legSpread;

  for (let side = -1; side <= 1; side += 2) {
    for (let li = 0; li < legConfigs.length; li++) {
      const cfg = legConfigs[li];
      const gaitPhase = pose.legCycle + cfg.phaseOff + (side < 0 ? Math.PI : 0);
      const gait = Math.sin(gaitPhase) * legGaitAmp;
      const lift = Math.cos(gaitPhase) * legGaitAmp;

      const hipAnchorT = li * 0.35;
      const hx = anchors.thoraxBotX * hipAnchorT + side * cfg.hipX;
      const hy = cfg.hipY;
      const kx = side * (cfg.kneeX * (1 - tuck * 0.45) + gait * cfg.amp * 0.65);
      const ky = cfg.kneeY + lift * cfg.amp * 0.85;
      const fx = side * (cfg.footX * (1 - tuck * 0.55) + gait * cfg.amp * 1.15);
      const fy = cfg.footY - lift * cfg.amp * 0.75;

      // Femur (hip -> knee)
      const fem = distToSegment(x, y, hx, hy, kx, ky);
      const femR = 0.034 * (1 - fem.t * 0.24) + Math.sin(fem.t * Math.PI) * 0.009;
      if (fem.dist < femR) {
        const across = fem.dist / femR;
        const z = cfg.zHip + (cfg.zKnee - cfg.zHip) * fem.t + Math.sqrt(Math.max(0, 1 - across * across)) * 0.055;
        const isVein = across < 0.26 && Math.sin(fem.t * 18) > 0.35;
        commit(
          z,
          isVein ? MAT_NEURAL : MAT_CHITIN,
          (x - (hx + (kx - hx) * fem.t)) / Math.max(0.005, femR),
          (y - (hy + (ky - hy) * fem.t)) / Math.max(0.005, femR),
          Math.sqrt(Math.max(0.15, 1 - across * across)),
          0.68 + 0.32 * (1 - across),
          Math.sin(fem.t * 14),
          isVein ? 0.58 : 0.14
        );
      }

      // Knee chitinous spur
      const spurX = kx + side * 0.048;
      const spurY = ky - 0.058;
      const spur = distToSegment(x, y, kx, ky, spurX, spurY);
      const spurR = 0.02 * (1 - spur.t * 0.85);
      if (spur.dist < spurR) {
        commit(cfg.zKnee + 0.04, MAT_SCYTHE, side * 0.5, -0.6, 0.7, 0.92, 0.8, 0.38);
      }

      // Tibia + hooked tarsus (knee -> foot)
      const tib = distToSegment(x, y, kx, ky, fx, fy);
      const tibR = 0.025 * (1 - tib.t * 0.62);
      if (tib.dist < tibR) {
        const across = tib.dist / tibR;
        const z = cfg.zKnee + (cfg.zFoot - cfg.zKnee) * tib.t + Math.sqrt(Math.max(0, 1 - across * across)) * 0.045;
        const isTip = tib.t > 0.72;
        commit(
          z,
          isTip ? MAT_SCYTHE : MAT_CHITIN,
          (x - (kx + (fx - kx) * tib.t)) / Math.max(0.005, tibR),
          (y - (ky + (fy - ky) * tib.t)) / Math.max(0.005, tibR),
          Math.sqrt(Math.max(0.15, 1 - across * across)),
          0.7 + 0.3 * (1 - across),
          tib.t,
          isTip ? 0.48 : 0.12
        );
      }
    }
  }

  // =========================================================================
  // 5. ARMORED MANTIS EXOSKELETON (Articulated Thorax, Whipping Abdomen & Head)
  // =========================================================================
  // Prothorax (broad armored diamond mantis breastplate)
  const thoraxSeg = distToSegment(
    x, y,
    anchors.thoraxTopX, anchors.thoraxTopY,
    anchors.thoraxBotX, anchors.thoraxBotY
  );
  const thoraxProfile = 0.16 * Math.sin(thoraxSeg.t * Math.PI * 0.82 + 0.28);
  if (thoraxSeg.dist < thoraxProfile) {
    const spineX = anchors.thoraxTopX + (anchors.thoraxBotX - anchors.thoraxTopX) * thoraxSeg.t;
    const localX = x - spineX;
    const u = thoraxSeg.dist / thoraxProfile;
    const plateRidge = Math.sin(thoraxSeg.t * Math.PI * 4) * 0.018;
    const z = 0.30 + Math.sqrt(Math.max(0, 1 - u * u)) * 0.18 + plateRidge;
    const neuralLine =
      Math.abs(localX) < 0.02 ||
      (Math.abs(Math.abs(localX) - (0.055 + thoraxSeg.t * 0.045)) < 0.013 && Math.sin(thoraxSeg.t * 14) > 0.05);
    commit(
      z,
      neuralLine ? MAT_NEURAL : MAT_CHITIN,
      (localX / Math.max(0.01, thoraxProfile)) * 0.82,
      (thoraxSeg.t - 0.5) * 0.42 + Math.cos(thoraxSeg.t * Math.PI * 4) * 0.2,
      Math.sqrt(Math.max(0.22, 1 - u * u)),
      0.66 + 0.34 * (1 - u * 0.5),
      plateRidge * 25,
      neuralLine ? 0.72 + pose.coreCharge * 0.2 : 0.18
    );
  }

  // Curved Segmented Whipping Abdomen (5 overlapping armored tergites + glowing silk spinneret!)
  const abdCurve = distToQuadBezier(
    x, y,
    anchors.thoraxBotX, anchors.thoraxBotY - 0.03,
    anchors.abdMidX, anchors.abdMidY,
    anchors.spinneretX, anchors.spinneretY,
    14
  );
  const abdW = (0.105 + 0.082 * Math.sin(abdCurve.t * Math.PI * 0.88)) * (1 - abdCurve.t * 0.42);
  if (abdCurve.dist < abdW) {
    const u = abdCurve.dist / Math.max(0.01, abdW);
    const ringWave = Math.sin(abdCurve.t * Math.PI * 10);
    const z = 0.26 + Math.sqrt(Math.max(0, 1 - u * u)) * 0.16 + ringWave * 0.02 + (pose.abdomenCurl ?? 0) * abdCurve.t * 0.12;
    const isNeuralBand = ringWave > 0.72 && u < 0.75;
    const isSpinneret = abdCurve.t > 0.84;
    commit(
      z,
      isSpinneret ? (spinneretGlow > 0.45 ? MAT_EYE : MAT_SCYTHE) : isNeuralBand ? MAT_NEURAL : MAT_CHITIN,
      abdCurve.nx * 0.82,
      abdCurve.ny * 0.45 + Math.cos(abdCurve.t * Math.PI * 10) * 0.32,
      Math.sqrt(Math.max(0.22, 1 - u * u)),
      0.60 + 0.40 * (0.5 + 0.5 * ringWave),
      isSpinneret ? 0.85 : ringWave,
      isSpinneret ? 0.82 + spinneretGlow * 0.2 : isNeuralBand ? 0.66 + spinneretGlow * 0.18 : 0.16
    );
  }

  // Active 3D ASCII Silk Ribbons streaming off the whipping spinneret during Web Snare!
  if (spinneretGlow > 0.25) {
    for (let strand = -1; strand <= 1; strand += 2) {
      const waveA = pose.phase * Math.PI * 2 + strand * 1.4;
      const sx0 = anchors.spinneretX;
      const sy0 = anchors.spinneretY;
      const scx = sx0 + strand * (0.28 + 0.10 * Math.sin(waveA));
      const scy = sy0 - 0.12 + 0.10 * Math.cos(waveA);
      const sx1 = sx0 + strand * 0.56;
      const sy1 = sy0 - 0.34 + 0.14 * Math.sin(waveA * 2);
      const ribbon = distToQuadBezier(x, y, sx0, sy0, scx, scy, sx1, sy1, 12);
      if (ribbon.dist < 0.014 * (1 - ribbon.t * 0.5)) {
        commit(
          0.42,
          MAT_NEURAL,
          ribbon.nx,
          ribbon.ny,
          0.85,
          0.95,
          1 - ribbon.t,
          0.78 * spinneretGlow
        );
      }
    }
  }

  // Articulated Triangular Mantis Head + Crown Crest + Compound Jewel Eyes + Mandibles + Whipping Antennae
  const hdx = x - anchors.headX;
  const hdy = y - anchors.headY;
  const [hxRot, hyRot] = rot2(hdx, hdy, headTurn * 0.55);
  const headT = clamp01((hyRot + 0.095) / 0.195);
  const headHalfW = (0.135 * (1 - headT * 0.66) + 0.032 * Math.sin(headT * Math.PI)) * (hyRot > -0.105 && hyRot < 0.115 ? 1 : 0);
  if (headHalfW > 0.005 && Math.abs(hxRot) < headHalfW) {
    const u = Math.abs(hxRot) / headHalfW;
    const crownCrest = Math.exp(-Math.pow(hxRot / 0.026, 2)) * 0.035 * (1 - headT * 0.7);
    const z = 0.44 + Math.sqrt(Math.max(0, 1 - u * u)) * 0.14 + crownCrest;
    commit(
      z,
      crownCrest > 0.022 ? MAT_NEURAL : MAT_CHITIN,
      (hxRot / headHalfW) * 0.78,
      (headT - 0.4) * 0.5,
      0.85,
      0.76 + 0.24 * (1 - u),
      crownCrest * 30,
      crownCrest > 0.022 ? 0.64 : 0.22
    );
  }

  for (let side = -1; side <= 1; side += 2) {
    const [eOffX, eOffY] = rot2(side * 0.102, -0.032, -headTurn * 0.55);
    const ex = anchors.headX + eOffX;
    const ey = anchors.headY + eOffY;
    const edx = (x - ex) / 0.048;
    const edy = (y - ey) / 0.038;
    const ed = Math.hypot(edx, edy);
    if (ed < 1.0) {
      const z = 0.53 + Math.sqrt(Math.max(0, 1 - ed * ed)) * 0.08;
      commit(z, MAT_EYE, edx * 0.7, edy * 0.7, 0.88, 1.0, 1 - ed, 0.94);
    }

    // Articulated Snapping Serrated Mandibles
    const mandSpread = mandibleOpen * 0.042;
    const mand = distToQuadBezier(
      x, y,
      anchors.headX + side * 0.042, anchors.headY + 0.082,
      anchors.headX + side * (0.068 + mandSpread), anchors.headY + 0.135,
      anchors.headX + side * (0.020 + mandSpread * 1.15), anchors.headY + 0.172,
      8
    );
    if (mand.dist < 0.017 * (1 - mand.t * 0.6)) {
      commit(0.49, MAT_SCYTHE, mand.nx, mand.ny, 0.82, 0.92, 0.75, 0.58 + mandibleOpen * 0.2);
    }

    // Sweeping Whipping Plumed Sensory Antennae arching around the rose halo
    const antWave = Math.sin(pose.phase * Math.PI * 2 + side) * 0.042 + antennaWhip * side * 0.085;
    const ant = distToQuadBezier(
      x, y,
      anchors.headX + side * 0.045, anchors.headY - 0.085,
      anchors.headX + side * (0.28 + antWave), anchors.headY - 0.34 - Math.abs(antennaWhip) * 0.05,
      anchors.headX + side * (0.52 + antWave * 1.35), anchors.headY - 0.48 - pose.roseExpand * 0.04 + antennaWhip * 0.08,
      14
    );
    const antR = 0.0155 * (1 - ant.t * 0.6);
    if (ant.dist < antR) {
      commit(0.48, MAT_NEURAL, ant.nx, ant.ny, 0.78, 0.95, 1 - ant.t, 0.68);
    }
  }

  // =========================================================================
  // 6. TWIN INDEPENDENTLY ARTICULATED RAPTOR-SCYTHE FOREARMS
  // =========================================================================
  for (let side = -1; side <= 1; side += 2) {
    const fold = side < 0 ? (pose.leftScytheFold ?? pose.scytheFold) : (pose.rightScytheFold ?? pose.scytheFold);
    const lift = side < 0 ? (pose.leftScytheLift ?? 0) : (pose.rightScytheLift ?? 0);

    const shX = anchors.thoraxTopX + side * 0.14;
    const shY = 0.01 - lift * 0.08;

    const upperAng = side * (-0.36 + fold * 0.52 - lift * 0.45);
    const [elDx, elDy] = rot2(side * 0.31, -0.14 - lift * 0.10, upperAng);
    const elX = shX + elDx;
    const elY = shY + elDy;

    const foreAng = side * (0.18 - fold * 0.92 + lift * 0.35);
    const [wrDx, wrDy] = rot2(side * 0.21, 0.25, foreAng);
    const wrX = elX + wrDx;
    const wrY = elY + wrDy;

    const bladeAng = side * (0.08 - fold * 1.18 - lift * 0.28);
    const [mDx, mDy] = rot2(side * 0.10, 0.29, bladeAng);
    const [tDx, tDy] = rot2(-side * 0.25, 0.46, bladeAng);
    const midX = wrX + mDx;
    const midY = wrY + mDy;
    const tipX = wrX + tDx;
    const tipY = wrY + tDy;

    const armZBase = fold < -0.5 ? (side > 0 ? 0.58 : 0.52) : 0.38 + lift * 0.08;

    // Upper armored femur
    const uArmMidX = (shX + elX) * 0.5;
    const uArmMidY = (shY + elY) * 0.5 - 0.05;
    const uArm = distToQuadBezier(x, y, shX, shY, uArmMidX, uArmMidY, elX, elY, 10);
    const uArmR = 0.042 * (1 - uArm.t * 0.16);
    if (uArm.dist < uArmR) {
      const across = uArm.dist / uArmR;
      const z = armZBase + Math.sqrt(Math.max(0, 1 - across * across)) * 0.065;
      commit(
        z,
        across < 0.30 ? MAT_NEURAL : MAT_CHITIN,
        uArm.nx * 0.85,
        uArm.ny * 0.85,
        Math.sqrt(Math.max(0.18, 1 - across * across)),
        0.70 + 0.30 * (1 - across),
        uArm.t,
        across < 0.30 ? 0.58 : 0.18
      );
    }

    // Spined raptorial forearm (elbow -> wrist)
    const fArm = distToSegment(x, y, elX, elY, wrX, wrY);
    const fArmR = 0.046 * (0.74 + 0.36 * Math.sin(fArm.t * Math.PI));
    if (fArm.dist < fArmR) {
      const across = fArm.dist / fArmR;
      const z = armZBase + 0.04 + Math.sqrt(Math.max(0, 1 - across * across)) * 0.065;
      const ridge = Math.sin(fArm.t * 20) * 0.25;
      commit(
        z,
        across < 0.30 ? MAT_SCYTHE : MAT_CHITIN,
        (x - (elX + (wrX - elX) * fArm.t)) / fArmR,
        (y - (elY + (wrY - elY) * fArm.t)) / fArmR,
        Math.sqrt(Math.max(0.18, 1 - across * across)),
        0.74 + 0.26 * (1 - across),
        ridge,
        across < 0.30 ? 0.55 : 0.18
      );
    }

    // Curved Plasma-Cyan Crescent Scythe Blade
    const blade = distToQuadBezier(x, y, wrX, wrY, midX, midY, tipX, tipY, 16);
    const serration = blade.t > 0.15 && blade.t < 0.85 ? Math.max(0, Math.sin(blade.t * 36)) * 0.012 : 0;
    const bladeHalfW = (0.060 * Math.sin(Math.pow(blade.t, 0.7) * Math.PI * 0.92) + 0.013 * (1 - blade.t)) + serration;
    if (blade.dist < bladeHalfW) {
      const across = blade.dist / Math.max(0.004, bladeHalfW);
      const bevel = 1 - across;
      const z = armZBase + 0.09 + bevel * 0.075;
      const isEdgeGlint = across > 0.66 || bevel > 0.74;
      commit(
        z,
        MAT_SCYTHE,
        blade.nx * 0.78,
        blade.ny * 0.78,
        0.60 + bevel * 0.38,
        0.78 + 0.22 * bevel,
        isEdgeGlint ? 1.0 : bevel,
        0.52 + (isEdgeGlint ? 0.45 : 0.16) + pose.coreCharge * 0.12
      );
    }

    // Taut silk filament strung between elbow & scythe tip
    const silk = distToSegment(x, y, elX, elY, tipX, tipY);
    if (silk.dist < 0.008 && silk.t > 0.12 && silk.t < 0.88) {
      commit(
        armZBase - 0.04,
        MAT_WEB,
        0,
        0,
        1,
        0.85,
        0.85,
        0.58 + pose.webPulse * 0.35
      );
    }
  }

  return {
    z: bestZ,
    mat,
    nx: bnx,
    ny: bny,
    nz: bnz,
    ao: bao,
    detail: bDetail,
    emissive: bEmissive,
  };
}

/**
 * Sculpts one high-detail 124×70 Web Bloom ASCII + 16-ink frame using true 3D
 * lighting and contour-aware directional ASCII glyphs (zero flicker, zero crop).
 */
export function sculptWebBloomFrame(
  pose: WebBloomFramePose,
  cols = WEB_BLOOM_GRID_COLS,
  rows = WEB_BLOOM_GRID_ROWS
): SculptedWebBloomGrid {
  const total = cols * rows;
  const hitZ = new Float32Array(total);
  const hitMat = new Uint8Array(total);
  const hitShade = new Float32Array(total);
  const hitNx = new Float32Array(total);
  const hitNy = new Float32Array(total);
  const hitEmissive = new Float32Array(total);
  const hitDetail = new Float32Array(total);

  const lx = -0.45;
  const ly = -0.58;
  const lz = 0.68;

  const cellAspect = MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO;
  const aspectSpanX = (cols * cellAspect) / rows;
  const anchors = computeBodyAnchors(pose);

  for (let r = 0; r < rows; r++) {
    const uy = ((r + 0.5) / rows) * 2 - 1;
    const rowBase = r * cols;
    for (let c = 0; c < cols; c++) {
      const ux = (((c + 0.5) / cols) * 2 - 1) * aspectSpanX;
      const idx = rowBase + c;
      const h = sampleWebBloomSurface(ux, uy, pose, anchors);
      hitZ[idx] = h.z;
      hitMat[idx] = h.mat;
      if (h.mat === MAT_EMPTY) continue;

      const ndotl = Math.max(0, h.nx * lx + h.ny * ly + h.nz * lz);
      const halfZ = 0.78;
      const ndoth = Math.max(0, h.nx * -0.24 + h.ny * -0.32 + h.nz * halfZ);
      const specPow = h.mat === MAT_SCYTHE || h.mat === MAT_EYE ? 14 : h.mat === MAT_CHITIN ? 10 : 6;
      const spec = Math.pow(ndoth, specPow) * (h.mat === MAT_SCYTHE ? 0.65 : 0.42);
      const fresnel = Math.pow(1 - clamp01(h.nz), 2.1) * 0.48;

      const baseLum = (0.18 + 0.74 * ndotl + spec + fresnel) * h.ao + h.emissive * 0.45;
      hitShade[idx] = clamp01(baseLum);
      hitNx[idx] = h.nx;
      hitNy[idx] = h.ny;
      hitEmissive[idx] = h.emissive;
      hitDetail[idx] = h.detail;
    }
  }

  const lines: string[] = new Array(rows);
  const paletteCodes = new Uint8Array(total);
  paletteCodes.fill(255);
  let nonSpaceCount = 0;

  for (let r = 0; r < rows; r++) {
    let line = '';
    const rowBase = r * cols;
    for (let c = 0; c < cols; c++) {
      const idx = rowBase + c;
      const m = hitMat[idx];
      if (m === MAT_EMPTY) {
        line += ' ';
        continue;
      }

      const shade = hitShade[idx];
      const em = hitEmissive[idx];
      const det = hitDetail[idx];
      const z0 = hitZ[idx];

      const leftEmpty = c === 0 || hitMat[idx - 1] === MAT_EMPTY || Math.abs(hitZ[idx - 1] - z0) > 0.14;
      const rightEmpty = c === cols - 1 || hitMat[idx + 1] === MAT_EMPTY || Math.abs(hitZ[idx + 1] - z0) > 0.14;
      const upEmpty = r === 0 || hitMat[idx - cols] === MAT_EMPTY || Math.abs(hitZ[idx - cols] - z0) > 0.14;
      const downEmpty = r === rows - 1 || hitMat[idx + cols] === MAT_EMPTY || Math.abs(hitZ[idx + cols] - z0) > 0.14;
      const isEdge = leftEmpty || rightEmpty || upEmpty || downEmpty;

      let ch = ' ';
      let inkIdx = 3;

      if (m === MAT_WEB) {
        if (det > 0.92) {
          ch = '*';
          inkIdx = 15;
        } else {
          const gx = (leftEmpty ? -1 : 0) + (rightEmpty ? 1 : 0) + hitNx[idx];
          const gy = (upEmpty ? -1 : 0) + (downEmpty ? 1 : 0) + hitNy[idx];
          ch = pickContourGlyph(gx, gy, 0.32 + em * 0.24);
          inkIdx = em > 0.48 ? 14 : 13;
        }
      } else if (m === MAT_CORE) {
        const coreChars = ['*', 'O', '0', 'Q', '%', '#', '@'];
        const ci = Math.min(coreChars.length - 1, Math.floor(clamp01(shade * 0.7 + em * 0.45) * coreChars.length));
        ch = pose.isFiringBeam && em > 0.85 ? '@' : coreChars[ci];
        inkIdx = em > 0.68 || shade > 0.74 ? 4 : 3;
      } else if (m === MAT_EYE) {
        ch = det > 0.52 ? '@' : '8';
        inkIdx = det > 0.46 ? 12 : 11;
      } else {
        const micro = (((r * 13 + c * 29) & 7) / 7 - 0.5) * 0.045;
        const s = clamp01(shade + micro);

        if (isEdge && m !== MAT_NEURAL) {
          const gx = (rightEmpty ? 1 : 0) - (leftEmpty ? 1 : 0) + hitNx[idx] * 0.65;
          const gy = (downEmpty ? 1 : 0) - (upEmpty ? 1 : 0) + hitNy[idx] * 0.65;
          ch = pickContourGlyph(gx, gy, Math.max(0.28, s));
        } else if (m === MAT_SCYTHE && s > 0.72) {
          const edgeChars = ['/', '\\', '=', 'V', 'Y', 'X', 'W', '#'];
          ch = edgeChars[Math.min(edgeChars.length - 1, Math.floor(s * edgeChars.length))];
        } else {
          const rampIdx = Math.max(
            0,
            Math.min(DENSITY_RAMP.length - 1, Math.floor(Math.pow(s, 0.86) * (DENSITY_RAMP.length - 1)))
          );
          ch = DENSITY_RAMP[rampIdx];
        }

        if (m === MAT_ROSE) {
          if (s > 0.82 || (em > 0.62 && s > 0.62)) inkIdx = 4;
          else if (s > 0.55 || em > 0.40) inkIdx = 3;
          else if (s > 0.35) inkIdx = 2;
          else if (s > 0.20) inkIdx = 1;
          else inkIdx = 0;
        } else if (m === MAT_CALYX) {
          inkIdx = s > 0.50 ? 7 : 6;
        } else if (m === MAT_CHITIN) {
          if (s > 0.60) inkIdx = 7;
          else if (s > 0.32) inkIdx = 6;
          else inkIdx = 5;
        } else if (m === MAT_NEURAL) {
          inkIdx = s > 0.70 ? 12 : 8;
        } else if (m === MAT_SCYTHE) {
          if (s > 0.82 || det > 0.9) inkIdx = 12;
          else if (s > 0.56) inkIdx = 11;
          else if (s > 0.32) inkIdx = 10;
          else inkIdx = 9;
        }
      }

      line += ch;
      paletteCodes[idx] = inkIdx;
      nonSpaceCount++;
    }
    lines[r] = line;
  }

  // Convert model-space rose core & spinneret coordinates back into normalized [0..1] grid space
  const modelToNormalized = (mx: number, my: number): [number, number] => {
    const [uxUnscaled, uyUnscaled] = rot2(mx, my + pose.pitch * 0.095, -pose.roll);
    const ux = uxUnscaled * MODEL_FIT;
    const uy = (uyUnscaled + pose.breathe * 0.032) * MODEL_FIT;
    const nx = clamp01(0.5 + ux / (2 * aspectSpanX));
    const ny = clamp01(0.5 + uy * 0.5);
    return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
  };

  return {
    cols,
    rows,
    lines,
    paletteCodes,
    coreOrigin: modelToNormalized(anchors.roseCx, anchors.roseCy),
    spinneretOrigin: modelToNormalized(anchors.spinneretX, anchors.spinneretY),
    nonSpaceCount,
  };
}

export function encodeWebBloomFrame(grid: SculptedWebBloomGrid): CompactWebBloomFrame {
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
        const code = grid.paletteCodes[rowBase + c];
        codes += hexDigits[code & 15];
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
    core: grid.coreOrigin,
    spinneret: grid.spinneretOrigin,
  };
}

/**
 * Generates the genuine 48-frame `--- 0` .. `--- 47` ASCII `.txt` asset for
 * Web Bloom in the exact same format as Griffin, Hydra, Kraken, and Phoenix.
 */
export function generateWebBloomTxtAsset(frameCount = 48): string {
  const chunks: string[] = [];
  for (let i = 0; i < frameCount; i++) {
    const t = i / frameCount;
    const ang = t * Math.PI * 2;
    const pose: WebBloomFramePose = {
      phase: t,
      breathe: Math.sin(ang),
      yaw: Math.sin(ang) * 0.18,
      roll: Math.sin(ang * 2) * 0.025,
      pitch: Math.cos(ang) * 0.06,
      roseExpand: 0.12 + 0.14 * (0.5 - 0.5 * Math.cos(ang * 2)),
      roseTwist: ang * 0.35,
      roseInnerTwist: -ang * 0.25,
      scytheFold: Math.sin(ang) * 0.22,
      leftScytheLift: Math.sin(ang) * 0.08,
      rightScytheLift: -Math.sin(ang) * 0.08,
      abdomenSway: Math.sin(ang) * 0.08,
      headTurn: Math.sin(ang) * 0.08,
      antennaWhip: Math.sin(ang) * 0.25,
      coreCharge: 0.25 + 0.25 * (0.5 - 0.5 * Math.cos(ang * 2)),
      isFiringBeam: false,
      webPulse: t,
      legCycle: ang,
    };
    const grid = sculptWebBloomFrame(pose);
    const cleanLines = grid.lines.map((ln) =>
      ln.replace(/[^\x20-\x7E]/g, (ch) => (SOURCE_CHAR_DENSITY[ch] !== undefined ? ch : '*'))
    );
    chunks.push(`--- ${i}\n${cleanLines.join('\n')}\n`);
  }
  return chunks.join('\n');
}

export interface WebBloomBankSet {
  idle: CompactWebBloomFrame[];
  beamWindup: CompactWebBloomFrame[];
  beamFire: CompactWebBloomFrame[];
  webSpin: CompactWebBloomFrame[];
  dashStrike: CompactWebBloomFrame[];
  guardSpiral: CompactWebBloomFrame[];
}

/**
 * Sculpts all 6 articulated animation banks (78 ultra-detailed 124×70 3D ASCII frames):
 * - idle (16f)
 * - beamWindup (12f)
 * - beamFire (10f)
 * - webSpin (16f) — full-body articulated weaving (whipping abdomen, alternating scythe strokes, tripod leg pluck, snapping mandibles, NO flat skew!)
 * - dashStrike (12f) — crouched predatory coil -> explosive double-scythe slash cleave
 * - guardSpiral (12f) — crossed X-shield chrysalis with spinning Cyber-Rose mandala
 */
export function buildWebBloomAnimationBanks(): WebBloomBankSet {
  const idle: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const a = t * Math.PI * 2;
    idle.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: Math.sin(a),
          yaw: Math.sin(a) * 0.14,
          roll: Math.sin(a) * 0.02,
          pitch: Math.cos(a) * 0.05,
          roseExpand: 0.08 + 0.1 * (0.5 - 0.5 * Math.cos(a)),
          roseTwist: a * 0.25,
          roseInnerTwist: -a * 0.18,
          scytheFold: Math.sin(a) * 0.16,
          leftScytheLift: Math.sin(a) * 0.08,
          rightScytheLift: -Math.sin(a) * 0.08,
          headTurn: Math.sin(a) * 0.07,
          abdomenSway: Math.sin(a) * 0.06,
          antennaWhip: Math.sin(a) * 0.25,
          coreCharge: 0.22 + 0.18 * (0.5 - 0.5 * Math.cos(a)),
          isFiringBeam: false,
          webPulse: t,
          legCycle: a,
          legGaitAmp: 1.0,
        })
      )
    );
  }

  const beamWindup: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const ease = smoothstep(0, 1, t);
    beamWindup.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: Math.sin(t * Math.PI * 6) * 0.35 * t,
          yaw: 0,
          roll: Math.sin(t * Math.PI * 8) * 0.025 * t,
          pitch: -0.32 * ease,
          roseExpand: 0.10 + 0.90 * ease,
          roseTwist: ease * 1.5,
          roseInnerTwist: -ease * 1.9,
          scytheFold: 0.85 * ease,
          leftScytheLift: 0.36 * ease,
          rightScytheLift: 0.36 * ease,
          headNod: -0.16 * ease,
          mandibleOpen: ease,
          antennaWhip: Math.sin(t * Math.PI * 6) * 0.45 * ease,
          abdomenCurl: -0.18 * ease,
          legSpread: 0.22 * ease,
          coreCharge: 0.30 + 0.70 * ease,
          isFiringBeam: false,
          webPulse: t,
          legCycle: t * Math.PI * 2,
          legGaitAmp: 0.8,
        })
      )
    );
  }

  const beamFire: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const kick = Math.sin(t * Math.PI * 6);
    beamFire.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: kick * 0.55,
          yaw: Math.sin(t * Math.PI * 4) * 0.06,
          roll: Math.sin(t * Math.PI * 6) * 0.032,
          pitch: -0.26 + 0.14 * t + kick * 0.05,
          roseExpand: 1.0 - 0.12 * t,
          roseTwist: 1.5 + t * 2.1,
          roseInnerTwist: -1.9 - t * 2.6,
          scytheFold: 0.86 + kick * 0.08,
          leftScytheLift: 0.38 + kick * 0.06,
          rightScytheLift: 0.38 - kick * 0.06,
          headNod: -0.12 + kick * 0.06,
          mandibleOpen: 1.0,
          antennaWhip: kick * 0.65,
          abdomenSway: kick * 0.10,
          abdomenCurl: -0.15 + kick * 0.08,
          legSpread: 0.24,
          coreCharge: 1.0,
          isFiringBeam: true,
          webPulse: t,
          legCycle: t * Math.PI * 4,
          legGaitAmp: 1.2,
        })
      )
    );
  }

  // FULL-BODY ARTICULATED WEB WEAVING (Zero global horizontal skew!)
  const webSpin: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const a = t * Math.PI * 2;
    const sweep = Math.sin(a);
    const sweepCos = Math.cos(a);
    webSpin.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: Math.sin(a * 2) * 0.35,
          yaw: sweep * 0.38, // Subtle 3D layer parallax only (NO flat horizontal skew!)
          roll: sweep * 0.065,
          pitch: 0.08 + 0.08 * sweepCos,
          roseExpand: 0.34 + 0.16 * Math.sin(a * 2),
          roseTwist: a * 1.4,
          roseInnerTwist: -a * 2.2,
          scytheFold: 0.15,
          // Alternating left/right raptorial scythe silk-weaving strokes!
          leftScytheFold: -0.45 + sweep * 0.85,
          rightScytheFold: -0.45 - sweep * 0.85,
          leftScytheLift: 0.12 + sweepCos * 0.36,
          rightScytheLift: 0.12 - sweepCos * 0.36,
          // Dramatic whipping segmented abdomen & glowing tail spinneret casting silk!
          abdomenSway: sweep * 0.36,
          abdomenCurl: 0.24 + 0.10 * sweepCos,
          spinneretGlow: 0.78 + 0.22 * Math.sin(a * 4),
          // Head tracks active weaving scythe, mandibles snap, antennae whip!
          headTurn: sweep * 0.24,
          headNod: 0.08 * sweepCos,
          mandibleOpen: 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(a * 2)),
          antennaWhip: Math.sin(a * 2) * 0.85,
          // Energetic tripod 6-leg silk plucking gait!
          legCycle: a * 2,
          legGaitAmp: 2.15,
          legSpread: 0.10 * sweepCos,
          coreCharge: 0.52 + 0.22 * Math.sin(a * 2),
          isFiringBeam: false,
          webPulse: t,
        })
      )
    );
  }

  // DEDICATED THREAD DASH BANK: Predatory coil (0..4) -> Double-Scythe Cleave Lunge (5..11)
  const dashStrike: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const isPrep = i < 5;
    const prepT = isPrep ? i / 4 : 1;
    const slashT = isPrep ? 0 : (i - 4) / 7;
    const slashArc = Math.sin(slashT * Math.PI);

    dashStrike.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: isPrep ? -0.25 * prepT : 0.25 * slashArc,
          yaw: isPrep ? 0 : Math.sin(slashT * Math.PI * 2) * 0.25,
          roll: isPrep ? 0 : Math.sin(slashT * Math.PI * 2) * 0.075,
          pitch: isPrep ? 0.22 * prepT : -0.14 + 0.24 * slashArc,
          roseExpand: isPrep ? 0.16 * prepT : 0.45 * slashArc,
          roseTwist: t * 2.2,
          roseInnerTwist: -t * 2.8,
          scytheFold: isPrep ? 0.75 * prepT : 0.75 - 1.75 * slashArc,
          leftScytheFold: isPrep ? 0.78 * prepT : 0.75 - 1.85 * Math.sin(Math.min(1, slashT * 1.15) * Math.PI),
          rightScytheFold: isPrep ? 0.78 * prepT : 0.75 - 1.85 * Math.sin(Math.max(0, slashT - 0.1) * Math.PI),
          leftScytheLift: isPrep ? 0.25 * prepT : -0.22 * slashArc,
          rightScytheLift: isPrep ? 0.25 * prepT : -0.22 * slashArc,
          headNod: isPrep ? 0.18 * prepT : -0.08 * slashArc,
          headTurn: isPrep ? 0 : Math.sin(slashT * Math.PI * 2) * 0.16,
          mandibleOpen: isPrep ? 0.4 * prepT : 0.95 * slashArc,
          antennaWhip: isPrep ? -0.65 * prepT : -0.95,
          abdomenSway: isPrep ? 0 : Math.sin(slashT * Math.PI * 2) * 0.18,
          abdomenCurl: isPrep ? 0.20 * prepT : -0.18 * slashArc,
          legSpread: isPrep ? -0.16 * prepT : 0.18 * slashArc,
          legCycle: t * Math.PI * 3,
          legGaitAmp: isPrep ? 0.6 : 1.7,
          coreCharge: isPrep ? 0.4 + 0.4 * prepT : 0.85,
          isFiringBeam: false,
          webPulse: t,
        })
      )
    );
  }

  // COSMIC POLLEN: Crossed Scythe X-Shield Chrysalis + Spinning Rose Mandala
  const guardSpiral: CompactWebBloomFrame[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const ease = smoothstep(0, 1, Math.min(1, t * 2.4));
    const a = t * Math.PI * 2;
    guardSpiral.push(
      encodeWebBloomFrame(
        sculptWebBloomFrame({
          phase: t,
          breathe: Math.sin(a) * 0.18,
          yaw: Math.sin(a) * 0.12,
          roll: Math.sin(a) * 0.025,
          pitch: 0.22 * ease,
          roseExpand: 0.28 + 0.36 * (0.5 + 0.5 * Math.sin(a)),
          roseTwist: a * 1.6,
          roseInnerTwist: -a * 2.4,
          scytheFold: -1.10 * ease,
          leftScytheLift: -0.10 * ease,
          rightScytheLift: -0.10 * ease,
          headNod: 0.14 * ease,
          mandibleOpen: 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(a)),
          antennaWhip: Math.sin(a) * 0.45,
          abdomenCurl: 0.26 * ease,
          legSpread: -0.20 * ease,
          coreCharge: 0.65 + 0.32 * (0.5 + 0.5 * Math.sin(a)),
          isFiringBeam: false,
          webPulse: t,
          legCycle: a,
          legGaitAmp: 0.75,
        })
      )
    );
  }

  return { idle, beamWindup, beamFire, webSpin, dashStrike, guardSpiral };
}

export interface WebBloomHtmlOptions {
  bossTitle?: string;
  bossSubtitle?: string;
  banks?: WebBloomBankSet;
}

/**
 * Generates the upgraded standalone `Web_Bloom.html` boss encounter pairing the
 * 78-frame uncropped 3D sculpted ASCII Cyber-Rose Mantis with full-body articulated
 * attacks, boss-grade VFX warnings, original verbatim dialogue, Purgatory
 * MIMIC_CORE HP/phase sync, #wp-boss-favicon, and MV3-CSP data loading.
 */
export function generateWebBloomBossHtml(options: WebBloomHtmlOptions = {}): string {
  const bossTitle = (options.bossTitle ?? 'Web Bloom').trim() || 'Web Bloom';
  const bossSubtitle =
    (options.bossSubtitle ?? 'Entanglement Guard').trim() || 'Entanglement Guard';
  const banks = options.banks ?? buildWebBloomAnimationBanks();

  const payload = {
    meta: {
      creature: 'web-bloom',
      title: bossTitle,
      subtitle: bossSubtitle,
      cols: WEB_BLOOM_GRID_COLS,
      rows: WEB_BLOOM_GRID_ROWS,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      totalDuration: 330,
      inks: WEB_BLOOM_INKS,
    },
    banks,
  };

  const escapedTitle = escapeHtmlText(bossTitle);
  const escapedSubtitle = escapeHtmlText(bossSubtitle);
  const encodedPayloadJsArg = safeJsonForScriptTag(JSON.stringify(payload));

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#03060a"/><circle cx="32" cy="26" r="15" fill="none" stroke="#ff2a9d" stroke-width="3.5"/><path d="M16 42 L32 24 L48 42 M22 52 L32 36 L42 52" fill="none" stroke="#5cf2d6" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="26" r="5" fill="#ffe3f7"/></svg>`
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
      --bg-center: #190822;
      --bg-edge: #03060a;
      --accent: #ff0096;
      --accent-bright: #ffe6f9;
      --accent-rgb: 255, 0, 150;
      --hud-accent-rgb: 255, 0, 150;
      --cyan: #5cf2d6;
      --cyan-rgb: 92, 242, 214;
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
        radial-gradient(circle at 50% 42%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 20% 22%, rgba(var(--accent-rgb), 0.14) 0%, transparent 46%),
        radial-gradient(circle at 80% 78%, rgba(var(--cyan-rgb), 0.11) 0%, transparent 48%);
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
      filter: drop-shadow(0 0 18px rgba(255, 0, 150, 0.42)) drop-shadow(0 0 36px rgba(92, 242, 214, 0.22));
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
      background: radial-gradient(circle at center, transparent 16%, rgba(3, 6, 10, 0.90) 100%);
      pointer-events: none;
      opacity: 0.9;
      transition: opacity 0.35s ease;
    }

    #flash-veil {
      position: fixed;
      inset: 0;
      z-index: 22;
      pointer-events: none;
      background: radial-gradient(circle at var(--flash-x) var(--flash-y), rgba(255, 227, 247, 0.85) 0%, rgba(255, 0, 150, 0.38) 38%, transparent 72%);
      opacity: var(--flash);
    }

    .petal-particle {
      position: fixed;
      width: 8px;
      height: 12px;
      background: #ff00aa;
      border-radius: 50% 0 50% 0;
      pointer-events: none;
      z-index: 2;
      box-shadow: 0 0 10px #ff00ff;
      opacity: 0.45;
      animation: driftDown linear infinite;
    }

    @keyframes driftDown {
      0% { transform: translateY(-10vh) translateX(0px) rotate(0deg); opacity: 0; }
      20% { opacity: 0.56; }
      80% { opacity: 0.56; }
      100% { transform: translateY(110vh) translateX(52px) rotate(360deg); opacity: 0; }
    }

    /* Exact original Web Bloom Boss HUD dialogue plate */
    #narrative-container {
      --hud-accent-rgb: 255, 0, 150;
      position: fixed;
      left: 50%;
      bottom: clamp(96px, 18vh, 200px);
      transform: translateX(-50%);
      z-index: 50;
      width: min(92vw, 1080px);
      text-align: center;
      pointer-events: none;
      will-change: transform, opacity;
      transition: opacity 0.5s ease;
    }

    #narrative {
      display: inline-block;
      box-sizing: border-box;
      max-width: 100%;
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      font-size: clamp(0.95rem, min(2.9vw, 5.6vh), 2.4rem);
      line-height: 1.2;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      text-align: center;
      overflow-wrap: break-word;
      color: #f5f8ff;
      padding: clamp(10px, 1.6vh, 20px) clamp(18px, 3.4vw, 52px);
      background: linear-gradient(180deg, rgba(12, 16, 24, 0.92) 0%, rgba(4, 6, 11, 0.95) 100%);
      border: max(2px, 0.22vh) solid rgba(var(--hud-accent-rgb), 0.85);
      border-radius: clamp(8px, 1vw, 14px);
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 0.55em rgba(var(--hud-accent-rgb), 0.6);
      box-shadow: 0 0 clamp(16px, 2.4vw, 44px) rgba(var(--hud-accent-rgb), 0.3),
        inset 0 0 clamp(12px, 1.8vw, 30px) rgba(var(--hud-accent-rgb), 0.16);
      transition: opacity 0.5s ease, border-color 0.35s ease, box-shadow 0.35s ease, text-shadow 0.35s ease;
    }

    #narrative[data-tone="muted"] { --hud-accent-rgb: 154, 164, 178; }
    #narrative[data-tone="danger"] { --hud-accent-rgb: 255, 77, 77; }
    #narrative[data-tone="warn"] { --hud-accent-rgb: 255, 176, 32; }
    #narrative[data-tone="success"] { --hud-accent-rgb: 53, 224, 138; }

    #timer-container {
      position: fixed;
      bottom: 30px;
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
      background: rgba(10, 12, 20, 0.82);
      border: 1px solid rgba(var(--accent-rgb), 0.55);
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #ff0096 0%, #5cf2d6 100%);
      box-shadow: 0 0 14px rgba(255, 0, 150, 0.8);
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
      --hud-accent-rgb: 255, 0, 150;
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: clamp(12px, 2.4vh, 28px);
      padding: clamp(16px, 6vw, 64px);
      text-align: center;
      background: #03060a;
      color: rgb(var(--hud-accent-rgb));
      transition: opacity 0.5s ease;
    }

    #loading-title {
      font-size: clamp(1.05rem, min(3.4vw, 5.2vh), 2.6rem);
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #f5f8ff;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9), 0 0 0.6em rgba(var(--hud-accent-rgb), 0.85);
      animation: wpBossLoadPulse 1.8s ease-in-out infinite;
    }

    #loading-bar-bg {
      width: min(420px, 78vw);
      height: clamp(6px, 1.1vh, 12px);
      background: rgba(0, 0, 0, 0.72);
      border: 1px solid rgba(var(--hud-accent-rgb), 0.75);
      border-radius: 999px;
      overflow: hidden;
    }

    #loading-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, rgba(var(--hud-accent-rgb), 0.35), rgb(var(--hud-accent-rgb)));
      box-shadow: 0 0 clamp(8px, 1.4vw, 18px) rgba(var(--hud-accent-rgb), 0.85);
      transition: width 0.15s linear;
    }

    #loading-status {
      font-size: clamp(9px, 1.5vh, 13px);
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(245, 248, 255, 0.72);
    }

    #loading-status:empty { display: none; }

    @keyframes wpBossLoadPulse {
      0%, 100% { opacity: 0.72; }
      50% { opacity: 1; }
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
      border-left: 2px solid rgba(255, 69, 170, 0.92);
      border-right: 2px solid rgba(255, 69, 170, 0.92);
      background: linear-gradient(180deg, rgba(255, 0, 150, 0.26) 0%, rgba(255, 0, 150, 0.08) 100%);
      box-shadow: 0 0 22px rgba(255, 0, 150, 0.42), inset 0 0 18px rgba(255, 69, 170, 0.24);
      overflow: hidden;
    }

    .telegraph.lane.cyan {
      border-left-color: rgba(92, 242, 214, 0.95);
      border-right-color: rgba(92, 242, 214, 0.95);
      background: linear-gradient(180deg, rgba(92, 242, 214, 0.24) 0%, rgba(92, 242, 214, 0.06) 100%);
      box-shadow: 0 0 20px rgba(92, 242, 214, 0.45), inset 0 0 14px rgba(92, 242, 214, 0.22);
    }

    .telegraph.lane .telegraph-fill {
      position: absolute;
      inset: 0;
      transform-origin: top center;
      transform: scaleY(0);
      background: linear-gradient(180deg, rgba(255, 230, 249, 0.56) 0%, rgba(255, 0, 150, 0.26) 100%);
    }

    .telegraph.lane.cyan .telegraph-fill {
      background: linear-gradient(180deg, rgba(212, 255, 249, 0.55) 0%, rgba(92, 242, 214, 0.24) 100%);
    }

    .telegraph.lane.locked {
      border-left-color: #ffffff;
      border-right-color: #ffffff;
      box-shadow: 0 0 36px rgba(255, 0, 150, 0.95), 0 0 16px #ffffff;
    }

    .telegraph.circle {
      border-radius: 50%;
      transform: translate(-50%, -50%);
      border: 2px dashed rgba(92, 242, 214, 0.92);
      background: radial-gradient(circle, rgba(92, 242, 214, 0.14) 0%, rgba(92, 242, 214, 0.03) 68%, transparent 100%);
      box-shadow: 0 0 20px rgba(92, 242, 214, 0.42), inset 0 0 16px rgba(92, 242, 214, 0.2);
    }

    .telegraph.circle.rose {
      border-color: rgba(255, 69, 170, 0.95);
      background: radial-gradient(circle, rgba(255, 0, 150, 0.18) 0%, rgba(255, 0, 150, 0.04) 70%, transparent 100%);
      box-shadow: 0 0 22px rgba(255, 0, 150, 0.5), inset 0 0 16px rgba(255, 0, 150, 0.22);
    }

    .telegraph.circle .telegraph-fill {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      transform: scale(0.05);
      background: radial-gradient(circle, rgba(212, 255, 249, 0.35) 0%, rgba(92, 242, 214, 0.22) 72%, rgba(92, 242, 214, 0.55) 100%);
      border: 2px solid rgba(212, 255, 249, 0.85);
    }

    .telegraph.circle.rose .telegraph-fill {
      background: radial-gradient(circle, rgba(255, 230, 249, 0.38) 0%, rgba(255, 0, 150, 0.24) 72%, rgba(255, 69, 170, 0.65) 100%);
      border-color: rgba(255, 230, 249, 0.92);
    }

    @media (max-width: 640px) {
      #narrative-container { bottom: clamp(92px, 17vh, 140px); width: 94vw; }
      #narrative { font-size: clamp(0.8rem, min(4.8vw, 4.4vh), 1.4rem); letter-spacing: 0.1em; padding: clamp(8px, 1.4vh, 14px) clamp(12px, 4vw, 22px); }
    }

    @media (max-height: 480px) and (orientation: landscape) {
      #narrative-container { bottom: clamp(58px, 22vh, 96px); }
      #narrative { font-size: clamp(0.75rem, min(2.6vh, 3vw), 1.2rem); padding: 6px clamp(12px, 3vw, 24px); }
    }
  </style>
</head>
<body data-ws-mimic-boss="true">
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="overlay"></div>
  <div id="flash-veil"></div>

  <div id="narrative-container">
    <div id="narrative">WEB BLOOM ACTIVE</div>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <div id="loading-screen">
    <div id="loading-title">WEAVING ACCESS NET</div>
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

  <!-- Sculpted 78-Frame 3D ASCII Web Bloom Payload (MV3-CSP Safe Assignment) -->
  <script>window.__WEB_BLOOM_DATA__ = JSON.parse(${encodedPayloadJsArg});</script>

  <script>
    (function () {
      const DATA = window.__WEB_BLOOM_DATA__;
      const INKS = DATA.meta.inks;
      const TOTAL_DURATION = DATA.meta.totalDuration || 330;
      const MONO_STACK = '"JetBrains Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace';

      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');
      const narrEl = document.getElementById('narrative');
      const progBar = document.getElementById('progress-bar-fill');

      const BASE_W = 1040;
      const BASE_H = 740;
      canvas.width = BASE_W;
      canvas.height = BASE_H;

      // Ambient drifting neon petals
      for (let i = 0; i < 28; i++) {
        const p = document.createElement('div');
        p.className = 'petal-particle';
        p.style.left = (Math.random() * 100).toFixed(2) + 'vw';
        p.style.animationDuration = (5 + Math.random() * 10).toFixed(2) + 's';
        p.style.animationDelay = (Math.random() * 10).toFixed(2) + 's';
        if (i % 3 === 0) {
          p.style.background = '#5cf2d6';
          p.style.boxShadow = '0 0 10px #5cf2d6';
        }
        document.body.appendChild(p);
      }

      // Emoji projectile sprite cache (preserves Web Bloom's iconic 🌸 🕸️ 🥀 ☄️ 🕷️ 💠 💥 glyphs)
      const monsterEmojis = ['🌸', '🕸️', '🥀', '☄️', '🕷️', '💠', '💥'];
      const emojiCache = [];
      (function preRenderEmojis() {
        const size = 160;
        for (let idx = 0; idx < monsterEmojis.length; idx++) {
          const emoji = monsterEmojis[idx];
          const off = document.createElement('canvas');
          off.width = size;
          off.height = size;
          const octx = off.getContext('2d');
          const isHot = emoji === '🌸' || emoji === '☄️' || emoji === '💥';
          const isWeb = emoji === '🕸️' || emoji === '💠';
          const glowColor = isHot ? '#ff0096' : isWeb ? '#5cf2d6' : '#b24bff';

          const grad = octx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size * 0.44);
          grad.addColorStop(0, isHot ? 'rgba(255,0,150,0.44)' : isWeb ? 'rgba(92,242,214,0.38)' : 'rgba(178,75,255,0.36)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          octx.fillStyle = grad;
          octx.beginPath();
          octx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
          octx.fill();

          octx.font = Math.round(size * 0.58) + 'px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", serif';
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          octx.shadowColor = glowColor;
          octx.shadowBlur = 18;
          octx.fillStyle = '#ffffff';
          octx.fillText(emoji, size / 2, size / 2 + 2);
          emojiCache.push(off.toDataURL('image/png'));
        }
      })();

      // Prebake all 78 sculpted 3D ASCII frames into crisp offscreen canvases
      const bakedBanks = { idle: [], beamWindup: [], beamFire: [], webSpin: [], dashStrike: [], guardSpiral: [] };
      const bankKeys = ['idle', 'beamWindup', 'beamFire', 'webSpin', 'dashStrike', 'guardSpiral'];

      function bakeFrame(enc) {
        const pad = 20;
        const wRatio = DATA.meta.monoWidthRatio || 0.62;
        const hRatio = DATA.meta.monoLineHeightRatio || 1.05;
        const cols = DATA.meta.cols || enc.w || 124;
        const rows = DATA.meta.rows || enc.h || 70;
        const fontSize = Math.max(4.2, Math.min((BASE_W - pad * 2) / (cols * wRatio), (BASE_H - pad * 2) / (rows * hRatio)));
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
          core: enc.core || [0.5, 0.34],
          spinneret: enc.spinneret || [0.5, 0.78],
          geom: { originX, originY, charW, lineH, w: enc.w, h: enc.h }
        };
      }

      // Responsive Arena Layout (guarantees boss never clips off viewport edges)
      let vw = Math.max(320, window.innerWidth || 1280);
      let vh = Math.max(240, window.innerHeight || 720);
      const layout = { dispW: BASE_W, dispH: BASE_H, displayScale: 1, arenaScale: 1, homeY: 320 };

      function computeLayout() {
        vw = Math.max(320, window.innerWidth || 1280);
        vh = Math.max(240, window.innerHeight || 720);
        fxCanvas.width = vw;
        fxCanvas.height = vh;

        const isPortrait = vw <= 700 && vh >= vw;
        const maxW = Math.min(BASE_W, vw * (isPortrait ? 0.90 : 0.70));
        const maxH = Math.min(BASE_H, vh * (isPortrait ? 0.56 : 0.76));
        const displayScale = Math.max(0.30, Math.min(0.92, maxW / BASE_W, maxH / BASE_H));
        layout.displayScale = displayScale;
        layout.dispW = Math.round(BASE_W * displayScale);
        layout.dispH = Math.round(BASE_H * displayScale);
        layout.arenaScale = Math.max(0.48, Math.min(1.12, Math.min(vw / 1180, vh / 700)));
        const minSafeY = layout.dispH * 0.52;
        const maxSafeY = Math.max(minSafeY, vh - layout.dispH * 0.52);
        layout.homeY = Math.max(minSafeY, Math.min(maxSafeY, vh * 0.44));

        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
      }
      computeLayout();
      window.addEventListener('resize', computeLayout);

      function clampBossX(x) {
        const half = Math.min(vw * 0.42, layout.dispW * 0.52);
        return Math.max(half, Math.min(vw - half, x));
      }

      function clampBossY(y) {
        const half = Math.min(vh * 0.42, layout.dispH * 0.52);
        return Math.max(half, Math.min(vh - half, y));
      }

      // Combat State
      let bossX = vw * 0.5;
      let bossY = layout.homeY;
      let facing = 1;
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
      let shakeFrames = 0;
      let shakeAmp = 0;

      const mimics = [];
      const afterimages = [];
      const webRipples = [];
      const silkTethers = [];
      const slashArcs = [];
      const chargeMotes = [];
      const domTelegraphs = [];

      let beamAngle = Math.PI * 0.5;
      let beamLocked = false;
      let beamTelegraph = null;
      let dashPoints = [];
      let dashOrigin = { x: 0, y: 0 };
      let dashIndex = 0;
      let dashTelegraphs = [];
      let spiralAngle = 0;
      let spiralWarnProg = 0;
      const pendingTimers = [];

      // Exact original Web Bloom dialogue & phase timeline (preserved verbatim!)
      const phases = [
        { time: 0, text: 'WEB: FIRST THREAD', pattern: 'rose_beam', cooldown: 3.0 },
        { time: 30, text: 'VOID THREAD TRAP', pattern: 'web_trap', cooldown: 3.5 },
        { time: 60, text: 'THREAD DASH', pattern: 'zig_dash', cooldown: 3.0 },
        { time: 90, text: 'NETWORK POLLEN', pattern: 'cosmic_spiral', cooldown: 4.0 },
        { time: 120, text: 'BEAMS CONVERGE', pattern: 'rose_beam', cooldown: 2.0 },
        { time: 150, text: 'WEB GARDEN', pattern: 'web_trap', cooldown: 2.5 },
        { time: 180, text: 'RAPID THREAD', pattern: 'zig_dash', cooldown: 2.0 },
        { time: 210, text: 'BLOOM VOLLEY', pattern: 'cosmic_spiral', cooldown: 3.0 },
        { time: 240, text: 'GROWTH CHECK', pattern: 'rose_beam', cooldown: 1.5 },
        { time: 270, text: 'SPIRAL TRAP', pattern: 'cosmic_spiral', cooldown: 2.0 },
        { time: 300, text: 'FINAL WEB SEAL', pattern: 'zig_dash', cooldown: 1.5 }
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

      function mapAnchorToScreen(anchorNorm, fallbackOffsetY) {
        const entry = getCurrentEntry();
        if (entry && entry.geom && anchorNorm) {
          const g = entry.geom;
          const lx = (g.originX + anchorNorm[0] * g.w * g.charW - BASE_W * 0.5) * layout.displayScale * facing;
          const ly = (g.originY + anchorNorm[1] * g.h * g.lineH - BASE_H * 0.5) * layout.displayScale;
          return { x: bossX + lx, y: bossY + ly };
        }
        return { x: bossX, y: bossY + fallbackOffsetY };
      }

      function getRoseCorePos() {
        const entry = getCurrentEntry();
        return mapAnchorToScreen(entry && entry.core, -layout.dispH * 0.14);
      }

      function getSpinneretPos() {
        const entry = getCurrentEntry();
        return mapAnchorToScreen(entry && entry.spinneret, layout.dispH * 0.24);
      }

      // Boss-grade DOM + Canvas VFX Warning Helpers
      function spawnLaneWarning(x, y, angle, length, widthPx, colorClass) {
        const el = document.createElement('div');
        el.className = 'telegraph lane' + (colorClass ? ' ' + colorClass : '');
        el.style.left = (x - widthPx * 0.5) + 'px';
        el.style.top = y + 'px';
        el.style.width = widthPx + 'px';
        el.style.height = Math.round(length) + 'px';
        el.style.transform = 'rotate(' + (angle - Math.PI * 0.5).toFixed(4) + 'rad)';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);
        const obj = { el, fill, x, y, angle, length, widthPx };
        domTelegraphs.push(obj);
        return obj;
      }

      function spawnCircleWarning(x, y, radiusPx, durationMs, roseTheme) {
        const el = document.createElement('div');
        el.className = 'telegraph circle' + (roseTheme ? ' rose' : '');
        const d = Math.round(radiusPx * 2);
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        el.style.width = d + 'px';
        el.style.height = d + 'px';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);
        const obj = {
          el,
          fill,
          x,
          y,
          radius: radiusPx,
          life: durationMs / 16.6667,
          maxLife: durationMs / 16.6667,
          isCircle: true
        };
        domTelegraphs.push(obj);
        return obj;
      }

      function removeDomTelegraph(obj) {
        if (!obj) return;
        if (obj.el && obj.el.isConnected) obj.el.remove();
        const idx = domTelegraphs.indexOf(obj);
        if (idx >= 0) domTelegraphs.splice(idx, 1);
      }

      function spawnMinion(type, ox, oy, angle, speedMult) {
        if (isBossDead || mimics.length > 150) return;
        const sm = speedMult || 1.0;
        const img = document.createElement('img');
        let eIdx = 0;
        let scale = 0.5;
        let size = Math.round(130 * layout.arenaScale);
        let vx = 0;
        let vy = 0;
        let life = 300;

        if (type === 'beam_segment') {
          eIdx = 3;
          scale = 0.90 + Math.random() * 0.36;
          vx = Math.cos(angle) * 29 * layout.arenaScale;
          vy = Math.sin(angle) * 29 * layout.arenaScale;
          life = 64;
        } else if (type === 'web_trap') {
          eIdx = 1;
          scale = 1.10;
          life = 520;
        } else if (type === 'dash_mine') {
          eIdx = 2;
          scale = 0.60;
          life = 88;
        } else if (type === 'spiral_bullet') {
          eIdx = 0;
          scale = 0.44;
          vx = Math.cos(angle) * 5.6 * sm * layout.arenaScale;
          vy = Math.sin(angle) * 5.6 * sm * layout.arenaScale;
          life = 360;
        } else if (type === 'spiral_crystal') {
          eIdx = 5;
          scale = 0.40;
          vx = Math.cos(angle) * 4.8 * sm * layout.arenaScale;
          vy = Math.sin(angle) * 4.8 * sm * layout.arenaScale;
          life = 360;
        } else if (type === 'mine_explosion') {
          eIdx = 6;
          scale = 1.75;
          life = 28;
        }

        img.src = emojiCache[eIdx];
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.style.width = size + 'px';
        img.style.height = size + 'px';
        img.style.zIndex = String(Math.floor(1000 + Math.random() * 80));
        img.style.opacity = '1';
        document.body.appendChild(img);

        mimics.push({
          el: img,
          x: ox,
          y: oy,
          vx,
          vy,
          w: size,
          h: size,
          scale,
          life,
          type,
          baseAngle: angle,
          warned: false
        });
      }

      function createWebSnareWarning(tx, ty) {
        const sp = getSpinneretPos();
        const rad = Math.round(78 * layout.arenaScale);
        spawnCircleWarning(tx, ty, rad, 1050, false);
        silkTethers.push({
          x0: sp.x,
          y0: sp.y,
          x1: tx,
          y1: ty,
          life: 64,
          maxLife: 64
        });
        webRipples.push({ x: tx, y: ty, r: 16, maxR: rad * 1.45, life: 44, maxLife: 44, color: '#5cf2d6' });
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
        beamTelegraph = null;
        beamLocked = false;
        dashTelegraphs.length = 0;
        dashPoints.length = 0;
        afterimages.length = 0;
        webRipples.length = 0;
        silkTethers.length = 0;
        slashArcs.length = 0;
        chargeMotes.length = 0;
        spiralWarnProg = 0;
        document.querySelector('.overlay').style.opacity = '0.9';
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearDynamicEntities();
        executeThrottle = 0;
        if (pat === 'rose_beam') {
          bossState = 'beam_track';
          animBank = 'beamWindup';
          animIdx = 0;
          beamLocked = false;
        } else if (pat === 'web_trap') {
          bossState = 'web_cast';
          animBank = 'webSpin';
          animIdx = 0;
        } else if (pat === 'zig_dash') {
          bossState = 'dash_prep';
          animBank = 'dashStrike';
          animIdx = 0;
        } else if (pat === 'cosmic_spiral') {
          bossState = 'spiral_center';
          animBank = 'guardSpiral';
          animIdx = 0;
          spiralWarnProg = 0;
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearDynamicEntities();
        canvas.style.opacity = '0.28';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.innerText = 'THE WEB LOSES TENSION';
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
        facing = 1;
        clearDynamicEntities();
        canvas.style.opacity = '1';
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        canvas.style.display = '';
        if (progBar) progBar.style.width = '0%';
        if (narrEl) {
          narrEl.innerText = 'WEB BLOOM ACTIVE';
          delete narrEl.dataset.tone;
        }
        window.WPBossTime.reset();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered')) cleanseAndHalt();
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // 1. Dash afterimage silhouettes
        for (let i = afterimages.length - 1; i >= 0; i--) {
          const a = afterimages[i];
          a.life -= step;
          const alpha = Math.max(0, a.life / a.maxLife) * 0.42;
          if (a.canvas && alpha > 0.01) {
            fxCtx.save();
            fxCtx.globalAlpha = alpha;
            fxCtx.translate(a.x, a.y);
            fxCtx.scale(a.facing, 1);
            fxCtx.drawImage(a.canvas, -layout.dispW * 0.5, -layout.dispH * 0.5, layout.dispW, layout.dispH);
            fxCtx.restore();
          }
          if (a.life <= 0) afterimages.splice(i, 1);
        }

        // 2. Spinneret-to-Snare Silk Tether Beams (Web Snare warning VFX)
        for (let i = silkTethers.length - 1; i >= 0; i--) {
          const s = silkTethers[i];
          s.life -= step;
          const prog = 1 - Math.max(0, s.life / s.maxLife);
          const alpha = Math.sin(Math.min(1, prog * 2) * Math.PI * 0.5) * (1 - prog * 0.65);
          const sp = getSpinneretPos();
          const curX = sp.x + (s.x1 - sp.x) * Math.min(1, prog * 3.2);
          const curY = sp.y + (s.y1 - sp.y) * Math.min(1, prog * 3.2);
          fxCtx.save();
          fxCtx.strokeStyle = '#5cf2d6';
          fxCtx.shadowColor = '#5cf2d6';
          fxCtx.shadowBlur = 14;
          fxCtx.globalAlpha = Math.max(0, alpha * 0.9);
          fxCtx.lineWidth = 2.6;
          fxCtx.beginPath();
          fxCtx.moveTo(sp.x, sp.y);
          fxCtx.lineTo(curX, curY);
          fxCtx.stroke();

          // Target crosshairs & pulsing spinning web diamond at destination
          fxCtx.translate(s.x1, s.y1);
          fxCtx.rotate(prog * 3.2);
          const r = (24 + (1 - prog) * 32) * layout.arenaScale;
          fxCtx.strokeStyle = '#d4fff9';
          fxCtx.lineWidth = 1.8;
          fxCtx.beginPath();
          for (let k = 0; k < 6; k++) {
            const ang = (k / 6) * Math.PI * 2;
            fxCtx.moveTo(0, 0);
            fxCtx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          }
          fxCtx.stroke();
          fxCtx.restore();
          if (s.life <= 0) silkTethers.splice(i, 1);
        }

        // 3. Expanding glowing gossamer / rose shockwave rings
        for (let i = webRipples.length - 1; i >= 0; i--) {
          const w = webRipples[i];
          w.life -= step;
          const prog = 1 - Math.max(0, w.life / w.maxLife);
          const rad = w.r + (w.maxR - w.r) * prog;
          const alpha = (1 - prog) * 0.85;
          fxCtx.save();
          fxCtx.strokeStyle = w.color || '#5cf2d6';
          fxCtx.globalAlpha = alpha;
          fxCtx.lineWidth = 2.4;
          fxCtx.beginPath();
          fxCtx.arc(w.x, w.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          for (let s = 0; s < 8; s++) {
            const ang = (s / 8) * Math.PI * 2 + prog * 0.65;
            fxCtx.beginPath();
            fxCtx.moveTo(w.x, w.y);
            fxCtx.lineTo(w.x + Math.cos(ang) * rad, w.y + Math.sin(ang) * rad);
            fxCtx.stroke();
          }
          fxCtx.restore();
          if (w.life <= 0) webRipples.splice(i, 1);
        }

        // 4. Predatory Crescent Scythe Slash Arcs at Thread Dash turns
        for (let i = slashArcs.length - 1; i >= 0; i--) {
          const sl = slashArcs[i];
          sl.life -= step;
          const prog = 1 - Math.max(0, sl.life / sl.maxLife);
          const alpha = (1 - prog) * 0.92;
          fxCtx.save();
          fxCtx.translate(sl.x, sl.y);
          fxCtx.rotate(sl.angle);
          fxCtx.globalAlpha = alpha;
          fxCtx.strokeStyle = '#7dfff2';
          fxCtx.shadowColor = '#5cf2d6';
          fxCtx.shadowBlur = 18;
          fxCtx.lineWidth = Math.max(2, (1 - prog) * 14 * layout.arenaScale);
          const r = (58 + prog * 74) * layout.arenaScale;
          fxCtx.beginPath();
          fxCtx.arc(0, 0, r, -1.15, 1.15);
          fxCtx.stroke();
          fxCtx.strokeStyle = '#ff45aa';
          fxCtx.lineWidth = Math.max(1.5, (1 - prog) * 6 * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.arc(0, 0, r * 0.82, -0.95, 0.95);
          fxCtx.stroke();
          fxCtx.restore();
          if (sl.life <= 0) slashArcs.splice(i, 1);
        }

        // 5. Converging Rose Charge Motes (Beam Windup VFX Warning)
        for (let i = chargeMotes.length - 1; i >= 0; i--) {
          const cm = chargeMotes[i];
          cm.life -= step;
          const origin = getRoseCorePos();
          const prog = 1 - Math.max(0, cm.life / cm.maxLife);
          const dist = cm.dist * (1 - prog);
          const mx = origin.x + Math.cos(cm.ang + prog * 1.4) * dist;
          const my = origin.y + Math.sin(cm.ang + prog * 1.4) * dist;
          fxCtx.save();
          fxCtx.globalAlpha = Math.sin(prog * Math.PI) * 0.9;
          fxCtx.fillStyle = cm.cyan ? '#7dfff2' : '#ffe6f9';
          fxCtx.shadowColor = cm.cyan ? '#5cf2d6' : '#ff0096';
          fxCtx.shadowBlur = 12;
          fxCtx.beginPath();
          fxCtx.arc(mx, my, (2.2 + (1 - prog) * 3) * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (cm.life <= 0) chargeMotes.splice(i, 1);
        }

        // 6. Rose Beam Warning Reticle + Animated Directional Chevrons
        if (bossState === 'beam_track') {
          const origin = getRoseCorePos();
          const prog = Math.min(1, executeThrottle / 68);
          const reach = Math.hypot(vw, vh) * 1.15;
          fxCtx.save();
          // Shrinking focus ring around rose chalice
          const ringR = Math.max(18, (110 - prog * 86) * layout.arenaScale);
          fxCtx.strokeStyle = beamLocked ? '#ffffff' : '#ff45aa';
          fxCtx.lineWidth = beamLocked ? 3.5 : 2.2;
          fxCtx.shadowColor = '#ff0096';
          fxCtx.shadowBlur = 16;
          fxCtx.beginPath();
          fxCtx.arc(origin.x, origin.y, ringR, 0, Math.PI * 2);
          fxCtx.stroke();

          // Animated chevron pulses marching along beam warning lane
          const cosA = Math.cos(beamAngle);
          const sinA = Math.sin(beamAngle);
          const perpX = -sinA;
          const perpY = cosA;
          const chevCount = 10;
          const phaseOff = (executeThrottle * 7) % 90;
          fxCtx.strokeStyle = beamLocked ? '#ffe6f9' : 'rgba(255, 110, 196, 0.85)';
          fxCtx.lineWidth = 2.4;
          for (let k = 0; k < chevCount; k++) {
            const d = 52 + k * 90 + phaseOff;
            if (d > reach) break;
            const cx = origin.x + cosA * d;
            const cy = origin.y + sinA * d;
            const hw = 18 * layout.arenaScale;
            fxCtx.beginPath();
            fxCtx.moveTo(cx - cosA * 12 + perpX * hw, cy - sinA * 12 + perpY * hw);
            fxCtx.lineTo(cx + cosA * 8, cy + sinA * 8);
            fxCtx.lineTo(cx - cosA * 12 - perpX * hw, cy - sinA * 12 - perpY * hw);
            fxCtx.stroke();
          }
          fxCtx.restore();
        }

        // 7. Thread Dash Zigzag Corridor Waypoints & Chevrons
        if (bossState === 'dash_prep' && dashPoints.length > 0) {
          const prog = Math.min(1, executeThrottle / 42);
          fxCtx.save();
          let prev = dashOrigin;
          for (let i = 0; i < dashPoints.length; i++) {
            const pt = dashPoints[i];
            const dx = pt.x - prev.x;
            const dy = pt.y - prev.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const ux = dx / dist;
            const uy = dy / dist;
            const px = -uy;
            const py = ux;

            // Animated cyan chevrons along each dash leg
            fxCtx.strokeStyle = 'rgba(125, 255, 242, ' + (0.35 + prog * 0.55).toFixed(2) + ')';
            fxCtx.lineWidth = 2.2;
            const stepDist = 68;
            const shift = (executeThrottle * 5) % stepDist;
            for (let d = 28 + shift; d < dist - 22; d += stepDist) {
              const cx = prev.x + ux * d;
              const cy = prev.y + uy * d;
              fxCtx.beginPath();
              fxCtx.moveTo(cx - ux * 10 + px * 14, cy - uy * 10 + py * 14);
              fxCtx.lineTo(cx + ux * 8, cy + uy * 8);
              fxCtx.lineTo(cx - ux * 10 - px * 14, cy - uy * 10 - py * 14);
              fxCtx.stroke();
            }

            // Glowing waypoint beacon diamond at corner
            const r = (18 + (1 - prog) * 14) * layout.arenaScale;
            fxCtx.strokeStyle = '#7dfff2';
            fxCtx.shadowColor = '#5cf2d6';
            fxCtx.shadowBlur = 14;
            fxCtx.lineWidth = 2.5;
            fxCtx.beginPath();
            fxCtx.moveTo(pt.x, pt.y - r);
            fxCtx.lineTo(pt.x + r, pt.y);
            fxCtx.lineTo(pt.x, pt.y + r);
            fxCtx.lineTo(pt.x - r, pt.y);
            fxCtx.closePath();
            fxCtx.stroke();
            prev = pt;
          }
          fxCtx.restore();
        }

        // 8. Cosmic Pollen 6-Spoke Rotating Mandala Warning Telegraph
        if (bossState === 'spiral_center' && spiralWarnProg > 0.02) {
          const origin = getRoseCorePos();
          const reach = Math.min(vw, vh) * (0.24 + spiralWarnProg * 0.34);
          fxCtx.save();
          fxCtx.translate(origin.x, origin.y);
          fxCtx.globalAlpha = Math.min(0.88, spiralWarnProg * 1.1);
          fxCtx.strokeStyle = '#ff45aa';
          fxCtx.shadowColor = '#ff0096';
          fxCtx.shadowBlur = 16;
          fxCtx.lineWidth = 2.2;
          fxCtx.setLineDash([12, 10]);
          const arms = 6;
          for (let i = 0; i < arms; i++) {
            const ang = spiralWarnProg * 1.6 + (i * Math.PI * 2) / arms;
            fxCtx.beginPath();
            fxCtx.moveTo(Math.cos(ang) * 24, Math.sin(ang) * 24);
            fxCtx.lineTo(Math.cos(ang) * reach, Math.sin(ang) * reach);
            fxCtx.stroke();
          }
          fxCtx.setLineDash([]);
          fxCtx.strokeStyle = '#5cf2d6';
          fxCtx.beginPath();
          fxCtx.arc(0, 0, Math.max(26, (140 - spiralWarnProg * 95) * layout.arenaScale), 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
        }

        // 9. High-energy Sculpted Rose Plasma Beam Core while firing
        if (bossState === 'beam_fire') {
          const origin = getRoseCorePos();
          const reach = Math.hypot(vw, vh) * 1.15;
          const ex = origin.x + Math.cos(beamAngle) * reach;
          const ey = origin.y + Math.sin(beamAngle) * reach;
          const pulseW = 1 + Math.sin(executeThrottle * 1.2) * 0.14;
          fxCtx.save();
          fxCtx.lineCap = 'round';
          fxCtx.strokeStyle = 'rgba(255, 0, 150, 0.48)';
          fxCtx.lineWidth = Math.max(26, 58 * layout.arenaScale * pulseW);
          fxCtx.beginPath();
          fxCtx.moveTo(origin.x, origin.y);
          fxCtx.lineTo(ex, ey);
          fxCtx.stroke();

          fxCtx.strokeStyle = 'rgba(255, 230, 249, 0.94)';
          fxCtx.lineWidth = Math.max(9, 20 * layout.arenaScale * pulseW);
          fxCtx.beginPath();
          fxCtx.moveTo(origin.x, origin.y);
          fxCtx.lineTo(ex, ey);
          fxCtx.stroke();

          const g = fxCtx.createRadialGradient(origin.x, origin.y, 4, origin.x, origin.y, 62 * layout.arenaScale);
          g.addColorStop(0, 'rgba(255,255,255,0.98)');
          g.addColorStop(0.45, 'rgba(255,0,150,0.78)');
          g.addColorStop(1, 'rgba(255,0,150,0)');
          fxCtx.fillStyle = g;
          fxCtx.beginPath();
          fxCtx.arc(origin.x, origin.y, 62 * layout.arenaScale, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
        }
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

        const pp = getPlayerPos();

        // Update timed circular DOM telegraphs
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

        // AI State Machine
        if (bossState === 'idle') {
          animBank = 'idle';
          animTimer += step;
          if (animTimer >= 4.2) {
            animTimer -= 4.2;
            animIdx = (animIdx + 1) % bakedBanks.idle.length;
          }
          const targetX = clampBossX(vw * 0.5 + Math.sin(gameTime * 0.85) * Math.min(220, vw * 0.20));
          const targetY = clampBossY(layout.homeY + Math.cos(gameTime * 0.7) * Math.min(48, vh * 0.07));
          bossX += (targetX - bossX) * (1 - Math.exp(-0.045 * 60 * dt));
          bossY += (targetY - bossY) * (1 - Math.exp(-0.045 * 60 * dt));
          if (Math.abs(pp.x - bossX) > 45) facing = pp.x < bossX ? -1 : 1;
        } else if (bossState === 'beam_track') {
          animBank = 'beamWindup';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          const totalWindup = 68;
          const lockFrame = 48; // 0.33s fair dodge window after lock-on!
          const prog = Math.min(1, executeThrottle / totalWindup);
          animIdx = Math.min(bakedBanks.beamWindup.length - 1, Math.floor(prog * bakedBanks.beamWindup.length));
          const origin = getRoseCorePos();

          if (executeThrottle < lockFrame) {
            beamAngle = Math.atan2(pp.y - origin.y, pp.x - origin.x);
            beamLocked = false;
          } else {
            beamLocked = true;
          }

          if (curTick > prevTick && curTick % 3 === 0) {
            chargeMotes.push({
              ang: Math.random() * Math.PI * 2,
              dist: (95 + Math.random() * 55) * layout.arenaScale,
              life: 18,
              maxLife: 18,
              cyan: Math.random() > 0.68
            });
          }

          const laneW = Math.round(44 * layout.arenaScale);
          const reach = Math.hypot(vw, vh) * 1.2;
          if (!beamTelegraph) {
            beamTelegraph = spawnLaneWarning(origin.x, origin.y, beamAngle, reach, laneW, '');
          } else {
            beamTelegraph.el.style.left = (origin.x - laneW * 0.5) + 'px';
            beamTelegraph.el.style.top = origin.y + 'px';
            beamTelegraph.el.style.transform = 'rotate(' + (beamAngle - Math.PI * 0.5).toFixed(4) + 'rad)';
            beamTelegraph.fill.style.transform = 'scaleY(' + prog.toFixed(3) + ')';
            beamTelegraph.el.style.opacity = (0.35 + prog * 0.65).toFixed(3);
            if (beamLocked) beamTelegraph.el.classList.add('locked');
          }

          if (executeThrottle >= totalWindup) {
            bossState = 'beam_fire';
            animBank = 'beamFire';
            animIdx = 0;
            executeThrottle = 0;
            setFlash(0.76, origin.x, origin.y);
            shakeFrames = 26;
            shakeAmp = 14 * layout.arenaScale;
            webRipples.push({ x: origin.x, y: origin.y, r: 18, maxR: 150 * layout.arenaScale, life: 28, maxLife: 28, color: '#ff45aa' });
            removeDomTelegraph(beamTelegraph);
            beamTelegraph = null;
          }
        } else if (bossState === 'beam_fire') {
          animBank = 'beamFire';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          const prog = Math.min(1, executeThrottle / 44);
          animIdx = Math.min(bakedBanks.beamFire.length - 1, Math.floor(prog * bakedBanks.beamFire.length));

          if (curTick > prevTick && curTick % 2 === 0) {
            const origin = getRoseCorePos();
            spawnMinion('beam_segment', origin.x, origin.y, beamAngle, 1.0);
            bossX = clampBossX(bossX - Math.cos(beamAngle) * 3.2);
            bossY = clampBossY(bossY - Math.sin(beamAngle) * 3.2);
          }
          if (executeThrottle >= 44) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'web_cast') {
          animBank = 'webSpin';
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          animIdx = Math.floor((executeThrottle / 56) * bakedBanks.webSpin.length) % bakedBanks.webSpin.length;

          // Cast 4 coordinated web snares synchronized with the full-body weaving strokes!
          const castFrames = [8, 22, 36, 48];
          for (let ci = 0; ci < castFrames.length; ci++) {
            const f = castFrames[ci];
            if (prevTick < f && curTick >= f) {
              const spreadAng = (ci / castFrames.length) * Math.PI * 2 + gameTime;
              const spreadDist = ci === 0 ? 45 * layout.arenaScale : (155 + Math.random() * 90) * layout.arenaScale;
              const tx = Math.max(80, Math.min(vw - 80, pp.x + Math.cos(spreadAng) * spreadDist));
              const ty = Math.max(96, Math.min(vh - 96, pp.y + Math.sin(spreadAng) * spreadDist));
              createWebSnareWarning(tx, ty);
              pendingTimers.push(setTimeout(() => {
                spawnMinion('web_trap', tx, ty, 0, 1.0);
                webRipples.push({ x: tx, y: ty, r: 24, maxR: 115 * layout.arenaScale, life: 24, maxLife: 24, color: '#7dfff2' });
              }, 1050));
            }
          }
          if (executeThrottle >= 56) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          }
        } else if (bossState === 'dash_prep') {
          animBank = 'dashStrike';
          const wasZero = executeThrottle === 0;
          executeThrottle += step;
          const prog = Math.min(1, executeThrottle / 42);
          // Coil frames 0..4 during prep
          animIdx = Math.min(4, Math.floor(prog * 5));

          if (wasZero) {
            dashPoints = [];
            dashTelegraphs = [];
            dashOrigin = { x: bossX, y: bossY };
            let currX = bossX;
            let currY = bossY;
            for (let i = 0; i < 3; i++) {
              const rawX = i === 0 ? pp.x + (Math.random() - 0.5) * 140 : pp.x + (Math.random() - 0.5) * Math.min(540, vw * 0.54);
              const rawY = i === 0 ? pp.y + (Math.random() - 0.5) * 110 : pp.y + (Math.random() - 0.5) * Math.min(360, vh * 0.44);
              const nx = clampBossX(rawX);
              const ny = clampBossY(rawY);
              dashPoints.push({ x: nx, y: ny });
              const dist = Math.hypot(nx - currX, ny - currY);
              const ang = Math.atan2(ny - currY, nx - currX);
              const lane = spawnLaneWarning(currX, currY, ang, dist, Math.round(34 * layout.arenaScale), 'cyan');
              dashTelegraphs.push(lane);
              spawnCircleWarning(nx, ny, Math.round(46 * layout.arenaScale), 720 + i * 160, false);
              currX = nx;
              currY = ny;
            }
          }
          for (let i = 0; i < dashTelegraphs.length; i++) {
            dashTelegraphs[i].fill.style.transform = 'scaleY(' + prog.toFixed(3) + ')';
            dashTelegraphs[i].el.style.opacity = (0.35 + prog * 0.65).toFixed(3);
            if (prog > 0.78) dashTelegraphs[i].el.classList.add('locked');
          }
          if (executeThrottle >= 42) {
            bossState = 'dashing';
            executeThrottle = 0;
            dashIndex = 0;
            setFlash(0.45, bossX, bossY);
          }
        } else if (bossState === 'dashing') {
          animBank = 'dashStrike';
          // Cycle active double-scythe slash frames 5..11
          const cleaveCount = Math.max(1, bakedBanks.dashStrike.length - 5);
          animIdx = 5 + (Math.floor(executeThrottle * 0.65) % cleaveCount);
          const target = dashPoints[dashIndex];
          if (!target) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
          } else {
            const dist = Math.hypot(target.x - bossX, target.y - bossY);
            if (Math.abs(target.x - bossX) > 20) facing = target.x < bossX ? -1 : 1;
            if (dist < 34) {
              const turnAng = Math.atan2(target.y - bossY, target.x - bossX);
              slashArcs.push({ x: target.x, y: target.y, angle: turnAng, life: 20, maxLife: 20 });
              shakeFrames = Math.max(shakeFrames, 10);
              shakeAmp = Math.max(shakeAmp, 9 * layout.arenaScale);
              if (dashTelegraphs[dashIndex]) {
                removeDomTelegraph(dashTelegraphs[dashIndex]);
                dashTelegraphs[dashIndex] = null;
              }
              dashIndex++;
              if (dashIndex >= dashPoints.length) {
                bossState = 'idle';
                animBank = 'idle';
                animIdx = 0;
                dashTelegraphs.length = 0;
              }
            } else {
              const prevTick = Math.floor(executeThrottle);
              executeThrottle += step;
              const curTick = Math.floor(executeThrottle);
              bossX = clampBossX(bossX + (target.x - bossX) * (1 - Math.exp(-0.36 * 60 * dt)));
              bossY = clampBossY(bossY + (target.y - bossY) * (1 - Math.exp(-0.36 * 60 * dt)));
              if (curTick > prevTick && curTick % 2 === 0) {
                const e = getCurrentEntry();
                if (e) afterimages.push({ x: bossX, y: bossY, facing, canvas: e.canvas, life: 13, maxLife: 13 });
              }
              if (curTick > prevTick && curTick % 4 === 0) {
                spawnMinion('dash_mine', bossX, bossY, 0, 1.0);
              }
            }
          }
        } else if (bossState === 'spiral_center') {
          animBank = 'guardSpiral';
          executeThrottle += step;
          spiralWarnProg = Math.min(1, executeThrottle / 54);
          animIdx = Math.min(bakedBanks.guardSpiral.length - 1, Math.floor(spiralWarnProg * bakedBanks.guardSpiral.length));
          bossX = clampBossX(bossX + (vw * 0.5 - bossX) * (1 - Math.exp(-0.11 * 60 * dt)));
          bossY = clampBossY(bossY + (vh * 0.45 - bossY) * (1 - Math.exp(-0.11 * 60 * dt)));
          if (executeThrottle >= 54) {
            bossState = 'spiral_shoot';
            executeThrottle = 0;
            spiralAngle = 0;
            spiralWarnProg = 0;
            const origin = getRoseCorePos();
            setFlash(0.52, origin.x, origin.y);
            webRipples.push({ x: origin.x, y: origin.y, r: 22, maxR: 185 * layout.arenaScale, life: 30, maxLife: 30, color: '#ff45aa' });
            document.querySelector('.overlay').style.opacity = '0.97';
          }
        } else if (bossState === 'spiral_shoot') {
          animBank = 'guardSpiral';
          // Loop upper spinning-mandala guard frames so rose visibly spins while firing!
          const guardSpinStart = 4;
          const guardLen = Math.max(1, bakedBanks.guardSpiral.length - guardSpinStart);
          animIdx = guardSpinStart + (Math.floor(executeThrottle * 0.35) % guardLen);
          const prevTick = Math.floor(executeThrottle);
          executeThrottle += step;
          const curTick = Math.floor(executeThrottle);
          spiralAngle += 0.24 * step;
          if (curTick > prevTick && curTick % 4 === 0) {
            const origin = getRoseCorePos();
            const arms = 6;
            const volleyType = Math.floor(curTick / 4) % 3 === 0 ? 'spiral_crystal' : 'spiral_bullet';
            for (let i = 0; i < arms; i++) {
              const ang = spiralAngle + (i * Math.PI * 2) / arms;
              spawnMinion(volleyType, origin.x, origin.y, ang, 1.0 + executeThrottle / 125);
            }
          }
          if (curTick > prevTick && curTick % 24 === 0) {
            const origin = getRoseCorePos();
            webRipples.push({ x: origin.x, y: origin.y, r: 20, maxR: 155 * layout.arenaScale, life: 26, maxLife: 26, color: '#ff45aa' });
          }
          if (executeThrottle >= 140) {
            bossState = 'idle';
            animBank = 'idle';
            animIdx = 0;
            executeThrottle = 0;
            document.querySelector('.overlay').style.opacity = '0.9';
          }
        }

        // Phase Director (verbatim original Web Bloom phase dialogue!)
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
            nextAttackTime = gameTime + activePhase.cooldown + 3.0;
          }
        }

        // Render Current Sculpted 3D ASCII Boss Frame
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        const entry = getCurrentEntry();
        if (entry && entry.canvas) {
          ctx.save();
          ctx.translate(BASE_W * 0.5, BASE_H * 0.5);
          ctx.scale(facing, 1);
          ctx.drawImage(entry.canvas, -BASE_W * 0.5, -BASE_H * 0.5, BASE_W, BASE_H);
          ctx.restore();
        }

        let sx = 0;
        let sy = 0;
        if (shakeFrames > 0) {
          shakeFrames = Math.max(0, shakeFrames - step);
          sx = (Math.random() - 0.5) * shakeAmp;
          sy = (Math.random() - 0.5) * shakeAmp;
          shakeAmp *= 0.92;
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

        drawArenaFx(step);

        // Update Projectiles / Minions
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          if (m.type === 'web_trap') {
            m.baseAngle += 0.05 * step;
          } else if (m.type === 'dash_mine') {
            // Show crisp rose detonation warning circle 0.55s before exploding!
            if (!m.warned && m.life <= 48) {
              m.warned = true;
              spawnCircleWarning(m.x, m.y, Math.round(74 * layout.arenaScale), 550, true);
            }
            if (m.life < 15 && m.life + step >= 15) {
              spawnMinion('mine_explosion', m.x, m.y, 0, 1.0);
              webRipples.push({ x: m.x, y: m.y, r: 14, maxR: 96 * layout.arenaScale, life: 20, maxLife: 20, color: '#ff45aa' });
              m.life = 0;
            }
          }
          m.x += m.vx * step;
          m.y += m.vy * step;
          const drawAngle = m.type === 'web_trap' ? m.baseAngle : Math.atan2(m.vy, m.vx);
          const ox = m.w * 0.5;
          const oy = m.h * 0.5;
          m.el.style.transform = 'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy).toFixed(1) + 'px,0) scale(' + m.scale.toFixed(3) + ') rotate(' + drawAngle.toFixed(3) + 'rad)';
          if (m.type === 'mine_explosion') {
            m.scale += 0.08 * step;
            m.el.style.opacity = Math.max(0, m.life / 28).toFixed(3);
          }
          m.life -= step;
          if (m.life <= 0 || m.x < -220 || m.x > vw + 220 || m.y < -220 || m.y > vh + 220) {
            if (m.el && m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }
      }

      window.addEventListener('purgatory-boss-reset', resetEncounter);
      window.addEventListener('message', (event) => {
        const msg = event && event.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'ROSE_BEAM') { if (isBossDead) resetEncounter(); triggerPattern('rose_beam'); }
        else if (msg.cmd === 'WEB_TRAP') { if (isBossDead) resetEncounter(); triggerPattern('web_trap'); }
        else if (msg.cmd === 'ZIG_DASH') { if (isBossDead) resetEncounter(); triggerPattern('zig_dash'); }
        else if (msg.cmd === 'COSMIC_SPIRAL') { if (isBossDead) resetEncounter(); triggerPattern('cosmic_spiral'); }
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
          gameTime: Number(gameTime.toFixed(2)),
          prePhaseActive,
          isBossDead,
          mimicCount: mimics.length,
          telegraphCount: domTelegraphs.length,
          frameCounts: bankKeys.reduce((acc, k) => { acc[k] = bakedBanks[k].length; return acc; }, {}),
          corePos: getRoseCorePos(),
          spinneretPos: getSpinneretPos(),
          narrative: narrEl ? narrEl.innerText : ''
        })
      };

      // Async batched prebake of all 78 sculpted 3D ASCII canvases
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
