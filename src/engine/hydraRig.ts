import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import type { RebuiltFrame, RigOverlay, RigPoint } from './types';

export type HydraPartId =
  | 'tail'
  | 'legRear'
  | 'headL'
  | 'headC'
  | 'torso'
  | 'legFL'
  | 'legFR'
  | 'headR';

/**
 * Full 8-part articulated anatomical pose for the 3-headed Hydra skeleton.
 * Angles are in DEGREES in canonical right-facing screen space (+clockwise, -counter-clockwise):
 * - headLAngle / headCAngle / headRAngle: serpent neck/head strike & recoil
 * - head*TipBend: secondary serpentine S-curve whip near the jaws
 * - legFLAngle / legFRAngle / legRearAngle: individual clawed limb lift/stomp
 * - tailAngle + tailTipBend: root tail lash + secondary whip-tip curl
 */
export interface HydraRigPose {
  torsoDx: number;
  torsoDy: number;
  torsoAngle: number;
  headLAngle: number;
  headLTipBend?: number;
  headLDx?: number;
  headLDy?: number;
  headLScale?: number;
  headCAngle: number;
  headCTipBend?: number;
  headCDx?: number;
  headCDy?: number;
  headCScale?: number;
  headRAngle: number;
  headRTipBend?: number;
  headRDx?: number;
  headRDy?: number;
  headRScale?: number;
  legFLAngle: number;
  legFLDx?: number;
  legFLDy?: number;
  legFLScaleY?: number;
  legFRAngle: number;
  legFRDx?: number;
  legFRDy?: number;
  legFRScaleY?: number;
  legRearAngle: number;
  legRearDx?: number;
  legRearDy?: number;
  tailAngle: number;
  tailTipBend?: number;
  tailDx?: number;
  tailDy?: number;
  tailScale?: number;
}

export interface HydraRigJoints {
  torso: RigPoint;
  neckL: RigPoint;
  headLTip: RigPoint;
  neckC: RigPoint;
  headCTip: RigPoint;
  neckR: RigPoint;
  headRTip: RigPoint;
  legFLHip: RigPoint;
  legFLClaw: RigPoint;
  legFRHip: RigPoint;
  legFRClaw: RigPoint;
  legRearHip: RigPoint;
  legRearClaw: RigPoint;
  tailRoot: RigPoint;
  tailTip: RigPoint;
}

export const HYDRA_GRID_ASPECT = MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO;
const DEG_TO_RAD = Math.PI / 180;

/** Canonical joint pivots measured on the 51x115 parsed Hydra source grid */
export const HYDRA_CANONICAL_JOINTS = {
  torso: { c: 54, r: 35 },
  neckL: { c: 39, r: 29 },
  headLTip: { c: 21, r: 17 },
  neckC: { c: 49, r: 28 },
  headCTip: { c: 48, r: 5 },
  neckR: { c: 60, r: 29 },
  headRTip: { c: 81, r: 19 },
  legFLHip: { c: 37, r: 36 },
  legFLClaw: { c: 28, r: 47 },
  legFRHip: { c: 56, r: 38 },
  legFRClaw: { c: 55, r: 49 },
  legRearHip: { c: 73, r: 38 },
  legRearClaw: { c: 77, r: 46 },
  tailRoot: { c: 78, r: 39 },
  tailTip: { c: 108, r: 32 },
} as const;

