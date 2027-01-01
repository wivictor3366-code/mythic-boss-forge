import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';

export interface DeepCurrentPose {
  /** 0..1 normalized animation progress */
  phase: number;
  /** Serpentine swim wave phase (radians) */
  swimPhase: number;
  /** Undulation amplitude multiplier (1.0 normal swim, 1.55 whip coil, 0.55 sleek rush) */
  swimAmp: number;
  /** Horizontal lunge/recoil offset (-0.14 coil back .. +0.16 thrust forward) */
  bodyThrust: number;
  /** Vertical body heave/arch */
  bodyLift: number;
  /** Head & neck pitch angle (radians, negative = rear skyward for roar, positive = dive/bite) */
  headPitch: number;
  /** Hinged lower jaw opening (0.08 resting .. 1.05 massive abyssal roar) */
  jawOpen: number;
  /** Incandescent cyan gullet & gill furnace glow (0..1) */
  gulletGlow: number;
  /** Triple angler lure bulb flare intensity (0..1) */
  lureFlare: number;
  /** Dorsal fin sail sweep (-0.45 tucked .. +0.48 flared wide) */
  finFlare: number;
  /** Delayed-gratification fin & tail ribbon inertia lag (-1.2 coiled back .. +1.3 snapping follow-through) */
  finLag: number;
  /** Pectoral wing rowing angle (radians) */
  pecRot: number;
  /** Tail fluke whip extra angle (radians) */
  tailWhip: number;
  /** Full-spine curvisive C-hook / S-whiplash curvature (-1.45 high dorsal C-coil .. +1.45 opposite ventral C-snap) */
  whipCurve: number;
  /** Lateral photophore wave phase (radians) */
  photoPhase: number;
  /** Micro-shudder during anticipated glint hold & roar (0..1) */
  tremble: number;
  /** ASCII slipstream & turn-wake water streaks intensity (0..1) */
  rushWake: number;
  /** ASCII sonar wave rings radiating from mouth during roar (0..1) */
  roarWaves: number;
  /** ASCII hydro-cleave tail slash & splash plume during tail whip (0..1) */
  tailSlash: number;
  /** ASCII maw suction/barrage plasma swirl intensity (0..1) */
  barrageSwirl: number;
}

export interface CompactDeepCurrentFrame {
  w: number;
  h: number;
  /** Compact rows: [rowIndex, Array<[startCol, chars, paletteCodeHexStr]>] */
  r: Array<[number, Array<[number, string, string]>]>;
  /** Exact normalized mouth/gullet spawn origin [nx, ny] in [0..1] */
  mouth: [number, number];
  /** Exact normalized primary angler lure tip [nx, ny] */
  lure: [number, number];
  /** Exact normalized gill-vent origin [nx, ny] */
  gills: [number, number];
  /** Exact normalized tail fluke tip [nx, ny] */
  tailTip: [number, number];
  /** 5 exact articulated spine body spawn nodes [nx, ny] */
  bodyNodes: Array<[number, number]>;
}

export interface DeepCurrentRenderedGrid {
  cols: number;
  rows: number;
  lines: string[];
  paletteCodes: Uint8Array;
  mouth: [number, number];
  lure: [number, number];
  gills: [number, number];
  tailTip: [number, number];
  bodyNodes: Array<[number, number]>;
  nonSpaceCount: number;
}

export interface DeepCurrentBanks {
  idle: CompactDeepCurrentFrame[];
  tailwhip: CompactDeepCurrentFrame[];
  roar: CompactDeepCurrentFrame[];
  sweep: CompactDeepCurrentFrame[];
  barrage: CompactDeepCurrentFrame[];
}

export const DEEP_CURRENT_COLS = 192;
export const DEEP_CURRENT_ROWS = 74;

/**
 * 16-ink Abyssal Bioluminescent Palette for Deep Current — Limnic Leviathan:
 * 0..4  : Deep-Trench Armored Carapace & Overlapping Scales (midnight indigo -> cerulean -> hydro-silver rim)
 * 5..7  : Ribbed Abyssal Underbelly & Bleached Bone Horns
 * 8..10 : Translucent Veined Dorsal/Pectoral/Tail Fin Membranes
 * 11..13: Incandescent Bioluminescence (Angler Lures, Gill Slits, Lateral Photophores, Gullet Furnace & Eyes)
 * 14..15: Curved Razor Fangs & Blinding White-Cyan Glint Core
 */
export const DEEP_CURRENT_INKS: readonly string[] = [
  '#1A3B61', // 0: deep abyssal trench scale shadow
  '#285B8E', // 1: pelagic slate-indigo carapace
  '#3A84B8', // 2: armored cerulean scale midtone
  '#63B5E0', // 3: oceanic steel-cyan scale highlight
  '#A8E4FF', // 4: hydro-silver carapace rim highlight
  '#356E87', // 5: abyssal underbelly shadow rib
  '#76B5CE', // 6: pale pearl-blue belly plate
  '#D6F0FA', // 7: bleached abyssal horn & spine bone
  '#1E5C8E', // 8: deep sapphire translucent fin web
  '#2DB4CC', // 9: luminous pelagic teal fin membrane
  '#6DF5EA', // 10: glowing aqua fin ray & membrane edge
  '#00E5C3', // 11: electric seafoam gill & photophore glow
  '#00FFEE', // 12: blazing abyssal cyan bioluminescence
  '#A8FFFF', // 13: radiant ice-aqua lantern & eye aura
  '#E8FAFF', // 14: razor abyssal fang ivory-ice
  '#FFFFFF', // 15: blinding white-cyan glint / lure core
] as const;

const FILL_RAMP = [
  '.', ':', '-', '~', '=', '+', '*', 'o', 'c', 's', 'z', 'x',
  'L', 'C', 'V', 'Y', 'A', 'U', 'O', '0', 'K', 'R', 'X', 'H',
  'N', '%', '$', '8', 'B', 'Q', 'W', 'M', '&', '#', '@',
] as const;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sdCircle(px: number, py: number, cx: number, cy: number, r: number): number {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdEllipse(px: number, py: number, rx: number, ry: number): number {
  const nx = px / rx;
  const ny = py / ry;
  return (Math.hypot(nx, ny) - 1) * Math.min(rx, ry);
}

function sdCapsule(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r0: number,
  r1: number = r0
): { d: number; t: number; side: number } {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const dot = bax * bax + bay * bay;
  const t = dot > 1e-8 ? clamp((pax * bax + pay * bay) / dot, 0, 1) : 0;
  const dx = pax - bax * t;
  const dy = pay - bay * t;
  const len = Math.sqrt(dot) || 1;
  // Signed perpendicular distance (positive below segment when going left->right)
  const side = (pax * (-bay) + pay * bax) / len;
  const r = r0 + (r1 - r0) * t;
  return { d: Math.hypot(dx, dy) - r, t, side };
}

function pickDirectionalContour(nx: number, ny: number, strong: boolean): string {
  // Tangent angle perpendicular to gradient normal (nx, ny)
  const ang = Math.atan2(ny, nx);
  const tan = (((ang + Math.PI * 0.5) % Math.PI) + Math.PI) % Math.PI;
  if (tan < 0.26 || tan > Math.PI - 0.26) return strong ? '=' : '-';
  if (tan < 0.62) return strong ? '/' : '~';
  if (tan < 1.18) return '/';
  if (tan < 1.96) return '|';
  if (tan < 2.52) return '\\';
  return strong ? '\\' : '~';
}

function pickDensityChar(shade: number): string {
  const idx = Math.round(clamp(shade, 0, 1) * (FILL_RAMP.length - 1));
  return FILL_RAMP[idx];
}

interface SpineNode {
  x: number;
  y: number;
  r: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  s: number;
}

interface RigSkeleton {
  headX: number;
  headY: number;
  cosH: number;
  sinH: number;
  jawPivotX: number;
  jawPivotY: number;
  cosJ: number;
  sinJ: number;
  spine: SpineNode[];
  lures: Array<{
    bx: number; by: number;
    mx: number; my: number;
    tx: number; ty: number;
    br: number;
  }>;
  dorsalRays: Array<{
    bx: number; by: number;
    mx: number; my: number;
    tx: number; ty: number;
  }>;
  analRays: Array<{
    bx: number; by: number;
    mx: number; my: number;
    tx: number; ty: number;
  }>;
  pecPivotX: number;
  pecPivotY: number;
  cosP: number;
  sinP: number;
  pecTipLag: number;
  tailBaseX: number;
  tailBaseY: number;
  cosT: number;
  sinT: number;
  tailTipLag: number;
  mouthLocal: [number, number];
  lureLocal: [number, number];
  gillsLocal: [number, number];
  tailTipLocal: [number, number];
  bodyNodesLocal: Array<[number, number]>;
}

function buildSkeleton(pose: DeepCurrentPose): RigSkeleton {
  const swim = pose.swimPhase;
  const amp = pose.swimAmp;
  const curve = pose.whipCurve;
  const jittX = pose.tremble > 0.01 ? Math.sin(pose.phase * Math.PI * 18) * 0.009 * pose.tremble : 0;
  const jittY = pose.tremble > 0.01 ? Math.cos(pose.phase * Math.PI * 14) * 0.008 * pose.tremble : 0;

  // Center-of-mass compensation keeps deep C-hook / S-whiplash coils balanced around canvas center
  // so full-body rotation pivots cleanly around the Leviathan with ZERO border cropping!
  const centerCompX = Math.abs(curve) * 0.14;
  const centerCompY = -curve * 0.25;

  // Head anchored near left-center facing LEFT (-X) like the original Deep Current Leviathan!
  const headX = -0.50 - pose.bodyThrust + centerCompX + jittX;
  const headY = -0.02 + Math.sin(swim) * 0.055 * amp + pose.bodyLift + centerCompY + jittY;

  // Head subtly counter-curls into the spine C-hook for true dragon-eel whiplash geometry!
  const effHeadPitch = pose.headPitch - curve * 0.22;
  const cosH = Math.cos(effHeadPitch);
  const sinH = Math.sin(effHeadPitch);

  // Build 11 arc-length curvilinear spine nodes so the entire Leviathan bends 2x more curvisively
  // into dramatic C-hook coils and opposite-C physical whiplash arcs without stretching!
  const rawPts: Array<{ x: number; y: number; r: number }> = [];
  const segCount = 11;
  const bodyLen = 1.15;
  const stretch = 1.0 + pose.bodyThrust * 0.22;
  const ds = (bodyLen * stretch) / (segCount - 1);

  let cx = headX + 0.13 * cosH;
  let cy = headY + 0.13 * sinH;
  for (let i = 0; i < segCount; i++) {
    const u = i / (segCount - 1);
    const r =
      0.168 * (1 - 0.72 * Math.pow(u, 1.15)) +
      Math.sin(Math.min(1, u * 1.45) * Math.PI) * 0.038;
    rawPts.push({ x: cx, y: cy, r });

    if (i < segCount - 1) {
      const uMid = (i + 0.5) / (segCount - 1);
      // Deep curvilinear C-hook bend + amplified traveling S-wave whip!
      const cBend = curve * Math.pow(uMid, 1.08) * 1.18;
      const sWave = Math.cos(swim - uMid * 4.8) * (0.14 + Math.pow(uMid, 1.12) * 0.34) * amp;
      const archBias = Math.cos(uMid * Math.PI) * (-pose.bodyThrust * 0.32 + pose.bodyLift * 0.45);
      const theta = cBend + sWave + archBias;
      cx += Math.cos(theta) * ds;
      cy += Math.sin(theta) * ds;
    }
  }

  const spine: SpineNode[] = [];
  let accumS = 0;
  for (let i = 0; i < segCount; i++) {
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(segCount - 1, i + 1)];
    if (i > 0) accumS += Math.hypot(rawPts[i].x - prev.x, rawPts[i].y - prev.y);
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    const tx = dx / d;
    const ty = dy / d;
    // True dorsal-up normal (ty, -tx) points upward (-Y) when moving left->right (+X)
    spine.push({
      x: rawPts[i].x,
      y: rawPts[i].y,
      r: rawPts[i].r,
      tx,
      ty,
      nx: ty,
      ny: -tx,
      s: accumS,
    });
  }

  // Transform head-local offset into world coords
  const hPt = (lx: number, ly: number): [number, number] => [
    headX + lx * cosH - ly * sinH,
    headY + lx * sinH + ly * cosH,
  ];

  // Articulated lower jaw hinge behind mouth corner
  const [jawPivotX, jawPivotY] = hPt(0.06, 0.055);
  const jawAngle = effHeadPitch - 0.08 - pose.jawOpen;
  const cosJ = Math.cos(jawAngle);
  const sinJ = Math.sin(jawAngle);

  // Triple sweeping bioluminescent angler lures arching gracefully over the snout!
  const lureLag = Math.sin(swim * 1.25 - 0.4) * 0.032 * amp + pose.finLag * 0.025;
  const lureFlareScale = 1.0 + pose.lureFlare * 0.24;
  const lures = [
    (() => {
      const [bx, by] = hPt(-0.05, -0.11);
      const [mx, my] = hPt(-0.22, -0.32 + lureLag * 0.6);
      const [tx, ty] = hPt(-0.42 + Math.cos(swim * 1.3) * 0.025, -0.22 + lureLag);
      return { bx, by, mx, my, tx, ty, br: 0.028 * lureFlareScale };
    })(),
    (() => {
      const [bx, by] = hPt(0.02, -0.125);
      const [mx, my] = hPt(-0.10, -0.34 - lureLag * 0.5);
      const [tx, ty] = hPt(-0.27 + Math.sin(swim * 1.4) * 0.02, -0.32 + lureLag * 0.8);
      return { bx, by, mx, my, tx, ty, br: 0.021 * lureFlareScale };
    })(),
    (() => {
      const [bx, by] = hPt(0.09, -0.12);
      const [mx, my] = hPt(0.03, -0.30 + lureLag * 0.4);
      const [tx, ty] = hPt(-0.11 + Math.cos(swim * 1.5) * 0.018, -0.35 - lureLag * 0.6);
      return { bx, by, mx, my, tx, ty, br: 0.017 * lureFlareScale };
    })(),
  ];

  // 9 sweeping ribbon-crest dorsal fin rays fanning along the curved spine normal with delayed inertia lag!
  const dorsalRays: RigSkeleton['dorsalRays'] = [];
  for (let i = 0; i < 9; i++) {
    const sn = spine[i];
    const arch = Math.sin(((i + 0.6) / 9.4) * Math.PI);
    const hBase = (0.13 + arch * 0.20) * (1.0 + pose.finFlare * 0.30);
    const midLag = Math.sin(swim - i * 0.62 - pose.finLag * 0.6) * 0.042 * amp + pose.finLag * 0.025;
    const tipLag = Math.sin(swim - i * 0.88 - pose.finLag * 1.25) * 0.078 * amp + pose.finLag * 0.055;
    const sweepBack = 0.16 - pose.finFlare * 0.14 + pose.finLag * 0.05;
    const bx = sn.x + sn.nx * (sn.r * 0.78);
    const by = sn.y + sn.ny * (sn.r * 0.78);
    const mx = bx + sn.tx * (sweepBack * 0.48 + midLag * 0.65) + sn.nx * (hBase * 0.56 - midLag * 0.28);
    const my = by + sn.ty * (sweepBack * 0.48 + midLag * 0.65) + sn.ny * (hBase * 0.56 - midLag * 0.28);
    const tx = bx + sn.tx * (sweepBack * 1.15 + tipLag) + sn.nx * (hBase - tipLag * 0.36);
    const ty = by + sn.ty * (sweepBack * 1.15 + tipLag) + sn.ny * (hBase - tipLag * 0.36);
    dorsalRays.push({ bx, by, mx, my, tx, ty });
  }

  // 4-ray undulating ventral/anal ribbon sail aligned to curved rear spine segments 5..8!
  const analRays: RigSkeleton['analRays'] = [];
  for (let i = 0; i < 4; i++) {
    const sn = spine[5 + i];
    const hAnal = (0.145 - i * 0.020) * (1.0 + pose.finFlare * 0.22);
    const aLag = Math.sin(swim - (i + 5) * 0.82 - pose.finLag * 1.2) * 0.052 * amp + pose.finLag * 0.035;
    const bx = sn.x - sn.nx * (sn.r * 0.72);
    const by = sn.y - sn.ny * (sn.r * 0.72);
    const mx = bx + sn.tx * (0.08 + aLag * 0.55) - sn.nx * (hAnal * 0.56);
    const my = by + sn.ty * (0.08 + aLag * 0.55) - sn.ny * (hAnal * 0.56);
    const tx = bx + sn.tx * (0.18 + aLag) - sn.nx * (hAnal + aLag * 0.22);
    const ty = by + sn.ty * (0.18 + aLag) - sn.ny * (hAnal + aLag * 0.22);
    analRays.push({ bx, by, mx, my, tx, ty });
  }

  // Sweeping 5-ray Manta/Oarfish Pectoral Wing-Fin anchored below gill collar along curved torso
  const pecPivotX = spine[1].x - spine[1].nx * (spine[1].r * 0.62) - spine[1].tx * 0.03;
  const pecPivotY = spine[1].y - spine[1].ny * (spine[1].r * 0.62) - spine[1].ty * 0.03;
  const pecAngle = -0.32 + Math.atan2(spine[1].ty, spine[1].tx) * 0.65 + pose.pecRot;
  const cosP = Math.cos(pecAngle);
  const sinP = Math.sin(pecAngle);
  const pecTipLag = Math.sin(swim - 1.35 - pose.finLag * 1.15) * 0.062 * amp + pose.finLag * 0.052;

  // Giant curved twin-scythe abyssal tail fluke with 2x curvisive whiplash snap & heavy ribbon lag!
  const tailSeg = spine[spine.length - 1];
  const tailAngle =
    Math.atan2(tailSeg.ty, tailSeg.tx) +
    Math.sin(swim - 4.4) * 0.30 * amp +
    pose.tailWhip;
  const cosT = Math.cos(tailAngle);
  const sinT = Math.sin(tailAngle);
  const tailTipLag = Math.sin(swim - 5.2 - pose.finLag * 1.35) * 0.095 * amp + pose.finLag * 0.125;

  // Exact anatomical projectile spawn anchors!
  const [mouthX, mouthY] = hPt(-0.18, 0.055 + pose.jawOpen * 0.09);
  const gillsX = spine[0].x + spine[0].tx * 0.04;
  const gillsY = spine[0].y + spine[0].ty * 0.04;
  const tailTipX = tailSeg.x + 0.39 * cosT - tailTipLag * 0.52 * sinT;
  const tailTipY = tailSeg.y + 0.39 * sinT + tailTipLag * 0.52 * cosT;

  const bodyNodesLocal: Array<[number, number]> = [
    [spine[1].x, spine[1].y],
    [spine[3].x, spine[3].y],
    [spine[5].x, spine[5].y],
    [spine[7].x, spine[7].y],
    [spine[9].x, spine[9].y],
  ];

  return {
    headX,
    headY,
    cosH,
    sinH,
    jawPivotX,
    jawPivotY,
    cosJ,
    sinJ,
    spine,
    lures,
    dorsalRays,
    analRays,
    pecPivotX,
    pecPivotY,
    cosP,
    sinP,
    pecTipLag,
    tailBaseX: tailSeg.x,
    tailBaseY: tailSeg.y,
    cosT,
    sinT,
    tailTipLag,
    mouthLocal: [mouthX, mouthY],
    lureLocal: [lures[0].tx, lures[0].ty],
    gillsLocal: [gillsX, gillsY],
    tailTipLocal: [tailTipX, tailTipY],
    bodyNodesLocal,
  };
}

