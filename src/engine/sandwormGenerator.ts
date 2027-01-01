import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';

/**
 * 16-ink Glass-Trench Nidhogg palette (original Dune × Depthkeeper fusion):
 * 0..5  : Deep volcanic sandstone shadow -> weathered ochre -> sunlit desert bone ridge
 * 6..8  : Sun-bleached crystalline bore-teeth & razor fang highlights
 * 9..11 : Fulgurite glass-cyan trench cables, resonance frills & bioluminescent rib-vents
 * 12..15: Molten spice-amber furnace throat, hazard fissure glow & incandescent core glints
 */
export const SANDWORM_INKS: readonly string[] = [
  '#3D2516', // 0: deep crevice sandstone shadow
  '#633C22', // 1: dark shale carapace
  '#8C5934', // 2: weathered Arrakis sandstone
  '#B57D4C', // 3: warm sunlit sandstone plate
  '#D9A86C', // 4: bright dune-gold ridge crest
  '#F2D6A2', // 5: sun-bleached carapace highlight
  '#BFA98A', // 6: inner bore-tooth root
  '#E5D4B3', // 7: crystalline tooth body
  '#FFF8E7', // 8: razor ivory fang tip / specular glint
  '#1C7C8C', // 9: dark fulgurite trench cable
  '#2FD4DF', // 10: luminous fulgurite cyan frill / seam
  '#A6FFF8', // 11: incandescent glass-lightning arc
  '#A84312', // 12: deep molten ash ember
  '#E86F1C', // 13: glowing spice-furnace fissure
  '#FFA938', // 14: blazing amber vortex / sand spark
  '#FFE999', // 15: white-hot furnace throat core
] as const;

export const SANDWORM_TXT_COLS = 136;
export const SANDWORM_TXT_ROWS = 62;
export const SANDWORM_TXT_FRAMES = 48;

export interface LeviathanAsciiFrame {
  cols: number;
  rows: number;
  lines: string[];
  inkCodes: Uint8Array;
  nonSpaceCount: number;
}

const DENSITY_RAMP = ".,:;~-+*=!?/\\|()<>[]{}cszxoLCVYAZUOKRXHN%$8BQWM&#@";

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function pickDensityChar(shade: number): string {
  const idx = Math.max(
    0,
    Math.min(DENSITY_RAMP.length - 1, Math.round(clamp01(shade) * (DENSITY_RAMP.length - 1)))
  );
  return DENSITY_RAMP[idx];
}

function pickContourChar(nx: number, ny: number, shade: number): string {
  const ang = Math.atan2(ny, nx);
  const tan = ((ang + Math.PI * 0.5) % Math.PI + Math.PI) % Math.PI;
  if (shade < 0.28) {
    if (tan < 0.3 || tan > Math.PI - 0.3) return '~';
    if (tan < 1.15) return '`';
    if (tan < 1.95) return ':';
    return "'";
  }
  if (tan < 0.25 || tan > Math.PI - 0.25) return shade > 0.65 ? '=' : '-';
  if (tan < 0.92) return '\\';
  if (tan < 1.32) return shade > 0.55 ? ')' : '|';
  if (tan < 1.82) return '|';
  if (tan < 2.22) return shade > 0.55 ? '(' : '|';
  return '/';
}

/**
 * Pure-TypeScript multi-organ ASCII rasterizer for the 48-frame `.txt` export.
 * Renders the original **Glass-Trench Nidhogg** (4 hinged splitting jaw-petals,
 * 3 counter-rotating bore-tooth rings, 6 waving anchor-cables, 26 undulating
 * armored spine segments with serrated dorsal fins & ventral digging claws,
 * and cascading sandfalls) strictly in crisp 7-bit ASCII characters — matching
 * the exact art direction & `--- <n>` format of the other master boss `.txt`s.
 */
export function renderLeviathanAsciiFrame(
  phase: number,
  cols: number = SANDWORM_TXT_COLS,
  rows: number = SANDWORM_TXT_ROWS
): LeviathanAsciiFrame {
  const total = cols * rows;
  const chars = new Array<string>(total).fill(' ');
  const inks = new Uint8Array(total).fill(255);
  const zBuf = new Float32Array(total).fill(-1e9);

  // Character aspect ratio correction (monospace cells are ~2x taller than wide)
  const ASPECT = 0.52;
  const tau = phase * Math.PI * 2;
  const jawOpen = 0.32 + 0.56 * (0.5 + 0.5 * Math.sin(tau));
  const enraged = jawOpen > 0.62 ? (jawOpen - 0.62) / 0.26 : 0;

  const plot = (c: number, r: number, ch: string, ink: number, z: number) => {
    const ic = Math.round(c);
    const ir = Math.round(r);
    if (ic < 1 || ic >= cols - 1 || ir < 1 || ir >= rows - 1) return;
    const idx = ir * cols + ic;
    if (z >= zBuf[idx]) {
      zBuf[idx] = z;
      chars[idx] = ch;
      inks[idx] = ink;
    }
  };

  // Build 26-segment graceful sweeping S-coil spine (never bunched into a blob)
  const NUM_SEGS = 26;
  const spine: Array<{ x: number; y: number; ang: number; rad: number; z: number }> = [];
  const headX = cols * 0.25 + Math.cos(tau) * 2.0;
  const headY = rows * 0.44 + Math.sin(tau * 2) * 1.6;

  for (let i = 0; i < NUM_SEGS; i++) {
    const u = i / (NUM_SEGS - 1);
    const wave = Math.sin(u * Math.PI * 2.1 - tau) * (4.5 + u * 6.0);
    const arch = Math.sin(u * Math.PI * 1.45) * -13.0;
    const sx = headX + u * cols * 0.64 + Math.sin(u * Math.PI * 2.0) * 5.0;
    const sy = headY + arch + wave * 0.52 + u * 9.5;
    const breath = 1 + 0.08 * Math.sin(tau * 2 - i * 0.55);
    const rad = (5.4 * (1 - u * 0.70) + 1.4) * breath;
    const depth = 100 - i * 2.6 + Math.cos(u * Math.PI * 2.1 - tau) * 5;
    spine.push({ x: sx, y: sy, ang: 0, rad, z: depth });
  }
  for (let i = 0; i < NUM_SEGS; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(NUM_SEGS - 1, i + 1)];
    spine[i].ang = Math.atan2(prev.y - next.y, prev.x - next.x);
  }

  const dirGlyph = (dx: number, dy: number): string => {
    const adx = Math.abs(dx * ASPECT);
    const ady = Math.abs(dy);
    if (adx > ady * 2.1) return '-';
    if (ady > adx * 2.1) return '|';
    return dx * dy > 0 ? '\\' : '/';
  };

  // 1. Subtle ASCII dune floor ripples under the coils
  for (let c = 3; c < cols - 3; c++) {
    const ridge1 = Math.round(rows * 0.86 + Math.sin(c * 0.09 + tau) * 1.6);
    const ridge2 = Math.round(rows * 0.93 + Math.cos(c * 0.07 - tau) * 1.2);
    if ((c + Math.floor(phase * 24)) % 3 !== 0) {
      plot(c, ridge1, c % 5 === 0 ? '~' : '-', 1, -100);
    }
    if ((c + Math.floor(phase * 16)) % 4 === 0) {
      plot(c, ridge2, '.', 0, -100);
    }
  }

  // 2. Render 26 articulated armored body segments back-to-front with crisp inter-plate joints
  for (let i = NUM_SEGS - 1; i >= 1; i--) {
    const seg = spine[i];
    const rx = seg.rad / ASPECT;
    const ry = seg.rad;
    const cMin = Math.max(1, Math.floor(seg.x - rx - 2));
    const cMax = Math.min(cols - 2, Math.ceil(seg.x + rx + 2));
    const rMin = Math.max(1, Math.floor(seg.y - ry - 2));
    const rMax = Math.min(rows - 2, Math.ceil(seg.y + ry + 2));

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const dx = (c - seg.x) * ASPECT;
        const dy = r - seg.y;
        const dist = Math.hypot(dx, dy);
        const normR = dist / Math.max(0.8, seg.rad);
        const localAng = Math.atan2(dy, dx);
        const scallop = 0.08 * Math.cos(localAng * 6 + i * 0.7);
        if (normR > 1.0 + scallop) continue;

        const nx = dx / Math.max(0.8, seg.rad);
        const ny = dy / Math.max(0.8, seg.rad);
        const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, normR * normR)));
        const light = clamp01(-nx * 0.35 - ny * 0.65 + nz * 0.65);
        const jointRing = normR > 0.72 && normR < 0.85;
        const vent = i % 2 === 0 && normR > 0.42 && normR < 0.72 && Math.abs(ny) < 0.32;
        const rim = normR >= 0.85;

        let ch: string;
        let ink: number;
        if (vent) {
          const pulse = 0.5 + 0.5 * Math.sin(tau * 2 - i * 0.65);
          ch = pulse > 0.52 ? '*' : '=';
          ink = enraged > 0.35 ? 14 : pulse > 0.52 ? 11 : 10;
        } else if (rim) {
          ch = pickContourChar(nx, ny, light);
          ink = light > 0.68 ? 5 : light > 0.42 ? 3 : 1;
        } else if (jointRing) {
          ch = ':';
          ink = 0;
        } else {
          const tex = (hash2(c + i * 3, r) - 0.5) * 0.14;
          const shade = clamp01(light + tex);
          ch = pickDensityChar(0.20 + shade * 0.76);
          ink = shade > 0.80 ? 5 : shade > 0.62 ? 4 : shade > 0.44 ? 3 : shade > 0.28 ? 2 : 1;
        }
        plot(c, r, ch, ink, seg.z + nz * 2.2);
      }
    }

    // Continuous Sculpted Dorsal Fin-Spines riding the upper ridge
    const finLen = seg.rad * (0.78 + 0.24 * Math.sin(tau * 2 - i * 0.5));
    const finAng = seg.ang - Math.PI * 0.5;
    const finSteps = Math.max(4, Math.round(finLen * 2.2));
    for (let s = 1; s <= finSteps; s++) {
      const ft = s / finSteps;
      const fx = seg.x + (Math.cos(finAng) * (seg.rad * 0.88 + ft * finLen)) / ASPECT;
      const fy = seg.y + Math.sin(finAng) * (seg.rad * 0.88 + ft * finLen);
      const ch = s === finSteps ? '^' : dirGlyph(Math.cos(finAng) / ASPECT, Math.sin(finAng));
      plot(fx, fy, ch, ft > 0.65 ? (enraged > 0.3 ? 14 : 11) : 4, seg.z + 1.4);
    }

    // Continuous Articulated Ventral Digging-Claws paddling along the belly
    if (i % 2 === 1 && i < NUM_SEGS - 3) {
      const clawPhase = Math.sin(tau * 2 - i * 0.75) * 0.42;
      const cAng = seg.ang + Math.PI * 0.5 + clawPhase;
      for (let k = 1; k <= 6; k++) {
        const kt = k / 6;
        const cx = seg.x + (Math.cos(cAng) * (seg.rad * 0.88 + kt * 3.4)) / ASPECT;
        const cy = seg.y + Math.sin(cAng) * (seg.rad * 0.88 + kt * 3.4);
        const ch = k === 6 ? '>' : dirGlyph(Math.cos(cAng) / ASPECT, Math.sin(cAng));
        plot(cx, cy, ch, k >= 5 ? 8 : 3, seg.z - 0.5);
      }
    }
  }

  // Forked Barbed Scorpion-Anchor Tail
  const tail = spine[NUM_SEGS - 1];
  for (let fork = -1; fork <= 1; fork += 2) {
    const fAng = tail.ang + Math.PI + fork * (0.44 + 0.16 * Math.sin(tau * 2));
    for (let s = 1; s <= 10; s++) {
      const d = s * 0.75;
      const tx = tail.x + (Math.cos(fAng) * d) / ASPECT;
      const ty = tail.y + Math.sin(fAng) * d;
      plot(tx, ty, s === 10 ? (fork < 0 ? '^' : 'v') : dirGlyph(Math.cos(fAng) / ASPECT, Math.sin(fAng)), s >= 8 ? 11 : 10, tail.z + 1);
    }
  }

  // 3. 6 Continuous Depthkeeper Anchor-Cables & Fulgurite Resonance Frills off the collar
  const neck = spine[2];
  for (let strand = 0; strand < 6; strand++) {
    const side = strand < 3 ? -1 : 1;
    const idxInSide = strand % 3;
    const baseAng = neck.ang + Math.PI + side * (0.44 + idxInSide * 0.34);
    const cableLen = 13 + idxInSide * 4;
    const steps = Math.round(cableLen * 2.4);
    let prevX = neck.x + (Math.cos(baseAng) * neck.rad * 0.85) / ASPECT;
    let prevY = neck.y + Math.sin(baseAng) * neck.rad * 0.85;
    for (let step = 1; step <= steps; step++) {
      const u = step / steps;
      const dist = neck.rad * 0.85 + u * cableLen;
      const whip = Math.sin(u * 4.4 - tau * 2 + strand * 1.1) * (0.8 + u * 3.8);
      const sx = neck.x + (Math.cos(baseAng) * dist - Math.sin(baseAng) * whip) / ASPECT;
      const sy = neck.y + Math.sin(baseAng) * dist + Math.cos(baseAng) * whip;
      const isHook = step === steps;
      const isNode = step % 7 === 0;
      const ch = isHook ? (side < 0 ? 'J' : 'L') : isNode ? '*' : dirGlyph(sx - prevX, sy - prevY);
      const ink = isHook ? 8 : isNode ? 11 : strand % 2 === 0 ? 10 : 9;
      plot(sx, sy, ch, ink, neck.z + (side < 0 ? 5 : -4));
      prevX = sx;
      prevY = sy;
    }
  }

  // 4. Inner Counter-Rotating Spiral Bore-Maw & Fulgurite Furnace Throat (Head Core)
  const head = spine[0];
  const mawRad = 5.8 + jawOpen * 2.6;
  const rxHead = mawRad / ASPECT;
  for (let r = Math.floor(head.y - mawRad - 2); r <= Math.ceil(head.y + mawRad + 2); r++) {
    for (let c = Math.floor(head.x - rxHead - 2); c <= Math.ceil(head.x + rxHead + 2); c++) {
      const dx = (c - head.x) * ASPECT;
      const dy = r - head.y;
      const dist = Math.hypot(dx, dy);
      const nr = dist / mawRad;
      if (nr > 1.0) continue;
      const ang = Math.atan2(dy, dx);

      if (nr < 0.34) {
        const swirl = Math.sin(ang * 4 - tau * 3 + nr * 8);
        const ch = nr < 0.16 ? '@' : swirl > 0.25 ? '*' : ':';
        const ink = nr < 0.18 ? 15 : swirl > 0.25 ? 14 : 12;
        plot(c, r, ch, ink, 220);
      } else {
        const ring = nr < 0.56 ? 0 : nr < 0.79 ? 1 : 2;
        const spin = ring === 1 ? -tau * 2 : tau * 2;
        const teethFreq = ring === 0 ? 10 : ring === 1 ? 16 : 22;
        const toothWave = Math.sin(ang * teethFreq + spin + nr * 3.0);
        if (toothWave > 0.10) {
          const deg = ((ang * 180) / Math.PI + 360) % 180;
          const ch =
            deg < 24 || deg > 156 ? '-' : deg < 66 ? '\\' : deg < 114 ? '|' : '/';
          const ink = ring === 2 ? 11 : ring === 1 ? 8 : 14;
          plot(c, r, ch, ink, 224 + ring);
        } else {
          // Dark obsidian gap so spinning teeth pop crisply!
          plot(c, r, ' ', 0, 221);
        }
      }
    }
  }

  // 5. Four Long Curved Scissor-Blade Splitting Armored Mandibles (Quad-Jaw Crown!)
  const petalAngles = [
    -Math.PI * 0.75,
    -Math.PI * 0.25,
    Math.PI * 0.25,
    Math.PI * 0.75,
  ];
  petalAngles.forEach((baseA, pIdx) => {
    const spreadDist = 4.6 + jawOpen * 4.4;
    const flutter = Math.sin(tau * 2 + pIdx * 1.57) * 0.08;
    const a = baseA + flutter;
    const px = head.x + (Math.cos(a) * spreadDist) / ASPECT;
    const py = head.y + Math.sin(a) * spreadDist;
    const pLen = 6.8;
    const pWid = 3.2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);

    for (let u = -pLen; u <= pLen; u += 0.5) {
      const taper = 1 - Math.pow(Math.abs(u / pLen), 1.25) * 0.80;
      const hw = pWid * taper;
      const bend = (u / pLen) * (u / pLen) * 1.15 * (pIdx % 2 === 0 ? 1 : -1);
      for (let v = -hw; v <= hw; v += 0.5) {
        const lx = u * ca - (v + bend) * sa;
        const ly = u * sa + (v + bend) * ca;
        const gc = px + lx / ASPECT;
        const gr = py + ly;
        const edge = Math.abs(v) > hw * 0.65 || Math.abs(u) > pLen * 0.82;
        const innerFang = u < -pLen * 0.32 && Math.abs(v) < hw * 0.88;
        const rune = Math.abs(v) < 0.55 && Math.abs(u) < pLen * 0.58;
        const light = clamp01(0.65 - ly * 0.08 - lx * 0.04);

        let ch: string;
        let ink: number;
        if (innerFang) {
          ch = Math.abs(ca) > Math.abs(sa) ? (ca > 0 ? '<' : '>') : (sa > 0 ? '^' : 'v');
          ink = 8;
        } else if (rune) {
          ch = enraged > 0.35 ? '*' : '=';
          ink = enraged > 0.35 ? 14 : 11;
        } else if (edge) {
          ch = pickContourChar(lx, ly, light);
          ink = light > 0.58 ? 5 : 3;
        } else {
          ch = pickDensityChar(0.30 + light * 0.62);
          ink = light > 0.72 ? 5 : light > 0.52 ? 4 : light > 0.34 ? 3 : 2;
        }
        plot(gc, gr, ch, ink, 240 + (innerFang ? 6 : 0));
      }
    }
  });

  // 6. Cascading Pure-ASCII Sand & Fulgurite Ash Waterfalls pouring from the lower jaws
  const sandGlyphs = [':', '.', ';', '|', ',', "'"];
  for (let s = 0; s < 28; s++) {
    const streamX = head.x - 10 + (s / 27) * 20 + Math.sin(s * 1.9 + tau) * 1.2;
    const fallOffset = ((phase * 28 + s * 3.7) % 18);
    const streamY = head.y + 6 + fallOffset;
    if (streamY < rows - 2) {
      plot(
        streamX,
        streamY,
        sandGlyphs[(s + Math.floor(phase * 48)) % sandGlyphs.length],
        s % 5 === 0 ? 14 : 4,
        255
      );
    }
  }

  // Pack rows & count glyphs
  const lines: string[] = [];
  let nonSpaceCount = 0;
  for (let r = 0; r < rows; r++) {
    let rowStr = '';
    for (let c = 0; c < cols; c++) {
      const ch = chars[r * cols + c];
      if (ch !== ' ') nonSpaceCount++;
      rowStr += ch;
    }
    lines.push(rowStr);
  }

  return { cols, rows, lines, inkCodes: inks, nonSpaceCount };
}