/** Painter's Z-order from back to front so overlapping necks, legs, and tail layer cleanly */
const HYDRA_RENDER_ORDER: HydraPartId[] = [
  'tail',
  'legRear',
  'headL',
  'headC',
  'torso',
  'legFL',
  'legFR',
  'headR',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Primary non-overlapping anatomical classifier for all 8 Hydra body regions
 * on the canonical 51 rows x 115 cols source bounding box.
 */
export function classifyHydraAnatomy(r: number, c: number): HydraPartId {
  // 1. Coiled whipping tail on far right (rows 29..45, cols >= 80; root down to col 78 at rows 37..44)
  if (r >= 29 && r <= 46 && c >= 80) {
    if (!(r >= 43 && c <= 85)) {
      return 'tail';
    }
  }
  if (r >= 37 && r <= 44 && c >= 78) {
    return 'tail';
  }

  // 2. Three distinct Hydra heads & necks rising above the shoulders
  if (r <= 29) {
    // Center crowned apex head (rows 0..11, cols 32..65) & center neck column (cols 42..56)
    if (r <= 11 && c >= 32 && c <= 65) return 'headC';
    if (c >= 42 && c <= 56) return 'headC';
    // Left serpent head & neck (cols <= 41)
    if (c <= 41) return 'headL';
    // Right serpent head & neck (cols >= 57)
    return 'headR';
  }

  // Far-left low-hanging left-head sway (e.g. Frame 12-24 where headL dips left)
  if (r <= 34 && c <= 31) {
    return 'headL';
  }

  // 3. Three clawed draconic legs along the lower perimeter
  if (r >= 36 && c <= 43) {
    return 'legFL';
  }
  if (r >= 39 && c >= 44 && c <= 67) {
    return 'legFR';
  }
  if (r >= 40 && c >= 68 && c <= 86) {
    return 'legRear';
  }

  // 4. Scaled central Hydra torso
  return 'torso';
}

/**
 * Anatomical region membership WITH smooth overlap collars around the 3 neck roots,
 * 3 leg hips, and tail pelvis so articulated motion never leaves seam gaps.
 */
export function isCellInHydraPartMask(
  part: HydraPartId,
  r: number,
  c: number
): boolean {
  switch (part) {
    case 'headL':
      if (r <= 31 && c <= 41 && !(r <= 11 && c >= 33)) return true;
      if (r <= 34 && c <= 31) return true;
      if (r >= 30 && r <= 33 && c >= 33 && c <= 43) return true; // neck collar
      return false;

    case 'headC':
      if (r <= 11 && c >= 32 && c <= 65) return true;
      if (r >= 12 && r <= 32 && c >= 42 && c <= 56) return true; // center neck + collar
      return false;

    case 'headR':
      if (r <= 29 && c >= 57) return true;
      if (r >= 30 && r <= 32 && c >= 56 && c <= 68) return true; // right neck collar
      return false;

    case 'torso':
      if (r < 28 || r > 41) return false;
      if (c < 31 || c > 80) return false;
      return true;

    case 'legFL':
      if (r >= 34 && r <= 37 && c >= 31 && c <= 43) return true; // hip collar
      if (r >= 36 && c <= 43) return true;
      return false;

    case 'legFR':
      if (r >= 36 && r <= 40 && c >= 46 && c <= 66) return true; // hip collar
      if (r >= 39 && c >= 44 && c <= 67) return true;
      return false;

    case 'legRear':
      if (r >= 37 && r <= 41 && c >= 67 && c <= 80) return true; // hip collar
      if (r >= 40 && c >= 68 && c <= 86) return true;
      return false;

    case 'tail':
      if (r >= 36 && r <= 44 && c >= 74 && c <= 82) return true; // pelvis root collar
      if (r >= 29 && r <= 46 && c >= 80 && !(r >= 44 && c <= 85)) return true;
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
  const vx = (c - pivotC) * HYDRA_GRID_ASPECT * scaleX;
  const vy = (r - pivotR) * scaleY;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = vx * cos - vy * sin;
  const ry = vx * sin + vy * cos;
  return {
    c: pivotC + rx / HYDRA_GRID_ASPECT,
    r: pivotR + ry,
  };
}

interface HydraPartTransform {
  part: HydraPartId;
  pivotC: number;
  pivotR: number;
  worldPivotC: number;
  worldPivotR: number;
  angleRad: number;
  scaleX: number;
  scaleY: number;
  tipBendRad: number;
  /** Direction vector for progressive flex bend (e.g. up for necks, right for tail) */
  bendAxis: 'none' | 'up' | 'upLeft' | 'upRight' | 'right';
  srcMinC: number;
  srcMaxC: number;
  srcMinR: number;
  srcMaxR: number;
}

const HYDRA_PART_BOUNDS: Record<
  HydraPartId,
  { minC: number; maxC: number; minR: number; maxR: number }
> = {
  headL: { minC: 0, maxC: 44, minR: 7, maxR: 35 },
  headC: { minC: 31, maxC: 66, minR: 0, maxR: 33 },
  headR: { minC: 55, maxC: 99, minR: 8, maxR: 33 },
  torso: { minC: 30, maxC: 81, minR: 28, maxR: 42 },
  legFL: { minC: 16, maxC: 44, minR: 34, maxR: 50 },
  legFR: { minC: 43, maxC: 68, minR: 36, maxR: 50 },
  legRear: { minC: 66, maxC: 87, minR: 37, maxR: 50 },
  tail: { minC: 73, maxC: 114, minR: 28, maxR: 46 },
};

export function solveHydraSkeleton(
  pose: HydraRigPose,
  marginLeft: number,
  marginTop: number,
  outCols: number,
  outRows: number
): {
  transforms: Record<HydraPartId, HydraPartTransform>;
  joints: HydraRigJoints;
  overlay: RigOverlay;
} {
  const torsoRad = pose.torsoAngle * DEG_TO_RAD;
  const torsoWorldC = HYDRA_CANONICAL_JOINTS.torso.c + marginLeft + pose.torsoDx;
  const torsoWorldR = HYDRA_CANONICAL_JOINTS.torso.r + marginTop + pose.torsoDy;

  const childOfTorso = (srcPt: { c: number; r: number }) => {
    const rot = rotatePointIso(
      srcPt.c,
      srcPt.r,
      HYDRA_CANONICAL_JOINTS.torso.c,
      HYDRA_CANONICAL_JOINTS.torso.r,
      torsoRad
    );
    return {
      c: rot.c + marginLeft + pose.torsoDx,
      r: rot.r + marginTop + pose.torsoDy,
    };
  };

  const neckLBase = childOfTorso(HYDRA_CANONICAL_JOINTS.neckL);
  const neckLWorld = {
    c: neckLBase.c + (pose.headLDx ?? 0),
    r: neckLBase.r + (pose.headLDy ?? 0),
  };

  const neckCBase = childOfTorso(HYDRA_CANONICAL_JOINTS.neckC);
  const neckCWorld = {
    c: neckCBase.c + (pose.headCDx ?? 0),
    r: neckCBase.r + (pose.headCDy ?? 0),
  };

  const neckRBase = childOfTorso(HYDRA_CANONICAL_JOINTS.neckR);
  const neckRWorld = {
    c: neckRBase.c + (pose.headRDx ?? 0),
    r: neckRBase.r + (pose.headRDy ?? 0),
  };

  const legFLBase = childOfTorso(HYDRA_CANONICAL_JOINTS.legFLHip);
  const legFLWorld = {
    c: legFLBase.c + (pose.legFLDx ?? 0),
    r: legFLBase.r + (pose.legFLDy ?? 0),
  };

  const legFRBase = childOfTorso(HYDRA_CANONICAL_JOINTS.legFRHip);
  const legFRWorld = {
    c: legFRBase.c + (pose.legFRDx ?? 0),
    r: legFRBase.r + (pose.legFRDy ?? 0),
  };

  const legRearBase = childOfTorso(HYDRA_CANONICAL_JOINTS.legRearHip);
  const legRearWorld = {
    c: legRearBase.c + (pose.legRearDx ?? 0),
    r: legRearBase.r + (pose.legRearDy ?? 0),
  };

  const tailBase = childOfTorso(HYDRA_CANONICAL_JOINTS.tailRoot);
  const tailWorld = {
    c: tailBase.c + (pose.tailDx ?? 0),
    r: tailBase.r + (pose.tailDy ?? 0),
  };

  const makeTr = (
    part: HydraPartId,
    pivot: { c: number; r: number },
    worldPivot: { c: number; r: number },
    angleDeg: number,
    scaleX = 1,
    scaleY = 1,
    tipBendDeg = 0,
    bendAxis: HydraPartTransform['bendAxis'] = 'none'
  ): HydraPartTransform => ({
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
    srcMinC: HYDRA_PART_BOUNDS[part].minC,
    srcMaxC: HYDRA_PART_BOUNDS[part].maxC,
    srcMinR: HYDRA_PART_BOUNDS[part].minR,
    srcMaxR: HYDRA_PART_BOUNDS[part].maxR,
  });

  const transforms: Record<HydraPartId, HydraPartTransform> = {
    torso: makeTr(
      'torso',
      HYDRA_CANONICAL_JOINTS.torso,
      { c: torsoWorldC, r: torsoWorldR },
      pose.torsoAngle
    ),
    headL: makeTr(
      'headL',
      HYDRA_CANONICAL_JOINTS.neckL,
      neckLWorld,
      pose.torsoAngle * 0.4 + pose.headLAngle,
      pose.headLScale ?? 1,
      pose.headLScale ?? 1,
      pose.headLTipBend ?? 0,
      'upLeft'
    ),
    headC: makeTr(
      'headC',
      HYDRA_CANONICAL_JOINTS.neckC,
      neckCWorld,
      pose.torsoAngle * 0.45 + pose.headCAngle,
      pose.headCScale ?? 1,
      pose.headCScale ?? 1,
      pose.headCTipBend ?? 0,
      'up'
    ),
    headR: makeTr(
      'headR',
      HYDRA_CANONICAL_JOINTS.neckR,
      neckRWorld,
      pose.torsoAngle * 0.4 + pose.headRAngle,
      pose.headRScale ?? 1,
      pose.headRScale ?? 1,
      pose.headRTipBend ?? 0,
      'upRight'
    ),
    legFL: makeTr(
      'legFL',
      HYDRA_CANONICAL_JOINTS.legFLHip,
      legFLWorld,
      pose.torsoAngle * 0.3 + pose.legFLAngle,
      1,
      pose.legFLScaleY ?? 1
    ),
    legFR: makeTr(
      'legFR',
      HYDRA_CANONICAL_JOINTS.legFRHip,
      legFRWorld,
      pose.torsoAngle * 0.3 + pose.legFRAngle,
      1,
      pose.legFRScaleY ?? 1
    ),
    legRear: makeTr(
      'legRear',
      HYDRA_CANONICAL_JOINTS.legRearHip,
      legRearWorld,
      pose.torsoAngle * 0.25 + pose.legRearAngle
    ),
    tail: makeTr(
      'tail',
      HYDRA_CANONICAL_JOINTS.tailRoot,
      tailWorld,
      pose.torsoAngle * 0.4 + pose.tailAngle,
      pose.tailScale ?? 1,
      pose.tailScale ?? 1,
      pose.tailTipBend ?? 0,
      'right'
    ),
  };

  const endPoint = (
    tr: HydraPartTransform,
    srcTip: { c: number; r: number }
  ): { c: number; r: number } => {
    const rot = rotatePointIso(
      srcTip.c,
      srcTip.r,
      tr.pivotC,
      tr.pivotR,
      tr.angleRad + tr.tipBendRad * 0.52,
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

  const headLTip = endPoint(transforms.headL, HYDRA_CANONICAL_JOINTS.headLTip);
  const headCTip = endPoint(transforms.headC, HYDRA_CANONICAL_JOINTS.headCTip);
  const headRTip = endPoint(transforms.headR, HYDRA_CANONICAL_JOINTS.headRTip);
  const legFLClaw = endPoint(transforms.legFL, HYDRA_CANONICAL_JOINTS.legFLClaw);
  const legFRClaw = endPoint(transforms.legFR, HYDRA_CANONICAL_JOINTS.legFRClaw);
  const legRearClaw = endPoint(transforms.legRear, HYDRA_CANONICAL_JOINTS.legRearClaw);
  const tailTip = endPoint(transforms.tail, HYDRA_CANONICAL_JOINTS.tailTip);

  const joints: HydraRigJoints = {
    torso: toNorm({ c: torsoWorldC, r: torsoWorldR }),
    neckL: toNorm(neckLWorld),
    headLTip: toNorm(headLTip),
    neckC: toNorm(neckCWorld),
    headCTip: toNorm(headCTip),
    neckR: toNorm(neckRWorld),
    headRTip: toNorm(headRTip),
    legFLHip: toNorm(legFLWorld),
    legFLClaw: toNorm(legFLClaw),
    legFRHip: toNorm(legFRWorld),
    legFRClaw: toNorm(legFRClaw),
    legRearHip: toNorm(legRearWorld),
    legRearClaw: toNorm(legRearClaw),
    tailRoot: toNorm(tailWorld),
    tailTip: toNorm(tailTip),
  };

  const overlay: RigOverlay = {
    bones: [
      { from: joints.torso, to: joints.neckL, color: '#38BDF8' },
      { from: joints.neckL, to: joints.headLTip, color: '#7DD3FC' },
      { from: joints.torso, to: joints.neckC, color: '#34D399' },
      { from: joints.neckC, to: joints.headCTip, color: '#6EE7B7' },
      { from: joints.torso, to: joints.neckR, color: '#A78BFA' },
      { from: joints.neckR, to: joints.headRTip, color: '#C4B5FD' },
      { from: joints.torso, to: joints.legFLHip, color: '#FB7185' },
      { from: joints.legFLHip, to: joints.legFLClaw, color: '#FDA4AF' },
      { from: joints.torso, to: joints.legFRHip, color: '#F97316' },
      { from: joints.legFRHip, to: joints.legFRClaw, color: '#FDBA74' },
      { from: joints.torso, to: joints.legRearHip, color: '#F43F5E' },
      { from: joints.legRearHip, to: joints.legRearClaw, color: '#FDA4AF' },
      { from: joints.torso, to: joints.tailRoot, color: '#E5A93B' },
      { from: joints.tailRoot, to: joints.tailTip, color: '#FDE047' },
    ],
    nodes: [
      { p: joints.torso, color: '#F1F3F5', r: 4.5 },
      { p: joints.neckL, color: '#38BDF8', r: 3.5 },
      { p: joints.headLTip, color: '#7DD3FC', r: 4.5 },
      { p: joints.neckC, color: '#34D399', r: 3.5 },
      { p: joints.headCTip, color: '#6EE7B7', r: 4.5 },
      { p: joints.neckR, color: '#A78BFA', r: 3.5 },
      { p: joints.headRTip, color: '#C4B5FD', r: 4.5 },
      { p: joints.legFLHip, color: '#FB7185', r: 3.5 },
      { p: joints.legFLClaw, color: '#FDA4AF', r: 4 },
      { p: joints.legFRHip, color: '#F97316', r: 3.5 },
      { p: joints.legFRClaw, color: '#FDBA74', r: 4 },
      { p: joints.legRearHip, color: '#F43F5E', r: 3.5 },
      { p: joints.legRearClaw, color: '#FDA4AF', r: 4 },
      { p: joints.tailRoot, color: '#E5A93B', r: 3.5 },
      { p: joints.tailTip, color: '#FDE047', r: 4.5 },
    ],
  };

  return { transforms, joints, overlay };
}

function rasterizeHydraPartInverse(
  src: RebuiltFrame,
  tr: HydraPartTransform,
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
  const pad = Math.ceil(7 + maxAngle * 11);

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

      const dxIso = (outC - tr.worldPivotC) * HYDRA_GRID_ASPECT;
      let lx = (dxIso * cosInv - dy * sinInv) * invScaleX;
      let ly = (dxIso * sinInv + dy * cosInv) * invScaleY;

      // Secondary whip-flex along serpentine necks and long coiled tail
      if (tr.bendAxis !== 'none' && tr.tipBendRad !== 0) {
        let distOut = 0;
        let elbowX = 0;
        let elbowY = 0;
        if (tr.bendAxis === 'right') {
          distOut = lx - 4;
          elbowX = 4;
        } else if (tr.bendAxis === 'up') {
          distOut = -ly - 5;
          elbowY = -5;
        } else if (tr.bendAxis === 'upLeft') {
          distOut = (-lx * 0.65 - ly * 0.75) - 4;
          elbowX = -3;
          elbowY = -3;
        } else if (tr.bendAxis === 'upRight') {
          distOut = (lx * 0.7 - ly * 0.7) - 4;
          elbowX = 3;
          elbowY = -3;
        }

        if (distOut > 0) {
          const bendT = clamp01(distOut / 15);
          const extraInv = -tr.tipBendRad * bendT * 0.72;
          const bCos = Math.cos(extraInv);
          const bSin = Math.sin(extraInv);
          const relX = lx - elbowX;
          const relY = ly - elbowY;
          lx = elbowX + relX * bCos - relY * bSin;
          ly = elbowY + relX * bSin + relY * bCos;
        }
      }

      const srcC = Math.round(tr.pivotC + lx / HYDRA_GRID_ASPECT);
      const srcR = Math.round(tr.pivotR + ly);

      if (srcR < 0 || srcR >= baseRows || srcC < 0 || srcC >= baseCols) {
        continue;
      }

      if (!isCellInHydraPartMask(tr.part, srcR, srcC)) {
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

export function renderRiggedHydra(params: {
  src: RebuiltFrame;
  pose: HydraRigPose;
  prevPose?: HydraRigPose | null;
  limbTrailParts?: HydraPartId[];
  flashBoost: number;
  marginLeft: number;
  marginTop: number;
  outRows: number;
  outCols: number;
  flipX: boolean;
}): {
  chars: string[];
  shades: Float32Array;
  joints: HydraRigJoints;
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
    const midPose: HydraRigPose = {
      torsoDx: mid(prevPose.torsoDx, pose.torsoDx),
      torsoDy: mid(prevPose.torsoDy, pose.torsoDy),
      torsoAngle: mid(prevPose.torsoAngle, pose.torsoAngle),
      headLAngle: mid(prevPose.headLAngle, pose.headLAngle),
      headLTipBend: mid(prevPose.headLTipBend, pose.headLTipBend),
      headLDx: mid(prevPose.headLDx, pose.headLDx),
      headLDy: mid(prevPose.headLDy, pose.headLDy),
      headCAngle: mid(prevPose.headCAngle, pose.headCAngle),
      headCTipBend: mid(prevPose.headCTipBend, pose.headCTipBend),
      headCDx: mid(prevPose.headCDx, pose.headCDx),
      headCDy: mid(prevPose.headCDy, pose.headCDy),
      headRAngle: mid(prevPose.headRAngle, pose.headRAngle),
      headRTipBend: mid(prevPose.headRTipBend, pose.headRTipBend),
      headRDx: mid(prevPose.headRDx, pose.headRDx),
      headRDy: mid(prevPose.headRDy, pose.headRDy),
      legFLAngle: mid(prevPose.legFLAngle, pose.legFLAngle),
      legFLDx: mid(prevPose.legFLDx, pose.legFLDx),
      legFLDy: mid(prevPose.legFLDy, pose.legFLDy),
      legFRAngle: mid(prevPose.legFRAngle, pose.legFRAngle),
      legFRDx: mid(prevPose.legFRDx, pose.legFRDx),
      legFRDy: mid(prevPose.legFRDy, pose.legFRDy),
      legRearAngle: mid(prevPose.legRearAngle, pose.legRearAngle),
      tailAngle: mid(prevPose.tailAngle, pose.tailAngle),
      tailTipBend: mid(prevPose.tailTipBend, pose.tailTipBend),
      tailDx: mid(prevPose.tailDx, pose.tailDx),
      tailDy: mid(prevPose.tailDy, pose.tailDy),
    };
    const { transforms: trailTr } = solveHydraSkeleton(
      midPose,
      marginLeft,
      marginTop,
      outCols,
      outRows
    );
    for (const part of limbTrailParts) {
      rasterizeHydraPartInverse(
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

  const { transforms, joints, overlay } = solveHydraSkeleton(
    pose,
    marginLeft,
    marginTop,
    outCols,
    outRows
  );

  for (const part of HYDRA_RENDER_ORDER) {
    rasterizeHydraPartInverse(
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

export function mirrorRigOverlay(overlay: RigOverlay): RigOverlay {
  const m = (p: RigPoint): RigPoint => ({
    x: Number((1 - p.x).toFixed(4)),
    y: p.y,
  });
  return {
    bones: overlay.bones.map((b) => ({
      from: m(b.from),
      to: m(b.to),
      color: b.color,
    })),
    nodes: overlay.nodes.map((n) => ({
      p: m(n.p),
      color: n.color,
      r: n.r,
    })),
  };
}