/**
 * Maps creature local coordinates into grid (col, row) with generous uncropped
 * safety margin on all 4 edges even during extreme 2x curvisive C-hook whiplash coils.
 */
const WORLD_CENTER_X = 0.08;
const WORLD_CENTER_Y = -0.02;
const WORLD_SPAN_X = 2.52; // horizontal span inside grid
const WORLD_SPAN_Y = 1.66; // vertical span balanced for 2x curvisive whiplash arcs & crisp ASCII detail density

function worldToNorm(wx: number, wy: number): [number, number] {
  const nx = clamp(0.5 + (wx - WORLD_CENTER_X) / WORLD_SPAN_X, 0.04, 0.96);
  const ny = clamp(0.5 + (wy - WORLD_CENTER_Y) / WORLD_SPAN_Y, 0.06, 0.94);
  return [Number(nx.toFixed(4)), Number(ny.toFixed(4))];
}

/**
 * Evaluates a single frame of Deep Current — Limnic Leviathan into a super-detailed
 * 192×74 pure-ASCII sculpted grid with 16 calibrated abyssal bioluminescent inks.
 */
export function renderRiggedDeepCurrentFrame(pose: DeepCurrentPose): DeepCurrentRenderedGrid {
  const cols = DEEP_CURRENT_COLS;
  const rows = DEEP_CURRENT_ROWS;
  const sk = buildSkeleton(pose);

  const charGrid: string[] = new Array(cols * rows).fill(' ');
  const paletteCodes = new Uint8Array(cols * rows).fill(255);
  let nonSpaceCount = 0;

  // Precompute upper-snout angle
  const cosSn = Math.cos(0.10);
  const sinSn = Math.sin(0.10);

  // 4 Compound abyssal eyes in head-local coordinates
  const eyes = [
    { x: -0.065, y: -0.042, rx: 0.036, ry: 0.017, main: true },
    { x: 0.005, y: -0.072, rx: 0.018, ry: 0.010, main: false },
    { x: 0.055, y: -0.032, rx: 0.015, ry: 0.009, main: false },
    { x: -0.135, y: -0.012, rx: 0.013, ry: 0.008, main: false },
  ];

  // Safe inner border (cols 2..cols-3, rows 2..rows-3) guarantees ZERO border cropping
  const colMin = 2;
  const colMax = cols - 3;
  const rowMin = 2;
  const rowMax = rows - 3;

  // Key directional light vector (top-left)
  const lx = -0.58;
  const ly = -0.72;
  const lz = 0.38;

  for (let r = rowMin; r <= rowMax; r++) {
    const ny = (r + 0.5) / rows;
    const py = WORLD_CENTER_Y + (ny - 0.5) * WORLD_SPAN_Y;

    for (let c = colMin; c <= colMax; c++) {
      const nx = (c + 0.5) / cols;
      const px = WORLD_CENTER_X + (nx - 0.5) * WORLD_SPAN_X;

      // Head-local coordinates
      const hdx = px - sk.headX;
      const hdy = py - sk.headY;
      const hlx = hdx * sk.cosH + hdy * sk.sinH;
      const hly = -hdx * sk.sinH + hdy * sk.cosH;

      // Lower-jaw-local coordinates
      const jdx = px - sk.jawPivotX;
      const jdy = py - sk.jawPivotY;
      const jlx = jdx * sk.cosJ + jdy * sk.sinJ;
      const jly = -jdx * sk.sinJ + jdy * sk.cosJ;

      // 1. Evaluate 10-segment undulating serpentine body SDF + nearest spine coords (u, v, rad)
      let bodyDist = 10.0;
      let bestU = 0;
      let bestV = 0;
      let bestRad = 0.14;
      let bestNx = 0;
      let bestNy = -1;
      let dorsalPlates = 10.0;

      // Neck bridge from cranium to spine[0]
      const neckCap = sdCapsule(px, py, sk.headX + 0.02, sk.headY, sk.spine[0].x, sk.spine[0].y, 0.155, sk.spine[0].r);
      if (neckCap.d < bodyDist) {
        bodyDist = neckCap.d;
        bestU = -0.05 * (1 - neckCap.t);
        bestV = neckCap.side;
        bestRad = 0.155 + (sk.spine[0].r - 0.155) * neckCap.t;
        bestNx = 0;
        bestNy = neckCap.side >= 0 ? 1 : -1;
      }

      for (let i = 0; i < sk.spine.length - 1; i++) {
        const s0 = sk.spine[i];
        const s1 = sk.spine[i + 1];
        const cap = sdCapsule(px, py, s0.x, s0.y, s1.x, s1.y, s0.r, s1.r);
        if (cap.d < bodyDist) {
          bodyDist = smin(bodyDist, cap.d, 0.05);
          const uFrac = (i + cap.t) / (sk.spine.length - 1);
          bestU = uFrac;
          bestV = cap.side;
          bestRad = s0.r + (s1.r - s0.r) * cap.t;
          const sign = cap.side >= 0 ? -1 : 1;
          bestNx = (s0.nx + (s1.nx - s0.nx) * cap.t) * sign;
          bestNy = (s0.ny + (s1.ny - s0.ny) * cap.t) * sign;
        }
        // Overlapping armored dorsal osteoderm scute spikes aligned to curved spine normal & tangent
        if (i < sk.spine.length - 2) {
          const sx = s0.x + s0.nx * (s0.r * 0.86);
          const sy = s0.y + s0.ny * (s0.r * 0.86);
          const scute = sdCapsule(
            px,
            py,
            sx - s0.tx * 0.03 - s0.nx * 0.02,
            sy - s0.ty * 0.03 - s0.ny * 0.02,
            sx + s0.tx * 0.085 + s0.nx * 0.048,
            sy + s0.ty * 0.085 + s0.ny * 0.048,
            0.024 * (1 - i * 0.065),
            0.006
          ).d;
          if (scute < dorsalPlates) dorsalPlates = scute;
        }
      }

      // 2. Cranium, Brow Crest, Triple Swept Abyssal Horns & Upper Snout
      let cranium = sdEllipse(hlx, hly, 0.175, 0.132);
      const browCrest = sdCapsule(hlx, hly, -0.14, -0.095, 0.13, -0.16, 0.036, 0.024).d;
      cranium = smin(cranium, browCrest, 0.035);
      const cheekRidge = sdCapsule(hlx, hly, -0.09, 0.02, 0.12, 0.055, 0.026, 0.02).d;
      cranium = smin(cranium, cheekRidge, 0.03);

      const snx = (hlx + 0.12) * cosSn - (hly - 0.022) * sinSn;
      const sny = (hlx + 0.12) * sinSn + (hly - 0.022) * cosSn;
      const upperJaw = sdEllipse(snx, sny, 0.205, 0.062);
      const noseSpur = sdCapsule(hlx, hly, -0.27, -0.02, -0.335, -0.052, 0.014, 0.004).d;
      const baseHead = smin(smin(cranium, upperJaw, 0.035), noseSpur, 0.02);

      // Triple swept-back serrated abyssal horns
      const horn1 = sdCapsule(hlx, hly, 0.04, -0.12, 0.34, -0.30, 0.028, 0.005).d;
      const horn2 = sdCapsule(hlx, hly, 0.09, -0.065, 0.31, -0.175, 0.021, 0.004).d;
      const horn3 = sdCapsule(hlx, hly, 0.08, -0.01, 0.23, -0.06, 0.015, 0.004).d;
      const hornDist = Math.min(horn1, horn2, horn3);

      // 3. Hinged Lower Jaw, Chin Spur & Flowing Abyssal Barbel
      let lowerJaw = sdEllipse(jlx + 0.145, jly - 0.006, 0.218, 0.064);
      const chinSpur = sdCapsule(jlx, jly, -0.14, 0.035, -0.275, 0.125, 0.018, 0.004).d;
      const barbelSway = Math.sin(pose.swimPhase * 1.1) * 0.028;
      const barbel1 = sdCapsule(jlx, jly, -0.06, 0.055, -0.16, 0.175 + barbelSway, 0.010, 0.005).d;
      const barbel2 = sdCapsule(jlx, jly, -0.16, 0.175 + barbelSway, -0.08, 0.245 + barbelSway * 1.4, 0.005, 0.003).d;
      lowerJaw = smin(lowerJaw, Math.min(chinSpur, barbel1, barbel2), 0.022);

      // 4. Incandescent Abyssal Gullet Cavity inside open jaws
      const gullet =
        pose.jawOpen > 0.10
          ? sdEllipse(hlx + 0.045, hly - (0.068 + pose.jawOpen * 0.052), 0.135, 0.048 + pose.jawOpen * 0.068)
          : 10.0;

      // 5. 18 Curved Razor Fangs (9 upper + 9 lower)
      let teethDist = 10.0;
      if (hlx < 0.08 && hlx > -0.38 && hly > -0.08 && hly < 0.36) {
        for (let i = 0; i < 9; i++) {
          const tx = -0.015 - i * 0.032;
          const ty = 0.036;
          const fangLen = 0.034 + (i % 3 === 0 ? 0.032 : i % 2 === 0 ? 0.020 : 0.012);
          const dT = sdCapsule(hlx, hly, tx, ty, tx - 0.014, ty + fangLen, 0.0075, 0.0025).d;
          if (dT < teethDist) teethDist = dT;
        }
        for (let i = 0; i < 9; i++) {
          const tx = -0.025 - i * 0.031;
          const ty = -0.008;
          const fangLen = 0.038 + (i % 3 === 1 ? 0.034 : i % 2 === 0 ? 0.022 : 0.013);
          const dT = sdCapsule(jlx, jly, tx, ty, tx - 0.015, ty - fangLen, 0.008, 0.0025).d;
          if (dT < teethDist) teethDist = dT;
        }
      }

      // 6. 4 Bioluminescent Compound Eyes
      let eyeDist = 10.0;
      let isMainEye = false;
      let eyeLocalX = 0;
      let eyeLocalY = 0;
      for (let ei = 0; ei < eyes.length; ei++) {
        const ep = eyes[ei];
        const ed = sdEllipse(hlx - ep.x, hly - ep.y, ep.rx, ep.ry);
        if (ed < eyeDist) {
          eyeDist = ed;
          isMainEye = ep.main;
          eyeLocalX = (hlx - ep.x) / ep.rx;
          eyeLocalY = (hly - ep.y) / ep.ry;
        }
      }

      // 7. Triple Sweeping Angler Lure Stalks & Radiant Lantern Bulbs
      let lureStalkDist = 10.0;
      let lureBulbDist = 10.0;
      let lureBulbR = 0.038;
      for (let li = 0; li < sk.lures.length; li++) {
        const L = sk.lures[li];
        const s1 = sdCapsule(px, py, L.bx, L.by, L.mx, L.my, li === 0 ? 0.010 : 0.007, li === 0 ? 0.007 : 0.005).d;
        const s2 = sdCapsule(px, py, L.mx, L.my, L.tx, L.ty, li === 0 ? 0.007 : 0.005, 0.005).d;
        lureStalkDist = Math.min(lureStalkDist, s1, s2);
        const bd = sdCircle(px, py, L.tx, L.ty, L.br);
        if (bd < lureBulbDist) {
          lureBulbDist = bd;
          lureBulbR = L.br;
        }
      }

      // 8. Majestic 9-Ray Veined Dorsal Ribbon Sail + Scalloped Inter-Ray Webbing + Luminous Tip Pearls
      let finRayDist = 10.0;
      let finWebDist = 10.0;
      let finTipPearlDist = 10.0;
      for (let i = 0; i < sk.dorsalRays.length; i++) {
        const dr = sk.dorsalRays[i];
        const r1 = sdCapsule(px, py, dr.bx, dr.by, dr.mx, dr.my, 0.010, 0.0075).d;
        const r2 = sdCapsule(px, py, dr.mx, dr.my, dr.tx, dr.ty, 0.0075, 0.003).d;
        finRayDist = Math.min(finRayDist, r1, r2);
        const w1 = sdCapsule(px, py, dr.bx, dr.by, dr.mx + 0.025, dr.my + 0.02, 0.044, 0.032).d;
        const w2 = sdCapsule(px, py, dr.mx, dr.my, dr.tx + 0.02, dr.ty + 0.032, 0.030, 0.014).d;
        finWebDist = smin(finWebDist, Math.min(w1, w2), 0.042);
        const pearl = sdCircle(px, py, dr.tx, dr.ty, 0.011);
        if (pearl < finTipPearlDist) finTipPearlDist = pearl;
        // Scalloped silk bridge between adjacent dorsal rays
        if (i + 1 < sk.dorsalRays.length) {
          const nxt = sk.dorsalRays[i + 1];
          const midBridge = sdCapsule(
            px,
            py,
            (dr.mx + dr.tx) * 0.5,
            (dr.my + dr.ty) * 0.5 + 0.015,
            (nxt.mx + nxt.tx) * 0.5,
            (nxt.my + nxt.ty) * 0.5 + 0.015,
            0.026,
            0.024
          ).d;
          finWebDist = smin(finWebDist, midBridge, 0.035);
        }
      }

      // 9. Sweeping 5-Ray Manta/Oarfish Pectoral Wing-Fin (Curved Leading Spine + Delayed Silk Ribbon Trails)
      const pdx = px - sk.pecPivotX;
      const pdy = py - sk.pecPivotY;
      const plx = pdx * sk.cosP - pdy * sk.sinP;
      const ply = pdx * sk.sinP + pdy * sk.cosP;
      const pLag = sk.pecTipLag;
      const pecLead1 = sdCapsule(plx, ply, -0.04, -0.015, 0.16, -0.055 + pLag * 0.3, 0.015, 0.010).d;
      const pecLead2 = sdCapsule(plx, ply, 0.16, -0.055 + pLag * 0.3, 0.39, -0.025 + pLag, 0.010, 0.003).d;
      const pecRay2 = sdCapsule(plx, ply, -0.02, 0.005, 0.33, 0.025 + pLag * 0.85, 0.0085, 0.003).d;
      const pecRay3 = sdCapsule(plx, ply, 0.0, 0.022, 0.27, 0.082 + pLag * 0.65, 0.0075, 0.003).d;
      const pecRay4 = sdCapsule(plx, ply, 0.01, 0.035, 0.20, 0.125 + pLag * 0.45, 0.0065, 0.0025).d;
      const pecWeb1 = sdEllipse(plx - 0.14, ply - 0.015 - pLag * 0.35, 0.235, 0.095);
      const pecWeb2 = sdCapsule(plx, ply, 0.10, -0.03, 0.36, -0.01 + pLag, 0.052, 0.012).d;
      finRayDist = Math.min(finRayDist, pecLead1, pecLead2, pecRay2, pecRay3, pecRay4);
      finWebDist = smin(finWebDist, Math.min(pecWeb1, pecWeb2), 0.035);
      finTipPearlDist = Math.min(
        finTipPearlDist,
        sdCircle(plx, ply, 0.39, -0.025 + pLag, 0.012),
        sdCircle(plx, ply, 0.33, 0.025 + pLag * 0.85, 0.009)
      );

      // 9b. Undulating 4-Ray Ventral & Anal Ribbon Sail beneath rear torso
      for (let i = 0; i < sk.analRays.length; i++) {
        const ar = sk.analRays[i];
        const a1 = sdCapsule(px, py, ar.bx, ar.by, ar.mx, ar.my, 0.0085, 0.006).d;
        const a2 = sdCapsule(px, py, ar.mx, ar.my, ar.tx, ar.ty, 0.006, 0.0025).d;
        finRayDist = Math.min(finRayDist, a1, a2);
        const aw = sdCapsule(px, py, ar.bx, ar.by, ar.tx, ar.ty, 0.034, 0.014).d;
        finWebDist = smin(finWebDist, aw, 0.035);
        finTipPearlDist = Math.min(finTipPearlDist, sdCircle(px, py, ar.tx, ar.ty, 0.009));
      }

      // 10. Giant Curved Twin-Scythe Abyssal Tail Fluke (2-Segment Sweeping Crescents + Trailing Ribbon Whip)
      const tdx = px - sk.tailBaseX;
      const tdy = py - sk.tailBaseY;
      const tlx = tdx * sk.cosT + tdy * sk.sinT;
      const tly = -tdx * sk.sinT + tdy * sk.cosT;
      const tLag = sk.tailTipLag;
      // Upper crescent scythe blade (sweeps sharply out then curls with heavy whip inertia lag!)
      const upMidX = 0.20;
      const upMidY = -0.15 + tLag * 0.42;
      const upTipX = 0.42;
      const upTipY = -0.33 + tLag * 1.25;
      const flukeUp1 = sdCapsule(tlx, tly, 0, -0.01, upMidX, upMidY, 0.068, 0.044).d;
      const flukeUp2 = sdCapsule(tlx, tly, upMidX, upMidY, upTipX, upTipY, 0.042, 0.008).d;
      const flukeSpineUp1 = sdCapsule(tlx, tly, 0, -0.015, upMidX, upMidY - 0.015, 0.013, 0.009).d;
      const flukeSpineUp2 = sdCapsule(tlx, tly, upMidX, upMidY - 0.015, upTipX + 0.02, upTipY - 0.01, 0.009, 0.003).d;

      // Lower crescent scythe blade (symmetrical sweeping scythe + trailing ribbon!)
      const dnMidX = 0.20;
      const dnMidY = 0.15 + tLag * 0.42;
      const dnTipX = 0.42;
      const dnTipY = 0.33 + tLag * 1.25;
      const flukeDn1 = sdCapsule(tlx, tly, 0, 0.01, dnMidX, dnMidY, 0.068, 0.044).d;
      const flukeDn2 = sdCapsule(tlx, tly, dnMidX, dnMidY, dnTipX, dnTipY, 0.042, 0.008).d;
      const flukeSpineDn1 = sdCapsule(tlx, tly, 0, 0.015, dnMidX, dnMidY + 0.015, 0.013, 0.009).d;
      const flukeSpineDn2 = sdCapsule(tlx, tly, dnMidX, dnMidY + 0.015, dnTipX + 0.02, dnTipY + 0.01, 0.009, 0.003).d;

      // Inner scalloped tail fan + central barbed hydro-spear
      const flukeInner = sdCapsule(tlx, tly, 0.02, 0, 0.26, tLag * 0.48, 0.062, 0.016).d;
      const flukeBarb = sdCapsule(tlx, tly, 0.08, 0, 0.38, tLag * 0.65, 0.019, 0.003).d;
      finRayDist = Math.min(finRayDist, flukeSpineUp1, flukeSpineUp2, flukeSpineDn1, flukeSpineDn2, flukeBarb);
      finWebDist = Math.min(
        finWebDist,
        smin(Math.min(flukeUp1, flukeUp2), Math.min(flukeDn1, flukeDn2), 0.048),
        flukeInner
      );
      finTipPearlDist = Math.min(
        finTipPearlDist,
        sdCircle(tlx, tly, upTipX, upTipY, 0.014),
        sdCircle(tlx, tly, dnTipX, dnTipY, 0.014),
        sdCircle(tlx, tly, 0.38, tLag * 0.65, 0.011)
      );

      // Combine solid anatomical shapes
      const solidBody = Math.min(baseHead, lowerJaw, bodyDist, hornDist, dorsalPlates);
      const anyPart = Math.min(solidBody, finWebDist, finRayDist, finTipPearlDist, lureStalkDist, lureBulbDist, teethDist, eyeDist, gullet);

      const cellIdx = r * cols + c;

      if (anyPart < 0.012) {
        let ch = '#';
        let ink = 2;

        if (eyeDist < 0.002) {
          // Compound Abyssal Eye: blinding white-cyan slit core + bright aqua rim
          const core = Math.hypot(eyeLocalX * 1.4, eyeLocalY * 0.75);
          if (isMainEye) {
            if (Math.abs(eyeLocalX) < 0.22 && Math.abs(eyeLocalY) < 0.65) {
              ch = '|';
              ink = 15;
            } else if (core < 0.62) {
              ch = '@';
              ink = 15;
            } else {
              ch = 'O';
              ink = 12;
            }
          } else {
            ch = core < 0.55 ? '*' : 'o';
            ink = core < 0.55 ? 15 : 13;
          }
        } else if (lureBulbDist < 0.003) {
          const depthRatio = clamp(-lureBulbDist / Math.max(0.01, lureBulbR), 0, 1);
          if (depthRatio > 0.52) {
            ch = pose.lureFlare > 0.5 ? '@' : '*';
            ink = 15;
          } else if (depthRatio > 0.22) {
            ch = '+';
            ink = 13;
          } else {
            ch = 'o';
            ink = 12;
          }
        } else if (teethDist < 0.001) {
          // Curved ivory-ice razor fangs
          ch = teethDist < -0.003 ? 'V' : ((c + r) & 1) ? '/' : '\\';
          ink = teethDist < -0.003 ? 15 : 14;
        } else if (gullet < 0 && solidBody > -0.006) {
          // Swirling incandescent cyan plasma throat cavity
          const pulse = 0.5 + 0.5 * Math.sin(pose.phase * Math.PI * 6 + px * 26 + py * 18);
          const hot = clamp(0.45 + pose.gulletGlow * 0.55 + pulse * 0.22, 0, 1);
          ch = hot > 0.82 ? '@' : hot > 0.62 ? '=' : '~';
          ink = hot > 0.86 ? 15 : hot > 0.65 ? 13 : 12;
        } else if (lureStalkDist < 0.002) {
          ch = Math.abs(py - sk.headY) > 0.26 ? '~' : '/';
          ink = pose.lureFlare > 0.45 ? 12 : 10;
        } else if (hornDist < 0.001 || dorsalPlates < 0.001) {
          // Serrated bleached-bone abyssal horns & dorsal osteoderm scutes
          const dArmor = Math.min(hornDist, dorsalPlates);
          const rim = clamp(1 - Math.abs(dArmor) / 0.018, 0, 1);
          if (rim > 0.65) {
            ch = pickDirectionalContour(hlx, hly - 0.15, true);
            ink = 7;
          } else {
            ch = Math.sin(px * 48 + py * 32) > 0.2 ? 'A' : '^';
            ink = rim > 0.3 ? 4 : 3;
          }
        } else if (solidBody < 0.002) {
          // Main Sculpted Leviathan Head, Jaw & Undulating Scaled Body
          const isHeadRegion = Math.min(baseHead, lowerJaw) <= bodyDist + 0.004;
          const depth = Math.max(0, -solidBody);
          const normH = clamp(depth / Math.max(0.05, isHeadRegion ? 0.12 : bestRad), 0, 1);
          const nz = Math.sqrt(Math.max(0.05, 1 - (1 - normH) * (1 - normH)));
          const surfNx = isHeadRegion ? clamp(hlx * 3.5, -1, 1) : bestNx * (1 - normH);
          const surfNy = isHeadRegion ? clamp(hly * 4.2, -1, 1) : bestNy * (1 - normH);
          const diffuse = clamp(surfNx * lx + surfNy * ly + nz * lz, 0, 1);
          const rim = smoothstep(0.042, 0.0, depth);

          // Check glowing vertical gill slits right behind the cranium collar
          const inGillZone = !isHeadRegion && bestU > 0.01 && bestU < 0.19 && Math.abs(bestV) < bestRad * 0.68;
          const gillPhase = Math.sin(bestU * 145);
          const isGill = inGillZone && gillPhase > 0.64;

          // Check glowing bioluminescent lateral-line photophore organs running down the flank!
          const inPhotoBand = !isHeadRegion && bestU > 0.21 && bestU < 0.94 && Math.abs(bestV + bestRad * 0.04) < 0.022;
          const photoDot = Math.sin(bestU * 88) > 0.70;
          const photoPulse = 0.5 + 0.5 * Math.sin(pose.photoPhase - bestU * 12);
          const isPhotophore = inPhotoBand && photoDot;

          // Check pale ribbed abyssal underbelly
          const isBelly = !isHeadRegion && bestV > bestRad * 0.34;

          if (isGill) {
            ch = pose.gulletGlow > 0.45 ? '|' : ':';
            ink = pose.gulletGlow > 0.55 ? 15 : pose.gulletGlow > 0.25 ? 13 : 12;
          } else if (isPhotophore) {
            ch = photoPulse > 0.62 ? '*' : 'o';
            ink = photoPulse > 0.70 ? 15 : photoPulse > 0.38 ? 13 : 11;
          } else if (rim > 0.72) {
            // Crisp directional silhouette contour along outer skin edge
            ch = pickDirectionalContour(surfNx, surfNy, true);
            ink = pose.rushWake > 0.45 ? 12 : 4;
          } else if (isBelly) {
            // Ribbed pale abyssal belly plates
            const ribWave = Math.sin(bestU * 96);
            ch = ribWave > 0.35 ? '=' : ribWave > -0.25 ? '-' : '_';
            ink = diffuse > 0.46 ? 6 : 5;
          } else if (isHeadRegion) {
            // Sculpted armored cranial plates & carved snout ridges
            const plateGroove = Math.sin(hlx * 46 - hly * 32) + Math.cos(hlx * 28 + hly * 42);
            const shade = clamp(diffuse * 0.78 + rim * 0.34 + plateGroove * 0.09, 0.14, 0.98);
            ch = pickDensityChar(shade);
            ink = rim > 0.42 ? 4 : shade > 0.68 ? 3 : shade > 0.44 ? 2 : shade > 0.26 ? 1 : 0;
          } else {
            // Overlapping diamond abyssal serpent scales aligned to curved spine coordinates!
            const scalePat =
              Math.sin(bestU * 115 + bestV * 46) * 0.55 +
              Math.cos(bestU * 72 - bestV * 62) * 0.45;
            const shade = clamp(diffuse * 0.72 + rim * 0.38 + scalePat * 0.14 + pose.rushWake * 0.12, 0.12, 0.98);
            if (scalePat > 0.58 && shade > 0.34) {
              ch = shade > 0.64 ? 'M' : 'W';
            } else if (scalePat < -0.45) {
              ch = shade > 0.52 ? '0' : 'c';
            } else {
              ch = pickDensityChar(shade);
            }
            if (rim > 0.44) ink = pose.rushWake > 0.5 ? 10 : 4;
            else if (shade > 0.68) ink = 3;
            else if (shade > 0.46) ink = 2;
            else if (shade > 0.28) ink = 1;
            else ink = 0;
          }
        } else if (finTipPearlDist < 0.002) {
          // Bioluminescent fin-ray tip nodes that shimmer with delayed whip gratification!
          const flare = pose.tailSlash > 0.35 || pose.lureFlare > 0.72;
          ch = flare ? '*' : '+';
          ink = flare ? 15 : 13;
        } else if (finRayDist < 0.003) {
          // Luminous armored fin-ray cartilage spines
          const isTail = px > sk.tailBaseX - 0.06;
          ch = isTail ? (py < sk.tailBaseY ? '/' : '\\') : (py < sk.headY ? '/' : '\\');
          ink = pose.tailSlash > 0.35 || pose.roarWaves > 0.4 ? 13 : 10;
        } else if (finWebDist < 0.006) {
          // Translucent veined silk fin membrane with luminous scalloped trailing edge
          const vein = Math.sin(px * 48 + py * 36 - pose.finLag * 4) > 0.32;
          const edgeRim = finWebDist > -0.018;
          if (edgeRim) {
            ch = pose.tailSlash > 0.4 ? '=' : '~';
            ink = pose.tailSlash > 0.4 ? 12 : 10;
          } else if (vein) {
            ch = py < sk.headY ? '/' : '\\';
            ink = 9;
          } else {
            ch = ((c + r) & 1) ? ':' : '-';
            ink = 8;
          }
        }

        charGrid[cellIdx] = ch;
        paletteCodes[cellIdx] = ink;
        nonSpaceCount++;
      } else {
        // Subtle Pure-ASCII Bioluminescent Halos & Action VFX (strictly uncropped inside colMin..colMax)
        let vfxChar = '';
        let vfxInk = 12;

        // 1. Radiant Angler Lure Halo (tight, crisp lantern sparkle)
        if (lureBulbDist < 0.052) {
          const t = 1 - lureBulbDist / 0.052;
          if (t > 0.68) {
            vfxChar = '+';
            vfxInk = 13;
          } else if (t > 0.32 && ((c * 3 + r * 5) & 3) === 0) {
            vfxChar = '.';
            vfxInk = 12;
          }
        }

        // 2. Rush Hydro-Slipstream Wake Streaks trailing off horns & flanks
        if (!vfxChar && pose.rushWake > 0.20) {
          const behindHead = px > sk.headX - 0.22 && px < sk.tailBaseX + 0.32;
          const band = Math.abs(py - sk.headY) < 0.38;
          if (behindHead && band) {
            const lane = Math.sin(py * 52 + pose.phase * 14);
            const dash = Math.sin(px * 26 - pose.phase * 28);
            if (lane > 0.88 && dash > 0.35) {
              vfxChar = dash > 0.72 ? '=' : '-';
              vfxInk = dash > 0.72 ? 13 : 11;
            }
          }
        }

        // 3. Roar Expanding Sonar Pressure Arcs radiating directly from open mouth!
        if (!vfxChar && pose.roarWaves > 0.18) {
          const dm = Math.hypot(px - sk.mouthLocal[0], py - sk.mouthLocal[1]);
          const waveR1 = 0.14 + (pose.phase * 0.42) % 0.42;
          const waveR2 = 0.14 + ((pose.phase + 0.5) * 0.42) % 0.42;
          if (
            (Math.abs(dm - waveR1) < 0.018 || Math.abs(dm - waveR2) < 0.018) &&
            px < sk.mouthLocal[0] + 0.18
          ) {
            vfxChar = px < sk.mouthLocal[0] ? '(' : '~';
            vfxInk = Math.abs(dm - waveR1) < 0.012 ? 13 : 11;
          }
        }

        // 4. Giant Tail-Fluke Hydro-Splash & Whip Cleave Arc (follows curved tail direction!)
        if (!vfxChar && pose.tailSlash > 0.20) {
          const dt = Math.hypot(px - sk.tailBaseX, py - sk.tailBaseY);
          const alongT = (px - sk.tailBaseX) * sk.cosT + (py - sk.tailBaseY) * sk.sinT;
          if (dt > 0.20 && dt < 0.58 && alongT > -0.18) {
            const sweep1 = Math.abs(dt - 0.44);
            const sweep2 = Math.abs(dt - 0.32);
            if (sweep1 < 0.045) {
              vfxChar = sweep1 < 0.018 ? ')' : '~';
              vfxInk = sweep1 < 0.020 ? 15 : 12;
            } else if (sweep2 < 0.026 && ((c + r) & 1) === 0) {
              vfxChar = '*';
              vfxInk = 13;
            }
          }
        }

        // 5. Barrage Maw Plasma Vortex Gathering right at mouth!
        if (!vfxChar && pose.barrageSwirl > 0.22) {
          const dm = Math.hypot(px - sk.mouthLocal[0], py - sk.mouthLocal[1]);
          if (dm > 0.05 && dm < 0.20) {
            const ang = Math.atan2(py - sk.mouthLocal[1], px - sk.mouthLocal[0]);
            const spiral = Math.sin(ang * 4 - dm * 28 + pose.phase * Math.PI * 8);
            if (spiral > 0.72) {
              vfxChar = dm < 0.11 ? '*' : '~';
              vfxInk = dm < 0.11 ? 15 : 12;
            }
          }
        }

        if (vfxChar) {
          charGrid[cellIdx] = vfxChar;
          paletteCodes[cellIdx] = vfxInk;
          nonSpaceCount++;
        }
      }
    }
  }

  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    lines.push(charGrid.slice(r * cols, (r + 1) * cols).join(''));
  }

  return {
    cols,
    rows,
    lines,
    paletteCodes,
    mouth: worldToNorm(sk.mouthLocal[0], sk.mouthLocal[1]),
    lure: worldToNorm(sk.lureLocal[0], sk.lureLocal[1]),
    gills: worldToNorm(sk.gillsLocal[0], sk.gillsLocal[1]),
    tailTip: worldToNorm(sk.tailTipLocal[0], sk.tailTipLocal[1]),
    bodyNodes: sk.bodyNodesLocal.map(([bx, by]) => worldToNorm(bx, by)),
    nonSpaceCount,
  };
}

