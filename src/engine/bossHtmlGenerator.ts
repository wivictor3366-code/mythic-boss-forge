import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { ATTACK_PRESETS, synthesizeAttackFrames } from './attackSynthesizer';
import {
  HYDRA_ATTACK_PRESETS,
  synthesizeHydraAttackFrames,
} from './hydraAttackSynthesizer';
import {
  KRAKEN_ATTACK_PRESETS,
  synthesizeKrakenAttackFrames,
} from './krakenAttackSynthesizer';
import { FRAME_CLIP_PRESETS } from './presets';
import { shadeToColor } from './remapper';
import type { ColorThemePreset, CreatureId, RebuiltFrame } from './types';

/**
 * Compact run-encoded non-space segment on a single text row:
 * [startCol, charactersString, styleCodesString]
 * styleCodes digits:
 *   '0'..'3' -> theme.palette[0..3]
 *   '4'      -> strike VFX mid accent ink
 *   '5'      -> strike VFX bright accent ink
 */
export type CompactSpan = [number, string, string];

export interface CompactEncodedFrame {
  /** Column count */
  w: number;
  /** Row count */
  h: number;
  /** Duration multiplier (e.g. 1.65 for hitstop) */
  d: number;
  /** Phase code: 0 = idle/recovery, 1 = windup, 2 = active */
  p: 0 | 1 | 2;
  /** Sparse non-empty rows: [rowIndex, spans] */
  r: Array<[number, CompactSpan[]]>;
}

export interface BossArenaPalette {
  bgCenter: string;
  bgEdge: string;
  vignetteRgba: string;
  scanlineRgba: string;
  accentHex: string;
  accentBrightHex: string;
  accentRgb: string;
  dangerHex: string;
  dangerRgb: string;
  hudText: string;
  hudSubtle: string;
  inkColors: [string, string, string, string, string, string];
  isLight: boolean;
}

export interface BossHtmlOptions {
  /** Which creature boss to compile ('kraken' | 'hydra' | 'griffin'; defaults to 'griffin' for legacy callers) */
  creature?: CreatureId;
  /** All 48 rebuilt source frames (in canonical right-facing orientation) */
  allRebuiltFrames: RebuiltFrame[];
  theme: ColorThemePreset;
  textSetName: string;
  bossTitle?: string;
  bossSubtitle?: string;
}

export interface DecodedCompactFrame {
  cols: number;
  rows: number;
  durationScale: number;
  phaseCode: 0 | 1 | 2;
  lines: string[];
  styleGrid: Uint8Array;
}

