import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import type { RebuiltFrame, RigJoints, RigPoint } from './types';

export type AnatomicalPartId =
  | 'ground'
  | 'wingR'
  | 'wingL'
  | 'legL'
  | 'torso'
  | 'head'
  | 'legR';

/**
 * Full anatomical pose parameters for the articulated griffin skeleton.
 * All angles are in DEGREES in canonical right-facing screen space
 * (+angle = clockwise, -angle = counter-clockwise):
 * - headAngle: <0 tilts beak UP/BACK (roar/windup), >0 snaps beak DOWN/FORWARD (bite/strike)
 * - wingLAngle: >0 lifts left wing HIGH UP, <0 slams left wing DOWN
 * - wingRAngle: <0 lifts right wing HIGH UP, >0 slams right wing DOWN
 * - legLAngle / legRAngle: <0 lifts talon FORWARD & UP, >0 sweeps leg BACKWARD
 */
export interface GriffinRigPose {
  torsoDx: number;
  torsoDy: number;
  torsoAngle: number;
  headAngle: number;
  headDx?: number;
  headDy?: number;
  wingLAngle: number;
  wingLTipBend?: number;
  wingLScale?: number;
  wingRAngle: number;
  wingRTipBend?: number;
  wingRScale?: number;
  legLAngle: number;
  legLDx?: number;
  legLDy?: number;
  legLScaleY?: number;
  legRAngle: number;
  legRDx?: number;
  legRDy?: number;
  legRScaleY?: number;
  groundAlpha?: number;
  groundScaleX?: number;
}

/** True aspect ratio of 1 monospace column vs 1 row so rotations stay isotropic */
export const GRID_ASPECT = MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO;

const DEG_TO_RAD = Math.PI / 180;

/** Canonical right-facing joint pivots in the 54x118 source griffin grid */
export const CANONICAL_JOINTS = {
  torso: { c: 66, r: 27 },
  neck: { c: 69, r: 15 },
  headTip: { c: 91, r: 8 },
  wingLShoulder: { c: 48, r: 19 },
  wingLTip: { c: 12, r: 20 },
  wingRShoulder: { c: 82, r: 20 },
  wingRTip: { c: 102, r: 24 },
  legLHip: { c: 57, r: 35 },
  legLTalon: { c: 56, r: 46 },
  legRHip: { c: 77, r: 35 },
  legRTalon: { c: 81, r: 46 },
  groundCenter: { c: 66, r: 49 },
} as const;