/**
 * Generates the 48-frame pure-7-bit-ASCII `.txt` asset (`--- 0` .. `--- 47`,
 * fully compatible with `parseGriffinTxt` and stylized identically to the other
 * master boss `.txt` sprites).
 */
export function generateSandwormTxt48(
  frameCount: number = SANDWORM_TXT_FRAMES,
  cols: number = SANDWORM_TXT_COLS,
  rows: number = SANDWORM_TXT_ROWS
): string {
  const blocks: string[] = [];
  for (let f = 0; f < frameCount; f++) {
    const frame = renderLeviathanAsciiFrame(f / frameCount, cols, rows);
    blocks.push(`--- ${f}\n${frame.lines.join('\n')}`);
  }
  return blocks.join('\n') + '\n';
}

export interface GenerateSandwormHtmlOptions {
  bossTitle?: string;
  bossSubtitle?: string;
}

/**
 * Emits standalone `Depthkeeper_Sandworm.html`:
 * - **Zero solid painted shapes / zero rotated chunks**: renders the entire boss,
 *   sandfalls, sinkholes, dune ridges, and attacks onto a unified, razor-sharp
 *   upright monospace ASCII character grid (`156 × 66`) at 60 FPS!
 * - **Creative Original Boss**: *Depthkeeper — Glass-Trench Nidhogg*, featuring:
 *   4 independently hinged splitting mandible petals, 3 counter-rotating spiral
 *   bore-tooth rings around a molten spice-fulgurite throat, 6 independently
 *   whipping Depthkeeper anchor-cables, 28 peristaltic armored spine segments
 *   with dorsal fin-spines, paddling ventral digging-claws, pulsing fulgurite
 *   rib-vents, and a forked barbed stinger-tail.
 * - **All 4 Upgraded Depthkeeper Attacks + Locked Telegraphs**:
 *   `SAND_BURROW`, `MAW_DEVOUR`, `SHALE_VOLLEY`, `DUNE_COLLAPSE`
 * - **Full Purgatory / Depthkeeper Contracts**:
 *   15 original Depthkeeper lore quotes in `WPBossStory`, `WPBossLoading`,
 *   `WPBossTime`, procedural Web Audio `WPBossAudio`, `ws-shattered`, `MIMIC_CORE`,
 *   `purgatory-boss-reset`, and `BOSS_ARENA_CMD`.
 */