/**
 * Generates articulated poses for all 5 Deep Current animation banks:
 * - idle    (16f): hypnotic abyssal figure-8 swimming undulation
 * - rush    (18f): anticipated 4-phase coil -> frozen glint hold -> explosive torpedo lunge -> snap brake
 * - roar    (16f): skyward arch, massive unhinged maw roar, blazing gullet & sonar waves
 * - sweep   (18f): coiled sea-serpent body + whipping forked scythe tail cleave
 * - barrage (16f): pressurized gullet swell & rhythmic mouth-belch mine/harpoon barrage
 */
export function buildDeepCurrentPose(
  bank: keyof DeepCurrentBanks,
  frameIdx: number,
  totalFrames: number
): DeepCurrentPose {
  const phase = frameIdx / Math.max(1, totalFrames);
  const tau = phase * Math.PI * 2;

  if (bank === 'idle') {
    // Graceful underwater serpentine undulation with subtle spine flex & delayed ribbon-fin follow-through!
    return {
      phase,
      swimPhase: tau,
      swimAmp: 1.06,
      bodyThrust: Math.sin(tau) * 0.02,
      bodyLift: Math.sin(tau - 0.5) * 0.025,
      headPitch: Math.sin(tau + 0.4) * 0.05,
      jawOpen: 0.24 + 0.09 * (0.5 + 0.5 * Math.sin(tau)),
      gulletGlow: 0.32 + 0.18 * (0.5 + 0.5 * Math.sin(tau)),
      lureFlare: 0.40 + 0.35 * (0.5 + 0.5 * Math.sin(tau * 2)),
      finFlare: 0.16 + 0.14 * Math.sin(tau - 0.75),
      finLag: Math.sin(tau - 1.15) * 0.68,
      pecRot: Math.sin(tau - 0.85) * 0.30,
      tailWhip: Math.sin(tau - 1.55) * 0.28,
      whipCurve: Math.sin(tau - 0.45) * 0.22,
      photoPhase: tau * 2,
      tremble: 0,
      rushWake: 0,
      roarWaves: 0,
      tailSlash: 0,
      barrageSwirl: 0,
    };
  }

  if (bank === 'tailwhip') {
    // 4-phase 2x CURVISIVE PHYSICAL WHIPLASH TAIL WHIP SPLASH:
    // 0..0.35 deep dragon-eel C-hook coil -> 0.35..0.52 taut frozen glint hold -> 0.52..0.82 violent opposite-C whiplash snap -> 0.82..1.0 elastic damped rebound
    if (phase < 0.35) {
      const t = smoothstep(0, 0.35, phase);
      return {
        phase,
        swimPhase: -t * 2.5,
        swimAmp: 1.10 + t * 0.75,
        bodyThrust: -0.10 * t,
        bodyLift: -0.04 * t,
        headPitch: -0.16 * t,
        jawOpen: 0.24 + 0.38 * t,
        gulletGlow: 0.35 + 0.48 * t,
        lureFlare: 0.45 + 0.50 * t,
        finFlare: 0.18 + 0.38 * t, // dorsal sail flares tall & taut during coil!
        finLag: -1.15 * t, // fins drag tautly back before the snap!
        pecRot: -0.52 * t, // pectoral wing brakes hard!
        tailWhip: -1.08 * t, // giant scythe tail curls deeply over the back!
        whipCurve: -1.32 * t, // 2x curvisive upper dragon-eel C-hook coil!
        photoPhase: t * Math.PI * 3,
        tremble: 0.30 * t,
        rushWake: 0.25 * t,
        roarWaves: 0,
        tailSlash: 0,
        barrageSwirl: 0,
      };
    }
    if (phase < 0.52) {
      // Frozen taut delayed-gratification GLINT HOLD at maximum C-hook tension!
      return {
        phase,
        swimPhase: -2.5,
        swimAmp: 1.85,
        bodyThrust: -0.10,
        bodyLift: -0.045,
        headPitch: -0.16,
        jawOpen: 0.64,
        gulletGlow: 0.98,
        lureFlare: 1.0,
        finFlare: 0.56,
        finLag: -1.25,
        pecRot: -0.54,
        tailWhip: -1.14,
        whipCurve: -1.38,
        photoPhase: Math.PI * 3.6,
        tremble: 1.0,
        rushWake: 0.28,
        roarWaves: 0,
        tailSlash: 0.14,
        barrageSwirl: 0,
      };
    }
    if (phase < 0.82) {
      // EXPLOSIVE 2x CURVISIVE PHYSICAL WHIPLASH SNAP (upper C -> opposite lower C!)
      const t = (phase - 0.52) / 0.30;
      const snap = 1 - Math.pow(1 - t, 3.2);
      // Delayed fin ribbon whips violently through AFTER the spine snaps!
      const finSnap = smoothstep(0.16, 0.94, t);
      return {
        phase,
        swimPhase: -2.5 + snap * 5.6,
        swimAmp: 1.85 - 0.35 * snap,
        bodyThrust: -0.10 + 0.19 * snap,
        bodyLift: -0.045 + 0.095 * snap,
        headPitch: -0.16 + 0.28 * snap,
        jawOpen: 0.64 + 0.34 * Math.sin(t * Math.PI),
        gulletGlow: 0.92,
        lureFlare: 0.98,
        finFlare: 0.56 - 0.78 * finSnap,
        finLag: -1.25 + 2.75 * finSnap, // massive delayed ribbon whip follow-through!
        pecRot: -0.54 + 1.08 * finSnap,
        tailWhip: -1.14 + 2.40 * snap, // massive 138° tail fluke whiplash slash!
        whipCurve: -1.38 + 2.72 * snap, // full -1.38 -> +1.34 spine C-to-opposite-C whiplash!
        photoPhase: Math.PI * 4 + t * Math.PI * 8,
        tremble: 0.50 * (1 - t),
        rushWake: 1.0 * Math.sin(t * Math.PI),
        roarWaves: 0,
        tailSlash: 0.42 + 0.58 * Math.sin(t * Math.PI),
        barrageSwirl: 0,
      };
    }
    // Elastic damped spring rebound & silky water-drag settle
    const t = (phase - 0.82) / 0.18;
    const settle = 1 - t;
    const spring = settle * Math.cos(t * Math.PI * 0.75);
    return {
      phase,
      swimPhase: 3.1 + t * 1.5,
      swimAmp: 1.06 + 0.38 * settle,
      bodyThrust: 0.09 * spring,
      bodyLift: 0.05 * spring,
      headPitch: 0.12 * spring,
      jawOpen: 0.24 + 0.28 * settle,
      gulletGlow: 0.32 + 0.42 * settle,
      lureFlare: 0.45 + 0.42 * settle,
      finFlare: 0.16 - 0.34 * settle,
      finLag: 1.50 * settle * Math.cos(t * Math.PI * 0.55), // trailing fin ribbons billow gently back!
      pecRot: 0.54 * spring,
      tailWhip: 1.26 * spring,
      whipCurve: 1.34 * spring,
      photoPhase: Math.PI * 12 + t * 2,
      tremble: 0,
      rushWake: 0.38 * settle,
      roarWaves: 0,
      tailSlash: 0.48 * settle,
      barrageSwirl: 0,
    };
  }

  if (bank === 'roar') {
    // Delayed-gratification inhale coil -> brief freeze -> colossal sonar roar + arched back
    const coil = smoothstep(0, 0.28, phase);
    const erupt = smoothstep(0.34, 0.50, phase) * (1 - smoothstep(0.80, 1.0, phase));
    const finDelay = smoothstep(0.42, 0.66, phase) * (1 - smoothstep(0.84, 1.0, phase));
    return {
      phase,
      swimPhase: tau * 0.85,
      swimAmp: 1.22,
      bodyThrust: -0.06 * coil + 0.05 * erupt,
      bodyLift: -0.05 * erupt,
      headPitch: -0.24 * erupt - 0.08 * coil,
      jawOpen: 0.20 + 0.18 * coil + 0.72 * erupt + Math.sin(phase * Math.PI * 10) * 0.05 * erupt,
      gulletGlow: 0.32 + 0.68 * Math.max(coil * 0.6, erupt),
      lureFlare: 0.45 + 0.55 * Math.max(coil * 0.7, erupt),
      finFlare: -0.18 * coil + 0.58 * finDelay,
      finLag: -0.75 * coil + 1.45 * finDelay,
      pecRot: -0.38 * finDelay,
      tailWhip: Math.sin(tau * 1.5 - 0.8) * 0.34,
      whipCurve: -0.38 * coil + 0.52 * erupt,
      photoPhase: tau * 4,
      tremble: 0.85 * erupt + 0.35 * (coil - erupt > 0 ? coil : 0),
      rushWake: 0,
      roarWaves: erupt,
      tailSlash: 0,
      barrageSwirl: 0.40 * coil * (1 - erupt),
    };
  }

  if (bank === 'sweep') {
    // Delayed-gratification curvisive S-whip windup -> pause -> sweeping maw + tail crescent cleave
    const coil = smoothstep(0, 0.34, phase);
    const strike = smoothstep(0.42, 0.62, phase) * (1 - smoothstep(0.78, 0.98, phase));
    const finSnap = smoothstep(0.48, 0.76, phase) * (1 - smoothstep(0.84, 1.0, phase));
    const sweepWhip = phase < 0.42 ? -coil : -1 + 2.25 * smoothstep(0.42, 0.68, phase) - 1.25 * smoothstep(0.68, 1.0, phase);
    return {
      phase,
      swimPhase: tau * 1.45,
      swimAmp: 1.68,
      bodyThrust: sweepWhip * 0.08,
      bodyLift: Math.sin(tau) * 0.04,
      headPitch: -0.12 * sweepWhip,
      jawOpen: 0.26 + 0.58 * strike,
      gulletGlow: 0.35 + 0.60 * strike,
      lureFlare: 0.55 + 0.45 * Math.max(coil * 0.7, strike),
      finFlare: 0.36 * coil - 0.44 * finSnap,
      finLag: -1.00 * coil + 1.80 * finSnap,
      pecRot: 0.46 * sweepWhip,
      tailWhip: sweepWhip * 0.96,
      whipCurve: sweepWhip * 1.05,
      photoPhase: tau * 3,
      tremble: 0.55 * (phase > 0.32 && phase < 0.44 ? 1 : 0) + 0.25 * strike,
      rushWake: 0.55 * strike,
      roarWaves: 0,
      tailSlash: strike,
      barrageSwirl: 0,
    };
  }

  // barrage: pressurized gullet swell & rapid pulsing jaw belch with delayed fin billow
  const pulse3 = Math.pow(0.5 + 0.5 * Math.sin(phase * Math.PI * 6 - Math.PI * 0.5), 1.4);
  const pulseLag = Math.pow(0.5 + 0.5 * Math.sin(phase * Math.PI * 6 - Math.PI * 0.95), 1.4);
  return {
    phase,
    swimPhase: tau,
    swimAmp: 1.15,
    bodyThrust: -0.06 + 0.08 * pulse3,
    bodyLift: -0.025 * pulse3,
    headPitch: -0.08 + 0.12 * pulse3,
    jawOpen: 0.28 + 0.64 * pulse3,
    gulletGlow: 0.45 + 0.55 * pulse3,
    lureFlare: 0.55 + 0.45 * pulse3,
    finFlare: 0.34 * pulseLag,
    finLag: -0.55 + 1.35 * pulseLag,
    pecRot: -0.24 + 0.38 * pulseLag,
    tailWhip: Math.sin(tau * 2 - 0.7) * 0.34,
    whipCurve: -0.26 + 0.44 * pulse3,
    photoPhase: tau * 5,
    tremble: 0.42 * pulse3,
    rushWake: 0,
    roarWaves: 0.35 * pulse3,
    tailSlash: 0,
    barrageSwirl: 0.52 + 0.48 * pulse3,
  };
}

