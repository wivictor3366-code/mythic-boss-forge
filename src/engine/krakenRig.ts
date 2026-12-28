import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { shadeToColor } from './remapper';
import type { ColorThemePreset, RebuiltFrame, RigOverlay, RigPoint } from './types';

export type KrakenPartId =
  | 'waveBase'
  | 'tentacleL1'
  | 'tentacleR1'
  | 'mantle'
  | 'maw'
  | 'tentacleL2'
  | 'tentacleR2';

/**
 * Full 7-part articulated anatomical pose for the Abyssal Kraken skeleton:
 * - mantle: bulbous upper dome & hood heave/tilt/pulse
 * - maw: central brow, eyes, and abyssal beak cavity
 * - tentacleL1 / tentacleR1: outer whipping arms with progressive serpentine whip-bend
 * - tentacleL2 / tentacleR2: inner grasping arms curling and lunging independently
 * - waveBase: churning vortex/whirlpool sea foam ring beneath the Kraken
 */
export interface KrakenRigPose {
  mawDx: number;
  mawDy: number;
  mawAngle: number;
  mantleAngle: number;
  mantleDx?: number;
  mantleDy?: number;
  mantleScaleX?: number;
  mantleScaleY?: number;
  tentL1Angle: number;
  tentL1TipBend?: number;
  tentL1Dx?: number;
  tentL1Dy?: number;
  tentL1Scale?: number;
  tentL2Angle: number;
  tentL2TipBend?: number;
  tentL2Dx?: number;
  tentL2Dy?: number;
  tentL2Scale?: number;
  tentR1Angle: number;
  tentR1TipBend?: number;
  tentR1Dx?: number;
  tentR1Dy?: number;
  tentR1Scale?: number;
  tentR2Angle: number;
  tentR2TipBend?: number;
  tentR2Dx?: number;
  tentR2Dy?: number;
  tentR2Scale?: number;
  waveDx?: number;
  waveDy?: number;
  waveAngle?: number;
  waveScaleX?: number;
}

export interface KrakenRigJoints {
  maw: RigPoint;
  mantleBase: RigPoint;
  mantleCrown: RigPoint;
  tentL1Root: RigPoint;
  tentL1Tip: RigPoint;
  tentL2Root: RigPoint;
  tentL2Tip: RigPoint;
  tentR1Root: RigPoint;
  tentR1Tip: RigPoint;
  tentR2Root: RigPoint;
  tentR2Tip: RigPoint;
  waveCenter: RigPoint;
}

export const KRAKEN_GRID_ASPECT = MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO;
const DEG_TO_RAD = Math.PI / 180;

/** Canonical joint pivots measured on the 68x120 parsed Kraken source grid */
export const KRAKEN_CANONICAL_JOINTS = {
  maw: { c: 58, r: 42 },
  mantleBase: { c: 56, r: 33 },
  mantleCrown: { c: 54, r: 12 },
  tentL1Root: { c: 41, r: 39 },
  tentL1Tip: { c: 12, r: 38 },
  tentL2Root: { c: 47, r: 46 },
  tentL2Tip: { c: 30, r: 55 },
  tentR1Root: { c: 76, r: 40 },
  tentR1Tip: { c: 106, r: 35 },
  tentR2Root: { c: 69, r: 46 },
  tentR2Tip: { c: 88, r: 55 },
  waveCenter: { c: 58, r: 62 },
} as const;