export function generateSandwormBossHtml(
  options: GenerateSandwormHtmlOptions = {}
): string {
  const title = options.bossTitle ?? 'Depthkeeper — Glass-Trench Nidhogg';
  const subtitle = options.bossSubtitle ?? 'Four-Jawed Dune-Anchor Leviathan';
  const safeTitle = escapeHtmlText(title);
  const safeSubtitle = escapeHtmlText(subtitle);

  const phases = [
    {
      time: 0,
      text: '"No hell lieth down here—only packed ash and cable."',
      pattern: 'gear_spit',
      cooldown: 6.0,
      speed: 0.65,
    },
    {
      time: 30,
      text: '"I coil fast lest the whole shell bleed dry."',
      pattern: 'devour',
      cooldown: 7.2,
      speed: 0.75,
    },
    {
      time: 60,
      text: '"Thou diggest toward ruin with thy blind blade."',
      pattern: 'burrow',
      cooldown: 8.5,
      speed: 0.85,
    },
    {
      time: 90,
      text: '"Hear the stone groan beneath my armored rings."',
      pattern: 'block_drop',
      cooldown: 5.0,
      speed: 0.95,
    },
    {
      time: 120,
      text: '"Even the deep trench dreadeth what lieth beyond."',
      pattern: 'gear_spit',
      cooldown: 4.2,
      speed: 1.05,
    },
    {
      time: 150,
      text: '"Begone! Stir not the anchor of Parataios!"',
      pattern: 'devour',
      cooldown: 6.5,
      speed: 1.15,
    },
    {
      time: 180,
      text: '"Khh! Thou chipped my buried sheath!"',
      pattern: 'burrow',
      cooldown: 7.4,
      speed: 1.25,
    },
    {
      time: 210,
      text: '"Rrah! Feel the trench quake at my wrath!"',
      pattern: 'block_drop',
      cooldown: 3.4,
      speed: 1.4,
    },
    {
      time: 240,
      text: '"Hngh—I shall crush thee between ash and iron!"',
      pattern: 'gear_spit',
      cooldown: 2.8,
      speed: 1.55,
    },
    {
      time: 270,
      text: '"Darest thou pry loose the spire\'s very spine?!"',
      pattern: 'devour',
      cooldown: 5.6,
      speed: 1.7,
    },
    {
      time: 300,
      text: '"AGHH—! My rings uncoil in agony!"',
      pattern: 'burrow',
      cooldown: 5.6,
      speed: 1.85,
    },
    {
      time: 330,
      text: '"Hrk… the floor shivereth beneath my belly…"',
      pattern: 'block_drop',
      cooldown: 2.4,
      speed: 2.0,
    },
    {
      time: 360,
      text: '"NGHH! Hold the shaft, or all drown!"',
      pattern: 'gear_spit',
      cooldown: 2.0,
      speed: 2.15,
    },
    {
      time: 390,
      text: '"Foolish stray… thou knowest not the leak…"',
      pattern: 'devour',
      cooldown: 4.2,
      speed: 2.3,
    },
    {
      time: 420,
      text: '"Downward… into cold dark… at last…"',
      pattern: 'burrow',
      cooldown: 4.2,
      speed: 2.5,
    },
  ];

  const payload = {
    meta: {
      creature: 'depthkeeper-nidhogg',
      title,
      subtitle,
      inks: SANDWORM_INKS,
      gridCols: 156,
      gridRows: 66,
      numSegments: 28,
      totalDuration: 420,
      introLine: '"Halt above the trench, stray. I bind the needle\'s root."',
      defeatLine: '"My grip slackeneth… in the ash-dark deep…"',
    },
    phases,
  };

  const payloadJson = safeJsonForScriptTag(JSON.stringify(payload));
  const faviconSvg =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#090706"/><path d="M32 6 L40 20 L32 26 L24 20 Z M58 32 L44 40 L38 32 L44 24 Z M32 58 L24 44 L32 38 L40 44 Z M6 32 L20 24 L26 32 L20 40 Z" fill="#D9A86C" stroke="#2FD4DF" stroke-width="2"/><circle cx="32" cy="32" r="9" fill="#090706" stroke="#FFA938" stroke-width="2.5"/><circle cx="32" cy="32" r="3.5" fill="#FFE999"/></svg>`
    );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link id="wp-boss-favicon" rel="icon" type="image/svg+xml" href="${faviconSvg}" />
  <title>${safeTitle} — ${safeSubtitle}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #070505;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      user-select: none;
    }
    #grid-canvas, #boss-canvas, #arena-fx {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    #grid-canvas { z-index: 1; pointer-events: none; }
    #boss-canvas { z-index: 2; }
    #arena-fx { z-index: 3; pointer-events: none; }
    #boss-canvas.ws-shattered {
      filter: grayscale(0.85) brightness(0.45);
      opacity: 0.32;
      transition: opacity 0.8s ease, filter 0.8s ease;
    }
    .vignette {
      position: fixed;
      inset: 0;
      z-index: 4;
      pointer-events: none;
      background: radial-gradient(ellipse at 50% 48%, transparent 52%, rgba(4, 3, 4, 0.78) 100%);
    }
    .matrix-image {
      position: fixed;
      top: 0;
      left: 0;
      pointer-events: auto;
      will-change: transform;
      transform-origin: center center;
      transition: opacity 0.5s;
    }
    .telegraph-ripple {
      position: fixed;
      border-radius: 50%;
      pointer-events: none;
      z-index: 10;
    }
    @keyframes erupt-telegraph {
      0% {
        transform: translate(-50%, -50%) scale(0.1);
        opacity: 0.85;
        border: 2px dashed #ff6600;
        background: transparent;
      }
      80% {
        background: rgba(255, 100, 0, 0.22);
        border: 4px dashed #ff3300;
      }
      100% {
        transform: translate(-50%, -50%) scale(2.4);
        opacity: 0;
        border: 8px solid rgba(255, 50, 0, 0);
        background: rgba(255, 50, 0, 0.45);
      }
    }
    @keyframes devour-telegraph {
      0% {
        transform: translate(-50%, -50%) scale(1.8);
        opacity: 0;
        border: 2px solid #00ffff;
      }
      100% {
        transform: translate(-50%, -50%) scale(0.12);
        opacity: 0.85;
        border: 8px solid #00ffff;
        background: rgba(0, 255, 255, 0.26);
      }
    }
    #timer-container {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 45;
      pointer-events: none;
      width: min(440px, 84vw);
    }
    #progress-bar-bg {
      width: 100%;
      height: 8px;
      background: rgba(12, 8, 6, 0.86);
      border: 1px solid rgba(47, 212, 223, 0.65);
      border-radius: 999px;
      overflow: hidden;
      box-shadow: 0 0 18px rgba(47, 212, 223, 0.25);
    }
    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #1C7C8C 0%, #2FD4DF 40%, #D9A86C 74%, #FFA938 100%);
      box-shadow: 0 0 12px rgba(47, 212, 223, 0.65);
      transition: width 0.18s linear;
    }
    #loading-screen {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      padding: 24px;
      background: #070505;
      color: #F2D6A2;
      text-align: center;
      transition: opacity 0.35s ease;
    }
    #loading-title {
      font-size: clamp(1.1rem, 3.0vw, 2.0rem);
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      text-shadow: 0 0 18px rgba(47, 212, 223, 0.55);
    }
    #loading-bar-bg {
      width: min(360px, 78vw);
      height: 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(47, 212, 223, 0.7);
      overflow: hidden;
    }
    #loading-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #2FD4DF, #FFA938);
      transition: width 0.12s linear;
    }
    #loading-status {
      font-size: 11px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(242, 214, 162, 0.8);
    }
  </style>

  <!-- ==== BOSS STORY - single-line transparent typewriter dialogue ==== -->
  <style id="wp-boss-story-style">
    #narrative-container {
      --hud-accent-rgb: 47, 212, 223;
      position: fixed !important;
      left: 50% !important;
      bottom: clamp(46px, 8vh, 88px) !important;
      transform: translateX(-50%) !important;
      width: min(92vw, 960px) !important;
      max-width: min(92vw, 960px) !important;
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
      z-index: 52 !important;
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
      font-size: clamp(0.84rem, min(1.75vw, 2.9vh), 1.26rem) !important;
      line-height: 1.42 !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      text-transform: none !important;
      text-align: center !important;
      white-space: nowrap !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      color: #f5f1e8 !important;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 14px rgba(0, 0, 0, 0.92), 0 0 24px rgba(var(--hud-accent-rgb), 0.38) !important;
      transition: opacity 0.7s ease, color 0.35s ease !important;
    }
    #narrative[data-tone="success"] { color: #d1fae5 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(52,211,153,0.5) !important; }
    #narrative[data-tone="danger"] { color: #fee2e2 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 18px rgba(248,113,113,0.55) !important; }
    #narrative[data-tone="warn"] { color: #fef3c7 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(251,191,36,0.48) !important; }
    #narrative[data-tone="muted"] { color: #cbd5e1 !important; }
    #narrative .wp-caret {
      display: inline-block;
      width: 0.48em;
      height: 0.96em;
      margin-left: 3px;
      vertical-align: -0.12em;
      background: rgba(var(--hud-accent-rgb), 0.92);
      animation: wpStoryCaret 0.72s steps(2, start) infinite;
    }
    @keyframes wpStoryCaret { to { opacity: 0; } }
    @media (max-width: 640px) {
      #narrative-container { bottom: clamp(42px, 7vh, 72px) !important; width: 94vw !important; max-width: 94vw !important; }
      #narrative { font-size: clamp(0.66rem, 3.1vw, 0.92rem) !important; letter-spacing: 0.015em !important; }
    }
  </style>