export function encodeDeepCurrentFrame(grid: DeepCurrentRenderedGrid): CompactDeepCurrentFrame {
  const { cols, rows, lines, paletteCodes } = grid;
  const compactRows: CompactDeepCurrentFrame['r'] = [];

  for (let r = 0; r < rows; r++) {
    const line = lines[r];
    const spans: Array<[number, string, string]> = [];
    let c = 0;
    while (c < cols) {
      if (line[c] === ' ') {
        c++;
        continue;
      }
      const start = c;
      let text = '';
      let codes = '';
      while (c < cols && line[c] !== ' ') {
        text += line[c];
        const code = paletteCodes[r * cols + c];
        codes += (code < 16 ? code : 2).toString(16);
        c++;
      }
      spans.push([start, text, codes]);
    }
    if (spans.length > 0) compactRows.push([r, spans]);
  }

  return {
    w: cols,
    h: rows,
    r: compactRows,
    mouth: grid.mouth,
    lure: grid.lure,
    gills: grid.gills,
    tailTip: grid.tailTip,
    bodyNodes: grid.bodyNodes,
  };
}

/**
 * Generates the pure 7-bit ASCII 48-frame reference .txt asset (`deep_current_48f.txt`)
 * matching the exact `FRAME 0`..`FRAME 47` structure of all other boss .txt files.
 */
export function generateDeepCurrentTxt48(frameCount = 48): string {
  const chunks: string[] = [];
  for (let f = 0; f < frameCount; f++) {
    let bank: keyof DeepCurrentBanks = 'idle';
    let localIdx = f;
    let bankTotal = 16;
    if (f < 16) {
      bank = 'idle';
      localIdx = f;
      bankTotal = 16;
    } else if (f < 28) {
      bank = 'tailwhip';
      localIdx = f - 16;
      bankTotal = 12;
    } else if (f < 38) {
      bank = 'roar';
      localIdx = f - 28;
      bankTotal = 10;
    } else {
      bank = 'sweep';
      localIdx = f - 38;
      bankTotal = Math.max(1, frameCount - 38);
    }
    const grid = renderRiggedDeepCurrentFrame(buildDeepCurrentPose(bank, localIdx, bankTotal));
    chunks.push(`FRAME ${f}\n${grid.lines.join('\n')}`);
  }
  return chunks.join('\n\n') + '\n';
}

export function buildAllDeepCurrentBanks(): DeepCurrentBanks {
  const bake = (bank: keyof DeepCurrentBanks, count: number) => {
    const out: CompactDeepCurrentFrame[] = [];
    for (let i = 0; i < count; i++) {
      out.push(encodeDeepCurrentFrame(renderRiggedDeepCurrentFrame(buildDeepCurrentPose(bank, i, count))));
    }
    return out;
  };
  return {
    idle: bake('idle', 16),
    tailwhip: bake('tailwhip', 20),
    roar: bake('roar', 16),
    sweep: bake('sweep', 18),
    barrage: bake('barrage', 16),
  };
}

export interface GenerateDeepCurrentHtmlOptions {
  banks?: DeepCurrentBanks;
  title?: string;
  subtitle?: string;
}

/**
 * Generates the standalone playable `Deep_Current.html` (Limnic Leviathan — Buried Tide of the Lake):
 * - 84 baked ultra-detailed 16-ink sculpted ASCII frames across 5 animation banks
 * - 20% smaller silhouette sizing for crisp framing and arena mobility
 * - ALL projectiles spawn strictly from its articulated MOUTH (`mouth`) or BODY (`bodyNodes`, `gills`, `tailTip`)
 * - 100% canvas-baked bioluminescent abyssal sprites (zero external 404s, zero emoji fallbacks)
 * - Fast lightweight rendering (in-canvas abyssal radial luminescence, zero full-screen CSS drop-shadow stalls)
 * - Full Purgatory / `window.game` / `MIMIC_CORE` / `ws-shattered` / `BOSS_ARENA_CMD` / `__bossArenaDebug` integration
 */