/** Painter's Z-order from back to front so overlapping limbs layer naturally */
const RENDER_ORDER: AnatomicalPartId[] = [
  'ground',
  'wingR',
  'wingL',
  'legL',
  'torso',
  'head',
  'legR',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Primary non-overlapping anatomical classifier for diagnostics & unit testing.
 * Coordinates (r, c) are in canonical right-facing source grid space (54 rows x 118 cols).
 */
export function classifyPrimaryAnatomy(
  r: number,
  c: number
): AnatomicalPartId {
  // Base shadow / stone ledge under paws
  if (r >= 48 || (r >= 46 && (c < 33 || c > 96))) {
    return 'ground';
  }
  // Eagle head, crest, hooked beak & upper neck
  if (r <= 14 && c >= 53) {
    return 'head';
  }
  // Huge feathered left wing (viewer's left)
  if (r <= 14 && c < 53) {
    return 'wingL';
  }
  if (r >= 15 && r <= 26 && c <= 47) {
    return 'wingL';
  }
  if (r >= 27 && r <= 42 && c <= 42) {
    return 'wingL';
  }
  // Far right wing extending behind chest
  if (r >= 15 && r <= 35 && c >= 84) {
    return 'wingR';
  }
  // Left & right forelegs / talons (clean natural valley around col 66..68)
  if (r >= 35 && r <= 47) {
    if (c >= 33 && c <= 67) return 'legL';
    if (c >= 68 && c <= 98) return 'legR';
    return 'ground';
  }
  return 'torso';
}

/**
 * Anatomical region membership WITH soft joint overlap collars so rotating
 * limbs, wings, and head never tear seam gaps at the shoulders, neck, or hips.
 */
export function isCellInPartMask(
  part: AnatomicalPartId,
  r: number,
  c: number
): boolean {
  switch (part) {
    case 'ground':
      return r >= 48 || (r >= 46 && (c < 33 || c > 96));

    case 'head':
      // Head, crest, hooked beak + deep rounded neck collar extending to row 17 into chest
      if (r <= 14 && c >= 53) return true;
      if (r >= 15 && r <= 17 && c >= 56 && c <= 85) return true;
      return false;

    case 'wingL':
      // Full left wing + shoulder root collar into cols 47..52
      if (r <= 14 && c <= 52) return true;
      if (r >= 15 && r <= 24 && c <= 51) return true;
      if (r >= 25 && r <= 27 && c <= 46) return true;
      if (r >= 28 && r <= 42 && c <= 42) return true;
      return false;

    case 'wingR':
      // Far right wing behind chest + shoulder root collar into cols 78..84
      if (r >= 14 && r <= 35 && c >= 83) return true;
      if (r >= 15 && r <= 27 && c >= 78 && c <= 84) return true;
      return false;

    case 'torso':
      // Core feathered chest & lion barrel (starts cleanly below neck seam at r=15)
      if (r < 15 || r > 36) return false;
      if (c < 45 || c > 85) return false;
      return true;

    case 'legL':
      // Rear/left foreleg + hip collar (rows 33..35)
      if (r >= 33 && r <= 35 && c >= 49 && c <= 66) return true;
      if (r >= 36 && r <= 47 && c >= 33 && c <= 67) return true;
      return false;

    case 'legR':
      // Lead/right striking foreleg + hip collar (rows 33..35)
      if (r >= 33 && r <= 35 && c >= 69 && c <= 85) return true;
      if (r >= 36 && r <= 47 && c >= 68 && c <= 98) return true;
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
  const vx = (c - pivotC) * GRID_ASPECT * scaleX;
  const vy = (r - pivotR) * scaleY;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = vx * cos - vy * sin;
  const ry = vx * sin + vy * cos;
  return {
    c: pivotC + rx / GRID_ASPECT,
    r: pivotR + ry,
  };
}

interface PartTransform {
  part: AnatomicalPartId;
  pivotC: number;
  pivotR: number;
  worldPivotC: number;
  worldPivotR: number;
  angleRad: number;
  scaleX: number;
  scaleY: number;
  tipBendRad: number;
  tipSide: -1 | 0 | 1;
  alphaScale: number;
  // Tight source bounds for fast output bounding box estimation
  srcMinC: number;
  srcMaxC: number;
  srcMinR: number;
  srcMaxR: number;
}

const PART_SRC_BOUNDS: Record<
  AnatomicalPartId,
  { minC: number; maxC: number; minR: number; maxR: number }
> = {
  ground: { minC: 10, maxC: 112, minR: 46, maxR: 53 },
  wingR: { minC: 78, maxC: 117, minR: 13, maxR: 36 },
  wingL: { minC: 0, maxC: 53, minR: 1, maxR: 42 },
  legL: { minC: 33, maxC: 67, minR: 33, maxR: 47 },
  torso: { minC: 45, maxC: 85, minR: 13, maxR: 36 },
  head: { minC: 53, maxC: 114, minR: 0, maxR: 16 },
  legR: { minC: 68, maxC: 98, minR: 33, maxR: 47 },
};

/**
 * Computes hierarchical parent-child skeletal transforms for all 7 body parts
 * plus normalized world-space joint positions.
 */
export function solveGriffinSkeleton(
  pose: GriffinRigPose,
  marginLeft: number,
  marginTop: number,
  outCols: number,
  outRows: number
): { transforms: Record<AnatomicalPartId, PartTransform>; joints: RigJoints } {
  const torsoRad = pose.torsoAngle * DEG_TO_RAD;
  const torsoWorldC = CANONICAL_JOINTS.torso.c + marginLeft + pose.torsoDx;
  const torsoWorldR = CANONICAL_JOINTS.torso.r + marginTop + pose.torsoDy;

  // Helper to transform a child attachment pivot attached to the torso
  const childOfTorso = (srcPt: { c: number; r: number }) => {
    const rotated = rotatePointIso(
      srcPt.c,
      srcPt.r,
      CANONICAL_JOINTS.torso.c,
      CANONICAL_JOINTS.torso.r,
      torsoRad
    );
    return {
      c: rotated.c + marginLeft + pose.torsoDx,
      r: rotated.r + marginTop + pose.torsoDy,
    };
  };

  const neckWorld = childOfTorso(CANONICAL_JOINTS.neck);
  const headWorldPivot = {
    c: neckWorld.c + (pose.headDx ?? 0),
    r: neckWorld.r + (pose.headDy ?? 0),
  };
  const headTotalRad = (pose.torsoAngle * 0.45 + pose.headAngle) * DEG_TO_RAD;

  const wingLWorld = childOfTorso(CANONICAL_JOINTS.wingLShoulder);
  const wingLTotalRad = (pose.torsoAngle * 0.55 + pose.wingLAngle) * DEG_TO_RAD;
  const wingLScale = pose.wingLScale ?? 1;

  const wingRWorld = childOfTorso(CANONICAL_JOINTS.wingRShoulder);
  const wingRTotalRad = (pose.torsoAngle * 0.55 + pose.wingRAngle) * DEG_TO_RAD;
  const wingRScale = pose.wingRScale ?? 1;

  const legLWorldBase = childOfTorso(CANONICAL_JOINTS.legLHip);
  const legLWorld = {
    c: legLWorldBase.c + (pose.legLDx ?? 0),
    r: legLWorldBase.r + (pose.legLDy ?? 0),
  };
  const legLTotalRad = (pose.torsoAngle * 0.35 + pose.legLAngle) * DEG_TO_RAD;
  const legLScaleY = pose.legLScaleY ?? 1;

  const legRWorldBase = childOfTorso(CANONICAL_JOINTS.legRHip);
  const legRWorld = {
    c: legRWorldBase.c + (pose.legRDx ?? 0),
    r: legRWorldBase.r + (pose.legRDy ?? 0),
  };
  const legRTotalRad = (pose.torsoAngle * 0.35 + pose.legRAngle) * DEG_TO_RAD;
  const legRScaleY = pose.legRScaleY ?? 1;

  const groundWorldC = CANONICAL_JOINTS.groundCenter.c + marginLeft + pose.torsoDx * 0.55;
  const groundWorldR = CANONICAL_JOINTS.groundCenter.r + marginTop;

  const makeTransform = (
    part: AnatomicalPartId,
    pivot: { c: number; r: number },
    worldPivot: { c: number; r: number },
    angleRad: number,
    scaleX = 1,
    scaleY = 1,
    tipBendRad = 0,
    tipSide: -1 | 0 | 1 = 0,
    alphaScale = 1
  ): PartTransform => ({
    part,
    pivotC: pivot.c,
    pivotR: pivot.r,
    worldPivotC: worldPivot.c,
    worldPivotR: worldPivot.r,
    angleRad,
    scaleX,
    scaleY,
    tipBendRad,
    tipSide,
    alphaScale,
    srcMinC: PART_SRC_BOUNDS[part].minC,
    srcMaxC: PART_SRC_BOUNDS[part].maxC,
    srcMinR: PART_SRC_BOUNDS[part].minR,
    srcMaxR: PART_SRC_BOUNDS[part].maxR,
  });

  const transforms: Record<AnatomicalPartId, PartTransform> = {
    ground: makeTransform(
      'ground',
      CANONICAL_JOINTS.groundCenter,
      { c: groundWorldC, r: groundWorldR },
      0,
      pose.groundScaleX ?? 1,
      1,
      0,
      0,
      pose.groundAlpha ?? 1
    ),
    wingR: makeTransform(
      'wingR',
      CANONICAL_JOINTS.wingRShoulder,
      wingRWorld,
      wingRTotalRad,
      wingRScale,
      wingRScale,
      (pose.wingRTipBend ?? 0) * DEG_TO_RAD,
      1,
      1
    ),
    wingL: makeTransform(
      'wingL',
      CANONICAL_JOINTS.wingLShoulder,
      wingLWorld,
      wingLTotalRad,
      wingLScale,
      wingLScale,
      (pose.wingLTipBend ?? 0) * DEG_TO_RAD,
      -1,
      1
    ),
    legL: makeTransform(
      'legL',
      CANONICAL_JOINTS.legLHip,
      legLWorld,
      legLTotalRad,
      1,
      legLScaleY
    ),
    torso: makeTransform(
      'torso',
      CANONICAL_JOINTS.torso,
      { c: torsoWorldC, r: torsoWorldR },
      torsoRad
    ),
    head: makeTransform(
      'head',
      CANONICAL_JOINTS.neck,
      headWorldPivot,
      headTotalRad
    ),
    legR: makeTransform(
      'legR',
      CANONICAL_JOINTS.legRHip,
      legRWorld,
      legRTotalRad,
      1,
      legRScaleY
    ),
  };

  // Compute exact transformed tip endpoints for VFX anchoring & rig overlay
  const endPoint = (
    tr: PartTransform,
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

  const headTip = endPoint(transforms.head, CANONICAL_JOINTS.headTip);
  const wingLTip = endPoint(transforms.wingL, CANONICAL_JOINTS.wingLTip);
  const wingRTip = endPoint(transforms.wingR, CANONICAL_JOINTS.wingRTip);
  const legLTalon = endPoint(transforms.legL, CANONICAL_JOINTS.legLTalon);
  const legRTalon = endPoint(transforms.legR, CANONICAL_JOINTS.legRTalon);

  const joints: RigJoints = {
    torso: toNorm({ c: torsoWorldC, r: torsoWorldR }),
    neck: toNorm(headWorldPivot),
    headTip: toNorm(headTip),
    wingLShoulder: toNorm(wingLWorld),
    wingLTip: toNorm(wingLTip),
    wingRShoulder: toNorm(wingRWorld),
    wingRTip: toNorm(wingRTip),
    legLHip: toNorm(legLWorld),
    legLTalon: toNorm(legLTalon),
    legRHip: toNorm(legRWorld),
    legRTalon: toNorm(legRTalon),
  };

  return { transforms, joints };
}

/**
 * Inverse-maps a single anatomical part into the canonical output grid
 * with zero missing pixels/holes and smooth optional wingtip feather bend.
 */
function rasterizePartInverse(
  src: RebuiltFrame,
  tr: PartTransform,
  chars: string[],
  shades: Float32Array,
  outRows: number,
  outCols: number,
  flipX: boolean,
  flashBoost: number,
  ghostAlphaMultiplier = 1,
  onlyIfEmpty = false
) {
  if (tr.alphaScale <= 0.01) return;

  const baseRows = src.rows;
  const baseCols = src.cols;

  // Estimate transformed output bounding box by transforming the 4 source corners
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
  const pad = Math.ceil(6 + maxAngle * 10);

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

      const dxIso = (outC - tr.worldPivotC) * GRID_ASPECT;
      // Inverse main rotation + scale
      let lx = (dxIso * cosInv - dy * sinInv) * invScaleX;
      let ly = (dxIso * sinInv + dy * cosInv) * invScaleY;

      // Optional progressive feather-whip bend toward outer wingtips
      if (tr.tipSide !== 0 && tr.tipBendRad !== 0) {
        const distOut = tr.tipSide < 0 ? -lx - 5 : lx - 5;
        if (distOut > 0) {
          const bendT = clamp01(distOut / 18);
          const extraInv = -tr.tipBendRad * bendT * 0.75;
          const bCos = Math.cos(extraInv);
          const bSin = Math.sin(extraInv);
          const elbowX = tr.tipSide * 5;
          const relX = lx - elbowX;
          lx = elbowX + relX * bCos - ly * bSin;
          ly = relX * bSin + ly * bCos;
        }
      }

      const srcC = Math.round(tr.pivotC + lx / GRID_ASPECT);
      const srcR = Math.round(tr.pivotR + ly);

      if (srcR < 0 || srcR >= baseRows || srcC < 0 || srcC >= baseCols) {
        continue;
      }

      if (!isCellInPartMask(tr.part, srcR, srcC)) {
        continue;
      }

      // Source frame was already mirrored if flipX=true, so map canonical srcC back
      const actualSrcC = flipX ? baseCols - 1 - srcC : srcC;
      const srcShade = src.shades[srcR * baseCols + actualSrcC];
      if (srcShade <= 0) continue;

      const glyph = src.lines[srcR][actualSrcC];
      if (!glyph || glyph === ' ') continue;

      const finalShade = clamp01(
        (srcShade + flashBoost) * tr.alphaScale * ghostAlphaMultiplier
      );
      if (finalShade <= 0.04) continue;

      chars[outIdx] = glyph;
      shades[outIdx] = finalShade;
    }
  }
}

/**
 * Renders the full articulated griffin in canonical right-facing space,
 * optionally layering a subtle limb-motion afterimage behind fast strikes.
 */
export function renderRiggedGriffin(params: {
  src: RebuiltFrame;
  pose: GriffinRigPose;
  prevPose?: GriffinRigPose | null;
  limbTrailParts?: AnatomicalPartId[];
  flashBoost: number;
  marginLeft: number;
  marginTop: number;
  outRows: number;
  outCols: number;
  flipX: boolean;
}): {
  chars: string[];
  shades: Float32Array;
  joints: RigJoints;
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

  // 1. Optional subtle limb-only motion smear from previous pose on fast swings
  if (prevPose && limbTrailParts && limbTrailParts.length > 0) {
    const midPose: GriffinRigPose = {
      torsoDx: (prevPose.torsoDx + pose.torsoDx) * 0.5,
      torsoDy: (prevPose.torsoDy + pose.torsoDy) * 0.5,
      torsoAngle: (prevPose.torsoAngle + pose.torsoAngle) * 0.5,
      headAngle: (prevPose.headAngle + pose.headAngle) * 0.5,
      headDx: ((prevPose.headDx ?? 0) + (pose.headDx ?? 0)) * 0.5,
      headDy: ((prevPose.headDy ?? 0) + (pose.headDy ?? 0)) * 0.5,
      wingLAngle: (prevPose.wingLAngle + pose.wingLAngle) * 0.5,
      wingLTipBend: ((prevPose.wingLTipBend ?? 0) + (pose.wingLTipBend ?? 0)) * 0.5,
      wingLScale: ((prevPose.wingLScale ?? 1) + (pose.wingLScale ?? 1)) * 0.5,
      wingRAngle: (prevPose.wingRAngle + pose.wingRAngle) * 0.5,
      wingRTipBend: ((prevPose.wingRTipBend ?? 0) + (pose.wingRTipBend ?? 0)) * 0.5,
      wingRScale: ((prevPose.wingRScale ?? 1) + (pose.wingRScale ?? 1)) * 0.5,
      legLAngle: (prevPose.legLAngle + pose.legLAngle) * 0.5,
      legLDx: ((prevPose.legLDx ?? 0) + (pose.legLDx ?? 0)) * 0.5,
      legLDy: ((prevPose.legLDy ?? 0) + (pose.legLDy ?? 0)) * 0.5,
      legRAngle: (prevPose.legRAngle + pose.legRAngle) * 0.5,
      legRDx: ((prevPose.legRDx ?? 0) + (pose.legRDx ?? 0)) * 0.5,
      legRDy: ((prevPose.legRDy ?? 0) + (pose.legRDy ?? 0)) * 0.5,
    };
    const { transforms: trailTr } = solveGriffinSkeleton(
      midPose,
      marginLeft,
      marginTop,
      outCols,
      outRows
    );
    for (const part of limbTrailParts) {
      rasterizePartInverse(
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

  // 2. Render all 7 articulated anatomical layers in painter's Z-order
  const { transforms, joints } = solveGriffinSkeleton(
    pose,
    marginLeft,
    marginTop,
    outCols,
    outRows
  );

  for (const part of RENDER_ORDER) {
    rasterizePartInverse(
      src,
      transforms[part],
      chars,
      shades,
      outRows,
      outCols,
      flipX,
      part === 'ground' ? 0 : flashBoost,
      1,
      false
    );
  }

  return { chars, shades, joints };
}

/** Mirrors normalized rig joints horizontally when flipX is enabled */
export function mirrorRigJoints(joints: RigJoints): RigJoints {
  const m = (p: RigPoint): RigPoint => ({
    x: Number((1 - p.x).toFixed(4)),
    y: p.y,
  });
  return {
    torso: m(joints.torso),
    neck: m(joints.neck),
    headTip: m(joints.headTip),
    wingLShoulder: m(joints.wingLShoulder),
    wingLTip: m(joints.wingLTip),
    wingRShoulder: m(joints.wingRShoulder),
    wingRTip: m(joints.wingRTip),
    legLHip: m(joints.legLHip),
    legLTalon: m(joints.legLTalon),
    legRHip: m(joints.legRHip),
    legRTalon: m(joints.legRTalon),
  };
}