</head>
<body>
  <canvas id="grid-canvas"></canvas>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="vignette"></div>

  <div id="narrative-container">
    <div id="narrative">"Halt above the trench, stray. I bind the needle's root."</div>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <div id="loading-screen">
    <div id="loading-title">STIRRING GLASS-TRENCH NIDHOGG</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status">ALIGNING ASCII CHARACTER MATRIX...</div>
  </div>

  <script>
    window.__SANDWORM_DATA__ = JSON.parse(${payloadJson});
  </script>

  <script>
    // ============================================================
    // SHARED BOSS CONTRACTS: Loading, Time, Story, Procedural Audio
    // ============================================================
    (function () {
      var done = false;
      window.WPBossLoading = {
        ready: false,
        setProgress: function (pct, statusText) {
          var fill = document.getElementById('loading-bar-fill');
          var st = document.getElementById('loading-status');
          if (fill) fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
          if (st && statusText) st.textContent = statusText;
        },
        finish: function () {
          if (done) return;
          done = true;
          this.ready = true;
          this.setProgress(100, 'THE TRENCH AWAKENS');
          var screen = document.getElementById('loading-screen');
          if (screen) {
            screen.style.opacity = '0';
            setTimeout(function () {
              if (screen.parentNode) screen.parentNode.removeChild(screen);
            }, 340);
          }
        }
      };

      window.WPBossTime = (function () {
        var last = performance.now();
        var dt = 1 / 60;
        var elapsed = 0;
        return {
          get dt() { return dt; },
          get step() { return dt * 60; },
          get elapsed() { return elapsed; },
          tick: function (now) {
            var raw = (now - last) / 1000;
            last = now;
            dt = Math.max(0.004, Math.min(0.05, raw));
            elapsed += dt;
            return dt;
          },
          crossed: function (val, interval) {
            return Math.floor(val / interval) > Math.floor((val - dt * 60) / interval);
          }
        };
      })();

      window.WPBossStory = (function () {
        var CHARS_PER_SEC = 42;
        var HOLD_SEC = 5.8;
        var DIM_OPACITY = 0.34;
        var timer = null;
        var fadeTimer = null;
        var seq = 0;
        var currentFull = '';
        var typingActive = false;

        function say(text, tone) {
          var narr = document.getElementById('narrative');
          var wrap = document.getElementById('narrative-container');
          if (!narr) return;
          var line = String(text || '');
          if (line === currentFull && typingActive) return;
          currentFull = line;
          seq++;
          if (timer) clearInterval(timer);
          if (fadeTimer) clearTimeout(fadeTimer);
          if (wrap) wrap.style.opacity = '1';
          if (tone) narr.setAttribute('data-tone', tone);
          else narr.removeAttribute('data-tone');
          narr.dataset.fullText = line;
          narr.dataset.typing = '1';
          typingActive = true;
          var idx = 0;
          try {
            window.dispatchEvent(new CustomEvent('wp-boss-speak', { detail: { seq: seq, text: line } }));
          } catch (_) {}
          var ms = Math.max(12, Math.round(1000 / CHARS_PER_SEC));
          timer = setInterval(function () {
            idx++;
            narr.textContent = line.slice(0, idx);
            var caret = document.createElement('span');
            caret.className = 'wp-caret';
            narr.appendChild(caret);
            if (idx >= line.length) {
              clearInterval(timer);
              timer = null;
              typingActive = false;
              narr.dataset.typing = '0';
              narr.textContent = line;
              fadeTimer = setTimeout(function () {
                if (wrap) wrap.style.opacity = String(DIM_OPACITY);
              }, HOLD_SEC * 1000);
            }
          }, ms);
        }

        return {
          config: { CHARS_PER_SEC: CHARS_PER_SEC, HOLD_SEC: HOLD_SEC, DIM_OPACITY: DIM_OPACITY },
          say: say,
          getCurrentLine: function () { return currentFull; },
          isTyping: function () { return typingActive; }
        };
      })();

      window.WPBossAudio = (function () {
        var ctx = null;
        function ensure() {
          if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
            try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
          }
          if (ctx && ctx.state === 'suspended') {
            try { ctx.resume(); } catch (_) {}
          }
          return ctx;
        }
        function tone(freq0, freq1, dur, type, vol) {
          var c = ensure();
          if (!c || c.state !== 'running') return;
          var t = c.currentTime;
          var osc = c.createOscillator();
          var gain = c.createGain();
          osc.type = type || 'sawtooth';
          osc.frequency.setValueAtTime(freq0, t);
          osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq1), t + dur);
          gain.gain.setValueAtTime(vol || 0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
          osc.connect(gain);
          gain.connect(c.destination);
          osc.start(t);
          osc.stop(t + dur + 0.02);
        }
        function noiseBurst(dur, filterFreq, vol) {
          var c = ensure();
          if (!c || c.state !== 'running') return;
          var len = Math.max(128, Math.floor(c.sampleRate * dur));
          var buf = c.createBuffer(1, len, c.sampleRate);
          var data = buf.getChannelData(0);
          for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
          var src = c.createBufferSource();
          src.buffer = buf;
          var flt = c.createBiquadFilter();
          flt.type = 'bandpass';
          flt.frequency.value = filterFreq || 340;
          flt.Q.value = 1.1;
          var gain = c.createGain();
          gain.gain.value = vol || 0.09;
          src.connect(flt);
          flt.connect(gain);
          gain.connect(c.destination);
          src.start();
        }
        window.addEventListener('pointerdown', ensure, { once: true });
        return {
          unlock: ensure,
          playRoar: function () { tone(98, 34, 0.72, 'sawtooth', 0.11); noiseBurst(0.55, 240, 0.08); },
          playBurrow: function () { noiseBurst(0.62, 180, 0.12); tone(72, 28, 0.55, 'triangle', 0.12); },
          playErupt: function () { tone(128, 32, 0.8, 'sawtooth', 0.15); noiseBurst(0.75, 420, 0.14); },
          playVolley: function () { tone(260, 86, 0.24, 'square', 0.07); noiseBurst(0.18, 920, 0.06); },
          playSlam: function () { tone(105, 30, 0.36, 'triangle', 0.14); noiseBurst(0.28, 260, 0.1); },
          playDefeat: function () { tone(132, 26, 1.3, 'sawtooth', 0.14); noiseBurst(1.1, 190, 0.12); }
        };
      })();
    })();
  </script>

  <script>
    (function () {
      const DATA = window.__SANDWORM_DATA__;
      const INKS = DATA.meta.inks;
      const GRID_COLS = DATA.meta.gridCols; // 156
      const GRID_ROWS = DATA.meta.gridRows; // 66
      const NUM_SEGMENTS = DATA.meta.numSegments; // 28
      const phases = DATA.phases;

      const gridCanvas = document.getElementById('grid-canvas');
      const gctx = gridCanvas.getContext('2d');
      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fctx = fxCanvas.getContext('2d');

      let width = 1280;
      let height = 720;
      let dpr = 1;
      let cellW = 8;
      let cellH = 11;
      let gridOffX = 0;
      let gridOffY = 0;
      let fontSpec = 'bold 11px "Courier New", monospace';

      function resizeAll() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        width = window.innerWidth;
        height = window.innerHeight;
        for (const cv of [gridCanvas, canvas, fxCanvas]) {
          cv.width = Math.round(width * dpr);
          cv.height = Math.round(height * dpr);
        }
        gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        fctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        cellW = width / GRID_COLS;
        cellH = height / GRID_ROWS;
        gridOffX = 0;
        gridOffY = 0;
        const fontPx = Math.max(8, Math.round(Math.min(cellH * 1.12, cellW * 1.62)));
        fontSpec = '700 ' + fontPx + 'px ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace';
      }
      window.addEventListener('resize', resizeAll);
      resizeAll();

      // ============================================================
      // 1. UNIFIED LIVE UPRIGHT PURE-ASCII CHARACTER BUFFER (156x66)
      //    Zero solid painted shapes! Every single organ, tooth,
      //    hinged jaw petal, anchor cable, spine fin, claw & sandfall
      //    rasterizes crisply character-by-character with a Z-buffer!
      // ============================================================
      const TOTAL_CELLS = GRID_COLS * GRID_ROWS;
      const charBuf = new Array(TOTAL_CELLS);
      const inkBuf = new Uint8Array(TOTAL_CELLS);
      const zBuf = new Float32Array(TOTAL_CELLS);
      const activeIndices = new Int32Array(TOTAL_CELLS);
      let activeCount = 0;

      // Buckets grouped by ink index (0..15) so rendering uses <=16 fillStyle switches per frame
      const inkBuckets = Array.from({ length: 16 }, () => []);

      const DENSITY_RAMP = ".,:;~-+*=!?/\\\\|()<>[]{}cszxoLCVYAZUOKRXHN%$8BQWM&#@";

      function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
      function hash2(a, b) {
        const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
        return s - Math.floor(s);
      }
      function pickDensity(shade) {
        const i = Math.max(0, Math.min(DENSITY_RAMP.length - 1, Math.round(clamp01(shade) * (DENSITY_RAMP.length - 1))));
        return DENSITY_RAMP[i];
      }
      function pickContour(nx, ny, shade) {
        const ang = Math.atan2(ny, nx);
        const tan = ((ang + Math.PI * 0.5) % Math.PI + Math.PI) % Math.PI;
        if (shade < 0.28) {
          if (tan < 0.30 || tan > Math.PI - 0.30) return '~';
          if (tan < 1.15) return ',';
          if (tan < 1.95) return ':';
          return "'";
        }
        if (tan < 0.25 || tan > Math.PI - 0.25) return shade > 0.65 ? '=' : '-';
        if (tan < 0.92) return '\\\\';
        if (tan < 1.32) return shade > 0.55 ? ')' : '|';
        if (tan < 1.82) return '|';
        if (tan < 2.22) return shade > 0.55 ? '(' : '|';
        return '/';
      }

      function clearAsciiBuffer() {
        for (let i = 0; i < activeCount; i++) {
          const idx = activeIndices[i];
          inkBuf[idx] = 255;
          zBuf[idx] = -1e9;
        }
        activeCount = 0;
      }
      inkBuf.fill(255);
      zBuf.fill(-1e9);

      function plotCell(col, row, ch, ink, z) {
        const ic = Math.round(col);
        const ir = Math.round(row);
        if (ic < 0 || ic >= GRID_COLS || ir < 0 || ir >= GRID_ROWS) return;
        const idx = ir * GRID_COLS + ic;
        if (z >= zBuf[idx]) {
          if (inkBuf[idx] === 255) {
            activeIndices[activeCount++] = idx;
          }
          zBuf[idx] = z;
          charBuf[idx] = ch;
          inkBuf[idx] = ink;
        }
      }

      function pxToCol(x) { return (x - gridOffX) / cellW; }
      function pxToRow(y) { return (y - gridOffY) / cellH; }

      // ============================================================
      // 2. DARK OBSIDIAN TRENCH & ASCII DUNE BACKDROP (Matching all
      //    other bosses' luminous dark-arena aesthetic!)
      // ============================================================
      let gridOffset = 0;
      const ambientDust = Array.from({ length: 46 }, (_, i) => ({
        x: Math.random() * 1400,
        y: Math.random() * 820,
        spd: 22 + (i % 6) * 11,
        glyph: ['.', ',', '~', ':', "'"][i % 5],
        cyan: i % 5 === 0,
        phase: i * 0.9,
      }));

      function drawObsidianTrenchBackdrop(dt, t) {
        const bg = gctx.createLinearGradient(0, 0, 0, height);
        bg.addColorStop(0.0, '#090708');
        bg.addColorStop(0.36, '#120C0A');
        bg.addColorStop(0.68, '#170F0A');
        bg.addColorStop(1.0, '#0A0605');
        gctx.fillStyle = bg;
        gctx.fillRect(0, 0, width, height);

        // Warm subterranean horizon glow + faint cyan depth-trench aura
        const aura = gctx.createRadialGradient(width * 0.5, height * 0.42, 30, width * 0.5, height * 0.42, Math.max(width, height) * 0.56);
        aura.addColorStop(0, 'rgba(217, 168, 108, 0.10)');
        aura.addColorStop(0.55, 'rgba(47, 212, 223, 0.05)');
        aura.addColorStop(1, 'rgba(7, 5, 5, 0)');
        gctx.fillStyle = aura;
        gctx.fillRect(0, 0, width, height);

        // Depthkeeper perspective trench grid (warm amber-sand + faint cyan horizon)
        const horizonY = height * 0.34;
        gridOffset = (gridOffset + dt * 28) % 52;
        gctx.lineWidth = 1;
        for (let y = horizonY; y < height; y += Math.pow((y - horizonY) * 0.055, 1.48) + 11) {
          const a = Math.min(0.24, ((y - horizonY) / (height - horizonY)) * 0.25);
          gctx.strokeStyle = 'rgba(47, 212, 223, ' + (a * 0.55).toFixed(3) + ')';
          gctx.beginPath();
          gctx.moveTo(0, y);
          gctx.lineTo(width, y);
          gctx.stroke();
        }
        const cx = width * 0.5;
        for (let x = -width * 0.8; x <= width * 1.8; x += 110) {
          gctx.strokeStyle = 'rgba(217, 168, 108, 0.09)';
          gctx.beginPath();
          gctx.moveTo(cx, horizonY);
          gctx.lineTo(x + gridOffset * ((x - cx) / 110) * 0.25, height);
          gctx.stroke();
        }

        // Subtle ASCII desert dune silhouettes sweeping across the horizon
        gctx.font = '700 11px "Courier New", monospace';
        gctx.textAlign = 'center';
        gctx.textBaseline = 'middle';
        const duneDefs = [
          { y0: height * 0.36, amp: 18, freq: 0.0042, spd: 0.08, color: 'rgba(181, 125, 76, 0.24)', ch: '~' },
          { y0: height * 0.58, amp: 24, freq: 0.0031, spd: 0.14, color: 'rgba(217, 168, 108, 0.18)', ch: '-' },
          { y0: height * 0.82, amp: 20, freq: 0.0025, spd: 0.20, color: 'rgba(47, 212, 223, 0.16)', ch: '_' },
        ];
        for (let d = 0; d < duneDefs.length; d++) {
          const dn = duneDefs[d];
          gctx.fillStyle = dn.color;
          for (let x = 14; x < width; x += 20) {
            const y = dn.y0 + Math.sin(x * dn.freq + t * dn.spd + d * 2.1) * dn.amp;
            gctx.fillText(dn.ch, x, y);
          }
        }

        // Drifting ASCII sand & fulgurite sparks
        for (const m of ambientDust) {
          m.x = (m.x + m.spd * dt) % (width + 30);
          const py = (m.y % height) + Math.sin(t * 0.9 + m.phase) * 10;
          gctx.fillStyle = m.cyan ? 'rgba(47, 212, 223, 0.35)' : 'rgba(242, 214, 162, 0.28)';
          gctx.fillText(m.glyph, m.x - 15, py);
        }
      }

      // ============================================================
      // 3. ORIGINAL NIDHOGG 2X CYBER-EMOJI MIMIC PROJECTILE CACHE
      // ============================================================
      const monsterEmojis = ['⚙️', '🔗', '💾', '🌐', '⚡', '🟩', '🔶', '💀', '🖥️', '🐛'];
      const emojiCache = [];
      const mimics = [];

      function preRenderEmojis() {
        const size = 192;
        for (let index = 0; index < monsterEmojis.length; index++) {
          const emoji = monsterEmojis[index];
          const offCanvas = document.createElement('canvas');
          offCanvas.width = size;
          offCanvas.height = size;
          const octx = offCanvas.getContext('2d');
          const isOrange = emoji === '🔶' || emoji === '⚙️' || emoji === '⚡' || emoji === '💀';
          const mainColor = isOrange ? '#ff6600' : '#00ffff';

          octx.fillStyle = isOrange ? 'rgba(255, 100, 0, 0.08)' : 'rgba(0, 255, 255, 0.08)';
          octx.beginPath();
          octx.arc(size / 2, size / 2, size / 2.4, 0, Math.PI * 2);
          octx.fill();

          octx.font = Math.round(size * 0.65) + 'px sans-serif';
          octx.textAlign = 'center';
          octx.textBaseline = 'middle';
          octx.shadowColor = mainColor;
          octx.shadowBlur = 20;
          octx.fillStyle = '#ffffff';
          octx.fillText(emoji, size / 2, size / 2);
          octx.shadowBlur = 0;

          octx.fillStyle = 'rgba(0, 0, 0, 0.36)';
          for (let y = 0; y < size; y += 5) {
            octx.fillRect(0, y, size, 2);
          }
          emojiCache.push(offCanvas.toDataURL());
        }
      }
      preRenderEmojis();

      function spawnTelegraphRipple(x, y, type, durationMs) {
        const el = document.createElement('div');
        el.className = 'telegraph-ripple';
        el.style.left = x + 'px';
        el.style.top = y + 'px';
        if (type === 'erupt') {
          el.style.width = '540px';
          el.style.height = '540px';
          el.style.animation = 'erupt-telegraph ' + (durationMs / 1000).toFixed(2) + 's ease-in forwards';
        } else if (type === 'devour') {
          el.style.width = '720px';
          el.style.height = '720px';
          el.style.animation = 'devour-telegraph ' + (durationMs / 1000).toFixed(2) + 's ease-out forwards';
        }
        document.body.appendChild(el);
        setTimeout(function () { if (el.isConnected) el.remove(); }, durationMs + 60);
      }

      function clearAllMimics() {
        for (let i = 0; i < mimics.length; i++) {
          if (mimics[i].el && mimics[i].el.isConnected) mimics[i].el.remove();
        }
        mimics.length = 0;
      }

      // Original Nidhogg .matrix-image DOM projectiles (30% smaller than 2x: 252 * scale)
      function spawnMimic(type, ox, oy, angle, extra) {
        if (!emojiCache.length) return;
        const img = document.createElement('img');
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');

        let eIdx = 0;
        let scale = 0.3 + Math.random() * 0.3;
        let vx = 0, vy = 0, friction = 1.0, life = 320;
        let fadeFilter = '';
        let fadeTransition = '';
        let fadeDelayMs = 0;

        if (type === 'gear_spit') {
          eIdx = 0; // ⚙️
          const spawnDist = Math.random() * 130;
          ox += Math.cos(angle) * spawnDist;
          oy += Math.sin(angle) * spawnDist;
          vx = Math.cos(angle) * (2.5 + Math.random() * 6.5) * Math.max(0.85, currentSpeed);
          vy = Math.sin(angle) * (2.5 + Math.random() * 6.5) * Math.max(0.85, currentSpeed);
          friction = 0.88;
          life = 78;
          fadeFilter = 'brightness(1.5) drop-shadow(0 0 20px #ff6600)';
          fadeTransition = 'opacity 1.2s ease-out';
          fadeDelayMs = 180;
        } else if (type === 'burrow_erupt') {
          eIdx = Math.random() > 0.5 ? 0 : 6; // ⚙️ / 🔶
          scale = 0.4 + Math.random() * 0.4;
          const spawnDist = Math.random() * 210;
          ox += Math.cos(angle) * spawnDist;
          oy += Math.sin(angle) * spawnDist;
          vx = Math.cos(angle) * (5.5 + Math.random() * 10);
          vy = Math.sin(angle) * (5.5 + Math.random() * 10);
          friction = 0.87;
          life = 100;
          fadeFilter = 'brightness(1.8) drop-shadow(0 0 30px #ff3300)';
          fadeTransition = 'opacity 1.5s ease-out';
          fadeDelayMs = 220;
        } else if (type === 'devour_burst') {
          eIdx = Math.random() > 0.5 ? 7 : 9; // 💀 / 🐛
          scale = (0.4 + Math.random() * 0.4) * 1.05 + currentSpeed * 0.05;
          const spawnDist = 400 + Math.random() * 280;
          ox += Math.cos(angle) * spawnDist;
          oy += Math.sin(angle) * spawnDist;
          const inwardSpeed = (24 + Math.random() * 10) * Math.max(0.9, currentSpeed);
          vx = -Math.cos(angle) * inwardSpeed;
          vy = -Math.sin(angle) * inwardSpeed;
          friction = 1.0;
          const totalTravelFrames = Math.max(14, Math.floor((spawnDist * 1.18) / (inwardSpeed * 0.65)));
          life = totalTravelFrames;
          fadeFilter = 'brightness(2.0) drop-shadow(0 0 18px #00ffff)';
          fadeTransition = 'opacity 0.25s ease-out';
          // Stay visible through 85% of travel so icons sweep directly across the player before vanishing!
          fadeDelayMs = Math.round(totalTravelFrames * 0.85 * 16);
        } else if (type === 'drill_sparks') {
          eIdx = Math.random() > 0.5 ? 0 : 6; // ⚙️ / 🔶
          scale = 0.16 + Math.random() * 0.16;
          vx = Math.cos(angle) * (3 + Math.random() * 5.5);
          vy = Math.sin(angle) * (3 + Math.random() * 5.5);
          friction = 0.92;
          life = 32;
          fadeFilter = 'brightness(2.0) drop-shadow(0 0 12px #ff6600)';
          fadeTransition = 'opacity 0.5s ease-out';
          fadeDelayMs = 100;
        } else if (type === 'block_drop') {
          eIdx = Math.random() > 0.5 ? 1 : 2; // 🔗 / 💾
          scale = 0.44 + Math.random() * 0.22;
          vx = 0;
          vy = (15 + Math.random() * 5) * Math.max(0.9, currentSpeed);
          life = 240;
          fadeFilter = 'brightness(1.45) drop-shadow(0 0 18px #00ffff)';
        }

        // Reduced by 30% from 360 * scale -> 252 * scale
        const size = Math.round(252 * scale);
        img.src = emojiCache[eIdx];
        img.style.cssText =
          'position:fixed; top:0; left:0; pointer-events:auto; width:' + size + 'px; height:' + size +
          'px; z-index:1000; opacity:1; will-change:transform;' +
          (fadeFilter ? ' filter:' + fadeFilter + ';' : '') +
          (fadeTransition ? ' transition:' + fadeTransition + ';' : '');
        img.style.transform =
          'translate3d(' + (ox - size / 2).toFixed(1) + 'px, ' + (oy - size / 2).toFixed(1) + 'px, 0) scale(' + scale.toFixed(3) + ')';
        document.body.appendChild(img);
        if (fadeDelayMs > 0) {
          setTimeout(function () { if (img.isConnected) img.style.opacity = '0'; }, fadeDelayMs);
        }

        mimics.push({
          el: img,
          x: ox,
          y: oy,
          vx: vx,
          vy: vy,
          w: size,
          h: size,
          scale: scale,
          life: life,
          type: type,
          friction: friction,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.2,
          targetY: extra && typeof extra.targetY === 'number' ? extra.targetY : null,
          impacted: false,
        });
        if (mimics.length > 90) {
          const old = mimics.shift();
          if (old && old.el && old.el.isConnected) old.el.remove();
        }
      }

      // ============================================================
      // 4. ENCOUNTER STATE, BOTTOM-EDGE ENTRY & ARC-LENGTH TRAIL
      // ============================================================
      let bossX = width * 0.5;
      let bossY = height + 420; // Start offscreen bottom like original Nidhogg!
      let bossAngle = -Math.PI * 0.5; // Pointing straight up
      let bossScale = 1.0;
      let jawOpen = 0.30;
      let jawSnap = 0;
      let jawSlap = 0;
      let bossState = 'emerging'; // emerging, patrol, gear_spit, block_drop, devour_windup, devour_vacuum, burrow_down, burrow_hidden, burrow_up
      let currentPattern = 'gear_spit';
      let currentSpeed = 0.72;
      let stateTimer = 0;
      let devourThrottle = 0;
      let vacuumTimer = 0;
      let burrowTimer = 0;
      let gameTime = 0;
      let nextAttackTime = 4.2;
      let currentPhase = null;
      let timelineStarted = true;
      let isBossDead = false;
      let shakeAmp = 0;
      let userMovedPointer = false;
      let targetX = width * 0.5;
      let targetY = height * 0.52;
      let patrolTargetX = width * 0.5;
      let patrolTargetY = height * 0.44;
      let dashTargetX = width * 0.5;
      let dashTargetY = height * 0.44;
      let eruptTargetX = width * 0.5;
      let eruptTargetY = height * 0.52;

      const segs = [];
      const trail = []; // Dense head path {x, y, angle, scale} for exact tunnel-dive & sequential emergence!
      const wormHoles = [];
      const sandParticles = [];
      const projectiles = [];
      const telegraphs = [];

      function segLinkDist(i) {
        const u = i / Math.max(1, NUM_SEGMENTS - 1);
        return Math.max(16, Math.min(34, (33 - u * 16) * (Math.min(width, height) / 720)));
      }

      function getPlayerPos() {
        try {
          if (window.game && window.game.player && typeof window.game.player.x === 'number' && typeof window.game.player.y === 'number') {
            return { x: window.game.player.x, y: window.game.player.y };
          }
        } catch (_) {}
        return { x: targetX, y: targetY };
      }

      function seedWormBody() {
        segs.length = 0;
        trail.length = 0;
        bossX = width * 0.5;
        bossY = height + 340; // Enter from offscreen bottom edge like original Nidhogg!
        bossAngle = -Math.PI * 0.5;
        bossScale = 1.0;
        bossState = 'emerging';
        stateTimer = 0;
        let cumDist = 0;
        for (let i = 0; i < NUM_SEGMENTS; i++) {
          if (i > 0) cumDist += segLinkDist(i);
          segs.push({
            x: bossX,
            y: bossY + cumDist,
            angle: -Math.PI * 0.5,
            scale: 1.0,
          });
        }
        // Populate vertical downward trail offscreen bottom so segments enter cleanly behind the head
        const totalLen = cumDist + 160;
        for (let d = 0; d <= totalLen; d += 5) {
          trail.push({
            x: bossX,
            y: bossY + d,
            angle: -Math.PI * 0.5,
            scale: 1.0,
          });
        }
      }
      seedWormBody();

      function pushTrailSample(x, y, angle, scale, forceStep) {
        const top = trail[0];
        const dist = top ? Math.hypot(x - top.x, y - top.y) : 999;
        if (forceStep || dist >= 4.5) {
          trail.unshift({ x: x, y: y, angle: angle, scale: scale });
          if (trail.length > 420) trail.pop();
        }
      }

      function syncSegmentsFromTrail(t, allowSlither) {
        if (segs.length === 0 || trail.length === 0) return;
        segs[0].x = bossX;
        segs[0].y = bossY;
        segs[0].angle = bossAngle;
        segs[0].scale = bossScale;

        let targetArc = 0;
        let tIdx = 0;
        let walked = 0;

        for (let i = 1; i < NUM_SEGMENTS; i++) {
          targetArc += segLinkDist(i);
          while (tIdx < trail.length - 2) {
            const a = trail[tIdx];
            const b = trail[tIdx + 1];
            const rawLen = Math.hypot(b.x - a.x, b.y - a.y) || 0.0001;
            // Treat underground burrow teleport edges (>48px gap) as short hidden links
            // so above-ground tail segments organically keep slithering down into the entry hole!
            const isTeleport = rawLen > 48;
            const stepLen = isTeleport ? 10 : rawLen;
            if (walked + stepLen >= targetArc) {
              const frac = Math.max(0, Math.min(1, (targetArc - walked) / stepLen));
              let sx = isTeleport ? b.x : a.x + (b.x - a.x) * frac;
              let sy = isTeleport ? b.y : a.y + (b.y - a.y) * frac;
              const sc = isTeleport ? 0 : a.scale + (b.scale - a.scale) * frac;
              const ang = isTeleport ? b.angle : Math.atan2(segs[i - 1].y - sy, segs[i - 1].x - sx);
              if (allowSlither && sc > 0.45) {
                const wave = Math.sin(t * 4.2 - i * 0.48) * (2.6 + (i / NUM_SEGMENTS) * 5.2);
                sx += -Math.sin(ang) * wave;
                sy += Math.cos(ang) * wave;
              }
              segs[i].x = sx;
              segs[i].y = sy;
              segs[i].angle = ang;
              segs[i].scale = sc;
              break;
            }
            walked += stepLen;
            tIdx++;
          }
          if (tIdx >= trail.length - 2) {
            const last = trail[trail.length - 1];
            segs[i].x = last.x;
            segs[i].y = last.y;
            segs[i].angle = last.angle;
            segs[i].scale = last.scale;
          }
        }
      }

      function spawnSandWaterfall(x, y, count, speedMul, cyanChance) {
        const glyphs = [':', '.', ';', '|', ',', "'", '~', '*'];
        for (let i = 0; i < count; i++) {
          const isCyan = Math.random() < (cyanChance || 0.16);
          sandParticles.push({
            x: x + (Math.random() - 0.5) * 90,
            y: y + (Math.random() - 0.5) * 34,
            vx: (Math.random() - 0.5) * 34 * speedMul,
            vy: (70 + Math.random() * 145) * speedMul,
            life: 0.55 + Math.random() * 0.75,
            maxLife: 1.3,
            glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
            ink: isCyan ? (Math.random() > 0.5 ? 11 : 10) : (Math.random() > 0.4 ? 4 : 5),
          });
        }
        if (sandParticles.length > 220) sandParticles.splice(0, sandParticles.length - 220);
      }

      function triggerCommand(cmd) {
        if (isBossDead && cmd !== 'RESET') return;
        const c = String(cmd || '').toUpperCase();
        if (c === 'RESET') {
          isBossDead = false;
          stateTimer = 0;
          gameTime = 0;
          currentPhase = null;
          nextAttackTime = 4.2;
          jawSlap = 0;
          telegraphs.length = 0;
          projectiles.length = 0;
          wormHoles.length = 0;
          sandParticles.length = 0;
          clearAllMimics();
          canvas.classList.remove('ws-shattered');
          seedWormBody();
          window.WPBossStory.say(DATA.meta.introLine);
          return;
        }
        if (c === 'SAND_BURROW' || c === 'BURROW') {
          bossScale = Math.max(0.4, bossScale);
          bossState = 'burrow_down';
          currentPattern = 'burrow';
          stateTimer = 0;
          burrowTimer = 0;
          telegraphs.length = 0;
          window.WPBossAudio.playBurrow();
          window.WPBossStory.say('"Thou diggest toward ruin with thy blind blade."', 'warn');
        } else if (c === 'MAW_DEVOUR' || c === 'DEVOUR') {
          bossScale = 1.0;
          bossState = 'devour_windup';
          currentPattern = 'devour';
          stateTimer = 0;
          vacuumTimer = 0;
          telegraphs.length = 0;
          const pPos = getPlayerPos();
          const dx = pPos.x - bossX;
          const dy = pPos.y - bossY;
          const dist = Math.hypot(dx, dy) || 1;
          const ux = dx / dist;
          const uy = dy / dist;
          // Offset target lock back/close by 20px so the maw & sucked icons pass straight through the player!
          dashTargetX = pPos.x - ux * 20;
          dashTargetY = pPos.y - uy * 20;
          const ang = Math.atan2(dy, dx);
          spawnTelegraphRipple(pPos.x, pPos.y, 'devour', 850);
          telegraphs.push({
            kind: 'cone',
            x: bossX,
            y: bossY,
            angle: ang,
            spread: 0.62,
            radius: Math.min(480, Math.max(width, height) * 0.46),
            elapsed: 0,
            duration: 1.75,
            fired: false,
          });
          window.WPBossAudio.playRoar();
          window.WPBossStory.say('"Darest thou pry loose the spire\\'s very spine?!"', 'danger');
        } else if (c === 'SHALE_VOLLEY' || c === 'GEAR_SPIT') {
          bossScale = 1.0;
          bossState = 'gear_spit';
          currentPattern = 'gear_spit';
          stateTimer = 0;
          devourThrottle = 0;
          jawSlap = 0;
          telegraphs.length = 0;
          window.WPBossStory.say('"Hear the stone groan beneath my armored rings."', 'warn');
        } else if (c === 'DUNE_COLLAPSE' || c === 'BLOCK_DROP') {
          bossScale = 1.0;
          bossState = 'block_drop';
          currentPattern = 'block_drop';
          stateTimer = 0;
          devourThrottle = 0;
          telegraphs.length = 0;
          window.WPBossStory.say('"Rrah! Feel the trench quake at my wrath!"', 'danger');
          queueDuneSlabs(5);
        }
      }

      function fireOriginalGearSpitBurst() {
        const burstAmount = 22 + Math.floor(currentSpeed * 5);
        const mouthX = bossX + Math.cos(bossAngle) * 40;
        const mouthY = bossY + Math.sin(bossAngle) * 40;
        window.WPBossAudio.playSlam();
        window.WPBossAudio.playVolley();
        shakeAmp = Math.max(shakeAmp, 12);
        jawSnap = 1.0;
        jawSlap = 1.0;
        for (let i = 0; i < burstAmount; i++) {
          const ang = (i / burstAmount) * Math.PI * 2 + (Math.random() - 0.5) * 0.24;
          spawnMimic('gear_spit', mouthX, mouthY, ang);
        }
      }

      function queueDuneSlabs(count) {
        const pPos = getPlayerPos();
        for (let i = 0; i < count; i++) {
          const tx = i === 0 ? pPos.x : 180 + Math.random() * Math.max(200, width - 360);
          const ty = i === 0 ? pPos.y : height * 0.28 + Math.random() * Math.max(160, height * 0.56);
          const delay = 0.55 + i * 0.22;
          const r = 56 + Math.random() * 18;
          telegraphs.push({
            kind: 'crater',
            x: tx,
            y: ty,
            radius: r,
            elapsed: 0,
            duration: delay,
            fired: false,
            onFire: function () {
              // Drop ONLY the glowing 🔗 / 💾 icons from the top onto each crater target (zero ASCII slabs!)
              spawnMimic('block_drop', this.x, -90, 0, { targetY: this.y });
            },
          });
        }
      }

      window.addEventListener('pointermove', function (e) {
        userMovedPointer = true;
        targetX = e.clientX;
        targetY = e.clientY;
      });
      window.addEventListener('message', function (e) {
        if (!e || !e.data) return;
        if (e.data.action === 'BOSS_ARENA_CMD') {
          triggerCommand(e.data.cmd);
        } else if (e.data.type === 'BOSS_ARENA_CMD') {
          triggerCommand(e.data.cmd || e.data.attack);
        }
      });
      window.addEventListener('purgatory-boss-reset', function () {
        triggerCommand('RESET');
      });

      window.__SANDWORM_DEBUG__ = {
        trigger: triggerCommand,
        getState: function () {
          return {
            bossState,
            bossX,
            bossY,
            bossScale,
            jawOpen,
            jawSlap,
            devourThrottle,
            dashTargetX,
            dashTargetY,
            activeAsciiCells: activeCount,
            numTelegraphs: telegraphs.length,
            numMimics: mimics.length,
            numWormHoles: wormHoles.length,
          };
        }
      };

      function readHostHpRatio() {
        try {
          if (window.game && Array.isArray(window.game.enemies)) {
            const core = window.game.enemies.find(function (e) { return e && e.type === 'MIMIC_CORE'; });
            if (core && core.maxHp > 0) return Math.max(0, Math.min(1, core.hp / core.maxHp));
          }
          if (window.game && typeof window.game.bossHp === 'number' && window.game.bossMaxHp > 0) {
            return Math.max(0, Math.min(1, window.game.bossHp / window.game.bossMaxHp));
          }
        } catch (_) {}
        return null;
      }

      const shatterObserver = new MutationObserver(function () {
        if (canvas.classList.contains('ws-shattered') && !isBossDead) {
          isBossDead = true;
          clearAllMimics();
          window.WPBossAudio.playDefeat();
          window.WPBossStory.say(DATA.meta.defeatLine, 'success');
        }
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      // ============================================================
      // 5. SIMULATION UPDATE
      // ============================================================
      let prevTime = performance.now();

      function update(dt, t) {
        const step60 = dt * 60;
        if (!userMovedPointer) {
          targetX = width * 0.5 + Math.cos(t * 0.52) * Math.min(280, width * 0.30);
          targetY = height * 0.58 + Math.sin(t * 0.85) * Math.min(120, height * 0.18);
        }

        const hpRatio = readHostHpRatio();
        if (hpRatio !== null && hpRatio <= 0 && !isBossDead) {
          canvas.classList.add('ws-shattered');
          return;
        }
        if (isBossDead) return;

        if (timelineStarted) {
          gameTime += dt;
          const fill = document.getElementById('progress-bar-fill');
          if (fill) {
            const pct = hpRatio !== null ? (1 - hpRatio) * 100 : Math.min(100, (gameTime / 420) * 100);
            fill.style.width = pct.toFixed(1) + '%';
          }
          let activePhase = phases[0];
          for (const p of phases) {
            if (gameTime >= p.time) activePhase = p;
          }
          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            currentSpeed = activePhase.speed;
            window.WPBossStory.say(activePhase.text);
          }
          if (bossState === 'patrol' && gameTime >= nextAttackTime) {
            triggerCommand(activePhase.pattern.toUpperCase());
            nextAttackTime = gameTime + activePhase.cooldown;
          }
        }

        stateTimer += dt;
        shakeAmp *= Math.exp(-dt * 8);
        jawSnap *= Math.exp(-dt * 5);
        jawSlap *= Math.exp(-dt * 8.5);

        let allowSlither = true;

        if (bossState === 'emerging') {
          // Enter dramatically straight up from the bottom edge like original Nidhogg!
          const targetEnterY = height * 0.44;
          const targetEnterX = width * 0.5;
          bossAngle = -Math.PI * 0.5;
          const pull = (targetEnterY - bossY) * (1 - Math.exp(-dt * 2.8));
          const minStep = -Math.min(Math.abs(targetEnterY - bossY), 420 * dt);
          bossY += Math.min(pull, minStep);
          bossX += (targetEnterX - bossX) * (1 - Math.exp(-dt * 3.0));
          jawOpen = 0.46 + Math.sin(t * 4.5) * 0.14;
          allowSlither = false;
          if (Math.random() < dt * 42) {
            spawnSandWaterfall(bossX, Math.min(height - 16, bossY + 40), 3, 1.25, 0.24);
          }
          pushTrailSample(bossX, bossY, bossAngle, bossScale, false);
          if (Math.abs(bossY - targetEnterY) < 42) {
            bossState = 'patrol';
          }
        } else if (bossState === 'patrol' || bossState === 'gear_spit' || bossState === 'block_drop') {
          // Wide, sweeping figure-8 trench patrol so the serpentine body stays elegantly uncoiled
          patrolTargetX = width * 0.50 + Math.cos(t * 0.44) * Math.min(390, width * 0.34);
          patrolTargetY = height * 0.43 + Math.sin(t * 0.88) * Math.min(135, height * 0.21);
          const tAng = Math.atan2(patrolTargetY - bossY, patrolTargetX - bossX);
          let diff = tAng - bossAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bossAngle += diff * Math.min(1, dt * 2.8);
          const spd = 165 + currentSpeed * 58;
          bossX += Math.cos(bossAngle) * spd * dt;
          bossY += Math.sin(bossAngle) * spd * dt;

          if (bossState === 'gear_spit') {
            // Dramatic head mandible windup -> VIOLENT CLAP / SLAP SHUT right before each Shale Volley burst!
            const prevThr = devourThrottle;
            devourThrottle += step60;
            const inWindup1 = devourThrottle < 22;
            const inSlap1 = devourThrottle >= 22 && devourThrottle < 30;
            const inWindup2 = devourThrottle >= 30 && devourThrottle < 54;
            const inSlap2 = devourThrottle >= 54 && devourThrottle < 64;
            if (inWindup1 || inWindup2) {
              // Peel all 4 scissor mandibles wide open with converging orange-cyan charge sparks
              jawOpen += (1.0 - jawOpen) * Math.min(1, dt * 15);
              if (Math.random() < dt * 42) {
                const spA = Math.random() * Math.PI * 2;
                const spD = 62 + Math.random() * 48;
                sandParticles.push({
                  x: bossX + Math.cos(spA) * spD,
                  y: bossY + Math.sin(spA) * spD,
                  vx: -Math.cos(spA) * 260,
                  vy: -Math.sin(spA) * 260,
                  life: 0.24,
                  maxLife: 0.24,
                  glyph: Math.random() > 0.5 ? '*' : ':',
                  ink: Math.random() > 0.45 ? 14 : 11,
                });
              }
            } else if (inSlap1 || inSlap2) {
              // Snap/slap mandibles tightly shut!
              jawOpen += (0.02 - jawOpen) * Math.min(1, dt * 36);
              jawSlap = Math.max(jawSlap, 0.85);
            } else {
              jawOpen += (0.42 - jawOpen) * Math.min(1, dt * 6);
            }
            if (devourThrottle >= 25 && prevThr < 25) {
              fireOriginalGearSpitBurst();
            }
            if (devourThrottle >= 57 && prevThr < 57) {
              fireOriginalGearSpitBurst();
            }
            if (devourThrottle >= 84) {
              bossState = 'patrol';
            }
          } else {
            const targetJaw = 0.34 + Math.sin(t * 2.4) * 0.14;
            jawOpen += (targetJaw - jawOpen) * Math.min(1, dt * 5);
            if (bossState === 'block_drop') {
              devourThrottle += step60;
              if (devourThrottle > 120) {
                bossState = 'patrol';
              }
            }
          }

          if (Math.random() < dt * 36) {
            spawnSandWaterfall(bossX + Math.cos(bossAngle) * 14, bossY + 34, 2, 0.95, 0.18);
          }
          pushTrailSample(bossX, bossY, bossAngle, bossScale, false);
        } else if (bossState === 'devour_windup') {
          // Lunge aggressively to 20px-back locked player offset so the maw lands right on the player!
          const pPos = getPlayerPos();
          const ang = Math.atan2(pPos.y - bossY, pPos.x - bossX);
          let diff = ang - bossAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bossAngle += diff * Math.min(1, dt * 11);
          bossX += (dashTargetX - bossX) * (1 - Math.exp(-dt * 7.5));
          bossY += (dashTargetY - bossY) * (1 - Math.exp(-dt * 7.5));
          jawOpen += (1.0 - jawOpen) * Math.min(1, dt * 8);
          if (telegraphs[0] && telegraphs[0].kind === 'cone') {
            telegraphs[0].x = bossX + Math.cos(bossAngle) * 20;
            telegraphs[0].y = bossY + Math.sin(bossAngle) * 20;
            telegraphs[0].angle = bossAngle;
          }
          if (Math.random() < dt * 36) {
            const pAng = bossAngle + (Math.random() - 0.5) * 1.4;
            const dist = 200 + Math.random() * 240;
            sandParticles.push({
              x: bossX + Math.cos(pAng) * dist,
              y: bossY + Math.sin(pAng) * dist,
              vx: -Math.cos(pAng) * 420,
              vy: -Math.sin(pAng) * 420,
              life: 0.45,
              maxLife: 0.45,
              glyph: Math.random() > 0.5 ? '0' : '1',
              ink: 11,
            });
          }
          pushTrailSample(bossX, bossY, bossAngle, bossScale, false);
          if (stateTimer >= 0.55) {
            bossState = 'devour_vacuum';
            stateTimer = 0;
            vacuumTimer = 0;
            shakeAmp = 6;
          }
        } else if (bossState === 'devour_vacuum') {
          const prevVac = vacuumTimer;
          vacuumTimer += step60;
          jawOpen = 0.94 + Math.sin(t * 28) * 0.06;
          shakeAmp = Math.max(shakeAmp, 4.0);
          // Rapid-fire original Nidhogg 2x devour_burst (💀 / 🐛) icons sucked straight across the player into the maw!
          if (Math.floor(vacuumTimer / 2.2) !== Math.floor(prevVac / 2.2) && vacuumTimer < 46) {
            const mouthX = bossX + Math.cos(bossAngle) * 20;
            const mouthY = bossY + Math.sin(bossAngle) * 20;
            const suckAngle = bossAngle + (Math.random() - 0.5) * 2.1;
            spawnMimic('devour_burst', mouthX, mouthY, suckAngle);
          }
          for (let i = 0; i < 4; i++) {
            const ang = bossAngle + (Math.random() - 0.5) * 1.25;
            const dist = 180 + Math.random() * 280;
            sandParticles.push({
              x: bossX + Math.cos(ang) * dist,
              y: bossY + Math.sin(ang) * dist,
              vx: -Math.cos(ang) * 480,
              vy: -Math.sin(ang) * 480,
              life: 0.44,
              maxLife: 0.44,
              glyph: Math.random() > 0.4 ? (Math.random() > 0.5 ? '0' : '1') : '~',
              ink: Math.random() > 0.45 ? 11 : 14,
            });
          }
          if (vacuumTimer >= 64) {
            bossState = 'patrol';
            telegraphs.length = 0;
          }
        } else if (bossState === 'burrow_down') {
          // Original Nidhogg Sand Burrow dive: fast forward drill, shrinking into the entry hole while spraying 2x drill_sparks!
          allowSlither = false;
          bossScale = Math.max(0, bossScale - 0.022 * step60);
          bossX += Math.cos(bossAngle) * 13.5 * step60;
          bossY += Math.sin(bossAngle) * 13.5 * step60;
          // Keep entry inside visible trench bounds
          bossX = Math.max(90, Math.min(width - 90, bossX));
          bossY = Math.max(90, Math.min(height - 90, bossY));
          jawOpen = 0.08;
          if (Math.random() < 0.55) {
            spawnMimic('drill_sparks', bossX, bossY, bossAngle + Math.PI + (Math.random() - 0.5));
          }
          if (Math.random() < dt * 48) spawnSandWaterfall(bossX, bossY, 4, 1.4, 0.32);
          pushTrailSample(bossX, bossY, bossAngle, bossScale, true);

          if (bossScale <= 0) {
            bossScale = 0;
            bossState = 'burrow_hidden';
            burrowTimer = 0;
            // Entry sinkhole right where the head dives underground
            wormHoles.push({ x: bossX, y: bossY, radius: 2, maxRadius: 12.5, life: 5.2 });
            // Pre-calculate eruption target under player (with 20px back-offset? Erupt straight under locked player!)
            const pPos = getPlayerPos();
            eruptTargetX = Math.max(110, Math.min(width - 110, pPos.x));
            eruptTargetY = Math.max(110, Math.min(height - 110, pPos.y));
            spawnTelegraphRipple(eruptTargetX, eruptTargetY, 'erupt', 1900);
            telegraphs.push({
              kind: 'crater',
              x: eruptTargetX,
              y: eruptTargetY,
              radius: 145,
              elapsed: 0,
              duration: 1.9,
              fired: false,
              erupt: true,
            });
          }
        } else if (bossState === 'burrow_hidden') {
          // Orbit invisibly at eruption point while continuously pushing scale=0 trail points,
          // organically pulling EVERY remaining ASCII segment down into the old entry hole!
          allowSlither = false;
          burrowTimer += step60;
          bossAngle += 0.30 * step60;
          bossX = eruptTargetX + Math.cos(bossAngle) * 25;
          bossY = eruptTargetY + Math.sin(bossAngle) * 25;
          // Advance synthetic underground distance so the tail finishes slithering down into the entry hole cleanly
          pushTrailSample(bossX, bossY, bossAngle, 0, true);

          if (burrowTimer >= 114) { // ~1.9 seconds
            bossState = 'burrow_up';
            stateTimer = 0;
            const pPos = getPlayerPos();
            bossAngle = Math.atan2(pPos.y - bossY, pPos.x - bossX);
            jawOpen = 1.0;
            jawSnap = 1.0;
            // Spawn exit hole for segments to crawl sequentially out of
            wormHoles.push({ x: bossX, y: bossY, radius: 3, maxRadius: 14, life: 5.8 });
            shakeAmp = 24;
            window.WPBossAudio.playErupt();
            spawnSandWaterfall(bossX, bossY, 44, 2.0, 0.42);
            // Massive original Nidhogg eruption explosion of 25 huge 2x icons!
            for (let i = 0; i < 25; i++) {
              spawnMimic('burrow_erupt', bossX, bossY, (i / 25) * Math.PI * 2 + (Math.random() - 0.5) * 0.25);
            }
          }
        } else if (bossState === 'burrow_up') {
          // Surge forward out of the exit hole, physically dragging all 28 ASCII segments out behind the head!
          allowSlither = false;
          bossScale = Math.min(1, bossScale + 0.048 * step60);
          bossX += Math.cos(bossAngle) * 14.0 * step60;
          bossY += Math.sin(bossAngle) * 14.0 * step60;
          if (Math.random() < 0.55) {
            spawnMimic('drill_sparks', bossX, bossY, bossAngle + (Math.random() - 0.5) * 2.8);
          }
          if (Math.random() < dt * 42) spawnSandWaterfall(bossX, bossY + 18, 3, 1.5, 0.28);
          pushTrailSample(bossX, bossY, bossAngle, bossScale, true);

          if (bossScale >= 1) {
            bossScale = 1.0;
            bossState = 'patrol';
          }
        }

        // Resample all 28 segments along the exact arc-length head trail
        syncSegmentsFromTrail(t, allowSlither);

        // Update all DOM .matrix-image mimic projectiles (matching original Nidhogg physics!)
        for (let i = mimics.length - 1; i >= 0; i--) {
          const m = mimics[i];
          if (m.friction < 1.0) {
            const drag = Math.pow(m.friction, step60);
            m.vx *= drag;
            m.vy *= drag;
          }
          m.x += m.vx * step60 * 0.65;
          m.y += m.vy * step60 * 0.65;
          m.rot += m.rotSpeed * step60;
          if (m.type === 'block_drop' && !m.impacted && typeof m.targetY === 'number' && m.y >= m.targetY) {
            m.impacted = true;
            shakeAmp = Math.max(shakeAmp, 11);
            window.WPBossAudio.playSlam();
            spawnSandWaterfall(m.x, m.targetY, 18, 1.5, 0.35);
            wormHoles.push({ x: m.x, y: m.targetY, radius: 4, maxRadius: 9, life: 2.2 });
          }
          m.el.style.transform =
            'translate3d(' + (m.x - m.w / 2).toFixed(1) + 'px, ' + (m.y - m.h / 2).toFixed(1) +
            'px, 0) scale(' + m.scale.toFixed(3) + ') rotate(' + m.rot.toFixed(3) + 'rad)';
          m.life -= step60;
          if (m.life <= 0 || (m.type === 'block_drop' && m.y > height + 240)) {
            if (m.el.isConnected) m.el.remove();
            mimics.splice(i, 1);
          }
        }

        for (let i = wormHoles.length - 1; i >= 0; i--) {
          const h = wormHoles[i];
          if (h.life > 0.6) {
            h.radius = Math.min(h.maxRadius, h.radius + dt * 32);
          } else {
            h.radius = Math.max(0, h.radius - dt * 26);
          }
          h.life -= dt;
          if (h.life <= 0 || h.radius <= 0.2) wormHoles.splice(i, 1);
        }

        for (let i = sandParticles.length - 1; i >= 0; i--) {
          const s = sandParticles[i];
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= dt;
          if (s.life <= 0) sandParticles.splice(i, 1);
        }

        for (let i = telegraphs.length - 1; i >= 0; i--) {
          const tg = telegraphs[i];
          tg.elapsed += dt;
          if (!tg.fired && tg.elapsed >= tg.duration) {
            tg.fired = true;
            if (typeof tg.onFire === 'function') tg.onFire();
            telegraphs.splice(i, 1);
          }
        }

        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) projectiles.splice(i, 1);
        }
      }

      // ============================================================
      // 5. LIVE MULTI-ORGAN PURE-ASCII RASTERIZATION ON 156x66 GRID
      // ============================================================
      function rasterizeAndDrawAsciiLeviathan(t) {
        clearAsciiBuffer();

        const aspect = cellW / cellH; // ~0.72 on 1280x720
        const enraged =
          bossState === 'devour_vacuum' || bossState === 'devour_windup' || bossState === 'gear_spit' ? 1 : 0;

        // 1. Swirling Pure-ASCII Trench Sinkholes
        for (const h of wormHoles) {
          const hc = pxToCol(h.x);
          const hr = pxToRow(h.y);
          const rad = h.radius;
          const rings = 3;
          for (let rg = 1; rg <= rings; rg++) {
            const rr = (rg / rings) * rad;
            const steps = Math.max(12, Math.round(rr * 5));
            for (let k = 0; k < steps; k++) {
              const a = (k / steps) * Math.PI * 2 + t * (rg % 2 === 0 ? 1.8 : -1.4);
              const cc = hc + (Math.cos(a) * rr) / aspect;
              const cr = hr + Math.sin(a) * rr * 0.56;
              const ch = rg === 3 ? (k % 2 === 0 ? '~' : '=') : rg === 2 ? ':' : '@';
              const ink = rg === 3 ? 10 : rg === 2 ? 13 : 0;
              plotCell(cc, cr, ch, ink, -20 + rg);
            }
          }
        }

        function dirGlyph(dx, dy) {
          const adx = Math.abs(dx * aspect);
          const ady = Math.abs(dy);
          if (adx > ady * 2.1) return '-';
          if (ady > adx * 2.1) return '|';
          return dx * dy > 0 ? '\\\\' : '/';
        }

        // 2. 28 Articulated Armored Spine Segments (Back-to-Front, Crisp Chitin Rings & Joints!)
        for (let i = NUM_SEGMENTS - 1; i >= 1; i--) {
          const pt = segs[i];
          if (!pt || pt.scale <= 0.04) continue;

          const u = i / (NUM_SEGMENTS - 1);
          const breath = 1 + 0.08 * Math.sin(t * 4.2 - i * 0.58);
          const segRad = (4.6 * (1 - u * 0.68) + 1.25) * pt.scale * breath;
          const sc = pxToCol(pt.x);
          const sr = pxToRow(pt.y);
          const rx = segRad / aspect;
          const c0 = Math.max(0, Math.floor(sc - rx - 1));
          const c1 = Math.min(GRID_COLS - 1, Math.ceil(sc + rx + 1));
          const r0 = Math.max(0, Math.floor(sr - segRad - 1));
          const r1 = Math.min(GRID_ROWS - 1, Math.ceil(sr + segRad + 1));
          const zBase = 100 - i * 2.5;

          for (let r = r0; r <= r1; r++) {
            for (let c = c0; c <= c1; c++) {
              const dx = (c - sc) * aspect;
              const dy = r - sr;
              const dist = Math.hypot(dx, dy);
              const nr = dist / Math.max(0.75, segRad);
              const ang = Math.atan2(dy, dx);
              const scallop = 0.08 * Math.cos(ang * 6 + i * 0.85);
              if (nr > 1.0 + scallop) continue;

              const nx = dx / Math.max(0.75, segRad);
              const ny = dy / Math.max(0.75, segRad);
              const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, nr * nr)));
              const light = clamp01(-nx * 0.34 - ny * 0.64 + nz * 0.66);
              const jointRing = nr > 0.72 && nr < 0.85;
              const vent = i % 2 === 0 && nr > 0.42 && nr < 0.72 && Math.abs(ny) < 0.34;
              const rim = nr >= 0.85;

              let ch, ink;
              if (vent) {
                const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 - i * 0.65);
                ch = pulse > 0.52 ? '*' : '=';
                ink = enraged ? (pulse > 0.5 ? 15 : 14) : (pulse > 0.52 ? 11 : 10);
              } else if (rim) {
                ch = pickContour(nx, ny, light);
                ink = light > 0.68 ? 5 : light > 0.42 ? 3 : 1;
              } else if (jointRing) {
                ch = ':';
                ink = 0;
              } else {
                const tex = (hash2(c + i * 3, r) - 0.5) * 0.14;
                const sh = clamp01(light + tex);
                ch = pickDensity(0.20 + sh * 0.76);
                ink = sh > 0.80 ? 5 : sh > 0.62 ? 4 : sh > 0.44 ? 3 : sh > 0.28 ? 2 : 1;
              }
              plotCell(c, r, ch, ink, zBase + nz * 2.2);
            }
          }

          // Continuous Serrated Dorsal Fin-Spines flexing along the outer arch
          const finLen = segRad * (0.85 + 0.26 * Math.sin(t * 5.0 - i * 0.5));
          const finAng = pt.angle - Math.PI * 0.5;
          const finSteps = Math.max(4, Math.round(finLen * 2.2));
          for (let s = 1; s <= finSteps; s++) {
            const ft = s / finSteps;
            const fc = sc + (Math.cos(finAng) * (segRad * 0.85 + ft * finLen)) / aspect;
            const fr = sr + Math.sin(finAng) * (segRad * 0.85 + ft * finLen);
            const ch = s === finSteps ? '^' : dirGlyph(Math.cos(finAng) / aspect, Math.sin(finAng));
            plotCell(fc, fr, ch, ft > 0.62 ? (enraged ? 14 : 11) : 4, zBase + 1.4);
          }

          // Continuous Articulated Ventral Digging-Claws paddling along the flanks every 2nd segment
          if (i % 2 === 1 && i < NUM_SEGMENTS - 3) {
            const clawSwing = Math.sin(t * 6.0 - i * 0.75) * 0.46;
            const cAng = pt.angle + Math.PI * 0.5 + clawSwing;
            for (let k = 1; k <= 6; k++) {
              const kt = k / 6;
              const cc = sc + (Math.cos(cAng) * (segRad * 0.86 + kt * 3.0)) / aspect;
              const cr = sr + Math.sin(cAng) * (segRad * 0.86 + kt * 3.0);
              const ch = k === 6 ? '>' : dirGlyph(Math.cos(cAng) / aspect, Math.sin(cAng));
              plotCell(cc, cr, ch, k >= 5 ? 8 : 3, zBase - 0.4);
            }
          }
        }

        // Forked Barbed Scorpion-Anchor Tail
        const tailPt = segs[NUM_SEGMENTS - 1];
        if (tailPt && tailPt.scale > 0.1) {
          const tc = pxToCol(tailPt.x);
          const tr = pxToRow(tailPt.y);
          for (let fork = -1; fork <= 1; fork += 2) {
            const fAng = tailPt.angle + Math.PI + fork * (0.44 + 0.18 * Math.sin(t * 5.4));
            for (let s = 1; s <= 10; s++) {
              const d = s * 0.75;
              const fc = tc + (Math.cos(fAng) * d) / aspect;
              const fr = tr + Math.sin(fAng) * d;
              plotCell(fc, fr, s === 10 ? (fork < 0 ? '^' : 'v') : dirGlyph(Math.cos(fAng) / aspect, Math.sin(fAng)), s >= 8 ? 11 : 10, 30);
            }
          }
        }

        // 3. 6 Continuous Depthkeeper Anchor-Cables & Fulgurite Resonance Frills off the collar
        const neckPt = segs[2] || { x: bossX, y: bossY, angle: bossAngle, scale: bossScale };
        if (neckPt.scale > 0.15) {
          const nc = pxToCol(neckPt.x);
          const nr = pxToRow(neckPt.y);
          for (let strand = 0; strand < 6; strand++) {
            const side = strand < 3 ? -1 : 1;
            const idxSide = strand % 3;
            const baseAng = neckPt.angle + Math.PI + side * (0.46 + idxSide * 0.34);
            const cableLen = (11 + idxSide * 4) * neckPt.scale;
            const steps = Math.max(8, Math.round(cableLen * 2.5));
            let prevC = nc + (Math.cos(baseAng) * 4.2) / aspect;
            let prevR = nr + Math.sin(baseAng) * 4.2;
            for (let step = 1; step <= steps; step++) {
              const u = step / steps;
              const dist = 4.2 + u * cableLen;
              const whip = Math.sin(u * 4.4 - t * 5.5 + strand * 1.1) * (0.8 + u * 3.8);
              const cc = nc + (Math.cos(baseAng) * dist - Math.sin(baseAng) * whip) / aspect;
              const cr = nr + Math.sin(baseAng) * dist + Math.cos(baseAng) * whip;
              const isHook = step === steps;
              const isNode = step % 7 === 0;
              const ch = isHook ? (side < 0 ? 'J' : 'L') : isNode ? '*' : dirGlyph(cc - prevC, cr - prevR);
              const ink = isHook ? 8 : isNode ? (enraged ? 15 : 11) : strand % 2 === 0 ? 10 : 9;
              plotCell(cc, cr, ch, ink, 118 + (side < 0 ? 5 : -4));
              prevC = cc;
              prevR = cr;
            }
          }
        }

        // 4. Colossal Quad-Jaw Head Assembly (Highest Z = 220..260, Unmistakable Silhouette!)
        if (bossScale > 0.05) {
          const hc = pxToCol(bossX);
          const hr = pxToRow(bossY);
          const mawRad = (3.4 + jawOpen * 5.0) * bossScale;
          const rxMaw = mawRad / aspect;

          // Inner Counter-Rotating Spiral Bore-Maw & Molten Spice-Fulgurite Throat
          for (let r = Math.floor(hr - mawRad - 1); r <= Math.ceil(hr + mawRad + 1); r++) {
            for (let c = Math.floor(hc - rxMaw - 1); c <= Math.ceil(hc + rxMaw + 1); c++) {
              const dx = (c - hc) * aspect;
              const dy = r - hr;
              const dist = Math.hypot(dx, dy);
              const nr = dist / Math.max(0.5, mawRad);
              if (nr > 1.0) continue;
              const ang = Math.atan2(dy, dx);

              if (nr < 0.34) {
                const swirl = Math.sin(ang * 4 - t * 8 + nr * 9);
                const ch = nr < 0.16 ? '@' : swirl > 0.25 ? '*' : ':';
                const ink = nr < 0.18 ? 15 : swirl > 0.25 ? 14 : 12;
                plotCell(c, r, ch, ink, 224);
              } else {
                const ring = nr < 0.56 ? 0 : nr < 0.79 ? 1 : 2;
                const spin = ring === 1 ? -t * 5.2 : t * (ring === 0 ? 4.4 : 3.2);
                const freq = ring === 0 ? 10 : ring === 1 ? 16 : 22;
                const tw = Math.sin(ang * freq + spin + nr * 3.0);
                if (tw > 0.10) {
                  const deg = ((ang * 180) / Math.PI + 360) % 180;
                  const ch = deg < 24 || deg > 156 ? '-' : deg < 66 ? '\\\\' : deg < 114 ? '|' : '/';
                  const ink = ring === 2 ? 11 : ring === 1 ? 8 : 14;
                  plotCell(c, r, ch, ink, 228 + ring);
                } else {
                  // Clear dark obsidian negative space so spinning fangs stand out sharply!
                  plotCell(c, r, ' ', 0, 225);
                }
              }
            }
          }

          // 4 Independently Hinged Long Scissor-Blade Splitting Armored Mandibles (Wide Open -> Violent Slap Shut!)
          for (let pIdx = 0; pIdx < 4; pIdx++) {
            const baseA = bossAngle + pIdx * (Math.PI * 0.5) + Math.PI * 0.25;
            const flutter = Math.sin(t * 5.5 + pIdx * 1.57) * 0.08 * jawOpen;
            const clampRot = (1 - jawOpen) * 0.28 * (pIdx % 2 === 0 ? 1 : -1);
            const slapKick = jawSlap * 0.22 * (pIdx % 2 === 0 ? -1 : 1);
            const a = baseA + flutter + clampRot + slapKick;
            const spreadDist = (1.8 + jawOpen * 6.8) * bossScale;
            const pc = hc + (Math.cos(a) * spreadDist) / aspect;
            const pr = hr + Math.sin(a) * spreadDist;
            const pLen = 6.6 * bossScale;
            const pWid = 3.0 * bossScale;
            const ca = Math.cos(a);
            const sa = Math.sin(a);

            for (let u = -pLen; u <= pLen; u += 0.5) {
              const taper = 1 - Math.pow(Math.abs(u / pLen), 1.25) * 0.80;
              const hw = pWid * taper;
              const bend = (u / pLen) * (u / pLen) * 1.15 * (pIdx % 2 === 0 ? 1 : -1);
              for (let v = -hw; v <= hw; v += 0.5) {
                const lx = u * ca - (v + bend) * sa;
                const ly = u * sa + (v + bend) * ca;
                const gc = pc + lx / aspect;
                const gr = pr + ly;
                const edge = Math.abs(v) > hw * 0.65 || Math.abs(u) > pLen * 0.82;
                const innerFang = u < -pLen * 0.32 && Math.abs(v) < hw * 0.88;
                const rune = Math.abs(v) < 0.55 && Math.abs(u) < pLen * 0.58;
                const light = clamp01(0.66 - ly * 0.08 - lx * 0.04);

                let ch, ink;
                if (innerFang) {
                  ch = Math.abs(ca) > Math.abs(sa) ? (ca > 0 ? '<' : '>') : (sa > 0 ? '^' : 'v');
                  ink = jawSlap > 0.35 ? 15 : 8;
                } else if (rune) {
                  ch = enraged || jawSlap > 0.35 ? '*' : '=';
                  ink = jawSlap > 0.35 ? 15 : enraged ? 14 : 11;
                } else if (edge) {
                  ch = pickContour(lx, ly, light);
                  ink = light > 0.58 ? 5 : 3;
                } else {
                  ch = pickDensity(0.30 + light * 0.62);
                  ink = light > 0.72 ? 5 : light > 0.52 ? 4 : light > 0.34 ? 3 : 2;
                }
                plotCell(gc, gr, ch, ink, 242 + (innerFang ? 6 : 0));
              }
            }
          }

          // Mandible Clap Shock-Sparks right at the jaws' pinch point when slapping shut!
          if (jawSlap > 0.25) {
            const sparkRad = (2.8 + (1 - jawSlap) * 4.2) * bossScale;
            for (let k = 0; k < 12; k++) {
              const sa = (k / 12) * Math.PI * 2 + jawSlap * 1.4;
              const sc = hc + (Math.cos(sa) * sparkRad) / aspect;
              const sr = hr + Math.sin(sa) * sparkRad;
              plotCell(sc, sr, k % 2 === 0 ? '*' : 'X', k % 3 === 0 ? 11 : 15, 258);
            }
          }

          // Twin Glowing Predatory Fulgurite Brow Eyes behind the dorsal collar
          for (let side = -1; side <= 1; side += 2) {
            const eAng = bossAngle + Math.PI + side * 0.62;
            const ec = hc + (Math.cos(eAng) * 5.8 * bossScale) / aspect;
            const er = hr + Math.sin(eAng) * 5.8 * bossScale;
            plotCell(ec - 1, er, '<', 11, 252);
            plotCell(ec, er, enraged ? '@' : 'O', enraged ? 15 : 14, 253);
            plotCell(ec + 1, er, '>', 11, 252);
          }
        }

        // 5. Pure-ASCII Cascading Sand Waterfalls & Vortex Data Streams
        for (const s of sandParticles) {
          plotCell(pxToCol(s.x), pxToRow(s.y), s.glyph, s.ink, 155);
        }

        // 6. Pure-ASCII Sandstone/Fulgurite Shrapnel Spears
        for (const p of projectiles) {
          const pc = pxToCol(p.x);
          const pr = pxToRow(p.y);
          const deg = ((p.ang * 180) / Math.PI + 360) % 360;
          const headCh =
            deg < 35 || deg >= 325 ? '>' :
            deg < 145 && deg >= 55 ? 'v' :
            deg < 235 && deg >= 145 ? '<' :
            deg < 325 && deg >= 235 ? '^' : '*';
          const tailCh = Math.abs(Math.cos(p.ang)) > Math.abs(Math.sin(p.ang)) ? '=' : '|';
          const inkHead = p.cyan ? 11 : 8;
          const inkTail = p.cyan ? 10 : 14;
          plotCell(pc, pr, headCh, inkHead, 160);
          plotCell(pc - Math.cos(p.ang) * 1.1 / aspect, pr - Math.sin(p.ang) * 1.1, '#', inkTail, 159);
          plotCell(pc - Math.cos(p.ang) * 2.2 / aspect, pr - Math.sin(p.ang) * 2.2, tailCh, p.cyan ? 9 : 4, 158);
        }

        // Flush unified upright ASCII buffer in <= 16 ink-batched passes!
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        if (shakeAmp > 0.4) {
          ctx.translate((Math.random() - 0.5) * shakeAmp, (Math.random() - 0.5) * shakeAmp);
        }
        ctx.font = fontSpec;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let b = 0; b < 16; b++) inkBuckets[b].length = 0;
        for (let i = 0; i < activeCount; i++) {
          const idx = activeIndices[i];
          const ink = inkBuf[idx];
          if (ink < 16) inkBuckets[ink].push(idx);
        }

        for (let b = 0; b < 16; b++) {
          const bucket = inkBuckets[b];
          if (bucket.length === 0) continue;
          ctx.fillStyle = INKS[b];
          for (let j = 0; j < bucket.length; j++) {
            const idx = bucket[j];
            const r = (idx / GRID_COLS) | 0;
            const c = idx - r * GRID_COLS;
            ctx.fillText(charBuf[idx], gridOffX + (c + 0.5) * cellW, gridOffY + (r + 0.5) * cellH);
          }
        }
        ctx.restore();
      }

      // ============================================================
      // 6. LOCKED SINGLE-SOURCE-OF-TRUTH TELEGRAPH OVERLAY
      // ============================================================
      function renderTelegraphOverlay(t) {
        fctx.clearRect(0, 0, width, height);
        for (const tg of telegraphs) {
          const prog = Math.max(0, Math.min(1, tg.elapsed / tg.duration));
          fctx.save();
          if (tg.kind === 'crater') {
            fctx.strokeStyle = tg.erupt ? '#FF6A1A' : '#FFA938';
            fctx.fillStyle = tg.erupt
              ? 'rgba(255, 106, 26, ' + (0.08 + prog * 0.16).toFixed(2) + ')'
              : 'rgba(255, 169, 56, ' + (0.06 + prog * 0.14).toFixed(2) + ')';
            fctx.lineWidth = 2.2;
            fctx.setLineDash([8, 6]);
            fctx.beginPath();
            fctx.arc(tg.x, tg.y, tg.radius, 0, Math.PI * 2);
            fctx.fill();
            fctx.stroke();
            fctx.setLineDash([]);
            fctx.strokeStyle = '#FFE999';
            fctx.lineWidth = 2.0;
            fctx.beginPath();
            fctx.arc(tg.x, tg.y, tg.radius * (1 - prog), 0, Math.PI * 2);
            fctx.stroke();
          } else if (tg.kind === 'cone') {
            fctx.fillStyle = 'rgba(47, 212, 223, ' + (0.08 + prog * 0.12).toFixed(2) + ')';
            fctx.strokeStyle = 'rgba(166, 255, 248, 0.85)';
            fctx.lineWidth = 2.0;
            fctx.setLineDash([9, 6]);
            fctx.beginPath();
            fctx.moveTo(tg.x, tg.y);
            fctx.arc(tg.x, tg.y, tg.radius, tg.angle - tg.spread, tg.angle + tg.spread);
            fctx.closePath();
            fctx.fill();
            fctx.stroke();
            fctx.setLineDash([]);
          } else if (tg.kind === 'ray') {
            fctx.strokeStyle = 'rgba(255, 169, 56, ' + (0.28 + prog * 0.55).toFixed(2) + ')';
            fctx.lineWidth = 1.4 + prog * 1.8;
            fctx.setLineDash([6, 6]);
            fctx.beginPath();
            fctx.moveTo(tg.x, tg.y);
            fctx.lineTo(tg.x + Math.cos(tg.angle) * tg.length, tg.y + Math.sin(tg.angle) * tg.length);
            fctx.stroke();
            fctx.setLineDash([]);
          }
          fctx.restore();
        }

        // Crisp ASCII dodge reticle
        fctx.save();
        fctx.font = 'bold 14px "Courier New", monospace';
        fctx.textAlign = 'center';
        fctx.textBaseline = 'middle';
        fctx.fillStyle = '#A6FFF8';
        fctx.fillText(Math.sin(t * 7) > 0 ? '[+]' : '(+)', targetX, targetY);
        fctx.restore();
      }

      function frame(now) {
        const dt = window.WPBossTime.tick(now);
        const t = (now - prevTime) * 0.001 + 10;
        drawObsidianTrenchBackdrop(dt, t);
        update(dt, t);
        rasterizeAndDrawAsciiLeviathan(t);
        renderTelegraphOverlay(t);
        requestAnimationFrame(frame);
      }

      window.WPBossLoading.finish();
      window.WPBossStory.say(DATA.meta.introLine);
      requestAnimationFrame(frame);
    })();
  </script>
</body>
</html>
`;
}