export function generateDeepCurrentBossHtml(opts: GenerateDeepCurrentHtmlOptions = {}): string {
  const banks = opts.banks ?? buildAllDeepCurrentBanks();
  const title = opts.title ?? 'LIMNIC LEVIATHAN — DEEP CURRENT';
  const subtitle = opts.subtitle ?? 'BURIED TIDE OF THE LAKE';

  const payload = {
    meta: {
      creature: 'deep-current-leviathan',
      title,
      subtitle,
      cols: DEEP_CURRENT_COLS,
      rows: DEEP_CURRENT_ROWS,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      inks: DEEP_CURRENT_INKS,
    },
    banks,
  };

  const jsonPayload = safeJsonForScriptTag(JSON.stringify(payload));
  const safeTitle = escapeHtmlText(`${title} — ${subtitle}`);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link id="wp-boss-favicon" rel="icon" sizes="64x64" type="image/png" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" />
  <title>${safeTitle}</title>
  <style>
    :root {
      --flash: 0;
      --flash-x: 50%;
      --flash-y: 48%;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at 50% 48%, #041524 0%, #020a14 48%, #010408 100%);
      overflow: hidden;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      color: #e6fbff;
      user-select: none;
      -webkit-user-select: none;
    }

    #boss-canvas {
      position: fixed;
      top: 48%;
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
      background: radial-gradient(circle at center, transparent 42%, rgba(1, 4, 8, 0.88) 100%);
      pointer-events: none;
      opacity: 0.90;
      transition: opacity 0.35s ease;
    }

    .flash-overlay {
      position: fixed;
      inset: 0;
      z-index: 18;
      background: radial-gradient(circle at var(--flash-x, 50%) var(--flash-y, 48%), rgba(160, 255, 255, 0.78), rgba(0, 175, 255, 0.30) 40%, transparent 72%);
      opacity: var(--flash);
      pointer-events: none;
    }

    .progress-bar {
      position: fixed;
      top: 0;
      left: 0;
      height: 4px;
      width: 0%;
      background: linear-gradient(90deg, #0077ff, #00ffee, #96ffff);
      box-shadow: 0 0 14px rgba(0, 255, 238, 0.85);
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
      letter-spacing: 0.15em;
      color: #e8fcff;
      text-shadow: 0 0 18px rgba(0, 255, 238, 0.72), 0 2px 6px rgba(0, 0, 0, 0.95);
      white-space: nowrap;
      pointer-events: none;
      text-align: center;
      max-width: 92vw;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .narrative[data-tone="danger"] {
      color: #a6ffff;
      text-shadow: 0 0 22px rgba(0, 215, 255, 0.95), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="abyss"] {
      color: #7df9ff;
      text-shadow: 0 0 20px rgba(0, 255, 200, 0.90), 0 2px 8px rgba(0, 0, 0, 0.95);
    }

    .narrative[data-tone="success"] {
      color: #d1fae5;
      text-shadow: 0 0 22px rgba(0, 255, 200, 0.78);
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
  <div class="narrative" id="narrative">&quot;Thou disturbest the black lake beneath three peaks.&quot;</div>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="flash-overlay"></div>
  <div class="overlay"></div>

  <script>
    window.__DEEP_CURRENT_DATA__ = JSON.parse(${jsonPayload});
  </script>

  <script>
    (function () {
      const state = { paused: false, lastNow: 0, accumulated: 0 };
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
      const DATA = window.__DEEP_CURRENT_DATA__;
      const INKS = DATA.meta.inks;
      const MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Courier New", monospace';

      const BASE_W = 1040;
      const BASE_H = 528;

      const canvas = document.getElementById('boss-canvas');
      canvas.width = BASE_W;
      canvas.height = BASE_H;
      const ctx = canvas.getContext('2d');

      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');

      const progBar = document.getElementById('progressBar');
      const narrEl = document.getElementById('narrative');

      // Procedural Abyssal Web Audio SFX (deep sonar roar, water surge, mine belch, glint ping, harpoon snap)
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
          if (kind === 'roar') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(118, now);
            osc.frequency.exponentialRampToValueAtTime(42, now + 0.54);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
            osc.start(now);
            osc.stop(now + 0.60);
          } else if (kind === 'glint') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(640, now);
            osc.frequency.exponentialRampToValueAtTime(1480, now + 0.22);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now);
            osc.stop(now + 0.27);
          } else if (kind === 'wave') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.exponentialRampToValueAtTime(76, now + 0.32);
            gain.gain.setValueAtTime(0.20, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            osc.start(now);
            osc.stop(now + 0.37);
          } else if (kind === 'harpoon') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(920, now);
            osc.frequency.exponentialRampToValueAtTime(260, now + 0.16);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.start(now);
            osc.stop(now + 0.20);
          } else if (kind === 'mine') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.exponentialRampToValueAtTime(58, now + 0.28);
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
            osc.start(now);
            osc.stop(now + 0.33);
          }
        } catch (e) {}
      }

      // Custom canvas-baked Deep Current bioluminescent projectile sprites (zero external 404s!)
      const spriteCache = {};
      (function bakeSprites() {
        function makeSprite(drawFn, w, h) {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          drawFn(c.getContext('2d'), w, h);
          return c.toDataURL();
        }

        // 1: Abyssal Sonar Pulse Orb (bioluminescent cyan-aqua ring + luminous core)
        spriteCache.abyssalPulse = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ffee';
          o.shadowBlur = 14;
          const g = o.createRadialGradient(0, 0, 4, 0, 0, 34);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.32, '#96ffff');
          g.addColorStop(0.68, '#00c8ff');
          g.addColorStop(1, 'rgba(0, 120, 255, 0)');
          o.fillStyle = g;
          o.beginPath();
          o.arc(0, 0, 34, 0, Math.PI * 2);
          o.fill();
          o.strokeStyle = '#00ffee';
          o.lineWidth = 3;
          o.beginPath();
          o.arc(0, 0, 28, 0, Math.PI * 2);
          o.stroke();
          o.restore();
        }, 96, 96);

        // 2: Surging Tidal Hydro-Crescent Blade (aqua-white sweeping wave arc)
        spriteCache.tidalCrescent = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00e5ff';
          o.shadowBlur = 16;
          o.fillStyle = '#00c8ff';
          o.beginPath();
          o.arc(0, 0, 44, -Math.PI * 0.44, Math.PI * 0.44, false);
          o.arc(-15, 0, 39, Math.PI * 0.36, -Math.PI * 0.36, true);
          o.closePath();
          o.fill();
          o.fillStyle = '#e8ffff';
          o.beginPath();
          o.arc(2, 0, 42, -Math.PI * 0.36, Math.PI * 0.36, false);
          o.arc(-8, 0, 37, Math.PI * 0.30, -Math.PI * 0.30, true);
          o.closePath();
          o.fill();
          o.restore();
        }, 124, 124);

        // 3: Abyssal Depth Charge Mine (spiked pelagic sphere with pulsing cyan lantern eye)
        spriteCache.depthCharge = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ffee';
          o.shadowBlur = 14;
          // 8 metallic trench spikes
          o.strokeStyle = '#4ae8e0';
          o.lineWidth = 4;
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            o.beginPath();
            o.moveTo(Math.cos(a) * 16, Math.sin(a) * 16);
            o.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
            o.stroke();
          }
          // Armored shell
          const g = o.createRadialGradient(-5, -5, 4, 0, 0, 24);
          g.addColorStop(0, '#2b6a94');
          g.addColorStop(0.7, '#0f2842');
          g.addColorStop(1, '#061322');
          o.fillStyle = g;
          o.beginPath();
          o.arc(0, 0, 24, 0, Math.PI * 2);
          o.fill();
          o.strokeStyle = '#00ffee';
          o.lineWidth = 2.5;
          o.stroke();
          // Glowing cyan core
          o.fillStyle = '#00ffee';
          o.beginPath();
          o.arc(0, 0, 10, 0, Math.PI * 2);
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(0, 0, 4.5, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 96, 96);

        // 4: Razor Abyssal Bone-Harpoon Lance (spewed rapidly from mouth!)
        spriteCache.boneHarpoon = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ffee';
          o.shadowBlur = 14;
          // Barbed ice-cyan bone spearhead
          o.fillStyle = '#dbf8ff';
          o.beginPath();
          o.moveTo(46, 0);
          o.lineTo(8, -13);
          o.lineTo(15, -4);
          o.lineTo(-42, -3);
          o.lineTo(-34, 0);
          o.lineTo(-42, 3);
          o.lineTo(15, 4);
          o.lineTo(8, 13);
          o.closePath();
          o.fill();
          // Glowing aqua spine vein
          o.strokeStyle = '#00ffee';
          o.lineWidth = 2.5;
          o.beginPath();
          o.moveTo(-34, 0);
          o.lineTo(40, 0);
          o.stroke();
          o.restore();
        }, 112, 112);

        // 5: Bioluminescent Abyssal Lantern-Fish (ambient schooling orbit)
        spriteCache.schoolFish = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00e5ff';
          o.shadowBlur = 10;
          o.fillStyle = '#1b5f8a';
          o.beginPath();
          o.moveTo(26, 0);
          o.quadraticCurveTo(6, -13, -16, -6);
          o.lineTo(-28, -13);
          o.lineTo(-22, 0);
          o.lineTo(-28, 13);
          o.lineTo(-16, 6);
          o.quadraticCurveTo(6, 13, 26, 0);
          o.closePath();
          o.fill();
          o.strokeStyle = '#4ae8e0';
          o.lineWidth = 2;
          o.stroke();
          // Glowing eye & lateral stripe
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(14, -2, 3, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 80, 80);

        // 6: Pressurized Abyssal Bubble / Spark Burst
        spriteCache.impactBubble = makeSprite((o, s) => {
          const c = s / 2;
          o.save();
          o.translate(c, c);
          o.shadowColor = '#00ffee';
          o.shadowBlur = 10;
          o.strokeStyle = '#96ffff';
          o.lineWidth = 3;
          o.beginPath();
          o.arc(0, 0, 22, 0, Math.PI * 2);
          o.stroke();
          o.fillStyle = 'rgba(0, 255, 238, 0.25)';
          o.fill();
          o.fillStyle = '#ffffff';
          o.beginPath();
          o.arc(-7, -7, 5, 0, Math.PI * 2);
          o.fill();
          o.restore();
        }, 72, 72);
      })();

      // Offscreen ASCII frame baker (lazy-cached per bank for fast boot!)
      const bakedBanks = { idle: [], tailwhip: [], roar: [], sweep: [], barrage: [] };

      function bakeFrame(frame) {
        const off = document.createElement('canvas');
        off.width = BASE_W;
        off.height = BASE_H;
        const octx = off.getContext('2d');
        const cols = frame.w;
        const rows = frame.h;
        const charW = BASE_W / cols;
        const lineH = BASE_H / rows;
        const fontSize = Math.min(charW / DATA.meta.monoWidthRatio, lineH / DATA.meta.monoLineHeightRatio) * 1.08;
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
                octx.fillStyle = INKS[inkIdx] || '#84d2f0';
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
          mouth: frame.mouth,
          lure: frame.lure,
          gills: frame.gills,
          tailTip: frame.tailTip,
          bodyNodes: frame.bodyNodes
        };
      }

      function getEntry(bank, idx) {
        const rawList = DATA.banks[bank] || DATA.banks.idle;
        const safeIdx = ((Math.floor(idx) % rawList.length) + rawList.length) % rawList.length;
        const cache = bakedBanks[bank];
        if (!cache[safeIdx]) {
          cache[safeIdx] = bakeFrame(rawList[safeIdx]);
        }
        return cache[safeIdx];
      }

      // Pre-bake idle[0] immediately so first paint is instant
      getEntry('idle', 0);

      let vw = window.innerWidth;
      let vh = window.innerHeight;
      let layout = { dispW: 680, dispH: 345, homeX: vw * 0.5, homeY: vh * 0.49, arenaScale: 1 };

      // 20% smaller than standard boss sizing (0.69w x 0.65h vs standard 0.86w x 0.82h -> cleanly 20% smaller!)
      function computeLayout() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        fxCanvas.width = vw;
        fxCanvas.height = vh;
        const aspect = BASE_W / BASE_H;
        const maxW = vw * 0.69;
        const maxH = vh * 0.65;
        let dispW = Math.min(maxW, maxH * aspect);
        let dispH = dispW / aspect;
        layout = {
          dispW: Math.round(dispW),
          dispH: Math.round(dispH),
          homeX: vw * 0.5,
          homeY: vh * 0.49,
          arenaScale: Math.max(0.62, Math.min(1.12, Math.min(vw / 1280, vh / 760)))
        };
        canvas.style.width = layout.dispW + 'px';
        canvas.style.height = layout.dispH + 'px';
      }
      window.addEventListener('resize', computeLayout);
      computeLayout();

      // Progressive 5-Phase Escalation: Slower & sparser early -> Relentlessly dense & frequent later!
      // Advances smoothly by elapsed fight time OR boss HP threshold when mounted in Purgatory.
      const phases = [
        {
          idx: 0,
          name: 'Calm Depths',
          time: 0,
          hpTrigger: 1.01,
          cooldown: 3.4,
          density: 0.60,
          speedScale: 0.74,
          telegraphScale: 1.24,
          whipCombos: 1,
          text: '"Every river drowneth its burden in my bed."'
        },
        {
          idx: 1,
          name: 'Rising Undertow',
          time: 26,
          hpTrigger: 0.80,
          cooldown: 2.55,
          density: 0.88,
          speedScale: 0.88,
          telegraphScale: 1.08,
          whipCombos: 1,
          text: '"Feel the warm tide heave against thy boots."'
        },
        {
          idx: 2,
          name: 'Abyssal Riptide',
          time: 58,
          hpTrigger: 0.60,
          cooldown: 1.85,
          density: 1.22,
          speedScale: 1.05,
          telegraphScale: 0.94,
          whipCombos: 2,
          text: '"I am the pressure no vessel may outlast."'
        },
        {
          idx: 3,
          name: 'Trench Maelstrom',
          time: 96,
          hpTrigger: 0.40,
          cooldown: 1.25,
          density: 1.58,
          speedScale: 1.20,
          telegraphScale: 0.82,
          whipCombos: 2,
          text: '"Rrah! My coil churneth the silt to fire!"'
        },
        {
          idx: 4,
          name: 'Buried Tide Cataclysm',
          time: 138,
          hpTrigger: 0.20,
          cooldown: 0.78,
          density: 1.95,
          speedScale: 1.35,
          telegraphScale: 0.72,
          whipCombos: 3,
          text: '"NGHH! Taste the abyssal dark with me!"'
        }
      ];

      let bossX = layout.homeX;
      let bossY = layout.homeY;
      let targetBossX = layout.homeX;
      let targetBossY = layout.homeY;
      // 1 = facing left (natural orientation), -1 = horizontally flipped facing right
      let bossFacing = 1;
      // Full-body physical rotation angle (radians) synced to both #boss-canvas CSS transform & anchorToScreen()!
      let bossAngle = 0;
      let peakWhipRotDeg = 0;
      let whipRotSign = 1;
      let whipWindupAngle = 0.88;
      let whipSnapAngle = -1.24;
      let mouseX = vw * 0.25;
      let mouseY = vh * 0.56;

      window.addEventListener('pointermove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
      }, { passive: true });

      let gameTime = 0;
      let standaloneTime = 0;
      let isBossDead = false;
      let prePhaseActive = false;
      let currentPhase = phases[0];
      let forcedPhaseIdx = null;
      let bossState = 'idle';
      let animBank = 'idle';
      let animIdx = 0;
      let nextAttackTime = 2.6;
      let executeThrottle = 0;
      let attackBeat = 0;
      let patternStepCount = 0;

      // Turn-Around Tail Whip Splash state machine: 'idle' | 'turn_coil' | 'glint' | 'whip' | 'recover'
      let tailWhipPhase = 'idle';
      let whipPhaseTimer = 0;
      let whipPhaseDur = 1;
      let whipStartPos = { x: layout.homeX, y: layout.homeY };
      let whipTurnPos = { x: layout.homeX, y: layout.homeY };
      let whipRecoverPos = { x: layout.homeX, y: layout.homeY };
      let whipAimAngle = Math.PI;
      let whipBeat = 0;
      let whipMaxBeats = 1;
      let whipDidTurnAround = false;
      let whipSplashTriggered = false;
      let whipFollowSplashTriggered = false;

      let screenShake = 0;
      let peakScreenShake = 0;
      let flashAmt = 0;
      let lastSpawnOrigin = 'mouth';
      let spawnedFromMouthOrBodyCount = 0;
      let offBodySpawnCount = 0;

      const mimics = [];
      const shockRings = [];
      const muzzleFlashes = [];
      const glintSparks = [];
      const tailArcs = [];
      const splashPlumes = [];
      const tailWhipTrail = [];
      const hydroLanes = [];
      const abyssSpores = [];
      const delayedTasks = [];

      function getActivePhase(hpFrac) {
        if (typeof forcedPhaseIdx === 'number') {
          return phases[Math.max(0, Math.min(phases.length - 1, forcedPhaseIdx))];
        }
        let chosen = phases[0];
        for (let i = 0; i < phases.length; i++) {
          const ph = phases[i];
          const byTime = gameTime >= ph.time;
          const byHp = hpFrac !== null && hpFrac <= ph.hpTrigger;
          if (byTime || byHp) chosen = ph;
        }
        return chosen;
      }

      function getPlayerPos() {
        const g = window.game;
        if (g && g.player && typeof g.player.x === 'number' && typeof g.player.y === 'number') {
          return { x: g.player.x, y: g.player.y };
        }
        return { x: mouseX, y: mouseY };
      }

      function setFlash(val, x, y) {
        flashAmt = Math.max(flashAmt, val);
        if (typeof x === 'number' && typeof y === 'number') {
          document.documentElement.style.setProperty('--flash-x', Math.round((x / Math.max(1, vw)) * 100) + '%');
          document.documentElement.style.setProperty('--flash-y', Math.round((y / Math.max(1, vh)) * 100) + '%');
        }
      }

      function getCurrentEntry() {
        return getEntry(animBank, animIdx);
      }

      function anchorToScreen(normPt) {
        const nx = bossFacing === -1 ? (1 - normPt[0]) : normPt[0];
        const ny = normPt[1];
        const lx = (nx - 0.5) * layout.dispW;
        const ly = (ny - 0.5) * layout.dispH;
        const c = Math.cos(bossAngle);
        const s = Math.sin(bossAngle);
        return {
          x: bossX + lx * c - ly * s,
          y: bossY + lx * s + ly * c
        };
      }

      function getMouthPos() {
        return anchorToScreen(getCurrentEntry().mouth);
      }
      function getLurePos() {
        return anchorToScreen(getCurrentEntry().lure);
      }
      function getGillsPos() {
        return anchorToScreen(getCurrentEntry().gills);
      }
      function getTailTipPos() {
        return anchorToScreen(getCurrentEntry().tailTip);
      }
      function getBodyNodePos(index) {
        const nodes = getCurrentEntry().bodyNodes;
        const pt = nodes[((index % nodes.length) + nodes.length) % nodes.length];
        return anchorToScreen(pt);
      }

      function spawnMuzzleFlash(x, y, maxR, color) {
        muzzleFlashes.push({ x, y, maxR: maxR * layout.arenaScale, life: 14, maxLife: 14, color: color || '#00ffee' });
      }

      function spawnGlint(x, y, maxR, color) {
        glintSparks.push({ x, y, maxR: maxR * layout.arenaScale, life: 18, maxLife: 18, color: color || '#96ffff' });
      }

      function scheduleTask(delayFrames, fn) {
        delayedTasks.push({ life: delayFrames, fn });
      }

      /**
       * Spawns a projectile strictly anchored to the Leviathan's mouth or articulated body!
       * Every projectile call passes originTag ('mouth' | 'body' | 'gills' | 'tail' | 'lure').
       */
      function spawnProjectile(kind, ox, oy, angle, speed, opts) {
        if (isBossDead || mimics.length > 165) return null;
        const cfg = opts || {};
        const originTag = cfg.origin || 'mouth';
        lastSpawnOrigin = originTag;
        if (originTag === 'mouth' || originTag === 'body' || originTag === 'gills' || originTag === 'tail' || originTag === 'lure') {
          spawnedFromMouthOrBodyCount++;
        } else {
          offBodySpawnCount++;
        }

        const img = document.createElement('img');
        let src = spriteCache.abyssalPulse;
        let w = Math.round(58 * layout.arenaScale);
        let h = w;
        let life = 185;
        let spin = 0;
        let friction = 1.0;
        let homing = 0;

        if (kind === 'abyssal_pulse') {
          src = spriteCache.abyssalPulse;
          w = h = Math.round(60 * layout.arenaScale);
          life = 175;
          friction = 0.986;
        } else if (kind === 'tidal_wave') {
          src = spriteCache.tidalCrescent;
          w = h = Math.round(92 * layout.arenaScale);
          life = 155;
          friction = 1.006;
        } else if (kind === 'depth_charge') {
          src = spriteCache.depthCharge;
          w = h = Math.round(64 * layout.arenaScale);
          life = 230;
          spin = 0.045;
          friction = 0.978;
          homing = 175;
        } else if (kind === 'harpoon_barrage') {
          src = spriteCache.boneHarpoon;
          w = h = Math.round(78 * layout.arenaScale);
          life = 145;
          friction = 1.008;
        } else if (kind === 'impact_bubble') {
          src = spriteCache.impactBubble;
          w = h = Math.round(38 * layout.arenaScale);
          life = 24;
          friction = 0.94;
        }

        if (cfg.size) { w = h = cfg.size; }
        if (cfg.life) life = cfg.life;
        if (cfg.spin != null) spin = cfg.spin;
        if (cfg.homing != null) homing = cfg.homing;

        img.src = src;
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.style.width = w + 'px';
        img.style.height = h + 'px';
        img.style.opacity = '1';
        img.style.transform =
          'translate3d(' + (ox - w * 0.5).toFixed(1) + 'px,' + (oy - h * 0.5).toFixed(1) + 'px,0) rotate(' + angle.toFixed(3) + 'rad)';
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
          scale: 0.72,
          targetScale: 1.0,
          angle,
          spin,
          friction,
          homing,
          life,
          maxLife: life,
          age: 0,
          kind,
          originTag,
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
        shockRings.length = 0;
        muzzleFlashes.length = 0;
        glintSparks.length = 0;
        tailArcs.length = 0;
        splashPlumes.length = 0;
        tailWhipTrail.length = 0;
        hydroLanes.length = 0;
        delayedTasks.length = 0;
        tailWhipPhase = 'idle';
        whipPhaseTimer = 0;
      }

      function spawnWaterSplashPlume(x, y, baseAngle, count, scale) {
        for (let i = 0; i < count; i++) {
          const spread = (Math.random() - 0.5) * 1.45;
          const ang = baseAngle + spread;
          const spd = (5.5 + Math.random() * 11.5) * scale;
          splashPlumes.push({
            x,
            y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - (1.8 + Math.random() * 3.5) * scale,
            gravity: 0.22 * scale,
            r: (3.2 + Math.random() * 5.8) * scale,
            life: 24 + Math.random() * 20,
            maxLife: 44,
            bright: Math.random() < 0.45
          });
        }
      }

      function recordTailWhipTrailPoint() {
        const tl = getTailTipPos();
        if (tailWhipTrail.length > 0) {
          const prev = tailWhipTrail[tailWhipTrail.length - 1];
          const dist = Math.hypot(tl.x - prev.x, tl.y - prev.y);
          if (dist > 28) {
            tailWhipTrail.push({
              x: (prev.x + tl.x) * 0.5,
              y: (prev.y + tl.y) * 0.5,
              life: 22,
              maxLife: 22
            });
          }
        }
        tailWhipTrail.push({ x: tl.x, y: tl.y, life: 24, maxLife: 24 });
        if (tailWhipTrail.length > 34) tailWhipTrail.shift();
      }

      function beginTailWhipTurnAround(turnDur, glintDur) {
        const target = getPlayerPos();
        whipStartPos = { x: bossX, y: bossY };
        const padX = Math.max(layout.dispW * 0.34, 115);
        const padY = Math.max(layout.dispH * 0.38, 105);

        // Swim into whipping flank near the player, then TURN AROUND & physically rotate the entire body for a 120°+ whiplash snap!
        const playerOnLeft = target.x <= bossX;
        const flankOffsetX = (playerOnLeft ? 1 : -1) * Math.min(220 * layout.arenaScale, vw * 0.20);
        const flankOffsetY = (target.y > vh * 0.52 ? -42 : 42) * layout.arenaScale;
        whipTurnPos = {
          x: Math.max(padX, Math.min(vw - padX, target.x + flankOffsetX)),
          y: Math.max(padY, Math.min(vh - padY, target.y + flankOffsetY))
        };
        whipRecoverPos = {
          x: Math.max(padX, Math.min(vw - padX, layout.homeX + (playerOnLeft ? 70 : -70))),
          y: Math.max(padY, Math.min(vh - padY, layout.homeY + (Math.random() - 0.5) * 70))
        };

        // Initially swim TOWARD the flank facing the turn direction; mid-turn flips facing so TAIL points at player!
        bossFacing = whipTurnPos.x > bossX ? -1 : 1;
        whipDidTurnAround = false;
        whipSplashTriggered = false;
        whipFollowSplashTriggered = false;
        tailWhipTrail.length = 0;
        const expectedTailFacing = target.x <= whipTurnPos.x ? -1 : 1;
        whipRotSign = expectedTailFacing === -1 ? 1 : -1;
        whipWindupAngle = whipRotSign * 0.88; // ~50° full-body windup lifting curled tail overhead!
        whipSnapAngle = -whipRotSign * 1.24;  // ~71° opposite full-body snap (~121° physical whiplash sweep!)
        whipAimAngle = Math.atan2(target.y - whipTurnPos.y, target.x - whipTurnPos.x);

        tailWhipPhase = 'turn_coil';
        whipPhaseTimer = 0;
        whipPhaseDur = turnDur;
        const totalWarn = turnDur + glintDur;
        tailArcs.push({
          angle: whipAimAngle,
          radius: 185 * layout.arenaScale,
          life: totalWarn,
          maxLife: totalWarn,
          glintThreshold: turnDur / totalWarn
        });
      }

      function triggerPattern(pat) {
        if (isBossDead) return;
        clearDynamicEntities();
        executeThrottle = 0;
        attackBeat = 0;
        const ph = currentPhase || phases[0];
        const pp = getPlayerPos();
        bossFacing = pp.x > bossX + 36 ? -1 : 1;

        if (pat === 'abyssal_pulse') {
          bossState = 'abyssal_pulse';
          animBank = 'roar';
          animIdx = 0;
          if (narrEl) { narrEl.innerText = 'DEEP CURRENT: ABYSSAL MAW & PHOTOPHORE PULSE'; narrEl.dataset.tone = 'abyss'; }
        } else if (pat === 'tidal_wave') {
          bossState = 'tidal_wave';
          animBank = 'sweep';
          animIdx = 0;
          if (narrEl) { narrEl.innerText = 'DEEP CURRENT: TIDAL MAW & FLUKE CLEAVE'; narrEl.dataset.tone = 'danger'; }
        } else if (pat === 'depth_charge') {
          bossState = 'depth_charge';
          animBank = 'barrage';
          animIdx = 0;
          if (narrEl) { narrEl.innerText = 'DEEP CURRENT: MAW-BELCHED ABYSSAL DEPTH CHARGES'; narrEl.dataset.tone = 'abyss'; }
        } else if (pat === 'tail_whip' || pat === 'harpoon_barrage') {
          bossState = 'tail_whip';
          animBank = 'tailwhip';
          animIdx = 0;
          whipBeat = 1;
          whipMaxBeats = ph.whipCombos || 1;
          const turnDur = Math.round(32 * ph.telegraphScale);
          const glintDur = Math.round(16 * ph.telegraphScale);
          beginTailWhipTurnAround(turnDur, glintDur);
          if (narrEl) { narrEl.innerText = 'DEEP CURRENT: TURN-AROUND TAIL WHIP SPLASH'; narrEl.dataset.tone = 'danger'; }
        }
      }

      function cleanseAndHalt() {
        if (isBossDead) return;
        isBossDead = true;
        clearDynamicEntities();
        bossAngle = 0;
        canvas.style.opacity = '0.24';
        if (progBar) progBar.style.width = '100%';
        if (narrEl) {
          narrEl.innerText = '"Sink, then… my coil sleepeth in cold silt…"';
          narrEl.dataset.tone = 'success';
        }
      }

      function resetEncounter() {
        computeLayout();
        isBossDead = false;
        prePhaseActive = false;
        gameTime = 0;
        standaloneTime = 0;
        forcedPhaseIdx = null;
        currentPhase = phases[0];
        bossState = 'idle';
        animBank = 'idle';
        animIdx = 0;
        bossX = layout.homeX;
        bossY = layout.homeY;
        targetBossX = layout.homeX;
        targetBossY = layout.homeY;
        bossFacing = 1;
        bossAngle = 0;
        peakWhipRotDeg = 0;
        nextAttackTime = 2.6;
        patternStepCount = 0;
        peakScreenShake = 0;
        clearDynamicEntities();
        canvas.classList.remove('ws-shattered');
        canvas.style.opacity = '1';
        if (progBar) progBar.style.width = '0%';
        if (narrEl) {
          narrEl.innerText = '"Thou disturbest the black lake beneath three peaks."';
          delete narrEl.dataset.tone;
        }
      }

      function readBossHpFrac() {
        const g = window.game;
        if (!g) return null;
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
        return null;
      }

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // Ambient deep-lake bioluminescent plankton motes drifting around Leviathan's body
        if (!isBossDead && Math.random() < 0.34 * step) {
          const bn = getBodyNodePos(Math.floor(Math.random() * 5));
          abyssSpores.push({
            x: bn.x + (Math.random() - 0.5) * 140,
            y: bn.y + (Math.random() - 0.5) * 90,
            vx: (Math.random() - 0.5) * 0.7,
            vy: -0.45 - Math.random() * 0.9,
            life: 40 + Math.random() * 24,
            maxLife: 64,
            cyan: Math.random() < 0.65
          });
        }
        for (let i = abyssSpores.length - 1; i >= 0; i--) {
          const d = abyssSpores[i];
          d.x += d.vx * step;
          d.y += d.vy * step;
          d.life -= step;
          const a = Math.max(0, d.life / d.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.78;
          fxCtx.fillStyle = d.cyan ? '#00ffee' : '#4197c7';
          fxCtx.beginPath();
          fxCtx.arc(d.x, d.y, 2.2, 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (d.life <= 0) abyssSpores.splice(i, 1);
        }

        // 1. Curved Bioluminescent Tail-Whip Splash Arc Telegraphs (anchored to whipping tail tip!)
        for (let i = tailArcs.length - 1; i >= 0; i--) {
          const arc = tailArcs[i];
          arc.life -= step;
          arc.elapsed = (arc.elapsed || 0) + step;
          const prog = 1 - Math.max(0, arc.life / arc.maxLife);
          const inGlint = prog >= (arc.glintThreshold || 0.68);
          const tl = getTailTipPos();
          const ppNow = getPlayerPos();
          const aim = Math.atan2(ppNow.y - tl.y, ppNow.x - tl.x);
          arc.angle = aim;
          const span = inGlint ? 1.18 : 0.72 + prog * 0.44;
          const rOuter = arc.radius * (0.78 + prog * 0.36);
          const rInner = rOuter * 0.34;

          fxCtx.save();
          // Translucent crescent tidal splash fan centered at tail tip
          const grad = fxCtx.createRadialGradient(tl.x, tl.y, rInner * 0.4, tl.x, tl.y, rOuter);
          if (inGlint) {
            grad.addColorStop(0, 'rgba(230, 255, 255, 0.34)');
            grad.addColorStop(0.65, 'rgba(0, 255, 238, 0.16)');
            grad.addColorStop(1, 'rgba(0, 180, 255, 0.0)');
          } else {
            grad.addColorStop(0, 'rgba(0, 255, 238, ' + (0.06 + prog * 0.12).toFixed(3) + ')');
            grad.addColorStop(0.70, 'rgba(0, 180, 255, ' + (0.03 + prog * 0.06).toFixed(3) + ')');
            grad.addColorStop(1, 'rgba(0, 120, 255, 0.0)');
          }
          fxCtx.beginPath();
          fxCtx.moveTo(tl.x, tl.y);
          fxCtx.arc(tl.x, tl.y, rOuter, aim - span * 0.5, aim + span * 0.5);
          fxCtx.closePath();
          fxCtx.fillStyle = grad;
          fxCtx.fill();

          // Sweeping dashed outer tidal arc
          fxCtx.setLineDash(inGlint ? [] : [12, 9]);
          fxCtx.strokeStyle = inGlint ? '#ffffff' : 'rgba(0, 255, 238, 0.75)';
          fxCtx.lineWidth = inGlint ? 3.0 : 1.8;
          fxCtx.beginPath();
          fxCtx.arc(tl.x, tl.y, rOuter, aim - span * 0.5, aim + span * 0.5);
          fxCtx.stroke();
          fxCtx.setLineDash([]);

          // Inner tightening wave arc converging toward whip release
          const rTight = inGlint ? rOuter * 0.88 : rOuter * (0.35 + prog * 0.55);
          fxCtx.strokeStyle = inGlint ? '#00ffee' : 'rgba(168, 255, 255, 0.55)';
          fxCtx.lineWidth = inGlint ? 2.2 : 1.3;
          fxCtx.beginPath();
          fxCtx.arc(tl.x, tl.y, rTight, aim - span * 0.45, aim + span * 0.45);
          fxCtx.stroke();

          // Pulsing tail-tip charge halo
          fxCtx.strokeStyle = inGlint ? '#ffffff' : '#00ffee';
          fxCtx.lineWidth = inGlint ? 2.6 : 1.6;
          fxCtx.beginPath();
          fxCtx.arc(tl.x, tl.y, Math.max(10, (inGlint ? 20 : 28 - prog * 12) * layout.arenaScale), 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();

          if (arc.life <= 0) tailArcs.splice(i, 1);
        }

        // 1b. Sweeping Curved Bioluminescent Whiplash Hydro-Ribbon Trail (tracks physically rotating tail tip!)
        for (let i = tailWhipTrail.length - 1; i >= 0; i--) {
          tailWhipTrail[i].life -= step;
          if (tailWhipTrail[i].life <= 0) tailWhipTrail.splice(i, 1);
        }
        if (tailWhipTrail.length >= 2) {
          fxCtx.save();
          fxCtx.lineCap = 'round';
          fxCtx.lineJoin = 'round';
          for (let i = 1; i < tailWhipTrail.length; i++) {
            const p0 = tailWhipTrail[i - 1];
            const p1 = tailWhipTrail[i];
            const frac = i / (tailWhipTrail.length - 1);
            const fade = Math.max(0, p1.life / p1.maxLife);
            const alpha = fade * (0.18 + 0.82 * frac);
            // Wide luminous aqua wake
            fxCtx.strokeStyle = 'rgba(0, 210, 255, ' + (alpha * 0.42).toFixed(3) + ')';
            fxCtx.lineWidth = Math.max(4, (14 + frac * 34) * layout.arenaScale * fade);
            fxCtx.beginPath();
            fxCtx.moveTo(p0.x, p0.y);
            fxCtx.lineTo(p1.x, p1.y);
            fxCtx.stroke();
            // Blazing cyan-white whip-crack core
            fxCtx.strokeStyle = 'rgba(210, 255, 255, ' + (alpha * 0.92).toFixed(3) + ')';
            fxCtx.lineWidth = Math.max(2, (4 + frac * 12) * layout.arenaScale * fade);
            fxCtx.beginPath();
            fxCtx.moveTo(p0.x, p0.y);
            fxCtx.lineTo(p1.x, p1.y);
            fxCtx.stroke();
          }
          fxCtx.restore();
        }

        // 1c. Explosive Abyssal Water-Splash Plumes & Droplet Arcs from Tail Whip!
        for (let i = splashPlumes.length - 1; i >= 0; i--) {
          const sp = splashPlumes[i];
          sp.x += sp.vx * step;
          sp.y += sp.vy * step;
          sp.vy += sp.gravity * step;
          sp.vx *= Math.pow(0.96, step);
          sp.life -= step;
          const a = Math.max(0, sp.life / sp.maxLife);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.92;
          fxCtx.fillStyle = sp.bright ? '#e8faff' : '#00ffee';
          fxCtx.beginPath();
          fxCtx.arc(sp.x, sp.y, Math.max(1.2, sp.r * (0.4 + 0.6 * a)), 0, Math.PI * 2);
          fxCtx.fill();
          fxCtx.restore();
          if (sp.life <= 0) splashPlumes.splice(i, 1);
        }

        // 2. Hydro Aiming Lanes (mouth-origin telegraphs)
        for (let i = hydroLanes.length - 1; i >= 0; i--) {
          const ln = hydroLanes[i];
          ln.life -= step;
          const prog = 1 - Math.max(0, ln.life / ln.maxLife);
          const near = prog > 0.72;
          const cosA = Math.cos(ln.angle);
          const sinA = Math.sin(ln.angle);
          const ex = ln.x0 + cosA * ln.length;
          const ey = ln.y0 + sinA * ln.length;
          const px = -sinA * ln.halfW;
          const py = cosA * ln.halfW;

          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(ln.x0 + px, ln.y0 + py);
          fxCtx.lineTo(ex + px, ey + py);
          fxCtx.lineTo(ex - px, ey - py);
          fxCtx.lineTo(ln.x0 - px, ln.y0 - py);
          fxCtx.closePath();
          fxCtx.fillStyle = near
            ? 'rgba(150, 255, 255, ' + (0.18 + (prog - 0.72) * 0.45).toFixed(3) + ')'
            : 'rgba(0, 220, 255, ' + (0.06 + prog * 0.12).toFixed(3) + ')';
          fxCtx.fill();
          fxCtx.strokeStyle = near ? '#ffffff' : (ln.color || '#00ffee');
          fxCtx.lineWidth = near ? 2.4 : 1.5;
          fxCtx.stroke();
          fxCtx.restore();

          if (ln.life <= 0) {
            if (typeof ln.onFire === 'function') ln.onFire(ln);
            hydroLanes.splice(i, 1);
          }
        }

        // 3. Expanding Sonar & Tidal Shockwave Rings
        for (let i = shockRings.length - 1; i >= 0; i--) {
          const r = shockRings[i];
          r.life -= step;
          const prog = 1 - Math.max(0, r.life / r.maxLife);
          const rad = r.r0 + (r.r1 - r.r0) * prog;
          const a = Math.max(0, 1 - prog);
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.90;
          fxCtx.strokeStyle = r.color || '#00ffee';
          fxCtx.lineWidth = Math.max(1.5, 6.0 * a);
          fxCtx.beginPath();
          fxCtx.arc(r.x, r.y, rad, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (r.life <= 0) shockRings.splice(i, 1);
        }

        // 4. Mouth & Gill Bioluminescent Muzzle Flashes
        for (let i = muzzleFlashes.length - 1; i >= 0; i--) {
          const mf = muzzleFlashes[i];
          mf.life -= step;
          const a = Math.max(0, mf.life / mf.maxLife);
          const rad = mf.maxR * (0.45 + 0.65 * (1 - a));
          fxCtx.save();
          fxCtx.globalAlpha = a * 0.72;
          fxCtx.fillStyle = mf.color || '#00ffee';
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

        // 5. Glint Star Sparks (delayed-gratification rush warning!)
        for (let i = glintSparks.length - 1; i >= 0; i--) {
          const g = glintSparks[i];
          g.life -= step;
          const a = Math.max(0, g.life / g.maxLife);
          const rad = g.maxR * Math.sin((1 - a) * Math.PI);
          fxCtx.save();
          fxCtx.translate(g.x, g.y);
          fxCtx.globalAlpha = a;
          fxCtx.strokeStyle = g.color || '#96ffff';
          fxCtx.lineWidth = 3.4;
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

        // 6. Bioluminescent Motion Trails
        for (let i = 0; i < mimics.length; i++) {
          const m = mimics[i];
          if (!m.trail || m.trail.length < 2) continue;
          fxCtx.save();
          fxCtx.beginPath();
          fxCtx.moveTo(m.trail[0].x, m.trail[0].y);
          for (let k = 1; k < m.trail.length; k++) fxCtx.lineTo(m.trail[k].x, m.trail[k].y);
          fxCtx.strokeStyle =
            m.kind === 'harpoon_barrage'
              ? 'rgba(150, 255, 255, 0.52)'
              : 'rgba(0, 220, 255, 0.42)';
          fxCtx.lineWidth = Math.max(2.5, m.w * 0.14);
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

        // Tick frame-scheduled delayed tasks
        for (let i = delayedTasks.length - 1; i >= 0; i--) {
          delayedTasks[i].life -= step;
          if (delayedTasks[i].life <= 0) {
            const fn = delayedTasks[i].fn;
            delayedTasks.splice(i, 1);
            if (typeof fn === 'function') fn();
          }
        }

        // Sync with parent Purgatory game if mounted
        if (window.game && typeof window.game.time === 'number') {
          if (!window.game.active && (isBossDead || gameTime > 0)) resetEncounter();
          else gameTime = window.game.time;
        } else {
          gameTime = standaloneTime;
        }

        const hpFrac = readBossHpFrac();
        if (hpFrac !== null && progBar) {
          progBar.style.width = ((1 - hpFrac) * 100).toFixed(1) + '%';
          if (hpFrac <= 0 && !isBossDead) cleanseAndHalt();
        } else if (progBar && !isBossDead) {
          progBar.style.width = Math.min(100, (gameTime / 420) * 100).toFixed(1) + '%';
        }

        if (canvas.classList.contains('ws-shattered') && !isBossDead) cleanseAndHalt();

        if (!isBossDead) {
          const activePhase = getActivePhase(hpFrac);
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            if (narrEl && bossState === 'idle') {
              narrEl.innerText = activePhase.text;
              delete narrEl.dataset.tone;
            }
          }

          const dens = activePhase.density;
          const spd = activePhase.speedScale;
          const tele = activePhase.telegraphScale;
          const pp = getPlayerPos();
          const padX = Math.max(layout.dispW * 0.36, 120);
          const padY = Math.max(layout.dispH * 0.42, 110);

          if (bossState === 'idle') {
            animBank = 'idle';
            animIdx = (animIdx + (0.20 + activePhase.idx * 0.03) * step) % DATA.banks.idle.length;
            // Graceful patrolling figure-8 deep-lake swim with subtle organic swimming pitch!
            const swimFreq = 0.42 + activePhase.idx * 0.07;
            const driftX = layout.homeX + Math.sin(gameTime * swimFreq) * Math.min(140, vw * 0.12);
            const driftY = layout.homeY + Math.sin(gameTime * swimFreq * 2) * Math.min(54, vh * 0.07);
            targetBossX = Math.max(padX, Math.min(vw - padX, driftX));
            targetBossY = Math.max(padY, Math.min(vh - padY, driftY));
            bossX += (targetBossX - bossX) * Math.min(1, 0.045 * step);
            bossY += (targetBossY - bossY) * Math.min(1, 0.045 * step);
            bossFacing = pp.x > bossX + 42 ? -1 : 1;
            const idlePitch = Math.cos(gameTime * swimFreq * 2) * 0.085 * bossFacing;
            bossAngle += (idlePitch - bossAngle) * Math.min(1, 0.08 * step);

          } else if (bossState === 'abyssal_pulse') {
            // ATTACK 1: ABYSSAL PULSE — Roar sonar nova erupting from MOUTH + BODY photophores (scales with phase!)
            animBank = 'roar';
            executeThrottle += step;
            const totalF = Math.round(78 * Math.max(0.76, tele));
            animIdx = Math.min(DATA.banks.roar.length - 1, Math.floor((executeThrottle / totalF) * DATA.banks.roar.length));
            const roarTargetAngle = Math.sin((executeThrottle / totalF) * Math.PI) * 0.15 * bossFacing;
            bossAngle += (roarTargetAngle - bossAngle) * Math.min(1, 0.14 * step);

            const beat1F = Math.round(22 * tele);
            if (attackBeat === 0 && executeThrottle >= beat1F) {
              attackBeat = 1;
              const m = getMouthPos();
              playSfx('roar');
              screenShake = Math.max(screenShake, 12 + activePhase.idx * 2);
              setFlash(0.55, m.x, m.y);
              spawnMuzzleFlash(m.x, m.y, 68, '#00ffee');
              shockRings.push({ x: m.x, y: m.y, r0: 18, r1: 280 * layout.arenaScale, life: 28, maxLife: 28, color: '#00ffee' });

              // Phase 1: 6 sparse orbs -> Phase 5: 16 dense rapid sonar orbs straight from MOUTH!
              const orbCount = Math.max(6, Math.round(9 * dens));
              const baseAng = Math.atan2(pp.y - m.y, pp.x - m.x);
              for (let k = 0; k < orbCount; k++) {
                const a = baseAng + (k / orbCount) * Math.PI * 2;
                spawnProjectile('abyssal_pulse', m.x, m.y, a, 7.2 * spd, { origin: 'mouth', trail: true });
              }
            }

            const beat2F = Math.round(48 * tele);
            if (attackBeat === 1 && executeThrottle >= beat2F) {
              attackBeat = 2;
              playSfx('wave');
              // Secondary photophore eruption from articulated BODY spine nodes (more nodes & dual waves in later phases!)
              const stepB = activePhase.idx === 0 ? 2 : 1;
              for (let b = 0; b < 5; b += stepB) {
                const bp = getBodyNodePos(b);
                spawnMuzzleFlash(bp.x, bp.y, 34, '#00d4b4');
                shockRings.push({ x: bp.x, y: bp.y, r0: 10, r1: 110 * layout.arenaScale, life: 20, maxLife: 20, color: '#00d4b4' });
                const angToP = Math.atan2(pp.y - bp.y, pp.x - bp.x);
                spawnProjectile('abyssal_pulse', bp.x, bp.y, angToP + (b - 2) * 0.14, 6.4 * spd, { origin: 'body', trail: true });
                if (activePhase.idx >= 2) {
                  spawnProjectile('abyssal_pulse', bp.x, bp.y, angToP + Math.PI + (b - 2) * 0.14, 5.2 * spd, { origin: 'body' });
                }
              }
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }

          } else if (bossState === 'tidal_wave') {
            // ATTACK 2: TIDAL WAVE — Sweeping crescent hydro-blades from MOUTH + whipping TAIL FLUKE & BODY!
            animBank = 'sweep';
            executeThrottle += step;
            const totalF = Math.round(84 * Math.max(0.76, tele));
            animIdx = Math.min(DATA.banks.sweep.length - 1, Math.floor((executeThrottle / totalF) * DATA.banks.sweep.length));
            const sweepProg = executeThrottle / Math.max(1, totalF);
            const sweepRoll = Math.sin(sweepProg * Math.PI * 2) * 0.34 * bossFacing;
            bossAngle += (sweepRoll - bossAngle) * Math.min(1, 0.18 * step);

            const beat1F = Math.round(20 * tele);
            if (attackBeat === 0 && executeThrottle >= beat1F) {
              attackBeat = 1;
              const m = getMouthPos();
              const baseAng = Math.atan2(pp.y - m.y, pp.x - m.x);
              spawnGlint(m.x, m.y, 82, '#96ffff');
              // Phase 1: 3 wide arcs -> Phase 5: 7 dense cutting waves out of mouth
              const halfFan = activePhase.idx === 0 ? 1 : activePhase.idx <= 2 ? 2 : 3;
              const laneLife = Math.round(22 * tele);
              for (let k = -halfFan; k <= halfFan; k++) {
                hydroLanes.push({
                  x0: m.x,
                  y0: m.y,
                  angle: baseAng + k * (halfFan >= 3 ? 0.16 : 0.21),
                  length: Math.max(vw, vh) * 0.85,
                  halfW: 18 * layout.arenaScale,
                  life: laneLife,
                  maxLife: laneLife,
                  color: '#00ffee',
                  onFire: (ln) => {
                    const mNow = getMouthPos();
                    spawnProjectile('tidal_wave', mNow.x, mNow.y, ln.angle, 8.2 * spd, { origin: 'mouth', trail: true });
                    if (k === 0) {
                      playSfx('wave');
                      spawnMuzzleFlash(mNow.x, mNow.y, 62, '#00e5ff');
                      screenShake = Math.max(screenShake, 12 + activePhase.idx * 2);
                    }
                  }
                });
              }
            }

            const beat2F = Math.round(50 * tele);
            if (attackBeat === 1 && executeThrottle >= beat2F) {
              attackBeat = 2;
              const tl = getTailTipPos();
              const angToP = Math.atan2(pp.y - tl.y, pp.x - tl.x);
              playSfx('wave');
              screenShake = Math.max(screenShake, 14 + activePhase.idx * 2);
              spawnMuzzleFlash(tl.x, tl.y, 58, '#00ffee');
              spawnWaterSplashPlume(tl.x, tl.y, angToP, Math.round(12 * dens), layout.arenaScale);
              shockRings.push({ x: tl.x, y: tl.y, r0: 14, r1: 215 * layout.arenaScale, life: 24, maxLife: 24, color: '#00c8ff' });
              const tailHalf = activePhase.idx === 0 ? 1 : activePhase.idx <= 2 ? 2 : 3;
              for (let k = -tailHalf; k <= tailHalf; k++) {
                spawnProjectile('tidal_wave', tl.x, tl.y, angToP + k * 0.24, (7.0 + Math.abs(k) * 0.32) * spd, { origin: 'tail', trail: true });
              }
              if (activePhase.idx >= 1) {
                const midB = getBodyNodePos(2);
                spawnProjectile('tidal_wave', midB.x, midB.y, angToP - 0.42, 6.4 * spd, { origin: 'body' });
                spawnProjectile('tidal_wave', midB.x, midB.y, angToP + 0.42, 6.4 * spd, { origin: 'body' });
              }
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }

          } else if (bossState === 'depth_charge') {
            // ATTACK 3: DEPTH CHARGE — Zero random screen spawning! Homing mines belched straight from MOUTH & GILLS/BODY!
            animBank = 'barrage';
            executeThrottle += step;
            const totalF = Math.round(90 * Math.max(0.75, tele));
            animIdx = Math.min(DATA.banks.barrage.length - 1, Math.floor((executeThrottle / totalF) * DATA.banks.barrage.length));
            bossAngle += (Math.sin(executeThrottle * 0.22) * 0.11 * bossFacing - bossAngle) * Math.min(1, 0.14 * step);

            // Phase 1: 2 measured volleys -> Phase 3+: 3 volleys -> Phase 5: 4 dense rapid volleys!
            const volleyCount = activePhase.idx === 0 ? 2 : activePhase.idx <= 3 ? 3 : 4;
            for (let v = 0; v < volleyCount; v++) {
              const vf = Math.round((16 + (v * 64) / volleyCount) * Math.max(0.75, tele));
              if (attackBeat === v && executeThrottle >= vf) {
                attackBeat = v + 1;
                const m = getMouthPos();
                const gl = getGillsPos();
                const baseAng = Math.atan2(pp.y - m.y, pp.x - m.x);
                playSfx('mine');
                screenShake = Math.max(screenShake, 9 + activePhase.idx * 2);
                spawnMuzzleFlash(m.x, m.y, 56, '#00ffee');
                spawnMuzzleFlash(gl.x, gl.y, 38, '#00d4b4');
                shockRings.push({ x: m.x, y: m.y, r0: 12, r1: 155 * layout.arenaScale, life: 20, maxLife: 20, color: '#00ffee' });

                const mouthSpread = activePhase.idx === 0 ? 1 : activePhase.idx <= 2 ? 1 : 2;
                for (let k = -mouthSpread; k <= mouthSpread; k++) {
                  if (activePhase.idx === 0 && k === 0) continue; // 2 mines per volley in Phase 1
                  spawnProjectile('depth_charge', m.x, m.y, baseAng + k * 0.52, 6.0 * spd, {
                    origin: 'mouth',
                    homing: Math.round(145 + activePhase.idx * 16),
                    trail: true
                  });
                }
                if (activePhase.idx >= 1) {
                  const flankNode = getBodyNodePos((v % 4) + 1);
                  spawnProjectile('depth_charge', gl.x, gl.y, baseAng - 1.12, 5.2 * spd, { origin: 'gills', homing: 145 });
                  spawnProjectile('depth_charge', flankNode.x, flankNode.y, baseAng + 1.12, 5.2 * spd, { origin: 'body', homing: 145 });
                }
              }
            }

            if (executeThrottle >= totalF) {
              bossState = 'idle';
              animBank = 'idle';
              animIdx = 0;
            }

          } else if (bossState === 'tail_whip') {
            // ATTACK 4: TURN-AROUND TAIL WHIP SPLASH WITH HEAVY SCREENSHAKES!
            // 4-phase delayed-gratification sequence:
            //   turn_coil (swims into flank & flips facing so giant scythe tail faces player!) ->
            //   glint (frozen white-cyan tail glint hold!) ->
            //   whip (violent 140° tail whip splash + heavy screenshakes + hydro-waves from tail & body!) ->
            //   recover (silky fin settle & turn back to face player; chains combos in later phases!)
            animBank = 'tailwhip';
            executeThrottle += step;
            whipPhaseTimer += step;

            if (tailWhipPhase === 'turn_coil') {
              const p = Math.min(1, whipPhaseTimer / Math.max(1, whipPhaseDur));
              animIdx = Math.min(6, Math.floor(p * 6.99));
              // Smooth curved turn-around swim arc!
              const ease = 1 - Math.pow(1 - p, 2.2);
              const arcBulge = Math.sin(p * Math.PI) * 62 * layout.arenaScale;
              bossX = whipStartPos.x + (whipTurnPos.x - whipStartPos.x) * ease;
              bossY = whipStartPos.y + (whipTurnPos.y - whipStartPos.y) * ease - arcBulge;

              // Mid-swim TURN AROUND: flip bossFacing away from player so the coiled tail whips straight at player!
              if (!whipDidTurnAround && p >= 0.48) {
                whipDidTurnAround = true;
                bossFacing = pp.x <= bossX ? -1 : 1;
                whipRotSign = bossFacing === -1 ? 1 : -1;
                whipWindupAngle = whipRotSign * 0.88;
                whipSnapAngle = -whipRotSign * 1.24;
                playSfx('wave');
                const gl = getGillsPos();
                spawnWaterSplashPlume(gl.x, gl.y, whipAimAngle + Math.PI, 8, layout.arenaScale * 0.85);
                shockRings.push({ x: bossX, y: bossY, r0: 24, r1: 150 * layout.arenaScale, life: 18, maxLife: 18, color: '#4ae8e0' });
              }

              // Physical full-body rotational bank into turn -> coil upward into ~50° full-body windup!
              if (p < 0.48) {
                const bankT = p / 0.48;
                bossAngle = -whipRotSign * 0.26 * Math.sin(bankT * Math.PI);
              } else {
                const coilT = (p - 0.48) / 0.52;
                const coilEase = coilT * coilT * (3 - 2 * coilT);
                bossAngle = whipWindupAngle * coilEase;
              }
              peakWhipRotDeg = Math.max(peakWhipRotDeg, Math.abs(bossAngle * 180 / Math.PI));

              if (Math.random() < 0.25 * step) {
                const gl = getGillsPos();
                spawnProjectile('impact_bubble', gl.x, gl.y, whipAimAngle + Math.PI + (Math.random() - 0.5) * 0.9, 3.2, {
                  origin: 'gills',
                  life: 16
                });
              }

              if (whipPhaseTimer >= whipPhaseDur) {
                tailWhipPhase = 'glint';
                whipPhaseTimer = 0;
                whipPhaseDur = Math.max(10, Math.round(16 * tele));
                bossAngle = whipWindupAngle;
                const tl = getTailTipPos();
                playSfx('glint');
                spawnGlint(tl.x, tl.y, 138, '#ffffff');
                spawnMuzzleFlash(tl.x, tl.y, 68, '#96ffff');
                setFlash(0.45, tl.x, tl.y);
                shockRings.push({ x: tl.x, y: tl.y, r0: 14, r1: 175 * layout.arenaScale, life: 16, maxLife: 16, color: '#00ffee' });
              }
            } else if (tailWhipPhase === 'glint') {
              const p = Math.min(1, whipPhaseTimer / Math.max(1, whipPhaseDur));
              // Frozen taut delayed-gratification hold on peak C-hook coil frames 7..9 + tense full-body tremor!
              animIdx = 7 + Math.min(2, Math.floor(p * 3));
              bossX = whipTurnPos.x;
              bossY = whipTurnPos.y;
              bossAngle = whipWindupAngle + Math.sin(p * Math.PI * 6) * 0.045;
              peakWhipRotDeg = Math.max(peakWhipRotDeg, Math.abs(bossAngle * 180 / Math.PI));

              if (whipPhaseTimer >= whipPhaseDur) {
                tailWhipPhase = 'whip';
                whipPhaseTimer = 0;
                whipPhaseDur = Math.max(16, Math.round(22 * Math.max(0.78, tele)));
                whipSplashTriggered = false;
                whipFollowSplashTriggered = false;
                tailWhipTrail.length = 0;
                recordTailWhipTrailPoint();
              }
            } else if (tailWhipPhase === 'whip') {
              const p = Math.min(1, whipPhaseTimer / Math.max(1, whipPhaseDur));
              animIdx = 10 + Math.min(5, Math.floor(p * 6));
              // VIOLENT FULL-BODY PHYSICAL WHIPLASH ROTATION (~121° explosive snap + physical overshoot!)
              const snapE = 1 - Math.pow(1 - p, 3.2);
              bossAngle =
                whipWindupAngle +
                (whipSnapAngle - whipWindupAngle) * snapE -
                whipRotSign * 0.14 * Math.sin(p * Math.PI);
              peakWhipRotDeg = Math.max(peakWhipRotDeg, Math.abs(bossAngle * 180 / Math.PI));

              // Slight circular recoil lunge as the entire rotating Leviathan whips its tail through the water!
              const slam = Math.sin(p * Math.PI);
              bossX = whipTurnPos.x - Math.cos(whipAimAngle) * 38 * slam * layout.arenaScale;
              bossY = whipTurnPos.y - Math.sin(whipAimAngle) * 26 * slam * layout.arenaScale;

              // Record curved bioluminescent hydro-whiplash ribbon along the rotating tail tip!
              recordTailWhipTrailPoint();

              if (!whipSplashTriggered && p >= 0.15) {
                whipSplashTriggered = true;
                const tl = getTailTipPos();
                const aim = Math.atan2(pp.y - tl.y, pp.x - tl.x);
                playSfx('roar');
                playSfx('wave');
                // HEAVY IMPACT SCREENSHAKE!
                const impactShake = 28 + activePhase.idx * 3.5;
                screenShake = Math.max(screenShake, impactShake);
                peakScreenShake = Math.max(peakScreenShake, impactShake);
                setFlash(0.82, tl.x, tl.y);
                spawnMuzzleFlash(tl.x, tl.y, 98, '#ffffff');
                shockRings.push({ x: tl.x, y: tl.y, r0: 22, r1: 320 * layout.arenaScale, life: 28, maxLife: 28, color: '#00ffee' });
                shockRings.push({ x: tl.x, y: tl.y, r0: 12, r1: 225 * layout.arenaScale, life: 22, maxLife: 22, color: '#ffffff' });
                spawnWaterSplashPlume(tl.x, tl.y, aim, Math.round(32 + activePhase.idx * 8), layout.arenaScale * 1.2);

                // Massive tidal crescent splash fan erupting straight from the WHIPPING TAIL TIP!
                const waveHalf = activePhase.idx === 0 ? 1 : activePhase.idx <= 2 ? 2 : 3;
                for (let k = -waveHalf; k <= waveHalf; k++) {
                  spawnProjectile('tidal_wave', tl.x, tl.y, aim + k * 0.22, (8.0 + Math.abs(k) * 0.35) * spd, {
                    origin: 'tail',
                    trail: true
                  });
                }
                // High-velocity bone-fin splash lances sprayed from tail tip + rear body spine!
                const lanceCount = Math.max(2, Math.round(3 * dens));
                for (let j = 0; j < lanceCount; j++) {
                  const spread = lanceCount === 1 ? 0 : ((j / (lanceCount - 1)) - 0.5) * 0.56;
                  const srcNode = j % 2 === 0 ? tl : getBodyNodePos(4);
                  spawnProjectile('harpoon_barrage', srcNode.x, srcNode.y, aim + spread, 10.6 * spd, {
                    origin: j % 2 === 0 ? 'tail' : 'body',
                    trail: true
                  });
                }
                // Secondary splash burst droplets from mid/rear body flank!
                if (activePhase.idx >= 1) {
                  const rearB = getBodyNodePos(3);
                  spawnProjectile('abyssal_pulse', rearB.x, rearB.y, aim - 0.55, 6.2 * spd, { origin: 'body', trail: true });
                  spawnProjectile('abyssal_pulse', rearB.x, rearB.y, aim + 0.55, 6.2 * spd, { origin: 'body', trail: true });
                }
              }

              // Secondary follow-through water splash along the whiplash arc!
              if (!whipFollowSplashTriggered && p >= 0.48) {
                whipFollowSplashTriggered = true;
                const tl = getTailTipPos();
                const aim = Math.atan2(pp.y - tl.y, pp.x - tl.x);
                screenShake = Math.max(screenShake, 16 + activePhase.idx * 2);
                spawnWaterSplashPlume(tl.x, tl.y, aim + whipRotSign * 0.35, 16, layout.arenaScale);
                shockRings.push({ x: tl.x, y: tl.y, r0: 14, r1: 195 * layout.arenaScale, life: 20, maxLife: 20, color: '#96ffff' });
              }

              if (whipPhaseTimer >= whipPhaseDur) {
                tailWhipPhase = 'recover';
                whipPhaseTimer = 0;
                whipPhaseDur = Math.max(14, Math.round(18 * Math.max(0.8, tele)));
              }
            } else if (tailWhipPhase === 'recover') {
              const p = Math.min(1, whipPhaseTimer / Math.max(1, whipPhaseDur));
              animIdx = 16 + Math.min(3, Math.floor(p * 4));
              const ease = 1 - Math.pow(1 - p, 2);
              bossX = whipTurnPos.x + (whipRecoverPos.x - whipTurnPos.x) * ease * 0.55;
              bossY = whipTurnPos.y + (whipRecoverPos.y - whipTurnPos.y) * ease * 0.55;
              // Elastic damped physical spring recoil back to level swimming!
              bossAngle = whipSnapAngle * (1 - p) * Math.cos(p * Math.PI * 1.15);
              if (p < 0.35) recordTailWhipTrailPoint();
              if (p >= 0.58) {
                // Gracefully turn back around to face the player again!
                bossFacing = pp.x > bossX + 36 ? -1 : 1;
              }
              if (whipPhaseTimer >= whipPhaseDur) {
                bossAngle = 0;
                if (whipBeat < whipMaxBeats) {
                  whipBeat++;
                  beginTailWhipTurnAround(Math.round(24 * tele), Math.round(13 * tele));
                } else {
                  tailWhipPhase = 'idle';
                  bossState = 'idle';
                  animBank = 'idle';
                  animIdx = 0;
                }
              }
            }
          }

          // Autonomous phase-scaled attack cadence: slower at start -> rapid & relentless in later phases!
          if (bossState === 'idle' && gameTime >= nextAttackTime) {
            const cycle = ['abyssal_pulse', 'tidal_wave', 'tail_whip', 'depth_charge'];
            const nextPat = cycle[patternStepCount % cycle.length];
            patternStepCount++;
            triggerPattern(nextPat);
            nextAttackTime = gameTime + activePhase.cooldown + (activePhase.idx === 0 ? 1.8 : activePhase.idx === 1 ? 1.2 : 0.65);
          }
        }

        // Render Current Rigged Deep Current ASCII Frame with seamless elliptical bioluminescent aura (zero rectangular edge clipping!)
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);
        ctx.save();
        ctx.translate(BASE_W * 0.48, BASE_H * 0.50);
        ctx.scale(1.0, BASE_H / BASE_W);
        const auraR = BASE_W * 0.46;
        const auraG = ctx.createRadialGradient(-BASE_W * 0.04, 0, BASE_W * 0.04, 0, 0, auraR);
        if (bossState === 'tail_whip' && (tailWhipPhase === 'glint' || tailWhipPhase === 'whip')) {
          auraG.addColorStop(0, 'rgba(200, 255, 255, 0.30)');
          auraG.addColorStop(0.42, 'rgba(0, 255, 238, 0.16)');
          auraG.addColorStop(0.85, 'rgba(0, 120, 255, 0.03)');
          auraG.addColorStop(1, 'rgba(0, 80, 180, 0)');
        } else {
          auraG.addColorStop(0, 'rgba(0, 255, 238, 0.14)');
          auraG.addColorStop(0.46, 'rgba(0, 140, 230, 0.07)');
          auraG.addColorStop(0.84, 'rgba(0, 90, 180, 0.02)');
          auraG.addColorStop(1, 'rgba(0, 60, 140, 0)');
        }
        ctx.fillStyle = auraG;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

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
        const nextTransform = 'translate(-50%, -50%) rotate(' + bossAngle.toFixed(4) + 'rad)';
        if (canvas.style.left !== nextLeft) canvas.style.left = nextLeft;
        if (canvas.style.top !== nextTop) canvas.style.top = nextTop;
        if (canvas.style.transform !== nextTransform) canvas.style.transform = nextTransform;

        canvas.setAttribute('data-ws-bx', String(Math.round(bossX)));
        canvas.setAttribute('data-ws-by', String(Math.round(bossY)));
        canvas.setAttribute('data-ws-bw', String(Math.round(layout.dispW * 0.88)));
        canvas.setAttribute('data-ws-bh', String(Math.round(layout.dispH * 0.78)));

        if (flashAmt > 0.005) {
          flashAmt *= Math.pow(0.86, step);
          document.documentElement.style.setProperty('--flash', flashAmt.toFixed(3));
        } else if (flashAmt !== 0) {
          flashAmt = 0;
          document.documentElement.style.setProperty('--flash', '0');
        }

        // Update Active Projectiles
        const playerNow = getPlayerPos();
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          m.age += step;
          m.scale += (m.targetScale - m.scale) * Math.min(1, 0.18 * step);

          if (m.friction !== 1.0) {
            const f = Math.pow(m.friction, step);
            m.vx *= f;
            m.vy *= f;
          }

          if (m.homing > 0 && m.age > 14) {
            m.homing -= step;
            const angToP = Math.atan2(playerNow.y - m.y, playerNow.x - m.x);
            m.vx += Math.cos(angToP) * 0.24 * step;
            m.vy += Math.sin(angToP) * 0.24 * step;
            const maxSpd = 8.4 * layout.arenaScale;
            const mag = Math.hypot(m.vx, m.vy);
            if (mag > maxSpd) {
              m.vx = (m.vx / mag) * maxSpd;
              m.vy = (m.vy / mag) * maxSpd;
            }
          }

          m.x += m.vx * step;
          m.y += m.vy * step;
          if (m.spin) m.angle += m.spin * step;
          else if (m.kind === 'harpoon_barrage' || m.kind === 'tidal_wave') {
            m.angle = Math.atan2(m.vy, m.vx);
          }

          if (m.trail) {
            m.trail.push({ x: m.x, y: m.y });
            if (m.trail.length > 9) m.trail.shift();
          }

          if (m.life < 24) {
            m.el.style.opacity = Math.max(0, m.life / 24).toFixed(3);
          }

          const ox = m.w * 0.5;
          const oy = m.h * 0.5;
          m.el.style.transform =
            'translate3d(' + (m.x - ox).toFixed(1) + 'px,' + (m.y - oy).toFixed(1) + 'px,0) scale(' + m.scale.toFixed(3) + ') rotate(' + m.angle.toFixed(3) + 'rad)';

          m.life -= step;
          if (m.life <= 0 || m.x < -220 || m.x > vw + 220 || m.y < -220 || m.y > vh + 220) {
            if (m.el && m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }

        drawArenaFx(step);
      }

      // Studio Parent Command Bridge
      window.addEventListener('message', (ev) => {
        const msg = ev.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') resetEncounter();
        else if (msg.cmd === 'ABYSSAL_PULSE') { if (isBossDead) resetEncounter(); triggerPattern('abyssal_pulse'); }
        else if (msg.cmd === 'TIDAL_WAVE') { if (isBossDead) resetEncounter(); triggerPattern('tidal_wave'); }
        else if (msg.cmd === 'DEPTH_CHARGE') { if (isBossDead) resetEncounter(); triggerPattern('depth_charge'); }
        else if (msg.cmd === 'TAIL_WHIP' || msg.cmd === 'HARPOON_BARRAGE') { if (isBossDead) resetEncounter(); triggerPattern('tail_whip'); }
      });

      window.__bossArenaDebug = {
        setPhase(idx) {
          forcedPhaseIdx = Math.max(0, Math.min(phases.length - 1, Math.floor(idx)));
          currentPhase = phases[forcedPhaseIdx];
          return currentPhase;
        },
        getState() {
          const ph = currentPhase || phases[0];
          return {
            bossState,
            tailWhipPhase,
            whipDidTurnAround,
            animBank,
            animIdx: Math.floor(animIdx),
            bossX: Math.round(bossX),
            bossY: Math.round(bossY),
            bossFacing,
            bossAngle: Number(bossAngle.toFixed(3)),
            bossAngleDeg: Number(((bossAngle * 180) / Math.PI).toFixed(1)),
            peakWhipRotDeg: Number(peakWhipRotDeg.toFixed(1)),
            tailWhipTrailLen: tailWhipTrail.length,
            dispW: layout.dispW,
            dispH: layout.dispH,
            vw,
            vh,
            gameTime: Number(gameTime.toFixed(2)),
            phaseIndex: ph.idx,
            phaseName: ph.name,
            phaseCooldown: ph.cooldown,
            phaseDensity: ph.density,
            phaseSpeedScale: ph.speedScale,
            screenShake: Number(screenShake.toFixed(2)),
            peakScreenShake: Number(peakScreenShake.toFixed(2)),
            isBossDead,
            mimicCount: mimics.length,
            tailArcCount: tailArcs.length,
            splashPlumeCount: splashPlumes.length,
            hydroLaneCount: hydroLanes.length,
            shockRingCount: shockRings.length,
            lastSpawnOrigin,
            spawnedFromMouthOrBodyCount,
            offBodySpawnCount,
            mouthPos: getMouthPos(),
            gillsPos: getGillsPos(),
            tailTipPos: getTailTipPos(),
            frameCounts: {
              idle: DATA.banks.idle.length,
              tailwhip: DATA.banks.tailwhip.length,
              roar: DATA.banks.roar.length,
              sweep: DATA.banks.sweep.length,
              barrage: DATA.banks.barrage.length
            },
            narrative: narrEl ? narrEl.innerText : ''
          };
        }
      };

      requestAnimationFrame(drawBoss);
    })();
  </script>
</body>
</html>
`;
}
