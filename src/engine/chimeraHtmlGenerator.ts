import { MONO_LINE_HEIGHT_RATIO, MONO_WIDTH_RATIO } from './atlas';
import { synthesizeAttackFrames } from './attackSynthesizer';
import {
  encodeFrameCompact,
  escapeHtmlText,
  resolveBossArenaPalette,
  safeJsonForScriptTag,
  type CompactEncodedFrame,
} from './bossHtmlGenerator';
import { synthesizeHydraAttackFrames } from './hydraAttackSynthesizer';
import { synthesizeKrakenAttackFrames } from './krakenAttackSynthesizer';
import { extractKrakenTentacleRibbons } from './krakenRig';
import { BOSS_TOTAL_DURATION } from './phaseTimeline';
import { synthesizePhoenixAttackFrames } from './phoenixAttackSynthesizer';
import { shadeToColor } from './remapper';
import type { ColorThemePreset, RebuiltFrame } from './types';

export type ChimeraFormId = 'griffin' | 'hydra' | 'kraken' | 'phoenix';

export const CHIMERA_FORMS: readonly ChimeraFormId[] = [
  'griffin',
  'hydra',
  'kraken',
  'phoenix',
] as const;

export interface ChimeraBossInput {
  creature: ChimeraFormId;
  allRebuiltFrames: RebuiltFrame[];
  theme: ColorThemePreset;
  textSetName: string;
}

export interface ChimeraHtmlOptions {
  bosses: Record<ChimeraFormId, ChimeraBossInput>;
  bossTitle?: string;
  bossSubtitle?: string;
}

export interface ChimeraPhaseSchedule {
  phase1: [ChimeraFormId, ChimeraFormId];
  phase2: [ChimeraFormId, ChimeraFormId];
  phase3: [ChimeraFormId, ChimeraFormId];
  phase4: [ChimeraFormId, ChimeraFormId];
  phase5: [ChimeraFormId, ChimeraFormId, ChimeraFormId, ChimeraFormId];
}

/**
 * Pure deterministic/randomized 5-phase schedule builder:
 * - Phases 1 & 2 cover all 4 bosses randomly mixed (2 per phase).
 * - Phases 3 & 4 build 2 stitched 2-boss mashups covering all 4 bosses randomly paired.
 * - Phase 5 activates all 4 bosses simultaneously, morphing every attack.
 */
export function buildChimeraSchedule(rng: () => number = Math.random): ChimeraPhaseSchedule {
  const shuffle = (arr: readonly ChimeraFormId[]): ChimeraFormId[] => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  const singleOrder = shuffle(CHIMERA_FORMS);
  const mashupOrder = shuffle(CHIMERA_FORMS);
  const finaleOrder = shuffle(CHIMERA_FORMS);

  return {
    phase1: [singleOrder[0], singleOrder[1]],
    phase2: [singleOrder[2], singleOrder[3]],
    phase3: [mashupOrder[0], mashupOrder[1]],
    phase4: [mashupOrder[2], mashupOrder[3]],
    phase5: [finaleOrder[0], finaleOrder[1], finaleOrder[2], finaleOrder[3]],
  };
}

/**
 * Pre-samples N well-distributed ASCII particle anchors `[nx, ny, ch, styleIdx]`
 * from a rebuilt frame for ultra-lightweight (<0.5ms/frame) particle morphing.
 * Normalized offsets `nx, ny` span [-0.46 .. 0.46] around frame center.
 */
export function sampleBossMorphParticles(
  frame: RebuiltFrame,
  theme: ColorThemePreset,
  count = 192
): Array<[number, number, string, number]> {
  const candidates: Array<[number, number, string, number, number]> = [];
  const { rows, cols, lines, shades } = frame;

  for (let r = 0; r < rows; r++) {
    const chars = Array.from(lines[r] ?? '');
    for (let c = 0; c < cols; c++) {
      const shade = shades[r * cols + c] ?? 0;
      const ch = chars[c] ?? ' ';
      if (shade <= 0.08 || ch === ' ') continue;
      const nx = Number((((c + 0.5) / Math.max(1, cols) - 0.5) * 0.92).toFixed(3));
      const ny = Number((((r + 0.5) / Math.max(1, rows) - 0.5) * 0.92).toFixed(3));
      const hex = shadeToColor(shade, theme);
      const stopIdx = theme.palette.indexOf(hex);
      const angle = Math.atan2(ny, nx);
      candidates.push([nx, ny, ch, stopIdx >= 0 ? stopIdx : 3, angle]);
    }
  }

  if (candidates.length === 0) {
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return [
        Number((Math.cos(a) * 0.25).toFixed(3)),
        Number((Math.sin(a) * 0.25).toFixed(3)),
        '✦',
        3,
      ];
    });
  }

  // Uniform stride selection across the whole silhouette, then sort by angle
  // so morph particle trajectories swirl cohesively instead of randomly tangling.
  const sampled: Array<[number, number, string, number, number]> = [];
  const step = candidates.length / count;
  for (let i = 0; i < count; i++) {
    const idx = Math.min(candidates.length - 1, Math.floor(i * step));
    sampled.push(candidates[idx]);
  }
  sampled.sort((a, b) => a[4] - b[4]);
  return sampled.map(([nx, ny, ch, styleIdx]) => [nx, ny, ch, styleIdx]);
}

const CHIMERA_STORY_PHASES = [
  '"Four mythic sovereigns shatter into living glyphs… behold the Shapeshifter!"',
  '"Phase I — Two ancients awaken from the swirling text storm!"',
  '"Watch every character dissolve and reweave into a fresh predator!"',
  '"Phase II — The remaining two titans tear free from the glyph swarm!"',
  '"Griffin, Hydra, Kraken, Phoenix—none of them truly leave the arena!"',
  '"Still standing after all four forms? Then witness forbidden fusion!"',
  '"Phase III — Two random sovereigns STITCHED together along one blazing seam!"',
  '"Double attacks from both fused halves—read two bosses at once!"',
  '"The suture crackles! Left half strikes while the right half erupts!"',
  '"Phase IV — A second stitched abomination weaves itself from living runes!"',
  '"Two titans sewn spine-to-spine—flamethrower, whiplash, venom, and gale collide!"',
  '"Every glyph strains against its seam… the final convergence begins!"',
  '"Phase V — ALL FOUR BOSSES AT ONCE, shifting form with EVERY SINGLE ATTACK!"',
  '"Four silhouettes, one storm—survive the infinite ASCII metamorphosis!"',
  '"Seven minutes inside the singularity… all four sovereigns dissolve into peace."',
];

function sampleIndices(length: number, targetCount: number): number[] {
  if (length <= 0) return [];
  const out: number[] = [];
  for (let i = 0; i < targetCount; i++) {
    out.push(Math.min(length - 1, Math.round((i / Math.max(1, targetCount - 1)) * (length - 1))));
  }
  return out;
}

/**
 * Generates a 100% standalone, self-contained HTML5 Canvas 5-Phase Shapeshifting Chimera Boss
 * merging Griffin, Hydra, Kraken, and Solar Phoenix with:
 * - Phases 1 & 2: All 4 bosses randomly mixed (2 per phase)
 * - Phases 3 & 4: Stitched 2-boss mashups with glowing suture seam + simultaneous DOUBLE ATTACKS
 * - Phase 5: All 4 bosses simultaneously + morphing into a different boss on EVERY attack
 * - Ultra-lightweight (<0.5ms/frame) rearranging ASCII particle morph animations
 * - 2x mobile-adaptive layout, -20% icon speed, +20% attack cooldown, False Phoenix story HUD
 */