export function escapeHtmlText(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonForScriptTag(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function resolveBossArenaPalette(theme: ColorThemePreset): BossArenaPalette {
  const makeInks = (
    vfxMid: string,
    vfxBright: string
  ): [string, string, string, string, string, string] => [
    theme.palette[0],
    theme.palette[1],
    theme.palette[2],
    theme.palette[3],
    vfxMid,
    vfxBright,
  ];

  switch (theme.id) {
    case 'abyssal-trench':
      return {
        bgCenter: '#06202C',
        bgEdge: '#010409',
        vignetteRgba: 'rgba(1, 5, 12, 0.88)',
        scanlineRgba: 'rgba(0, 224, 210, 0.04)',
        accentHex: '#2EE6D6',
        accentBrightHex: '#C8FFF6',
        accentRgb: '46, 230, 214',
        dangerHex: '#00C8D4',
        dangerRgb: '0, 200, 212',
        hudText: '#D8FFF9',
        hudSubtle: 'rgba(140, 235, 226, 0.72)',
        inkColors: makeInks('#00E0D0', '#D4FFF9'),
        isLight: false,
      };
    case 'crimson-bay':
      return {
        bgCenter: '#2B0613',
        bgEdge: '#050108',
        vignetteRgba: 'rgba(6, 0, 8, 0.88)',
        scanlineRgba: 'rgba(255, 59, 89, 0.045)',
        accentHex: '#FF4D6B',
        accentBrightHex: '#FFD479',
        accentRgb: '255, 77, 107',
        dangerHex: '#FF294F',
        dangerRgb: '255, 41, 79',
        hudText: '#FFE4EA',
        hudSubtle: 'rgba(255, 180, 196, 0.74)',
        inkColors: makeInks('#FF3B59', '#FFD479'),
        isLight: false,
      };
    case 'arcane-jade':
      return {
        bgCenter: '#082418',
        bgEdge: '#020805',
        vignetteRgba: 'rgba(1, 10, 6, 0.86)',
        scanlineRgba: 'rgba(76, 230, 154, 0.045)',
        accentHex: '#4CE69A',
        accentBrightHex: '#D8FFF0',
        accentRgb: '76, 230, 154',
        dangerHex: '#10B981',
        dangerRgb: '16, 185, 129',
        hudText: '#E2FFF4',
        hudSubtle: 'rgba(154, 240, 200, 0.76)',
        inkColors: makeInks('#2EE89A', '#D8FFF0'),
        isLight: false,
      };
    case 'ember-forge':
      return {
        bgCenter: '#2D100C',
        bgEdge: '#070303',
        vignetteRgba: 'rgba(10, 2, 2, 0.86)',
        scanlineRgba: 'rgba(242, 129, 68, 0.05)',
        accentHex: '#F28144',
        accentBrightHex: '#FFE8B8',
        accentRgb: '242, 129, 68',
        dangerHex: '#EF4444',
        dangerRgb: '239, 68, 68',
        hudText: '#FFF0D8',
        hudSubtle: 'rgba(255, 200, 160, 0.72)',
        inkColors: makeInks('#F97316', '#FFE8B8'),
        isLight: false,
      };
    case 'ivory-woodcut':
      return {
        bgCenter: '#1B2230',
        bgEdge: '#05070B',
        vignetteRgba: 'rgba(4, 6, 11, 0.86)',
        scanlineRgba: 'rgba(203, 213, 225, 0.04)',
        accentHex: '#CBD5E1',
        accentBrightHex: '#FFFFFF',
        accentRgb: '203, 213, 225',
        dangerHex: '#60A5FA',
        dangerRgb: '96, 165, 250',
        hudText: '#F8FAFC',
        hudSubtle: 'rgba(203, 213, 225, 0.72)',
        inkColors: makeInks('#93C5FD', '#FFFFFF'),
        isLight: false,
      };
    case 'parchment-ink':
      return {
        bgCenter: '#F2E9D8',
        bgEdge: '#B9A483',
        vignetteRgba: 'rgba(48, 34, 18, 0.42)',
        scanlineRgba: 'rgba(20, 16, 12, 0.035)',
        accentHex: '#8C2D19',
        accentBrightHex: '#3B180E',
        accentRgb: '140, 45, 25',
        dangerHex: '#B91C1C',
        dangerRgb: '185, 28, 28',
        hudText: '#1F160E',
        hudSubtle: 'rgba(48, 34, 18, 0.76)',
        inkColors: makeInks('#B91C1C', '#7C2D12'),
        isLight: true,
      };
    case 'gilded-heraldry':
    default:
      return {
        bgCenter: '#241B0D',
        bgEdge: '#060504',
        vignetteRgba: 'rgba(8, 5, 2, 0.86)',
        scanlineRgba: 'rgba(229, 178, 76, 0.045)',
        accentHex: '#E5B24C',
        accentBrightHex: '#FFF0C2',
        accentRgb: '229, 178, 76',
        dangerHex: '#EF4444',
        dangerRgb: '239, 68, 68',
        hudText: '#FFF3D1',
        hudSubtle: 'rgba(242, 206, 134, 0.74)',
        inkColors: makeInks('#F59E3F', '#FFF4CC'),
        isLight: false,
      };
  }
}

export function encodeFrameCompact(
  frame: RebuiltFrame,
  theme: ColorThemePreset
): CompactEncodedFrame {
  const { rows, cols, lines, shades, vfxMask } = frame;
  const encodedRows: Array<[number, CompactSpan[]]> = [];

  for (let r = 0; r < rows; r++) {
    const chars = Array.from(lines[r] ?? '');
    const spans: CompactSpan[] = [];
    let c = 0;

    while (c < cols) {
      const idx = r * cols + c;
      const shade = shades[idx] ?? 0;
      const isVfx = vfxMask ? vfxMask[idx] === 1 : false;
      const ch = chars[c] ?? ' ';

      if ((shade <= 0 && !isVfx) || ch === ' ') {
        c++;
        continue;
      }

      const startCol = c;
      let textRun = '';
      let styleRun = '';

      while (c < cols) {
        const curIdx = r * cols + c;
        const curShade = shades[curIdx] ?? 0;
        const curVfx = vfxMask ? vfxMask[curIdx] === 1 : false;
        const curCh = chars[c] ?? ' ';

        if ((curShade <= 0 && !curVfx) || curCh === ' ') {
          break;
        }

        let code = '0';
        if (curVfx) {
          code = curShade >= 0.78 ? '5' : '4';
        } else {
          const hex = shadeToColor(curShade, theme);
          const stopIdx = theme.palette.indexOf(hex);
          code = String(stopIdx >= 0 ? stopIdx : 3);
        }

        textRun += curCh;
        styleRun += code;
        c++;
      }

      if (textRun.length > 0) {
        spans.push([startCol, textRun, styleRun]);
      }
    }

    if (spans.length > 0) {
      encodedRows.push([r, spans]);
    }
  }

  const phaseCode: 0 | 1 | 2 =
    frame.phase === 'windup' ? 1 : frame.phase === 'active' ? 2 : 0;

  return {
    w: cols,
    h: rows,
    d: Number((frame.durationScale ?? 1).toFixed(2)),
    p: phaseCode,
    r: encodedRows,
  };
}

export function decodeFrameCompact(
  encoded: CompactEncodedFrame
): DecodedCompactFrame {
  const { w: cols, h: rows } = encoded;
  const gridChars: string[][] = Array.from({ length: rows }, () =>
    new Array<string>(cols).fill(' ')
  );
  const styleGrid = new Uint8Array(rows * cols);

  for (const [rowIdx, spans] of encoded.r) {
    if (rowIdx < 0 || rowIdx >= rows) continue;
    const rowArr = gridChars[rowIdx];
    for (const [startCol, textRun, styleRun] of spans) {
      const chars = Array.from(textRun);
      for (let i = 0; i < chars.length; i++) {
        const col = startCol + i;
        if (col < 0 || col >= cols) continue;
        rowArr[col] = chars[i];
        const codeNum = Number(styleRun[i] ?? '0');
        styleGrid[rowIdx * cols + col] = (Number.isFinite(codeNum) ? codeNum : 0) + 1;
      }
    }
  }

  return {
    cols,
    rows,
    durationScale: encoded.d,
    phaseCode: encoded.p,
    lines: gridChars.map((row) => row.join('')),
    styleGrid,
  };
}

const KRAKEN_STORY_PHASES = [
  'The trench opens—six living coils rise from the abyssal floor.',
  'Read the current before the whip cracks along the vector!',
  'Barbed tide sweeps across the strait—jump the red line!',
  'The mantle inhales... brace for the seven-ray ink spew!',
  'Crushing coils surround your footing from every compass point.',
  'Still afloat inside the drowning gyre? The deep respects stubborn prey.',
  'Tidal pillars erupt from below—no dry stone remains!',
  'Tentacles coil into tight spirals before snapping straight through!',
  'The Kamuy does not chase blindly; the whole tide arrives at once.',
  'Abyssal ink darkens the trench while the barbs sweep low.',
  'Eight spokes tighten into a whirlpool—find the seam between waves!',
  'Every glyph in this hull was carved by crushing pressure.',
  'Whip, sweep, pillar, and coil—endure the full leviathan tempest!',
  'One final maelstrom from the bottom of the bay—hold your breath!',
  'Seven minutes in the trench... the tide finally recedes before you.',
];

const HYDRA_STORY_PHASES = [
  'Three throats, one jade hunger. Which jaw will you watch first?',
  'Each head fires down its own vector—read all three lanes!',
  'Keep your eyes low—my coiled tail cleaves straight across the mire.',
  'When both forelegs rise, twin seismic fissures split the ground!',
  'Left fang, apex fang, right fang—three staggered strikes in sequence.',
  'Still breathing through the jade venom haze? Impressive prey.',
  'A sweeping tail cleave leaves nothing upright along its line!',
  'Three necks fanning wide... brace for the triple venom deluge!',
  'Every scale is woven from living runes and mire-born spite.',
  'Heavy claws crush stone; triple jaws reap what survives.',
  'Dance between the jade coils—every limb hunts on its own rhythm.',
  'The mire remembers every challenger who misread the whip.',
  'Heads, claws, and tail—all eight limbs move as a single storm!',
  'One final tri-head deluge from the jade pit—endure if you can!',
  'Seven minutes in the serpent pit... even three crowns must bow.',
];

const GRIFFIN_STORY_PHASES = [
  'Every feather is carved from oath and iron. Do you dare look up?',
  'My talons have split marble thrones since the First Dawn.',
  'Watch the horizon—when the wings part, the storm obeys.',
  'Steel yourself! A single lunge crosses the whole courtyard.',
  'Two wings, two gales—neither yields to mortal footing.',
  'You still stand beneath my shadow? How admirably stubborn.',
  'Ascend, stoop, shatter! The sky remembers every prey.',
  'Hear the heraldic roar! Even the stone pillars tremble!',
  'My text-forged plumage burns brighter with every wingbeat.',
  'No ward holds against twin talons from the zenith.',
  'Gale and claw—can you read the wind before it strikes?',
  'The spire crowns only those who endure the full tempest.',
  'Every limb, every feather, every glyph bends to the hunt!',
  'One final stoop from the golden zenith—stand your ground!',
  'Seven minutes of storm... and still your spirit refuses to break.',
];

/**
 * Generates a 100% standalone, self-contained HTML Boss Encounter file
 * with exact kinematic lane telegraphs (laneKinematics === projectile trajectory),
 * palette-matched VFX, and distinct fight engines for Kraken, Hydra, and Griffin.
 */
export function generateBossHtml(options: BossHtmlOptions): string {
  const creature: CreatureId = options.creature ?? 'griffin';
  const { allRebuiltFrames, theme, textSetName } = options;

  const isKraken = creature === 'kraken';
  const isHydra = creature === 'hydra';

  const defaultTitle = isKraken
    ? 'Abyssal Kraken'
    : isHydra
      ? 'Venom Hydra'
      : 'Gilded Griffin';
  const defaultSubtitle = isKraken
    ? 'Lash of the Abyssal Trench'
    : isHydra
      ? 'Tri-Headed Mire Sovereign'
      : 'Sovereign of the Sun Spire';

  const bossTitle = (options.bossTitle ?? defaultTitle).trim() || defaultTitle;
  const bossSubtitle =
    (options.bossSubtitle ?? defaultSubtitle).trim() || defaultSubtitle;

  if (allRebuiltFrames.length === 0) {
    throw new Error('Cannot generate boss file without rebuilt sprite frames.');
  }

  const arenaPalette = resolveBossArenaPalette(theme);
  const idleClip = FRAME_CLIP_PRESETS[0]; // 16-frame master idle loop
  const idleFrames = idleClip.frameIndices
    .map((idx) => allRebuiltFrames[idx])
    .filter((f): f is RebuiltFrame => Boolean(f));

  let atkBanks: Record<string, RebuiltFrame[]>;
  let fpsMap: Record<string, number>;
  let attackOrder: string[];
  let refCols: number;
  let refRows: number;

  if (isKraken) {
    const lash = synthesizeKrakenAttackFrames(allRebuiltFrames, 'kraken-tentacle-lash', false);
    const sweep = synthesizeKrakenAttackFrames(allRebuiltFrames, 'kraken-barbed-sweep', false);
    const ink = synthesizeKrakenAttackFrames(allRebuiltFrames, 'kraken-ink-spew', false);
    const maelstrom = synthesizeKrakenAttackFrames(allRebuiltFrames, 'kraken-maelstrom', false);

    atkBanks = {
      idle: idleFrames,
      lash,
      sweep,
      ink,
      maelstrom,
    };
    fpsMap = {
      idle: idleClip.recommendedFps,
      lash: KRAKEN_ATTACK_PRESETS[0].recommendedFps,
      sweep: KRAKEN_ATTACK_PRESETS[1].recommendedFps,
      ink: KRAKEN_ATTACK_PRESETS[2].recommendedFps,
      maelstrom: KRAKEN_ATTACK_PRESETS[3].recommendedFps,
    };
    attackOrder = [
      'TENTACLE_LASH',
      'BARBED_SWEEP',
      'INK_SPEW',
      'CRUSHING_COIL',
      'WHIRLPOOL',
      'TIDAL_PILLARS',
    ];
    refCols = lash[0]?.cols ?? 166;
    refRows = lash[0]?.rows ?? 88;
  } else if (isHydra) {
    const triBite = synthesizeHydraAttackFrames(allRebuiltFrames, 'hydra-tri-bite', false);
    const tailWhip = synthesizeHydraAttackFrames(allRebuiltFrames, 'hydra-tail-whip', false);
    const clawStomp = synthesizeHydraAttackFrames(allRebuiltFrames, 'hydra-claw-stomp', false);
    const venomDeluge = synthesizeHydraAttackFrames(allRebuiltFrames, 'hydra-venom-deluge', false);

    atkBanks = {
      idle: idleFrames,
      triBite,
      tailWhip,
      clawStomp,
      venomDeluge,
    };
    fpsMap = {
      idle: idleClip.recommendedFps,
      triBite: HYDRA_ATTACK_PRESETS[0].recommendedFps,
      tailWhip: HYDRA_ATTACK_PRESETS[1].recommendedFps,
      clawStomp: HYDRA_ATTACK_PRESETS[2].recommendedFps,
      venomDeluge: HYDRA_ATTACK_PRESETS[3].recommendedFps,
    };
    attackOrder = ['TRI_BITE', 'TAIL_WHIP', 'CLAW_STOMP', 'VENOM_DELUGE'];
    refCols = triBite[0]?.cols ?? 161;
    refRows = triBite[0]?.rows ?? 72;
  } else {
    const talon = synthesizeAttackFrames(allRebuiltFrames, 'atk-talon-lunge', false);
    const gale = synthesizeAttackFrames(allRebuiltFrames, 'atk-gale-slash', false);
    const dive = synthesizeAttackFrames(allRebuiltFrames, 'atk-sky-dive', false);
    const roar = synthesizeAttackFrames(allRebuiltFrames, 'atk-roar-burst', false);

    atkBanks = {
      idle: idleFrames,
      talon,
      gale,
      dive,
      roar,
    };
    fpsMap = {
      idle: idleClip.recommendedFps,
      talon: ATTACK_PRESETS.find((a) => a.id === 'atk-talon-lunge')?.recommendedFps ?? 14,
      gale: ATTACK_PRESETS.find((a) => a.id === 'atk-gale-slash')?.recommendedFps ?? 14,
      dive: ATTACK_PRESETS.find((a) => a.id === 'atk-sky-dive')?.recommendedFps ?? 15,
      roar: ATTACK_PRESETS.find((a) => a.id === 'atk-roar-burst')?.recommendedFps ?? 12,
    };
    attackOrder = ['TALON_LUNGE', 'GALE_BLAST', 'SKY_DIVE', 'ROAR_BURST'];
    refCols = talon[0]?.cols ?? 162;
    refRows = talon[0]?.rows ?? 74;
  }

  const encodedBanks: Record<string, CompactEncodedFrame[]> = {};
  for (const [k, frames] of Object.entries(atkBanks)) {
    encodedBanks[k] = frames.map((f) => encodeFrameCompact(f, theme));
  }

  const bankPayload = {
    meta: {
      creature,
      title: bossTitle,
      subtitle: bossSubtitle,
      textSetName,
      themeName: theme.name,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      refCols,
      refRows,
      inks: arenaPalette.inkColors,
      attackOrder,
    },
    fps: fpsMap,
    banks: encodedBanks,
  };

  const storyConfig = {
    intro: isKraken
      ? `${bossTitle.toUpperCase()} — THE TRENCH OPENS AND THE TIDE RISES...`
      : isHydra
        ? `${bossTitle.toUpperCase()} — THREE THROATS AWAKEN IN THE JADE MIRE...`
        : `${bossTitle.toUpperCase()} — THE SUN SPIRE AWAKENS...`,
    defeat: isKraken
      ? 'THE TIDE RECEDES. THE ABYSSAL TRENCH FALLS SILENT.'
      : isHydra
        ? 'ALL THREE CROWNS SINK BENEATH THE JADE MIRE.'
        : 'THE GILDED WINGS FOLD INTO SILENCE. THE SPIRE IS YOURS.',
    phases: isKraken
      ? KRAKEN_STORY_PHASES
      : isHydra
        ? HYDRA_STORY_PHASES
        : GRIFFIN_STORY_PHASES,
  };

  const escapedTitle = escapeHtmlText(bossTitle);
  const escapedSubtitle = escapeHtmlText(bossSubtitle);
  const escapedTextSet = escapeHtmlText(textSetName);
  const encodedPayloadJson = safeJsonForScriptTag(bankPayload);
  const storyConfigJson = safeJsonForScriptTag(storyConfig);

  const faviconPath = isKraken
    ? `<circle cx="32" cy="24" r="13" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="3.5"/><path d="M18 35 Q12 48 16 54 M26 37 Q24 50 28 56 M38 37 Q40 50 36 56 M46 35 Q52 48 48 54" fill="none" stroke="${arenaPalette.accentBrightHex}" stroke-width="3" stroke-linecap="round"/>`
    : isHydra
      ? `<path d="M12 46 Q18 22 24 28 Q32 10 32 28 Q40 22 52 46" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="24" r="3.5" fill="${arenaPalette.accentBrightHex}"/><circle cx="32" cy="14" r="4" fill="${arenaPalette.accentBrightHex}"/><circle cx="44" cy="24" r="3.5" fill="${arenaPalette.accentBrightHex}"/>`
      : `<path d="M12 44 L22 18 L32 30 L42 18 L52 44 Z" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="40" r="5" fill="${arenaPalette.accentBrightHex}"/>`;

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${arenaPalette.bgEdge}"/>${faviconPath}</svg>`
  );

  const glowFilterCss = arenaPalette.isLight
    ? `drop-shadow(0 0 18px rgba(${arenaPalette.accentRgb}, 0.25)) drop-shadow(0 8px 18px rgba(20, 14, 8, 0.22))`
    : `drop-shadow(0 0 24px rgba(${arenaPalette.accentRgb}, 0.55)) drop-shadow(0 0 58px rgba(${arenaPalette.accentRgb}, 0.28))`;

  return `<!DOCTYPE html>
<html lang="en" data-boss-load="loading">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapedTitle} — ${escapedSubtitle}</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg}" />
  <style>
    :root {
      --bg-center: ${arenaPalette.bgCenter};
      --bg-edge: ${arenaPalette.bgEdge};
      --accent: ${arenaPalette.accentHex};
      --accent-bright: ${arenaPalette.accentBrightHex};
      --accent-rgb: ${arenaPalette.accentRgb};
      --danger: ${arenaPalette.dangerHex};
      --danger-rgb: ${arenaPalette.dangerRgb};
      --hud-text: ${arenaPalette.hudText};
      --hud-subtle: ${arenaPalette.hudSubtle};
      --flash: 0;
      --flash-x: 50%;
      --flash-y: 50%;
    }

    *, *::before, *::after { box-sizing: border-box; }

    body {
      margin: 0;
      padding: 0;
      background-color: var(--bg-edge);
      background-image:
        radial-gradient(circle at 50% 42%, var(--bg-center) 0%, var(--bg-edge) 74%),
        radial-gradient(circle at 20% 20%, rgba(var(--accent-rgb), 0.14) 0%, transparent 45%),
        radial-gradient(circle at 82% 78%, rgba(var(--danger-rgb), 0.10) 0%, transparent 48%);
      min-height: 100vh;
      overflow: hidden;
      font-family: 'Georgia', 'Times New Roman', serif;
      color: var(--hud-text);
      user-select: none;
      -webkit-user-select: none;
      cursor: crosshair;
    }

    #arena-fx {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 15;
    }

    .overlay {
      position: fixed;
      inset: 0;
      pointer-events: none;
      background:
        repeating-linear-gradient(
          0deg,
          transparent 0px,
          transparent 2px,
          ${arenaPalette.scanlineRgba} 3px,
          ${arenaPalette.scanlineRgba} 4px
        ),
        radial-gradient(circle at center, transparent 42%, ${arenaPalette.vignetteRgba} 100%);
      z-index: 90;
    }

    #flash-veil {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 95;
      background: radial-gradient(
        circle at var(--flash-x) var(--flash-y),
        rgba(var(--accent-rgb), calc(var(--flash) * 0.68)) 0%,
        rgba(var(--danger-rgb), calc(var(--flash) * 0.30)) 38%,
        transparent 72%
      );
      mix-blend-mode: ${arenaPalette.isLight ? 'multiply' : 'screen'};
    }

    #boss-canvas {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 20;
      filter: ${glowFilterCss};
      will-change: transform, left, top, opacity;
      transition: opacity 0.25s ease;
    }

    #boss-canvas.boss-hit-flash {
      filter: brightness(1.42) drop-shadow(0 0 38px rgba(var(--accent-rgb), 0.95));
    }

    .matrix-image {
      position: fixed;
      pointer-events: none;
      z-index: 30;
      transform: translate(-50%, -50%);
      will-change: transform, left, top;
      filter: drop-shadow(0 0 12px rgba(var(--accent-rgb), 0.78));
    }

    .matrix-image.burst-tint {
      opacity: 0.72;
      filter: drop-shadow(0 0 10px rgba(var(--danger-rgb), 0.85));
    }

    /* Exact kinematic lane telegraphs (transform-origin: top center, height = exact travel dist) */
    .telegraph {
      position: fixed;
      pointer-events: none;
      z-index: 12;
      overflow: hidden;
    }

    .telegraph.lane {
      border: 2px dashed rgba(var(--accent-rgb), 0.88);
      border-radius: 6px;
      background: rgba(var(--danger-rgb), 0.09);
      box-shadow: 0 0 18px rgba(var(--accent-rgb), 0.28), inset 0 0 18px rgba(var(--danger-rgb), 0.14);
      transform-origin: top center;
    }

    .telegraph.lane .telegraph-fill {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        180deg,
        rgba(var(--accent-rgb), 0.14),
        rgba(var(--danger-rgb), 0.38)
      );
      transform-origin: top center;
      transform: scaleY(0);
    }

    .telegraph.instant {
      border: 2px dashed rgba(var(--danger-rgb), 0.72);
      border-radius: 6px;
      background: rgba(var(--danger-rgb), 0.12);
      box-shadow: 0 0 14px rgba(var(--danger-rgb), 0.32), inset 0 0 14px rgba(var(--accent-rgb), 0.16);
      transform-origin: top center;
      animation: instantWarn 0.32s ease-in-out infinite alternate;
    }

    .telegraph.instant .telegraph-fill {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        180deg,
        rgba(var(--accent-rgb), 0.12),
        rgba(var(--danger-rgb), 0.28)
      );
      transform-origin: top center;
      transform: scaleY(1);
    }

    @keyframes instantWarn {
      0% { opacity: 0.42; }
      100% { opacity: 0.88; }
    }

    .telegraph-marks {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-evenly;
      font-family: 'Courier New', ui-monospace, monospace;
      font-size: 12px;
      font-weight: 700;
      color: rgba(var(--accent-rgb), 0.92);
      text-shadow: 0 0 8px rgba(var(--danger-rgb), 0.9);
    }

    .telegraph.circle {
      border-radius: 50%;
      border: 2px solid rgba(var(--danger-rgb), 0.92);
      background: radial-gradient(
        circle,
        rgba(var(--accent-rgb), 0.22) 0%,
        rgba(var(--danger-rgb), 0.14) 64%,
        transparent 100%
      );
      box-shadow: 0 0 30px rgba(var(--danger-rgb), 0.38), inset 0 0 22px rgba(var(--accent-rgb), 0.2);
      transform: translate(-50%, -50%);
    }

    .telegraph.circle .telegraph-fill {
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(var(--accent-rgb), 0.34), rgba(var(--danger-rgb), 0.22));
      transform-origin: center center;
      transform: scale(0.05);
    }

    #boss-plate {
      position: fixed;
      top: 18px;
      left: 22px;
      z-index: 100;
      pointer-events: none;
    }

    #boss-plate .plate-title {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--accent-bright);
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
    }

    #boss-plate .plate-sub {
      margin-top: 3px;
      font-family: 'Courier New', ui-monospace, monospace;
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--hud-subtle);
    }

    #pattern-readout {
      position: fixed;
      top: 18px;
      right: 22px;
      z-index: 100;
      text-align: right;
      pointer-events: none;
      font-family: 'Courier New', ui-monospace, monospace;
    }

    #pattern-readout .ro-label {
      margin: 0;
      font-size: 9px;
      letter-spacing: 0.24em;
      color: var(--hud-subtle);
      text-transform: uppercase;
    }

    #pattern-readout .ro-val {
      margin: 2px 0 8px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: var(--accent-bright);
      text-transform: uppercase;
    }

    #narrative-container {
      position: fixed;
      bottom: 42px;
      left: 50%;
      transform: translateX(-50%);
      width: min(780px, calc(100vw - 36px));
      text-align: center;
      pointer-events: none;
      z-index: 110;
    }

    #narrative {
      display: inline-block;
      margin: 0;
      padding: 10px 22px;
      background: ${arenaPalette.isLight ? 'rgba(244, 236, 221, 0.88)' : 'rgba(6, 10, 10, 0.76)'};
      border-top: 1px solid rgba(var(--accent-rgb), 0.45);
      border-bottom: 1px solid rgba(var(--accent-rgb), 0.45);
      font-size: clamp(14px, 1.8vw, 19px);
      font-style: italic;
      letter-spacing: 0.04em;
      color: var(--hud-text);
      text-shadow: ${arenaPalette.isLight ? 'none' : '0 2px 12px rgba(0, 0, 0, 0.9)'};
      min-height: 1.5em;
    }

    #narrative.typing::after {
      content: '▍';
      margin-left: 3px;
      color: var(--accent);
      animation: wpBlink 0.7s steps(2, start) infinite;
    }

    @keyframes wpBlink {
      50% { opacity: 0; }
    }

    #timer-container {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: min(520px, calc(100vw - 48px));
      pointer-events: none;
      z-index: 110;
    }

    #progress-bar-bg {
      width: 100%;
      height: 5px;
      background: ${arenaPalette.isLight ? 'rgba(30, 20, 10, 0.16)' : 'rgba(255, 255, 255, 0.12)'};
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      border-radius: 999px;
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, var(--accent), var(--danger), var(--accent-bright));
      box-shadow: 0 0 12px rgba(var(--accent-rgb), 0.8);
      transition: width 0.2s linear;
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
      background: radial-gradient(circle at center, var(--bg-center) 0%, var(--bg-edge) 78%);
      transition: opacity 0.45s ease;
    }

    #loading-screen.done {
      opacity: 0;
      pointer-events: none;
    }

    #loading-sigil {
      font-size: 46px;
      color: var(--accent);
      text-shadow: 0 0 28px rgba(var(--accent-rgb), 0.75);
      animation: sigilPulse 1.6s ease-in-out infinite;
    }

    @keyframes sigilPulse {
      0%, 100% { transform: scale(1); opacity: 0.88; }
      50% { transform: scale(1.1); opacity: 1; }
    }

    #loading-title {
      font-size: clamp(18px, 2.8vw, 28px);
      letter-spacing: 0.24em;
      text-transform: uppercase;
      color: var(--accent-bright);
    }

    #loading-bar-bg {
      width: min(340px, 76vw);
      height: 6px;
      border-radius: 999px;
      background: ${arenaPalette.isLight ? 'rgba(30, 20, 10, 0.14)' : 'rgba(255, 255, 255, 0.12)'};
      border: 1px solid rgba(var(--accent-rgb), 0.45);
      overflow: hidden;
    }

    #loading-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, var(--accent), var(--accent-bright));
      transition: width 0.12s ease-out;
    }

    #loading-status {
      font-family: 'Courier New', ui-monospace, monospace;
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--hud-subtle);
    }

    body.wp-boss-speaking #boss-canvas {
      filter: drop-shadow(0 0 34px rgba(var(--accent-rgb), 0.92)) drop-shadow(0 0 70px rgba(var(--danger-rgb), 0.42));
    }
  </style>
</head>
<body data-ws-mimic-boss="true">
  <div id="loading-screen">
    <div id="loading-sigil" aria-hidden="true">${isKraken ? '◈' : isHydra ? '❖' : '✦'}</div>
    <div id="loading-title">${escapedTitle}</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status">FORGING ${creature.toUpperCase()} SPRITE BANKS...</div>
  </div>

  <div id="boss-plate">
    <div class="plate-title">${escapedTitle}</div>
    <div class="plate-sub">${escapedSubtitle} · ${escapedTextSet}</div>
  </div>

  <aside id="pattern-readout">
    <p class="ro-label">${isKraken ? 'LEYLINE' : 'STANCE'}</p>
    <p class="ro-val" id="move-readout">${isKraken ? 'GYRE' : isHydra ? 'COILED' : 'SOARING'}</p>
    <p class="ro-label">PATTERN</p>
    <p class="ro-val" id="attack-readout">IDLE</p>
  </aside>

  <canvas id="arena-fx"></canvas>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <div class="overlay"></div>
  <div id="flash-veil"></div>

  <div id="narrative-container">
    <p id="narrative"></p>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg"><div id="progress-bar-fill"></div></div>
  </div>

  <!-- 1. WPBossStory: Typewriter Lore Engine & Purgatory Boss Speaking Hooks -->
  <script>
    (function () {
      const BOSS_STORY = ${storyConfigJson};

      const el = document.getElementById('narrative');
      let targetText = '';
      let visibleCount = 0;
      let typeTimer = null;
      let speakTimer = null;

      function clearTimers() {
        if (typeTimer) { clearTimeout(typeTimer); typeTimer = null; }
        if (speakTimer) { clearTimeout(speakTimer); speakTimer = null; }
      }

      function stepType() {
        if (!el) return;
        visibleCount++;
        const slice = targetText.slice(0, visibleCount);
        if (el.firstChild) {
          el.firstChild.nodeValue = slice;
        } else {
          el.appendChild(document.createTextNode(slice));
        }
        if (visibleCount < targetText.length) {
          el.classList.add('typing');
          typeTimer = setTimeout(stepType, 26);
        } else {
          el.classList.remove('typing');
          typeTimer = null;
        }
      }

      function setLine(text) {
        const next = String(text || '');
        if (!el || next === targetText) return;
        clearTimers();
        targetText = next;
        visibleCount = 0;
        while (el.firstChild) el.removeChild(el.firstChild);
        if (!next) {
          el.classList.remove('typing');
          document.body.classList.remove('wp-boss-speaking');
          return;
        }
        document.body.classList.add('wp-boss-speaking');
        window.dispatchEvent(new CustomEvent('wp-boss-speak', { detail: { text: next } }));
        speakTimer = setTimeout(() => {
          document.body.classList.remove('wp-boss-speaking');
        }, Math.min(3400, Math.max(1200, next.length * 42)));
        stepType();
      }

      if (el) {
        Object.defineProperty(el, 'innerText', {
          get() { return targetText; },
          set(v) { setLine(v); },
          configurable: true
        });
      }

      window.WPBossStory = {
        config: BOSS_STORY,
        say: setLine,
        getPhaseLine(phaseIndex) {
          const idx = Math.max(0, Math.min(BOSS_STORY.phases.length - 1, phaseIndex));
          return BOSS_STORY.phases[idx];
        },
        reset() {
          targetText = '';
          setLine(BOSS_STORY.intro);
        }
      };

      window.addEventListener('purgatory-boss-reset', () => {
        window.WPBossStory.reset();
      });
    })();
  </script>

  <!-- 2. WPBossLoading & WPBossTime: Preload Handshake & Delta-Time Clock -->
  <script>
    (function () {
      const root = document.documentElement;
      const screen = document.getElementById('loading-screen');
      const bar = document.getElementById('loading-bar-fill');
      const status = document.getElementById('loading-status');
      let finished = false;

      window.WPBossLoading = {
        ready: false,
        setProgress(frac) {
          const pct = Math.max(0, Math.min(1, Number(frac) || 0)) * 100;
          if (bar) bar.style.width = pct.toFixed(1) + '%';
        },
        setStatus(text) {
          if (status) status.textContent = String(text || '');
        },
        finish() {
          if (finished) return;
          finished = true;
          this.ready = true;
          this.setProgress(1);
          this.setStatus('ARENA READY');
          root.setAttribute('data-boss-load', 'ready');
          if (screen) {
            screen.classList.add('done');
            setTimeout(() => {
              if (screen && screen.parentNode) screen.parentNode.removeChild(screen);
            }, 520);
          }
          window.dispatchEvent(new CustomEvent('wp-boss-ready'));
          try {
            window.postMessage({ action: 'WS_BOSS_READY', source: 'boss-page' }, '*');
          } catch (_) {}
        }
      };
    })();

    (function () {
      const FRAME = 1 / 60;
      const MAX_DT = 0.1;
      const MAX_STEPS = 12;
      let lastNow = 0;

      window.wpDt = FRAME;
      window.wpStep = 1;

      window.WPBossTime = {
        FRAME,
        MAX_DT,
        MAX_STEPS,
        reset() {
          lastNow = 0;
          window.wpDt = FRAME;
          window.wpStep = 1;
        },
        tick(now) {
          const ts = typeof now === 'number' ? now : performance.now();
          if (!lastNow) {
            lastNow = ts;
            window.wpDt = FRAME;
            window.wpStep = 1;
            return { dt: FRAME, step: 1, paused: false };
          }
          let rawDt = Math.max(0, (ts - lastNow) / 1000);
          lastNow = ts;
          rawDt = Math.min(rawDt, MAX_DT);

          const g = window.game;
          if (g && g.paused) {
            window.wpDt = 0;
            window.wpStep = 0;
            return { dt: 0, step: 0, paused: true };
          }
          const scale = g && typeof g.timeScale === 'number'
            ? Math.max(0.05, Math.min(64, g.timeScale))
            : 1;
          const dt = Math.min(rawDt * scale, FRAME * MAX_STEPS);
          const step = dt / FRAME;
          window.wpDt = dt;
          window.wpStep = step;
          return { dt, step, paused: false };
        },
        crossed(val, every) {
          if (!every || every <= 0) return false;
          const prev = val - window.wpStep;
          return Math.floor(val / every) > Math.floor(prev / every);
        }
      };
    })();
  </script>

  <!-- 3. WPBossAudio: Purgatory Host Bridge + Procedural WebAudio SFX -->
  <script>
    (function () {
      let audioCtx = null;
      let unlocked = false;
      const lastPlayed = Object.create(null);

      function isBridgeActive() {
        return window.__PURGATORY_CLOCK_BRIDGE__ === true && !!(window.game && window.game.active === true);
      }

      function ensureCtx() {
        if (audioCtx) return audioCtx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          audioCtx = new AC();
        } catch (_) {
          return null;
        }
        return audioCtx;
      }

      function unlockAudio() {
        unlocked = true;
        const ctx = ensureCtx();
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
      }

      window.addEventListener('pointerdown', unlockAudio, { passive: true });
      window.addEventListener('keydown', unlockAudio, { passive: true });

      function synthSfx(kind, gainScale) {
        if (isBridgeActive()) {
          try {
            window.postMessage({ __purgatoryBossSfx: true, kind, volume: gainScale || 1 }, '*');
          } catch (_) {}
          return;
        }
        if (!unlocked) return;
        const ctx = ensureCtx();
        if (!ctx || ctx.state !== 'running') return;

        const now = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.value = Math.min(0.32, 0.16 * (gainScale || 1));
        master.connect(ctx.destination);

        if (kind === 'roar') {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          const g = ctx.createGain();
          osc1.type = 'sawtooth';
          osc2.type = 'triangle';
          osc1.frequency.setValueAtTime(${isKraken ? 220 : isHydra ? 440 : 720}, now);
          osc1.frequency.exponentialRampToValueAtTime(${isKraken ? 58 : isHydra ? 115 : 210}, now + 0.58);
          osc2.frequency.setValueAtTime(${isKraken ? 90 : isHydra ? 120 : 160}, now);
          osc2.frequency.exponentialRampToValueAtTime(${isKraken ? 34 : isHydra ? 46 : 68}, now + 0.65);
          g.gain.setValueAtTime(0.01, now);
          g.gain.linearRampToValueAtTime(0.85, now + 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
          osc1.connect(g); osc2.connect(g); g.connect(master);
          osc1.start(now); osc2.start(now);
          osc1.stop(now + 0.68); osc2.stop(now + 0.68);
        } else if (kind === 'telegraph' || kind === 'windup') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(kind === 'windup' ? 220 : 410, now);
          osc.frequency.exponentialRampToValueAtTime(kind === 'windup' ? 520 : 760, now + 0.22);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.45, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.connect(g); g.connect(master);
          osc.start(now); osc.stop(now + 0.25);
        } else if (kind === 'pop' || kind === 'slam') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(175, now);
          osc.frequency.exponentialRampToValueAtTime(32, now + 0.38);
          g.gain.setValueAtTime(0.95, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
          osc.connect(g); g.connect(master);
          osc.start(now); osc.stop(now + 0.41);
        } else if (kind === 'shot' || kind === 'slash') {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(560, now);
          osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
          g.gain.setValueAtTime(0.45, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
          osc.connect(g); g.connect(master);
          osc.start(now); osc.stop(now + 0.16);
        }
      }

      function play(kind, minGapMs, vol) {
        const now = performance.now();
        const gap = minGapMs || 80;
        if (lastPlayed[kind] && now - lastPlayed[kind] < gap) return;
        lastPlayed[kind] = now;
        synthSfx(kind, vol);
      }

      window.addEventListener('wp-boss-speak', () => play('roar', 750, 0.7));

      const origAppendChild = Node.prototype.appendChild;
      Node.prototype.appendChild = function (node) {
        const res = origAppendChild.call(this, node);
        if (node && node.nodeType === 1) {
          const cls = node.className;
          if (typeof cls === 'string') {
            if (cls.includes('telegraph')) play('telegraph', 190, 0.55);
            else if (cls.includes('matrix-image')) play('shot', 130, 0.45);
          }
        }
        return res;
      };

      window.WPBossAudio = {
        play,
        roar: () => play('roar', 400, 0.9),
        slam: () => play('slam', 240, 1.0),
        slash: () => play('slash', 150, 0.75),
        windup: () => play('windup', 220, 0.65),
        telegraph: () => play('telegraph', 180, 0.6),
      };
    })();
  </script>

  <!-- 4. Baked Text Creature Sprite Banks (Idle + 4 Articulated Attack Animations) -->
  <script id="griffin-boss-data" type="application/json">${encodedPayloadJson}</script>

  <!-- 5. Main Boss Encounter Engine (Exact Kinematic Telegraphs + Per-Boss Mechanics) -->
  <script>
    (function () {
      const BOSS_DATA = JSON.parse(document.getElementById('griffin-boss-data').textContent);
      const CREATURE = BOSS_DATA.meta.creature || 'griffin';
      const IS_KRAKEN = CREATURE === 'kraken';
      const IS_HYDRA = CREATURE === 'hydra';

      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');
      const narrativeEl = document.getElementById('narrative');
      const progressFill = document.getElementById('progress-bar-fill');
      const moveReadoutEl = document.getElementById('move-readout');
      const attackReadoutEl = document.getElementById('attack-readout');

      const BASE_W = IS_KRAKEN ? 560 : 560;
      const BASE_H = IS_KRAKEN ? 390 : 350;
      const DPR = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(BASE_W * DPR);
      canvas.height = Math.round(BASE_H * DPR);
      canvas.style.width = BASE_W + 'px';
      canvas.style.height = BASE_H + 'px';

      let vw = window.innerWidth;
      let vh = window.innerHeight;
      function resizeFx() {
        vw = window.innerWidth;
        vh = window.innerHeight;
        fxCanvas.width = vw;
        fxCanvas.height = vh;
      }
      window.addEventListener('resize', resizeFx);
      resizeFx();

      const BANK_NAMES = Object.keys(BOSS_DATA.banks);
      const bakedBanks = {};
      for (let i = 0; i < BANK_NAMES.length; i++) bakedBanks[BANK_NAMES[i]] = [];
      const projectileCache = [];

      const MONO_STACK = '"JetBrains Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace';

      function bakeSingleFrame(encodedFrame) {
        const off = document.createElement('canvas');
        off.width = Math.round(BASE_W * DPR);
        off.height = Math.round(BASE_H * DPR);
        const octx = off.getContext('2d');
        octx.scale(DPR, DPR);

        const pad = 12;
        const availW = BASE_W - pad * 2;
        const availH = BASE_H - pad * 2;
        const wRatio = BOSS_DATA.meta.monoWidthRatio || 0.62;
        const hRatio = BOSS_DATA.meta.monoLineHeightRatio || 1.05;

        const refCols = BOSS_DATA.meta.refCols || 162;
        const refRows = BOSS_DATA.meta.refRows || 74;
        const fontByW = availW / (refCols * wRatio);
        const fontByH = availH / (refRows * hRatio);
        const fontSize = Math.max(2.2, Math.min(fontByW, fontByH));
        const charW = fontSize * wRatio;
        const lineH = fontSize * hRatio;

        const totalW = encodedFrame.w * charW;
        const totalH = encodedFrame.h * lineH;
        const originX = (BASE_W - totalW) * 0.5;
        const originY = (BASE_H - totalH) * 0.5;

        octx.font = '700 ' + fontSize.toFixed(2) + 'px ' + MONO_STACK;
        octx.textBaseline = 'top';
        octx.textAlign = 'left';

        const inks = BOSS_DATA.meta.inks;
        for (let styleIdx = 0; styleIdx < 6; styleIdx++) {
          const codeChar = String(styleIdx);
          octx.fillStyle = inks[styleIdx] || inks[3];
          for (let ri = 0; ri < encodedFrame.r.length; ri++) {
            const rowEntry = encodedFrame.r[ri];
            const rowIdx = rowEntry[0];
            const spans = rowEntry[1];
            const y = originY + rowIdx * lineH;
            for (let si = 0; si < spans.length; si++) {
              const span = spans[si];
              const startCol = span[0];
              const chars = Array.from(span[1]);
              const codes = span[2];
              for (let ci = 0; ci < chars.length; ci++) {
                if (codes[ci] === codeChar) {
                  octx.fillText(chars[ci], originX + (startCol + ci) * charW, y);
                }
              }
            }
          }
        }

        return {
          canvas: off,
          durationScale: encodedFrame.d || 1,
          phaseCode: encodedFrame.p || 0
        };
      }

      function buildProjectileGlyphCache() {
        const glyphs = IS_KRAKEN
          ? ['◈', '≈', '🌀', '✦', '⚡', '◉', '※', '❖']
          : IS_HYDRA
            ? ['❖', '»', '≈', '◈', '⚡', '✦', '✧', '※']
            : ['✦', '»', '⚔', '◈', '⚡', '❖', '✧', '※'];
        const inks = BOSS_DATA.meta.inks;
        const size = 64;
        for (let i = 0; i < glyphs.length; i++) {
          const color = i % 2 === 0 ? inks[5] : inks[3];
          const ring = i % 3 === 0 ? inks[4] : inks[2];
          const c = document.createElement('canvas');
          c.width = size;
          c.height = size;
          const g = c.getContext('2d');
          const cx = size / 2;
          const cy = size / 2;

          const grad = g.createRadialGradient(cx, cy, 4, cx, cy, 28);
          grad.addColorStop(0, color);
          grad.addColorStop(0.55, ring);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grad;
          g.globalAlpha = 0.58;
          g.beginPath();
          g.arc(cx, cy, 28, 0, Math.PI * 2);
          g.fill();

          g.globalAlpha = 1;
          g.strokeStyle = ring;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(cx, cy, 20, 0, Math.PI * 2);
          g.stroke();

          g.font = '700 26px ' + MONO_STACK;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = color;
          g.fillText(glyphs[i], cx, cy + 1);

          projectileCache.push(c.toDataURL('image/png'));
        }
      }

      function prebakeAllBanks(onDone) {
        buildProjectileGlyphCache();
        const queue = [];
        for (let b = 0; b < BANK_NAMES.length; b++) {
          const name = BANK_NAMES[b];
          const list = BOSS_DATA.banks[name] || [];
          for (let i = 0; i < list.length; i++) {
            queue.push({ name, encoded: list[i] });
          }
        }
        const total = Math.max(1, queue.length);
        let cursor = 0;

        function batch() {
          const sliceEnd = Math.min(total, cursor + 4);
          while (cursor < sliceEnd) {
            const job = queue[cursor++];
            bakedBanks[job.name].push(bakeSingleFrame(job.encoded));
          }
          window.WPBossLoading.setProgress(cursor / total);
          window.WPBossLoading.setStatus(
            'BAKING VISUALS ' + cursor + ' / ' + total
          );
          if (cursor < total) {
            requestAnimationFrame(batch);
          } else {
            onDone();
          }
        }
        requestAnimationFrame(batch);
      }

      // ============================================================
      // EXACT KINEMATIC TELEGRAPHS — lane vector & speed === projectile velocity
      // ============================================================
      function laneKinematics(x1, y1, x2, y2, speed) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;
        const spd = Math.max(1.2, speed);
        return {
          x1, y1, x2, y2, dx, dy, dist, ux, uy,
          vx: ux * spd,
          vy: uy * spd,
          speed: spd,
          frames: Math.max(14, Math.min(72, Math.round(dist / spd)))
        };
      }

      const projectiles = [];
      const telegraphs = [];
      const hunters = [];
      const pendingStrikes = [];
      const activeBolts = [];

      function spawnLaneTelegraph(x1, y1, x2, y2, speed, laneW, onComplete, extra) {
        const k = laneKinematics(x1, y1, x2, y2, speed);
        const el = document.createElement('div');
        el.className = 'telegraph lane';
        el.style.left = (k.x1 - laneW * 0.5) + 'px';
        el.style.top = k.y1 + 'px';
        el.style.width = laneW + 'px';
        el.style.height = k.dist + 'px';
        const angleDeg = (Math.atan2(k.dy, k.dx) * 180) / Math.PI - 90;
        el.style.transform = 'rotate(' + angleDeg.toFixed(2) + 'deg)';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);

        const marks = document.createElement('div');
        marks.className = 'telegraph-marks';
        const nMarks = Math.max(3, Math.floor(k.dist / 64));
        for (let i = 0; i < nMarks; i++) {
          const s = document.createElement('div');
          s.textContent = '▼';
          marks.appendChild(s);
        }
        el.appendChild(marks);
        document.body.appendChild(el);

        const obj = {
          el, fill, kind: 'lane',
          maxLife: k.frames,
          life: k.frames,
          k,
          onComplete: onComplete || null,
          extra: extra || null
        };
        telegraphs.push(obj);
        return obj;
      }

      function spawnInstantWarning(x1, y1, x2, y2, laneW, durationFrames, onComplete, extra) {
        const k = laneKinematics(x1, y1, x2, y2, 1);
        const el = document.createElement('div');
        el.className = 'telegraph instant';
        el.style.left = (k.x1 - laneW * 0.5) + 'px';
        el.style.top = k.y1 + 'px';
        el.style.width = laneW + 'px';
        el.style.height = k.dist + 'px';
        const angleDeg = (Math.atan2(k.dy, k.dx) * 180) / Math.PI - 90;
        el.style.transform = 'rotate(' + angleDeg.toFixed(2) + 'deg)';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);

        const marks = document.createElement('div');
        marks.className = 'telegraph-marks';
        const nMarks = Math.max(4, Math.floor(k.dist / 52));
        for (let i = 0; i < nMarks; i++) {
          const s = document.createElement('div');
          s.textContent = '▼';
          marks.appendChild(s);
        }
        el.appendChild(marks);
        document.body.appendChild(el);

        const life = Math.max(18, durationFrames || 34);
        const obj = {
          el, fill, kind: 'instant',
          maxLife: life,
          life,
          k,
          onComplete: onComplete || null,
          extra: extra || null
        };
        telegraphs.push(obj);
        return obj;
      }

      function spawnCircleTelegraph(cx, cy, radius, durationFrames, onComplete, extra) {
        const el = document.createElement('div');
        el.className = 'telegraph circle';
        const d = radius * 2;
        el.style.width = d + 'px';
        el.style.height = d + 'px';
        el.style.left = cx + 'px';
        el.style.top = cy + 'px';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);

        const life = Math.max(18, durationFrames || 40);
        const obj = {
          el, fill, kind: 'circle',
          maxLife: life,
          life,
          cx, cy, radius,
          onComplete: onComplete || null,
          extra: extra || null
        };
        telegraphs.push(obj);
        return obj;
      }

      // ============================================================
      // ARENA RUNTIME STATE
      // ============================================================
      const MAX_DURATION = 420;
      const HUNTER_COUNT = IS_KRAKEN ? 8 : 10;

      let mouseX = vw * 0.5;
      let mouseY = vh * 0.68;

      window.addEventListener('pointermove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
      }, { passive: true });

      const boss = {
        x: vw * 0.5,
        y: vh * (IS_KRAKEN ? 0.34 : 0.42),
        facing: 1,
        tilt: 0,
        scale: 1,
        bank: 'idle',
        frameIdx: 0,
        frameTimer: 0,
        state: 'IDLE',
        stateTimer: 0,
        attackCooldown: 76,
        attackIndex: 0,
        actionPayload: null,
        shakeTime: 0,
        shakeAmp: 0,
        flashAmount: 0,
        flashX: 50,
        flashY: 50,
        halted: false,
        moveMode: 'gyre',
      };

      let encounterTime = 0;
      let attackClock = 0;
      let lastPhaseIdx = -1;
      let lastGameActive = false;
      let rafId = null;

      // Ambient bubbles (Kraken) or mire spores (Hydra) or embers (Griffin)
      const particles = [];
      for (let i = 0; i < 36; i++) {
        particles.push({
          x: Math.random() * vw,
          y: Math.random() * vh,
          r: 1.5 + Math.random() * 3.5,
          vy: -(0.35 + Math.random() * 0.95),
          phase: Math.random() * Math.PI * 2
        });
      }

      // ============================================================
      // LIVE PROCEDURAL ASCII TENTACLES (Kraken Only — h.html & akorokomui.html)
      // ============================================================
      const TENTACLE_COUNT = 6;
      const tentacles = [];
      const TENT_GLYPHS = '▓#◇▒░≈~≡';

      function initTentacles() {
        tentacles.length = 0;
        if (!IS_KRAKEN) return;
        for (let i = 0; i < TENTACLE_COUNT; i++) {
          const frac = TENTACLE_COUNT <= 1 ? 0.5 : i / (TENTACLE_COUNT - 1);
          tentacles.push({
            id: i,
            side: frac < 0.5 ? -1 : 1,
            frac,
            length: 230 + Math.abs(frac - 0.5) * 190 + (i % 2) * 26,
            waveAmp: 22 + Math.abs(frac - 0.5) * 32,
            driftX: (frac - 0.5) * 145,
            phase: i * 1.05,
            mode: 'idle', // 'idle' | 'windup' | 'strike' | 'hold' | 'retract'
            animT: 0,
            curl: 0,
            whipT: 0,
            headingX: 0,
            headingY: 1,
            path: null,
            hold: 0
          });
        }
      }

      function resetTentacles() {
        for (let i = 0; i < tentacles.length; i++) {
          const t = tentacles[i];
          t.mode = 'idle';
          t.animT = 0;
          t.curl = 0;
          t.whipT = 0;
          t.path = null;
          t.hold = 0;
        }
      }

      function tentacleAttach(tent) {
        return {
          x: boss.x + tent.driftX,
          y: boss.y + 66
        };
      }

      function pickIdleTentacle(preferSide) {
        let best = null;
        let bestScore = -1e9;
        for (let i = 0; i < tentacles.length; i++) {
          const t = tentacles[i];
          if (t.mode !== 'idle') continue;
          let score = Math.random();
          if (preferSide && t.side === preferSide) score += 0.7;
          if (score > bestScore) { bestScore = score; best = t; }
        }
        return best;
      }

      function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

      function armTentacleForLane(tent, x2, y2, speed, burst, laneW, instant) {
        const origin = tentacleAttach(tent);
        const k = laneKinematics(origin.x, origin.y, x2, y2, speed);
        tent.mode = 'windup';
        tent.animT = 0;
        tent.curl = 0;
        tent.whipT = 0;
        tent.path = k;
        tent.headingX = k.ux;
        tent.headingY = k.uy;

        const onDone = (tg) => {
          tent.mode = 'strike';
          tent.whipT = 0;
          tent.path = tg.k;
          window.WPBossAudio.slash();
          addScreenShake(10, 12);
          setFlash(0.55, tg.k.x2, tg.k.y2);
          if (instant) {
            spawnPathBurst(tg.k, burst, 30, 1);
          } else {
            spawnLaneVolley(tg.k, burst, 34, 0, 8);
          }
        };

        if (instant) {
          spawnInstantWarning(origin.x, origin.y, x2, y2, laneW || 62, 32, onDone, { tentacle: tent });
        } else {
          spawnLaneTelegraph(origin.x, origin.y, x2, y2, speed, laneW || 64, onDone, { tentacle: tent });
        }
      }

      function updateTentacles(step) {
        if (!IS_KRAKEN) return;
        for (let i = 0; i < tentacles.length; i++) {
          const t = tentacles[i];
          if (t.mode === 'windup') {
            t.animT += 0.04 * step;
            t.curl = Math.min(1, t.curl + 0.08 * step);
          } else if (t.mode === 'strike') {
            t.whipT += 0.14 * step;
            t.curl = Math.max(0, t.curl - 0.16 * step);
            if (t.whipT >= 1) {
              t.mode = 'hold';
              t.hold = 12;
            }
          } else if (t.mode === 'hold') {
            t.hold -= step;
            if (t.hold <= 0) {
              t.mode = 'retract';
              t.animT = 0;
            }
          } else if (t.mode === 'retract') {
            t.animT += 0.07 * step;
            if (t.animT >= 1) {
              t.mode = 'idle';
              t.path = null;
              t.curl = 0;
              t.whipT = 0;
            }
          }
        }
      }

      function drawKrakenArenaFx() {
        fxCtx.clearRect(0, 0, vw, vh);
        const inks = BOSS_DATA.meta.inks;

        // Ambient bubbles / mire spores / spire embers
        fxCtx.save();
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pt.y += pt.vy * window.wpStep;
          pt.x += Math.sin(attackClock * 0.03 + pt.phase) * 0.45 * window.wpStep;
          if (pt.y < -12) { pt.y = vh + 12; pt.x = Math.random() * vw; }
          fxCtx.beginPath();
          fxCtx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
          fxCtx.fillStyle = inks[2];
          fxCtx.globalAlpha = IS_KRAKEN ? 0.22 : 0.15;
          fxCtx.fill();
        }
        fxCtx.restore();

        // Active laser/whip bolt traces along exact k vectors
        for (let i = activeBolts.length - 1; i >= 0; i--) {
          const b = activeBolts[i];
          b.life -= window.wpStep;
          const alpha = clamp01(b.life / b.max);
          fxCtx.save();
          fxCtx.strokeStyle = inks[5];
          fxCtx.globalAlpha = alpha * 0.65;
          fxCtx.lineWidth = 3;
          fxCtx.beginPath();
          fxCtx.moveTo(b.x1, b.y1);
          fxCtx.lineTo(b.x2, b.y2);
          fxCtx.stroke();
          fxCtx.restore();
          if (b.life <= 0) activeBolts.splice(i, 1);
        }

        if (!IS_KRAKEN) return;

        // Draw 6 live curling/whipping ASCII tentacles anchored to the Kraken
        fxCtx.save();
        fxCtx.font = '700 12px ' + MONO_STACK;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';

        for (let i = 0; i < tentacles.length; i++) {
          const tent = tentacles[i];
          const attach = tentacleAttach(tent);
          const segs = 18;
          const pts = [];

          for (let s = 0; s <= segs; s++) {
            const u = s / segs;
            if (tent.mode === 'windup' && tent.path) {
              // Tight coiled spiral charging behind attach point
              const spiral = u * Math.PI * 2.5 * tent.curl * tent.side;
              const rad = tent.length * u * (1 - 0.68 * tent.curl);
              const baseAng = Math.atan2(tent.headingY, tent.headingX) + Math.PI * 0.72 * tent.side;
              pts.push({
                x: attach.x + Math.cos(baseAng + spiral) * rad,
                y: attach.y + Math.sin(baseAng + spiral) * rad
              });
            } else if ((tent.mode === 'strike' || tent.mode === 'hold') && tent.path) {
              const ext = tent.mode === 'hold' ? 1 : clamp01(tent.whipT * 1.15);
              const px = -tent.path.uy;
              const py = tent.path.ux;
              const crack = Math.sin(u * Math.PI * 2 - tent.whipT * 8) * (1 - ext * 0.75) * 34 * tent.side;
              pts.push({
                x: tent.path.x1 + tent.path.ux * tent.path.dist * u * ext + px * crack,
                y: tent.path.y1 + tent.path.uy * tent.path.dist * u * ext + py * crack
              });
            } else {
              const wave = Math.sin(attackClock * 0.045 + tent.phase + u * 3.8) * tent.waveAmp * u;
              const spreadX = (tent.frac - 0.5) * 260 * u;
              const curX = attach.x + spreadX + wave;
              const curY = attach.y + tent.length * u * 0.86 + Math.cos(attackClock * 0.035 + tent.phase + u * 2.4) * 18 * u;
              if (tent.mode === 'retract' && tent.path) {
                const rt = clamp01(tent.animT);
                const ex = tent.path.x1 + tent.path.ux * tent.path.dist * u;
                const ey = tent.path.y1 + tent.path.uy * tent.path.dist * u;
                pts.push({ x: ex + (curX - ex) * rt, y: ey + (curY - ey) * rt });
              } else {
                pts.push({ x: curX, y: curY });
              }
            }
          }

          const charged = tent.mode === 'windup' || tent.mode === 'strike' || tent.mode === 'hold';
          // Subtle connecting core stroke
          fxCtx.beginPath();
          fxCtx.moveTo(pts[0].x, pts[0].y);
          for (let s = 1; s < pts.length; s++) fxCtx.lineTo(pts[s].x, pts[s].y);
          fxCtx.strokeStyle = charged ? inks[4] : inks[0];
          fxCtx.globalAlpha = charged ? 0.42 : 0.24;
          fxCtx.lineWidth = charged ? 18 : 14;
          fxCtx.lineCap = 'round';
          fxCtx.stroke();

          // ASCII glyph body + suckers along spine
          fxCtx.globalAlpha = 0.94;
          for (let s = 1; s < pts.length; s++) {
            const u = s / (pts.length - 1);
            const p = pts[s];
            const prev = pts[s - 1];
            const dx = p.x - prev.x;
            const dy = p.y - prev.y;
            const len = Math.hypot(dx, dy) || 1;
            const nx = -dy / len;
            const ny = dx / len;
            const halfW = (1 - u * 0.65) * 11;

            const ch = u > 0.88 ? '✦' : TENT_GLYPHS[(s + i) % TENT_GLYPHS.length];
            fxCtx.fillStyle = charged ? (u > 0.7 ? inks[5] : inks[4]) : (s % 2 === 0 ? inks[2] : inks[1]);
            fxCtx.fillText(ch, p.x, p.y);
            if (halfW > 4.5) {
              fxCtx.fillStyle = charged ? inks[3] : inks[1];
              fxCtx.fillText(s % 2 === 0 ? '░' : '~', p.x + nx * halfW, p.y + ny * halfW);
              fxCtx.fillText(s % 3 === 0 ? '○' : '·', p.x - nx * halfW, p.y - ny * halfW);
            }
          }
        }
        fxCtx.restore();
      }

      // ============================================================
      // ENTITY & PROJECTILE HELPERS
      // ============================================================
      function setFlash(amount, px, py) {
        boss.flashAmount = Math.max(boss.flashAmount, amount);
        boss.flashX = Math.max(0, Math.min(100, (px / Math.max(1, vw)) * 100));
        boss.flashY = Math.max(0, Math.min(100, (py / Math.max(1, vh)) * 100));
      }

      function addScreenShake(amp, frames) {
        boss.shakeAmp = Math.max(boss.shakeAmp, amp);
        boss.shakeTime = Math.max(boss.shakeTime, frames);
      }

      function spawnProjectile(x, y, vx, vy, size, glyphIdx, spinSpeed, maxLife, isBurst) {
        if (boss.halted || projectiles.length > 110) return;
        const img = document.createElement('img');
        img.className = 'matrix-image' + (isBurst ? ' burst-tint' : '');
        img.setAttribute('data-ws-mimic', 'true');
        img.src = projectileCache[(glyphIdx || 0) % projectileCache.length];
        img.style.width = size + 'px';
        img.style.height = size + 'px';
        img.style.left = x + 'px';
        img.style.top = y + 'px';
        document.body.appendChild(img);
        projectiles.push({
          el: img,
          x, y, vx, vy,
          rot: 0,
          spin: spinSpeed || 5,
          life: 0,
          maxLife: maxLife || 260,
          size
        });
      }

      /** Rigid convoy riding the EXACT (k.vx, k.vy) vector & speed of its lane telegraph */
      function spawnLaneVolley(k, count, size, glyphIdx, spinSpeed) {
        const n = Math.max(1, count || 3);
        const spacing = Math.max(20, (size || 32) * 0.78);
        for (let i = 0; i < n; i++) {
          const back = i * spacing;
          spawnProjectile(
            k.x1 - k.ux * back,
            k.y1 - k.uy * back,
            k.vx,
            k.vy,
            size || 32,
            (glyphIdx || 0) + (i % 2),
            spinSpeed || 7,
            k.frames + 140,
            false
          );
        }
        activeBolts.push({
          x1: k.x1, y1: k.y1, x2: k.x2, y2: k.y2,
          life: 10, max: 10
        });
      }

      /** Instant perpendicular lash spray stamped along the exact instant warning path */
      function spawnPathBurst(k, count, size, glyphIdx) {
        const n = Math.max(count || 7, Math.ceil(k.dist / 85));
        const px = -k.uy;
        const py = k.ux;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const sx = k.x1 + k.ux * k.dist * t;
          const sy = k.y1 + k.uy * k.dist * t;
          const side = i % 2 === 0 ? 1 : -1;
          const mag = 3.2 + (i % 3) * 0.85;
          spawnProjectile(
            sx,
            sy,
            px * side * mag + k.ux * 0.8,
            py * side * mag + k.uy * 0.8,
            size || 28,
            (glyphIdx || 0) + (i % 3),
            10 * side,
            68,
            true
          );
        }
        activeBolts.push({
          x1: k.x1, y1: k.y1, x2: k.x2, y2: k.y2,
          life: 14, max: 14
        });
      }

      function clearDynamicEntities() {
        while (projectiles.length) {
          const p = projectiles.pop();
          if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
        }
        while (telegraphs.length) {
          const t = telegraphs.pop();
          if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el);
        }
        while (hunters.length) {
          const h = hunters.pop();
          if (h.el && h.el.parentNode) h.el.parentNode.removeChild(h.el);
        }
        pendingStrikes.length = 0;
        activeBolts.length = 0;
        resetTentacles();
      }

      function spawnOrbitingHunters() {
        while (hunters.length) {
          const old = hunters.pop();
          if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
        }
        for (let i = 0; i < HUNTER_COUNT; i++) {
          const img = document.createElement('img');
          img.className = 'matrix-image';
          img.setAttribute('data-ws-mimic', 'true');
          img.src = projectileCache[i % projectileCache.length];
          const size = 26 + (i % 3) * 5;
          img.style.width = size + 'px';
          img.style.height = size + 'px';
          document.body.appendChild(img);
          hunters.push({
            el: img,
            angle: (i / HUNTER_COUNT) * Math.PI * 2,
            radius: 175 + (i % 2) * 36,
            speed: 0.014 + (i % 3) * 0.003
          });
        }
      }

      function switchBank(bankName, resetFrame) {
        if (boss.bank !== bankName || resetFrame) {
          boss.bank = bankName;
          boss.frameIdx = 0;
          boss.frameTimer = 0;
        }
      }

      function extendToViewportEdge(x1, y1, tx, ty, minLen) {
        const dx = tx - x1;
        const dy = ty - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const reach = Math.max(minLen || 560, Math.hypot(vw, vh) * 0.85);
        return { x2: x1 + ux * reach, y2: y1 + uy * reach, ux, uy };
      }

      /** Exact world coordinates for the Hydra's 3 heads so each lane originates from its real neck/jaw */
      function hydraHeadOrigins() {
        const f = boss.facing;
        return [
          { x: boss.x - 108 * f, y: boss.y - 46 }, // Left head
          { x: boss.x - 16 * f,  y: boss.y - 102 }, // Apex crown head
          { x: boss.x + 88 * f,  y: boss.y - 38 }, // Right head
        ];
      }

      const ATTACK_ROTATION = BOSS_DATA.meta.attackOrder;
      const KRAKEN_MOVES = ['GYRE', 'TIDE', 'LISSAJOUS', 'PLANTED'];

      function setReadout(patternLabel, moveLabel) {
        if (attackReadoutEl && patternLabel) attackReadoutEl.textContent = patternLabel;
        if (moveReadoutEl && moveLabel) moveReadoutEl.textContent = moveLabel;
      }

      function startAttack(attackName) {
        if (boss.halted) return;
        boss.state = attackName;
        boss.stateTimer = 0;
        boss.facing = mouseX >= boss.x ? 1 : -1;
        setReadout(attackName.replace(/_/g, ' '));

        const intensity = 1 + Math.min(1.0, encounterTime / 260);
        const laneSpd = 8.4 * Math.min(1.5, intensity);

        // ============================================================
        // KRAKEN PATTERNS (h.html + akorokomui.html)
        // ============================================================
        if (attackName === 'TENTACLE_LASH') {
          switchBank('lash', true);
          window.WPBossAudio.windup();
          boss.moveMode = 'gyre';
          setReadout('TENTACLE LASH', 'GYRE');
          const hits = 4;
          for (let i = 0; i < hits; i++) {
            pendingStrikes.push({
              delay: 2 + i * 14,
              fn: () => {
                const prefer = mouseX < boss.x ? -1 : 1;
                const tent = pickIdleTentacle(prefer);
                const ox = tent ? tentacleAttach(tent).x : boss.x + (i % 2 === 0 ? -70 : 70);
                const oy = tent ? tentacleAttach(tent).y : boss.y + 62;
                const scatter = Math.max(10, 75 - i * 18);
                const tx = mouseX + (Math.random() - 0.5) * scatter;
                const ty = Math.max(oy + 110, mouseY + (Math.random() - 0.5) * scatter * 0.6);
                const ext = extendToViewportEdge(ox, oy, tx, ty, 520);
                if (tent) {
                  armTentacleForLane(tent, ext.x2, ext.y2, laneSpd, 8, 60, true);
                } else {
                  spawnInstantWarning(ox, oy, ext.x2, ext.y2, 60, 30, (tg) => {
                    spawnPathBurst(tg.k, 8, 30, 1);
                  });
                }
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'BARBED_SWEEP') {
          switchBank('sweep', true);
          window.WPBossAudio.windup();
          boss.moveMode = 'tide';
          setReadout('BARBED SWEEP', 'TIDE');
          const rows = [0.36, 0.56, 0.74];
          const dir = Math.random() > 0.5 ? 1 : -1;
          for (let i = 0; i < 2; i++) {
            const yBand = vh * rows[(i + Math.floor(encounterTime)) % rows.length];
            const d = i % 2 === 0 ? dir : -dir;
            const x1 = d > 0 ? 30 : vw - 30;
            const x2 = d > 0 ? vw - 30 : 30;
            pendingStrikes.push({
              delay: i * 18,
              fn: () => {
                const tent = pickIdleTentacle(d > 0 ? -1 : 1);
                spawnLaneTelegraph(x1, yBand, x2, yBand, laneSpd * 1.15, 76, (tg) => {
                  if (tent) {
                    tent.mode = 'strike';
                    tent.whipT = 0;
                    tent.path = tg.k;
                  }
                  window.WPBossAudio.slash();
                  addScreenShake(12, 14);
                  setFlash(0.62, vw * 0.5, yBand);
                  spawnLaneVolley(tg.k, 6, 36, 3, 10 * d);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'INK_SPEW') {
          switchBank('ink', true);
          window.WPBossAudio.roar();
          boss.moveMode = 'lissajous';
          setReadout('INK SPEW', 'LISSAJOUS');
          const ox = boss.x;
          const oy = boss.y + 52;
          const baseAng = Math.atan2(mouseY - oy, mouseX - ox);
          const rays = 7;
          const spread = 0.62;
          for (let i = 0; i < rays; i++) {
            const frac = i / (rays - 1);
            const ang = baseAng + (frac - 0.5) * spread * 2;
            const reach = Math.max(vw, vh) * 0.85;
            const x2 = ox + Math.cos(ang) * reach;
            const y2 = oy + Math.sin(ang) * reach;
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(ox, oy, x2, y2, laneSpd * 0.96, 46, (tg) => {
                  window.WPBossAudio.slash();
                  spawnLaneVolley(tg.k, 4, 30, i % 4, 7);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'CRUSHING_COIL') {
          switchBank('lash', true);
          window.WPBossAudio.windup();
          boss.moveMode = 'planted';
          setReadout('CRUSHING COIL', 'PLANTED');
          const cx = Math.max(180, Math.min(vw - 180, mouseX));
          const cy = Math.max(200, Math.min(vh - 160, mouseY));
          const spokes = 8;
          const R = Math.min(310, Math.min(vw, vh) * 0.38);
          for (let i = 0; i < spokes; i++) {
            const a = (Math.PI * 2 / spokes) * i;
            const x1 = cx + Math.cos(a) * R;
            const y1 = cy + Math.sin(a) * R;
            const x2 = cx - Math.cos(a) * (R * 0.55);
            const y2 = cy - Math.sin(a) * (R * 0.55);
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(x1, y1, x2, y2, laneSpd * 0.92, 46, (tg) => {
                  window.WPBossAudio.slash();
                  spawnLaneVolley(tg.k, 3, 30, i % 4, 9);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'WHIRLPOOL') {
          switchBank('maelstrom', true);
          window.WPBossAudio.roar();
          boss.moveMode = 'gyre';
          setReadout('WHIRLPOOL', 'GYRE');
          const cx = Math.max(200, Math.min(vw - 200, mouseX));
          const cy = Math.max(200, Math.min(vh - 170, mouseY));
          const spokes = 10;
          const R = Math.min(320, Math.min(vw, vh) * 0.4);
          for (let i = 0; i < spokes; i++) {
            const a = (Math.PI * 2 / spokes) * i + 0.35;
            const x1 = cx + Math.cos(a) * R;
            const y1 = cy + Math.sin(a) * R;
            const x2 = cx + Math.cos(a + 1.35) * (R * 0.55);
            const y2 = cy + Math.sin(a + 1.35) * (R * 0.55);
            pendingStrikes.push({
              delay: i * 3,
              fn: () => {
                spawnLaneTelegraph(x1, y1, x2, y2, laneSpd * 0.95, 44, (tg) => {
                  spawnLaneVolley(tg.k, 3, 28, 2, -10);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'TIDAL_PILLARS') {
          switchBank('maelstrom', true);
          window.WPBossAudio.slam();
          boss.moveMode = 'tide';
          setReadout('TIDAL PILLARS', 'TIDE');
          const count = 5;
          for (let i = 0; i < count; i++) {
            const px = vw * (0.12 + 0.76 * (i / (count - 1))) + (Math.random() - 0.5) * 36;
            pendingStrikes.push({
              delay: i * 6,
              fn: () => {
                spawnLaneTelegraph(px, vh + 10, px, 60, laneSpd * 1.15, 76, (tg) => {
                  window.WPBossAudio.slam();
                  addScreenShake(10, 12);
                  setFlash(0.48, px, vh * 0.72);
                  spawnLaneVolley(tg.k, 6, 36, 1, 6);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        // ============================================================
        // HYDRA PATTERNS (Distinct 3-Head Mire Boss + Exact Lane Telegraphs)
        // ============================================================
        } else if (attackName === 'TRI_BITE') {
          switchBank('triBite', true);
          window.WPBossAudio.windup();
          setReadout('TRI-HEAD BITE', 'HUNTER');
          const heads = hydraHeadOrigins();
          for (let h = 0; h < 3; h++) {
            const origin = heads[h];
            const tx = mouseX + (h - 1) * 58;
            const ty = mouseY + (h === 1 ? -16 : 24);
            const ext = extendToViewportEdge(origin.x, origin.y, tx, ty, 640);
            pendingStrikes.push({
              delay: h * 11,
              fn: () => {
                spawnLaneTelegraph(origin.x, origin.y, ext.x2, ext.y2, laneSpd * 1.05, 58, (tg) => {
                  window.WPBossAudio.slash();
                  addScreenShake(10, 12);
                  setFlash(0.52, origin.x, origin.y);
                  canvas.classList.add('boss-hit-flash');
                  setTimeout(() => canvas.classList.remove('boss-hit-flash'), 120);
                  spawnLaneVolley(tg.k, 4, 34, h, 9);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'TAIL_WHIP') {
          switchBank('tailWhip', true);
          window.WPBossAudio.windup();
          setReadout('TAIL CLEAVE', 'WHIP');
          const yRow = Math.max(150, Math.min(vh - 130, mouseY));
          const dir = boss.facing;
          const x1 = dir > 0 ? Math.max(40, boss.x - 220) : Math.min(vw - 40, boss.x + 220);
          const x2 = dir > 0 ? vw - 30 : 30;
          spawnInstantWarning(x1, yRow, x2, yRow, 86, 32, (tg) => {
            window.WPBossAudio.slash();
            addScreenShake(14, 16);
            setFlash(0.72, (x1 + x2) * 0.5, yRow);
            spawnPathBurst(tg.k, 11, 34, 1);
          });
          // Secondary diagonal tail snap across the opposite slant
          const dX1 = boss.x;
          const dY1 = boss.y + 42;
          const ext = extendToViewportEdge(dX1, dY1, mouseX, mouseY + 60, 560);
          pendingStrikes.push({
            delay: 14,
            fn: () => {
              spawnLaneTelegraph(dX1, dY1, ext.x2, ext.y2, laneSpd * 1.15, 58, (tg) => {
                window.WPBossAudio.slash();
                spawnLaneVolley(tg.k, 5, 32, 3, 11);
              });
            }
          });
          boss.actionPayload = { intensity };

        } else if (attackName === 'CLAW_STOMP') {
          switchBank('clawStomp', true);
          window.WPBossAudio.windup();
          setReadout('LIMB TRAMPLE', 'SEISMIC');
          const targetX = Math.max(150, Math.min(vw - 150, mouseX));
          const targetY = Math.max(170, Math.min(vh - 150, mouseY));
          boss.facing = targetX >= boss.x ? 1 : -1;
          spawnCircleTelegraph(targetX, targetY, 155, 38, (tg) => {
            window.WPBossAudio.slam();
            addScreenShake(20, 24);
            setFlash(0.92, tg.cx, tg.cy);
            canvas.classList.add('boss-hit-flash');
            setTimeout(() => canvas.classList.remove('boss-hit-flash'), 170);
            const ringCount = 14;
            for (let i = 0; i < ringCount; i++) {
              const a = (i / ringCount) * Math.PI * 2;
              const spd = i % 2 === 0 ? 6.2 : 4.4;
              spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 32, i % 4, 8, 220, false);
            }
            // Twin horizontal seismic fissure lanes erupting left & right from stomp point!
            spawnLaneTelegraph(tg.cx, tg.cy, 20, tg.cy, laneSpd * 1.08, 62, (ltg) => {
              spawnLaneVolley(ltg.k, 5, 32, 4, -9);
            });
            spawnLaneTelegraph(tg.cx, tg.cy, vw - 20, tg.cy, laneSpd * 1.08, 62, (rtg) => {
              spawnLaneVolley(rtg.k, 5, 32, 4, 9);
            });
          });
          boss.actionPayload = { originX: boss.x, originY: boss.y, targetX, targetY, intensity };

        } else if (attackName === 'VENOM_DELUGE') {
          switchBank('venomDeluge', true);
          window.WPBossAudio.roar();
          setReadout('VENOM DELUGE', 'TRI-BEAM');
          const heads = hydraHeadOrigins();
          const baseAngle = Math.atan2(mouseY - boss.y, mouseX - boss.x);
          const spreads = [-0.46, 0, 0.46];
          for (let h = 0; h < 3; h++) {
            const origin = heads[h];
            const ang = baseAngle + spreads[h];
            const reach = Math.max(vw, vh) * 0.92;
            const x2 = origin.x + Math.cos(ang) * reach;
            const y2 = origin.y + Math.sin(ang) * reach;
            pendingStrikes.push({
              delay: h * 5,
              fn: () => {
                spawnLaneTelegraph(origin.x, origin.y, x2, y2, laneSpd * 0.94, 54, (tg) => {
                  window.WPBossAudio.slash();
                  addScreenShake(8, 10);
                  setFlash(0.45, origin.x, origin.y);
                  spawnLaneVolley(tg.k, 6, 30, 2 + h, 7);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        // ============================================================
        // GRIFFIN PATTERNS (Upgraded to Exact Kinematic Lane Telegraphs)
        // ============================================================
        } else if (attackName === 'TALON_LUNGE') {
          switchBank('talon', true);
          window.WPBossAudio.windup();
          setReadout('TALON LUNGE', 'STOOP');
          const startX = boss.x;
          const startY = boss.y;
          const ext = extendToViewportEdge(startX, startY, mouseX, mouseY, 580);
          const lungeDist = Math.min(Math.max(240, Math.hypot(mouseX - startX, mouseY - startY) + 90), vw * 0.62);
          const endX = Math.max(120, Math.min(vw - 120, startX + ext.ux * lungeDist));
          const endY = Math.max(120, Math.min(vh - 130, startY + ext.uy * lungeDist));
          boss.facing = endX >= startX ? 1 : -1;
          spawnLaneTelegraph(startX, startY, ext.x2, ext.y2, laneSpd * 1.15, 76, (tg) => {
            window.WPBossAudio.slash();
            addScreenShake(12, 16);
            setFlash(0.75, boss.x, boss.y);
            canvas.classList.add('boss-hit-flash');
            setTimeout(() => canvas.classList.remove('boss-hit-flash'), 140);
            spawnLaneVolley(tg.k, 5, 34, 1, 9);
          });
          boss.actionPayload = { startX, startY, endX, endY, angle: Math.atan2(ext.uy, ext.ux), intensity };

        } else if (attackName === 'GALE_BLAST') {
          switchBank('gale', true);
          window.WPBossAudio.windup();
          setReadout('GALE BLAST', 'TEMPEST');
          const ox = boss.x;
          const oy = boss.y;
          const baseAngle = Math.atan2(mouseY - oy, mouseX - ox);
          boss.facing = Math.cos(baseAngle) >= 0 ? 1 : -1;
          const fan = [-0.42, -0.21, 0, 0.21, 0.42];
          for (let i = 0; i < fan.length; i++) {
            const a = baseAngle + fan[i];
            const reach = Math.max(vw, vh) * 0.9;
            const x2 = ox + Math.cos(a) * reach;
            const y2 = oy + Math.sin(a) * reach;
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(ox, oy, x2, y2, laneSpd * 1.0, 48, (tg) => {
                  window.WPBossAudio.slash();
                  spawnLaneVolley(tg.k, 4, 30, i % 3, 7);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'SKY_DIVE') {
          switchBank('dive', true);
          window.WPBossAudio.windup();
          setReadout('SKY DIVE', 'ZENITH');
          const targetX = Math.max(130, Math.min(vw - 130, mouseX));
          const targetY = Math.max(150, Math.min(vh - 140, mouseY));
          boss.facing = targetX >= boss.x ? 1 : -1;
          spawnCircleTelegraph(targetX, targetY, 150, 40, (tg) => {
            window.WPBossAudio.slam();
            addScreenShake(18, 22);
            setFlash(0.95, tg.cx, tg.cy);
            canvas.classList.add('boss-hit-flash');
            setTimeout(() => canvas.classList.remove('boss-hit-flash'), 180);
            const count = 14;
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2;
              const spd = i % 2 === 0 ? 6.6 : 4.6;
              spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 34, i % 4, 9, 230, false);
            }
          });
          boss.actionPayload = { originX: boss.x, originY: boss.y, targetX, targetY, intensity };

        } else if (attackName === 'ROAR_BURST') {
          switchBank('roar', true);
          window.WPBossAudio.roar();
          setReadout('ROAR BURST', 'HERALD');
          spawnCircleTelegraph(boss.x, boss.y, 190, 30, (tg) => {
            addScreenShake(10, 14);
            setFlash(0.65, tg.cx, tg.cy);
            for (let ring = 0; ring < 2; ring++) {
              const count = 12;
              const twist = ring * 0.26;
              for (let i = 0; i < count; i++) {
                const a = twist + (i / count) * Math.PI * 2;
                const spd = 4.8 + ring * 1.4;
                spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 32, ring === 0 ? 0 : 6, -7, 250, false);
              }
            }
          });
          boss.actionPayload = { intensity };
        }
      }

      function updateAttackState(step) {
        boss.stateTimer += step;
        const p = boss.actionPayload;
        const frames = bakedBanks[boss.bank] || bakedBanks.idle;
        const totalFrames = frames.length;
        const baseFps = BOSS_DATA.fps[boss.bank] || 14;
        const curFrame = frames[Math.min(boss.frameIdx, totalFrames - 1)];
        const frameDurationSteps = (60 / baseFps) * (curFrame ? curFrame.durationScale : 1);

        boss.frameTimer += step;
        if (boss.frameTimer >= frameDurationSteps) {
          boss.frameTimer -= frameDurationSteps;
          if (boss.frameIdx < totalFrames - 1) {
            boss.frameIdx++;
          } else {
            boss.state = 'IDLE';
            boss.scale = 1;
            boss.tilt = 0;
            boss.attackCooldown = Math.max(48, 92 - encounterTime * 0.12);
            setReadout('IDLE');
            switchBank('idle', true);
            return;
          }
        }

        // Body choreography synchronized with baked attack animations
        if (boss.state === 'CLAW_STOMP' || boss.state === 'SKY_DIVE') {
          if (boss.frameIdx <= 2 && p) {
            const apexY = Math.max(85, p.originY - 120);
            boss.y += (apexY - boss.y) * Math.min(1, 0.16 * step);
            boss.scale = 1.08;
            boss.tilt = -boss.facing * 0.08;
          } else if (boss.frameIdx >= 3 && boss.frameIdx <= 6 && p) {
            boss.x += (p.targetX - boss.x) * Math.min(1, 0.34 * step);
            boss.y += (p.targetY - boss.y) * Math.min(1, 0.34 * step);
            boss.tilt = boss.facing * 0.1;
          } else {
            boss.scale += (1 - boss.scale) * 0.18;
            boss.tilt *= 0.8;
          }
        } else if (boss.state === 'TALON_LUNGE' && p) {
          if (boss.frameIdx <= 2) {
            boss.x -= Math.cos(p.angle) * 1.1 * step;
            boss.y -= Math.sin(p.angle) * 1.1 * step;
            boss.tilt = -boss.facing * 0.08;
          } else if (boss.frameIdx >= 3 && boss.frameIdx <= 6) {
            boss.x += (p.endX - boss.x) * Math.min(1, 0.25 * step);
            boss.y += (p.endY - boss.y) * Math.min(1, 0.25 * step);
            boss.tilt = boss.facing * 0.1;
          } else {
            boss.tilt *= 0.84;
          }
        } else if (IS_KRAKEN) {
          const pulse = boss.frameIdx >= 2 && boss.frameIdx <= 6 ? 1.07 : 1.0;
          boss.scale += (pulse - boss.scale) * 0.18;
          boss.tilt = Math.sin(attackClock * 0.08) * 0.04;
        } else {
          const pulse = boss.frameIdx >= 3 && boss.frameIdx <= 6 ? 1.06 : 1.0;
          boss.scale += (pulse - boss.scale) * 0.16;
          boss.tilt *= 0.85;
        }
      }

      function updateIdleState(step) {
        const frames = bakedBanks.idle;
        const fps = BOSS_DATA.fps.idle || 12;
        boss.frameTimer += step;
        if (boss.frameTimer >= 60 / fps) {
          boss.frameTimer -= 60 / fps;
          boss.frameIdx = (boss.frameIdx + 1) % Math.max(1, frames.length);
        }

        if (IS_KRAKEN) {
          // Leyline patterns (gyre / tide / lissajous / planted) inspired by akorokomui.html
          const cx = vw * 0.5;
          const cy = Math.max(175, vh * 0.34);
          let tx = cx;
          let ty = cy;
          if (boss.moveMode === 'gyre') {
            const r = Math.min(200, vw * 0.2);
            tx = cx + Math.cos(encounterTime * 0.45) * r;
            ty = cy + Math.sin(encounterTime * 0.45) * 48;
          } else if (boss.moveMode === 'tide') {
            tx = cx + Math.sin(encounterTime * 0.42) * Math.min(260, vw * 0.26);
            ty = cy + Math.sin(encounterTime * 0.88) * 34;
          } else if (boss.moveMode === 'lissajous') {
            tx = cx + Math.sin(encounterTime * 0.5) * Math.min(240, vw * 0.24);
            ty = cy + Math.sin(encounterTime * 0.34 + 1.1) * 56;
          }
          boss.x += (tx - boss.x) * Math.min(1, 0.036 * step);
          boss.y += (ty - boss.y) * Math.min(1, 0.036 * step);
          boss.facing = 1; // Kraken is symmetric front-facing
          boss.tilt = Math.max(-0.07, Math.min(0.07, (tx - boss.x) * 0.0005));
        } else {
          const t = encounterTime * (IS_HYDRA ? 0.62 : 0.85);
          const desiredX = Math.max(
            170,
            Math.min(vw - 170, vw * 0.5 + Math.sin(t) * Math.min(220, vw * 0.22) + (mouseX - vw * 0.5) * 0.16)
          );
          const desiredY = Math.max(
            135,
            Math.min(vh * 0.56, vh * (IS_HYDRA ? 0.42 : 0.36) + Math.sin(t * 2) * (IS_HYDRA ? 18 : 34))
          );
          boss.x += (desiredX - boss.x) * Math.min(1, 0.042 * step);
          boss.y += (desiredY - boss.y) * Math.min(1, 0.042 * step);
          boss.facing = mouseX >= boss.x ? 1 : -1;
          boss.tilt = Math.max(-0.08, Math.min(0.08, (desiredX - boss.x) * 0.0006));
        }

        boss.attackCooldown -= step;
        if (boss.attackCooldown <= 0) {
          const nextAtk = ATTACK_ROTATION[boss.attackIndex % ATTACK_ROTATION.length];
          boss.attackIndex++;
          if (IS_KRAKEN) {
            boss.moveMode = KRAKEN_MOVES[boss.attackIndex % KRAKEN_MOVES.length].toLowerCase();
          }
          startAttack(nextAtk);
        }
      }

      function updateProjectilesAndTelegraphs(step) {
        // Process staggered attack queue
        for (let i = pendingStrikes.length - 1; i >= 0; i--) {
          const item = pendingStrikes[i];
          item.delay -= step;
          if (item.delay <= 0) {
            pendingStrikes.splice(i, 1);
            if (!boss.halted && typeof item.fn === 'function') {
              item.fn();
            }
          }
        }

        // Advance telegraphs and fire exact kinematic callback at expiry
        for (let i = telegraphs.length - 1; i >= 0; i--) {
          const t = telegraphs[i];
          t.life -= step;
          const prog = clamp01(1 - t.life / t.maxLife);
          if (t.kind === 'lane' && t.fill) {
            t.fill.style.transform = 'scaleY(' + prog.toFixed(3) + ')';
          } else if (t.kind === 'circle' && t.fill) {
            t.fill.style.transform = 'scale(' + (0.06 + prog * 0.94).toFixed(3) + ')';
          }
          if (t.life <= 0) {
            if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el);
            telegraphs.splice(i, 1);
            if (!boss.halted && typeof t.onComplete === 'function') {
              t.onComplete(t);
            }
          }
        }

        // Advance traveling projectiles along their exact constant (vx, vy) vectors
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.x += p.vx * step;
          p.y += p.vy * step;
          p.rot += p.spin * step;
          p.life += step;

          if (
            p.life > p.maxLife ||
            p.x < -90 || p.x > vw + 90 ||
            p.y < -90 || p.y > vh + 90
          ) {
            if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
            projectiles.splice(i, 1);
            continue;
          }
          p.el.style.left = p.x.toFixed(1) + 'px';
          p.el.style.top = p.y.toFixed(1) + 'px';
          p.el.style.transform = 'translate(-50%, -50%) rotate(' + p.rot.toFixed(1) + 'deg)';
        }

        for (let i = 0; i < hunters.length; i++) {
          const h = hunters[i];
          h.angle += h.speed * step;
          const rx = boss.x + Math.cos(h.angle) * h.radius;
          const ry = boss.y + Math.sin(h.angle) * (h.radius * 0.56);
          h.el.style.left = rx.toFixed(1) + 'px';
          h.el.style.top = ry.toFixed(1) + 'px';
          h.el.style.transform = 'translate(-50%, -50%) rotate(' + ((h.angle * 180) / Math.PI).toFixed(1) + 'deg)';
          h.el.style.opacity = boss.state === 'IDLE' ? '0.78' : '0.36';
        }
      }

      function updateGameState(dt) {
        const g = window.game;
        if (g && typeof g === 'object') {
          if (g.active) {
            if (!lastGameActive) {
              lastGameActive = true;
              resetEncounter();
            }
            encounterTime = typeof g.time === 'number' ? g.time : encounterTime + dt;
          } else {
            lastGameActive = false;
            return;
          }
        } else {
          encounterTime += dt;
        }

        const progress = Math.max(0, Math.min(1, encounterTime / MAX_DURATION));
        if (progressFill) progressFill.style.width = (progress * 100).toFixed(2) + '%';

        const phaseIdx = Math.min(14, Math.floor((encounterTime / MAX_DURATION) * 15));
        if (phaseIdx !== lastPhaseIdx && encounterTime > 3.5) {
          lastPhaseIdx = phaseIdx;
          if (narrativeEl) narrativeEl.innerText = window.WPBossStory.getPhaseLine(phaseIdx);
        }

        if (encounterTime >= MAX_DURATION && !boss.halted) {
          if (narrativeEl) narrativeEl.innerText = window.WPBossStory.config.defeat;
          cleanseAndHalt();
        }
      }

      function drawBossFrame() {
        const bank = bakedBanks[boss.bank] || bakedBanks.idle;
        const entry = bank[Math.min(boss.frameIdx, bank.length - 1)];
        if (!entry) return;

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
        ctx.scale(IS_KRAKEN ? 1 : boss.facing, 1);
        ctx.drawImage(
          entry.canvas,
          -canvas.width * 0.5,
          -canvas.height * 0.5,
          canvas.width,
          canvas.height
        );
        ctx.restore();

        let sx = 0;
        let sy = 0;
        if (boss.shakeTime > 0) {
          boss.shakeTime = Math.max(0, boss.shakeTime - window.wpStep);
          sx = (Math.random() - 0.5) * boss.shakeAmp;
          sy = (Math.random() - 0.5) * boss.shakeAmp;
          boss.shakeAmp *= 0.9;
        }

        canvas.style.left = (boss.x + sx).toFixed(1) + 'px';
        canvas.style.top = (boss.y + sy).toFixed(1) + 'px';
        canvas.style.transform =
          'translate(-50%, -50%) rotate(' + boss.tilt.toFixed(3) + 'rad) scale(' + boss.scale.toFixed(3) + ')';

        if (boss.flashAmount > 0.005) {
          boss.flashAmount *= Math.pow(0.86, window.wpStep);
          document.documentElement.style.setProperty('--flash', boss.flashAmount.toFixed(3));
          document.documentElement.style.setProperty('--flash-x', boss.flashX.toFixed(1) + '%');
          document.documentElement.style.setProperty('--flash-y', boss.flashY.toFixed(1) + '%');
        } else {
          boss.flashAmount = 0;
          document.documentElement.style.setProperty('--flash', '0');
        }
      }

      function cleanseAndHalt() {
        boss.halted = true;
        clearDynamicEntities();
        document.documentElement.style.setProperty('--flash', '0');
        canvas.style.opacity = '0.28';
      }

      function resetEncounter() {
        boss.halted = false;
        canvas.style.opacity = '1';
        clearDynamicEntities();
        window.WPBossTime.reset();
        encounterTime = 0;
        attackClock = 0;
        lastPhaseIdx = -1;
        boss.x = vw * 0.5;
        boss.y = vh * (IS_KRAKEN ? 0.34 : IS_HYDRA ? 0.42 : 0.38);
        boss.scale = 1;
        boss.tilt = 0;
        boss.state = 'IDLE';
        boss.moveMode = 'gyre';
        boss.attackCooldown = 68;
        boss.attackIndex = 0;
        setReadout('IDLE', IS_KRAKEN ? 'GYRE' : IS_HYDRA ? 'COILED' : 'SOARING');
        switchBank('idle', true);
        spawnOrbitingHunters();
        if (progressFill) progressFill.style.width = '0%';
        window.WPBossStory.reset();
      }

      function loop(now) {
        rafId = requestAnimationFrame(loop);
        const t = window.WPBossTime.tick(now);
        if (t.paused || boss.halted) return;

        attackClock += t.step;
        updateGameState(t.dt);
        if (boss.halted) return;

        if (boss.state === 'IDLE') {
          updateIdleState(t.step);
        } else {
          updateAttackState(t.step);
        }

        updateTentacles(t.step);
        updateProjectilesAndTelegraphs(t.step);
        drawKrakenArenaFx();
        drawBossFrame();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered')) {
          cleanseAndHalt();
        }
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      window.addEventListener('purgatory-boss-reset', resetEncounter);

      window.addEventListener('message', (event) => {
        const msg = event && event.data;
        if (!msg || (msg.action !== 'GRIFFIN_BOSS_CMD' && msg.action !== 'BOSS_ARENA_CMD')) return;
        if (msg.cmd === 'RESET') {
          resetEncounter();
        } else if (ATTACK_ROTATION.indexOf(msg.cmd) !== -1) {
          if (boss.halted) resetEncounter();
          startAttack(msg.cmd);
        }
      });

      initTentacles();
      prebakeAllBanks(() => {
        resetEncounter();
        window.WPBossLoading.finish();
        if (!rafId) rafId = requestAnimationFrame(loop);
      });
    })();
  </script>
</body>
</html>
`;
}

/** Backward-compatible alias for Griffin boss HTML generation */
export function generateGriffinBossHtml(options: BossHtmlOptions): string {
  return generateBossHtml({ ...options, creature: options.creature ?? 'griffin' });
}
