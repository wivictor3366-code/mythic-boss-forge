import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import type { RebuiltFrame, RigOverlay, RigPoint } from './types';

export type PhoenixPartId =
  | 'tailPlumes'
  | 'wingL'
  | 'wingR'
  | 'torso'
  | 'talons'
  | 'head';

/**
 * Full 6-part articulated anatomical pose for the Solar Phoenix skeleton:
 * - torso: central blazing chest & keel anchor
 * - head: neck, crest, and solar beak (flamethrower emitter!)
 * - wingL / wingR: sweeping left & right fiery pinions with progressive wingtip curl
 * - tailPlumes: long streaming phoenix tail feathers
 * - talons: lower burning claws & trailing spur plumes
 */
export interface PhoenixRigPose {
  torsoDx: number;
  torsoDy: number;
  torsoAngle: number;
  torsoScale?: number;
  headAngle: number;
  headDx?: number;
  headDy?: number;
  wingLAngle: number;
  wingLTipBend?: number;
  wingLDx?: number;
  wingLDy?: number;
  wingLScale?: number;
  wingRAngle: number;
  wingRTipBend?: number;
  wingRDx?: number;
  wingRDy?: number;
  wingRScale?: number;
  tailAngle: number;
  tailTipBend?: number;
  tailScale?: number;
  talonsAngle: number;
  talonsDx?: number;
  talonsDy?: number;
}

export interface PhoenixRigJoints {
  torso: RigPoint;
  neck: RigPoint;
  beakTip: RigPoint;
  wingLShoulder: RigPoint;
  wingLTip: RigPoint;
  wingRShoulder: RigPoint;
  wingRTip: RigPoint;
  tailRoot: RigPoint;
  tailTip: RigPoint;
  talonsRoot: RigPoint;
  talonsTip: RigPoint;
}

export const PHOENIX_GRID_ASPECT = MONO_WIDTH_RATIO / MONO_LINE_HEIGHT_RATIO;
const DEG_TO_RAD = Math.PI / 180;

/** Canonical joint pivots measured on the 65x102 parsed Phoenix source grid */
export const PHOENIX_CANONICAL_JOINTS = {
  torso: { c: 52, r: 33 },
  neck: { c: 52, r: 24 },
  beakTip: { c: 56, r: 12 },
  wingLShoulder: { c: 39, r: 29 },
  wingLTip: { c: 8, r: 18 },
  wingRShoulder: { c: 65, r: 29 },
  wingRTip: { c: 95, r: 20 },
  tailRoot: { c: 44, r: 41 },
  tailTip: { c: 28, r: 58 },
  talonsRoot: { c: 58, r: 41 },
  talonsTip: { c: 68, r: 55 },
} as const;