export function generateChimeraBossHtml(options: ChimeraHtmlOptions): string {
  const bossTitle = (options.bossTitle ?? 'Chimera Singularity').trim() || 'Chimera Singularity';
  const bossSubtitle =
    (options.bossSubtitle ?? 'Five-Phase Fourfold Shapeshifter').trim() ||
    'Five-Phase Fourfold Shapeshifter';

  const formPayloads: Record<
    ChimeraFormId,
    {
      label: string;
      accentHex: string;
      accentBrightHex: string;
      accentRgb: string;
      dangerHex: string;
      dangerRgb: string;
      inks: [string, string, string, string, string, string];
      refCols: number;
      refRows: number;
      srcCols: number;
      srcRows: number;
      idle: CompactEncodedFrame[];
      attack: CompactEncodedFrame[];
      particles: Array<[number, number, string, number]>;
      krakenRibbons?: ReturnType<typeof extractKrakenTentacleRibbons>;
    }
  > = {} as never;

  const formLabels: Record<ChimeraFormId, string> = {
    griffin: 'GRIFFIN',
    hydra: 'HYDRA',
    kraken: 'KRAKEN',
    phoenix: 'PHOENIX',
  };

  for (const id of CHIMERA_FORMS) {
    const input = options.bosses[id];
    if (!input || input.allRebuiltFrames.length === 0) {
      throw new Error(`Chimera generator requires rebuilt frames for ${id}.`);
    }
    const palette = resolveBossArenaPalette(input.theme);
    const idleIndices = sampleIndices(input.allRebuiltFrames.length, 8);
    const idleFrames = idleIndices.map((idx) => input.allRebuiltFrames[idx]);

    let fullAtk: RebuiltFrame[];
    if (id === 'phoenix') {
      fullAtk = synthesizePhoenixAttackFrames(input.allRebuiltFrames, 'phoenix-flamethrower', false);
    } else if (id === 'kraken') {
      fullAtk = synthesizeKrakenAttackFrames(input.allRebuiltFrames, 'kraken-tentacle-lash', false);
    } else if (id === 'hydra') {
      fullAtk = synthesizeHydraAttackFrames(input.allRebuiltFrames, 'hydra-tri-bite', false);
    } else {
      fullAtk = synthesizeAttackFrames(input.allRebuiltFrames, 'atk-talon-lunge', false);
    }

    const atkIndices = [0, 2, 3, 4, 6, 9].filter((i) => i < fullAtk.length);
    const atkFrames = atkIndices.map((i) => fullAtk[i]);

    const encodedIdle = idleFrames.map((f) => encodeFrameCompact(f, input.theme));
    const encodedAtk = atkFrames.map((f) => encodeFrameCompact(f, input.theme));
    const particles = sampleBossMorphParticles(idleFrames[0], input.theme, 192);
    const krakenRibbons =
      id === 'kraken' ? extractKrakenTentacleRibbons(idleFrames[0], input.theme, 14) : undefined;

    formPayloads[id] = {
      label: formLabels[id],
      accentHex: palette.accentHex,
      accentBrightHex: palette.accentBrightHex,
      accentRgb: palette.accentRgb,
      dangerHex: palette.dangerHex,
      dangerRgb: palette.dangerRgb,
      inks: palette.inkColors,
      refCols: atkFrames[0]?.cols ?? idleFrames[0].cols,
      refRows: atkFrames[0]?.rows ?? idleFrames[0].rows,
      srcCols: idleFrames[0].cols,
      srcRows: idleFrames[0].rows,
      idle: encodedIdle,
      attack: encodedAtk,
      particles,
      krakenRibbons,
    };
  }

  const chimeraPayload = {
    meta: {
      creature: 'chimera',
      title: bossTitle,
      subtitle: bossSubtitle,
      monoWidthRatio: MONO_WIDTH_RATIO,
      monoLineHeightRatio: MONO_LINE_HEIGHT_RATIO,
      forms: CHIMERA_FORMS,
      totalDuration: BOSS_TOTAL_DURATION,
    },
    forms: formPayloads,
  };

  const storyConfig = {
    slug: bossTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    isLight: false,
    intro: `"Four mythic legends converge—behold the five-phase wrath of ${bossTitle}!"`,
    defeat: '"All four forms scatter into quiet sparks… the Chimera Singularity falls silent…"',
    phases: CHIMERA_STORY_PHASES,
    extra: {},
    autoCycleSec: 0,
  };

  const escapedTitle = escapeHtmlText(bossTitle);
  const escapedSubtitle = escapeHtmlText(bossSubtitle);
  const escapedIntro = escapeHtmlText(storyConfig.intro);
  const encodedPayloadJson = safeJsonForScriptTag(chimeraPayload);
  const storyConfigJson = safeJsonForScriptTag(storyConfig);

  const faviconSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#07040C"/><polygon points="32,8 56,32 32,56 8,32" fill="none" stroke="#F59E0B" stroke-width="3.5"/><circle cx="32" cy="32" r="9" fill="#38BDF8"/></svg>`
  );

  return `<!DOCTYPE html>
<html lang="en" data-boss-load="loading">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapedTitle} — ${escapedSubtitle}</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${faviconSvg}" />
  <style>
    :root {
      --bg-center: #1E0D28;
      --bg-edge: #050208;
      --accent: #FF9A3C;
      --accent-bright: #FFF3C4;
      --accent-rgb: 255, 154, 60;
      --hud-accent-rgb: 255, 154, 60;
      --danger: #F43F5E;
      --danger-rgb: 244, 63, 94;
      --hud-text: #F8F4FF;
      --hud-subtle: rgba(214, 198, 240, 0.78);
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
        radial-gradient(circle at 18% 22%, rgba(var(--accent-rgb), 0.14) 0%, transparent 46%),
        radial-gradient(circle at 82% 78%, rgba(var(--danger-rgb), 0.11) 0%, transparent 48%);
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
      z-index: 25;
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
          rgba(255, 255, 255, 0.025) 3px,
          rgba(255, 255, 255, 0.025) 4px
        ),
        radial-gradient(circle at center, transparent 42%, rgba(4, 1, 8, 0.86) 100%);
      z-index: 90;
    }

    #flash-veil {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 95;
      background: radial-gradient(
        circle at var(--flash-x) var(--flash-y),
        rgba(var(--accent-rgb), calc(var(--flash) * 0.65)) 0%,
        rgba(var(--danger-rgb), calc(var(--flash) * 0.28)) 40%,
        transparent 74%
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
      transition: opacity 0.18s ease;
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
      box-shadow: 0 0 16px rgba(var(--accent-rgb), 0.28);
      transform-origin: top center;
    }

    .telegraph.lane .telegraph-fill {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.14), rgba(var(--danger-rgb), 0.36));
      transform-origin: top center;
      transform: scaleY(0);
    }

    .telegraph.instant {
      border: 2px dashed rgba(var(--danger-rgb), 0.75);
      border-radius: 6px;
      background: rgba(var(--danger-rgb), 0.12);
      transform-origin: top center;
      animation: instantWarn 0.32s ease-in-out infinite alternate;
    }

    .telegraph.instant .telegraph-fill {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(var(--accent-rgb), 0.12), rgba(var(--danger-rgb), 0.28));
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
    }

    .telegraph.circle {
      border-radius: 50%;
      border: 2px solid rgba(var(--danger-rgb), 0.92);
      background: radial-gradient(circle, rgba(var(--accent-rgb), 0.22) 0%, rgba(var(--danger-rgb), 0.14) 64%, transparent 100%);
      box-shadow: 0 0 28px rgba(var(--danger-rgb), 0.36);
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
      text-shadow: 0 2px 10px rgba(0, 0, 0, 0.7);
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
      letter-spacing: 0.14em;
      color: var(--accent-bright);
      text-transform: uppercase;
    }

    #timer-container {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      width: min(540px, calc(100vw - 48px));
      pointer-events: none;
      z-index: 110;
    }

    #phase-pips {
      display: flex;
      justify-content: space-between;
      margin-bottom: 5px;
      font-family: 'Courier New', ui-monospace, monospace;
      font-size: 9px;
      letter-spacing: 0.14em;
      color: var(--hud-subtle);
      text-transform: uppercase;
    }

    #phase-pips span.active {
      color: var(--accent-bright);
      font-weight: 700;
    }

    #progress-bar-bg {
      width: 100%;
      height: 5px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(var(--accent-rgb), 0.35);
      border-radius: 999px;
      overflow: hidden;
    }

    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #E5B24C, #4CE69A, #2EE6D6, #FF832B, #FFF0A8);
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
      text-shadow: 0 0 24px rgba(var(--accent-rgb), 0.72);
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
      background: rgba(255, 255, 255, 0.12);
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

    @media (max-width: 640px) {
      #boss-plate { top: 10px; left: 12px; max-width: 56vw; }
      #boss-plate .plate-title { font-size: 11px; letter-spacing: 0.14em; }
      #boss-plate .plate-sub { font-size: 9px; letter-spacing: 0.06em; }
      #pattern-readout { top: 10px; right: 12px; }
      #pattern-readout .ro-label { font-size: 8px; }
      #pattern-readout .ro-val { font-size: 10px; margin: 1px 0 5px; }
      #timer-container { bottom: 10px; width: calc(100vw - 24px); }
      #phase-pips { font-size: 8px; letter-spacing: 0.06em; }
    }

    @media (max-height: 480px) and (orientation: landscape) {
      #boss-plate { top: 8px; left: 14px; }
      #boss-plate .plate-title { font-size: 11px; }
      #boss-plate .plate-sub { display: none; }
      #pattern-readout { top: 8px; right: 14px; }
      #pattern-readout .ro-val { font-size: 10px; margin: 1px 0 4px; }
      #timer-container { bottom: 8px; width: min(440px, 64vw); }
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
      border: none !important;
      box-shadow: none !important;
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
      border: none !important;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace !important;
      font-size: clamp(0.9rem, min(1.85vw, 3.1vh), 1.32rem) !important;
      line-height: 1.48 !important;
      font-weight: 600 !important;
      letter-spacing: 0.03em !important;
      text-align: center !important;
      white-space: normal !important;
      overflow-wrap: break-word !important;
      color: #f5f1e8 !important;
      text-shadow: 0 2px 6px rgba(0, 0, 0, 0.96), 0 0 14px rgba(0, 0, 0, 0.92), 0 0 24px rgba(var(--hud-accent-rgb, 255, 154, 60), 0.38) !important;
      transition: opacity 0.7s ease, color 0.35s ease !important;
    }
    #narrative[data-typing="1"]::after {
      content: "▍";
      display: inline-block;
      margin-left: 3px;
      color: rgba(var(--hud-accent-rgb, 255, 154, 60), 0.95);
      animation: wpStoryCaret 0.72s steps(1, end) infinite;
    }
    @keyframes wpStoryCaret {
      0%, 49% { opacity: 0.95; }
      50%, 100% { opacity: 0.08; }
    }
    @media (max-width: 640px) {
      #narrative-container { bottom: clamp(50px, 10vh, 92px) !important; width: 92vw !important; max-width: 92vw !important; }
      #narrative { font-size: clamp(0.76rem, min(3.7vw, 3.0vh), 1.02rem) !important; line-height: 1.38 !important; }
    }
    @media (max-height: 480px) and (orientation: landscape) {
      #narrative-container { bottom: clamp(28px, 8vh, 54px) !important; width: min(82vw, 760px) !important; }
      #narrative { font-size: clamp(0.72rem, min(2.4vh, 2.6vw), 0.94rem) !important; line-height: 1.3 !important; }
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
      var writingInternal = false;
      var rawDesc = null;
      var speakSeq = 0;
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
          if (desc.textContent && desc.textContent.set) desc.textContent.set.call(node, text);
          else node.nodeValue = text;
        } finally {
          writingInternal = false;
        }
      }

      function triggerSpeakRoarAndJiggle(text, seq) {
        var nowSec = ((window.performance && performance.now) ? performance.now() : Date.now()) / 1000;
        if (nowSec - lastSpeakAt < 0.42) return;
        lastSpeakAt = nowSec;
        try {
          window.dispatchEvent(new CustomEvent('wp-boss-speak', { detail: { slug: CFG.slug, text: text, seq: seq } }));
        } catch (_) {}
      }

      function ensureLoop() {
        if (rafId) return;
        lastStamp = (window.performance && performance.now) ? performance.now() : Date.now();
        rafId = requestAnimationFrame(step);
      }

      function startTyping(text) {
        var target = String(text == null ? '' : text).replace(/\\s+/g, ' ').trim();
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
        triggerSpeakRoarAndJiggle(target, speakSeq++);
        ensureLoop();
      }

      function step(now) {
        rafId = requestAnimationFrame(step);
        if (!el || !el.isConnected) { bind(); if (!el) return; }
        var stamp = typeof now === 'number' ? now : Date.now();
        var dt = Math.max(0, Math.min(0.1, (stamp - lastStamp) / 1000));
        lastStamp = stamp;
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
          try { Object.defineProperty(node, 'innerText', { configurable: true, enumerable: true, get: readFull, set: intercept }); } catch (_) {}
          try { Object.defineProperty(node, 'textContent', { configurable: true, enumerable: true, get: readFull, set: intercept }); } catch (_) {}
        }
        if (CFG.intro && !currentFull) startTyping(CFG.intro);
        else ensureLoop();
      }

      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
      else bind();

      window.WPBossStory = {
        config: CFG,
        say: startTyping,
        getCurrentLine: function () { return currentFull; },
        getPhaseLine: function (idx) { return CFG.phases[Math.max(0, Math.min(CFG.phases.length - 1, idx))]; },
        reset: function () { currentFull = ''; shownLen = 0; typingActive = false; if (CFG.intro) startTyping(CFG.intro); }
      };
    })();
  </script>
</head>
<body data-ws-mimic-boss="true" data-chimera-phase="1">
  <div id="loading-screen">
    <div id="loading-sigil" aria-hidden="true">❖</div>
    <div id="loading-title">${escapedTitle}</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status">WEAVING 4 MYTHIC SOVEREIGNS...</div>
  </div>

  <div id="boss-plate">
    <div class="plate-title">${escapedTitle}</div>
    <div class="plate-sub" id="plate-sub">${escapedSubtitle}</div>
  </div>

  <aside id="pattern-readout">
    <p class="ro-label">PHASE</p>
    <p class="ro-val" id="phase-readout">PHASE 1/5</p>
    <p class="ro-label">ACTIVE FORM</p>
    <p class="ro-val" id="form-readout">INITIALIZING</p>
    <p class="ro-label">PATTERN</p>
    <p class="ro-val" id="attack-readout">IDLE</p>
  </aside>

  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="overlay"></div>
  <div id="flash-veil"></div>

  <div id="narrative-container">
    <div id="narrative">${escapedIntro}</div>
  </div>

  <div id="timer-container">
    <div id="phase-pips">
      <span data-pip="1" class="active">I · TWIN</span>
      <span data-pip="2">II · TWIN</span>
      <span data-pip="3">III · MASHUP</span>
      <span data-pip="4">IV · MASHUP</span>
      <span data-pip="5">V · FOURFOLD</span>
    </div>
    <div id="progress-bar-bg"><div id="progress-bar-fill"></div></div>
  </div>

  <!-- Preload Handshake, Delta-Time Clock & Audio -->
  <script>
    (function () {
      const root = document.documentElement;
      const screen = document.getElementById('loading-screen');
      const fill = document.getElementById('loading-bar-fill');
      const statusEl = document.getElementById('loading-status');
      window.WPBossLoading = {
        ready: false,
        setProgress(p) { if (fill) fill.style.width = Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%'; },
        setStatus(s) { if (statusEl) statusEl.textContent = s; },
        finish() {
          if (this.ready) return;
          this.ready = true;
          this.setProgress(1);
          root.setAttribute('data-boss-load', 'ready');
          if (screen) screen.classList.add('done');
        }
      };

      let last = 0;
      window.wpStep = 1;
      window.WPBossTime = {
        reset() { last = 0; window.wpStep = 1; },
        tick(now) {
          const paused = Boolean(window.game && window.game.active && window.game.paused);
          if (paused) { last = now; return { paused: true, dt: 0, step: 0 }; }
          if (!last) { last = now; return { paused: false, dt: 1 / 60, step: 1 }; }
          const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000));
          last = now;
          const step = dt * 60;
          window.wpStep = step;
          return { paused: false, dt, step };
        }
      };

      let ac = null;
      function beep(freq, dur, type, vol) {
        try {
          if (!ac) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            ac = new Ctx();
          }
          if (ac.state === 'suspended') ac.resume();
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = type || 'sawtooth';
          osc.frequency.setValueAtTime(freq, ac.currentTime);
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.42), ac.currentTime + dur);
          gain.gain.setValueAtTime(vol || 0.08, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start();
          osc.stop(ac.currentTime + dur);
        } catch (_) {}
      }
      window.WPBossAudio = {
        morph: () => beep(320, 0.24, 'triangle', 0.07),
        roar: () => beep(140, 0.34, 'sawtooth', 0.08),
        slam: () => beep(88, 0.28, 'sine', 0.1),
        slash: () => beep(520, 0.14, 'square', 0.05),
        windup: () => beep(210, 0.18, 'triangle', 0.06),
      };
    })();
  </script>

  <!-- Baked 4-Boss Sprite & Morph Particle Payload -->
  <script id="chimera-boss-data" type="application/json">${encodedPayloadJson}</script>

  <!-- 5-Phase Shapeshifting Chimera Engine -->
  <script>
    (function () {
      const DATA = JSON.parse(document.getElementById('chimera-boss-data').textContent);
      const FORM_IDS = DATA.meta.forms || ['griffin', 'hydra', 'kraken', 'phoenix'];

      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fxCtx = fxCanvas.getContext('2d');
      const narrativeEl = document.getElementById('narrative');
      const progressFill = document.getElementById('progress-bar-fill');
      const phaseReadoutEl = document.getElementById('phase-readout');
      const formReadoutEl = document.getElementById('form-readout');
      const attackReadoutEl = document.getElementById('attack-readout');
      const phasePipEls = Array.from(document.querySelectorAll('#phase-pips span'));

      const BASE_W = 1040;
      const BASE_H = 720;
      const BAKE_DPR = 1;
      const MONO_STACK = '"JetBrains Mono", "DejaVu Sans Mono", "Courier New", ui-monospace, monospace';

      // Global balance constants (-20% attack icon speed, +20% time between attacks)
      const ICON_SPEED_SCALE = 0.8;
      const ATTACK_COOLDOWN_SCALE = 1.2;

      canvas.width = BASE_W;
      canvas.height = BASE_H;

      let vw = Math.max(320, window.innerWidth || 1280);
      let vh = Math.max(240, window.innerHeight || 720);

      const layout = {
        vw, vh,
        isPortraitMobile: false,
        isLandscapeMobile: false,
        displayScale: 1,
        dispW: BASE_W,
        dispH: BASE_H,
        arenaScale: 1,
        safePadX: 72,
        safeTopY: 112,
        safeBottomY: 620,
        homeY: 270,
        patrolX: 180,
        patrolY: 42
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

        const arenaScale = Math.max(0.44, Math.min(1.12, Math.min(vw / 1180, vh / 700)));
        const safePadX = Math.max(28, Math.min(160, Math.round(vw * (isPortraitMobile ? 0.08 : 0.11))));
        const safeTopY = isLandscapeMobile ? 64 : isPortraitMobile ? 96 : 112;
        const safeBottomY = Math.max(safeTopY + 120, vh - (isLandscapeMobile ? 62 : isPortraitMobile ? 104 : 112));
        const homeFracY = isLandscapeMobile ? 0.45 : isPortraitMobile ? 0.35 : 0.40;
        const minBossY = safeTopY + dispH * 0.30;
        const maxBossY = Math.max(minBossY, vh * (isPortraitMobile ? 0.45 : 0.55));
        const homeY = Math.max(minBossY, Math.min(maxBossY, vh * homeFracY));

        const maxShiftX = Math.max(16, (vw - dispW * 0.72) * 0.42);
        const patrolX = Math.min(maxShiftX, vw * (isPortraitMobile ? 0.13 : 0.16));
        const patrolY = Math.max(12, Math.min(44, vh * 0.055));

        const prevVw = layout.vw || vw;
        const prevVh = layout.vh || vh;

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
          const rx = prevVw > 0 ? boss.x / prevVw : 0.5;
          const ry = prevVh > 0 ? boss.y / prevVh : homeFracY;
          boss.x = Math.max(safePadX, Math.min(vw - safePadX, rx * vw));
          boss.y = Math.max(minBossY, Math.min(safeBottomY, ry * vh));
        }
        if (typeof mouseX !== 'undefined') {
          mouseX = Math.max(12, Math.min(vw - 12, mouseX));
          mouseY = Math.max(12, Math.min(vh - 12, mouseY));
        }
      }

      // ============================================================
      // BAKE ALL 4 BOSSES (56 CANVASES TOTAL — FAST & LEAN)
      // ============================================================
      const bakedForms = {};
      const projectileCache = {};
      let fireEmojiCache = '';
      const venomEmojiCache = [];

      function bakeFrameForForm(formId, encodedFrame) {
        const form = DATA.forms[formId];
        const pad = 16;
        const wRatio = DATA.meta.monoWidthRatio || 0.62;
        const hRatio = DATA.meta.monoLineHeightRatio || 1.05;
        const refCols = form.refCols || 148;
        const refRows = form.refRows || 80;
        const fontSize = Math.max(3.6, Math.min((BASE_W - pad * 2) / (refCols * wRatio), (BASE_H - pad * 2) / (refRows * hRatio)));
        const charW = fontSize * wRatio;
        const lineH = fontSize * hRatio;
        const originX = (BASE_W - encodedFrame.w * charW) * 0.5;
        const originY = (BASE_H - encodedFrame.h * lineH) * 0.5;

        const off = document.createElement('canvas');
        off.width = BASE_W;
        off.height = BASE_H;
        const octx = off.getContext('2d');
        octx.font = '700 ' + fontSize.toFixed(2) + 'px ' + MONO_STACK;
        octx.textBaseline = 'top';
        octx.textAlign = 'left';

        const inks = form.inks;
        for (let styleIdx = 0; styleIdx < 6; styleIdx++) {
          const codeChar = String(styleIdx);
          octx.fillStyle = inks[styleIdx] || inks[3];
          for (let ri = 0; ri < encodedFrame.r.length; ri++) {
            const rowEntry = encodedFrame.r[ri];
            const y = originY + rowEntry[0] * lineH;
            const spans = rowEntry[1];
            for (let si = 0; si < spans.length; si++) {
              const span = spans[si];
              const startCol = span[0];
              const chars = Array.from(span[1]);
              const codes = span[2];
              for (let ci = 0; ci < chars.length; ci++) {
                if (codes[ci] !== codeChar) continue;
                octx.fillText(chars[ci], originX + (startCol + ci) * charW, y);
              }
            }
          }
        }
        return { canvas: off, geom: { fontSize, charW, lineH, originX, originY, w: encodedFrame.w, h: encodedFrame.h }, durationScale: encodedFrame.d || 1 };
      }

      function buildProjectilesForAllForms() {
        const glyphMap = {
          griffin: ['✦', '⚔', '»', '◈'],
          hydra: ['❖', '≈', '»', '⚡'],
          kraken: ['◈', '≈', '◉', '✦'],
          phoenix: ['☀', '✹', '✦', '※'],
        };
        for (let fi = 0; fi < FORM_IDS.length; fi++) {
          const id = FORM_IDS[fi];
          const inks = DATA.forms[id].inks;
          const glyphs = glyphMap[id] || ['✦', '◈', '※', '⚡'];
          projectileCache[id] = [];
          for (let i = 0; i < glyphs.length; i++) {
            const c = document.createElement('canvas');
            c.width = 64;
            c.height = 64;
            const g = c.getContext('2d');
            const color = i % 2 === 0 ? inks[5] : inks[3];
            const ring = inks[4] || inks[2];
            const grad = g.createRadialGradient(32, 32, 4, 32, 32, 28);
            grad.addColorStop(0, color);
            grad.addColorStop(0.55, ring);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = grad;
            g.globalAlpha = 0.62;
            g.beginPath();
            g.arc(32, 32, 28, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;
            g.strokeStyle = ring;
            g.lineWidth = 2;
            g.beginPath();
            g.arc(32, 32, 20, 0, Math.PI * 2);
            g.stroke();
            g.font = '700 26px ' + MONO_STACK;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillStyle = color;
            g.fillText(glyphs[i], 32, 33);
            projectileCache[id].push(c.toDataURL('image/png'));
          }
        }
        // Ember Sentinel–style pure 🔥 emoji texture for Phoenix flamethrower
        const fc = document.createElement('canvas');
        fc.width = 64;
        fc.height = 64;
        const fg = fc.getContext('2d');
        fg.textAlign = 'center';
        fg.textBaseline = 'middle';
        fg.font = '48px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        fg.fillText('🔥', 32, 35);
        fireEmojiCache = fc.toDataURL('image/png');

        // Hydra billowing jade venom textures
        venomEmojiCache.length = 0;
        const vGlyphs = ['☣', '◈', '✦'];
        for (let i = 0; i < vGlyphs.length; i++) {
          const vc = document.createElement('canvas');
          vc.width = 64;
          vc.height = 64;
          const vg = vc.getContext('2d');
          const vGrad = vg.createRadialGradient(32, 32, 4, 32, 32, 28);
          vGrad.addColorStop(0, '#EAFFF4');
          vGrad.addColorStop(0.45, '#2EE89A');
          vGrad.addColorStop(0.82, 'rgba(16, 168, 104, 0.55)');
          vGrad.addColorStop(1, 'rgba(6, 48, 28, 0)');
          vg.fillStyle = vGrad;
          vg.beginPath();
          vg.arc(32, 32, 28, 0, Math.PI * 2);
          vg.fill();
          vg.font = '700 28px ' + MONO_STACK;
          vg.textAlign = 'center';
          vg.textBaseline = 'middle';
          vg.fillStyle = '#E8FFF5';
          vg.fillText(vGlyphs[i], 32, 33);
          venomEmojiCache.push(vc.toDataURL('image/png'));
        }
      }

      function prebakeAllForms(onDone) {
        buildProjectilesForAllForms();
        const queue = [];
        for (let fi = 0; fi < FORM_IDS.length; fi++) {
          const id = FORM_IDS[fi];
          bakedForms[id] = { idle: [], attack: [] };
          const form = DATA.forms[id];
          for (let i = 0; i < form.idle.length; i++) queue.push({ id, bank: 'idle', enc: form.idle[i] });
          for (let i = 0; i < form.attack.length; i++) queue.push({ id, bank: 'attack', enc: form.attack[i] });
        }
        const total = Math.max(1, queue.length);
        let cursor = 0;
        function batch() {
          const end = Math.min(total, cursor + 7);
          while (cursor < end) {
            const j = queue[cursor++];
            bakedForms[j.id][j.bank].push(bakeFrameForForm(j.id, j.enc));
          }
          window.WPBossLoading.setProgress(cursor / total);
          window.WPBossLoading.setStatus('BAKING 4 SOVEREIGNS ' + cursor + ' / ' + total);
          if (cursor < total) requestAnimationFrame(batch);
          else onDone();
        }
        requestAnimationFrame(batch);
      }

      // ============================================================
      // CPU NON-INTENSIVE REARRANGING ASCII PARTICLE MORPH ENGINE
      // Fixed 192-glyph typed-array pool (< 0.5ms/frame, zero allocations)
      // ============================================================
      const MORPH_COUNT = 192;
      const mSx = new Float32Array(MORPH_COUNT);
      const mSy = new Float32Array(MORPH_COUNT);
      const mTx = new Float32Array(MORPH_COUNT);
      const mTy = new Float32Array(MORPH_COUNT);
      const mCx = new Float32Array(MORPH_COUNT);
      const mCy = new Float32Array(MORPH_COUNT);
      const mChFrom = new Array(MORPH_COUNT).fill('✦');
      const mChTo = new Array(MORPH_COUNT).fill('✦');
      const mColFrom = new Array(MORPH_COUNT).fill('#FFF0A8');
      const mColTo = new Array(MORPH_COUNT).fill('#2EE6D6');

      const morphState = {
        active: false,
        t: 1,
        dur: 34, // ~0.56s crisp rearranging ASCII swirl
        fromDesc: null,
        toDesc: null
      };

      /** Resolve 192 particle anchors for a single boss OR a stitched 2-boss mashup */
      function resolveParticleSpec(desc) {
        if (!desc) return DATA.forms.phoenix.particles.map((p) => [p[0], p[1], p[2], DATA.forms.phoenix.inks[p[3]] || '#FFF']);
        if (desc.kind === 'mashup') {
          const fA = DATA.forms[desc.a];
          const fB = DATA.forms[desc.b];
          const out = [];
          for (let i = 0; i < MORPH_COUNT; i++) {
            const pA = fA.particles[i % fA.particles.length];
            const pB = fB.particles[i % fB.particles.length];
            const useLeft = i % 2 === 0;
            const p = useLeft ? pA : pB;
            const inks = useLeft ? fA.inks : fB.inks;
            const nx = useLeft ? -Math.abs(p[0]) - 0.04 : Math.abs(p[0]) + 0.04;
            out.push([nx, p[1], p[2], inks[p[3]] || inks[3]]);
          }
          return out;
        }
        const f = DATA.forms[desc.form || 'phoenix'];
        return f.particles.map((p) => [p[0], p[1], p[2], f.inks[p[3]] || f.inks[3]]);
      }

      function triggerAsciiMorph(fromDesc, toDesc, durationSteps) {
        const srcPts = resolveParticleSpec(fromDesc);
        const dstPts = resolveParticleSpec(toDesc);
        for (let i = 0; i < MORPH_COUNT; i++) {
          const a = srcPts[i % srcPts.length];
          const b = dstPts[i % dstPts.length];
          mSx[i] = a[0];
          mSy[i] = a[1];
          mTx[i] = b[0];
          mTy[i] = b[1];
          // Swirl control point perpendicular to travel vector for fluid ASCII rearrangement
          const mx = (a[0] + b[0]) * 0.5;
          const my = (a[1] + b[1]) * 0.5;
          const swirlSign = (i & 1) === 0 ? 1 : -1;
          const swirlAmp = 0.16 + ((i * 37) % 100) * 0.0022;
          mCx[i] = mx + (-(b[1] - a[1])) * swirlSign * 0.65 + Math.cos(i * 0.31) * swirlAmp;
          mCy[i] = my + (b[0] - a[0]) * swirlSign * 0.65 + Math.sin(i * 0.31) * swirlAmp;
          mChFrom[i] = a[2];
          mChTo[i] = b[2];
          mColFrom[i] = a[3];
          mColTo[i] = b[3];
        }
        morphState.active = true;
        morphState.t = 0;
        morphState.dur = durationSteps || 34;
        morphState.fromDesc = fromDesc;
        morphState.toDesc = toDesc;
        window.WPBossAudio.morph();
      }

      function drawMorphParticles(step) {
        if (!morphState.active) return;
        morphState.t = Math.min(1, morphState.t + step / Math.max(10, morphState.dur));
        const rawT = morphState.t;
        const t = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const omt = 1 - t;
        const omt2 = omt * omt;
        const twoOmtT = 2 * omt * t;
        const t2 = t * t;

        const wSpan = layout.dispW * boss.scale;
        const hSpan = layout.dispH * boss.scale;
        const pxSize = Math.round(Math.max(10, Math.min(18, 15 * layout.displayScale)));
        const bellAlpha = Math.sin(rawT * Math.PI);

        fxCtx.save();
        fxCtx.font = '700 ' + pxSize + 'px ' + MONO_STACK;
        fxCtx.textAlign = 'center';
        fxCtx.textBaseline = 'middle';
        fxCtx.globalAlpha = Math.min(1, 0.25 + bellAlpha * 0.85);

        const useTo = rawT >= 0.5;
        for (let i = 0; i < MORPH_COUNT; i++) {
          const nx = omt2 * mSx[i] + twoOmtT * mCx[i] + t2 * mTx[i];
          const ny = omt2 * mSy[i] + twoOmtT * mCy[i] + t2 * mTy[i];
          const gx = boss.x + nx * wSpan;
          const gy = boss.y + ny * hSpan;
          fxCtx.fillStyle = useTo ? mColTo[i] : mColFrom[i];
          fxCtx.fillText(useTo ? mChTo[i] : mChFrom[i], gx, gy);
        }
        fxCtx.restore();

        if (morphState.t >= 1) {
          morphState.active = false;
        }
      }

      // ============================================================
      // 5-PHASE SCHEDULE & RANDOMIZATION
      // ============================================================
      function shuffleForms() {
        const a = FORM_IDS.slice();
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
      }

      let schedule = null;
      function rebuildSchedule() {
        const s1 = shuffleForms();
        const s2 = shuffleForms();
        const s3 = shuffleForms();
        schedule = {
          phase1: [s1[0], s1[1]],
          phase2: [s1[2], s1[3]],
          phase3: [s2[0], s2[1]],
          phase4: [s2[2], s2[3]],
          phase5: [s3[0], s3[1], s3[2], s3[3]],
        };
      }

      const TOTAL_DURATION = (DATA.meta && DATA.meta.totalDuration) || 480;
      const boss = {
        x: vw * 0.5,
        y: vh * 0.4,
        facing: 1,
        tilt: 0,
        scale: 1,
        phase: 1,
        manualPhaseLock: false,
        activeDesc: { kind: 'single', form: 'phoenix' },
        subToggle: 0,
        bank: 'idle',
        frameIdx: 0,
        frameTimer: 0,
        state: 'IDLE',
        attackCooldown: Math.round(68 * ATTACK_COOLDOWN_SCALE),
        attackCountInPhase: 0,
        shakeTime: 0,
        shakeAmp: 0,
        flashAmount: 0,
        flashX: 50,
        flashY: 50,
        halted: false,
      };

      let mouseX = vw * 0.5;
      let mouseY = vh * 0.75;

      function getPlayerPos() {
        if (window.game && window.game.active && window.game.player) {
          return { x: window.game.player.x, y: window.game.player.y };
        }
        return { x: mouseX, y: mouseY };
      }

      computeArenaLayout();
      mouseY = Math.min(layout.safeBottomY, vh * 0.75);
      window.addEventListener('resize', computeArenaLayout);
      function setPtr(x, y) {
        if (typeof x === 'number' && !isNaN(x)) mouseX = Math.max(12, Math.min(vw - 12, x));
        if (typeof y === 'number' && !isNaN(y)) mouseY = Math.max(12, Math.min(vh - 12, y));
      }
      window.addEventListener('pointermove', (e) => setPtr(e.clientX, e.clientY), { passive: true });
      window.addEventListener('pointerdown', (e) => setPtr(e.clientX, e.clientY), { passive: true });
      window.addEventListener('touchstart', (e) => { if (e.touches && e.touches[0]) setPtr(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
      window.addEventListener('touchmove', (e) => { if (e.touches && e.touches[0]) setPtr(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });

      let encounterTime = 0;
      let standaloneTime = 0;
      let prePhaseActive = true;
      let prePhaseElapsed = 0;
      let timedPhaseStartTime = null;
      let lastGameActive = false;
      let attackClock = 0;
      let lastStoryIdx = -1;
      let rafId = null;

      function readHostBossHpRatio(g) {
        if (!g || typeof g !== 'object') return null;
        const pairs = [
          [g.bossHp, g.bossMaxHp],
          [g.boss && g.boss.hp, g.boss && g.boss.maxHp],
          [g.boss && g.boss.health, g.boss && g.boss.maxHealth],
          [g.enemyHp, g.enemyMaxHp],
          [g.hp, g.maxHp],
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

      function startTimedPhases(nowGameTime) {
        if (!prePhaseActive) return;
        prePhaseActive = false;
        timedPhaseStartTime = typeof nowGameTime === 'number' ? nowGameTime : 0;
        if (boss.attackCooldown > 28) boss.attackCooldown = 28;
        if (narrativeEl && window.WPBossStory) {
          narrativeEl.innerText = window.WPBossStory.getPhaseLine(0);
        }
      }

      function applyThemeAccentForForm(formId) {
        const f = DATA.forms[formId] || DATA.forms.phoenix;
        document.documentElement.style.setProperty('--accent', f.accentHex);
        document.documentElement.style.setProperty('--accent-bright', f.accentBrightHex);
        document.documentElement.style.setProperty('--accent-rgb', f.accentRgb);
        document.documentElement.style.setProperty('--hud-accent-rgb', f.accentRgb);
        document.documentElement.style.setProperty('--danger', f.dangerHex);
        document.documentElement.style.setProperty('--danger-rgb', f.dangerRgb);
      }

      function describeLabel(desc) {
        if (!desc) return 'CHIMERA';
        if (desc.kind === 'mashup') {
          return DATA.forms[desc.a].label + ' + ' + DATA.forms[desc.b].label;
        }
        if (desc.kind === 'fourfold') {
          return 'ALL 4 · ' + DATA.forms[desc.form].label;
        }
        return DATA.forms[desc.form].label;
      }

      function updatePhaseHud() {
        document.body.setAttribute('data-chimera-phase', String(boss.phase));
        if (phaseReadoutEl) phaseReadoutEl.textContent = 'PHASE ' + boss.phase + '/5';
        if (formReadoutEl) formReadoutEl.textContent = describeLabel(boss.activeDesc);
        for (let i = 0; i < phasePipEls.length; i++) {
          const pipNum = Number(phasePipEls[i].getAttribute('data-pip'));
          phasePipEls[i].classList.toggle('active', pipNum === boss.phase);
        }
      }

      function transitionToPhase(newPhase, immediateAttack) {
        const prevDesc = boss.activeDesc;
        boss.phase = newPhase;
        boss.subToggle = 0;
        boss.attackCountInPhase = 0;

        let nextDesc;
        if (newPhase === 1) {
          nextDesc = { kind: 'single', form: schedule.phase1[0] };
          if (narrativeEl) narrativeEl.innerText = '"Phase I — ' + DATA.forms[schedule.phase1[0]].label + ' & ' + DATA.forms[schedule.phase1[1]].label + ' awaken from the glyph swarm!"';
        } else if (newPhase === 2) {
          nextDesc = { kind: 'single', form: schedule.phase2[0] };
          if (narrativeEl) narrativeEl.innerText = '"Phase II — ' + DATA.forms[schedule.phase2[0]].label + ' & ' + DATA.forms[schedule.phase2[1]].label + ' shatter through the veil!"';
        } else if (newPhase === 3) {
          nextDesc = { kind: 'mashup', a: schedule.phase3[0], b: schedule.phase3[1] };
          if (narrativeEl) narrativeEl.innerText = '"Phase III — ' + DATA.forms[schedule.phase3[0]].label + ' + ' + DATA.forms[schedule.phase3[1]].label + ' STITCHED TOGETHER! Brace for DOUBLE ATTACKS!"';
        } else if (newPhase === 4) {
          nextDesc = { kind: 'mashup', a: schedule.phase4[0], b: schedule.phase4[1] };
          if (narrativeEl) narrativeEl.innerText = '"Phase IV — ' + DATA.forms[schedule.phase4[0]].label + ' + ' + DATA.forms[schedule.phase4[1]].label + ' FUSED! Twin sovereigns strike as one!"';
        } else {
          nextDesc = { kind: 'fourfold', form: schedule.phase5[0] };
          if (narrativeEl) narrativeEl.innerText = '"Phase V — FOURFOLD SINGULARITY! All 4 bosses transform on EVERY SINGLE ATTACK!"';
        }

        boss.activeDesc = nextDesc;
        applyThemeAccentForForm(nextDesc.kind === 'mashup' ? nextDesc.a : nextDesc.form);
        triggerAsciiMorph(prevDesc, nextDesc, 34);
        updatePhaseHud();
        setFlash(0.75, boss.x, boss.y);
        addScreenShake(14 * layout.arenaScale, 16);

        if (immediateAttack) {
          pendingStrikes.push({ delay: 16, fn: () => executePhaseAttack() });
        }
      }

      // ============================================================
      // KINEMATIC TELEGRAPHS, PROJECTILES & SIGNATURE LIVE VFX
      // ============================================================
      function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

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
      const pendingStrikes = [];
      const activeBolts = [];
      const novaRings = [];
      const slashArcs = [];
      const activeWhipTentacles = [];
      const flameStream = { active: false, elapsed: 0, dur: 2.8, aimAng: Math.PI * 0.5, emitAcc: 0, offNx: 0, shakeCooldown: 0 };
      const venomStream = { active: false, elapsed: 0, dur: 2.35, aimAng: Math.PI * 0.5, emitAcc: 0, offNx: 0 };

      function wrapAngle(a) {
        return Math.atan2(Math.sin(a), Math.cos(a));
      }

      function scaledLaneW(baseW) { return Math.max(24, Math.round(baseW * Math.max(0.56, layout.arenaScale))); }
      function scaledProjSize(baseS) { return Math.max(18, Math.round(baseS * Math.max(0.58, layout.arenaScale))); }
      function scaledRadius(baseR) { return Math.max(66, Math.min(Math.min(vw, vh) * 0.40, Math.round(baseR * Math.max(0.58, layout.arenaScale)))); }

      function originAt(nx, ny) {
        const lx = nx * layout.dispW * boss.scale;
        const ly = ny * layout.dispH * boss.scale;
        return { x: boss.x + lx, y: boss.y + ly };
      }

      function setFlash(amount, px, py) {
        boss.flashAmount = Math.max(boss.flashAmount, amount);
        boss.flashX = Math.max(0, Math.min(100, (px / Math.max(1, vw)) * 100));
        boss.flashY = Math.max(0, Math.min(100, (py / Math.max(1, vh)) * 100));
      }

      function addScreenShake(amp, frames) {
        boss.shakeAmp = Math.max(boss.shakeAmp, amp);
        boss.shakeTime = Math.max(boss.shakeTime, frames);
      }

      function spawnProjectile(formId, x, y, vx, vy, size, glyphIdx, spin, maxLife, isBurst, opts) {
        if (boss.halted || projectiles.length > 125) return;
        const o = opts || {};
        const list = projectileCache[formId] || projectileCache.phoenix;
        const sz = scaledProjSize(size || 28);
        const img = document.createElement('img');
        img.className = 'matrix-image' + (isBurst ? ' burst-tint' : '');
        img.setAttribute('data-ws-mimic', 'true');
        if (o.debuff) img.setAttribute('data-ws-debuff', o.debuff);
        if (o.emoji) img.setAttribute('data-ws-emoji', o.emoji);
        img.src = o.src || list[(glyphIdx || 0) % list.length];
        img.style.width = sz + 'px';
        img.style.height = sz + 'px';
        img.style.left = x + 'px';
        img.style.top = y + 'px';
        document.body.appendChild(img);
        projectiles.push({
          el: img,
          kind: o.kind || 'standard',
          x, y, vx, vy,
          rot: o.rot || 0,
          spin: spin !== undefined ? spin : 6,
          life: 0,
          maxLife: maxLife || 300,
          scale: o.scale !== undefined ? o.scale : 1,
          targetScale: o.targetScale !== undefined ? o.targetScale : 1,
          driftAmp: o.driftAmp || 0,
          driftFreq: o.driftFreq || 0,
          driftPhase: o.driftPhase || 0,
          friction: o.friction || 1
        });
      }

      function spawnFireFlame(x, y, vx, vy, maxLife) {
        let count = 0;
        for (let i = 0; i < projectiles.length; i++) if (projectiles[i].kind === 'flamethrower') count++;
        if (count >= 56) return;
        const sz = 28 + Math.random() * 14;
        spawnProjectile('phoenix', x, y, vx, vy, sz, 0, (Math.random() - 0.5) * 6.5, maxLife || 48, false, {
          kind: 'flamethrower',
          src: fireEmojiCache,
          debuff: 'burn',
          emoji: '🔥',
          scale: 0.34,
          targetScale: 1.42 + Math.random() * 0.52,
          rot: (Math.random() - 0.5) * 26,
          driftAmp: 0.32 + Math.random() * 0.55,
          driftFreq: 0.14 + Math.random() * 0.1,
          driftPhase: Math.random() * Math.PI * 2
        });
      }

      function spawnVenomFlame(x, y, vx, vy, maxLife) {
        let count = 0;
        for (let i = 0; i < projectiles.length; i++) if (projectiles[i].kind === 'venom_stream') count++;
        if (count >= 48) return;
        const sz = 26 + Math.random() * 12;
        const vSrc = venomEmojiCache[Math.floor(Math.random() * Math.max(1, venomEmojiCache.length))] || projectileCache.hydra[0];
        spawnProjectile('hydra', x, y, vx, vy, sz, 0, (Math.random() - 0.5) * 6, maxLife || 46, false, {
          kind: 'venom_stream',
          src: vSrc,
          debuff: 'poison',
          scale: 0.36,
          targetScale: 1.32 + Math.random() * 0.42,
          rot: (Math.random() - 0.5) * 24,
          driftAmp: 0.34 + Math.random() * 0.45,
          driftFreq: 0.13 + Math.random() * 0.1,
          driftPhase: Math.random() * Math.PI * 2
        });
      }

      function spawnHydraMirePod(cx, cy, radius, durationFrames, depth) {
        spawnCircleTelegraph(cx, cy, radius, durationFrames, (tg) => {
          window.WPBossAudio.slam();
          addScreenShake((depth === 0 ? 13 : 8) * layout.arenaScale, depth === 0 ? 12 : 8);
          novaRings.push({ cx: tg.cx, cy: tg.cy, r: 16, dr: 8.5 * Math.max(0.6, layout.arenaScale), life: 24, max: 24, color: '#2EE89A' });
          const speedScale = Math.max(0.62, layout.arenaScale) * ICON_SPEED_SCALE;
          const cnt = depth === 0 ? 7 : 5;
          for (let i = 0; i < cnt; i++) {
            const a = (i / cnt) * Math.PI * 2 + depth * 0.35;
            const spd = (depth === 0 ? 3.4 : 2.6) * speedScale;
            const vSrc = venomEmojiCache[i % Math.max(1, venomEmojiCache.length)] || projectileCache.hydra[0];
            spawnProjectile('hydra', tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 26, i, 7, 56, true, {
              kind: 'zone_burst',
              src: vSrc,
              debuff: 'poison',
              friction: 0.94
            });
          }
          // Hydra regrowth: sever 1 mire pod -> 2 regenerating child mire pods split outward!
          if (depth === 0) {
            const pp = getPlayerPos();
            const toP = Math.atan2(pp.y - tg.cy, pp.x - tg.cx);
            const spreadDist = Math.max(85, 138 * layout.arenaScale);
            for (let s = -1; s <= 1; s += 2) {
              const ang = toP + s * 0.85;
              const nx = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, tg.cx + Math.cos(ang) * spreadDist));
              const ny = Math.max(layout.safeTopY + 48, Math.min(layout.safeBottomY - 36, tg.cy + Math.sin(ang) * spreadDist));
              pendingStrikes.push({ delay: 8, fn: () => spawnHydraMirePod(nx, ny, radius * 0.68, 28, 1) });
            }
          }
        });
      }

      function spawnLaneTelegraph(x1, y1, x2, y2, speed, laneW, onComplete) {
        const w = scaledLaneW(laneW || 52);
        const k = laneKinematics(x1, y1, x2, y2, speed);
        const el = document.createElement('div');
        el.className = 'telegraph lane';
        el.style.left = (k.x1 - w * 0.5) + 'px';
        el.style.top = k.y1 + 'px';
        el.style.width = w + 'px';
        el.style.height = k.dist + 'px';
        el.style.transform = 'rotate(' + ((Math.atan2(k.dy, k.dx) * 180) / Math.PI - 90).toFixed(2) + 'deg)';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        const marks = document.createElement('div');
        marks.className = 'telegraph-marks';
        const nMarks = Math.max(3, Math.floor(k.dist / Math.max(46, 68 * layout.arenaScale)));
        for (let i = 0; i < nMarks; i++) {
          const s = document.createElement('div'); s.textContent = '▼'; marks.appendChild(s);
        }
        el.appendChild(marks);
        document.body.appendChild(el);
        telegraphs.push({ el, fill, kind: 'lane', maxLife: k.frames, life: k.frames, k, onComplete });
      }

      function spawnCircleTelegraph(cx, cy, radius, durationFrames, onComplete) {
        const r = scaledRadius(radius);
        const clampedX = Math.max(r * 0.65, Math.min(vw - r * 0.65, cx));
        const clampedY = Math.max(layout.safeTopY + r * 0.35, Math.min(layout.safeBottomY - r * 0.2, cy));
        const el = document.createElement('div');
        el.className = 'telegraph circle';
        el.style.width = (r * 2) + 'px';
        el.style.height = (r * 2) + 'px';
        el.style.left = clampedX + 'px';
        el.style.top = clampedY + 'px';
        const fill = document.createElement('div');
        fill.className = 'telegraph-fill';
        el.appendChild(fill);
        document.body.appendChild(el);
        const life = Math.max(18, durationFrames || 36);
        telegraphs.push({ el, fill, kind: 'circle', maxLife: life, life, cx: clampedX, cy: clampedY, radius: r, onComplete });
      }

      function spawnLaneVolley(formId, k, count, size, glyphIdx) {
        const n = Math.max(1, count || 4);
        const spacing = Math.max(16, scaledProjSize(size || 30) * 0.78);
        for (let i = 0; i < n; i++) {
          const back = i * spacing;
          spawnProjectile(formId, k.x1 - k.ux * back, k.y1 - k.uy * back, k.vx, k.vy, size || 30, (glyphIdx || 0) + i, 8, k.frames + 140, false);
        }
        activeBolts.push({ x1: k.x1, y1: k.y1, x2: k.x2, y2: k.y2, life: 10, max: 10, color: DATA.forms[formId].inks[5] });
      }

      function extendToEdge(x1, y1, tx, ty) {
        const dx = tx - x1;
        const dy = ty - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / len;
        const uy = dy / len;
        const reach = Math.hypot(vw, vh) * 0.88;
        return { x2: x1 + ux * reach, y2: y1 + uy * reach };
      }

      /** Fires an authentic signature attack belonging to one specific boss form (can be called twice simultaneously for DOUBLE ATTACKS!) */
      function fireSignatureAttackForForm(formId, sideOffsetX, atkVariant) {
        const speedScale = Math.max(0.62, layout.arenaScale) * ICON_SPEED_SCALE;
        const laneSpd = 8.4 * speedScale;
        const offNx = sideOffsetX || 0;
        const playerPos = getPlayerPos();

        if (formId === 'phoenix') {
          const variant = atkVariant % 3;
          if (variant === 0) {
            // Ember Sentinel–style billowing 🔥 flamethrower stream tracking player
            const beak = originAt(offNx + 0.04, -0.26);
            flameStream.active = true;
            flameStream.elapsed = 0;
            flameStream.dur = 2.7;
            flameStream.aimAng = Math.atan2(playerPos.y - beak.y, playerPos.x - beak.x);
            flameStream.emitAcc = 0.05;
            flameStream.offNx = offNx;
            flameStream.shakeCooldown = 0;
            return 'FLAMETHROWER';
          } else if (variant === 1) {
            // Ember Sentinel–style curved razor Talon Cleave (zero Griffin jump!)
            const strikeOrigin = originAt(offNx, -0.02);
            const aimAng = Math.atan2(playerPos.y - strikeOrigin.y, playerPos.x - strikeOrigin.x);
            const dir = Math.cos(aimAng) >= 0 ? 1 : -1;
            const slices = 6;
            const radii = [92, 148, 206].map((r) => r * Math.max(0.62, layout.arenaScale));
            slashArcs.push({ cx: strikeOrigin.x, cy: strikeOrigin.y, ang: aimAng, r: radii[2], dir, life: 22, max: 22, color: '#FF942E' });
            for (let s = 0; s < slices; s++) {
              pendingStrikes.push({
                delay: s * 2,
                fn: () => {
                  const frac = s / (slices - 1);
                  const a = aimAng + dir * (-0.98 + frac * 1.96);
                  const cos = Math.cos(a), sin = Math.sin(a);
                  for (let ri = 0; ri < radii.length; ri++) {
                    const r = radii[ri];
                    const drift = (1.6 + ri * 0.45) * ICON_SPEED_SCALE;
                    spawnProjectile('phoenix', strikeOrigin.x + cos * r, strikeOrigin.y + sin * r, cos * drift, sin * drift, 34 - ri * 2, ri, dir * 10, 34, true, {
                      kind: 'claw_slash',
                      src: ri === 0 ? fireEmojiCache : projectileCache.phoenix[ri % projectileCache.phoenix.length],
                      debuff: 'burn',
                      emoji: ri === 0 ? '🔥' : undefined,
                      friction: 0.82
                    });
                  }
                  if (s === 0) {
                    window.WPBossAudio.slash();
                    addScreenShake(12 * layout.arenaScale, 12);
                    setFlash(0.65, strikeOrigin.x, strikeOrigin.y);
                  }
                }
              });
            }
            return 'TALON CLEAVE';
          } else {
            // Revive Fiery Burst Supernova
            spawnCircleTelegraph(boss.x + offNx * layout.dispW * 0.4, boss.y, 230, 36, (tg) => {
              window.WPBossAudio.slam();
              addScreenShake(18 * layout.arenaScale, 20);
              setFlash(0.95, tg.cx, tg.cy);
              novaRings.push({ cx: tg.cx, cy: tg.cy, r: 24, dr: 12.5 * Math.max(0.62, layout.arenaScale), life: 40, max: 40, color: '#FFF3B0', rays: true });
              const count = layout.isPortraitMobile ? 10 : 14;
              for (let i = 0; i < count; i++) {
                const a = (i / count) * Math.PI * 2;
                const spd = 6.0 * speedScale;
                spawnProjectile('phoenix', tg.cx, tg.cy, Math.cos(a) * spd, Math.sin(a) * spd, 32, i, 9, 250, false, { debuff: 'burn' });
              }
            });
            return 'SUPERNOVA';
          }
        }

        if (formId === 'kraken') {
          if (atkVariant % 2 === 0) {
            // Frame-Rigged Tentacle Whiplash straight to player position
            const ribbons = DATA.forms.kraken.krakenRibbons || [];
            for (let i = 0; i < 2; i++) {
              const rib = ribbons[(atkVariant + i) % Math.max(1, ribbons.length)];
              const root = originAt(offNx + (i === 0 ? -0.18 : 0.18), 0.08);
              const tx = Math.max(24, Math.min(vw - 24, playerPos.x + (i === 0 ? -24 : 24) * layout.arenaScale));
              const ty = Math.max(layout.safeTopY, Math.min(vh - 24, playerPos.y));
              pendingStrikes.push({
                delay: i * 10,
                fn: () => {
                  spawnLaneTelegraph(root.x, root.y, tx, ty, laneSpd * 1.05, 52, (tg) => {
                    window.WPBossAudio.slash();
                    activeWhipTentacles.push({
                      ribbon: rib,
                      rx: root.x, ry: root.y,
                      tx, ty,
                      life: 32, maxLife: 32,
                      side: i === 0 ? -1 : 1
                    });
                    spawnLaneVolley('kraken', tg.k, 4, 30, i);
                  });
                }
              });
            }
            return 'WHIPLASH';
          } else {
            // Abyssal Ink Fan
            const maw = originAt(offNx, 0.06);
            const baseAng = Math.atan2(playerPos.y - maw.y, playerPos.x - maw.x);
            const rays = layout.isPortraitMobile ? 4 : 5;
            for (let i = 0; i < rays; i++) {
              const ang = baseAng + ((i / Math.max(1, rays - 1)) - 0.5) * 0.9;
              const reach = Math.hypot(vw, vh) * 0.85;
              spawnLaneTelegraph(maw.x, maw.y, maw.x + Math.cos(ang) * reach, maw.y + Math.sin(ang) * reach, laneSpd * 0.94, 42, (tg) => {
                spawnLaneVolley('kraken', tg.k, 3, 28, i);
              });
            }
            return 'INK SPEW';
          }
        }

        if (formId === 'hydra') {
          if (atkVariant % 2 === 0) {
            // Hydra-ish 3-Head Staggered Serpentine Snaps + Scissoring Jade Venom Deluge
            const centerHead = originAt(offNx, -0.26);
            venomStream.active = true;
            venomStream.elapsed = 0;
            venomStream.dur = 2.25;
            venomStream.aimAng = Math.atan2(playerPos.y - centerHead.y, playerPos.x - centerHead.x);
            venomStream.emitAcc = 0.04;
            venomStream.offNx = offNx;

            const heads = [
              originAt(offNx - 0.18, -0.14),
              originAt(offNx + 0.18, -0.14),
              centerHead,
            ];
            for (let h = 0; h < 3; h++) {
              const o = heads[h];
              pendingStrikes.push({
                delay: h * 9,
                fn: () => {
                  const pp = getPlayerPos();
                  const ext = extendToEdge(o.x, o.y, pp.x + (h - 1) * 32 * layout.arenaScale, pp.y);
                  spawnLaneTelegraph(o.x, o.y, ext.x2, ext.y2, laneSpd * 0.96, 46, (tg) => {
                    window.WPBossAudio.slash();
                    const vSrc = venomEmojiCache[h % Math.max(1, venomEmojiCache.length)] || projectileCache.hydra[0];
                    for (let i = 0; i < 3; i++) {
                      const back = i * 24;
                      spawnProjectile('hydra', tg.k.x1 - tg.k.ux * back, tg.k.y1 - tg.k.uy * back, tg.k.vx, tg.k.vy, 28, h + i, 8, 200, false, {
                        src: vSrc,
                        debuff: 'poison'
                      });
                    }
                    activeBolts.push({ x1: tg.k.x1, y1: tg.k.y1, x2: tg.k.x2, y2: tg.k.y2, life: 10, max: 10, color: '#2EE89A' });
                  });
                }
              });
            }
            return 'HYDRA VENOM';
          } else {
            // Hydra-ish Mire Split Regrowth: 1 mire pod splits into 2 regenerating pods!
            spawnHydraMirePod(playerPos.x, playerPos.y, 136, 32, 0);
            return 'MIRE SPLIT';
          }
        }

        // Griffin: Gale Blast / Talon Stoop
        const wingO = originAt(offNx, -0.04);
        const baseAng = Math.atan2(playerPos.y - wingO.y, playerPos.x - wingO.x);
        const fan = [-0.34, 0, 0.34];
        for (let i = 0; i < fan.length; i++) {
          const a = baseAng + fan[i];
          const reach = Math.hypot(vw, vh) * 0.88;
          spawnLaneTelegraph(wingO.x, wingO.y, wingO.x + Math.cos(a) * reach, wingO.y + Math.sin(a) * reach, laneSpd * 1.02, 48, (tg) => {
            window.WPBossAudio.slash();
            spawnLaneVolley('griffin', tg.k, 4, 32, i);
          });
        }
        return 'GALE STOOP';
      }

      function executePhaseAttack() {
        if (boss.halted) return;
        boss.state = 'ATTACK';
        boss.bank = 'attack';
        boss.frameIdx = 0;
        boss.frameTimer = 0;
        boss.attackCountInPhase++;
        window.WPBossAudio.roar();

        if (boss.phase === 1 || boss.phase === 2) {
          // Phases 1 & 2: Alternate between the 2 randomly assigned bosses of this phase
          const pair = boss.phase === 1 ? schedule.phase1 : schedule.phase2;
          if (boss.attackCountInPhase > 1 && boss.attackCountInPhase % 2 === 1) {
            const prev = boss.activeDesc;
            boss.subToggle = (boss.subToggle + 1) % 2;
            const next = { kind: 'single', form: pair[boss.subToggle] };
            boss.activeDesc = next;
            applyThemeAccentForForm(next.form);
            triggerAsciiMorph(prev, next, 30);
            updatePhaseHud();
          }
          const form = boss.activeDesc.form;
          const label = fireSignatureAttackForForm(form, 0, boss.attackCountInPhase);
          if (attackReadoutEl) attackReadoutEl.textContent = label;
        } else if (boss.phase === 3 || boss.phase === 4) {
          // Phases 3 & 4: Stitched 2-Boss Mashup -> SIMULTANEOUS DOUBLE ATTACK!
          const a = boss.activeDesc.a;
          const b = boss.activeDesc.b;
          const labelA = fireSignatureAttackForForm(a, -0.14, boss.attackCountInPhase);
          const labelB = fireSignatureAttackForForm(b, 0.14, boss.attackCountInPhase + 1);
          if (attackReadoutEl) attackReadoutEl.textContent = labelA + ' + ' + labelB;
        } else {
          // Phase 5: ALL 4 BOSSES simultaneously — morph into a different boss on EVERY SINGLE ATTACK!
          const prev = boss.activeDesc;
          const choices = FORM_IDS.filter((f) => f !== prev.form);
          const nextForm = choices[Math.floor(Math.random() * choices.length)];
          const echoForm = choices[(choices.indexOf(nextForm) + 1) % choices.length];
          const nextDesc = { kind: 'fourfold', form: nextForm };
          boss.activeDesc = nextDesc;
          applyThemeAccentForForm(nextForm);
          triggerAsciiMorph(prev, nextDesc, 26);
          updatePhaseHud();

          const labelA = fireSignatureAttackForForm(nextForm, -0.06, boss.attackCountInPhase);
          const labelB = fireSignatureAttackForForm(echoForm, 0.12, boss.attackCountInPhase + 1);
          if (attackReadoutEl) attackReadoutEl.textContent = labelA + ' × ' + labelB;
        }
      }

      // ============================================================
      // RENDERING: SINGLE, STITCHED 2-BOSS MASHUP, & 4-BOSS SINGULARITY
      // ============================================================
      function getBakedCanvas(formId, bank, idx) {
        const list = (bakedForms[formId] && bakedForms[formId][bank]) || [];
        if (!list.length) return null;
        return list[idx % list.length].canvas;
      }

      /** Draws a jagged glowing ASCII suture seam stitching Boss A (left) and Boss B (right) */
      function drawStitchedMashup(formA, formB, bank, frameIdx) {
        const cA = getBakedCanvas(formA, bank, frameIdx);
        const cB = getBakedCanvas(formB, bank, frameIdx);
        if (!cA || !cB) return;

        const cx = BASE_W * 0.5;
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const y = (i / 10) * BASE_H;
          const zig = (i % 2 === 0 ? -16 : 16) + Math.sin(attackClock * 0.14 + i) * 6;
          pts.push([cx + zig, y]);
        }

        // Left half: Boss A
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.lineTo(0, BASE_H);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(cA, 0, 0, BASE_W, BASE_H);
        ctx.restore();

        // Right half: Boss B
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(BASE_W, 0);
        for (let i = 0; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.lineTo(BASE_W, BASE_H);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(cB, 0, 0, BASE_W, BASE_H);
        ctx.restore();

        // Glowing crackling suture stitches uniting the two halves
        ctx.save();
        ctx.strokeStyle = '#FFF5C0';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        ctx.font = '700 22px ' + MONO_STACK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 1; i < pts.length - 1; i++) {
          ctx.fillStyle = i % 2 === 0 ? DATA.forms[formA].accentBrightHex : DATA.forms[formB].accentBrightHex;
          ctx.fillText(i % 2 === 0 ? '✕' : '╬', pts[i][0], pts[i][1]);
        }
        ctx.restore();
      }

      /** Phase 5: Renders ALL 4 BOSSES simultaneously (active lead form + 3 vivid spectral quadrants!) */
      function drawFourfoldBoss(leadForm, bank, frameIdx) {
        const others = FORM_IDS.filter((f) => f !== leadForm);
        const offsets = [
          [-155, -52, 0.70],
          [155, -52, 0.70],
          [0, 68, 0.74],
        ];
        // 3 simultaneous sovereigns pulsing around the lead
        for (let i = 0; i < others.length; i++) {
          const c = getBakedCanvas(others[i], bank, frameIdx + i * 2);
          if (!c) continue;
          const ox = offsets[i][0] + Math.sin(attackClock * 0.08 + i * 2.1) * 16;
          const oy = offsets[i][1] + Math.cos(attackClock * 0.07 + i * 1.7) * 12;
          const sc = offsets[i][2];
          ctx.save();
          ctx.globalAlpha = 0.58 + 0.16 * Math.sin(attackClock * 0.12 + i);
          const w = BASE_W * sc;
          const h = BASE_H * sc;
          ctx.drawImage(c, (BASE_W - w) * 0.5 + ox, (BASE_H - h) * 0.5 + oy, w, h);
          ctx.restore();
        }
        // Lead sovereign crisp in foreground
        const leadCanvas = getBakedCanvas(leadForm, bank, frameIdx);
        if (leadCanvas) {
          ctx.save();
          ctx.globalAlpha = 0.98;
          ctx.drawImage(leadCanvas, 0, 0, BASE_W, BASE_H);
          ctx.restore();
        }
      }

      function drawBossFrame() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, BASE_W, BASE_H);

        // Smooth crossfade during rearranging ASCII particle morph (keeps silhouette alive)
        let bodyAlpha = 1;
        let descToDraw = boss.activeDesc;
        if (morphState.active) {
          if (morphState.t < 0.5) {
            bodyAlpha = Math.max(0.24, 1 - morphState.t * 1.52);
            descToDraw = morphState.fromDesc || boss.activeDesc;
          } else {
            bodyAlpha = Math.max(0.24, (morphState.t - 0.5) * 1.52 + 0.24);
            descToDraw = morphState.toDesc || boss.activeDesc;
          }
        }

        if (bodyAlpha > 0.01 && descToDraw) {
          ctx.save();
          ctx.globalAlpha = bodyAlpha;
          if (descToDraw.kind === 'mashup') {
            drawStitchedMashup(descToDraw.a, descToDraw.b, boss.bank, boss.frameIdx);
          } else if (descToDraw.kind === 'fourfold') {
            drawFourfoldBoss(descToDraw.form, boss.bank, boss.frameIdx);
          } else {
            const c = getBakedCanvas(descToDraw.form, boss.bank, boss.frameIdx);
            if (c) ctx.drawImage(c, 0, 0, BASE_W, BASE_H);
          }
          ctx.restore();
        }

        let sx = 0, sy = 0;
        if (boss.shakeTime > 0) {
          boss.shakeTime = Math.max(0, boss.shakeTime - window.wpStep);
          sx = (Math.random() - 0.5) * boss.shakeAmp;
          sy = (Math.random() - 0.5) * boss.shakeAmp;
          boss.shakeAmp *= 0.9;
        }
        canvas.style.left = (boss.x + sx).toFixed(1) + 'px';
        canvas.style.top = (boss.y + sy).toFixed(1) + 'px';
        canvas.style.transform = 'translate(-50%, -50%) rotate(' + boss.tilt.toFixed(3) + 'rad) scale(' + boss.scale.toFixed(3) + ')';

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

      function drawArenaFx(step) {
        fxCtx.clearRect(0, 0, vw, vh);

        // 1. Active Bolt Traces
        for (let i = activeBolts.length - 1; i >= 0; i--) {
          const b = activeBolts[i];
          b.life -= step;
          fxCtx.save();
          fxCtx.strokeStyle = b.color || '#FFF0A8';
          fxCtx.globalAlpha = clamp01(b.life / b.max) * 0.65;
          fxCtx.lineWidth = Math.max(2, 3 * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.moveTo(b.x1, b.y1);
          fxCtx.lineTo(b.x2, b.y2);
          fxCtx.stroke();
          fxCtx.restore();
          if (b.life <= 0) activeBolts.splice(i, 1);
        }

        // 2. Ember Sentinel–style Phoenix Flamethrower Stream & Hydra Scissoring Venom Stream
        if (flameStream.active) {
          const dtSec = step / 60;
          flameStream.elapsed += dtSec;
          const beak = originAt(flameStream.offNx + 0.04, -0.26);
          const pp = getPlayerPos();
          const targetAng = Math.atan2(pp.y - beak.y, pp.x - beak.x);
          const diff = wrapAngle(targetAng - flameStream.aimAng);
          flameStream.aimAng += diff * (1 - Math.exp(-3.4 * dtSec));

          flameStream.emitAcc += dtSec;
          const emitInterval = 0.048;
          const baseSpd = 9.2 * Math.max(0.65, layout.arenaScale) * ICON_SPEED_SCALE;
          while (flameStream.emitAcc >= emitInterval) {
            flameStream.emitAcc -= emitInterval;
            const spread = (Math.random() - 0.5) * 0.24;
            const a = flameStream.aimAng + spread;
            const spd = baseSpd * (0.88 + Math.random() * 0.28);
            spawnFireFlame(beak.x + Math.cos(a) * 14, beak.y + Math.sin(a) * 14, Math.cos(a) * spd, Math.sin(a) * spd, 46 + Math.round(Math.random() * 14));
          }
          flameStream.shakeCooldown -= dtSec;
          if (flameStream.shakeCooldown <= 0) {
            flameStream.shakeCooldown = 0.26;
            addScreenShake(4.2 * layout.arenaScale, 4);
          }
          if (flameStream.elapsed >= flameStream.dur) flameStream.active = false;
        }

        if (venomStream.active) {
          const dtSec = step / 60;
          venomStream.elapsed += dtSec;
          const centerHead = originAt(venomStream.offNx, -0.26);
          const pp = getPlayerPos();
          const targetAng = Math.atan2(pp.y - centerHead.y, pp.x - centerHead.x);
          venomStream.aimAng += wrapAngle(targetAng - venomStream.aimAng) * (1 - Math.exp(-3.0 * dtSec));
          const prog = clamp01(venomStream.elapsed / Math.max(0.1, venomStream.dur));
          const scissor = (1 - prog) * 0.36;

          venomStream.emitAcc += dtSec;
          const baseSpd = 8.4 * Math.max(0.65, layout.arenaScale) * ICON_SPEED_SCALE;
          while (venomStream.emitAcc >= 0.068) {
            venomStream.emitAcc -= 0.068;
            const heads = [
              { o: originAt(venomStream.offNx - 0.18, -0.14), ang: venomStream.aimAng - scissor },
              { o: centerHead, ang: venomStream.aimAng },
              { o: originAt(venomStream.offNx + 0.18, -0.14), ang: venomStream.aimAng + scissor },
            ];
            for (let hi = 0; hi < heads.length; hi++) {
              const a = heads[hi].ang + (Math.random() - 0.5) * 0.14;
              const spd = baseSpd * (0.9 + Math.random() * 0.22);
              spawnVenomFlame(heads[hi].o.x, heads[hi].o.y, Math.cos(a) * spd, Math.sin(a) * spd, 42 + Math.round(Math.random() * 12));
            }
          }
          if (venomStream.elapsed >= venomStream.dur) venomStream.active = false;
        }

        // 2b. Curved Slash Arcs (Phoenix Talon Cleave)
        for (let i = slashArcs.length - 1; i >= 0; i--) {
          const s = slashArcs[i];
          s.life -= step;
          const a = clamp01(s.life / s.max);
          fxCtx.save();
          fxCtx.strokeStyle = s.color || '#FF942E';
          fxCtx.globalAlpha = a * 0.85;
          fxCtx.lineWidth = Math.max(4, 14 * a * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.arc(s.cx, s.cy, s.r, s.ang - 1.05, s.ang + 1.05);
          fxCtx.stroke();
          fxCtx.restore();
          if (s.life <= 0) slashArcs.splice(i, 1);
        }

        // 3. Supernova & Mire Shockwave Rings
        for (let i = novaRings.length - 1; i >= 0; i--) {
          const rg = novaRings[i];
          rg.r += rg.dr * step;
          rg.life -= step;
          const a = clamp01(rg.life / rg.max);
          fxCtx.save();
          fxCtx.strokeStyle = rg.color || '#FFF0A8';
          fxCtx.globalAlpha = a * 0.88;
          fxCtx.lineWidth = Math.max(3, 9 * a * layout.arenaScale);
          fxCtx.beginPath();
          fxCtx.arc(rg.cx, rg.cy, rg.r, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.restore();
          if (rg.life <= 0) novaRings.splice(i, 1);
        }

        // 4. Kraken Real Frame-Tentacle Whiplash Limbs
        for (let i = activeWhipTentacles.length - 1; i >= 0; i--) {
          const w = activeWhipTentacles[i];
          w.life -= step;
          const prog = clamp01(1 - w.life / w.maxLife);
          const ext = prog < 0.35 ? prog / 0.35 : prog < 0.75 ? 1 : (1 - prog) / 0.25;
          const inks = DATA.forms.kraken.inks;
          const dx = w.tx - w.rx;
          const dy = w.ty - w.ry;
          const dist = Math.max(40, Math.hypot(dx, dy));
          const ux = dx / dist, uy = dy / dist;
          const px = -uy, py = ux;
          const pts = 18;
          fxCtx.save();
          fxCtx.font = '700 ' + Math.round(Math.max(10, 14 * layout.displayScale)) + 'px ' + MONO_STACK;
          fxCtx.textAlign = 'center';
          fxCtx.textBaseline = 'middle';
          for (let k = 0; k < pts; k++) {
            const u = k / (pts - 1);
            const crack = Math.sin(u * Math.PI * 2 - prog * 12) * 22 * layout.arenaScale * Math.sin(u * Math.PI) * w.side;
            const gx = w.rx + ux * dist * ext * u + px * crack;
            const gy = w.ry + uy * dist * ext * u + py * crack;
            const slice = w.ribbon && w.ribbon.slices[Math.min(w.ribbon.slices.length - 1, Math.floor(u * w.ribbon.slices.length))];
            const ch = (slice && slice.cells[0] && slice.cells[0][1]) || '≈';
            fxCtx.fillStyle = u > 0.7 ? inks[5] : inks[3];
            fxCtx.fillText(ch, gx, gy);
          }
          fxCtx.restore();
          if (w.life <= 0) activeWhipTentacles.splice(i, 1);
        }

        // 5. Rearranging ASCII Particle Morph Swirl (CPU-light 192-particle pass!)
        drawMorphParticles(step);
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
        pendingStrikes.length = 0;
        activeBolts.length = 0;
        novaRings.length = 0;
        slashArcs.length = 0;
        activeWhipTentacles.length = 0;
        flameStream.active = false;
        venomStream.active = false;
      }

      function updateSimulation(dt, step) {
        const g = window.game;
        const gameActive = Boolean(g && g.active);

        if (gameActive) {
          if (!lastGameActive) {
            // Fresh Purgatory match started: sync phase timeline cleanly
            prePhaseActive = !canvas.classList.contains('ws-shattered');
            prePhaseElapsed = 0;
            timedPhaseStartTime = prePhaseActive ? null : Number(g.time || 0);
          }
          lastGameActive = true;

          const hostHpRatio = readHostBossHpRatio(g);
          const hostTime = Number(g.time || 0);

          if (hostHpRatio !== null) {
            // Direct boss HP binding (100% HP -> 0s, 0% HP -> TOTAL_DURATION)
            if (prePhaseActive && (hostHpRatio < 0.999 || canvas.classList.contains('ws-shattered'))) {
              startTimedPhases(hostTime);
            }
            encounterTime = Math.max(0, Math.min(TOTAL_DURATION, (1 - hostHpRatio) * TOTAL_DURATION));
          } else {
            // Exact Ember Sentinel Purgatory binding: pre-phase until ws-shattered, then window.game.time across 480s
            if (prePhaseActive && canvas.classList.contains('ws-shattered')) {
              startTimedPhases(hostTime);
            }
            if (prePhaseActive) {
              prePhaseElapsed += dt;
              encounterTime = 0;
            } else {
              const baseTime = timedPhaseStartTime !== null ? timedPhaseStartTime : 0;
              encounterTime = Math.max(0, Math.min(TOTAL_DURATION, Math.max(hostTime, hostTime - baseTime)));
            }
          }
        } else {
          if (lastGameActive) {
            lastGameActive = false;
            resetEncounter();
            return;
          }
          // Standalone arena preview clock
          standaloneTime += dt;
          if (prePhaseActive && standaloneTime >= 0.65) {
            startTimedPhases(0);
          }
          encounterTime = Math.min(TOTAL_DURATION, standaloneTime);
        }

        const progress = Math.max(0, Math.min(1, encounterTime / TOTAL_DURATION));
        if (progressFill) {
          progressFill.style.width = (progress * 100).toFixed(2) + '%';
          const pulse = 10 + Math.sin(attackClock * 0.12) * 5;
          progressFill.style.boxShadow = '0 0 ' + pulse.toFixed(1) + 'px var(--accent)';
        }

        // Automatic 5-phase progression bound strictly to boss HP/progress unless manually locked via test command
        if (!boss.manualPhaseLock) {
          const desiredPhase = Math.min(5, Math.floor(progress * 5) + 1);
          if (desiredPhase !== boss.phase) {
            transitionToPhase(desiredPhase, false);
          }
        }

        const storyIdx = Math.min(14, Math.floor(progress * 15));
        if (storyIdx !== lastStoryIdx && encounterTime > 4) {
          lastStoryIdx = storyIdx;
          if (narrativeEl) narrativeEl.innerText = window.WPBossStory.getPhaseLine(storyIdx);
        }

        if (encounterTime >= TOTAL_DURATION && !boss.halted) {
          if (narrativeEl) narrativeEl.innerText = window.WPBossStory.config.defeat;
          boss.halted = true;
          clearDynamicEntities();
          canvas.style.opacity = '0.28';
          return;
        }

        // Boss patrol movement
        const desiredX = Math.max(layout.safePadX, Math.min(vw - layout.safePadX, vw * 0.5 + Math.sin(encounterTime * 0.7) * layout.patrolX));
        const desiredY = Math.max(layout.safeTopY + layout.dispH * 0.24, Math.min(layout.safeBottomY - layout.dispH * 0.2, layout.homeY + Math.sin(encounterTime * 1.4) * layout.patrolY));
        boss.x += (desiredX - boss.x) * Math.min(1, 0.04 * step);
        boss.y += (desiredY - boss.y) * Math.min(1, 0.04 * step);
        boss.tilt = Math.max(-0.07, Math.min(0.07, (desiredX - boss.x) * 0.0005));

        // Frame advance
        boss.frameTimer += step;
        const fps = boss.state === 'ATTACK' ? 12 : 10;
        if (boss.frameTimer >= 60 / fps) {
          boss.frameTimer -= 60 / fps;
          const bankLen = boss.bank === 'attack' ? 6 : 8;
          if (boss.state === 'ATTACK') {
            if (boss.frameIdx < bankLen - 1) {
              boss.frameIdx++;
            } else if (!flameStream.active && !venomStream.active) {
              boss.state = 'IDLE';
              boss.bank = 'idle';
              boss.frameIdx = 0;
              boss.attackCooldown = Math.round(Math.max(46, 86 - boss.phase * 5) * ATTACK_COOLDOWN_SCALE);
              if (attackReadoutEl) attackReadoutEl.textContent = 'IDLE';
            }
          } else {
            boss.frameIdx = (boss.frameIdx + 1) % bankLen;
          }
        }

        if (boss.state === 'IDLE') {
          boss.attackCooldown -= step;
          if (boss.attackCooldown <= 0) {
            executePhaseAttack();
          }
        }

        // Pending strikes
        for (let i = pendingStrikes.length - 1; i >= 0; i--) {
          pendingStrikes[i].delay -= step;
          if (pendingStrikes[i].delay <= 0) {
            const item = pendingStrikes.splice(i, 1)[0];
            if (!boss.halted && item.fn) item.fn();
          }
        }

        // Telegraphs
        for (let i = telegraphs.length - 1; i >= 0; i--) {
          const t = telegraphs[i];
          t.life -= step;
          const prog = clamp01(1 - t.life / t.maxLife);
          if (t.kind === 'lane' && t.fill) t.fill.style.transform = 'scaleY(' + prog.toFixed(3) + ')';
          else if (t.kind === 'circle' && t.fill) t.fill.style.transform = 'scale(' + (0.06 + prog * 0.94).toFixed(3) + ')';
          if (t.life <= 0) {
            if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el);
            telegraphs.splice(i, 1);
            if (!boss.halted && t.onComplete) t.onComplete(t);
          }
        }

        // Projectiles (supports Ember Sentinel billowing flamethrower, jade venom stream, & razor claw_slash decay)
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const p = projectiles[i];
          if (p.kind === 'flamethrower' || p.kind === 'venom_stream') {
            p.vx *= Math.pow(0.976, step);
            p.vy *= Math.pow(0.976, step);
            const curl = Math.sin(p.life * p.driftFreq + p.driftPhase) * p.driftAmp * step;
            p.x += p.vx * step + curl;
            p.y += p.vy * step + (p.kind === 'flamethrower' ? -0.42 : -0.18) * step;
            p.scale += (p.targetScale - p.scale) * Math.min(1, 0.08 * step);
          } else {
            if (p.friction && p.friction < 1) {
              const f = Math.pow(p.friction, step);
              p.vx *= f;
              p.vy *= f;
            }
            p.x += p.vx * step;
            p.y += p.vy * step;
          }
          p.rot += p.spin * step;
          p.life += step;
          const ageRatio = p.life / Math.max(1, p.maxLife);
          if (p.life > p.maxLife || p.x < -110 || p.x > vw + 110 || p.y < -110 || p.y > vh + 110) {
            if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
            projectiles.splice(i, 1);
            continue;
          }
          p.el.style.left = p.x.toFixed(1) + 'px';
          p.el.style.top = p.y.toFixed(1) + 'px';
          p.el.style.transform = 'translate(-50%, -50%) rotate(' + p.rot.toFixed(1) + 'deg) scale(' + p.scale.toFixed(3) + ')';
          if (p.kind === 'flamethrower' || p.kind === 'venom_stream') {
            p.el.style.opacity = ageRatio > 0.72 ? String(Math.max(0, 1 - (ageRatio - 0.72) / 0.28).toFixed(3)) : '1';
          } else if (p.kind === 'claw_slash' || p.kind === 'zone_burst') {
            p.el.style.opacity = ageRatio > 0.5 ? String(Math.max(0, 1 - (ageRatio - 0.5) / 0.5).toFixed(3)) : '1';
          }
        }
      }

      function resetEncounter() {
        computeArenaLayout();
        rebuildSchedule();
        boss.halted = false;
        boss.manualPhaseLock = false;
        canvas.style.opacity = '1';
        clearDynamicEntities();
        window.WPBossTime.reset();
        encounterTime = 0;
        standaloneTime = 0;
        prePhaseActive = true;
        prePhaseElapsed = 0;
        timedPhaseStartTime = null;
        attackClock = 0;
        lastStoryIdx = -1;
        boss.x = vw * 0.5;
        boss.y = layout.homeY;
        boss.scale = 1;
        boss.tilt = 0;
        boss.state = 'IDLE';
        boss.bank = 'idle';
        boss.frameIdx = 0;
        boss.phase = 1;
        boss.subToggle = 0;
        boss.attackCountInPhase = 0;
        boss.attackCooldown = Math.round(64 * ATTACK_COOLDOWN_SCALE);
        boss.activeDesc = { kind: 'single', form: schedule.phase1[0] };
        applyThemeAccentForForm(schedule.phase1[0]);
        updatePhaseHud();
        if (attackReadoutEl) attackReadoutEl.textContent = 'IDLE';
        if (progressFill) progressFill.style.width = '0%';
        window.WPBossStory.reset();
      }

      const shatterObserver = new MutationObserver(() => {
        if (canvas.classList.contains('ws-shattered') && prePhaseActive) {
          const hostTime = window.game && window.game.active ? Number(window.game.time || 0) : 0;
          startTimedPhases(hostTime);
        }
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      function loop(now) {
        rafId = requestAnimationFrame(loop);
        const t = window.WPBossTime.tick(now);
        if (t.paused || boss.halted) return;
        attackClock += t.step;
        updateSimulation(t.dt, t.step);
        drawArenaFx(t.step);
        drawBossFrame();
      }

      window.addEventListener('purgatory-boss-reset', resetEncounter);
      window.addEventListener('message', (event) => {
        const msg = event && event.data;
        if (!msg || (msg.action !== 'BOSS_ARENA_CMD' && msg.action !== 'GRIFFIN_BOSS_CMD')) return;
        if (msg.cmd === 'RESET') {
          resetEncounter();
        } else if (msg.cmd === 'PHASE_1' || msg.cmd === 'PHASE_2' || msg.cmd === 'PHASE_3' || msg.cmd === 'PHASE_4' || msg.cmd === 'PHASE_5') {
          if (boss.halted) resetEncounter();
          boss.manualPhaseLock = true;
          const pNum = Number(msg.cmd.slice(-1));
          clearDynamicEntities();
          transitionToPhase(pNum, true);
        } else if (msg.cmd === 'MORPH_NEXT') {
          if (boss.halted) resetEncounter();
          executePhaseAttack();
        }
      });

      window.__bossArenaDebug = {
        triggerPhase: (pNum) => {
          if (boss.halted) resetEncounter();
          boss.manualPhaseLock = true;
          clearDynamicEntities();
          transitionToPhase(Math.max(1, Math.min(5, Number(pNum) || 1)), true);
        },
        getState: () => ({
          phase: boss.phase,
          encounterTime,
          totalDuration: TOTAL_DURATION,
          prePhaseActive,
          progressWidth: progressFill ? progressFill.style.width : '',
          projectileCount: projectiles.length,
          formLabel: describeLabel(boss.activeDesc),
          halted: boss.halted
        })
      };

      prebakeAllForms(() => {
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