/** Painter's Z-order from back to front so churning base, outer whips, dome, maw, and inner arms layer cleanly */
const KRAKEN_RENDER_ORDER: KrakenPartId[] = [
  'waveBase',
  'tentacleL1',
  'tentacleR1',
  'mantle',
  'maw',
  'tentacleL2',
  'tentacleR2',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Primary non-overlapping anatomical classifier for all 7 Kraken body regions
 * on the canonical 68 rows x 120 cols source bounding box.
 */
export function classifyKrakenAnatomy(r: number, c: number): KrakenPartId {
  // 1. Churning sea-whirlpool wave ring at the base
  if (r >= 57) {
    return 'waveBase';
  }

  // 2. Bulbous upper mantle/hood dome (rows 0..34, cols 24..92)
  if (r <= 33 && c >= 22 && c <= 94) {
    return 'mantle';
  }

  // 3. Outer-left whipping tentacle & floating spray around left wing
  if (c <= 41 && r <= 56) {
    if (r >= 45 && c >= 28) {
      return 'tentacleL2';
    }
    return 'tentacleL1';
  }

  // 4. Outer-right whipping tentacle
  if (c >= 76 && r <= 56) {
    if (r >= 45 && c <= 90) {
      return 'tentacleR2';
    }
    return 'tentacleR1';
  }

  // 5. Inner grasping tentacles flanking the beak cavity
  if (r >= 45 && c >= 28 && c <= 54) {
    return 'tentacleL2';
  }
  if (r >= 45 && c >= 64 && c <= 90) {
    return 'tentacleR2';
  }

  // 6. Central brow / eyes / abyssal beak core
  return 'maw';
}

/**
 * Anatomical region membership WITH smooth overlap collars at mantle/neck and
 * tentacle roots so articulated whipping motion never leaves seam gaps.
 */
export function isCellInKrakenPartMask(
  part: KrakenPartId,
  r: number,
  c: number
): boolean {
  switch (part) {
    case 'waveBase':
      return r >= 55;

    case 'mantle':
      return r <= 36 && c >= 20 && c <= 96;

    case 'maw':
      return r >= 31 && r <= 54 && c >= 39 && c <= 78;

    case 'tentacleL1':
      if (r <= 56 && c <= 43 && !(r >= 47 && c >= 30)) return true;
      if (r >= 35 && r <= 44 && c >= 40 && c <= 46) return true; // root collar
      return false;

    case 'tentacleL2':
      if (r >= 43 && r <= 57 && c >= 26 && c <= 56) return true;
      return false;

    case 'tentacleR1':
      if (r <= 56 && c >= 74 && !(r >= 47 && c <= 88)) return true;
      if (r >= 35 && r <= 44 && c >= 71 && c <= 77) return true; // root collar
      return false;

    case 'tentacleR2':
      if (r >= 43 && r <= 57 && c >= 62 && c <= 92) return true;
      return false;
  }
}

function rotatePointIso(
  c: number,
  r: number,
  pivotC: number,
  pivotR: number,
  angleRad: number,
  scaleX = 1,
  scaleY = 1
): { c: number; r: number } {
  const vx = (c - pivotC) * KRAKEN_GRID_ASPECT * scaleX;
  const vy = (r - pivotR) * scaleY;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = vx * cos - vy * sin;
  const ry = vx * sin + vy * cos;
  return {
    c: pivotC + rx / KRAKEN_GRID_ASPECT,
    r: pivotR + ry,
  };
}

interface KrakenPartTransform {
  part: KrakenPartId;
  pivotC: number;
  pivotR: number;
  worldPivotC: number;
  worldPivotR: number;
  angleRad: number;
  scaleX: number;
  scaleY: number;
  tipBendRad: number;
  bendAxis: 'none' | 'left' | 'right' | 'downLeft' | 'downRight';
  srcMinC: number;
  srcMaxC: number;
  srcMinR: number;
  srcMaxR: number;
}

const KRAKEN_PART_BOUNDS: Record<
  KrakenPartId,
  { minC: number; maxC: number; minR: number; maxR: number }
> = {
  waveBase: { minC: 0, maxC: 119, minR: 55, maxR: 67 },
  mantle: { minC: 20, maxC: 96, minR: 0, maxR: 36 },
  maw: { minC: 39, maxC: 78, minR: 31, maxR: 54 },
  tentacleL1: { minC: 0, maxC: 46, minR: 10, maxR: 56 },
  tentacleL2: { minC: 26, maxC: 56, minR: 43, maxR: 57 },
  tentacleR1: { minC: 71, maxC: 119, minR: 10, maxR: 56 },
  tentacleR2: { minC: 62, maxC: 92, minR: 43, maxR: 57 },
};

export function solveKrakenSkeleton(
  pose: KrakenRigPose,
  marginLeft: number,
  marginTop: number,
  outCols: number,
  outRows: number
): {
  transforms: Record<KrakenPartId, KrakenPartTransform>;
  joints: KrakenRigJoints;
  overlay: RigOverlay;
} {
  const mawRad = pose.mawAngle * DEG_TO_RAD;
  const mawWorldC = KRAKEN_CANONICAL_JOINTS.maw.c + marginLeft + pose.mawDx;
  const mawWorldR = KRAKEN_CANONICAL_JOINTS.maw.r + marginTop + pose.mawDy;

  const childOfMaw = (srcPt: { c: number; r: number }) => {
    const rot = rotatePointIso(
      srcPt.c,
      srcPt.r,
      KRAKEN_CANONICAL_JOINTS.maw.c,
      KRAKEN_CANONICAL_JOINTS.maw.r,
      mawRad
    );
    return {
      c: rot.c + marginLeft + pose.mawDx,
      r: rot.r + marginTop + pose.mawDy,
    };
  };

  const mantleBase = childOfMaw(KRAKEN_CANONICAL_JOINTS.mantleBase);
  const mantleWorld = {
    c: mantleBase.c + (pose.mantleDx ?? 0),
    r: mantleBase.r + (pose.mantleDy ?? 0),
  };

  const tL1Base = childOfMaw(KRAKEN_CANONICAL_JOINTS.tentL1Root);
  const tL1World = {
    c: tL1Base.c + (pose.tentL1Dx ?? 0),
    r: tL1Base.r + (pose.tentL1Dy ?? 0),
  };

  const tL2Base = childOfMaw(KRAKEN_CANONICAL_JOINTS.tentL2Root);
  const tL2World = {
    c: tL2Base.c + (pose.tentL2Dx ?? 0),
    r: tL2Base.r + (pose.tentL2Dy ?? 0),
  };

  const tR1Base = childOfMaw(KRAKEN_CANONICAL_JOINTS.tentR1Root);
  const tR1World = {
    c: tR1Base.c + (pose.tentR1Dx ?? 0),
    r: tR1Base.r + (pose.tentR1Dy ?? 0),
  };

  const tR2Base = childOfMaw(KRAKEN_CANONICAL_JOINTS.tentR2Root);
  const tR2World = {
    c: tR2Base.c + (pose.tentR2Dx ?? 0),
    r: tR2Base.r + (pose.tentR2Dy ?? 0),
  };

  const waveWorld = {
    c: KRAKEN_CANONICAL_JOINTS.waveCenter.c + marginLeft + (pose.waveDx ?? 0),
    r: KRAKEN_CANONICAL_JOINTS.waveCenter.r + marginTop + (pose.waveDy ?? 0),
  };

  const makeTr = (
    part: KrakenPartId,
    pivot: { c: number; r: number },
    worldPivot: { c: number; r: number },
    angleDeg: number,
    scaleX = 1,
    scaleY = 1,
    tipBendDeg = 0,
    bendAxis: KrakenPartTransform['bendAxis'] = 'none'
  ): KrakenPartTransform => ({
    part,
    pivotC: pivot.c,
    pivotR: pivot.r,
    worldPivotC: worldPivot.c,
    worldPivotR: worldPivot.r,
    angleRad: angleDeg * DEG_TO_RAD,
    scaleX,
    scaleY,
    tipBendRad: tipBendDeg * DEG_TO_RAD,
    bendAxis,
    srcMinC: KRAKEN_PART_BOUNDS[part].minC,
    srcMaxC: KRAKEN_PART_BOUNDS[part].maxC,
    srcMinR: KRAKEN_PART_BOUNDS[part].minR,
    srcMaxR: KRAKEN_PART_BOUNDS[part].maxR,
  });

  const transforms: Record<KrakenPartId, KrakenPartTransform> = {
    waveBase: makeTr(
      'waveBase',
      KRAKEN_CANONICAL_JOINTS.waveCenter,
      waveWorld,
      pose.waveAngle ?? 0,
      pose.waveScaleX ?? 1,
      1
    ),
    maw: makeTr(
      'maw',
      KRAKEN_CANONICAL_JOINTS.maw,
      { c: mawWorldC, r: mawWorldR },
      pose.mawAngle
    ),
    mantle: makeTr(
      'mantle',
      KRAKEN_CANONICAL_JOINTS.mantleBase,
      mantleWorld,
      pose.mawAngle * 0.55 + pose.mantleAngle,
      pose.mantleScaleX ?? 1,
      pose.mantleScaleY ?? 1
    ),
    tentacleL1: makeTr(
      'tentacleL1',
      KRAKEN_CANONICAL_JOINTS.tentL1Root,
      tL1World,
      pose.mawAngle * 0.4 + pose.tentL1Angle,
      pose.tentL1Scale ?? 1,
      pose.tentL1Scale ?? 1,
      pose.tentL1TipBend ?? 0,
      'left'
    ),
    tentacleL2: makeTr(
      'tentacleL2',
      KRAKEN_CANONICAL_JOINTS.tentL2Root,
      tL2World,
      pose.mawAngle * 0.35 + pose.tentL2Angle,
      pose.tentL2Scale ?? 1,
      pose.tentL2Scale ?? 1,
      pose.tentL2TipBend ?? 0,
      'downLeft'
    ),
    tentacleR1: makeTr(
      'tentacleR1',
      KRAKEN_CANONICAL_JOINTS.tentR1Root,
      tR1World,
      pose.mawAngle * 0.4 + pose.tentR1Angle,
      pose.tentR1Scale ?? 1,
      pose.tentR1Scale ?? 1,
      pose.tentR1TipBend ?? 0,
      'right'
    ),
    tentacleR2: makeTr(
      'tentacleR2',
      KRAKEN_CANONICAL_JOINTS.tentR2Root,
      tR2World,
      pose.mawAngle * 0.35 + pose.tentR2Angle,
      pose.tentR2Scale ?? 1,
      pose.tentR2Scale ?? 1,
      pose.tentR2TipBend ?? 0,
      'downRight'
    ),
  };

  const endPoint = (
    tr: KrakenPartTransform,
    srcTip: { c: number; r: number }
  ): { c: number; r: number } => {
    const rot = rotatePointIso(
      srcTip.c,
      srcTip.r,
      tr.pivotC,
      tr.pivotR,
      tr.angleRad + tr.tipBendRad * 0.55,
      tr.scaleX,
      tr.scaleY
    );
    return {
      c: tr.worldPivotC + (rot.c - tr.pivotC),
      r: tr.worldPivotR + (rot.r - tr.pivotR),
    };
  };

  const toNorm = (pt: { c: number; r: number }): RigPoint => ({
    x: Number((pt.c / outCols).toFixed(4)),
    y: Number((pt.r / outRows).toFixed(4)),
  });

  const mantleCrown = endPoint(transforms.mantle, KRAKEN_CANONICAL_JOINTS.mantleCrown);
  const tentL1Tip = endPoint(transforms.tentacleL1, KRAKEN_CANONICAL_JOINTS.tentL1Tip);
  const tentL2Tip = endPoint(transforms.tentacleL2, KRAKEN_CANONICAL_JOINTS.tentL2Tip);
  const tentR1Tip = endPoint(transforms.tentacleR1, KRAKEN_CANONICAL_JOINTS.tentR1Tip);
  const tentR2Tip = endPoint(transforms.tentacleR2, KRAKEN_CANONICAL_JOINTS.tentR2Tip);

  const joints: KrakenRigJoints = {
    maw: toNorm({ c: mawWorldC, r: mawWorldR }),
    mantleBase: toNorm(mantleWorld),
    mantleCrown: toNorm(mantleCrown),
    tentL1Root: toNorm(tL1World),
    tentL1Tip: toNorm(tentL1Tip),
    tentL2Root: toNorm(tL2World),
    tentL2Tip: toNorm(tentL2Tip),
    tentR1Root: toNorm(tR1World),
    tentR1Tip: toNorm(tentR1Tip),
    tentR2Root: toNorm(tR2World),
    tentR2Tip: toNorm(tentR2Tip),
    waveCenter: toNorm(waveWorld),
  };

  const overlay: RigOverlay = {
    bones: [
      { from: joints.maw, to: joints.mantleBase, color: '#2EE6D6' },
      { from: joints.mantleBase, to: joints.mantleCrown, color: '#C8FFF6' },
      { from: joints.maw, to: joints.tentL1Root, color: '#38BDF8' },
      { from: joints.tentL1Root, to: joints.tentL1Tip, color: '#7DD3FC' },
      { from: joints.maw, to: joints.tentL2Root, color: '#818CF8' },
      { from: joints.tentL2Root, to: joints.tentL2Tip, color: '#C7D2FE' },
      { from: joints.maw, to: joints.tentR1Root, color: '#F43F5E' },
      { from: joints.tentR1Root, to: joints.tentR1Tip, color: '#FDA4AF' },
      { from: joints.maw, to: joints.tentR2Root, color: '#FB923C' },
      { from: joints.tentR2Root, to: joints.tentR2Tip, color: '#FED7AA' },
      { from: joints.maw, to: joints.waveCenter, color: '#22D3EE' },
    ],
    nodes: [
      { p: joints.maw, color: '#F1F3F5', r: 4.5 },
      { p: joints.mantleBase, color: '#2EE6D6', r: 3.5 },
      { p: joints.mantleCrown, color: '#C8FFF6', r: 4.5 },
      { p: joints.tentL1Root, color: '#38BDF8', r: 3.5 },
      { p: joints.tentL1Tip, color: '#7DD3FC', r: 4.5 },
      { p: joints.tentL2Root, color: '#818CF8', r: 3.5 },
      { p: joints.tentL2Tip, color: '#C7D2FE', r: 4 },
      { p: joints.tentR1Root, color: '#F43F5E', r: 3.5 },
      { p: joints.tentR1Tip, color: '#FDA4AF', r: 4.5 },
      { p: joints.tentR2Root, color: '#FB923C', r: 3.5 },
      { p: joints.tentR2Tip, color: '#FED7AA', r: 4 },
      { p: joints.waveCenter, color: '#22D3EE', r: 4 },
    ],
  };

  return { transforms, joints, overlay };
}

function rasterizeKrakenPartInverse(
  src: RebuiltFrame,
  tr: KrakenPartTransform,
  chars: string[],
  shades: Float32Array,
  outRows: number,
  outCols: number,
  flipX: boolean,
  flashBoost: number,
  ghostAlphaMultiplier = 1,
  onlyIfEmpty = false
) {
  const baseRows = src.rows;
  const baseCols = src.cols;

  const corners = [
    { c: tr.srcMinC, r: tr.srcMinR },
    { c: tr.srcMaxC, r: tr.srcMinR },
    { c: tr.srcMinC, r: tr.srcMaxR },
    { c: tr.srcMaxC, r: tr.srcMaxR },
  ];

  let outMinC = outCols;
  let outMaxC = -1;
  let outMinR = outRows;
  let outMaxR = -1;

  const maxAngle = Math.abs(tr.angleRad) + Math.abs(tr.tipBendRad);
  const pad = Math.ceil(8 + maxAngle * 14);

  for (const pt of corners) {
    const rot = rotatePointIso(
      pt.c,
      pt.r,
      tr.pivotC,
      tr.pivotR,
      tr.angleRad,
      tr.scaleX,
      tr.scaleY
    );
    const wc = tr.worldPivotC + (rot.c - tr.pivotC);
    const wr = tr.worldPivotR + (rot.r - tr.pivotR);
    if (wc < outMinC) outMinC = wc;
    if (wc > outMaxC) outMaxC = wc;
    if (wr < outMinR) outMinR = wr;
    if (wr > outMaxR) outMaxR = wr;
  }

  const rStart = Math.max(0, Math.floor(outMinR) - pad);
  const rEnd = Math.min(outRows - 1, Math.ceil(outMaxR) + pad);
  const cStart = Math.max(0, Math.floor(outMinC) - pad);
  const cEnd = Math.min(outCols - 1, Math.ceil(outMaxC) + pad);

  const cosInv = Math.cos(-tr.angleRad);
  const sinInv = Math.sin(-tr.angleRad);
  const invScaleX = 1 / Math.max(0.25, tr.scaleX);
  const invScaleY = 1 / Math.max(0.25, tr.scaleY);

  for (let outR = rStart; outR <= rEnd; outR++) {
    const dy = outR - tr.worldPivotR;
    const rowOffset = outR * outCols;

    for (let outC = cStart; outC <= cEnd; outC++) {
      const outIdx = rowOffset + outC;
      if (onlyIfEmpty && shades[outIdx] > 0) continue;

      const dxIso = (outC - tr.worldPivotC) * KRAKEN_GRID_ASPECT;
      let lx = (dxIso * cosInv - dy * sinInv) * invScaleX;
      let ly = (dxIso * sinInv + dy * cosInv) * invScaleY;

      // Secondary whip-flex along curling tentacles
      if (tr.bendAxis !== 'none' && tr.tipBendRad !== 0) {
        let distOut = 0;
        let elbowX = 0;
        let elbowY = 0;
        if (tr.bendAxis === 'left') {
          distOut = -lx - 5;
          elbowX = -5;
        } else if (tr.bendAxis === 'right') {
          distOut = lx - 5;
          elbowX = 5;
        } else if (tr.bendAxis === 'downLeft') {
          distOut = (-lx * 0.6 + ly * 0.8) - 4;
          elbowX = -3;
          elbowY = 3;
        } else if (tr.bendAxis === 'downRight') {
          distOut = (lx * 0.6 + ly * 0.8) - 4;
          elbowX = 3;
          elbowY = 3;
        }

        if (distOut > 0) {
          const bendT = clamp01(distOut / 16);
          const extraInv = -tr.tipBendRad * bendT * 0.78;
          const bCos = Math.cos(extraInv);
          const bSin = Math.sin(extraInv);
          const relX = lx - elbowX;
          const relY = ly - elbowY;
          lx = elbowX + relX * bCos - relY * bSin;
          ly = elbowY + relX * bSin + relY * bCos;
        }
      }

      const srcC = Math.round(tr.pivotC + lx / KRAKEN_GRID_ASPECT);
      const srcR = Math.round(tr.pivotR + ly);

      if (srcR < 0 || srcR >= baseRows || srcC < 0 || srcC >= baseCols) {
        continue;
      }

      if (!isCellInKrakenPartMask(tr.part, srcR, srcC)) {
        continue;
      }

      const actualSrcC = flipX ? baseCols - 1 - srcC : srcC;
      const srcShade = src.shades[srcR * baseCols + actualSrcC];
      if (srcShade <= 0) continue;

      const glyph = src.lines[srcR][actualSrcC];
      if (!glyph || glyph === ' ') continue;

      const finalShade = clamp01((srcShade + flashBoost) * ghostAlphaMultiplier);
      if (finalShade <= 0.04) continue;

      chars[outIdx] = glyph;
      shades[outIdx] = finalShade;
    }
  }
}

export function renderRiggedKraken(params: {
  src: RebuiltFrame;
  pose: KrakenRigPose;
  prevPose?: KrakenRigPose | null;
  limbTrailParts?: KrakenPartId[];
  flashBoost: number;
  marginLeft: number;
  marginTop: number;
  outRows: number;
  outCols: number;
  flipX: boolean;
}): {
  chars: string[];
  shades: Float32Array;
  joints: KrakenRigJoints;
  overlay: RigOverlay;
} {
  const {
    src,
    pose,
    prevPose,
    limbTrailParts,
    flashBoost,
    marginLeft,
    marginTop,
    outRows,
    outCols,
    flipX,
  } = params;

  const chars = new Array<string>(outRows * outCols).fill(' ');
  const shades = new Float32Array(outRows * outCols);

  if (prevPose && limbTrailParts && limbTrailParts.length > 0) {
    const mid = (a?: number, b?: number, def = 0) => ((a ?? def) + (b ?? def)) * 0.5;
    const midPose: KrakenRigPose = {
      mawDx: mid(prevPose.mawDx, pose.mawDx),
      mawDy: mid(prevPose.mawDy, pose.mawDy),
      mawAngle: mid(prevPose.mawAngle, pose.mawAngle),
      mantleAngle: mid(prevPose.mantleAngle, pose.mantleAngle),
      mantleDx: mid(prevPose.mantleDx, pose.mantleDx),
      mantleDy: mid(prevPose.mantleDy, pose.mantleDy),
      tentL1Angle: mid(prevPose.tentL1Angle, pose.tentL1Angle),
      tentL1TipBend: mid(prevPose.tentL1TipBend, pose.tentL1TipBend),
      tentL1Dx: mid(prevPose.tentL1Dx, pose.tentL1Dx),
      tentL1Dy: mid(prevPose.tentL1Dy, pose.tentL1Dy),
      tentL2Angle: mid(prevPose.tentL2Angle, pose.tentL2Angle),
      tentL2TipBend: mid(prevPose.tentL2TipBend, pose.tentL2TipBend),
      tentR1Angle: mid(prevPose.tentR1Angle, pose.tentR1Angle),
      tentR1TipBend: mid(prevPose.tentR1TipBend, pose.tentR1TipBend),
      tentR1Dx: mid(prevPose.tentR1Dx, pose.tentR1Dx),
      tentR1Dy: mid(prevPose.tentR1Dy, pose.tentR1Dy),
      tentR2Angle: mid(prevPose.tentR2Angle, pose.tentR2Angle),
      tentR2TipBend: mid(prevPose.tentR2TipBend, pose.tentR2TipBend),
      waveDx: mid(prevPose.waveDx, pose.waveDx),
      waveDy: mid(prevPose.waveDy, pose.waveDy),
      waveAngle: mid(prevPose.waveAngle, pose.waveAngle),
    };
    const { transforms: trailTr } = solveKrakenSkeleton(
      midPose,
      marginLeft,
      marginTop,
      outCols,
      outRows
    );
    for (const part of limbTrailParts) {
      rasterizeKrakenPartInverse(
        src,
        trailTr[part],
        chars,
        shades,
        outRows,
        outCols,
        flipX,
        0,
        0.34,
        true
      );
    }
  }

  const { transforms, joints, overlay } = solveKrakenSkeleton(
    pose,
    marginLeft,
    marginTop,
    outCols,
    outRows
  );

  for (const part of KRAKEN_RENDER_ORDER) {
    rasterizeKrakenPartInverse(
      src,
      transforms[part],
      chars,
      shades,
      outRows,
      outCols,
      flipX,
      flashBoost,
      1,
      false
    );
  }

  return { chars, shades, joints, overlay };
}

export type KrakenFrameTentacleId =
  | 'tentacleL1'
  | 'tentacleL2'
  | 'tentacleR1'
  | 'tentacleR2';

export const KRAKEN_FRAME_TENTACLE_IDS: readonly KrakenFrameTentacleId[] = [
  'tentacleL1',
  'tentacleL2',
  'tentacleR1',
  'tentacleR2',
] as const;

export interface KrakenTentacleRibbonSlice {
  cells: Array<[number, string, number]>;
}

export interface KrakenTentacleRibbon {
  id: KrakenFrameTentacleId;
  side: -1 | 1;
  rootC: number;
  rootR: number;
  restSpine: Array<[number, number]>;
  slices: KrakenTentacleRibbonSlice[];
}

const KRAKEN_TENTACLE_SPINE_SPECS: Record<
  KrakenFrameTentacleId,
  {
    side: -1 | 1;
    rootC: number;
    rootR: number;
    waypoints: Array<[number, number]>;
  }
> = {
  tentacleL1: {
    side: -1,
    rootC: KRAKEN_CANONICAL_JOINTS.tentL1Root.c,
    rootR: KRAKEN_CANONICAL_JOINTS.tentL1Root.r,
    waypoints: [
      [41, 39],
      [33, 41],
      [24, 42],
      [16, 39],
      [11, 34],
      [12, 26],
    ],
  },
  tentacleL2: {
    side: -1,
    rootC: KRAKEN_CANONICAL_JOINTS.tentL2Root.c,
    rootR: KRAKEN_CANONICAL_JOINTS.tentL2Root.r,
    waypoints: [
      [47, 46],
      [43, 50],
      [37, 53],
      [31, 55],
      [27, 53],
    ],
  },
  tentacleR1: {
    side: 1,
    rootC: KRAKEN_CANONICAL_JOINTS.tentR1Root.c,
    rootR: KRAKEN_CANONICAL_JOINTS.tentR1Root.r,
    waypoints: [
      [76, 40],
      [84, 41],
      [93, 41],
      [102, 37],
      [107, 32],
      [106, 25],
    ],
  },
  tentacleR2: {
    side: 1,
    rootC: KRAKEN_CANONICAL_JOINTS.tentR2Root.c,
    rootR: KRAKEN_CANONICAL_JOINTS.tentR2Root.r,
    waypoints: [
      [69, 46],
      [74, 50],
      [80, 53],
      [86, 55],
      [90, 53],
    ],
  },
};

function samplePolyline(
  pts: Array<[number, number]>,
  count: number
): Array<[number, number]> {
  if (pts.length === 0) return [];
  if (pts.length === 1 || count <= 1) return [pts[0]];
  const segLens: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dc = (pts[i][0] - pts[i - 1][0]) * KRAKEN_GRID_ASPECT;
    const dr = pts[i][1] - pts[i - 1][1];
    total += Math.hypot(dc, dr);
    segLens.push(total);
  }
  const out: Array<[number, number]> = [];
  for (let k = 0; k < count; k++) {
    const target = (k / (count - 1)) * total;
    let seg = 0;
    while (seg < segLens.length - 2 && segLens[seg + 1] < target) seg++;
    const segSpan = Math.max(1e-4, segLens[seg + 1] - segLens[seg]);
    const t = clamp01((target - segLens[seg]) / segSpan);
    const c = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * t;
    const r = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * t;
    out.push([Number(c.toFixed(2)), Number(r.toFixed(2))]);
  }
  return out;
}