const PHOENIX_RENDER_ORDER: PhoenixPartId[] = [
  'tailPlumes',
  'wingL',
  'wingR',
  'talons',
  'torso',
  'head',
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Primary non-overlapping anatomical classifier for all 6 Phoenix body regions
 * on the canonical 65 rows x 102 cols source bounding box.
 */
export function classifyPhoenixAnatomy(r: number, c: number): PhoenixPartId {
  if (r <= 25 && c >= 40 && c <= 66) return 'head';
  if (r <= 39 && c < 40) return 'wingL';
  if (r <= 39 && c > 66) return 'wingR';
  if (r >= 41 && c <= 52) return 'tailPlumes';
  if (r >= 41 && c > 52) return 'talons';
  return 'torso';
}

/**
 * Region membership WITH smooth overlap collars at shoulders, neck, and tail root
 * so articulated wing beats & supernova folding never leave seam cracks.
 */
export function isCellInPhoenixPartMask(
  part: PhoenixPartId,
  r: number,
  c: number
): boolean {
  switch (part) {
    case 'head':
      return r <= 27 && c >= 39 && c <= 67;
    case 'wingL':
      return r <= 40 && c <= 42;
    case 'wingR':
      return r <= 40 && c >= 64;
    case 'tailPlumes':
      return r >= 39 && c <= 54;
    case 'talons':
      return r >= 39 && c >= 51;
    case 'torso':
      return r >= 23 && r <= 43 && c >= 36 && c <= 68;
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
  const vx = (c - pivotC) * PHOENIX_GRID_ASPECT * scaleX;
  const vy = (r - pivotR) * scaleY;
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  const rx = vx * cos - vy * sin;
  const ry = vx * sin + vy * cos;
  return {
    c: pivotC + rx / PHOENIX_GRID_ASPECT,
    r: pivotR + ry,
  };
}

interface PhoenixPartTransform {
  part: PhoenixPartId;
  pivotC: number;
  pivotR: number;
  worldPivotC: number;
  worldPivotR: number;
  angleRad: number;
  scaleX: number;
  scaleY: number;
  tipBendRad: number;
  bendAxis: 'none' | 'left' | 'right' | 'downLeft';
  srcMinC: number;
  srcMaxC: number;
  srcMinR: number;
  srcMaxR: number;
}

const PHOENIX_PART_BOUNDS: Record<
  PhoenixPartId,
  { minC: number; maxC: number; minR: number; maxR: number }
> = {
  head: { minC: 39, maxC: 67, minR: 0, maxR: 27 },
  wingL: { minC: 0, maxC: 42, minR: 4, maxR: 40 },
  wingR: { minC: 64, maxC: 101, minR: 4, maxR: 40 },
  torso: { minC: 36, maxC: 68, minR: 23, maxR: 43 },
  tailPlumes: { minC: 12, maxC: 54, minR: 39, maxR: 64 },
  talons: { minC: 51, maxC: 86, minR: 39, maxR: 64 },
};

export function solvePhoenixSkeleton(
  pose: PhoenixRigPose,
  marginLeft: number,
  marginTop: number,
  outCols: number,
  outRows: number
): {
  transforms: Record<PhoenixPartId, PhoenixPartTransform>;
  joints: PhoenixRigJoints;
  overlay: RigOverlay;
} {
  const torsoRad = pose.torsoAngle * DEG_TO_RAD;
  const torsoScale = pose.torsoScale ?? 1;
  const torsoWorldC = PHOENIX_CANONICAL_JOINTS.torso.c + marginLeft + pose.torsoDx;
  const torsoWorldR = PHOENIX_CANONICAL_JOINTS.torso.r + marginTop + pose.torsoDy;

  const childOfTorso = (srcPt: { c: number; r: number }) => {
    const rot = rotatePointIso(
      srcPt.c,
      srcPt.r,
      PHOENIX_CANONICAL_JOINTS.torso.c,
      PHOENIX_CANONICAL_JOINTS.torso.r,
      torsoRad,
      torsoScale,
      torsoScale
    );
    return {
      c: rot.c + marginLeft + pose.torsoDx,
      r: rot.r + marginTop + pose.torsoDy,
    };
  };

  const neckWorld = childOfTorso(PHOENIX_CANONICAL_JOINTS.neck);
  const headWorld = {
    c: neckWorld.c + (pose.headDx ?? 0),
    r: neckWorld.r + (pose.headDy ?? 0),
  };

  const wingLBase = childOfTorso(PHOENIX_CANONICAL_JOINTS.wingLShoulder);
  const wingLWorld = {
    c: wingLBase.c + (pose.wingLDx ?? 0),
    r: wingLBase.r + (pose.wingLDy ?? 0),
  };

  const wingRBase = childOfTorso(PHOENIX_CANONICAL_JOINTS.wingRShoulder);
  const wingRWorld = {
    c: wingRBase.c + (pose.wingRDx ?? 0),
    r: wingRBase.r + (pose.wingRDy ?? 0),
  };

  const tailWorld = childOfTorso(PHOENIX_CANONICAL_JOINTS.tailRoot);
  const talonsBase = childOfTorso(PHOENIX_CANONICAL_JOINTS.talonsRoot);
  const talonsWorld = {
    c: talonsBase.c + (pose.talonsDx ?? 0),
    r: talonsBase.r + (pose.talonsDy ?? 0),
  };

  const makeTr = (
    part: PhoenixPartId,
    pivot: { c: number; r: number },
    worldPivot: { c: number; r: number },
    angleDeg: number,
    scale = 1,
    tipBendDeg = 0,
    bendAxis: PhoenixPartTransform['bendAxis'] = 'none'
  ): PhoenixPartTransform => ({
    part,
    pivotC: pivot.c,
    pivotR: pivot.r,
    worldPivotC: worldPivot.c,
    worldPivotR: worldPivot.r,
    angleRad: angleDeg * DEG_TO_RAD,
    scaleX: scale,
    scaleY: scale,
    tipBendRad: tipBendDeg * DEG_TO_RAD,
    bendAxis,
    srcMinC: PHOENIX_PART_BOUNDS[part].minC,
    srcMaxC: PHOENIX_PART_BOUNDS[part].maxC,
    srcMinR: PHOENIX_PART_BOUNDS[part].minR,
    srcMaxR: PHOENIX_PART_BOUNDS[part].maxR,
  });

  const transforms: Record<PhoenixPartId, PhoenixPartTransform> = {
    torso: makeTr(
      'torso',
      PHOENIX_CANONICAL_JOINTS.torso,
      { c: torsoWorldC, r: torsoWorldR },
      pose.torsoAngle,
      torsoScale
    ),
    head: makeTr(
      'head',
      PHOENIX_CANONICAL_JOINTS.neck,
      headWorld,
      pose.torsoAngle * 0.65 + pose.headAngle,
      torsoScale
    ),
    wingL: makeTr(
      'wingL',
      PHOENIX_CANONICAL_JOINTS.wingLShoulder,
      wingLWorld,
      pose.torsoAngle * 0.55 + pose.wingLAngle,
      (pose.wingLScale ?? 1) * torsoScale,
      pose.wingLTipBend ?? 0,
      'left'
    ),
    wingR: makeTr(
      'wingR',
      PHOENIX_CANONICAL_JOINTS.wingRShoulder,
      wingRWorld,
      pose.torsoAngle * 0.55 + pose.wingRAngle,
      (pose.wingRScale ?? 1) * torsoScale,
      pose.wingRTipBend ?? 0,
      'right'
    ),
    tailPlumes: makeTr(
      'tailPlumes',
      PHOENIX_CANONICAL_JOINTS.tailRoot,
      tailWorld,
      pose.torsoAngle * 0.4 + pose.tailAngle,
      (pose.tailScale ?? 1) * torsoScale,
      pose.tailTipBend ?? 0,
      'downLeft'
    ),
    talons: makeTr(
      'talons',
      PHOENIX_CANONICAL_JOINTS.talonsRoot,
      talonsWorld,
      pose.torsoAngle * 0.5 + pose.talonsAngle,
      torsoScale
    ),
  };

  const endPoint = (
    tr: PhoenixPartTransform,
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

  const beakTip = endPoint(transforms.head, PHOENIX_CANONICAL_JOINTS.beakTip);
  const wingLTip = endPoint(transforms.wingL, PHOENIX_CANONICAL_JOINTS.wingLTip);
  const wingRTip = endPoint(transforms.wingR, PHOENIX_CANONICAL_JOINTS.wingRTip);
  const tailTip = endPoint(transforms.tailPlumes, PHOENIX_CANONICAL_JOINTS.tailTip);
  const talonsTip = endPoint(transforms.talons, PHOENIX_CANONICAL_JOINTS.talonsTip);

  const joints: PhoenixRigJoints = {
    torso: toNorm({ c: torsoWorldC, r: torsoWorldR }),
    neck: toNorm(headWorld),
    beakTip: toNorm(beakTip),
    wingLShoulder: toNorm(wingLWorld),
    wingLTip: toNorm(wingLTip),
    wingRShoulder: toNorm(wingRWorld),
    wingRTip: toNorm(wingRTip),
    tailRoot: toNorm(tailWorld),
    tailTip: toNorm(tailTip),
    talonsRoot: toNorm(talonsWorld),
    talonsTip: toNorm(talonsTip),
  };

  const overlay: RigOverlay = {
    bones: [
      { from: joints.torso, to: joints.neck, color: '#FFF0A8' },
      { from: joints.neck, to: joints.beakTip, color: '#FF832B' },
      { from: joints.torso, to: joints.wingLShoulder, color: '#F97316' },
      { from: joints.wingLShoulder, to: joints.wingLTip, color: '#FDE047' },
      { from: joints.torso, to: joints.wingRShoulder, color: '#F97316' },
      { from: joints.wingRShoulder, to: joints.wingRTip, color: '#FDE047' },
      { from: joints.torso, to: joints.tailRoot, color: '#EF4444' },
      { from: joints.tailRoot, to: joints.tailTip, color: '#FB923C' },
      { from: joints.torso, to: joints.talonsRoot, color: '#FCA5A5' },
      { from: joints.talonsRoot, to: joints.talonsTip, color: '#FEF08A' },
    ],
    nodes: [
      { p: joints.torso, color: '#FFFFFF', r: 4.5 },
      { p: joints.neck, color: '#FFF0A8', r: 3.5 },
      { p: joints.beakTip, color: '#FF832B', r: 4.5 },
      { p: joints.wingLShoulder, color: '#F97316', r: 3.5 },
      { p: joints.wingLTip, color: '#FDE047', r: 4.5 },
      { p: joints.wingRShoulder, color: '#F97316', r: 3.5 },
      { p: joints.wingRTip, color: '#FDE047', r: 4.5 },
      { p: joints.tailRoot, color: '#EF4444', r: 3.5 },
      { p: joints.tailTip, color: '#FB923C', r: 4 },
      { p: joints.talonsRoot, color: '#FCA5A5', r: 3.5 },
      { p: joints.talonsTip, color: '#FEF08A', r: 4 },
    ],
  };

  return { transforms, joints, overlay };
}

function rasterizePhoenixPartInverse(
  src: RebuiltFrame,
  tr: PhoenixPartTransform,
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
  const invScaleX = 1 / Math.max(0.22, tr.scaleX);
  const invScaleY = 1 / Math.max(0.22, tr.scaleY);

  for (let outR = rStart; outR <= rEnd; outR++) {
    const dy = outR - tr.worldPivotR;
    const rowOffset = outR * outCols;

    for (let outC = cStart; outC <= cEnd; outC++) {
      const outIdx = rowOffset + outC;
      if (onlyIfEmpty && shades[outIdx] > 0) continue;

      const dxIso = (outC - tr.worldPivotC) * PHOENIX_GRID_ASPECT;
      let lx = (dxIso * cosInv - dy * sinInv) * invScaleX;
      let ly = (dxIso * sinInv + dy * cosInv) * invScaleY;

      if (tr.bendAxis !== 'none' && tr.tipBendRad !== 0) {
        let distOut = 0;
        let elbowX = 0;
        let elbowY = 0;
        if (tr.bendAxis === 'left') {
          distOut = -lx - 6;
          elbowX = -6;
        } else if (tr.bendAxis === 'right') {
          distOut = lx - 6;
          elbowX = 6;
        } else if (tr.bendAxis === 'downLeft') {
          distOut = (-lx * 0.45 + ly * 0.85) - 5;
          elbowX = -2;
          elbowY = 4;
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

      const srcC = Math.round(tr.pivotC + lx / PHOENIX_GRID_ASPECT);
      const srcR = Math.round(tr.pivotR + ly);

      if (srcR < 0 || srcR >= baseRows || srcC < 0 || srcC >= baseCols) {
        continue;
      }

      if (!isCellInPhoenixPartMask(tr.part, srcR, srcC)) {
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

export function renderRiggedPhoenix(params: {
  src: RebuiltFrame;
  pose: PhoenixRigPose;
  prevPose?: PhoenixRigPose | null;
  limbTrailParts?: PhoenixPartId[];
  flashBoost: number;
  marginLeft: number;
  marginTop: number;
  outRows: number;
  outCols: number;
  flipX: boolean;
}): {
  chars: string[];
  shades: Float32Array;
  joints: PhoenixRigJoints;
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
    const midPose: PhoenixRigPose = {
      torsoDx: mid(prevPose.torsoDx, pose.torsoDx),
      torsoDy: mid(prevPose.torsoDy, pose.torsoDy),
      torsoAngle: mid(prevPose.torsoAngle, pose.torsoAngle),
      torsoScale: mid(prevPose.torsoScale, pose.torsoScale, 1),
      headAngle: mid(prevPose.headAngle, pose.headAngle),
      wingLAngle: mid(prevPose.wingLAngle, pose.wingLAngle),
      wingLTipBend: mid(prevPose.wingLTipBend, pose.wingLTipBend),
      wingRAngle: mid(prevPose.wingRAngle, pose.wingRAngle),
      wingRTipBend: mid(prevPose.wingRTipBend, pose.wingRTipBend),
      tailAngle: mid(prevPose.tailAngle, pose.tailAngle),
      talonsAngle: mid(prevPose.talonsAngle, pose.talonsAngle),
    };
    const { transforms: trailTr } = solvePhoenixSkeleton(
      midPose,
      marginLeft,
      marginTop,
      outCols,
      outRows
    );
    for (const part of limbTrailParts) {
      rasterizePhoenixPartInverse(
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

  const { transforms, joints, overlay } = solvePhoenixSkeleton(
    pose,
    marginLeft,
    marginTop,
    outCols,
    outRows
  );

  for (const part of PHOENIX_RENDER_ORDER) {
    rasterizePhoenixPartInverse(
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
