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
import { extractKrakenTentacleRibbons } from './krakenRig';
import {
  BOSS_TOTAL_DURATION,
  buildBossPhaseSchedule,
} from './phaseTimeline';
import {
  PHOENIX_ATTACK_PRESETS,
  synthesizePhoenixAttackFrames,
} from './phoenixAttackSynthesizer';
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
    case 'solar-inferno':
      return {
        bgCenter: '#2E0A04',
        bgEdge: '#070101',
        vignetteRgba: 'rgba(10, 1, 0, 0.88)',
        scanlineRgba: 'rgba(255, 131, 43, 0.048)',
        accentHex: '#FF832B',
        accentBrightHex: '#FFF0A8',
        accentRgb: '255, 131, 43',
        dangerHex: '#FF3B1F',
        dangerRgb: '255, 59, 31',
        hudText: '#FFF3D6',
        hudSubtle: 'rgba(255, 198, 132, 0.78)',
        inkColors: makeInks('#FF6A1A', '#FFF4B8'),
        isLight: false,
      };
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

const PHOENIX_STORY_PHASES = [
  '"Ashes stir in the solar kiln—behold the undying flame of rebirth!"',
  '"Hold fast! My beak draws breath for a sweeping flamethrower torrent!"',
  '"Watch my wings fold into cinders… what dies in fire returns as supernova!"',
  '"Twin wing firewalls sweep the horizon—leap the heat or burn to ash!"',
  '"From zenith to floor, a solar comet carves straight through thy shadow!"',
  '"Still standing amid falling embers? Fire always tests worthy gold."',
  '"The ash cyclone tightens—every spark remembers the kiln that forged it!"',
  '"Inhale the furnace… feel the pressurized flame jet sweep thy footing!"',
  '"Fold to ash, spark the core, and witness a blinding supernova rebirth!"',
  '"Every feather is scripted in living flame and molten memory."',
  '"Ember rain falls from the crown while my pinions ignite the sky!"',
  '"Think not the pyre fades—each collapse fuels a fiercer detonation!"',
  '"Flamethrower, firewall, comet, and supernova—endure the full solar storm!"',
  '"One final rebirth from the incandescent core—look not away!"',
  '"Seven minutes inside the kiln… even the eternal flame bows before thee."',
];

const KRAKEN_STORY_PHASES = [
  '"The trench opens—feel my own coils uncurl from the abyssal floor."',
  '"Read the current before my tentacle cracks straight through thy footing!"',
  '"Barbed tide sweeps across the strait—vault the line or be dragged under!"',
  '"The mantle inhales… brace for the seven-ray ink spew!"',
  '"Crushing coils tighten around thy lantern from every compass point."',
  '"Still afloat inside the drowning gyre? The deep respects stubborn prey."',
  '"Tidal pillars erupt from below—no dry stone remaineth in the bay!"',
  '"My arms coil tight against the hull before snapping straight to thy heart!"',
  '"The Kamuy doth not chase blindly; the whole tide arriveth at once."',
  '"Abyssal ink darkeneth the trench while the barbed coils sweep low."',
  '"Ten spokes tighten into a whirlpool—find the seam between waves!"',
  '"Every glyph along my limbs was carved by crushing oceanic pressure."',
  '"Whip, sweep, pillar, and coil—endure the full leviathan tempest!"',
  '"One final maelstrom from the bottom of the bay—hold thy breath!"',
  '"Seven minutes in the trench… the tide finally recedeth before thee."',
];

const HYDRA_STORY_PHASES = [
  '"Three throats, one jade hunger. Which jaw wilt thou watch first?"',
  '"Each head striketh down its own vector—read all three lanes at once!"',
  '"Keep thine eyes low—my coiled tail cleaveth straight across the mire."',
  '"When both forelegs rise, twin seismic fissures split the bog!"',
  '"Left fang, apex fang, right fang—three staggered bites in sequence."',
  '"Still breathing through the jade venom haze? Impressive prey."',
  '"A sweeping tail cleave leaveth nothing upright along its line!"',
  '"Three necks fanning wide… brace for the triple venom deluge!"',
  '"Every scale is woven from living runes and mire-born spite."',
  '"Heavy claws crush stone; triple jaws reap whatsoever surviveth."',
  '"Dance between the jade coils—every limb hunteth on its own rhythm."',
  '"The mire remembereth every challenger who misread the whip."',
  '"Heads, claws, and tail—all eight limbs move as a single storm!"',
  '"One final tri-head deluge from the jade pit—endure if thou canst!"',
  '"Seven minutes in the serpent pit… even three crowns must bow."',
];

const GRIFFIN_STORY_PHASES = [
  '"Every feather is carved from oath and iron. Darest thou look up?"',
  '"My talons have split marble thrones since the First Dawn."',
  '"Watch the horizon—when my wings part, the storm obeyeth."',
  '"Steel thyself! A single stoop crosseth the whole courtyard."',
  '"Two wings, two gales—neither yieldeth to mortal footing."',
  '"Thou still standest beneath my shadow? How admirably stubborn."',
  '"Ascend, stoop, shatter! The sky remembereth every prey."',
  '"Hear the heraldic roar! Even the stone pillars tremble!"',
  '"My text-forged plumage burneth brighter with every wingbeat."',
  '"No ward holdeth against twin talons plunging from the zenith."',
  '"Gale and claw—canst thou read the wind before it striketh?"',
  '"The spire crowneth only those who endure the full tempest."',
  '"Every limb, every feather, every glyph bendeth to the hunt!"',
  '"One final stoop from the golden zenith—stand thy ground!"',
  '"Seven minutes of storm… and still thy spirit refuseth to break."',
];

/**
 * Generates a 100% standalone, self-contained HTML Boss Encounter file
 * with exact kinematic lane telegraphs (laneKinematics === projectile trajectory),
 * palette-matched VFX, and distinct fight engines for Kraken, Hydra, and Griffin.
 */
export function generateBossHtml(options: BossHtmlOptions): string {
  const creature: CreatureId = options.creature ?? 'griffin';
  const { allRebuiltFrames, theme, textSetName } = options;

  const isPhoenix = creature === 'phoenix';
  const isKraken = creature === 'kraken';
  const isHydra = creature === 'hydra';

  const defaultTitle = isPhoenix
    ? 'Solar Phoenix'
    : isKraken
      ? 'Abyssal Kraken'
      : isHydra
        ? 'Venom Hydra'
        : 'Gilded Griffin';
  const defaultSubtitle = isPhoenix
    ? 'Pyre of the Endless Rebirth'
    : isKraken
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

  if (isPhoenix) {
    const flamethrower = synthesizePhoenixAttackFrames(allRebuiltFrames, 'phoenix-flamethrower', false);
    const supernova = synthesizePhoenixAttackFrames(allRebuiltFrames, 'phoenix-revive-supernova', false);
    const wingBlaze = synthesizePhoenixAttackFrames(allRebuiltFrames, 'phoenix-wing-firewall', false);
    const solarDive = synthesizePhoenixAttackFrames(allRebuiltFrames, 'phoenix-solar-dive', false);

    atkBanks = {
      idle: idleFrames,
      flamethrower,
      supernova,
      wingBlaze,
      solarDive,
    };
    fpsMap = {
      idle: idleClip.recommendedFps,
      flamethrower: PHOENIX_ATTACK_PRESETS[0].recommendedFps,
      supernova: PHOENIX_ATTACK_PRESETS[1].recommendedFps,
      wingBlaze: PHOENIX_ATTACK_PRESETS[2].recommendedFps,
      solarDive: PHOENIX_ATTACK_PRESETS[3].recommendedFps,
    };
    attackOrder = [
      'FLAMETHROWER',
      'REVIVE_SUPERNOVA',
      'WING_FIREWALL',
      'SOLAR_DIVE',
      'EMBER_RAIN',
      'ASH_CYCLONE',
    ];
    refCols = flamethrower[0]?.cols ?? 148;
    refRows = flamethrower[0]?.rows ?? 85;
  } else if (isKraken) {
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

  const krakenRibbons = isKraken && idleFrames[0]
    ? extractKrakenTentacleRibbons(idleFrames[0], theme, 16)
    : undefined;

  const storyPhases = isPhoenix
    ? PHOENIX_STORY_PHASES
    : isKraken
      ? KRAKEN_STORY_PHASES
      : isHydra
        ? HYDRA_STORY_PHASES
        : GRIFFIN_STORY_PHASES;
  const phaseSchedule = buildBossPhaseSchedule(creature, storyPhases);

  const phoenixBeakByBank: Record<string, Array<[number, number]>> | undefined = isPhoenix
    ? Object.fromEntries(
        Object.entries(atkBanks).map(([bankName, frames]) => [
          bankName,
          frames.map((f) => {
            const beakNode = f.rigOverlay?.nodes?.[2]?.p;
            if (beakNode) {
              return [Number(beakNode.x.toFixed(4)), Number(beakNode.y.toFixed(4))];
            }
            return [
              Number((61 / Math.max(1, f.cols)).toFixed(4)),
              Number((18 / Math.max(1, f.rows)).toFixed(4)),
            ];
          }),
        ])
      )
    : undefined;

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
      srcCols: idleFrames[0]?.cols ?? refCols,
      srcRows: idleFrames[0]?.rows ?? refRows,
      inks: arenaPalette.inkColors,
      attackOrder,
      krakenRibbons,
      phoenixBeakByBank,
      totalDuration: BOSS_TOTAL_DURATION,
      phases: phaseSchedule,
    },
    fps: fpsMap,
    banks: encodedBanks,
  };

  const bossSlug = bossTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const storyConfig = {
    slug: bossSlug,
    isLight: arenaPalette.isLight,
    intro: isPhoenix
      ? `"The solar pyre ignites—behold the blazing rebirth of ${bossTitle}!"`
      : isKraken
        ? `"The abyssal trench opens—behold the coils of ${bossTitle}!"`
        : isHydra
          ? `"Three jade throats awaken—step into the mire of ${bossTitle}!"`
          : `"Behold the gilded wings of ${bossTitle}—stand fast beneath the spire!"`,
    defeat: isPhoenix
      ? '"The supernova fades to warm embers… the undying flame rests at last…"'
      : isKraken
        ? '"The tide recedes… the abyssal trench falls silent at last…"'
        : isHydra
          ? '"All three crowns sink… the jade mire grows still…"'
          : '"The gilded wings fold into silence… the spire yields to thee…"',
    phases: storyPhases,
    extra: {},
    autoCycleSec: 0,
  };

  const escapedTitle = escapeHtmlText(bossTitle);
  const escapedSubtitle = escapeHtmlText(bossSubtitle);
  const escapedTextSet = escapeHtmlText(textSetName);
  const escapedIntro = escapeHtmlText(storyConfig.intro);
  const encodedPayloadJson = safeJsonForScriptTag(bankPayload);
  const storyConfigJson = safeJsonForScriptTag(storyConfig);

  const faviconPath = isPhoenix
    ? `<path d="M8 38 Q18 14 32 28 Q46 14 56 38 Q44 34 32 52 Q20 34 8 38 Z" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="3.5" stroke-linejoin="round"/><circle cx="32" cy="24" r="5" fill="${arenaPalette.accentBrightHex}"/>`
    : isKraken
      ? `<circle cx="32" cy="24" r="13" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="3.5"/><path d="M18 35 Q12 48 16 54 M26 37 Q24 50 28 56 M38 37 Q40 50 36 56 M46 35 Q52 48 48 54" fill="none" stroke="${arenaPalette.accentBrightHex}" stroke-width="3" stroke-linecap="round"/>`
      : isHydra
        ? `<path d="M12 46 Q18 22 24 28 Q32 10 32 28 Q40 22 52 46" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="24" r="3.5" fill="${arenaPalette.accentBrightHex}"/><circle cx="32" cy="14" r="4" fill="${arenaPalette.accentBrightHex}"/><circle cx="44" cy="24" r="3.5" fill="${arenaPalette.accentBrightHex}"/>`
        : `<path d="M12 44 L22 18 L32 30 L42 18 L52 44 Z" fill="none" stroke="${arenaPalette.accentHex}" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="40" r="5" fill="${arenaPalette.accentBrightHex}"/>`;

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${arenaPalette.bgEdge}"/>${faviconPath}</svg>`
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
      --bg-center: ${arenaPalette.bgCenter};
      --bg-edge: ${arenaPalette.bgEdge};
      --accent: ${arenaPalette.accentHex};
      --accent-bright: ${arenaPalette.accentBrightHex};
      --accent-rgb: ${arenaPalette.accentRgb};
      --hud-accent-rgb: ${arenaPalette.accentRgb};
      --danger: ${arenaPalette.dangerHex};
      --danger-rgb: ${arenaPalette.dangerRgb};
      --hud-text: ${arenaPalette.hudText};
      --hud-subtle: ${arenaPalette.hudSubtle};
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
        radial-gradient(circle at 20% 20%, rgba(var(--accent-rgb), 0.14) 0%, transparent 45%),
        radial-gradient(circle at 82% 78%, rgba(var(--danger-rgb), 0.10) 0%, transparent 48%);
      overflow: hidden;
      font-family: 'Georgia', 'Times New Roman', serif;
      color: var(--hud-text);
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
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
    }

    #boss-canvas {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 20;
      will-change: transform, left, top;
      transition: opacity 0.25s ease;
    }

    #boss-canvas.boss-hit-flash {
      filter: brightness(1.35);
    }

    .matrix-image {
      position: fixed;
      pointer-events: none;
      z-index: 30;
      transform: translate(-50%, -50%);
    }

    .matrix-image.burst-tint {
      opacity: 0.78;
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
      filter: drop-shadow(0 0 22px rgba(var(--accent-rgb), 0.78));
    }

    @media (max-width: 640px) {
      #boss-plate {
        top: 10px;
        left: 12px;
        max-width: 58vw;
      }
      #boss-plate .plate-title {
        font-size: 11px;
        letter-spacing: 0.15em;
      }
      #boss-plate .plate-sub {
        font-size: 9px;
        letter-spacing: 0.08em;
      }
      #pattern-readout {
        top: 10px;
        right: 12px;
      }
      #pattern-readout .ro-label { font-size: 8px; }
      #pattern-readout .ro-val { font-size: 10px; margin: 1px 0 5px; }
      #timer-container {
        bottom: 12px;
        width: calc(100vw - 28px);
      }
    }

    @media (max-height: 480px) and (orientation: landscape) {
      #boss-plate {
        top: 8px;
        left: 14px;
      }
      #boss-plate .plate-title { font-size: 11px; }
      #boss-plate .plate-sub { display: none; }
      #pattern-readout {
        top: 8px;
        right: 14px;
      }
      #pattern-readout .ro-label { font-size: 8px; }
      #pattern-readout .ro-val { font-size: 10px; margin: 1px 0 4px; }
      #timer-container {
        bottom: 8px;
        width: min(440px, 64vw);
      }
    }
  </style>

  <!-- ==== BOSS STORY - typewriter lore HUD (False Phoenix technical parity) ==== -->
  <style id="wp-boss-story-style">
    #narrative-container {
      position: fixed !important;
      left: 50% !important;
      bottom: clamp(78px, 14vh, 148px) !important;
      transform: translateX(-50%) !important;
      width: min(88vw, 860px) !important;
      max-width: min(88vw, 860px) !important;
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
      z-index: 110 !important;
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
      font-size: clamp(0.9rem, min(1.85vw, 3.1vh), 1.32rem) !important;
      line-height: 1.48 !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      text-transform: none !important;
      text-align: center !important;
      white-space: normal !important;
      overflow-wrap: break-word !important;
      color: ${arenaPalette.isLight ? '#1F160E' : '#f5f1e8'} !important;
      text-shadow: ${arenaPalette.isLight
        ? '0 1px 4px rgba(244, 236, 221, 0.96), 0 0 14px rgba(var(--hud-accent-rgb, 140, 45, 25), 0.24)'
        : '0 2px 6px rgba(0, 0, 0, 0.96), 0 0 14px rgba(0, 0, 0, 0.92), 0 0 24px rgba(var(--hud-accent-rgb, 180, 200, 255), 0.38)'} !important;
      transition: opacity 0.7s ease, color 0.35s ease !important;
    }
    #narrative[data-tone="success"] { color: #d1fae5 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(52,211,153,0.5) !important; }
    #narrative[data-tone="danger"] { color: #fee2e2 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 18px rgba(248,113,113,0.55) !important; }
    #narrative[data-tone="warn"] { color: #fef3c7 !important; text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 16px rgba(251,191,36,0.48) !important; }
    #narrative[data-tone="muted"] { color: #cbd5e1 !important; }
    #narrative[data-typing="1"]::after {
      content: "▍";
      display: inline-block;
      margin-left: 3px;
      color: rgba(var(--hud-accent-rgb, 200, 180, 255), 0.95);
      opacity: 0.9;
      animation: wpStoryCaret 0.72s steps(1, end) infinite;
    }
    @keyframes wpStoryCaret {
      0%, 49% { opacity: 0.95; }
      50%, 100% { opacity: 0.08; }
    }
    @media (max-width: 640px) {
      #narrative-container {
        bottom: clamp(46px, 9vh, 88px) !important;
        width: 92vw !important;
        max-width: 92vw !important;
      }
      #narrative {
        font-size: clamp(0.76rem, min(3.7vw, 3.0vh), 1.02rem) !important;
        line-height: 1.38 !important;
        letter-spacing: 0.015em !important;
      }
    }
    @media (max-height: 480px) and (orientation: landscape) {
      #narrative-container {
        bottom: clamp(26px, 8vh, 52px) !important;
        width: min(82vw, 760px) !important;
      }
      #narrative {
        font-size: clamp(0.72rem, min(2.4vh, 2.6vw), 0.94rem) !important;
        line-height: 1.3 !important;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      #narrative[data-typing="1"]::after { animation: none; opacity: 0; }
    }
  </style>
  <script>
    (function () {
      if (window.WPBossStory) return;
      var CFG = ${storyConfigJson};
      var CHARS_PER_SEC = 42;
      var HOLD_SEC = 5.8;
      var DIM_OPACITY = 0.22;

      var el = null;
      var currentFull = '';
      var shownLen = 0;
      var typingActive = false;
      var charAcc = 0;
      var holdElapsed = 0;
      var lastStamp = 0;
      var rafId = 0;
      var autoCycleAcc = 0;
      var autoCycleIdx = 0;
      var writingInternal = false;
      var rawDesc = null;
      var speakSeq = 0;
      var pendingLiveSpeak = false;
      var lastSpeakAt = -10;

      function getRawSetter() {
        if (rawDesc) return rawDesc;
        var proto = window.HTMLElement && HTMLElement.prototype;
        var nodeProto = window.Node && Node.prototype;
        rawDesc = {
          innerText: proto ? Object.getOwnPropertyDescriptor(proto, 'innerText') : null,
          textContent: nodeProto ? Object.getOwnPropertyDescriptor(nodeProto, 'textContent') : null,
        };
        return rawDesc;
      }

      function writeRaw(node, text) {
        var desc = getRawSetter();
        writingInternal = true;
        try {
          if (desc.textContent && desc.textContent.set) {
            desc.textContent.set.call(node, text);
          } else {
            node.nodeValue = text;
          }
        } finally {
          writingInternal = false;
        }
      }

      function normalizeInput(txt) {
        var s = String(txt == null ? '' : txt).replace(/\\s+/g, ' ').trim();
        if (!s) return '';
        var upper = s.toUpperCase();
        if (CFG.extra) {
          if (Object.prototype.hasOwnProperty.call(CFG.extra, upper)) return CFG.extra[upper];
          if (Object.prototype.hasOwnProperty.call(CFG.extra, s)) return CFG.extra[s];
        }
        if (upper === 'CHALLENGE PASSED' || upper === 'VICTORY') return CFG.defeat || s;
        if (upper === 'EXIT SIGNAL FOUND' || upper === 'BOSS DEFEATED' || upper === 'SYSTEM OFFLINE') return CFG.defeat || s;
        if (upper === 'PUNISHMENT!') return 'Entropy exacts its toll in blinding weight.';
        return s;
      }

      function isPaused() {
        try {
          return Boolean(window.game && window.game.active === true && window.game.paused === true);
        } catch (_) {
          return false;
        }
      }

      function isCombatLive() {
        try {
          var g = window.game;
          if (g) {
            if (g.active !== true || g.paused === true) return false;
            if (g.launchOpen || g.armoryOpen || g.levelUpOpen || g.victoryOpen || g.defeatOpen || g.bossPrologueActive) return false;
            return true;
          }
          return !window.WPBossLoading || window.WPBossLoading.ready !== false;
        } catch (_) {
          return false;
        }
      }

      function prefersReducedMotion() {
        try {
          return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (_) {
          return false;
        }
      }

      function triggerSpeakRoarAndJiggle(text, seq) {
        var nowSec = ((window.performance && typeof performance.now === 'function') ? performance.now() : Date.now()) / 1000;
        if (nowSec - lastSpeakAt < 0.42) return;
        lastSpeakAt = nowSec;
        try {
          window.dispatchEvent(new CustomEvent('wp-boss-speak', {
            detail: { slug: CFG.slug, text: text, seq: seq }
          }));
        } catch (_) {}
        if (prefersReducedMotion()) return;
        try {
          var bosses = document.querySelectorAll('[data-ws-mimic-boss="true"]');
          for (var i = 0; i < bosses.length; i++) {
            var bEl = bosses[i];
            if (bEl && typeof bEl.animate === 'function') {
              bEl.animate([
                { scale: '1 1', translate: '0px 0px' },
                { scale: '1.06 0.94', translate: '-6px 3px' },
                { scale: '0.95 1.05', translate: '6px -4px' },
                { scale: '1.03 0.98', translate: '-3px 2px' },
                { scale: '1 1', translate: '0px 0px' }
              ], { duration: 460, easing: 'ease-out' });
            }
          }
        } catch (_) {}
        try {
          if (document.body && typeof document.body.animate === 'function') {
            document.body.animate([
              { translate: '0px 0px' },
              { translate: '4px -3px' },
              { translate: '-4px 3px' },
              { translate: '2px -2px' },
              { translate: '0px 0px' }
            ], { duration: 380, easing: 'ease-out' });
          }
        } catch (_) {}
      }

      function ensureLoop() {
        if (rafId) return;
        lastStamp = (window.performance && typeof performance.now === 'function') ? performance.now() : Date.now();
        rafId = requestAnimationFrame(step);
      }

      function startTyping(text) {
        var target = normalizeInput(text);
        if (!el || !target) return;
        if (target === currentFull && (typingActive || shownLen >= target.length)) return;

        currentFull = target;
        shownLen = 0;
        charAcc = 0;
        holdElapsed = 0;
        typingActive = true;
        el.dataset.fullText = target;
        el.dataset.typing = '1';
        el.style.opacity = '1';
        writeRaw(el, '');
        if (isCombatLive()) {
          pendingLiveSpeak = false;
          triggerSpeakRoarAndJiggle(target, speakSeq++);
        } else {
          pendingLiveSpeak = true;
        }
        ensureLoop();
      }

      function step(now) {
        rafId = requestAnimationFrame(step);
        if (!el || !el.isConnected) {
          bind();
          if (!el) return;
        }
        var stamp = typeof now === 'number' ? now : Date.now();
        var dt = Math.max(0, Math.min(0.1, (stamp - lastStamp) / 1000));
        lastStamp = stamp;
        if (isPaused()) return;

        if (pendingLiveSpeak && currentFull && isCombatLive()) {
          pendingLiveSpeak = false;
          triggerSpeakRoarAndJiggle(currentFull, speakSeq++);
        }

        if (CFG.autoCycleSec > 0 && CFG.phases && CFG.phases.length > 0) {
          autoCycleAcc += dt;
          if (autoCycleAcc >= CFG.autoCycleSec) {
            autoCycleAcc = 0;
            startTyping(CFG.phases[autoCycleIdx % CFG.phases.length]);
            autoCycleIdx++;
          }
        }

        if (!currentFull) return;

        if (typingActive) {
          charAcc += dt * CHARS_PER_SEC;
          var nextLen = Math.min(currentFull.length, Math.floor(charAcc));
          if (nextLen !== shownLen) {
            shownLen = nextLen;
            writeRaw(el, currentFull.slice(0, shownLen));
          }
          if (shownLen >= currentFull.length) {
            typingActive = false;
            holdElapsed = 0;
            el.dataset.typing = '0';
          }
        } else if (holdElapsed < HOLD_SEC + 1.2) {
          holdElapsed += dt;
          if (holdElapsed >= HOLD_SEC && el.style.opacity !== String(DIM_OPACITY)) {
            el.style.opacity = String(DIM_OPACITY);
          }
        }
      }

      function bind() {
        var node = document.getElementById('narrative');
        if (!node) return;
        el = node;
        if (!node.__wpStoryBound) {
          node.__wpStoryBound = true;
          var desc = getRawSetter();
          var readFull = function () { return currentFull; };
          var intercept = function (val) {
            if (writingInternal) {
              if (desc.textContent && desc.textContent.set) desc.textContent.set.call(node, val);
              return;
            }
            startTyping(val);
          };
          try {
            Object.defineProperty(node, 'innerText', {
              configurable: true,
              enumerable: true,
              get: readFull,
              set: intercept,
            });
          } catch (_) {}
          try {
            Object.defineProperty(node, 'textContent', {
              configurable: true,
              enumerable: true,
              get: readFull,
              set: intercept,
            });
          } catch (_) {}
        }
        var seed = (node.dataset && node.dataset.fullText) || (getRawSetter().textContent && getRawSetter().textContent.get.call(node)) || CFG.intro || '';
        if (seed && !currentFull) {
          startTyping(seed);
        } else {
          ensureLoop();
        }
      }

      window.addEventListener('purgatory-boss-reset', function () {
        currentFull = '';
        shownLen = 0;
        typingActive = false;
        autoCycleAcc = 0;
        autoCycleIdx = 0;
        if (CFG.intro) startTyping(CFG.intro);
      });

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind, { once: true });
      } else {
        bind();
      }

      window.WPBossStory = {
        config: CFG,
        say: startTyping,
        getCurrentLine: function () { return currentFull; },
        isTyping: function () { return typingActive; },
        getPhaseLine: function (phaseIndex) {
          var idx = Math.max(0, Math.min(CFG.phases.length - 1, phaseIndex));
          return CFG.phases[idx];
        },
        reset: function () {
          currentFull = '';
          shownLen = 0;
          typingActive = false;
          if (CFG.intro) startTyping(CFG.intro);
        },
        bind: bind,
      };
    })();
  </script>
  <!-- ==== /BOSS STORY ==== -->