export function extractKrakenTentacleRibbons(
  src: RebuiltFrame,
  theme: ColorThemePreset,
  sliceCount = 16
): KrakenTentacleRibbon[] {
  const rows = src.rows;
  const cols = src.cols;
  const safeCount = Math.max(8, Math.min(24, Math.round(sliceCount)));

  return KRAKEN_FRAME_TENTACLE_IDS.map((partId) => {
    const spec = KRAKEN_TENTACLE_SPINE_SPECS[partId];

    const partCells: Array<{ c: number; r: number; ch: string; styleIdx: number }> = [];
    for (let r = 0; r < rows; r++) {
      const lineChars = Array.from(src.lines[r] ?? '');
      for (let c = 0; c < cols; c++) {
        if (classifyKrakenAnatomy(r, c) !== partId) continue;
        const idx = r * cols + c;
        const shade = src.shades[idx] ?? 0;
        const ch = lineChars[c] ?? ' ';
        if (shade <= 0 || ch === ' ') continue;
        const hex = shadeToColor(shade, theme);
        const stopIdx = theme.palette.indexOf(hex);
        partCells.push({
          c,
          r,
          ch,
          styleIdx: stopIdx >= 0 ? stopIdx : 2,
        });
      }
    }

    const restSpine = samplePolyline(spec.waypoints, safeCount);
    const fallbackGlyph = partCells[0]?.ch ?? '#';

    const slices: KrakenTentacleRibbonSlice[] = [];
    for (let s = 0; s < safeCount; s++) {
      const u = s / (safeCount - 1);
      const [sc, sr] = restSpine[s];
      const prev = restSpine[Math.max(0, s - 1)];
      const next = restSpine[Math.min(safeCount - 1, s + 1)];
      const tc = (next[0] - prev[0]) * KRAKEN_GRID_ASPECT;
      const tr = next[1] - prev[1];
      const tLen = Math.hypot(tc, tr) || 1;
      const tx = tc / tLen;
      const ty = tr / tLen;
      const nx = -ty;
      const ny = tx;

      const halfBand = 2.6;
      const maxPerp = 6.2 * (1 - u * 0.55) + 1.4;
      const bins = new Map<number, { distAlong: number; ch: string; styleIdx: number }>();

      for (let i = 0; i < partCells.length; i++) {
        const cell = partCells[i];
        const dx = (cell.c - sc) * KRAKEN_GRID_ASPECT;
        const dy = cell.r - sr;
        const along = dx * tx + dy * ty;
        if (Math.abs(along) > halfBand) continue;
        const perp = dx * nx + dy * ny;
        if (Math.abs(perp) > maxPerp) continue;

        const bin = Math.round(perp * 1.15);
        const existing = bins.get(bin);
        if (!existing || Math.abs(along) < existing.distAlong) {
          bins.set(bin, {
            distAlong: Math.abs(along),
            ch: cell.ch,
            styleIdx: cell.styleIdx,
          });
        }
      }

      const cells: Array<[number, string, number]> = [];
      const sortedBins = Array.from(bins.entries()).sort((a, b) => a[0] - b[0]);
      for (const [bin, sample] of sortedBins) {
        if (cells.length >= 7) break;
        cells.push([Number((bin / 1.15).toFixed(2)), sample.ch, sample.styleIdx]);
      }

      if (cells.length === 0 && partCells.length > 0) {
        const nearest = partCells.reduce((best, cur) => {
          const dBest = Math.hypot((best.c - sc) * KRAKEN_GRID_ASPECT, best.r - sr);
          const dCur = Math.hypot((cur.c - sc) * KRAKEN_GRID_ASPECT, cur.r - sr);
          return dCur < dBest ? cur : best;
        }, partCells[0]);
        cells.push([0, nearest.ch, nearest.styleIdx]);
        if (u < 0.72) {
          cells.push([-1.2, nearest.ch, Math.max(0, nearest.styleIdx - 1)]);
          cells.push([1.2, nearest.ch, Math.max(0, nearest.styleIdx - 1)]);
        }
      } else if (cells.length === 0) {
        cells.push([0, fallbackGlyph, 2]);
      }

      slices.push({ cells });
    }

    return {
      id: partId,
      side: spec.side,
      rootC: spec.rootC,
      rootR: spec.rootR,
      restSpine,
      slices,
    };
  });
}