</head>
<body data-ws-mimic-boss="true">
  <div id="loading-screen">
    <div id="loading-sigil" aria-hidden="true">${isPhoenix ? '☀' : isKraken ? '◈' : isHydra ? '❖' : '✦'}</div>
    <div id="loading-title">${escapedTitle}</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status">FORGING ${creature.toUpperCase()} SPRITE BANKS...</div>
  </div>

  <div id="boss-plate">
    <div class="plate-title">${escapedTitle}</div>
    <div class="plate-sub">${escapedSubtitle} · ${escapedTextSet}</div>
  </div>

  <aside id="pattern-readout">
    <p class="ro-label">${isPhoenix ? 'PYRE' : isKraken ? 'LEYLINE' : 'STANCE'}</p>
    <p class="ro-val" id="move-readout">${isPhoenix ? 'BLAZING' : isKraken ? 'GYRE' : isHydra ? 'COILED' : 'SOARING'}</p>
    <p class="ro-label">PATTERN</p>
    <p class="ro-val" id="attack-readout">IDLE</p>
  </aside>

  <canvas id="arena-fx"></canvas>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <div class="overlay"></div>
  <div id="flash-veil"></div>

  <div id="narrative-container">
    <div id="narrative">${escapedIntro}</div>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg"><div id="progress-bar-fill"></div></div>
  </div>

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

  <!-- 5. Main Boss Encounter Engine (2x Mobile-Adaptive + Frame-Rigged Kraken Whiplash) -->
  <script>
    (function () {
      const BOSS_DATA = JSON.parse(document.getElementById('griffin-boss-data').textContent);
      const CREATURE = BOSS_DATA.meta.creature || 'griffin';
      const IS_PHOENIX = CREATURE === 'phoenix';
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

      // 2x canonical baking surface (BAKE_DPR = 1 keeps GPU/CPU lean while doubling boss size)
      const BASE_W = 1040;
      const BASE_H = 720;
      const BAKE_DPR = 1;
      const SRC_COLS = BOSS_DATA.meta.srcCols || BOSS_DATA.meta.refCols || 120;
      const SRC_ROWS = BOSS_DATA.meta.srcRows || BOSS_DATA.meta.refRows || 68;
      const MONO_STACK = '"JetBrains Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace';

      canvas.width = Math.round(BASE_W * BAKE_DPR);
      canvas.height = Math.round(BASE_H * BAKE_DPR);

      let vw = Math.max(320, window.innerWidth || 1280);
      let vh = Math.max(240, window.innerHeight || 720);

      const layout = {
        vw,
        vh,
        isPortraitMobile: false,
        isLandscapeMobile: false,
        displayScale: 1,
        dispW: BASE_W,
        dispH: BASE_H,
        arenaScale: 1,
        safePadX: 72,
        safeTopY: 110,
        safeBottomY: 620,
        homeY: 260,
        patrolX: 200,
        patrolY: 48
      };

      function computeArenaLayout() {
        vw = Math.max(320, window.innerWidth || 1280);
        vh = Math.max(240, window.innerHeight || 720);
        fxCanvas.width = vw;
        fxCanvas.height = vh;

        const isLandscapeMobile = vh <= 500 && vw > vh;
        const isPortraitMobile = vw <= 700 && vh >= vw;

        const widthRatio = isPortraitMobile ? 0.96 : isLandscapeMobile ? 0.60 : 0.80;
        const heightRatio = isPortraitMobile ? 0.54 : isLandscapeMobile ? 0.78 : 0.82;
        const maxW = Math.min(BASE_W, vw * widthRatio);
        const maxH = Math.min(BASE_H, vh * heightRatio);
        const displayScale = Math.max(0.28, Math.min(1.0, maxW / BASE_W, maxH / BASE_H));

        const dispW = Math.round(BASE_W * displayScale);
        const dispH = Math.round(BASE_H * displayScale);
        canvas.style.width = dispW + 'px';
        canvas.style.height = dispH + 'px';

        const arenaScale = Math.max(
          0.44,
          Math.min(1.12, Math.min(vw / 1180, vh / 700))
        );

        const safePadX = Math.max(28, Math.min(160, Math.round(vw * (isPortraitMobile ? 0.08 : 0.11))));
        const safeTopY = isLandscapeMobile ? 64 : isPortraitMobile ? 96 : 112;
        const safeBottomY = Math.max(safeTopY + 120, vh - (isLandscapeMobile ? 62 : isPortraitMobile ? 102 : 108));

        const homeFracY = isLandscapeMobile
          ? (IS_KRAKEN ? 0.44 : 0.47)
          : isPortraitMobile
            ? (IS_KRAKEN ? 0.34 : 0.36)
            : (IS_KRAKEN ? 0.38 : IS_HYDRA ? 0.43 : 0.40);

        const minBossY = safeTopY + dispH * 0.32;
        const maxBossY = Math.max(minBossY, vh * (isPortraitMobile ? 0.46 : 0.56));
        const homeY = Math.max(minBossY, Math.min(maxBossY, vh * homeFracY));

        const maxShiftX = Math.max(16, (vw - dispW * 0.72) * 0.42);
        const patrolX = Math.min(maxShiftX, vw * (isPortraitMobile ? 0.14 : isLandscapeMobile ? 0.16 : 0.18));
        const patrolY = Math.max(12, Math.min(48, vh * (isLandscapeMobile ? 0.06 : 0.055)));

        layout.vw = vw;
        layout.vh = vh;
        layout.isPortraitMobile = isPortraitMobile;
        layout.isLandscapeMobile = isLandscapeMobile;
        layout.displayScale = displayScale;
        layout.dispW = dispW;
        layout.dispH = dispH;
        layout.arenaScale = arenaScale;
        layout.safePadX = safePadX;
        layout.safeTopY = safeTopY;
        layout.safeBottomY = safeBottomY;
        layout.homeY = homeY;
        layout.patrolX = patrolX;
        layout.patrolY = patrolY;

        if (typeof boss !== 'undefined') {
          boss.x = Math.max(safePadX, Math.min(vw - safePadX, boss.x));
          boss.y = Math.max(minBossY, Math.min(safeBottomY, boss.y));
        }
      }

      const BANK_NAMES = Object.keys(BOSS_DATA.banks);
      const bakedBanks = {};
      for (let i = 0; i < BANK_NAMES.length; i++) bakedBanks[BANK_NAMES[i]] = [];
      const projectileCache = [];
      const fireEmojiCache = [];
      const venomEmojiCache = [];

      function computeFrameGeom(encodedFrame) {
        const pad = 16;
        const availW = BASE_W - pad * 2;
        const availH = BASE_H - pad * 2;
        const wRatio = BOSS_DATA.meta.monoWidthRatio || 0.62;
        const hRatio = BOSS_DATA.meta.monoLineHeightRatio || 1.05;

        const refCols = BOSS_DATA.meta.refCols || 162;
        const refRows = BOSS_DATA.meta.refRows || 74;
        const fontByW = availW / (refCols * wRatio);
        const fontByH = availH / (refRows * hRatio);
        const fontSize = Math.max(3.6, Math.min(fontByW, fontByH));
        const charW = fontSize * wRatio;
        const lineH = fontSize * hRatio;

        const totalW = encodedFrame.w * charW;
        const totalH = encodedFrame.h * lineH;
        const originX = (BASE_W - totalW) * 0.5;
        const originY = (BASE_H - totalH) * 0.5;

        return {
          fontSize,
          charW,
          lineH,
          originX,
          originY,
          w: encodedFrame.w,
          h: encodedFrame.h
        };
      }

      function renderEncodedToCanvas(encodedFrame, geom, cellFilter) {
        const off = document.createElement('canvas');
        off.width = Math.round(BASE_W * BAKE_DPR);
        off.height = Math.round(BASE_H * BAKE_DPR);
        const octx = off.getContext('2d');
        octx.scale(BAKE_DPR, BAKE_DPR);

        octx.font = '700 ' + geom.fontSize.toFixed(2) + 'px ' + MONO_STACK;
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
            const y = geom.originY + rowIdx * geom.lineH;
            for (let si = 0; si < spans.length; si++) {
              const span = spans[si];
              const startCol = span[0];
              const chars = Array.from(span[1]);
              const codes = span[2];
              for (let ci = 0; ci < chars.length; ci++) {
                if (codes[ci] !== codeChar) continue;
                const colIdx = startCol + ci;
                if (cellFilter && !cellFilter(rowIdx, colIdx)) continue;
                octx.fillText(chars[ci], geom.originX + colIdx * geom.charW, y);
              }
            }
          }
        }
        return off;
      }

      function bakeSingleFrame(encodedFrame) {
        const geom = computeFrameGeom(encodedFrame);
        const off = renderEncodedToCanvas(encodedFrame, geom, null);
        return {
          canvas: off,
          encoded: encodedFrame,
          geom,
          bodyCanvas: null,
          partCanvases: null,
          durationScale: encodedFrame.d || 1,
          phaseCode: encodedFrame.p || 0
        };
      }

      /** Exact same anatomical partition as krakenRig.ts so static frame tentacles detach cleanly */
      function classifyKrakenPartAt(r, c) {
        if (r >= 57) return 'waveBase';
        if (r <= 33 && c >= 22 && c <= 94) return 'mantle';
        if (c <= 41 && r <= 56) {
          if (r >= 45 && c >= 28) return 'tentacleL2';
          return 'tentacleL1';
        }
        if (c >= 76 && r <= 56) {
          if (r >= 45 && c <= 90) return 'tentacleR2';
          return 'tentacleR1';
        }
        if (r >= 45 && c >= 28 && c <= 54) return 'tentacleL2';
        if (r >= 45 && c >= 64 && c <= 90) return 'tentacleR2';
        return 'maw';
      }

      const KRAKEN_TENTACLE_IDS = ['tentacleL1', 'tentacleL2', 'tentacleR1', 'tentacleR2'];

      /** Lazily split a Kraken frame into body + 4 frame-tentacle layers in ONE single pass */
      function ensureKrakenSplit(entry) {
        if (!IS_KRAKEN || !entry || entry.bodyCanvas) return;
        const padC = (entry.encoded.w - SRC_COLS) * 0.5;
        const padR = (entry.encoded.h - SRC_ROWS) * 0.5;
        const geom = entry.geom;
        const inks = BOSS_DATA.meta.inks;
        const wPx = Math.round(BASE_W * BAKE_DPR);
        const hPx = Math.round(BASE_H * BAKE_DPR);

        function makeLayer() {
          const off = document.createElement('canvas');
          off.width = wPx;
          off.height = hPx;
          const octx = off.getContext('2d');
          octx.scale(BAKE_DPR, BAKE_DPR);
          octx.font = '700 ' + geom.fontSize.toFixed(2) + 'px ' + MONO_STACK;
          octx.textBaseline = 'top';
          octx.textAlign = 'left';
          return { canvas: off, ctx: octx };
        }

        const bodyLayer = makeLayer();
        const partLayers = {};
        for (let i = 0; i < KRAKEN_TENTACLE_IDS.length; i++) {
          partLayers[KRAKEN_TENTACLE_IDS[i]] = makeLayer();
        }

        for (let styleIdx = 0; styleIdx < 6; styleIdx++) {
          const codeChar = String(styleIdx);
          const color = inks[styleIdx] || inks[3];
          bodyLayer.ctx.fillStyle = color;
          for (let i = 0; i < KRAKEN_TENTACLE_IDS.length; i++) {
            partLayers[KRAKEN_TENTACLE_IDS[i]].ctx.fillStyle = color;
          }
          for (let ri = 0; ri < entry.encoded.r.length; ri++) {
            const rowEntry = entry.encoded.r[ri];
            const rowIdx = rowEntry[0];
            const spans = rowEntry[1];
            const y = geom.originY + rowIdx * geom.lineH;
            for (let si = 0; si < spans.length; si++) {
              const span = spans[si];
              const startCol = span[0];
              const chars = Array.from(span[1]);
              const codes = span[2];
              for (let ci = 0; ci < chars.length; ci++) {
                if (codes[ci] !== codeChar) continue;
                const colIdx = startCol + ci;
                const part = classifyKrakenPartAt(rowIdx - padR, colIdx - padC);
                const targetCtx = partLayers[part] ? partLayers[part].ctx : bodyLayer.ctx;
                targetCtx.fillText(chars[ci], geom.originX + colIdx * geom.charW, y);
              }
            }
          }
        }

        entry.bodyCanvas = bodyLayer.canvas;
        entry.partCanvases = {};
        for (let i = 0; i < KRAKEN_TENTACLE_IDS.length; i++) {
          const id = KRAKEN_TENTACLE_IDS[i];
          entry.partCanvases[id] = partLayers[id].canvas;
        }
      }

      function buildProjectileGlyphCache() {
        const glyphs = IS_PHOENIX
          ? ['☀', '✦', '✹', '※', '❖', '✧', '⚡', '◈']
          : IS_KRAKEN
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

        // Pre-render clean Ember Sentinel-style billowing 🔥 emoji icon for Solar Phoenix flamethrower
        const fCan = document.createElement('canvas');
        fCan.width = 128;
        fCan.height = 128;
        const fCtx = fCan.getContext('2d');
        fCtx.font = '96px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        fCtx.textAlign = 'center';
        fCtx.textBaseline = 'middle';
        fCtx.fillText('🔥', 64, 68);
        fireEmojiCache.push(fCan.toDataURL('image/png'));

        // Pre-render glowing jade toxic venom glob sprites for Venom Hydra's 3-head venom streams
        const venomGlyphs = ['☣', '◈', '✦'];
        for (let v = 0; v < venomGlyphs.length; v++) {
          const vCan = document.createElement('canvas');
          vCan.width = 112;
          vCan.height = 112;
          const vCtx = vCan.getContext('2d');
          const vGrad = vCtx.createRadialGradient(56, 56, 6, 56, 56, 48);
          vGrad.addColorStop(0, '#E8FFE4');
          vGrad.addColorStop(0.32, '#5BFF8A');
          vGrad.addColorStop(0.7, 'rgba(18, 176, 92, 0.78)');
          vGrad.addColorStop(1, 'rgba(6, 64, 34, 0)');
          vCtx.fillStyle = vGrad;
          vCtx.beginPath();
          vCtx.arc(56, 56, 48, 0, Math.PI * 2);
          vCtx.fill();
          vCtx.font = '700 44px ' + MONO_STACK;
          vCtx.textAlign = 'center';
          vCtx.textBaseline = 'middle';
          vCtx.fillStyle = '#E8FFE4';
          vCtx.fillText(venomGlyphs[v], 56, 58);
          venomEmojiCache.push(vCan.toDataURL('image/png'));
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
          const sliceEnd = Math.min(total, cursor + 6);
          while (cursor < sliceEnd) {
            const job = queue[cursor++];
            bakedBanks[job.name].push(bakeSingleFrame(job.encoded));
          }
          window.WPBossLoading.setProgress(cursor / total);
          window.WPBossLoading.setStatus('BAKING VISUALS ' + cursor + ' / ' + total);
          if (cursor < total) {
            requestAnimationFrame(batch);
          } else {
            onDone();
          }
        }
        requestAnimationFrame(batch);
      }

      function clamp01(v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
      }

      const ICON_SPEED_SCALE = 0.8;
      const ATTACK_COOLDOWN_SCALE = 1.2;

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
          frames: Math.max(18, Math.min(86, Math.round(dist / spd)))
        };
      }

      const projectiles = [];
      const telegraphs = [];
      const hunters = [];
      const pendingStrikes = [];
      const activeBolts = [];

      function scaledLaneW(baseW) {
        return Math.max(26, Math.round(baseW * Math.max(0.56, layout.arenaScale)));
      }

      function scaledProjSize(baseSize) {
        return Math.max(18, Math.round(baseSize * Math.max(0.58, layout.arenaScale)));
      }

      function scaledRadius(baseR) {
        return Math.max(68, Math.min(Math.min(vw, vh) * 0.40, Math.round(baseR * Math.max(0.58, layout.arenaScale))));
      }

      function spawnLaneTelegraph(x1, y1, x2, y2, speed, laneW, onComplete, extra) {
        const w = scaledLaneW(laneW || 56);
        const k = laneKinematics(x1, y1, x2, y2, speed);
        const el = document.createElement('div');
        el.className = 'telegraph lane';
        el.style.left = (k.x1 - w * 0.5) + 'px';
        el.style.top = k.y1 + 'px';
        el.style.width = w + 'px';
        el.style.height = k.dist + 'px';
        const angleDeg = (Math.atan2(k.dy, k.dx) * 180) / Math.PI - 90;
        el.style.transform = 'rotate(' + angleDeg.toFixed(2) + 'deg)';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);

        const marks = document.createElement('div');
        marks.className = 'telegraph-marks';
        const nMarks = Math.max(3, Math.floor(k.dist / Math.max(44, 64 * layout.arenaScale)));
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
        const w = scaledLaneW(laneW || 58);
        const k = laneKinematics(x1, y1, x2, y2, 1);
        const el = document.createElement('div');
        el.className = 'telegraph instant';
        el.style.left = (k.x1 - w * 0.5) + 'px';
        el.style.top = k.y1 + 'px';
        el.style.width = w + 'px';
        el.style.height = k.dist + 'px';
        const angleDeg = (Math.atan2(k.dy, k.dx) * 180) / Math.PI - 90;
        el.style.transform = 'rotate(' + angleDeg.toFixed(2) + 'deg)';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);

        const marks = document.createElement('div');
        marks.className = 'telegraph-marks';
        const nMarks = Math.max(3, Math.floor(k.dist / Math.max(40, 54 * layout.arenaScale)));
        for (let i = 0; i < nMarks; i++) {
          const s = document.createElement('div');
          s.textContent = '▼';
          marks.appendChild(s);
        }
        el.appendChild(marks);
        document.body.appendChild(el);

        const life = Math.max(18, durationFrames || 30);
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
        const r = scaledRadius(radius);
        const clampedX = Math.max(r * 0.65, Math.min(vw - r * 0.65, cx));
        const clampedY = Math.max(layout.safeTopY + r * 0.35, Math.min(layout.safeBottomY - r * 0.25, cy));
        const el = document.createElement('div');
        el.className = 'telegraph circle';
        const d = r * 2;
        el.style.width = d + 'px';
        el.style.height = d + 'px';
        el.style.left = clampedX + 'px';
        el.style.top = clampedY + 'px';

        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);

        const life = Math.max(18, durationFrames || 38);
        const obj = {
          el, fill, kind: 'circle',
          maxLife: life,
          life,
          cx: clampedX,
          cy: clampedY,
          radius: r,
          onComplete: onComplete || null,
          extra: extra || null
        };
        telegraphs.push(obj);
        return obj;
      }

      // ============================================================
      // ARENA RUNTIME STATE + POINTER / TOUCH / HOST PLAYER TRACKING
      // ============================================================
      const TOTAL_DURATION = BOSS_DATA.meta.totalDuration || 480;
      const PHASES = Array.isArray(BOSS_DATA.meta.phases) && BOSS_DATA.meta.phases.length > 0
        ? BOSS_DATA.meta.phases
        : [{ time: 0, pattern: BOSS_DATA.meta.attackOrder[0], cooldown: 2.5, burst: 12, speed: 1.5, sMin: 0.24, sMax: 0.42, text: '' }];
      const HUNTER_COUNT = IS_KRAKEN ? 8 : 10;

      const boss = {
        x: vw * 0.5,
        y: vh * 0.38,
        facing: 1,
        tilt: 0,
        scale: 1,
        bank: 'idle',
        frameIdx: 0,
        frameTimer: 0,
        state: 'IDLE',
        stateTimer: 0,
        attackCooldown: Math.round(74 * ATTACK_COOLDOWN_SCALE),
        attackIndex: 0,
        actionPayload: null,
        shakeTime: 0,
        shakeAmp: 0,
        flashAmount: 0,
        flashX: 50,
        flashY: 50,
        halted: false,
        moveMode: 'gyre'
      };

      computeArenaLayout();
      window.addEventListener('resize', computeArenaLayout);

      let mouseX = vw * 0.5;
      let mouseY = Math.min(layout.safeBottomY, vh * 0.74);

      function setPlayerPointer(x, y) {
        if (typeof x === 'number' && !isNaN(x)) mouseX = Math.max(12, Math.min(vw - 12, x));
        if (typeof y === 'number' && !isNaN(y)) mouseY = Math.max(12, Math.min(vh - 12, y));
      }

      /** Exact Ember Sentinel player position resolver (host game player first, pointer fallback) */
      function getPlayerPos() {
        const g = window.game;
        if (
          g &&
          g.active &&
          g.player &&
          Number.isFinite(g.player.x) &&
          Number.isFinite(g.player.y)
        ) {
          return { x: g.player.x, y: g.player.y };
        }
        return { x: mouseX, y: mouseY };
      }

      window.addEventListener('pointermove', (e) => setPlayerPointer(e.clientX, e.clientY), { passive: true });
      window.addEventListener('pointerdown', (e) => setPlayerPointer(e.clientX, e.clientY), { passive: true });
      window.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) setPlayerPointer(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      window.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches[0]) setPlayerPointer(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });

      let encounterTime = 0;
      let attackClock = 0;
      let standaloneGraceTime = 0;
      let prePhaseActive = true;
      let timelineStarted = false;
      let currentPhase = null;
      let currentBurstSize = 14;
      let currentSpeed = 1.6;
      let currentScaleMin = 0.24;
      let currentScaleMax = 0.42;
      let nextAttackTime = 1.4;
      let lastPhaseIdx = -1;
      let lastGameActive = false;
      let rafId = null;

      function startTimedPhases(reason) {
        if (!prePhaseActive) return;
        prePhaseActive = false;
        timelineStarted = true;
        currentPhase = null;
        nextAttackTime = encounterTime + 1.1;
        // Fade orbiting pre-phase hunters smoothly out, matching Ember Sentinel
        for (let i = hunters.length - 1; i >= 0; i--) {
          const el = hunters[i].el;
          if (el) {
            el.style.transition = 'opacity 0.4s';
            el.style.opacity = '0';
            setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 450);
          }
          hunters.splice(i, 1);
        }
      }

      // Ambient particles (bubbles / mire spores / spire embers)
      const particles = [];
      for (let i = 0; i < 34; i++) {
        particles.push({
          x: Math.random() * vw,
          y: Math.random() * vh,
          r: 1.5 + Math.random() * 3.2,
          vy: -(0.35 + Math.random() * 0.9),
          phase: Math.random() * Math.PI * 2
        });
      }

      /** Map normalized offset within the boss's rendered box (-0.5..0.5) to live screen coordinates */
      function originAt(nx, ny) {
        const f = IS_KRAKEN ? 1 : boss.facing;
        const lx = nx * layout.dispW * boss.scale * f;
        const ly = ny * layout.dispH * boss.scale;
        const cos = Math.cos(boss.tilt);
        const sin = Math.sin(boss.tilt);
        return {
          x: boss.x + lx * cos - ly * sin,
          y: boss.y + lx * sin + ly * cos
        };
      }

      function currentFrameEntry() {
        const bank = bakedBanks[boss.bank] || bakedBanks.idle;
        if (!bank || !bank.length) return null;
        return bank[Math.min(boss.frameIdx, bank.length - 1)];
      }

      /** Map a canonical source grid coordinate (c, r) on the Kraken frame to live screen pixels */
      function canonToScreen(c, r) {
        const entry = currentFrameEntry();
        const g = entry ? entry.geom : {
          originX: 16,
          originY: 16,
          charW: (BASE_W - 32) / SRC_COLS,
          lineH: (BASE_H - 32) / SRC_ROWS,
          w: SRC_COLS,
          h: SRC_ROWS
        };
        const padC = (g.w - SRC_COLS) * 0.5;
        const padR = (g.h - SRC_ROWS) * 0.5;
        const f = IS_KRAKEN ? 1 : boss.facing;
        const lx = (g.originX + (c + padC) * g.charW - BASE_W * 0.5) * layout.displayScale * boss.scale * f;
        const ly = (g.originY + (r + padR) * g.lineH - BASE_H * 0.5) * layout.displayScale * boss.scale;
        const cos = Math.cos(boss.tilt);
        const sin = Math.sin(boss.tilt);
        return {
          x: boss.x + lx * cos - ly * sin,
          y: boss.y + lx * sin + ly * cos
        };
      }

      // ============================================================
      // KRAKEN ACTUAL FRAME-RIGGED TENTACLES (NO EXTRA ATTACHED TENTACLES)
      // Uses ONLY the 4 real tentacles extracted from kraken.txt itself.
      // Idle -> drawn unmodified inside the Kraken frame.
      // Whiplash -> detaches real limb from its frame slot & whips to player position!
      // ============================================================
      const frameTentacles = [];

      function initFrameTentacles() {
        frameTentacles.length = 0;
        if (!IS_KRAKEN) return;
        const ribbons = BOSS_DATA.meta.krakenRibbons || [];
        for (let i = 0; i < ribbons.length; i++) {
          const r = ribbons[i];
          frameTentacles.push({
            id: r.id,
            side: r.side || (r.id.indexOf('L') !== -1 ? -1 : 1),
            ribbon: r,
            mode: 'idle', // 'idle' | 'windup' | 'strike' | 'hold' | 'retract'
            animT: 0,
            curl: 0,
            whipT: 0,
            hold: 0,
            targetX: vw * 0.5,
            targetY: vh * 0.72,
            sweepStartX: 0,
            sweepStartY: 0,
            isSweep: false,
            path: null
          });
        }
      }

      function resetFrameTentacles() {
        for (let i = 0; i < frameTentacles.length; i++) {
          const t = frameTentacles[i];
          t.mode = 'idle';
          t.animT = 0;
          t.curl = 0;
          t.whipT = 0;
          t.hold = 0;
          t.isSweep = false;
          t.path = null;
        }
      }

      function anyDetachedTentacle() {
        if (!IS_KRAKEN) return false;
        for (let i = 0; i < frameTentacles.length; i++) {
          if (frameTentacles[i].mode !== 'idle') return true;
        }
        return false;
      }

      function pickIdleFrameTentacle(preferSide, preferOuter) {
        let best = null;
        let bestScore = -1e9;
        for (let i = 0; i < frameTentacles.length; i++) {
          const t = frameTentacles[i];
          if (t.mode !== 'idle') continue;
          let score = Math.random() * 0.35;
          if (preferSide && t.side === preferSide) score += 1.0;
          const isOuter = t.id === 'tentacleL1' || t.id === 'tentacleR1';
          if (preferOuter && isOuter) score += 0.5;
          if (score > bestScore) {
            bestScore = score;
            best = t;
          }
        }
        return best;
      }

      /** Detach one of Kraken's actual frame tentacles and whip it directly to (tx, ty) */
      function armFrameTentacleWhiplash(tent, tx, ty, speed, burst, laneW, instant) {
        if (!tent) return;
        const root = canonToScreen(tent.ribbon.rootC, tent.ribbon.rootR);
        const clampedTx = Math.max(24, Math.min(vw - 24, tx));
        const clampedTy = Math.max(layout.safeTopY * 0.65, Math.min(vh - 20, ty));
        const k = laneKinematics(root.x, root.y, clampedTx, clampedTy, speed);

        tent.mode = 'windup';
        tent.animT = 0;
        tent.curl = 0;
        tent.whipT = 0;
        tent.hold = 0;
        tent.isSweep = false;
        tent.targetX = clampedTx;
        tent.targetY = clampedTy;
        tent.path = k;

        const onDone = (tg) => {
          const liveRoot = canonToScreen(tent.ribbon.rootC, tent.ribbon.rootR);
          tent.mode = 'strike';
          tent.whipT = 0;
          tent.path = laneKinematics(liveRoot.x, liveRoot.y, clampedTx, clampedTy, speed);
          window.WPBossAudio.slash();
          addScreenShake(10 * layout.arenaScale, 12);
          setFlash(0.55, clampedTx, clampedTy);
          if (instant) {
            spawnPathBurst(tent.path, burst || 7, 28, 1);
          } else {
            spawnLaneVolley(tent.path, burst || 5, 32, 0, 8);
          }
        };

        if (instant) {
          spawnInstantWarning(root.x, root.y, clampedTx, clampedTy, laneW || 56, 28, onDone, { tentacle: tent });
        } else {
          spawnLaneTelegraph(root.x, root.y, clampedTx, clampedTy, speed, laneW || 58, onDone, { tentacle: tent });
        }
      }

      function updateFrameTentacles(step) {
        if (!IS_KRAKEN) return;
        for (let i = 0; i < frameTentacles.length; i++) {
          const t = frameTentacles[i];
          if (t.mode === 'windup') {
            t.animT += 0.045 * step;
            t.curl = Math.min(1, t.curl + 0.085 * step);
          } else if (t.mode === 'strike') {
            t.whipT += 0.145 * step;
            t.curl = Math.max(0, t.curl - 0.16 * step);
            if (t.whipT >= 1) {
              t.mode = 'hold';
              t.hold = 13;
            }
          } else if (t.mode === 'hold') {
            t.hold -= step;
            if (t.hold <= 0) {
              t.mode = 'retract';
              t.animT = 0;
            }
          } else if (t.mode === 'retract') {
            t.animT += 0.075 * step;
            if (t.animT >= 1) {
              t.mode = 'idle';
              t.animT = 0;
              t.curl = 0;
              t.whipT = 0;
              t.isSweep = false;
              t.path = null;
            }
          }
        }
      }

      /** Render ONLY currently detached frame tentacles using their actual sampled ASCII ribbons */
      function drawDetachedFrameTentacles() {
        if (!IS_KRAKEN) return;
        const inks = BOSS_DATA.meta.inks;
        const entry = currentFrameEntry();
        const glyphPx = Math.max(
          6.5,
          Math.min(14.5, (entry ? entry.geom.fontSize : 10.5) * layout.displayScale * boss.scale)
        );
        const perpStep = Math.max(4.4, glyphPx * 0.64);

        fxCtx.save();
        fxCtx.font = '700 ' + glyphPx.toFixed(1) + 'px ' + MONO_STACK;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';

        for (let i = 0; i < frameTentacles.length; i++) {
          const tent = frameTentacles[i];
          if (tent.mode === 'idle') continue;

          const ribbon = tent.ribbon;
          const restPts = [];
          for (let s = 0; s < ribbon.restSpine.length; s++) {
            const pair = ribbon.restSpine[s];
            restPts.push(canonToScreen(pair[0], pair[1]));
          }
          const rootPt = restPts[0] || canonToScreen(ribbon.rootC, ribbon.rootR);
          const restTip = restPts[restPts.length - 1] || rootPt;
          const restLen = Math.max(48, Math.hypot(restTip.x - rootPt.x, restTip.y - rootPt.y));

          // Compute exact target tip for this frame tentacle
          const tx = tent.targetX;
          const ty = tent.targetY;
          const dx = tx - rootPt.x;
          const dy = ty - rootPt.y;
          const dist = Math.max(40, Math.hypot(dx, dy));
          const ux = dx / dist;
          const uy = dy / dist;

          // Match sample density to the ACTUAL rendered length of this phase (prevents clumping in windup!)
          const extFrac = tent.mode === 'hold' ? 1 : clamp01(Math.pow(tent.whipT, 0.62));
          const activeLen =
            tent.mode === 'windup'
              ? restLen * (1 - 0.25 * tent.curl)
              : tent.mode === 'strike' || tent.mode === 'hold'
                ? Math.max(restLen, dist * extFrac)
                : dist + (restLen - dist) * clamp01(tent.animT);

          const sampleCount = Math.max(
            12,
            Math.min(44, Math.ceil(activeLen / Math.max(9.5, glyphPx * 1.15)))
          );
          const spine = [];

          for (let k = 0; k < sampleCount; k++) {
            const u = k / (sampleCount - 1);
            const restIdxF = u * (restPts.length - 1);
            const r0 = Math.floor(restIdxF);
            const r1 = Math.min(restPts.length - 1, r0 + 1);
            const rf = restIdxF - r0;
            const restX = restPts[r0].x + (restPts[r1].x - restPts[r0].x) * rf;
            const restY = restPts[r0].y + (restPts[r1].y - restPts[r0].y) * rf;

            if (tent.mode === 'windup') {
              // Real limb coils back like a spring behind its own root socket
              const coilAng = Math.atan2(uy, ux) + tent.side * (1.25 + u * 2.1 * tent.curl);
              const coilRad = restLen * u * (1 - 0.36 * tent.curl);
              const cx = rootPt.x + Math.cos(coilAng) * coilRad;
              const cy = rootPt.y + Math.sin(coilAng) * coilRad;
              const blend = clamp01(tent.curl);
              spine.push({
                x: restX + (cx - restX) * blend,
                y: restY + (cy - restY) * blend
              });
            } else if (tent.mode === 'strike' || tent.mode === 'hold') {
              // Whiplash snap straight from the Kraken's own socket to the player's position
              let tipX = tx;
              let tipY = ty;
              if (tent.isSweep) {
                const sw = clamp01(tent.mode === 'hold' ? 1 : tent.whipT);
                tipX = tent.sweepStartX + (tx - tent.sweepStartX) * sw;
                tipY = tent.sweepStartY + (ty - tent.sweepStartY) * sw;
              }
              const sdx = tipX - rootPt.x;
              const sdy = tipY - rootPt.y;
              const sDist = Math.max(40, Math.hypot(sdx, sdy));
              const sux = sdx / sDist;
              const suy = sdy / sDist;
              const spx = -suy;
              const spy = sux;
              const waveAmp = (tent.mode === 'hold' ? 9 : 32 * (1 - extFrac * 0.65)) * layout.arenaScale;
              const crack = Math.sin(u * Math.PI * 2.2 - tent.whipT * 10) * waveAmp * Math.sin(u * Math.PI) * tent.side;
              const reach = sDist * extFrac * u;
              spine.push({
                x: rootPt.x + sux * reach + spx * crack,
                y: rootPt.y + suy * reach + spy * crack
              });
            } else {
              // Retract smoothly back onto the exact static rest spine so re-docking is seamless
              const rt = clamp01(tent.animT);
              const ease = rt * rt * (3 - 2 * rt);
              const extX = rootPt.x + ux * dist * u;
              const extY = rootPt.y + uy * dist * u;
              spine.push({
                x: extX + (restX - extX) * ease,
                y: extY + (restY - extY) * ease
              });
            }
          }

          // Subtle tapered core under-ribbon so the extended ASCII limb reads clearly against dark arena
          const isHot = tent.mode === 'strike' || tent.mode === 'hold';
          fxCtx.beginPath();
          fxCtx.moveTo(spine[0].x, spine[0].y);
          for (let k = 1; k < spine.length; k++) fxCtx.lineTo(spine[k].x, spine[k].y);
          fxCtx.strokeStyle = isHot ? inks[4] : inks[1];
          fxCtx.globalAlpha = isHot ? 0.28 : 0.14;
          fxCtx.lineWidth = Math.max(8, glyphPx * 1.3);
          fxCtx.lineCap = 'round';
          fxCtx.lineJoin = 'round';
          fxCtx.stroke();

          // Stamp the Kraken's actual sampled ASCII ribbon glyphs along the flexing limb spine
          fxCtx.globalAlpha = 0.94;
          for (let k = 0; k < spine.length; k++) {
            const u = k / (spine.length - 1);
            const cur = spine[k];
            const prev = spine[Math.max(0, k - 1)];
            const next = spine[Math.min(spine.length - 1, k + 1)];
            const tdx = next.x - prev.x;
            const tdy = next.y - prev.y;
            const tLen = Math.hypot(tdx, tdy) || 1;
            const nx = -tdy / tLen;
            const ny = tdx / tLen;

            const sliceIdx = Math.min(ribbon.slices.length - 1, Math.floor(u * ribbon.slices.length));
            const cells = ribbon.slices[sliceIdx].cells;
            const taper = 1 - u * 0.28;

            for (let ci = 0; ci < cells.length; ci++) {
              const cell = cells[ci];
              const perp = cell[0] * perpStep * taper;
              const ch = cell[1];
              const baseStyle = cell[2];
              const colorIdx = isHot
                ? (u > 0.72 ? 5 : Math.min(4, baseStyle + 1))
                : baseStyle;
              fxCtx.fillStyle = inks[colorIdx] || inks[3];
              fxCtx.fillText(ch, cur.x + nx * perp, cur.y + ny * perp);
            }
          }

          // Tip whiplash spark at player contact point
          if (isHot) {
            const tip = spine[spine.length - 1];
            fxCtx.fillStyle = inks[5];
            fxCtx.fillText('✦', tip.x, tip.y);
          }
        }

        fxCtx.restore();
      }

      // ============================================================
      // SOLAR PHOENIX EMBER-SENTINEL FLAMETHROWER, CLAW CLEAVE & SUPERNOVA VFX
      // ============================================================
      const flameStream = {
        active: false,
        life: 0,
        maxLife: 112,
        aimAngle: 0,
        emitStep: -1,
        burstSize: 18,
        speed: 1.8,
        reach: 680
      };
      const phoenixSlash = {
        active: false,
        t: 0,
        stage: 'none', // 'none' | 'track' | 'lock' | 'cleave' | 'uncoil'
        locked: false,
        lockedAngle: 0,
        lockedCX: 0,
        lockedCY: 0,
        slicesSpawned: -1,
        targetX: 0,
        targetY: 0,
        targetBossX: 0,
        targetBossY: 0,
        facingDir: 1,
        totalSlices: 7,
        trails: []
      };
      const supernovaFx = {
        phase: 'none', // 'none' | 'collapse' | 'ember' | 'burst'
        timer: 0,
        cx: 0,
        cy: 0,
        rings: []
      };
      const flameEmbers = [];

      // ============================================================
      // VENOM HYDRA SERPENTINE FX (3-Head Venom Streams, Lunge Arcs & Tail Cleave)
      // ============================================================
      const hydraVenomDeluge = {
        active: false,
        life: 0,
        maxLife: 108,
        centerAim: Math.PI * 0.5,
        emitStep: -1,
        burstSize: 18,
        speed: 1.7
      };
      const hydraLungeArcs = [];
      const hydraTailSlash = {
        active: false,
        t: 0,
        slicesSpawned: -1,
        arcCX: 0,
        arcCY: 0,
        baseAngle: 0,
        totalSlices: 7,
        trails: []
      };

      function resetPhoenixFx() {
        flameStream.active = false;
        flameStream.life = 0;
        flameStream.emitStep = -1;
        phoenixSlash.active = false;
        phoenixSlash.t = 0;
        phoenixSlash.stage = 'none';
        phoenixSlash.locked = false;
        phoenixSlash.slicesSpawned = -1;
        phoenixSlash.trails.length = 0;
        supernovaFx.phase = 'none';
        supernovaFx.timer = 0;
        supernovaFx.rings.length = 0;
        flameEmbers.length = 0;
      }

      function resetHydraFx() {
        hydraVenomDeluge.active = false;
        hydraVenomDeluge.life = 0;
        hydraVenomDeluge.emitStep = -1;
        hydraLungeArcs.length = 0;
        hydraTailSlash.active = false;
        hydraTailSlash.t = 0;
        hydraTailSlash.slicesSpawned = -1;
        hydraTailSlash.trails.length = 0;
      }

      function computeFlameReach() {
        return Math.min(Math.hypot(vw, vh) * 0.78, 760 * Math.max(0.65, layout.arenaScale));
      }

      /** Map normalized frame coordinates (0..1 within current frame's baked grid) to live screen coords */
      function frameNormToScreen(fx, fy) {
        const entry = currentFrameEntry();
        const g = entry ? entry.geom : {
          originX: 16,
          originY: 16,
          charW: (BASE_W - 32) / SRC_COLS,
          lineH: (BASE_H - 32) / SRC_ROWS,
          w: SRC_COLS,
          h: SRC_ROWS
        };
        const f = IS_KRAKEN ? 1 : boss.facing;
        const lx = (g.originX + fx * g.w * g.charW - BASE_W * 0.5) * layout.displayScale * boss.scale * f;
        const ly = (g.originY + fy * g.h * g.lineH - BASE_H * 0.5) * layout.displayScale * boss.scale;
        const cos = Math.cos(boss.tilt);
        const sin = Math.sin(boss.tilt);
        return {
          x: boss.x + lx * cos - ly * sin,
          y: boss.y + lx * sin + ly * cos
        };
      }

      function phoenixBeakOrigin() {
        const byBank = BOSS_DATA.meta.phoenixBeakByBank;
        const arr = byBank && byBank[boss.bank];
        const pt = arr && arr[Math.min(boss.frameIdx, arr.length - 1)];
        const fx = pt ? pt[0] : (61 / SRC_COLS);
        const fy = pt ? pt[1] : (18 / SRC_ROWS);
        return frameNormToScreen(fx, fy);
      }

      /** Ember Sentinel-style billowing 🔥 flamethrower flame spawner calibrated to match ASCII jet reach */
      function spawnFireFlame(x, y, vx, vy, baseScale, rotDeg, maxLifeOverride, originX, originY) {
        if (boss.halted) return null;
        let activeFlames = 0;
        for (let i = 0; i < projectiles.length; i++) {
          if (projectiles[i].kind === 'flamethrower') activeFlames++;
        }
        if (activeFlames >= 88) return null;

        const img = document.createElement('img');
        img.src = fireEmojiCache[0] || projectileCache[0];
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.setAttribute('data-ws-debuff', 'burn');
        img.setAttribute('data-ws-emoji', '🔥');

        const scale = Math.max(0.26, Math.min(0.68, baseScale || 0.36));
        const size = Math.round(146 * scale * Math.max(0.62, layout.arenaScale));
        const maxLife = maxLifeOverride || (74 + Math.floor(Math.random() * 14));
        const initScale = 0.34;
        const rot = typeof rotDeg === 'number' ? rotDeg : Math.random() * 360;
        img.style.width = size + 'px';
        img.style.height = size + 'px';
        img.style.left = x.toFixed(1) + 'px';
        img.style.top = y.toFixed(1) + 'px';
        img.style.opacity = '1';
        img.style.transform = 'translate(-50%, -50%) rotate(' + rot.toFixed(1) + 'deg) scale(' + initScale + ')';
        document.body.appendChild(img);

        const data = {
          el: img,
          kind: 'flamethrower',
          x, y, vx, vy,
          originX: typeof originX === 'number' ? originX : x,
          originY: typeof originY === 'number' ? originY : y,
          rot,
          vRot: (Math.random() - 0.5) * 8,
          spin: 0,
          scale: initScale,
          targetScale: 1.48 + Math.random() * 0.50,
          fadeScale: 1.0,
          driftA: Math.random() * Math.PI * 2,
          life: 0,
          maxLife,
          size
        };
        projectiles.push(data);
        return data;
      }

      /** Hydra-tailored billowing jade venom stream droplet spawner */
      function spawnVenomFlame(x, y, vx, vy, baseScale, rotDeg) {
        if (boss.halted) return null;
        let activeVenom = 0;
        for (let i = 0; i < projectiles.length; i++) {
          if (projectiles[i].kind === 'venom_stream') activeVenom++;
        }
        if (activeVenom >= 66) return null;

        const img = document.createElement('img');
        img.src = venomEmojiCache[Math.floor(Math.random() * venomEmojiCache.length)] || projectileCache[0];
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        img.setAttribute('data-ws-debuff', 'poison');

        const scale = Math.max(0.24, Math.min(0.60, baseScale || 0.34));
        const size = Math.round(134 * scale * Math.max(0.62, layout.arenaScale));
        const maxLife = 48 + Math.floor(Math.random() * 18);
        const initScale = 0.34;
        const rot = typeof rotDeg === 'number' ? rotDeg : Math.random() * 360;
        img.style.width = size + 'px';
        img.style.height = size + 'px';
        img.style.left = x.toFixed(1) + 'px';
        img.style.top = y.toFixed(1) + 'px';
        img.style.opacity = '1';
        img.style.transform = 'translate(-50%, -50%) rotate(' + rot.toFixed(1) + 'deg) scale(' + initScale + ')';
        document.body.appendChild(img);

        const data = {
          el: img,
          kind: 'venom_stream',
          x, y, vx, vy,
          rot,
          vRot: (Math.random() - 0.5) * 7,
          spin: 0,
          scale: initScale,
          targetScale: 1.32 + Math.random() * 0.44,
          fadeScale: 1.0,
          driftA: Math.random() * Math.PI * 2,
          life: 0,
          maxLife,
          size
        };
        projectiles.push(data);
        return data;
      }

      /** Ember Sentinel-style curved 3-talon razor cleave slice (stamped in place with heavy friction) */
      function executeCurvedCleaveSlice(sliceIdx, totalSlices, arcCX, arcCY, centerAngle, debuffType, radiiBase) {
        const aStart = centerAngle - 0.64;
        const aEnd = centerAngle + 0.64;
        const frac = totalSlices > 1 ? sliceIdx / (totalSlices - 1) : 0.5;
        const ang = aStart + (aEnd - aStart) * frac;
        const arcThickness = Math.sin(frac * Math.PI);
        const scaleMult = 0.72 + arcThickness * 0.56;
        const sc = Math.max(0.62, layout.arenaScale);
        const radii = radiiBase || [136, 166, 196];
        for (let tIdx = 0; tIdx < radii.length; tIdx++) {
          const rad = radii[tIdx] * sc;
          const worldX = arcCX + Math.cos(ang) * rad;
          const worldY = arcCY + Math.sin(ang) * rad;
          const vx = Math.cos(ang) * 1.45 * ICON_SPEED_SCALE;
          const vy = Math.sin(ang) * 1.45 * ICON_SPEED_SCALE;
          const p = spawnSpecialMinion(
            worldX,
            worldY,
            vx,
            vy,
            'claw_slash',
            Math.round(38 * scaleMult),
            (sliceIdx + tIdx) % projectileCache.length,
            debuffType
          );
          if (p && p.el && debuffType === 'burn') {
            p.el.setAttribute('data-ws-emoji', '🔥');
          }
        }
      }

      /** Hydra independent twin-jaw serpentine snap burst (snaps outward & locks down via drag) */
      function spawnHydraSnapBurst(hx, hy, aimAng, count, spdMult) {
        const n = Math.max(6, count || 10);
        const half = Math.floor(n / 2);
        const sc = Math.max(0.62, layout.arenaScale) * ICON_SPEED_SCALE;
        const baseMag = (4.6 * (spdMult || 1.3)) * sc;
        for (let i = 0; i < n; i++) {
          const isUpper = i < half;
          const t = isUpper ? (i + 0.5) / Math.max(1, half) : (i - half + 0.5) / Math.max(1, n - half);
          const spread = (isUpper ? -1 : 1) * (0.14 + (1 - t) * 0.34);
          const a = aimAng + spread;
          const mag = baseMag * (0.75 + t * 0.65);
          const sx = hx + Math.cos(a) * (18 + t * 44 * sc);
          const sy = hy + Math.sin(a) * (18 + t * 44 * sc);
          spawnSpecialMinion(sx, sy, Math.cos(a) * mag, Math.sin(a) * mag, 'snap_burst', 32, i % projectileCache.length, 'poison');
        }
      }

      /** Hydra multiplying mire-pod eruption: erupts inside circle, and if generation === 0, splits into 2 child pods! */
      function spawnHydraMirePod(cx, cy, radius, durFrames, generation) {
        spawnCircleTelegraph(cx, cy, radius, durFrames, (tg) => {
          window.WPBossAudio.slam();
          addScreenShake((generation === 0 ? 15 : 10) * layout.arenaScale, generation === 0 ? 18 : 12);
          setFlash(generation === 0 ? 0.80 : 0.52, tg.cx, tg.cy);

          // Instantaneous toxic mire eruption strictly INSIDE the telegraph ring (like Ember Sentinel bite_zone)
          const centerP = spawnSpecialMinion(tg.cx, tg.cy, 0, 0, 'zone_burst', 42, 0, 'poison');
          if (centerP && centerP.el) centerP.el.src = venomEmojiCache[0] || centerP.el.src;
          const innerN = generation === 0 ? 5 : 4;
          const innerR = tg.radius * 0.36;
          for (let i = 0; i < innerN; i++) {
            const a = (Math.PI * 2 / innerN) * i + 0.35;
            spawnSpecialMinion(
              tg.cx + Math.cos(a) * innerR,
              tg.cy + Math.sin(a) * innerR,
              Math.cos(a) * 2.1 * ICON_SPEED_SCALE,
              Math.sin(a) * 2.1 * ICON_SPEED_SCALE,
              'zone_burst',
              34,
              (i + 1) % projectileCache.length,
              'poison'
            );
          }
          const outerN = generation === 0 ? 8 : 6;
          const outerR = tg.radius * 0.72;
          for (let i = 0; i < outerN; i++) {
            const a = (Math.PI * 2 / outerN) * i;
            spawnSpecialMinion(
              tg.cx + Math.cos(a) * outerR,
              tg.cy + Math.sin(a) * outerR,
              Math.cos(a) * 2.3 * ICON_SPEED_SCALE,
              Math.sin(a) * 2.3 * ICON_SPEED_SCALE,
              'zone_burst',
              30,
              i % projectileCache.length,
              'poison'
            );
          }

          // HYDRA SIGNATURE: "Sever one head, two sprout in its place!" -> Split into 2 regenerating child mire pods
          if (generation === 0 && !boss.halted) {
            const p = getPlayerPos();
            const towardPlayer = Math.atan2(p.y - tg.cy, p.x - tg.cx);
            const splitDist = Math.max(95, 165 * layout.arenaScale);
            for (let s = 0; s < 2; s++) {
              const offsetAng = towardPlayer + (s === 0 ? -0.78 : 0.78);
              const nx = tg.cx + Math.cos(offsetAng) * splitDist;
              const ny = tg.cy + Math.sin(offsetAng) * splitDist;
              hydraLungeArcs.push({
                x1: tg.cx, y1: tg.cy, x2: nx, y2: ny,
                life: 24, max: 24, color: '#7EFFA8', width: 4
              });
              pendingStrikes.push({
                delay: 8 + s * 6,
                fn: () => spawnHydraMirePod(nx, ny, Math.round(radius * 0.72), 34, 1)
              });
            }
          }
        });
      }

      function updateAndDrawPhoenixFx(step) {
        if (!IS_PHOENIX) return;
        const dt = window.wpDt || step / 60;

        // 1. Ember Sentinel-Style Tracking Billowing 🔥 Flamethrower Stream + Full-Reach ASCII Mouth Jet
        if (flameStream.active) {
          flameStream.life -= step;
          const prog = clamp01(1 - flameStream.life / Math.max(1, flameStream.maxLife));
          const p = getPlayerPos();
          const beak = phoenixBeakOrigin();
          const desiredAng = Math.atan2(p.y - beak.y, p.x - beak.x);
          let diff = desiredAng - flameStream.aimAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          flameStream.aimAngle += diff * (1 - Math.exp(-3.4 * dt));
          boss.facing = Math.cos(flameStream.aimAngle) >= 0 ? 1 : -1;
          const flameReach = computeFlameReach();
          flameStream.reach = flameReach;

          // Draw crisp live ASCII mouth flame jet from exact beak tip out to full flameReach
          const jetExtend = prog < 0.14 ? prog / 0.14 : (prog > 0.90 ? clamp01((1 - prog) / 0.10) : 1);
          const drawReach = flameReach * jetExtend;
          const ux = Math.cos(flameStream.aimAngle);
          const uy = Math.sin(flameStream.aimAngle);
          const nx = -uy;
          const ny = ux;

          fxCtx.save();
          // White-hot beak nozzle ignition glow
          const nozR = Math.max(20, 44 * layout.arenaScale) * (0.85 + 0.15 * Math.sin(attackClock * 0.6));
          const nGrad = fxCtx.createRadialGradient(beak.x, beak.y, 4, beak.x, beak.y, nozR);
          nGrad.addColorStop(0, 'rgba(255, 250, 220, 0.95)');
          nGrad.addColorStop(0.45, 'rgba(255, 140, 36, 0.62)');
          nGrad.addColorStop(1, 'rgba(255, 50, 12, 0)');
          fxCtx.fillStyle = nGrad;
          fxCtx.beginPath();
          fxCtx.arc(beak.x, beak.y, nozR, 0, Math.PI * 2);
          fxCtx.fill();

          if (drawReach > 24) {
            const jetFont = Math.round(Math.max(12, 16 * layout.arenaScale));
            fxCtx.font = '700 ' + jetFont + 'px ' + MONO_STACK;
            fxCtx.textAlign = 'center';
            fxCtx.textBaseline = 'middle';
            const segs = 28;
            const glyphs = ['█', '▓', '*', '~', '✦'];
            for (let s = 1; s <= segs; s++) {
              const frac = s / segs;
              const dist = frac * drawReach;
              const halfSpread = (8 + frac * 62) * Math.max(0.62, layout.arenaScale);
              const bands = frac < 0.2 ? 1 : (frac < 0.65 ? 3 : 5);
              for (let b = 0; b < bands; b++) {
                const bn = bands === 1 ? 0 : (b / (bands - 1)) * 2 - 1;
                const flick = Math.sin(s * 0.9 + b * 1.7 + attackClock * 0.55) * 6 * layout.arenaScale;
                const px = beak.x + ux * dist + nx * (bn * halfSpread + flick);
                const py = beak.y + uy * dist + ny * (bn * halfSpread + flick);
                const absN = Math.abs(bn);
                const gIdx = absN < 0.22 ? (frac < 0.35 ? 0 : 1) : (absN < 0.65 ? 2 : (frac > 0.72 ? 4 : 3));
                fxCtx.fillStyle = absN < 0.3 ? '#FFF3B0' : (absN < 0.72 ? '#FF942E' : '#FF4818');
                fxCtx.globalAlpha = (1 - frac * 0.32) * (absN < 0.3 ? 0.78 : 0.62);
                fxCtx.fillText(glyphs[gIdx], px, py);
              }
            }
          }
          fxCtx.restore();

          // Emit 2-3 billowing 🔥 flames per active frame mathematically calibrated to reach FULL flameReach!
          const stepBucket = Math.floor(prog * 38);
          if (stepBucket >= 2 && stepBucket <= 35 && stepBucket > flameStream.emitStep) {
            flameStream.emitStep = stepBucket;
            const streamCount = flameStream.burstSize >= 24 ? 3 : 2;
            const drag = 0.988;
            const baseLife = 74;
            const posFactor = 0.65;
            const distPerVel = posFactor * (1 - Math.pow(drag, baseLife)) / (1 - drag);
            for (let i = 0; i < streamCount; i++) {
              const jitter = (Math.random() - 0.5) * 0.22;
              const a = flameStream.aimAngle + jitter;
              const targetReach = flameReach * (0.94 + Math.random() * 0.14);
              const mag = targetReach / distPerVel;
              const nozJx = (Math.random() - 0.5) * 10;
              const nozJy = (Math.random() - 0.5) * 10;
              spawnFireFlame(
                beak.x + Math.cos(a) * 6 + nozJx,
                beak.y + Math.sin(a) * 6 + nozJy,
                Math.cos(a) * mag,
                Math.sin(a) * mag,
                currentScaleMin + 0.16 + Math.random() * 0.20,
                (a * 180 / Math.PI) + (Math.random() - 0.5) * 32,
                baseLife + Math.floor(Math.random() * 14),
                beak.x,
                beak.y
              );
            }
            if (stepBucket % 6 === 0) {
              addScreenShake(6.5 * layout.arenaScale, 8);
            }
          }

          if (flameStream.life <= 0) {
            flameStream.active = false;
          }
        }

        // 1a. Talon Cleave Track & Lock-Dodge Crescent Telegraph
        if (phoenixSlash.active && (phoenixSlash.stage === 'track' || phoenixSlash.stage === 'lock')) {
          const sc = Math.max(0.62, layout.arenaScale);
          const cx = phoenixSlash.locked ? phoenixSlash.lockedCX : boss.x;
          const cy = phoenixSlash.locked ? phoenixSlash.lockedCY : boss.y;
          const cAng = phoenixSlash.locked
            ? phoenixSlash.lockedAngle
            : Math.atan2(phoenixSlash.targetY - cy, phoenixSlash.targetX - cx);
          const rInner = 114 * sc;
          const rOuter = 212 * sc;
          const aStart = cAng - 0.72;
          const aEnd = cAng + 0.72;

          fxCtx.save();
          if (!phoenixSlash.locked) {
            // TRACKING phase: amber dashed crescent smoothly following player
            fxCtx.setLineDash([12, 8]);
            fxCtx.strokeStyle = '#FFC857';
            fxCtx.globalAlpha = 0.72;
            fxCtx.lineWidth = Math.max(2.5, 3.5 * sc);
            fxCtx.beginPath();
            fxCtx.arc(cx, cy, rOuter, aStart, aEnd);
            fxCtx.arc(cx, cy, rInner, aEnd, aStart, true);
            fxCtx.closePath();
            fxCtx.stroke();
            fxCtx.setLineDash([]);
            // Crosshair reticle on tracked target
            fxCtx.beginPath();
            fxCtx.arc(phoenixSlash.targetX, phoenixSlash.targetY, 18 * sc, 0, Math.PI * 2);
            fxCtx.stroke();
          } else {
            // LOCKED DODGE phase: frozen pulsing crimson crescent filling inward before cleave fires
            const lockProg = clamp01((phoenixSlash.t - 0.36) / 0.38);
            const pulse = 0.75 + 0.25 * Math.sin(attackClock * 0.9);
            fxCtx.beginPath();
            fxCtx.arc(cx, cy, rOuter, aStart, aEnd);
            fxCtx.arc(cx, cy, rInner, aEnd, aStart, true);
            fxCtx.closePath();
            fxCtx.fillStyle = 'rgba(255, 58, 22, ' + (0.14 + lockProg * 0.34).toFixed(3) + ')';
            fxCtx.fill();
            fxCtx.strokeStyle = lockProg > 0.72 ? '#FFF4B8' : '#FF5A2A';
            fxCtx.globalAlpha = 0.92 * pulse;
            fxCtx.lineWidth = Math.max(3, 5 * sc);
            fxCtx.stroke();

            // Inner progress crescent sweeping toward outer edge
            const fillR = rInner + (rOuter - rInner) * lockProg;
            fxCtx.beginPath();
            fxCtx.arc(cx, cy, fillR, aStart, aEnd);
            fxCtx.strokeStyle = '#FFF2A6';
            fxCtx.globalAlpha = 0.85;
            fxCtx.lineWidth = Math.max(2, 3.5 * sc);
            fxCtx.stroke();
          }
          fxCtx.restore();
        }

        // 1b. Ember Talon Cleave crescent slash traces on fxCanvas
        for (let i = phoenixSlash.trails.length - 1; i >= 0; i--) {
          const tr = phoenixSlash.trails[i];
          tr.life -= step;
          const alpha = clamp01(tr.life / tr.max);
          fxCtx.save();
          fxCtx.strokeStyle = tr.color || '#FFF0A8';
          fxCtx.globalAlpha = alpha * 0.85;
          fxCtx.lineWidth = Math.max(4, 14 * alpha * layout.arenaScale);
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.arc(tr.cx, tr.cy, tr.r, tr.aStart, tr.aEnd);
          fxCtx.stroke();
          fxCtx.restore();
          if (tr.life <= 0) phoenixSlash.trails.splice(i, 1);
        }

        // 2. Ash-Collapse Ember Core & Supernova Rebirth Shockwaves
        if (supernovaFx.phase === 'collapse' || supernovaFx.phase === 'ember') {
          supernovaFx.timer += step;
          const pulse = 0.65 + 0.35 * Math.sin(supernovaFx.timer * 0.42);
          const coreR = Math.max(24, (supernovaFx.phase === 'collapse' ? 56 : 38) * layout.arenaScale * pulse);
          fxCtx.save();
          const grad = fxCtx.createRadialGradient(boss.x, boss.y, 4, boss.x, boss.y, coreR * 2.2);
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.35, '#FFB340');
          grad.addColorStop(0.7, 'rgba(255, 58, 20, 0.55)');
          grad.addColorStop(1, 'rgba(255, 30, 0, 0)');
          fxCtx.fillStyle = grad;
          fxCtx.beginPath();
          fxCtx.arc(boss.x, boss.y, coreR * 2.2, 0, Math.PI * 2);
          fxCtx.fill();

          // Inward-spiraling ash & cinder glyphs collapsing into rebirth core
          fxCtx.font = '700 ' + Math.round(Math.max(11, 16 * layout.arenaScale)) + 'px ' + MONO_STACK;
          fxCtx.textAlign = 'center';
          fxCtx.textBaseline = 'middle';
          for (let i = 0; i < 16; i++) {
            const ang = (i / 16) * Math.PI * 2 + supernovaFx.timer * 0.09;
            const rad = Math.max(12, (170 - (supernovaFx.timer * 3.8 + i * 9) % 155) * layout.arenaScale);
            fxCtx.fillStyle = i % 2 === 0 ? '#FFF0A8' : '#FF6B24';
            fxCtx.globalAlpha = 0.85;
            fxCtx.fillText(i % 2 === 0 ? '✦' : '·', boss.x + Math.cos(ang) * rad, boss.y + Math.sin(ang) * rad);
          }
          fxCtx.restore();
        }

        // Expanding Supernova Blast Rings & Solar Flare Rays
        for (let i = supernovaFx.rings.length - 1; i >= 0; i--) {
          const rg = supernovaFx.rings[i];
          rg.r += rg.dr * step;
          rg.life -= step;
          const alpha = clamp01(rg.life / rg.max);

          fxCtx.save();
          // Blinding solar bloom at center
          const bloomR = rg.r * 0.72;
          const bGrad = fxCtx.createRadialGradient(rg.cx, rg.cy, 6, rg.cx, rg.cy, Math.max(20, bloomR));
          bGrad.addColorStop(0, 'rgba(255, 250, 210, ' + (alpha * 0.85).toFixed(3) + ')');
          bGrad.addColorStop(0.42, 'rgba(255, 130, 38, ' + (alpha * 0.55).toFixed(3) + ')');
          bGrad.addColorStop(1, 'rgba(255, 38, 12, 0)');
          fxCtx.fillStyle = bGrad;
          fxCtx.beginPath();
          fxCtx.arc(rg.cx, rg.cy, Math.max(20, bloomR), 0, Math.PI * 2);
          fxCtx.fill();

          // Outer incandescent shockwave ring
          fxCtx.strokeStyle = rg.color || inks[5];
          fxCtx.globalAlpha = alpha * 0.9;
          fxCtx.lineWidth = Math.max(3, 10 * alpha * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.arc(rg.cx, rg.cy, rg.r, 0, Math.PI * 2);
          fxCtx.stroke();

          // 12 Supernova solar flare beams
          if (rg.rays) {
            fxCtx.strokeStyle = '#FFF3B8';
            fxCtx.globalAlpha = alpha * 0.72;
            fxCtx.lineWidth = Math.max(2, 4 * alpha * layout.arenaScale);
            for (let k = 0; k < 12; k++) {
              const a = (k / 12) * Math.PI * 2 + rg.spin;
              fxCtx.beginPath();
              fxCtx.moveTo(rg.cx + Math.cos(a) * rg.r * 0.25, rg.cy + Math.sin(a) * rg.r * 0.25);
              fxCtx.lineTo(rg.cx + Math.cos(a) * rg.r * 1.18, rg.cy + Math.sin(a) * rg.r * 1.18);
              fxCtx.stroke();
            }
          }
          fxCtx.restore();

          if (rg.life <= 0) supernovaFx.rings.splice(i, 1);
        }

        // 3. Drifting fiery sparks
        if (flameEmbers.length > 0) {
          fxCtx.save();
          fxCtx.font = '700 ' + Math.round(Math.max(10, 14 * layout.arenaScale)) + 'px ' + MONO_STACK;
          fxCtx.textAlign = 'center';
          fxCtx.textBaseline = 'middle';
          for (let i = flameEmbers.length - 1; i >= 0; i--) {
            const em = flameEmbers[i];
            em.x += em.vx * step;
            em.y += em.vy * step;
            em.life -= step;
            if (em.life <= 0) {
              flameEmbers.splice(i, 1);
              continue;
            }
            fxCtx.fillStyle = em.life > em.max * 0.5 ? '#FFF0A8' : '#FF5A1F';
            fxCtx.globalAlpha = clamp01(em.life / em.max);
            fxCtx.fillText(em.ch, em.x, em.y);
          }
          fxCtx.restore();
        }
      }

      function updateAndDrawHydraFx(step) {
        if (!IS_HYDRA) return;
        const dt = window.wpDt || step / 60;

        // 1. Triple-Head Sweeping Billowing Jade Venom Deluge
        if (hydraVenomDeluge.active) {
          hydraVenomDeluge.life -= step;
          const prog = clamp01(1 - hydraVenomDeluge.life / Math.max(1, hydraVenomDeluge.maxLife));
          const p = getPlayerPos();
          const heads = hydraHeadOrigins();
          const centerHead = heads[1];
          const desiredAng = Math.atan2(p.y - centerHead.y, p.x - centerHead.x);
          let diff = desiredAng - hydraVenomDeluge.centerAim;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          hydraVenomDeluge.centerAim += diff * (1 - Math.exp(-3.0 * dt));

          // Glowing toxic maws on all 3 heads
          fxCtx.save();
          for (let h = 0; h < 3; h++) {
            const ho = heads[h];
            const r = Math.max(14, 28 * layout.arenaScale);
            const g = fxCtx.createRadialGradient(ho.x, ho.y, 2, ho.x, ho.y, r);
            g.addColorStop(0, 'rgba(232, 255, 228, 0.92)');
            g.addColorStop(0.5, 'rgba(62, 232, 128, 0.55)');
            g.addColorStop(1, 'rgba(10, 96, 48, 0)');
            fxCtx.fillStyle = g;
            fxCtx.beginPath();
            fxCtx.arc(ho.x, ho.y, r, 0, Math.PI * 2);
            fxCtx.fill();
          }
          fxCtx.restore();

          // Outer heads scissor inward from ±0.58 rad to ±0.16 rad while center head tracks player
          const scissorSpan = 0.58 - prog * 0.42;
          const headAngles = [
            hydraVenomDeluge.centerAim - scissorSpan,
            hydraVenomDeluge.centerAim,
            hydraVenomDeluge.centerAim + scissorSpan
          ];

          const bucket = Math.floor(prog * 34);
          if (bucket >= 2 && bucket <= 31 && bucket > hydraVenomDeluge.emitStep) {
            hydraVenomDeluge.emitStep = bucket;
            const speedScale = Math.max(0.65, layout.arenaScale) * ICON_SPEED_SCALE;
            for (let h = 0; h < 3; h++) {
              const ho = heads[h];
              const a = headAngles[h] + (Math.random() - 0.5) * 0.16;
              const mag = (hydraVenomDeluge.speed * 5.2 + 4.4 + Math.random() * 3.4) * speedScale;
              spawnVenomFlame(
                ho.x + Math.cos(a) * 12,
                ho.y + Math.sin(a) * 12,
                Math.cos(a) * mag,
                Math.sin(a) * mag,
                currentScaleMin + 0.14 + Math.random() * 0.16,
                (a * 180 / Math.PI) + (Math.random() - 0.5) * 30
              );
            }
            if (bucket % 7 === 0) {
              addScreenShake(5.5 * layout.arenaScale, 8);
            }
          }

          if (hydraVenomDeluge.life <= 0) {
            hydraVenomDeluge.active = false;
          }
        }

        // 2. Serpentine Neck Lunge Arcs & Mire Split Tendrils
        for (let i = hydraLungeArcs.length - 1; i >= 0; i--) {
          const arc = hydraLungeArcs[i];
          arc.life -= step;
          const alpha = clamp01(arc.life / arc.max);
          const mx = (arc.x1 + arc.x2) * 0.5;
          const my = (arc.y1 + arc.y2) * 0.5;
          const dx = arc.x2 - arc.x1;
          const dy = arc.y2 - arc.y1;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const bend = (arc.bend || 38) * Math.sin(alpha * Math.PI) * layout.arenaScale;
          const cx = mx - (dy / dist) * bend;
          const cy = my + (dx / dist) * bend;

          fxCtx.save();
          fxCtx.strokeStyle = arc.color || '#6BFF9E';
          fxCtx.globalAlpha = alpha * 0.85;
          fxCtx.lineWidth = Math.max(3, (arc.width || 6) * alpha * layout.arenaScale);
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.moveTo(arc.x1, arc.y1);
          fxCtx.quadraticCurveTo(cx, cy, arc.x2, arc.y2);
          fxCtx.stroke();
          fxCtx.restore();
          if (arc.life <= 0) hydraLungeArcs.splice(i, 1);
        }

        // 3. Serpent Tail Cleave crescent arc trails
        for (let i = hydraTailSlash.trails.length - 1; i >= 0; i--) {
          const tr = hydraTailSlash.trails[i];
          tr.life -= step;
          const alpha = clamp01(tr.life / tr.max);
          fxCtx.save();
          fxCtx.strokeStyle = tr.color || '#72FFA2';
          fxCtx.globalAlpha = alpha * 0.82;
          fxCtx.lineWidth = Math.max(4, 13 * alpha * layout.arenaScale);
          fxCtx.lineCap = 'round';
          fxCtx.beginPath();
          fxCtx.arc(tr.cx, tr.cy, tr.r, tr.aStart, tr.aEnd);
          fxCtx.stroke();
          fxCtx.restore();
          if (tr.life <= 0) hydraTailSlash.trails.splice(i, 1);
        }
      }

      function drawArenaFx() {
        fxCtx.clearRect(0, 0, vw, vh);
        const inks = BOSS_DATA.meta.inks;

        // Ambient particles
        fxCtx.save();
        for (let i = 0; i < particles.length; i++) {
          const pt = particles[i];
          pt.y += pt.vy * window.wpStep;
          pt.x += Math.sin(attackClock * 0.03 + pt.phase) * 0.45 * window.wpStep;
          if (pt.y < -12) {
            pt.y = vh + 12;
            pt.x = Math.random() * vw;
          }
          fxCtx.beginPath();
          fxCtx.arc(pt.x, pt.y, pt.r * Math.max(0.65, layout.arenaScale), 0, Math.PI * 2);
          fxCtx.fillStyle = IS_PHOENIX ? (i % 2 === 0 ? inks[4] : inks[5]) : inks[2];
          fxCtx.globalAlpha = IS_PHOENIX ? 0.28 : IS_KRAKEN ? 0.20 : 0.14;
          fxCtx.fill();
        }
        fxCtx.restore();

        // Active bolt traces along exact kinematic lane vectors
        for (let i = activeBolts.length - 1; i >= 0; i--) {
          const b = activeBolts[i];
          b.life -= window.wpStep;
          const alpha = clamp01(b.life / b.max);
          fxCtx.save();
          fxCtx.strokeStyle = inks[5];
          fxCtx.globalAlpha = alpha * 0.65;
          fxCtx.lineWidth = Math.max(2, 3 * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.moveTo(b.x1, b.y1);
          fxCtx.lineTo(b.x2, b.y2);
          fxCtx.stroke();
          fxCtx.restore();
          if (b.life <= 0) activeBolts.splice(i, 1);
        }

        // Detached Kraken frame-rigged whiplash limbs (zero extra tentacles in IDLE!)
        drawDetachedFrameTentacles();
        // Solar Phoenix live flamethrower stream, cleave trails & supernova rebirth waves
        updateAndDrawPhoenixFx(window.wpStep);
        // Venom Hydra triple-head venom deluge, serpentine lunge arcs & tail cleave trails
        updateAndDrawHydraFx(window.wpStep);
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

      function spawnProjectile(x, y, vx, vy, size, glyphIdx, spinSpeed, maxLife, isBurst, debuffType) {
        if (boss.halted || projectiles.length > 115) return null;
        const sz = scaledProjSize(size || 30);
        const img = document.createElement('img');
        img.className = 'matrix-image' + (isBurst ? ' burst-tint' : '');
        img.setAttribute('data-ws-mimic', 'true');
        if (debuffType) img.setAttribute('data-ws-debuff', debuffType);
        img.src = projectileCache[(glyphIdx || 0) % projectileCache.length];
        img.style.width = sz + 'px';
        img.style.height = sz + 'px';
        img.style.left = x + 'px';
        img.style.top = y + 'px';
        document.body.appendChild(img);
        const obj = {
          el: img,
          kind: 'standard',
          x, y, vx, vy,
          rot: 0,
          spin: spinSpeed || 5,
          scale: 1,
          fadeScale: 1,
          life: 0,
          maxLife: maxLife || 310,
          size: sz
        };
        projectiles.push(obj);
        return obj;
      }

      /** Ember Sentinel-style special minion spawner for claw_slash, snap_burst, and zone_burst */
      function spawnSpecialMinion(x, y, vx, vy, kind, size, glyphIdx, debuffType) {
        if (boss.halted || projectiles.length > 135) return null;
        const sz = scaledProjSize(size || 34);
        const img = document.createElement('img');
        img.className = 'matrix-image';
        img.setAttribute('data-ws-mimic', 'true');
        if (debuffType) img.setAttribute('data-ws-debuff', debuffType);
        img.src = debuffType === 'poison' && venomEmojiCache.length > 0 && kind === 'zone_burst'
          ? venomEmojiCache[(glyphIdx || 0) % venomEmojiCache.length]
          : projectileCache[(glyphIdx || 0) % projectileCache.length];
        img.style.width = sz + 'px';
        img.style.height = sz + 'px';
        img.style.left = x.toFixed(1) + 'px';
        img.style.top = y.toFixed(1) + 'px';
        document.body.appendChild(img);
        const maxLife = kind === 'snap_burst' ? 50 : kind === 'claw_slash' ? 42 : kind === 'zone_burst' ? 38 : 180;
        const obj = {
          el: img,
          kind,
          x, y, vx, vy,
          rot: Math.random() * 360,
          spin: kind === 'claw_slash' ? 4 : 6,
          scale: 1,
          fadeScale: 1.0,
          life: 0,
          maxLife,
          size: sz
        };
        projectiles.push(obj);
        return obj;
      }

      /** Rigid convoy riding the EXACT (k.vx, k.vy) vector & speed of its lane telegraph */
      function spawnLaneVolley(k, count, size, glyphIdx, spinSpeed) {
        const n = Math.max(1, count || 3);
        const sz = scaledProjSize(size || 32);
        const spacing = Math.max(16, sz * 0.78);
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

      /** Instant perpendicular lash spray stamped along the exact warning path */
      function spawnPathBurst(k, count, size, glyphIdx) {
        const n = Math.max(count || 6, Math.ceil(k.dist / Math.max(55, 85 * layout.arenaScale)));
        const px = -k.uy;
        const py = k.ux;
        const spdScale = Math.max(0.65, layout.arenaScale) * ICON_SPEED_SCALE;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const sx = k.x1 + k.ux * k.dist * t;
          const sy = k.y1 + k.uy * k.dist * t;
          const side = i % 2 === 0 ? 1 : -1;
          const mag = (3.0 + (i % 3) * 0.8) * spdScale;
          spawnProjectile(
            sx,
            sy,
            px * side * mag + k.ux * 0.75 * spdScale,
            py * side * mag + k.uy * 0.75 * spdScale,
            size || 28,
            (glyphIdx || 0) + (i % 3),
            10 * side,
            82,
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
        resetFrameTentacles();
        resetPhoenixFx();
        resetHydraFx();
      }

      function spawnOrbitingHunters() {
        while (hunters.length) {
          const old = hunters.pop();
          if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el);
        }
        const count = layout.isPortraitMobile || layout.isLandscapeMobile ? Math.min(6, HUNTER_COUNT) : HUNTER_COUNT;
        for (let i = 0; i < count; i++) {
          const img = document.createElement('img');
          img.className = 'matrix-image';
          img.setAttribute('data-ws-mimic', 'true');
          img.src = projectileCache[i % projectileCache.length];
          const size = scaledProjSize(24 + (i % 3) * 5);
          img.style.width = size + 'px';
          img.style.height = size + 'px';
          document.body.appendChild(img);
          hunters.push({
            el: img,
            angle: (i / count) * Math.PI * 2,
            radiusFrac: 0.44 + (i % 2) * 0.09,
            speed: (0.014 + (i % 3) * 0.003) * ICON_SPEED_SCALE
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

      function extendToViewportEdge(x1, y1, tx, ty) {
        const dx = tx - x1;
        const dy = ty - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const reach = Math.hypot(vw, vh) * 0.92;
        return { x2: x1 + ux * reach, y2: y1 + uy * reach, ux, uy };
      }

      /** Exact screen origins for the Hydra's 3 heads scaled dynamically to current boss size */
      function hydraHeadOrigins() {
        return [
          originAt(-0.22, -0.14),
          originAt(-0.03, -0.30),
          originAt(0.18, -0.12)
        ];
      }

      const ATTACK_ROTATION = BOSS_DATA.meta.attackOrder;
      const KRAKEN_MOVES = ['GYRE', 'TIDE', 'LISSAJOUS', 'PLANTED'];

      function setReadout(patternLabel, moveLabel) {
        if (attackReadoutEl && patternLabel) attackReadoutEl.textContent = patternLabel;
        if (moveReadoutEl && moveLabel) moveReadoutEl.textContent = moveLabel;
      }

      function startAttack(attackName, phaseBurst, phaseSpeed) {
        if (boss.halted) return;
        boss.state = attackName;
        boss.stateTimer = 0;
        const playerPos = getPlayerPos();
        boss.facing = playerPos.x >= boss.x ? 1 : -1;
        setReadout(attackName.replace(/_/g, ' '));

        const activeBurst = typeof phaseBurst === 'number' ? phaseBurst : currentBurstSize;
        const activeSpd = typeof phaseSpeed === 'number' ? phaseSpeed : currentSpeed;
        const intensity = 1 + Math.min(1.0, encounterTime / 260);
        const speedScale = Math.max(0.62, layout.arenaScale) * ICON_SPEED_SCALE;
        const laneSpd = 8.4 * Math.min(1.45, intensity) * speedScale;

        // ============================================================
        // SOLAR PHOENIX PATTERNS (Ember-Sentinel Flamethrower + Talon Cleave + Supernova)
        // ============================================================
        if (attackName === 'FLAMETHROWER') {
          switchBank('flamethrower', true);
          window.WPBossAudio.roar();
          setReadout('FLAMETHROWER', 'INFERNO');
          const beak = phoenixBeakOrigin();
          const aimAng = Math.atan2(playerPos.y - beak.y, playerPos.x - beak.x);
          flameStream.active = true;
          flameStream.maxLife = 108;
          flameStream.life = 108;
          flameStream.aimAngle = aimAng;
          flameStream.emitStep = -1;
          flameStream.burstSize = activeBurst;
          flameStream.speed = activeSpd;
          flameStream.reach = computeFlameReach();
          addScreenShake(8 * layout.arenaScale, 14);
          setFlash(0.55, beak.x, beak.y);
          boss.actionPayload = { intensity, aimAng };

        } else if (attackName === 'REVIVE_SUPERNOVA') {
          switchBank('supernova', true);
          window.WPBossAudio.windup();
          setReadout('REVIVE SUPERNOVA', 'REBIRTH');
          supernovaFx.phase = 'collapse';
          supernovaFx.timer = 0;
          supernovaFx.cx = boss.x;
          supernovaFx.cy = boss.y;
          if (narrativeEl) {
            narrativeEl.innerText = '"Ashes gather… witness my blinding supernova rebirth!"';
          }

          // Expanding supernova warning ring centered on the collapsing Phoenix core
          spawnCircleTelegraph(boss.x, boss.y, 260, 42, (tg) => {
            // REVIVE EXPLOSION SUPERNOVA!
            supernovaFx.phase = 'burst';
            window.WPBossAudio.slam();
            window.WPBossAudio.roar();
            addScreenShake(22 * layout.arenaScale, 28);
            setFlash(1.0, tg.cx, tg.cy);
            canvas.classList.add('boss-hit-flash');
            setTimeout(() => canvas.classList.remove('boss-hit-flash'), 240);

            // Triple expanding incandescent shockwave rings + 12 solar flare beams
            supernovaFx.rings.push({
              cx: tg.cx, cy: tg.cy, r: 28,
              dr: 13.5 * Math.max(0.62, layout.arenaScale),
              life: 44, max: 44, color: '#FFF6B8', rays: true, spin: 0
            });
            supernovaFx.rings.push({
              cx: tg.cx, cy: tg.cy, r: 16,
              dr: 9.2 * Math.max(0.62, layout.arenaScale),
              life: 52, max: 52, color: '#FF7A24', rays: false, spin: 0.25
            });

            // Dual radial supernova bursts (outer fast solar ring + inner ember ring, -20% speed applied!)
            const count1 = layout.isPortraitMobile ? 12 : 16;
            for (let i = 0; i < count1; i++) {
              const a = (i / count1) * Math.PI * 2;
              const spd = 6.6 * speedScale;
              spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 34, i % 4, 10, 260, false);
            }
            pendingStrikes.push({
              delay: 14,
              fn: () => {
                const count2 = layout.isPortraitMobile ? 10 : 14;
                for (let i = 0; i < count2; i++) {
                  const a = (i / count2) * Math.PI * 2 + 0.22;
                  const spd = 4.9 * speedScale;
                  spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 30, (i + 2) % 6, -9, 280, true);
                }
                supernovaFx.phase = 'none';
              }
            });
          });
          boss.actionPayload = { intensity, originX: boss.x, originY: boss.y };

        } else if (attackName === 'WING_FIREWALL') {
          switchBank('wingBlaze', true);
          window.WPBossAudio.windup();
          setReadout('WING FIREWALL', 'BLAZE');
          const bands = [0.44, 0.64, 0.80];
          for (let i = 0; i < 2; i++) {
            const yBand = Math.max(
              layout.safeTopY + 28,
              Math.min(layout.safeBottomY, vh * bands[(i + Math.floor(encounterTime)) % bands.length])
            );
            const dir = i % 2 === 0 ? 1 : -1;
            const x1 = dir > 0 ? 22 : vw - 22;
            const x2 = dir > 0 ? vw - 22 : 22;
            pendingStrikes.push({
              delay: i * 16,
              fn: () => {
                spawnLaneTelegraph(x1, yBand, x2, yBand, laneSpd * 1.05, 68, (tg) => {
                  window.WPBossAudio.slash();
                  addScreenShake(10 * layout.arenaScale, 12);
                  setFlash(0.62, vw * 0.5, yBand);
                  spawnLaneVolley(tg.k, 6, 32, 2, 10 * dir);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'SOLAR_DIVE') {
          // Track player -> Lock warning crescent + fair dodging period -> Instant 3-talon curved cleave on locked arc
          switchBank('solarDive', true);
          window.WPBossAudio.windup();
          setReadout('TALON CLEAVE', 'TRACKING');
          const sc = Math.max(0.62, layout.arenaScale);
          const lockX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, playerPos.x));
          const lockY = Math.max(layout.safeTopY + 24, Math.min(layout.safeBottomY, playerPos.y));
          const facingDir = lockX >= boss.x ? 1 : -1;
          boss.facing = facingDir;
          const strikeOffsetX = -facingDir * 150 * sc;
          const strikeOffsetY = -58 * sc;
          phoenixSlash.active = true;
          phoenixSlash.t = 0;
          phoenixSlash.stage = 'track';
          phoenixSlash.locked = false;
          phoenixSlash.slicesSpawned = -1;
          phoenixSlash.targetX = lockX;
          phoenixSlash.targetY = lockY;
          phoenixSlash.facingDir = facingDir;
          phoenixSlash.targetBossX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, lockX + strikeOffsetX));
          phoenixSlash.targetBossY = Math.max(layout.safeTopY + layout.dispH * 0.2, Math.min(layout.safeBottomY - 30, lockY + strikeOffsetY));
          phoenixSlash.lockedCX = phoenixSlash.targetBossX;
          phoenixSlash.lockedCY = phoenixSlash.targetBossY;
          phoenixSlash.lockedAngle = Math.atan2(lockY - phoenixSlash.targetBossY, lockX - phoenixSlash.targetBossX);
          boss.actionPayload = {
            originX: boss.x,
            originY: boss.y,
            targetX: lockX,
            targetY: lockY,
            intensity
          };

        } else if (attackName === 'EMBER_RAIN') {
          switchBank('wingBlaze', true);
          window.WPBossAudio.roar();
          setReadout('EMBER RAIN', 'PYRE');
          const count = layout.isPortraitMobile ? 4 : 6;
          for (let i = 0; i < count; i++) {
            const px = vw * (0.12 + 0.76 * (i / Math.max(1, count - 1))) + (Math.random() - 0.5) * 24 * layout.arenaScale;
            pendingStrikes.push({
              delay: i * 7,
              fn: () => {
                spawnLaneTelegraph(px, layout.safeTopY * 0.4, px, vh + 10, laneSpd * 1.02, 58, (tg) => {
                  window.WPBossAudio.slash();
                  setFlash(0.42, px, layout.safeTopY);
                  spawnLaneVolley(tg.k, 4, 30, i % 4, 8);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'ASH_CYCLONE') {
          switchBank('supernova', true);
          window.WPBossAudio.roar();
          setReadout('ASH CYCLONE', 'CYCLONE');
          const R = scaledRadius(285);
          const cx = Math.max(R * 0.65, Math.min(vw - R * 0.65, mouseX));
          const cy = Math.max(layout.safeTopY + R * 0.35, Math.min(layout.safeBottomY - R * 0.2, mouseY));
          const spokes = layout.isPortraitMobile ? 7 : 9;
          for (let i = 0; i < spokes; i++) {
            const a = (Math.PI * 2 / spokes) * i + 0.2;
            const x1 = cx + Math.cos(a) * R;
            const y1 = cy + Math.sin(a) * R;
            const x2 = cx + Math.cos(a + 1.45) * (R * 0.55);
            const y2 = cy + Math.sin(a + 1.45) * (R * 0.55);
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(x1, y1, x2, y2, laneSpd * 0.94, 44, (tg) => {
                  spawnLaneVolley(tg.k, 3, 28, 1, -9);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        // ============================================================
        // KRAKEN PATTERNS (Actual Frame-Rigged Tentacles + Mobile-Adaptive Telegraphs)
        // ============================================================
        } else if (attackName === 'TENTACLE_LASH') {
          switchBank('lash', true);
          window.WPBossAudio.windup();
          boss.moveMode = 'gyre';
          setReadout('TENTACLE LASH', 'GYRE');
          const hits = 4;
          for (let i = 0; i < hits; i++) {
            pendingStrikes.push({
              delay: 2 + i * 14,
              fn: () => {
                const preferSide = mouseX < boss.x ? -1 : 1;
                const tent = pickIdleFrameTentacle(i % 2 === 0 ? preferSide : -preferSide, i < 2);
                const scatter = Math.max(8, (54 - i * 12) * layout.arenaScale);
                const tx = Math.max(28, Math.min(vw - 28, mouseX + (Math.random() - 0.5) * scatter));
                const ty = Math.max(layout.safeTopY, Math.min(vh - 28, mouseY + (Math.random() - 0.5) * scatter * 0.6));
                if (tent) {
                  armFrameTentacleWhiplash(tent, tx, ty, laneSpd, 7, 56, true);
                } else {
                  const ox = originAt(i % 2 === 0 ? -0.18 : 0.18, 0.14).x;
                  const oy = originAt(i % 2 === 0 ? -0.18 : 0.18, 0.14).y;
                  spawnInstantWarning(ox, oy, tx, ty, 54, 28, (tg) => {
                    spawnPathBurst(tg.k, 7, 28, 1);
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
          const rows = [0.46, 0.64, 0.78];
          const dir = Math.random() > 0.5 ? 1 : -1;
          for (let i = 0; i < 2; i++) {
            const yBand = Math.max(
              layout.safeTopY + 32,
              Math.min(layout.safeBottomY, vh * rows[(i + Math.floor(encounterTime)) % rows.length])
            );
            const d = i % 2 === 0 ? dir : -dir;
            const x1 = d > 0 ? 24 : vw - 24;
            const x2 = d > 0 ? vw - 24 : 24;
            pendingStrikes.push({
              delay: i * 18,
              fn: () => {
                const tent = pickIdleFrameTentacle(d > 0 ? -1 : 1, true);
                if (tent) {
                  tent.mode = 'windup';
                  tent.animT = 0;
                  tent.curl = 0;
                  tent.whipT = 0;
                  tent.isSweep = true;
                  tent.sweepStartX = x1;
                  tent.sweepStartY = yBand;
                  tent.targetX = x2;
                  tent.targetY = yBand;
                }
                spawnLaneTelegraph(x1, yBand, x2, yBand, laneSpd * 1.15, 70, (tg) => {
                  if (tent) {
                    tent.mode = 'strike';
                    tent.whipT = 0;
                    tent.path = tg.k;
                  }
                  window.WPBossAudio.slash();
                  addScreenShake(11 * layout.arenaScale, 14);
                  setFlash(0.62, vw * 0.5, yBand);
                  spawnLaneVolley(tg.k, 6, 34, 3, 10 * d);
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
          const maw = canonToScreen(58, 44);
          const baseAng = Math.atan2(mouseY - maw.y, mouseX - maw.x);
          const rays = layout.isPortraitMobile ? 5 : 7;
          const spread = layout.isPortraitMobile ? 0.52 : 0.62;
          for (let i = 0; i < rays; i++) {
            const frac = i / Math.max(1, rays - 1);
            const ang = baseAng + (frac - 0.5) * spread * 2;
            const reach = Math.hypot(vw, vh) * 0.9;
            const x2 = maw.x + Math.cos(ang) * reach;
            const y2 = maw.y + Math.sin(ang) * reach;
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(maw.x, maw.y, x2, y2, laneSpd * 0.96, 44, (tg) => {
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
          const R = scaledRadius(270);
          const cx = Math.max(R * 0.65, Math.min(vw - R * 0.65, mouseX));
          const cy = Math.max(layout.safeTopY + R * 0.35, Math.min(layout.safeBottomY - R * 0.2, mouseY));

          // Detach twin left + right actual frame tentacles snapping in to crush the player's position
          const leftTent = pickIdleFrameTentacle(-1, true);
          const rightTent = pickIdleFrameTentacle(1, true);
          if (leftTent) armFrameTentacleWhiplash(leftTent, cx - R * 0.14, cy, laneSpd, 5, 48, true);
          if (rightTent) armFrameTentacleWhiplash(rightTent, cx + R * 0.14, cy, laneSpd, 5, 48, true);

          const spokes = layout.isPortraitMobile ? 6 : 8;
          for (let i = 0; i < spokes; i++) {
            const a = (Math.PI * 2 / spokes) * i;
            const x1 = cx + Math.cos(a) * R;
            const y1 = cy + Math.sin(a) * R;
            const x2 = cx - Math.cos(a) * (R * 0.55);
            const y2 = cy - Math.sin(a) * (R * 0.55);
            pendingStrikes.push({
              delay: 8 + i * 4,
              fn: () => {
                spawnLaneTelegraph(x1, y1, x2, y2, laneSpd * 0.92, 44, (tg) => {
                  window.WPBossAudio.slash();
                  spawnLaneVolley(tg.k, 3, 28, i % 4, 9);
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
          const R = scaledRadius(290);
          const cx = Math.max(R * 0.65, Math.min(vw - R * 0.65, mouseX));
          const cy = Math.max(layout.safeTopY + R * 0.35, Math.min(layout.safeBottomY - R * 0.2, mouseY));
          const spokes = layout.isPortraitMobile ? 8 : 10;
          for (let i = 0; i < spokes; i++) {
            const a = (Math.PI * 2 / spokes) * i + 0.35;
            const x1 = cx + Math.cos(a) * R;
            const y1 = cy + Math.sin(a) * R;
            const x2 = cx + Math.cos(a + 1.35) * (R * 0.55);
            const y2 = cy + Math.sin(a + 1.35) * (R * 0.55);
            pendingStrikes.push({
              delay: i * 3,
              fn: () => {
                spawnLaneTelegraph(x1, y1, x2, y2, laneSpd * 0.95, 42, (tg) => {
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
          const count = layout.isPortraitMobile ? 4 : 5;
          for (let i = 0; i < count; i++) {
            const px = vw * (0.14 + 0.72 * (i / Math.max(1, count - 1))) + (Math.random() - 0.5) * 24 * layout.arenaScale;
            pendingStrikes.push({
              delay: i * 6,
              fn: () => {
                spawnLaneTelegraph(px, vh + 8, px, layout.safeTopY * 0.55, laneSpd * 1.12, 70, (tg) => {
                  window.WPBossAudio.slam();
                  addScreenShake(9 * layout.arenaScale, 12);
                  setFlash(0.48, px, vh * 0.72);
                  spawnLaneVolley(tg.k, 5, 34, 1, 6);
                });
              }
            });
          }
          boss.actionPayload = { intensity };

        // ============================================================
        // HYDRA PATTERNS (3-Head Serpentine Snaps, Venom Streams, Multiplying Mire Pods)
        // ============================================================
        } else if (attackName === 'TRI_BITE') {
          switchBank('triBite', true);
          window.WPBossAudio.windup();
          setReadout('TRI-HEAD SNAP', 'SERPENT');
          // Each of the 3 Hydra heads lunges independently at staggered intervals, live-tracking the player!
          const headOrder = [0, 2, 1]; // Left flank -> Right flank -> Center Apex Clamp
          for (let stepIdx = 0; stepIdx < headOrder.length; stepIdx++) {
            const hIdx = headOrder[stepIdx];
            pendingStrikes.push({
              delay: 8 + stepIdx * 16,
              fn: () => {
                const heads = hydraHeadOrigins();
                const origin = heads[hIdx];
                const liveP = getPlayerPos();
                const tx = liveP.x + (hIdx === 0 ? -36 : hIdx === 2 ? 36 : 0) * layout.arenaScale;
                const ty = liveP.y + (hIdx === 1 ? 0 : 16) * layout.arenaScale;
                const aim = Math.atan2(ty - origin.y, tx - origin.x);
                const lungeDist = Math.min(Math.hypot(tx - origin.x, ty - origin.y), 340 * layout.arenaScale);
                const snapX = origin.x + Math.cos(aim) * lungeDist;
                const snapY = origin.y + Math.sin(aim) * lungeDist;

                hydraLungeArcs.push({
                  x1: origin.x, y1: origin.y, x2: snapX, y2: snapY,
                  life: 24, max: 24,
                  color: hIdx === 1 ? '#C6FFE0' : '#58FF92',
                  width: hIdx === 1 ? 9 : 6,
                  bend: hIdx === 0 ? -46 : hIdx === 2 ? 46 : 16
                });
                window.WPBossAudio.slash();
                addScreenShake((hIdx === 1 ? 14 : 9) * layout.arenaScale, 12);
                setFlash(hIdx === 1 ? 0.62 : 0.38, snapX, snapY);
                spawnHydraSnapBurst(snapX, snapY, aim, hIdx === 1 ? 12 : 8, activeSpd * 0.9);

                // Center apex head also clamps down a toxic bite-zone circle right on the player!
                if (hIdx === 1) {
                  spawnHydraMirePod(liveP.x, liveP.y, 125, 34, 1);
                }
              }
            });
          }
          boss.actionPayload = { intensity };

        } else if (attackName === 'TAIL_WHIP') {
          switchBank('tailWhip', true);
          window.WPBossAudio.windup();
          setReadout('SERPENT TAIL CLEAVE', 'COIL');
          const tailO = originAt(-0.14 * boss.facing, 0.14);
          const aimAng = Math.atan2(playerPos.y - tailO.y, playerPos.x - tailO.x);
          hydraTailSlash.active = true;
          hydraTailSlash.t = 0;
          hydraTailSlash.slicesSpawned = -1;
          hydraTailSlash.arcCX = tailO.x;
          hydraTailSlash.arcCY = tailO.y;
          hydraTailSlash.baseAngle = aimAng;

          // Follow-up twin outer-head cross snap while the player dodges the tail sweep
          pendingStrikes.push({
            delay: 30,
            fn: () => {
              const heads = hydraHeadOrigins();
              const liveP = getPlayerPos();
              for (let s = 0; s < 2; s++) {
                const ho = s === 0 ? heads[0] : heads[2];
                const ang = Math.atan2(liveP.y - ho.y, liveP.x - ho.x);
                const ext = extendToViewportEdge(ho.x, ho.y, liveP.x + (s === 0 ? -42 : 42) * layout.arenaScale, liveP.y);
                spawnLaneTelegraph(ho.x, ho.y, ext.x2, ext.y2, laneSpd * 0.96, 46, (tg) => {
                  window.WPBossAudio.slash();
                  spawnLaneVolley(tg.k, 4, 30, s * 2, 8);
                });
                hydraLungeArcs.push({
                  x1: ho.x, y1: ho.y,
                  x2: ho.x + Math.cos(ang) * 160 * layout.arenaScale,
                  y2: ho.y + Math.sin(ang) * 160 * layout.arenaScale,
                  life: 18, max: 18, color: '#6EFFA4', width: 5, bend: s === 0 ? -30 : 30
                });
              }
            }
          });
          boss.actionPayload = { intensity };

        } else if (attackName === 'CLAW_STOMP') {
          // Grounded Hydra Signature: MIRE SPLIT REGROWTH ("Cut one head, two sprout!") — NO Griffin jump!
          switchBank('clawStomp', true);
          window.WPBossAudio.windup();
          setReadout('MIRE SPLIT REGROWTH', 'HYDRA');
          const targetX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, playerPos.x));
          const targetY = Math.max(layout.safeTopY + 32, Math.min(layout.safeBottomY, playerPos.y));
          boss.facing = targetX >= boss.x ? 1 : -1;

          // Two primary toxic mire pods that each split into 2 secondary regenerating pods on detonation!
          const spreadX = Math.max(70, 115 * layout.arenaScale);
          spawnHydraMirePod(targetX, targetY, 138, 38, 0);
          pendingStrikes.push({
            delay: 14,
            fn: () => {
              const liveP = getPlayerPos();
              const side = liveP.x >= vw * 0.5 ? -1 : 1;
              spawnHydraMirePod(liveP.x + side * spreadX, liveP.y - 36 * layout.arenaScale, 128, 36, 0);
            }
          });
          boss.actionPayload = { originX: boss.x, originY: boss.y, targetX, targetY, intensity };

        } else if (attackName === 'VENOM_DELUGE') {
          switchBank('venomDeluge', true);
          window.WPBossAudio.roar();
          setReadout('TRI-HEAD VENOM DELUGE', 'MIASMA');
          const heads = hydraHeadOrigins();
          const centerAim = Math.atan2(playerPos.y - heads[1].y, playerPos.x - heads[1].x);
          hydraVenomDeluge.active = true;
          hydraVenomDeluge.maxLife = 104;
          hydraVenomDeluge.life = 104;
          hydraVenomDeluge.centerAim = centerAim;
          hydraVenomDeluge.emitStep = -1;
          hydraVenomDeluge.burstSize = activeBurst;
          hydraVenomDeluge.speed = activeSpd;
          addScreenShake(7 * layout.arenaScale, 12);
          setFlash(0.48, heads[1].x, heads[1].y);
          boss.actionPayload = { intensity };

        // ============================================================
        // GRIFFIN PATTERNS (2x Mobile-Adaptive + Exact Kinematic Telegraphs)
        // ============================================================
        } else if (attackName === 'TALON_LUNGE') {
          switchBank('talon', true);
          window.WPBossAudio.windup();
          setReadout('TALON LUNGE', 'STOOP');
          const startX = boss.x;
          const startY = boss.y;
          const ext = extendToViewportEdge(startX, startY, mouseX, mouseY);
          const lungeDist = Math.min(Math.max(160 * layout.arenaScale, Math.hypot(mouseX - startX, mouseY - startY) + 60), vw * 0.56);
          const endX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, startX + ext.ux * lungeDist));
          const endY = Math.max(layout.safeTopY, Math.min(layout.safeBottomY, startY + ext.uy * lungeDist));
          boss.facing = endX >= startX ? 1 : -1;
          spawnLaneTelegraph(startX, startY, ext.x2, ext.y2, laneSpd * 1.12, 72, (tg) => {
            window.WPBossAudio.slash();
            addScreenShake(12 * layout.arenaScale, 16);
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
          const wingO = originAt(0.06, -0.04);
          const baseAngle = Math.atan2(mouseY - wingO.y, mouseX - wingO.x);
          boss.facing = Math.cos(baseAngle) >= 0 ? 1 : -1;
          const fan = layout.isPortraitMobile ? [-0.36, -0.18, 0, 0.18, 0.36] : [-0.42, -0.21, 0, 0.21, 0.42];
          for (let i = 0; i < fan.length; i++) {
            const a = baseAngle + fan[i];
            const reach = Math.hypot(vw, vh) * 0.92;
            const x2 = wingO.x + Math.cos(a) * reach;
            const y2 = wingO.y + Math.sin(a) * reach;
            pendingStrikes.push({
              delay: i * 4,
              fn: () => {
                spawnLaneTelegraph(wingO.x, wingO.y, x2, y2, laneSpd * 1.0, 46, (tg) => {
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
          const targetX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, mouseX));
          const targetY = Math.max(layout.safeTopY + 28, Math.min(layout.safeBottomY, mouseY));
          boss.facing = targetX >= boss.x ? 1 : -1;
          spawnCircleTelegraph(targetX, targetY, 150, 40, (tg) => {
            window.WPBossAudio.slam();
            addScreenShake(16 * layout.arenaScale, 20);
            setFlash(0.95, tg.cx, tg.cy);
            canvas.classList.add('boss-hit-flash');
            setTimeout(() => canvas.classList.remove('boss-hit-flash'), 180);
            const count = layout.isPortraitMobile ? 10 : 14;
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2;
              const spd = (i % 2 === 0 ? 6.4 : 4.5) * speedScale;
              spawnProjectile(tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 34, i % 4, 9, 230, false);
            }
          });
          boss.actionPayload = { originX: boss.x, originY: boss.y, targetX, targetY, intensity };

        } else if (attackName === 'ROAR_BURST') {
          switchBank('roar', true);
          window.WPBossAudio.roar();
          setReadout('ROAR BURST', 'HERALD');
          spawnCircleTelegraph(boss.x, boss.y, 185, 30, (tg) => {
            addScreenShake(10 * layout.arenaScale, 14);
            setFlash(0.65, tg.cx, tg.cy);
            for (let ring = 0; ring < 2; ring++) {
              const count = layout.isPortraitMobile ? 10 : 12;
              const twist = ring * 0.26;
              for (let i = 0; i < count; i++) {
                const a = twist + (i / count) * Math.PI * 2;
                const spd = (4.6 + ring * 1.4) * speedScale;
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
          const holdActiveFx =
            (boss.state === 'FLAMETHROWER' && flameStream.active) ||
            (boss.state === 'SOLAR_DIVE' && phoenixSlash.active) ||
            (boss.state === 'VENOM_DELUGE' && hydraVenomDeluge.active) ||
            (boss.state === 'TAIL_WHIP' && hydraTailSlash.active);

          if (boss.state === 'SOLAR_DIVE' && phoenixSlash.active) {
            // Sync sprite frames directly to Track -> Lock/Dodge -> Cleave -> Uncoil lifecycle
            if (phoenixSlash.t < 0.74) {
              boss.frameIdx = phoenixSlash.t < 0.36 ? 0 : 1;
            } else if (phoenixSlash.t < 0.86) {
              boss.frameIdx = Math.min(5, 2 + Math.floor(((phoenixSlash.t - 0.74) / 0.12) * 4));
            } else {
              boss.frameIdx = Math.min(totalFrames - 1, 6 + Math.floor(((phoenixSlash.t - 0.86) / 0.14) * Math.max(1, totalFrames - 6)));
            }
          } else if (boss.frameIdx < totalFrames - 1) {
            boss.frameIdx++;
            // Loop active roaring breath frames smoothly while flamethrower or venom deluge is firing
            if (
              ((boss.state === 'FLAMETHROWER' && flameStream.active) ||
                (boss.state === 'VENOM_DELUGE' && hydraVenomDeluge.active)) &&
              boss.frameIdx > 5
            ) {
              boss.frameIdx = 2;
            }
          } else if (!holdActiveFx) {
            boss.state = 'IDLE';
            boss.scale = 1;
            boss.tilt = 0;
            boss.attackCooldown = Math.round(Math.max(48, 92 - encounterTime * 0.12) * ATTACK_COOLDOWN_SCALE);
            setReadout('IDLE');
            switchBank('idle', true);
            return;
          }
        }

        if (boss.state === 'REVIVE_SUPERNOVA') {
          if (boss.frameIdx <= 1) {
            // Shrink into smoldering ash ember before revival burst
            boss.scale += (0.58 - boss.scale) * Math.min(1, 0.14 * step);
            boss.tilt = Math.sin(attackClock * 0.35) * 0.06;
          } else if (boss.frameIdx >= 2 && boss.frameIdx <= 4) {
            // Blazing supernova expansion on rebirth!
            boss.scale += (1.18 - boss.scale) * Math.min(1, 0.24 * step);
            boss.tilt *= 0.8;
          } else {
            boss.scale += (1 - boss.scale) * Math.min(1, 0.14 * step);
            boss.tilt *= 0.84;
          }
        } else if (boss.state === 'FLAMETHROWER') {
          boss.scale += (1.06 - boss.scale) * Math.min(1, 0.12 * step);
          boss.tilt = Math.sin(attackClock * 0.2) * 0.04;
        } else if (boss.state === 'SOLAR_DIVE' && phoenixSlash.active) {
          // 3-stage Ember Sentinel Talon Cleave: Track (0..0.36) -> Lock & Dodge Window (0.36..0.74) -> Locked Cleave (0.74..0.86) -> Uncoil
          const dt = window.wpDt || step / 60;
          const sc = Math.max(0.62, layout.arenaScale);
          phoenixSlash.t += dt / 1.75;

          if (phoenixSlash.t < 0.36) {
            // Stage 1: TRACK — follow live player position smoothly
            phoenixSlash.stage = 'track';
            phoenixSlash.locked = false;
            const liveP = getPlayerPos();
            const trackLerp = 1 - Math.exp(-7.5 * dt);
            phoenixSlash.targetX += (Math.max(layout.safePadX, Math.min(vw - layout.safePadX, liveP.x)) - phoenixSlash.targetX) * trackLerp;
            phoenixSlash.targetY += (Math.max(layout.safeTopY + 24, Math.min(layout.safeBottomY, liveP.y)) - phoenixSlash.targetY) * trackLerp;
            const fd = phoenixSlash.targetX >= boss.x ? 1 : -1;
            phoenixSlash.facingDir = fd;
            boss.facing = fd;
            phoenixSlash.targetBossX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, phoenixSlash.targetX - fd * 150 * sc));
            phoenixSlash.targetBossY = Math.max(layout.safeTopY + layout.dispH * 0.2, Math.min(layout.safeBottomY - 30, phoenixSlash.targetY - 58 * sc));
            const moveLerp = 1 - Math.exp(-0.14 * 60 * dt);
            boss.x += (phoenixSlash.targetBossX - boss.x) * moveLerp;
            boss.y += (phoenixSlash.targetBossY - boss.y) * moveLerp;
            phoenixSlash.lockedAngle = Math.atan2(phoenixSlash.targetY - boss.y, phoenixSlash.targetX - boss.x);
            boss.scale = 1 + (phoenixSlash.t / 0.36) * 0.04;
            boss.tilt = -fd * 0.08 * (phoenixSlash.t / 0.36);
          } else if (phoenixSlash.t < 0.74) {
            // Stage 2: LOCK & DODGE PERIOD (~0.665s fair dodge window — zero re-tracking!)
            if (!phoenixSlash.locked) {
              phoenixSlash.locked = true;
              phoenixSlash.stage = 'lock';
              phoenixSlash.lockedCX = phoenixSlash.targetBossX;
              phoenixSlash.lockedCY = phoenixSlash.targetBossY;
              phoenixSlash.lockedAngle = Math.atan2(phoenixSlash.targetY - phoenixSlash.lockedCY, phoenixSlash.targetX - phoenixSlash.lockedCX);
              boss.facing = Math.cos(phoenixSlash.lockedAngle) >= 0 ? 1 : -1;
              setReadout('TALON CLEAVE', 'LOCKED!');
            }
            const settleLerp = 1 - Math.exp(-0.28 * 60 * dt);
            boss.x += (phoenixSlash.lockedCX - boss.x) * settleLerp;
            boss.y += (phoenixSlash.lockedCY - boss.y) * settleLerp;
            const lp = clamp01((phoenixSlash.t - 0.36) / 0.38);
            boss.scale = 1.04 + lp * 0.06;
            boss.tilt = -phoenixSlash.facingDir * (0.08 + lp * 0.08);
          } else if (phoenixSlash.t < 0.86) {
            // Stage 3: EXECUTE instant 3-talon curved flame cleave strictly along LOCKED arc!
            phoenixSlash.stage = 'cleave';
            const lp = (phoenixSlash.t - 0.74) / 0.12;
            const sWave = Math.sin(lp * Math.PI);
            boss.scale = 1.10 + sWave * 0.07;
            boss.tilt = phoenixSlash.facingDir * (0.16 * sWave);
            if (phoenixSlash.slicesSpawned < 0) {
              boss.x = phoenixSlash.lockedCX;
              boss.y = phoenixSlash.lockedCY;
              window.WPBossAudio.slash();
              addScreenShake(22 * layout.arenaScale, 20);
              setFlash(0.82, phoenixSlash.targetX, phoenixSlash.targetY);
              phoenixSlash.trails.push({
                cx: phoenixSlash.lockedCX, cy: phoenixSlash.lockedCY, r: 166 * sc,
                aStart: phoenixSlash.lockedAngle - 0.68, aEnd: phoenixSlash.lockedAngle + 0.68,
                life: 24, max: 24, color: '#FFF2A6'
              });
              phoenixSlash.trails.push({
                cx: phoenixSlash.lockedCX, cy: phoenixSlash.lockedCY, r: 196 * sc,
                aStart: phoenixSlash.lockedAngle - 0.62, aEnd: phoenixSlash.lockedAngle + 0.62,
                life: 20, max: 20, color: '#FF7024'
              });
            }
            const sliceUpTo = Math.min(phoenixSlash.totalSlices - 1, Math.floor(lp * phoenixSlash.totalSlices));
            for (let si = phoenixSlash.slicesSpawned + 1; si <= sliceUpTo; si++) {
              executeCurvedCleaveSlice(si, phoenixSlash.totalSlices, phoenixSlash.lockedCX, phoenixSlash.lockedCY, phoenixSlash.lockedAngle, 'burn', [132, 164, 196]);
              phoenixSlash.slicesSpawned = si;
            }
          } else {
            // Stage 4: Smooth uncoil back into idle hover
            phoenixSlash.stage = 'uncoil';
            const rp = clamp01((phoenixSlash.t - 0.86) / 0.14);
            const rem = 1 - rp * rp * (3 - 2 * rp);
            boss.scale = 1 + rem * 0.05;
            boss.tilt *= 0.84;
          }
          if (phoenixSlash.t >= 1.0) {
            phoenixSlash.active = false;
            phoenixSlash.stage = 'none';
            phoenixSlash.locked = false;
          }
        } else if (boss.state === 'TAIL_WHIP' && hydraTailSlash.active) {
          // Grounded serpentine coil & instant barbed-tail crescent cleave
          const dt = window.wpDt || step / 60;
          hydraTailSlash.t += dt / 1.15;
          if (hydraTailSlash.t < 0.44) {
            const cp = clamp01(hydraTailSlash.t / 0.32);
            boss.tilt = -boss.facing * 0.11 * cp;
            boss.scale = 1 + cp * 0.04;
          } else if (hydraTailSlash.t < 0.64) {
            const lp = (hydraTailSlash.t - 0.44) / 0.20;
            boss.tilt = boss.facing * 0.12 * Math.sin(lp * Math.PI);
            if (hydraTailSlash.slicesSpawned < 0) {
              window.WPBossAudio.slash();
              addScreenShake(16 * layout.arenaScale, 16);
              setFlash(0.66, hydraTailSlash.arcCX, hydraTailSlash.arcCY);
              const sc = Math.max(0.62, layout.arenaScale);
              hydraTailSlash.trails.push({
                cx: hydraTailSlash.arcCX, cy: hydraTailSlash.arcCY, r: 175 * sc,
                aStart: hydraTailSlash.baseAngle - 0.72, aEnd: hydraTailSlash.baseAngle + 0.72,
                life: 24, max: 24, color: '#8BFFB2'
              });
            }
            const sliceUpTo = Math.min(hydraTailSlash.totalSlices - 1, Math.floor(lp * hydraTailSlash.totalSlices));
            for (let si = hydraTailSlash.slicesSpawned + 1; si <= sliceUpTo; si++) {
              executeCurvedCleaveSlice(
                si,
                hydraTailSlash.totalSlices,
                hydraTailSlash.arcCX,
                hydraTailSlash.arcCY,
                hydraTailSlash.baseAngle,
                'poison',
                [142, 174, 206]
              );
              hydraTailSlash.slicesSpawned = si;
            }
          } else {
            boss.tilt *= 0.84;
            boss.scale += (1 - boss.scale) * 0.16;
          }
          if (hydraTailSlash.t >= 1.0) {
            hydraTailSlash.active = false;
          }
        } else if (boss.state === 'CLAW_STOMP') {
          // Grounded Hydra Mire Split coil & seismic heave (NO Griffin sky-jump!)
          const pulse = boss.frameIdx >= 3 && boss.frameIdx <= 6 ? 1.08 : 0.96;
          boss.scale += (pulse - boss.scale) * Math.min(1, 0.18 * step);
          boss.tilt = Math.sin(attackClock * 0.24) * 0.045;
        } else if (boss.state === 'SKY_DIVE') {
          if (boss.frameIdx <= 2 && p) {
            const apexY = Math.max(layout.safeTopY, p.originY - 96 * layout.arenaScale);
            boss.y += (apexY - boss.y) * Math.min(1, 0.16 * step);
            boss.scale = 1.07;
            boss.tilt = -boss.facing * 0.08;
          } else if (boss.frameIdx >= 3 && boss.frameIdx <= 6 && p) {
            boss.x += (p.targetX - boss.x) * Math.min(1, 0.32 * step);
            boss.y += (p.targetY - boss.y) * Math.min(1, 0.32 * step);
            boss.tilt = boss.facing * 0.1;
          } else {
            boss.scale += (1 - boss.scale) * 0.18;
            boss.tilt *= 0.8;
          }
        } else if (boss.state === 'TALON_LUNGE' && p) {
          if (boss.frameIdx <= 2) {
            boss.x -= Math.cos(p.angle) * 1.1 * layout.arenaScale * step;
            boss.y -= Math.sin(p.angle) * 1.1 * layout.arenaScale * step;
            boss.tilt = -boss.facing * 0.08;
          } else if (boss.frameIdx >= 3 && boss.frameIdx <= 6) {
            boss.x += (p.endX - boss.x) * Math.min(1, 0.25 * step);
            boss.y += (p.endY - boss.y) * Math.min(1, 0.25 * step);
            boss.tilt = boss.facing * 0.1;
          } else {
            boss.tilt *= 0.84;
          }
        } else if (IS_KRAKEN) {
          const pulse = boss.frameIdx >= 2 && boss.frameIdx <= 6 ? 1.05 : 1.0;
          boss.scale += (pulse - boss.scale) * 0.18;
          boss.tilt = Math.sin(attackClock * 0.08) * 0.035;
        } else {
          const pulse = boss.frameIdx >= 3 && boss.frameIdx <= 6 ? 1.05 : 1.0;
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

        const liveP = getPlayerPos();
        if (IS_KRAKEN) {
          const cx = vw * 0.5;
          const cy = layout.homeY;
          let tx = cx;
          let ty = cy;
          if (boss.moveMode === 'gyre') {
            tx = cx + Math.cos(encounterTime * 0.45) * layout.patrolX;
            ty = cy + Math.sin(encounterTime * 0.45) * layout.patrolY;
          } else if (boss.moveMode === 'tide') {
            tx = cx + Math.sin(encounterTime * 0.42) * layout.patrolX * 1.15;
            ty = cy + Math.sin(encounterTime * 0.88) * layout.patrolY * 0.72;
          } else if (boss.moveMode === 'lissajous') {
            tx = cx + Math.sin(encounterTime * 0.5) * layout.patrolX;
            ty = cy + Math.sin(encounterTime * 0.34 + 1.1) * layout.patrolY * 1.1;
          }
          boss.x += (tx - boss.x) * Math.min(1, 0.036 * step);
          boss.y += (ty - boss.y) * Math.min(1, 0.036 * step);
          boss.facing = 1;
          boss.tilt = Math.max(-0.06, Math.min(0.06, (tx - boss.x) * 0.00045));
        } else {
          const t = encounterTime * (IS_HYDRA ? 0.62 : 0.85);
          const desiredX = Math.max(
            layout.safePadX,
            Math.min(vw - layout.safePadX, vw * 0.5 + Math.sin(t) * layout.patrolX + (liveP.x - vw * 0.5) * 0.14)
          );
          const desiredY = Math.max(
            layout.safeTopY + layout.dispH * 0.25,
            Math.min(layout.safeBottomY - layout.dispH * 0.18, layout.homeY + Math.sin(t * 2) * layout.patrolY)
          );
          boss.x += (desiredX - boss.x) * Math.min(1, 0.042 * step);
          boss.y += (desiredY - boss.y) * Math.min(1, 0.042 * step);
          boss.facing = liveP.x >= boss.x ? 1 : -1;
          boss.tilt = Math.max(-0.07, Math.min(0.07, (desiredX - boss.x) * 0.00055));
        }

        // Ember Sentinel phase-bound attack scheduling: fires the active HP-phase pattern on phase cooldown
        if (!prePhaseActive && !boss.halted && currentPhase) {
          if (encounterTime >= nextAttackTime) {
            nextAttackTime = encounterTime + currentPhase.cooldown * ATTACK_COOLDOWN_SCALE;
            if (IS_KRAKEN) {
              boss.moveMode = KRAKEN_MOVES[boss.attackIndex % KRAKEN_MOVES.length].toLowerCase();
            }
            boss.attackIndex++;
            startAttack(currentPhase.pattern, currentPhase.burst, currentPhase.speed);
          }
        }
      }

      function updateProjectilesAndTelegraphs(step) {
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

        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          p.life += step;
          const remaining = p.maxLife - p.life;

          if (p.kind === 'flamethrower') {
            // Calibrated drag so billowing 🔥 icons roar all the way out to the ASCII mouth flame reach
            const fDrag = Math.pow(0.988, step);
            p.vx *= fDrag;
            p.vy *= fDrag;
            p.driftA += 0.22 * step;
            p.x += p.vx * step * 0.65 + Math.cos(p.driftA) * 0.85 * step;
            p.y += p.vy * step * 0.65 + Math.sin(p.driftA) * 0.85 * step;
            p.rot += p.vRot * step;
            const ageRatio = clamp01(p.life / Math.max(1, p.maxLife));
            p.scale = 0.34 + (p.targetScale - 0.34) * Math.min(1, Math.pow(ageRatio, 0.72) * 1.28);
            if (ageRatio > 0.78) {
              p.el.style.opacity = String(Math.max(0, 1 - (ageRatio - 0.78) / 0.22));
            }
          } else if (p.kind === 'venom_stream') {
            // Exact Ember Sentinel billowing stream physics
            p.vx *= 0.976;
            p.vy *= 0.976;
            p.driftA += 0.22 * step;
            p.x += p.vx * step * 0.65 + Math.cos(p.driftA) * 1.25 * step;
            p.y += p.vy * step * 0.65 + Math.sin(p.driftA) * 1.25 * step - 0.42 * step;
            p.rot += p.vRot * step;
            const ageRatio = clamp01(p.life / Math.max(1, p.maxLife));
            p.scale = 0.34 + (p.targetScale - 0.34) * Math.min(1, Math.pow(ageRatio, 0.78) * 1.32);
            if (ageRatio > 0.72) {
              p.el.style.opacity = String(Math.max(0, 1 - (ageRatio - 0.72) / 0.28));
            }
          } else if (p.kind === 'claw_slash') {
            // Instant sword-slash feel: heavy friction locks the 3-talon arc in place, fades in second half
            p.vx *= 0.82;
            p.vy *= 0.82;
            p.x += p.vx * step * 0.65;
            p.y += p.vy * step * 0.65;
            p.rot += p.spin * step;
            if (remaining < 21) {
              p.fadeScale *= 0.93;
              p.el.style.opacity = String(Math.max(0, remaining / 21));
            }
          } else if (p.kind === 'zone_burst') {
            p.vx *= 0.78;
            p.vy *= 0.78;
            p.x += p.vx * step * 0.65;
            p.y += p.vy * step * 0.65;
            p.rot += p.spin * step;
            if (remaining < 19) {
              p.fadeScale *= 0.92;
              p.el.style.opacity = String(Math.max(0, remaining / 19));
            }
          } else if (p.kind === 'snap_burst') {
            p.vx *= 0.88;
            p.vy *= 0.88;
            p.x += p.vx * step * 0.65;
            p.y += p.vy * step * 0.65;
            p.rot += p.spin * step;
            p.fadeScale *= 0.96;
            if (remaining < 16) p.el.style.opacity = String(Math.max(0, remaining / 16));
          } else {
            p.x += p.vx * step;
            p.y += p.vy * step;
            p.rot += p.spin * step;
          }

          if (
            p.life >= p.maxLife ||
            p.x < -160 || p.x > vw + 160 ||
            p.y < -160 || p.y > vh + 160
          ) {
            if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
            projectiles.splice(i, 1);
            continue;
          }
          p.el.style.left = p.x.toFixed(1) + 'px';
          p.el.style.top = p.y.toFixed(1) + 'px';
          const effScale = (p.kind === 'flamethrower' || p.kind === 'venom_stream')
            ? p.scale
            : (p.fadeScale || 1.0);
          p.el.style.transform =
            'translate(-50%, -50%) rotate(' + p.rot.toFixed(1) + 'deg) scale(' + effScale.toFixed(3) + ')';
        }

        const pPos = getPlayerPos();
        for (let i = 0; i < hunters.length; i++) {
          const h = hunters[i];
          h.angle += h.speed * step;
          const anchorX = prePhaseActive ? pPos.x : boss.x;
          const anchorY = prePhaseActive ? pPos.y : boss.y;
          const radX = prePhaseActive ? Math.min(180, layout.dispW * 0.24) : layout.dispW * h.radiusFrac;
          const radY = prePhaseActive ? Math.min(180, layout.dispW * 0.24) : layout.dispH * h.radiusFrac * 0.72;
          const rx = anchorX + Math.cos(h.angle) * radX;
          const ry = anchorY + Math.sin(h.angle) * radY;
          h.el.style.left = rx.toFixed(1) + 'px';
          h.el.style.top = ry.toFixed(1) + 'px';
          h.el.style.transform = 'translate(-50%, -50%) rotate(' + ((h.angle * 180) / Math.PI).toFixed(1) + 'deg)';
          h.el.style.opacity = prePhaseActive ? '0.82' : (boss.state === 'IDLE' ? '0.64' : '0.28');
        }
      }

      /** Extracts normalized boss HP ratio (1 = full, 0 = defeated), checking MIMIC_CORE in window.game.enemies first */
      function readHostBossHpRatio(g) {
        if (!g || typeof g !== 'object') return null;
        if (Array.isArray(g.enemies)) {
          for (let i = 0; i < g.enemies.length; i++) {
            const e = g.enemies[i];
            if (!e || typeof e !== 'object') continue;
            const tag = e.type || e.id || e.name || e.kind;
            if (tag === 'MIMIC_CORE') {
              const hp = typeof e.hp === 'number' ? e.hp : e.health;
              const maxHp = typeof e.maxHp === 'number' ? e.maxHp : e.maxHealth;
              if (typeof hp === 'number' && typeof maxHp === 'number' && isFinite(hp) && isFinite(maxHp) && maxHp > 0) {
                return clamp01(hp / maxHp);
              }
            }
          }
        }
        const pairs = [
          [g.bossHp, g.bossMaxHp],
          [g.boss && g.boss.hp, g.boss && g.boss.maxHp],
          [g.boss && g.boss.health, g.boss && g.boss.maxHealth],
          [g.enemyHp, g.enemyMaxHp],
          [g.hp, g.maxHp]
        ];
        for (let i = 0; i < pairs.length; i++) {
          const hp = pairs[i][0];
          const maxHp = pairs[i][1];
          if (typeof hp === 'number' && typeof maxHp === 'number' && isFinite(hp) && isFinite(maxHp) && maxHp > 0) {
            return clamp01(hp / maxHp);
          }
        }
        return null;
      }

      /** Exact Ember Sentinel phase/HP timeline binding (window.game.time + MIMIC_CORE HP sync) */
      function updateGameState(dt) {
        const g = window.game;
        if (typeof g !== 'undefined' && g && typeof g === 'object') {
          const remoteTime = typeof g.time === 'number' && isFinite(g.time) ? g.time : 0;
          const timeElapsed = Math.max(0, remoteTime);
          const isActive = g.active === true;
          const hpRatio = readHostBossHpRatio(g);
          const hpProgress = hpRatio !== null ? clamp01(1 - hpRatio) : null;

          if (
            !isActive ||
            (remoteTime < 0.5 && (hpProgress === null || hpProgress < 0.005) && (boss.halted || !prePhaseActive))
          ) {
            if (boss.halted || !prePhaseActive || encounterTime > 0) {
              resetEncounter();
            }
            lastGameActive = false;
            return;
          }

          lastGameActive = true;
          encounterTime = hpRatio !== null
            ? Math.max(0, Math.min(TOTAL_DURATION, Math.max(timeElapsed, (1 - hpRatio) * TOTAL_DURATION)))
            : timeElapsed;

          if ((timeElapsed > 0.5 || (hpProgress !== null && hpProgress > 0.005)) && prePhaseActive) {
            startTimedPhases('Sync');
          }
          if (hpRatio !== null && hpRatio <= 0 && !boss.halted) {
            if (narrativeEl) narrativeEl.innerText = window.WPBossStory.config.defeat;
            cleanseAndHalt();
            return;
          }
        } else {
          // Standalone preview mode: auto-enter timed phases shortly after boot so arena plays immediately
          if (prePhaseActive) {
            standaloneGraceTime += dt;
            if (standaloneGraceTime >= 0.65) {
              startTimedPhases('standalone');
            }
          }
          if (timelineStarted && !prePhaseActive && !boss.halted) {
            encounterTime += dt;
          }
        }

        // Progress bar (0..100% across TOTAL_DURATION = 480, pulsing glow like Ember Sentinel)
        const percent = Math.min(100, (encounterTime / TOTAL_DURATION) * 100);
        if (progressFill) {
          progressFill.style.width = percent.toFixed(2) + '%';
          if (!prePhaseActive && !boss.halted) {
            const glowPx = (10 + Math.sin(encounterTime * 10) * 5).toFixed(1);
            progressFill.style.boxShadow = '0 0 ' + glowPx + 'px var(--accent)';
          }
        }

        // Phase transitions strictly bound to encounterTime (HP-bound / window.game.time-bound)
        if (!prePhaseActive && !boss.halted) {
          let activePhase = PHASES[0];
          let activeIdx = 0;
          for (let i = 0; i < PHASES.length; i++) {
            if (encounterTime >= PHASES[i].time) {
              activePhase = PHASES[i];
              activeIdx = i;
            }
          }

          if (currentPhase !== activePhase) {
            currentPhase = activePhase;
            lastPhaseIdx = activeIdx;
            currentBurstSize = activePhase.burst;
            currentSpeed = activePhase.speed;
            currentScaleMin = activePhase.sMin;
            currentScaleMax = activePhase.sMax;
            if (narrativeEl && activePhase.text) {
              narrativeEl.innerText = activePhase.text;
              narrativeEl.style.transform = 'skewX(' + (Math.random() * 10 - 5).toFixed(2) + 'deg)';
              setTimeout(() => { if (narrativeEl) narrativeEl.style.transform = 'none'; }, 200);
            }
          }
        }
      }

      function drawBossFrame() {
        const entry = currentFrameEntry();
        if (!entry) return;

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
        ctx.scale(IS_KRAKEN ? 1 : boss.facing, 1);

        if (IS_KRAKEN && anyDetachedTentacle()) {
          ensureKrakenSplit(entry);
          ctx.drawImage(entry.bodyCanvas, -canvas.width * 0.5, -canvas.height * 0.5, canvas.width, canvas.height);
          for (let i = 0; i < frameTentacles.length; i++) {
            const ft = frameTentacles[i];
            if (ft.mode === 'idle' && entry.partCanvases && entry.partCanvases[ft.id]) {
              ctx.drawImage(
                entry.partCanvases[ft.id],
                -canvas.width * 0.5,
                -canvas.height * 0.5,
                canvas.width,
                canvas.height
              );
            }
          }
        } else {
          ctx.drawImage(
            entry.canvas,
            -canvas.width * 0.5,
            -canvas.height * 0.5,
            canvas.width,
            canvas.height
          );
        }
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
        computeArenaLayout();
        boss.halted = false;
        canvas.style.opacity = '1';
        canvas.classList.remove('ws-shattered', 'ws-mimic-hidden');
        canvas.style.display = '';
        clearDynamicEntities();
        window.WPBossTime.reset();
        encounterTime = 0;
        attackClock = 0;
        standaloneGraceTime = 0;
        prePhaseActive = true;
        timelineStarted = false;
        currentPhase = null;
        currentBurstSize = 14;
        currentSpeed = 1.6;
        currentScaleMin = 0.24;
        currentScaleMax = 0.42;
        nextAttackTime = 1.4;
        lastPhaseIdx = -1;
        boss.x = vw * 0.5;
        boss.y = layout.homeY;
        boss.scale = 1;
        boss.tilt = 0;
        boss.state = 'IDLE';
        boss.moveMode = 'gyre';
        boss.attackCooldown = Math.round(68 * ATTACK_COOLDOWN_SCALE);
        boss.attackIndex = 0;
        setReadout('IDLE', IS_PHOENIX ? 'BLAZING' : IS_KRAKEN ? 'GYRE' : IS_HYDRA ? 'COILED' : 'SOARING');
        switchBank('idle', true);
        spawnOrbitingHunters();
        if (progressFill) {
          progressFill.style.width = '0%';
          progressFill.style.boxShadow = 'none';
        }
        window.WPBossStory.reset();
      }

      function loop(now) {
        rafId = requestAnimationFrame(loop);
        const t = window.WPBossTime.tick(now);
        if (t.paused) return;

        attackClock += t.step;
        updateGameState(t.dt);
        if (boss.halted) return;

        if (boss.state === 'IDLE') {
          updateIdleState(t.step);
        } else {
          updateAttackState(t.step);
        }

        updateFrameTentacles(t.step);
        updateProjectilesAndTelegraphs(t.step);
        drawArenaFx();
        drawBossFrame();
      }

      // Exact Ember Sentinel shatterObserver contract: ws-shattered triggers timed phases (NOT boss death!)
      const shatterObserver = new MutationObserver((mutations) => {
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'attributes' && m.attributeName === 'class') {
            if (canvas.classList.contains('ws-shattered')) {
              startTimedPhases('ws-shattered detected');
            }
          }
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
          if (prePhaseActive) startTimedPhases('cmd');
          flameStream.active = false;
          hydraVenomDeluge.active = false;
          startAttack(msg.cmd);
        }
      });

      window.__bossArenaDebug = {
        triggerAttack(pat) {
          if (boss.halted) resetEncounter();
          if (prePhaseActive) startTimedPhases('debug');
          flameStream.active = false;
          hydraVenomDeluge.active = false;
          startAttack(pat || ATTACK_ROTATION[0], currentBurstSize, currentSpeed);
        },
        getState() {
          let maxFlameDist = 0;
          for (let i = 0; i < projectiles.length; i++) {
            const pr = projectiles[i];
            if (pr.kind === 'flamethrower') {
              const d = Math.hypot(pr.x - (pr.originX || boss.x), pr.y - (pr.originY || boss.y));
              if (d > maxFlameDist) maxFlameDist = d;
            }
          }
          const bp = IS_PHOENIX ? phoenixBeakOrigin() : null;
          return {
            creature: CREATURE,
            state: boss.state,
            encounterTime,
            totalDuration: TOTAL_DURATION,
            prePhaseActive,
            phaseIndex: lastPhaseIdx,
            phasePattern: currentPhase ? currentPhase.pattern : null,
            progressWidth: progressFill ? progressFill.style.width : '0%',
            projectileCount: projectiles.length,
            flamethrowerCount: projectiles.filter((p) => p.kind === 'flamethrower').length,
            venomStreamCount: projectiles.filter((p) => p.kind === 'venom_stream').length,
            clawSlashCount: projectiles.filter((p) => p.kind === 'claw_slash').length,
            burnCount: projectiles.filter((p) => p.el && p.el.getAttribute('data-ws-debuff') === 'burn').length,
            poisonCount: projectiles.filter((p) => p.el && p.el.getAttribute('data-ws-debuff') === 'poison').length,
            telegraphCount: telegraphs.length,
            beakPos: bp ? { x: Number(bp.x.toFixed(1)), y: Number(bp.y.toFixed(1)) } : null,
            flameReach: Number(flameStream.reach.toFixed(1)),
            maxFlameDist: Number(maxFlameDist.toFixed(1)),
            slashStage: phoenixSlash.stage,
            slashLocked: phoenixSlash.locked,
            slashLockedAngle: Number(phoenixSlash.lockedAngle.toFixed(3)),
            bossX: boss.x,
            bossY: boss.y
          };
        }
      };

      initFrameTentacles();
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
