import fs from 'node:fs';
import path from 'node:path';
import { escapeHtmlText, safeJsonForScriptTag } from './bossHtmlGenerator';
import { decodePngRgb, type DecodedRgbImage } from './voidSeraphGenerator';

/**
 * 16-ink Arrakis Sandstone & Shai-Hulud palette sampled from `image_76568c05.png`:
 * 0..4  : Abyssal maw throat -> burnt umber crevice -> weathered dark shale
 * 5..9  : Mid sandstone ring armor -> warm ochre -> sunlit ridge bone
 * 10..12: Sun-bleached crystalline baleen teeth & dust-capped lip highlights
 * 13..15: Cascading golden sand waterfalls & deep spice-amber inner ember glow
 */
export const SANDWORM_INKS: readonly string[] = [
  '#060403', // 0: abyssal void throat
  '#1C110A', // 1: deep maw shadow
  '#3A2416', // 2: burnt umber plate crevice
  '#5A3923', // 3: dark weathered sandstone
  '#7A5032', // 4: shadow carapace plate
  '#9A6943', // 5: core ochre armor
  '#B88456', // 6: warm Arrakis sandstone
  '#CFA06C', // 7: sunlit mid-plate ridge
  '#E3BD87', // 8: dusty dune-gold crest
  '#F2D9AA', // 9: bleached lip rim highlight
  '#B8A182', // 10: inner baleen tooth root
  '#DFC9A4', // 11: mid crystalline baleen tooth
  '#FAF0D6', // 12: bright needle tooth tip / rim glint
  '#E7B368', // 13: cascading sand waterfall stream
  '#FF8E2B', // 14: deep spice-amber warning / fissure glow
  '#FFD166', // 15: incandescent sand-core ember / glint
];

export const SANDWORM_TXT_COLS = 152;
export const SANDWORM_TXT_ROWS = 54;
export const SANDWORM_TXT_FRAMES = 48;

export interface SandwormPaletteSummary {
  width: number;
  height: number;
  meanSkyHex: string;
  meanDuneHex: string;
  meanArmorHex: string;
}

const DEFAULT_SANDWORM_IMAGE = path.resolve(
  process.cwd(),
  'public/assets/aistudio/image_76568c05.png'
);

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  );
}

/**
 * Loads the reference Dune Sandworm PNG using the shared pure-Node RGB decoder.
 */
export function loadSandwormSourceImage(
  imagePath: string = DEFAULT_SANDWORM_IMAGE
): DecodedRgbImage {
  return decodePngRgb(fs.readFileSync(imagePath));
}

/**
 * Samples representative horizon, dune, and carapace tones directly from the PNG.
 */
export function sampleSandwormPaletteSummary(
  image: DecodedRgbImage
): SandwormPaletteSummary {
  const avgRegion = (x0: number, y0: number, x1: number, y1: number) => {
    const sx0 = Math.max(0, Math.floor(x0 * image.width));
    const sy0 = Math.max(0, Math.floor(y0 * image.height));
    const sx1 = Math.min(image.width, Math.ceil(x1 * image.width));
    const sy1 = Math.min(image.height, Math.ceil(y1 * image.height));
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    const step = 4;
    for (let y = sy0; y < sy1; y += step) {
      for (let x = sx0; x < sx1; x += step) {
        const i = (y * image.width + x) * 3;
        r += image.rgb[i];
        g += image.rgb[i + 1];
        b += image.rgb[i + 2];
        n++;
      }
    }
    return n > 0 ? rgbToHex(r / n, g / n, b / n) : '#C99252';
  };

  return {
    width: image.width,
    height: image.height,
    meanSkyHex: avgRegion(0.05, 0.04, 0.35, 0.2),
    meanDuneHex: avgRegion(0.65, 0.65, 0.95, 0.95),
    meanArmorHex: avgRegion(0.45, 0.22, 0.65, 0.6),
  };
}

/**
 * Generates a lightweight 48-frame pure-7-bit-ASCII breach asset directly from
 * `image_76568c05.png` with subtle cascading sandfall & billowing dust shimmer.
 */
export function generateSandwormTxt48(
  image: DecodedRgbImage,
  frameCount: number = SANDWORM_TXT_FRAMES,
  cols: number = SANDWORM_TXT_COLS,
  rows: number = SANDWORM_TXT_ROWS
): string {
  // Ordered dark-to-bright so deep abyssal maw & crevices stay dense while sunlit sky clears cleanly.
  const ramp = '@#W$9876543210?!abc;:+=-,._ ';
  const baseLum = new Float32Array(cols * rows);
  const baseEdge = new Float32Array(cols * rows);

  // Sample average luminance per ASCII cell directly from the RGB buffer (single fast pass).
  for (let r = 0; r < rows; r++) {
    const sy0 = Math.floor((r / rows) * image.height);
    const sy1 = Math.max(sy0 + 1, Math.floor(((r + 1) / rows) * image.height));
    for (let c = 0; c < cols; c++) {
      const sx0 = Math.floor((c / cols) * image.width);
      const sx1 = Math.max(sx0 + 1, Math.floor(((c + 1) / cols) * image.width));
      let sum = 0;
      let count = 0;
      // Stride sampling keeps runtime super fast (~5ms total for 152x54).
      const yStep = Math.max(1, Math.floor((sy1 - sy0) / 3));
      const xStep = Math.max(1, Math.floor((sx1 - sx0) / 3));
      for (let y = sy0; y < sy1; y += yStep) {
        for (let x = sx0; x < sx1; x += xStep) {
          const idx = (y * image.width + x) * 3;
          const lum =
            (0.299 * image.rgb[idx] +
              0.587 * image.rgb[idx + 1] +
              0.114 * image.rgb[idx + 2]) /
            255;
          sum += lum;
          count++;
        }
      }
      baseLum[r * cols + c] = count > 0 ? sum / count : 0.9;
    }
  }

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const gx = baseLum[r * cols + (c + 1)] - baseLum[r * cols + (c - 1)];
      const gy = baseLum[(r + 1) * cols + c] - baseLum[(r - 1) * cols + c];
      baseEdge[r * cols + c] = Math.min(1, Math.hypot(gx, gy) * 2.4);
    }
  }

  const out: string[] = [];
  for (let f = 0; f < frameCount; f++) {
    const phase = (f / frameCount) * Math.PI * 2;
    out.push(`FRAME ${f}`);
    for (let r = 0; r < rows; r++) {
      const ny = r / rows;
      let rowStr = '';
      for (let c = 0; c < cols; c++) {
        const nx = c / cols;
        const idx = r * cols + c;
        let lum = baseLum[idx];
        const edge = baseEdge[idx];

        // Subtle falling sand stream shimmer under the gaping maw & neck rim
        const inSandFall =
          nx > 0.28 && nx < 0.72 && ny > 0.42 && ny < 0.96;
        if (inSandFall) {
          const stream = Math.sin(c * 1.4 - f * 0.55) * Math.cos(r * 0.45 - f * 0.9);
          if (stream > 0.78 && edge < 0.28) {
            rowStr += stream > 0.91 ? ':' : '.';
            continue;
          }
        }

        // Gentle wind-borne golden dust drift across sunlit sky upper band
        if (ny < 0.34 && lum > 0.86) {
          const w = Math.sin(c * 0.19 - phase * 2 + r * 0.43);
          rowStr += w > 0.965 ? '.' : ' ';
          continue;
        }

        // Emphasize crisp geological armor ridges & radial baleen teeth contrast
        const contrasted = Math.max(
          0,
          Math.min(1, (lum - 0.5) * 1.18 + 0.5 - edge * 0.28)
        );
        const charIdx = Math.max(
          0,
          Math.min(ramp.length - 1, Math.round(contrasted * (ramp.length - 1)))
        );
        rowStr += ramp[charIdx];
      }
      out.push(rowStr);
    }
    if (f < frameCount - 1) out.push('');
  }

  return out.join('\n') + '\n';
}

export interface GenerateSandwormHtmlOptions {
  bossTitle?: string;
  bossSubtitle?: string;
  paletteSummary?: SandwormPaletteSummary;
}

/**
 * Emits standalone `Depthkeeper_Sandworm.html`:
 * - Fast startup (procedural 3D ASCII head maw + 4 armored ring segment sprites baked in <120ms)
 * - 100x detailed DUNE Sandworm (Shai-Hulud): 160+ radial crystalline baleen teeth in 3 staggered rings,
 *   3-lobe weathered sandstone lip carapace, 45 articulated body segments along `pathHistory`,
 *   live cascading ASCII sand waterfalls, sunlit Arrakis dune sky + subtle Depthkeeper trench grid
 * - All 4 Depthkeeper attacks upgraded with locked single-source-of-truth telegraphs:
 *   `SAND_BURROW`, `MAW_DEVOUR`, `SHALE_VOLLEY`, `DUNE_COLLAPSE`
 * - Full `WPBossStory` lore HUD with all 15 original Depthkeeper quotes, `WPBossLoading`,
 *   `WPBossTime`, lightweight procedural Web Audio `WPBossAudio`, `ws-shattered`, `MIMIC_CORE`,
 *   and `BOSS_ARENA_CMD` messaging.
 */
export function generateSandwormBossHtml(
  options: GenerateSandwormHtmlOptions = {}
): string {
  const title = options.bossTitle ?? 'Depthkeeper — Shai-Hulud';
  const subtitle = options.bossSubtitle ?? 'Dune Sandworm of the Trench Root';
  const safeTitle = escapeHtmlText(title);
  const safeSubtitle = escapeHtmlText(subtitle);

  const phases = [
    {
      time: 0,
      text: '"No hell lieth down here—only packed ash and cable."',
      pattern: 'gear_spit',
      cooldown: 6.0,
      speed: 0.55,
    },
    {
      time: 30,
      text: '"I coil fast lest the whole shell bleed dry."',
      pattern: 'devour',
      cooldown: 7.5,
      speed: 0.65,
    },
    {
      time: 60,
      text: '"Thou diggest toward ruin with thy blind blade."',
      pattern: 'burrow',
      cooldown: 9.0,
      speed: 0.78,
    },
    {
      time: 90,
      text: '"Hear the stone groan beneath my armored rings."',
      pattern: 'block_drop',
      cooldown: 5.0,
      speed: 0.9,
    },
    {
      time: 120,
      text: '"Even the deep trench dreadeth what lieth beyond."',
      pattern: 'gear_spit',
      cooldown: 4.0,
      speed: 1.0,
    },
    {
      time: 150,
      text: '"Begone! Stir not the anchor of Parataios!"',
      pattern: 'devour',
      cooldown: 6.8,
      speed: 1.12,
    },
    {
      time: 180,
      text: '"Khh! Thou chipped my buried sheath!"',
      pattern: 'burrow',
      cooldown: 7.6,
      speed: 1.25,
    },
    {
      time: 210,
      text: '"Rrah! Feel the trench quake at my wrath!"',
      pattern: 'block_drop',
      cooldown: 3.2,
      speed: 1.4,
    },
    {
      time: 240,
      text: '"Hngh—I shall crush thee between ash and iron!"',
      pattern: 'gear_spit',
      cooldown: 2.6,
      speed: 1.55,
    },
    {
      time: 270,
      text: '"Darest thou pry loose the spire\'s very spine?!"',
      pattern: 'devour',
      cooldown: 5.8,
      speed: 1.7,
    },
    {
      time: 300,
      text: '"AGHH—! My rings uncoil in agony!"',
      pattern: 'burrow',
      cooldown: 5.8,
      speed: 1.85,
    },
    {
      time: 330,
      text: '"Hrk… the floor shivereth beneath my belly…"',
      pattern: 'block_drop',
      cooldown: 2.2,
      speed: 2.0,
    },
    {
      time: 360,
      text: '"NGHH! Hold the shaft, or all drown!"',
      pattern: 'gear_spit',
      cooldown: 1.9,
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
      creature: 'dune-sandworm',
      title,
      subtitle,
      inks: SANDWORM_INKS,
      numSegments: 45,
      segmentSpacing: 6,
      totalDuration: 420,
      paletteSummary: options.paletteSummary ?? {
        width: 1920,
        height: 775,
        meanSkyHex: '#F3E5C8',
        meanDuneHex: '#C79253',
        meanArmorHex: '#8E623D',
      },
      introLine: '"Halt above the trench, stray. I bind the needle\'s root."',
      defeatLine: '"My grip slackeneth… in the ash-dark deep…"',
    },
    phases,
  };

  const payloadJson = safeJsonForScriptTag(JSON.stringify(payload));
  const faviconSvg =
    'data:image/svg+xml,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#2A1A10"/><circle cx="32" cy="32" r="24" fill="#A67448" stroke="#F2D9AA" stroke-width="3"/><circle cx="32" cy="32" r="14" fill="#060403" stroke="#E3BD87" stroke-width="2" stroke-dasharray="2 2"/><circle cx="32" cy="32" r="6" fill="#FF8E2B" opacity="0.5"/></svg>`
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
      background: #1C120B;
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
      opacity: 0.35;
      transition: opacity 0.8s ease, filter 0.8s ease;
    }
    .vignette {
      position: fixed;
      inset: 0;
      z-index: 4;
      pointer-events: none;
      background:
        radial-gradient(ellipse at 50% 42%, transparent 48%, rgba(20, 11, 5, 0.58) 100%),
        linear-gradient(180deg, rgba(255, 240, 206, 0.08) 0%, transparent 32%, rgba(28, 16, 8, 0.55) 100%);
    }
    #hud-top {
      position: fixed;
      top: 14px;
      left: 16px;
      right: 16px;
      z-index: 40;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      pointer-events: none;
    }
    #boss-badge {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 6px 12px;
      border-radius: 6px;
      background: rgba(24, 14, 8, 0.72);
      border: 1px solid rgba(231, 179, 104, 0.45);
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.38);
    }
    #boss-badge-title {
      font-size: clamp(11px, 1.4vw, 15px);
      font-weight: 900;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #FAF0D6;
    }
    #boss-badge-sub {
      font-size: clamp(9px, 1.0vw, 11px);
      letter-spacing: 0.12em;
      color: #E7B368;
      text-transform: uppercase;
    }
    #state-readout {
      padding: 5px 10px;
      border-radius: 6px;
      background: rgba(24, 14, 8, 0.7);
      border: 1px solid rgba(255, 142, 43, 0.4);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #FFD166;
      text-transform: uppercase;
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
      background: rgba(24, 13, 7, 0.82);
      border: 1px solid rgba(231, 179, 104, 0.75);
      border-radius: 999px;
      overflow: hidden;
      box-shadow: 0 0 18px rgba(255, 142, 43, 0.25);
    }
    #progress-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #9A6943 0%, #E7B368 48%, #FF8E2B 82%, #FFD166 100%);
      box-shadow: 0 0 12px rgba(255, 142, 43, 0.7);
      transition: width 0.18s linear;
    }
    #loading-screen {
      --hud-accent-rgb: 231, 179, 104;
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding: 24px;
      background: radial-gradient(circle at 50% 42%, #3A2416 0%, #160D08 75%);
      color: #FAF0D6;
      text-align: center;
      transition: opacity 0.4s ease;
    }
    #loading-title {
      font-size: clamp(1.1rem, 3.2vw, 2.2rem);
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      text-shadow: 0 0 22px rgba(255, 142, 43, 0.55);
    }
    #loading-bar-bg {
      width: min(380px, 78vw);
      height: 9px;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.65);
      border: 1px solid rgba(231, 179, 104, 0.75);
      overflow: hidden;
    }
    #loading-bar-fill {
      width: 0%;
      height: 100%;
      background: linear-gradient(90deg, #9A6943, #E7B368, #FFD166);
      transition: width 0.15s linear;
    }
    #loading-status {
      font-size: 11px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(242, 217, 170, 0.8);
    }
  </style>

  <!-- ==== BOSS STORY - typewriter lore HUD ==== -->
  <style id="wp-boss-story-style">
    #narrative-container {
      --hud-accent-rgb: 231, 179, 104;
      position: fixed;
      left: 50%;
      bottom: clamp(44px, 7.5vh, 72px);
      transform: translateX(-50%);
      z-index: 50;
      width: min(92vw, 980px);
      text-align: center;
      pointer-events: none;
      transition: opacity 0.45s ease;
    }
    #narrative {
      display: inline-block;
      max-width: 100%;
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      font-size: clamp(0.78rem, min(1.8vw, 3.0vh), 1.32rem);
      line-height: 1.28;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #FAF0D6;
      padding: clamp(7px, 1.1vh, 12px) clamp(14px, 2.2vw, 28px);
      background: linear-gradient(180deg, rgba(32, 19, 11, 0.88) 0%, rgba(15, 8, 4, 0.92) 100%);
      border: 1.5px solid rgba(var(--hud-accent-rgb), 0.82);
      border-radius: 8px;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 14px rgba(var(--hud-accent-rgb), 0.45);
      box-shadow: 0 8px 28px rgba(0, 0, 0, 0.48), inset 0 0 18px rgba(var(--hud-accent-rgb), 0.14);
    }
    #narrative[data-tone="danger"] { --hud-accent-rgb: 255, 110, 48; }
    #narrative[data-tone="warn"] { --hud-accent-rgb: 255, 209, 102; }
    #narrative[data-tone="success"] { --hud-accent-rgb: 145, 224, 175; }
    #narrative .wp-caret {
      display: inline-block;
      width: 0.55em;
      height: 1em;
      margin-left: 3px;
      vertical-align: -0.14em;
      background: rgb(var(--hud-accent-rgb));
      animation: wpStoryCaret 0.72s steps(2, start) infinite;
    }
    @keyframes wpStoryCaret { to { opacity: 0; } }
    @media (max-width: 640px) {
      #narrative-container { bottom: clamp(40px, 6.5vh, 62px); width: 94vw; }
      #narrative { font-size: clamp(0.7rem, 3.3vw, 0.96rem); letter-spacing: 0.06em; }
    }
  </style>
</head>
<body>
  <canvas id="grid-canvas"></canvas>
  <canvas id="boss-canvas" data-ws-mimic-boss="true"></canvas>
  <canvas id="arena-fx"></canvas>
  <div class="vignette"></div>

  <div id="hud-top">
    <div id="boss-badge">
      <div id="boss-badge-title">${safeTitle}</div>
      <div id="boss-badge-sub">${safeSubtitle}</div>
    </div>
    <div id="state-readout">COILED WATCH</div>
  </div>

  <div id="narrative-container">
    <div id="narrative">"Halt above the trench, stray. I bind the needle's root."</div>
  </div>

  <div id="timer-container">
    <div id="progress-bar-bg">
      <div id="progress-bar-fill"></div>
    </div>
  </div>

  <div id="loading-screen">
    <div id="loading-title">STIRRING SHAI-HULUD</div>
    <div id="loading-bar-bg"><div id="loading-bar-fill"></div></div>
    <div id="loading-status">SCULPTING ARMORED RINGS...</div>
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
          this.setProgress(100, 'THE SANDS BREAK');
          var screen = document.getElementById('loading-screen');
          if (screen) {
            screen.style.opacity = '0';
            setTimeout(function () {
              if (screen.parentNode) screen.parentNode.removeChild(screen);
            }, 420);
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
          for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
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
          playRoar: function () { tone(92, 34, 0.72, 'sawtooth', 0.11); noiseBurst(0.55, 220, 0.08); },
          playBurrow: function () { noiseBurst(0.65, 180, 0.12); tone(70, 28, 0.55, 'triangle', 0.12); },
          playErupt: function () { tone(120, 32, 0.8, 'sawtooth', 0.15); noiseBurst(0.75, 420, 0.15); },
          playVolley: function () { tone(240, 80, 0.25, 'square', 0.07); noiseBurst(0.18, 920, 0.06); },
          playSlam: function () { tone(105, 30, 0.36, 'triangle', 0.14); noiseBurst(0.28, 260, 0.1); },
          playDefeat: function () { tone(130, 26, 1.3, 'sawtooth', 0.14); noiseBurst(1.1, 190, 0.12); }
        };
      })();
    })();
  </script>

  <script>
    (function () {
      const DATA = window.__SANDWORM_DATA__;
      const INKS = DATA.meta.inks;
      const NUM_SEGMENTS = DATA.meta.numSegments;
      const SEGMENT_SPACING = DATA.meta.segmentSpacing;
      const phases = DATA.phases;

      const gridCanvas = document.getElementById('grid-canvas');
      const gctx = gridCanvas.getContext('2d');
      const canvas = document.getElementById('boss-canvas');
      const ctx = canvas.getContext('2d');
      const fxCanvas = document.getElementById('arena-fx');
      const fctx = fxCanvas.getContext('2d');
      const stateReadout = document.getElementById('state-readout');

      let width = 1280;
      let height = 720;
      let dpr = 1;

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
      }
      window.addEventListener('resize', resizeAll);
      resizeAll();

      // ============================================================
      // 1. DETERMINISTIC FAST HASH FOR SCULPTED SANDSTONE FISSURES
      // ============================================================
      function hash2(a, b) {
        const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
        return s - Math.floor(s);
      }
      function smoothNoise(x, y) {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx);
        const uy = fy * fy * (3 - 2 * fy);
        const a = hash2(ix, iy);
        const b = hash2(ix + 1, iy);
        const c = hash2(ix, iy + 1);
        const d = hash2(ix + 1, iy + 1);
        return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
      }
      function fbm(x, y) {
        return (
          smoothNoise(x, y) * 0.56 +
          smoothNoise(x * 2.13, y * 2.13) * 0.28 +
          smoothNoise(x * 4.27, y * 4.27) * 0.16
        );
      }

      // ============================================================
      // 2. PRE-BAKE 100x DETAILED 3D ASCII SHAI-HULUD SPRITES (<140ms)
      //    Head: 6 maw states with 190+ radial crystalline baleen teeth
      //    Body: 4 weathered sandstone armor-ring variants (solid, sunlit!)
      // ============================================================
      const HEAD_STATES = 6;
      const BODY_VARIANTS = 4;
      const headSprites = [];
      const bodySprites = [];
      const enragedSprites = [];

      function pickInkByLum(lum, toothWeight, spiceGlow) {
        if (toothWeight > 0.5) {
          if (lum > 0.80) return INKS[12];
          if (lum > 0.54) return INKS[11];
          return INKS[10];
        }
        if (spiceGlow > 0.45) return INKS[15];
        if (spiceGlow > 0.22) return INKS[14];
        if (lum < 0.08) return INKS[0];
        if (lum < 0.16) return INKS[1];
        if (lum < 0.26) return INKS[2];
        if (lum < 0.36) return INKS[3];
        if (lum < 0.46) return INKS[4];
        if (lum < 0.56) return INKS[5];
        if (lum < 0.66) return INKS[6];
        if (lum < 0.76) return INKS[7];
        if (lum < 0.86) return INKS[8];
        return INKS[9];
      }

      function glyphFor(lum, ang, isTooth, isCrack) {
        if (isCrack) return lum < 0.28 ? '#' : '=';
        if (isTooth) {
          const deg = ((ang * 180 / Math.PI) % 180 + 180) % 180;
          if (deg < 24 || deg > 156) return '-';
          if (deg < 66) return '\\\\';
          if (deg < 114) return '|';
          return '/';
        }
        // Dense sunlit rock glyphs on bright ridges so dark backing never bleeds through!
        const ramp = '.,:;+=xX#%&MWB@';
        const idx = Math.max(0, Math.min(ramp.length - 1, Math.round(lum * (ramp.length - 1))));
        return ramp[idx];
      }

      function bakeHeadSprite(openAmount) {
        const size = 296;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const c = off.getContext('2d');
        const cx = size / 2;
        const cy = size / 2;

        // Warm sunlit sandstone carapace base underneath the ASCII shell
        const outerGrad = c.createRadialGradient(cx - 24, cy - 34, 48, cx, cy, 138);
        outerGrad.addColorStop(0.0, '#050302');
        outerGrad.addColorStop(0.32 + openAmount * 0.13, '#0B0603');
        outerGrad.addColorStop(0.56 + openAmount * 0.06, '#5A3A23');
        outerGrad.addColorStop(0.76, '#A67549');
        outerGrad.addColorStop(0.90, '#C99661');
        outerGrad.addColorStop(0.97, '#8E5E38');
        outerGrad.addColorStop(1.0, 'rgba(90,57,35,0)');
        c.fillStyle = outerGrad;
        c.beginPath();
        c.arc(cx, cy, 137, 0, Math.PI * 2);
        c.fill();

        // Crisp 3-lobe scalloped Shai-Hulud armor carapace sculpted in ASCII glyphs
        const cols = 64;
        const rows = 48;
        const cw = (size * 0.93) / cols;
        const ch = (size * 0.93) / rows;
        const x0 = cx - (cols * cw) / 2;
        const y0 = cy - (rows * ch) / 2;

        c.font = 'bold ' + Math.round(ch * 1.18) + 'px "Courier New", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';

        const innerR = 0.21 + openAmount * 0.18;
        const midR = 0.60 + openAmount * 0.05;

        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const nx = (col + 0.5) / cols * 2 - 1;
            const ny = (row + 0.5) / rows * 2 - 1;
            const r = Math.hypot(nx, ny);
            const ang = Math.atan2(ny, nx);

            const lobe =
              0.044 * Math.cos(ang * 3 + 0.3) +
              0.018 * Math.sin(ang * 7) +
              (fbm(nx * 4.5 + 7, ny * 4.5 + 3) - 0.5) * 0.055;
            const outerEdge = 0.94 + lobe;
            if (r > outerEdge) continue;

            // Pitch-black abyssal throat center
            if (r < innerR * 0.78) {
              const ember = openAmount > 0.45 ? Math.max(0, (1 - r / (innerR * 0.78)) * openAmount * 0.5) : 0;
              if (ember > 0.24 && (row + col) % 3 === 0) {
                c.fillStyle = ember > 0.4 ? INKS[15] : INKS[14];
                c.fillText('*', x0 + (col + 0.5) * cw, y0 + (row + 0.5) * ch);
              } else {
                c.fillStyle = INKS[0];
                c.fillText('@', x0 + (col + 0.5) * cw, y0 + (row + 0.5) * ch);
              }
              continue;
            }

            // Inside gaping baleen-teeth funnel (soft shadowed base behind vector needles)
            if (r < midR) {
              const tRing = (r - innerR * 0.78) / (midR - innerR * 0.78);
              const f1 = Math.abs(Math.sin(ang * 42));
              const f2 = Math.abs(Math.sin(ang * 64 + 0.55));
              const isTooth = Math.max(f1, f2) > 0.52 - tRing * 0.14;
              const sun = 0.62 + 0.38 * Math.cos(ang + 2.25);
              const lum = isTooth
                ? Math.min(1, 0.44 + tRing * 0.46 + sun * 0.12)
                : Math.max(0.06, tRing * 0.24);
              c.fillStyle = pickInkByLum(lum, isTooth ? 1 : 0, 0);
              c.fillText(isTooth ? glyphFor(lum, ang, true, false) : ':', x0 + (col + 0.5) * cw, y0 + (row + 0.5) * ch);
              continue;
            }

            // Outer heavy segmented sandstone ring carapace with deep strata fissures & sunlit top dust
            const rimT = (r - midR) / Math.max(0.01, outerEdge - midR);
            const ridgeWave = Math.cos(rimT * Math.PI * 3.2);
            const plateSeam = Math.abs(Math.sin(ang * 13 + fbm(nx * 5, ny * 5) * 1.6));
            const isCrack = plateSeam < 0.095;
            const n = fbm(nx * 6.8 + 11, ny * 6.8 + 4);
            const light = Math.max(0.18, Math.min(1, (-nx * 0.32 - ny * 0.74) * 0.46 + 0.66));
            const dome = Math.sin(Math.min(1, rimT) * Math.PI);
            let lum = light * (0.58 + 0.34 * dome) + ridgeWave * 0.08 + (n - 0.5) * 0.18;
            if (isCrack) lum *= 0.36;
            if (rimT < 0.16) lum += 0.14; // bright dusty inner lip bevel
            if (ny < -0.28 && rimT > 0.45) lum += 0.08; // sunlit desert sand cap
            lum = Math.max(0.14, Math.min(0.98, lum));

            const spiceGlow = isCrack && openAmount > 0.78 && rimT < 0.55 ? 0.34 : 0;
            c.fillStyle = pickInkByLum(lum, 0, spiceGlow);
            c.fillText(glyphFor(lum, ang, false, isCrack), x0 + (col + 0.5) * cw, y0 + (row + 0.5) * ch);
          }
        }

        // Crisp 3D rim edge shading around outer lip
        c.strokeStyle = 'rgba(244, 220, 176, 0.35)';
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(cx - 2, cy - 2, 129, Math.PI * 1.05, Math.PI * 1.88);
        c.stroke();

        // Layer 3 staggered rings of razor-sharp vector crystalline baleen teeth (198 needles!)
        const toothCounts = [58, 66, 74];
        toothCounts.forEach((cnt, layer) => {
          const rOuter = (midR + 0.015 - layer * 0.048) * (size * 0.465);
          const rInner = (innerR * (0.85 + layer * 0.10)) * (size * 0.465);
          c.lineWidth = layer === 0 ? 1.7 : layer === 1 ? 1.3 : 0.95;
          for (let i = 0; i < cnt; i++) {
            const ang = (i / cnt) * Math.PI * 2 + layer * 0.04;
            const jitter = (hash2(i, layer + openAmount * 9) - 0.5) * 6.5;
            const sun = 0.54 + 0.46 * Math.cos(ang + 2.35);
            c.strokeStyle =
              layer === 2 && sun > 0.68
                ? INKS[12]
                : sun > 0.52
                  ? INKS[11]
                  : INKS[10];
            c.globalAlpha = 0.78 + sun * 0.22;
            c.beginPath();
            c.moveTo(cx + Math.cos(ang) * rOuter, cy + Math.sin(ang) * rOuter);
            c.lineTo(
              cx + Math.cos(ang + 0.014) * (rInner + jitter),
              cy + Math.sin(ang + 0.014) * (rInner + jitter)
            );
            c.stroke();
          }
        });
        c.globalAlpha = 1;

        return off;
      }

      function bakeBodySprite(variant, enraged) {
        const size = 224;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const c = off.getContext('2d');
        const cx = size / 2;
        const cy = size / 2;

        // Bright sunlit warm sandstone body backing matching image_76568c05.png
        const baseG = c.createRadialGradient(cx - 24, cy - 30, 14, cx, cy, 102);
        baseG.addColorStop(0, enraged ? '#DB9D62' : '#CFA06C');
        baseG.addColorStop(0.45, enraged ? '#B87A45' : '#A87446');
        baseG.addColorStop(0.78, '#6B4427');
        baseG.addColorStop(0.94, '#432816');
        baseG.addColorStop(1, 'rgba(58, 36, 22, 0)');
        c.fillStyle = baseG;
        c.beginPath();
        c.arc(cx, cy, 101, 0, Math.PI * 2);
        c.fill();

        const cols = 42;
        const rows = 34;
        const cw = (size * 0.90) / cols;
        const ch = (size * 0.90) / rows;
        const x0 = cx - (cols * cw) / 2;
        const y0 = cy - (rows * ch) / 2;
        c.font = 'bold ' + Math.round(ch * 1.15) + 'px "Courier New", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';

        const seed = variant * 13.7;
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const nx = (col + 0.5) / cols * 2 - 1;
            const ny = (row + 0.5) / rows * 2 - 1;
            const r = Math.hypot(nx, ny);
            const ang = Math.atan2(ny, nx);
            const ridge = 0.036 * Math.cos(ang * 6 + seed * 0.25);
            const n = fbm(nx * 5.2 + seed, ny * 5.2 + 3.1);
            const outerR = 0.93 + ridge + (n - 0.5) * 0.045;
            if (r > outerR) continue;

            // Warm Arrakis upper-left sunlight over cylindrical armor ring
            const nz = Math.sqrt(Math.max(0.02, 1 - Math.min(0.98, r * r)));
            const light = Math.max(0.22, Math.min(1, -nx * 0.34 - ny * 0.56 + nz * 0.72));
            const plateCrack = Math.abs(Math.sin(ang * 10 + seed + n * 1.5)) < 0.085;
            const ringStep = Math.cos(r * Math.PI * 3.2 + variant * 0.5) * 0.08;
            const dorsalBoost = Math.exp(-Math.pow(nx * 2.2, 2)) * (ny < 0.1 ? 0.12 : 0.02);

            let lum = light * 0.84 + ringStep + dorsalBoost + (n - 0.5) * 0.16;
            if (plateCrack) lum *= 0.36;
            // Subtle warm golden sand edge highlight along sunlit rim
            if (r > 0.78 && ny < 0.1) lum += 0.10;
            lum = Math.max(0.16, Math.min(0.97, lum));

            // Clean subtle amber crevice glow when enraged — no noisy orange confetti!
            const spiceGlow = enraged && plateCrack && r < 0.78 ? 0.30 : 0;
            c.fillStyle = pickInkByLum(lum, 0, spiceGlow);
            c.fillText(glyphFor(lum, ang, false, plateCrack), x0 + (col + 0.5) * cw, y0 + (row + 0.5) * ch);
          }
        }

        // Crisp dark ring-plate bevel outline so every armor segment reads distinctly along the arch
        c.strokeStyle = 'rgba(42, 24, 13, 0.55)';
        c.lineWidth = 3.0;
        c.beginPath();
        c.arc(cx, cy, 94, 0, Math.PI * 2);
        c.stroke();

        // Warm dusty crest highlight arc
        c.strokeStyle = 'rgba(244, 222, 180, 0.36)';
        c.lineWidth = 2.0;
        c.beginPath();
        c.arc(cx - 2, cy - 2, 91, Math.PI * 1.05, Math.PI * 1.78);
        c.stroke();

        return off;
      }

      window.WPBossLoading.setProgress(25, 'CARVING 198 BALEEN TEETH...');
      for (let i = 0; i < HEAD_STATES; i++) {
        headSprites.push(bakeHeadSprite(i / (HEAD_STATES - 1)));
      }
      window.WPBossLoading.setProgress(65, 'FORGING ARMORED SANDSTONE RINGS...');
      for (let v = 0; v < BODY_VARIANTS; v++) {
        bodySprites.push(bakeBodySprite(v, false));
        enragedSprites.push(bakeBodySprite(v, true));
      }

      // ============================================================
      // 3. ARRAKIS SUNLIT DUNE SKY + DEPTHKEEPER TRENCH GRID
      // ============================================================
      let gridOffset = 0;
      const dustMotes = Array.from({ length: 52 }, (_, i) => ({
        x: Math.random() * 1400,
        y: Math.random() * 900,
        speed: 22 + (i % 7) * 10,
        size: 1.5 + (i % 4) * 1.15,
        alpha: 0.24 + (i % 5) * 0.09,
        phase: i * 0.7,
      }));

      function drawDesertBackdrop(dt, t) {
        const skyGrad = gctx.createLinearGradient(0, 0, 0, height);
        skyGrad.addColorStop(0.0, '#F7EBD2');
        skyGrad.addColorStop(0.24, '#ECCF99');
        skyGrad.addColorStop(0.42, '#D4A161');
        skyGrad.addColorStop(0.68, '#A9733F');
        skyGrad.addColorStop(1.0, '#6A4021');
        gctx.fillStyle = skyGrad;
        gctx.fillRect(0, 0, width, height);

        const sunGrad = gctx.createRadialGradient(width * 0.30, height * 0.14, 10, width * 0.30, height * 0.14, Math.max(width, height) * 0.54);
        sunGrad.addColorStop(0, 'rgba(255, 252, 238, 0.80)');
        sunGrad.addColorStop(0.32, 'rgba(248, 218, 158, 0.30)');
        sunGrad.addColorStop(1, 'rgba(245, 214, 152, 0)');
        gctx.fillStyle = sunGrad;
        gctx.fillRect(0, 0, width, height);

        // 4 Sweeping golden desert dune layers matching image_76568c05.png
        const duneLayers = [
          { baseY: height * 0.34, amp: 24, freq: 0.0040, spd: 0.025, fill: '#E4C086', crest: '#FDF0D1' },
          { baseY: height * 0.43, amp: 34, freq: 0.0031, spd: 0.05, fill: '#D3A262', crest: '#F4DAAB' },
          { baseY: height * 0.56, amp: 46, freq: 0.0023, spd: 0.095, fill: '#B87E45', crest: '#E9C486' },
          { baseY: height * 0.72, amp: 58, freq: 0.0017, spd: 0.16, fill: '#8C562C', crest: '#D8A665' },
        ];
        duneLayers.forEach((d, li) => {
          gctx.beginPath();
          gctx.moveTo(0, height);
          for (let x = 0; x <= width + 32; x += 32) {
            const y =
              d.baseY +
              Math.sin(x * d.freq + t * d.spd + li * 2.2) * d.amp +
              Math.cos(x * d.freq * 2.1 - t * d.spd * 0.6) * d.amp * 0.34;
            gctx.lineTo(x, y);
          }
          gctx.lineTo(width, height);
          gctx.closePath();
          gctx.fillStyle = d.fill;
          gctx.fill();

          gctx.beginPath();
          for (let x = 0; x <= width + 32; x += 32) {
            const y =
              d.baseY +
              Math.sin(x * d.freq + t * d.spd + li * 2.2) * d.amp +
              Math.cos(x * d.freq * 2.1 - t * d.spd * 0.6) * d.amp * 0.34;
            if (x === 0) gctx.moveTo(x, y);
            else gctx.lineTo(x, y);
          }
          gctx.strokeStyle = d.crest;
          gctx.lineWidth = li === 3 ? 2.6 : 1.4;
          gctx.globalAlpha = 0.56;
          gctx.stroke();
          gctx.globalAlpha = 1;
        });

        // Subtle Depthkeeper perspective trench grid across lower dunes
        const horizonY = height * 0.42;
        gridOffset = (gridOffset + dt * 26) % 52;
        gctx.lineWidth = 1;
        for (let y = horizonY; y < height; y += Math.pow((y - horizonY) * 0.055, 1.45) + 12) {
          const a = Math.min(0.22, ((y - horizonY) / (height - horizonY)) * 0.24);
          gctx.strokeStyle = 'rgba(58, 36, 22, ' + a.toFixed(3) + ')';
          gctx.beginPath();
          gctx.moveTo(0, y);
          gctx.lineTo(width, y);
          gctx.stroke();
        }
        const cx = width * 0.5;
        for (let x = -width * 0.8; x <= width * 1.8; x += 120) {
          gctx.strokeStyle = 'rgba(255, 224, 162, 0.14)';
          gctx.beginPath();
          gctx.moveTo(cx, horizonY);
          gctx.lineTo(x + gridOffset * ((x - cx) / 120) * 0.25, height);
          gctx.stroke();
        }

        // Drifting golden sand-sheet motes
        for (const m of dustMotes) {
          m.x = (m.x + m.speed * dt) % (width + 40);
          const py = m.y % height + Math.sin(t * 0.8 + m.phase) * 14;
          gctx.fillStyle = 'rgba(250, 234, 196, ' + m.alpha.toFixed(2) + ')';
          gctx.beginPath();
          gctx.arc(m.x - 20, py, m.size, 0, Math.PI * 2);
          gctx.fill();
        }
      }

      // ============================================================
      // 4. ENCOUNTER STATE, ARTICULATED 45-SEGMENT WORM & TELEGRAPHS
      // ============================================================
      let bossX = width * 0.5;
      let bossY = height * 0.44;
      let bossAngle = Math.PI * 0.82;
      let bossScale = 1.0;
      let headOpen = 0.24;
      let bossState = 'patrol';
      let currentPattern = 'gear_spit';
      let currentSpeed = 0.7;
      let stateTimer = 0;
      let gameTime = 0;
      let nextAttackTime = 2.6;
      let currentPhase = null;
      let timelineStarted = true;
      let isBossDead = false;
      let shakeAmp = 0;
      let userMovedPointer = false;
      let targetX = width * 0.26;
      let targetY = height * 0.62;
      let patrolTargetX = width * 0.68;
      let patrolTargetY = height * 0.38;
      let dashTargetX = bossX;
      let dashTargetY = bossY;

      const pathHistory = [];
      const wormHoles = [];
      const sandStreams = [];
      const projectiles = [];
      const fallingSlabs = [];
      const telegraphs = [];

      function seedWormBody() {
        pathHistory.length = 0;
        const startX = width * 0.49;
        const startY = height * 0.34;
        bossX = startX;
        bossY = startY;
        bossAngle = Math.PI * 0.94;
        bossScale = 1.0;
        // Iconic sweeping Dune arch rising cleanly out of the dunes like image_76568c05.png
        for (let i = 0; i < NUM_SEGMENTS * SEGMENT_SPACING + 20; i++) {
          const t = i / (NUM_SEGMENTS * SEGMENT_SPACING);
          const px = startX + t * Math.min(340, width * 0.29) + Math.sin(t * Math.PI * 1.3) * 115;
          const py = startY + Math.pow(t, 0.88) * Math.min(270, height * 0.38) - Math.sin(t * Math.PI) * 58;
          const prevX = i === 0 ? px - 14 : pathHistory[i - 1].x;
          const prevY = i === 0 ? py - 3 : pathHistory[i - 1].y;
          pathHistory.push({
            x: px,
            y: py,
            angle: Math.atan2(prevY - py, prevX - px),
            scale: 1.0,
          });
        }
      }
      seedWormBody();

      function setStateLabel(text) {
        if (stateReadout) stateReadout.textContent = text;
      }

      function spawnSandWaterfall(x, y, count, speedMul) {
        for (let i = 0; i < count; i++) {
          sandStreams.push({
            x: x + (Math.random() - 0.5) * 112,
            y: y + (Math.random() - 0.5) * 44,
            vx: (Math.random() - 0.5) * 28 * speedMul,
            vy: (78 + Math.random() * 155) * speedMul,
            life: 0.65 + Math.random() * 0.85,
            maxLife: 1.5,
            glyph: [':', '|', '.', ',', ';', '!'][Math.floor(Math.random() * 6)],
            size: 11 + Math.random() * 7,
            dust: Math.random() > 0.56,
          });
        }
        if (sandStreams.length > 340) sandStreams.splice(0, sandStreams.length - 340);
      }

      function triggerCommand(cmd) {
        if (isBossDead && cmd !== 'RESET') return;
        const c = String(cmd || '').toUpperCase();
        if (c === 'RESET') {
          isBossDead = false;
          bossState = 'patrol';
          stateTimer = 0;
          gameTime = 0;
          currentPhase = null;
          nextAttackTime = 2.6;
          telegraphs.length = 0;
          projectiles.length = 0;
          fallingSlabs.length = 0;
          wormHoles.length = 0;
          canvas.classList.remove('ws-shattered');
          seedWormBody();
          setStateLabel('COILED WATCH');
          window.WPBossStory.say(DATA.meta.introLine);
          return;
        }
        if (c === 'SAND_BURROW' || c === 'BURROW') {
          bossState = 'burrow_down';
          currentPattern = 'burrow';
          stateTimer = 0;
          telegraphs.length = 0;
          setStateLabel('SAND BURROW');
          window.WPBossAudio.playBurrow();
          window.WPBossStory.say('"Thou diggest toward ruin with thy blind blade."', 'warn');
        } else if (c === 'MAW_DEVOUR' || c === 'DEVOUR') {
          bossState = 'devour_windup';
          currentPattern = 'devour';
          stateTimer = 0;
          telegraphs.length = 0;
          const dx = targetX - bossX;
          const dy = targetY - bossY;
          dashTargetX = bossX + dx * 0.72;
          dashTargetY = bossY + dy * 0.72;
          const ang = Math.atan2(targetY - bossY, targetX - bossX);
          telegraphs.push({
            kind: 'cone',
            x: bossX,
            y: bossY,
            angle: ang,
            spread: 0.56,
            radius: Math.min(460, Math.max(width, height) * 0.45),
            elapsed: 0,
            duration: 1.5,
            fired: false,
          });
          setStateLabel('MAW DEVOUR');
          window.WPBossAudio.playRoar();
          window.WPBossStory.say('"Darest thou pry loose the spire\\'s very spine?!"', 'danger');
        } else if (c === 'SHALE_VOLLEY' || c === 'GEAR_SPIT') {
          bossState = 'gear_spit';
          currentPattern = 'gear_spit';
          stateTimer = 0;
          telegraphs.length = 0;
          setStateLabel('SHALE VOLLEY');
          window.WPBossStory.say('"Hear the stone groan beneath my armored rings."', 'warn');
          queueShaleVolley(0.65);
        } else if (c === 'DUNE_COLLAPSE' || c === 'BLOCK_DROP') {
          bossState = 'block_drop';
          currentPattern = 'block_drop';
          stateTimer = 0;
          telegraphs.length = 0;
          setStateLabel('DUNE COLLAPSE');
          window.WPBossStory.say('"Rrah! Feel the trench quake at my wrath!"', 'danger');
          queueDuneSlabs(5);
        }
      }

      function queueShaleVolley(delaySec) {
        const count = 14 + Math.floor(currentSpeed * 6);
        const angOffset = Math.random() * Math.PI * 2;
        const originX = bossX + Math.cos(bossAngle) * 44;
        const originY = bossY + Math.sin(bossAngle) * 44;
        for (let i = 0; i < count; i++) {
          const ang = angOffset + (i / count) * Math.PI * 2;
          telegraphs.push({
            kind: 'ray',
            x: originX,
            y: originY,
            angle: ang,
            length: Math.max(width, height) * 0.65,
            elapsed: 0,
            duration: delaySec,
            fired: false,
            onFire: function () {
              const spd = 290 + currentSpeed * 120;
              projectiles.push({
                x: this.x,
                y: this.y,
                vx: Math.cos(this.angle) * spd,
                vy: Math.sin(this.angle) * spd,
                life: 3.0,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 8,
                size: 11 + Math.random() * 6,
                kind: 'shale',
              });
            },
          });
        }
      }

      function queueDuneSlabs(count) {
        for (let i = 0; i < count; i++) {
          const tx = i === 0 ? targetX : 120 + Math.random() * Math.max(200, width - 240);
          const ty = i === 0 ? Math.max(height * 0.45, targetY) : height * 0.46 + Math.random() * Math.max(120, height * 0.42);
          const delay = 0.85 + i * 0.24;
          const r = 52 + Math.random() * 18;
          telegraphs.push({
            kind: 'crater',
            x: tx,
            y: ty,
            radius: r,
            elapsed: 0,
            duration: delay,
            fired: false,
            onFire: function () {
              fallingSlabs.push({
                x: this.x,
                y: this.y,
                startY: -80,
                radius: this.radius,
                progress: 0,
                duration: 0.22,
                impacted: false,
              });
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
        if (e && e.data && e.data.action === 'BOSS_ARENA_CMD') {
          triggerCommand(e.data.cmd);
        }
      });
      window.addEventListener('purgatory-boss-reset', function () {
        triggerCommand('RESET');
      });

      window.__SANDWORM_DEBUG__ = {
        trigger: triggerCommand,
        getState: function () {
          return { bossState, bossX, bossY, bossScale, headOpen, numTelegraphs: telegraphs.length, numProjectiles: projectiles.length };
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
          window.WPBossAudio.playDefeat();
          window.WPBossStory.say(DATA.meta.defeatLine, 'success');
          setStateLabel('UNCOILED');
        }
      });
      shatterObserver.observe(canvas, { attributes: true, attributeFilter: ['class'] });

      // ============================================================
      // 5. SIMULATION UPDATE & RENDER LOOP
      // ============================================================
      let prevTime = performance.now();

      function update(dt, t) {
        if (!userMovedPointer) {
          targetX = width * 0.5 + Math.cos(t * 0.52) * Math.min(280, width * 0.30);
          targetY = height * 0.62 + Math.sin(t * 0.85) * Math.min(110, height * 0.16);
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

        if (bossState === 'patrol' || bossState === 'gear_spit' || bossState === 'block_drop') {
          const pdx = patrolTargetX - bossX;
          const pdy = patrolTargetY - bossY;
          if (pdx * pdx + pdy * pdy < 18000 || Math.random() < dt * 0.6) {
            patrolTargetX = 160 + Math.random() * Math.max(120, width - 320);
            patrolTargetY = height * 0.24 + Math.random() * Math.max(120, height * 0.40);
          }
          const tAng = Math.atan2(patrolTargetY - bossY, patrolTargetX - bossX);
          let diff = tAng - bossAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bossAngle += diff * Math.min(1, dt * 2.6);
          const spd = (108 + currentSpeed * 60);
          bossX += Math.cos(bossAngle) * spd * dt;
          bossY += Math.sin(bossAngle) * spd * dt;
          headOpen += (0.26 + Math.sin(t * 2.4) * 0.08 - headOpen) * Math.min(1, dt * 5);

          // Rich continuous sand waterfalls cascading off the worm's lower jaw lip!
          if (Math.random() < dt * 44) {
            spawnSandWaterfall(bossX + Math.cos(bossAngle) * 18, bossY + 54, 3, 1.0);
          }
          if (bossState === 'gear_spit') {
            if (stateTimer > 1.25 && stateTimer - dt <= 1.25) {
              window.WPBossAudio.playVolley();
              queueShaleVolley(0.55);
            }
            if (stateTimer > 2.4) {
              bossState = 'patrol';
              setStateLabel('COILED WATCH');
            }
          } else if (bossState === 'block_drop' && stateTimer > 2.3) {
            bossState = 'patrol';
            setStateLabel('COILED WATCH');
          }
        } else if (bossState === 'devour_windup') {
          const ang = Math.atan2(dashTargetY - bossY, dashTargetX - bossX);
          let diff = ang - bossAngle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          bossAngle += diff * Math.min(1, dt * 8);
          bossX += (dashTargetX - bossX) * (1 - Math.exp(-dt * 4.5));
          bossY += (dashTargetY - bossY) * (1 - Math.exp(-dt * 4.5));
          headOpen += (1.0 - headOpen) * Math.min(1, dt * 6);
          if (telegraphs[0] && telegraphs[0].kind === 'cone') {
            telegraphs[0].x = bossX + Math.cos(bossAngle) * 32;
            telegraphs[0].y = bossY + Math.sin(bossAngle) * 32;
            telegraphs[0].angle = bossAngle;
          }
          if (stateTimer >= 0.72) {
            bossState = 'devour_vacuum';
            stateTimer = 0;
            shakeAmp = 5;
          }
        } else if (bossState === 'devour_vacuum') {
          headOpen = 0.88 + Math.sin(t * 28) * 0.12;
          shakeAmp = Math.max(shakeAmp, 3.2);
          for (let i = 0; i < 4; i++) {
            const ang = bossAngle + (Math.random() - 0.5) * 1.1;
            const dist = 220 + Math.random() * 240;
            sandStreams.push({
              x: bossX + Math.cos(ang) * dist,
              y: bossY + Math.sin(ang) * dist,
              vx: -Math.cos(ang) * 440,
              vy: -Math.sin(ang) * 440,
              life: 0.45,
              maxLife: 0.45,
              glyph: Math.random() > 0.5 ? ':' : '.',
              size: 13,
              dust: true,
            });
          }
          if (stateTimer >= 1.25) {
            bossState = 'patrol';
            setStateLabel('COILED WATCH');
            telegraphs.length = 0;
          }
        } else if (bossState === 'burrow_down') {
          bossScale = Math.max(0, bossScale - dt * 1.5);
          bossX += Math.cos(bossAngle) * 240 * dt;
          bossY += Math.sin(bossAngle) * 240 * dt;
          if (Math.random() < dt * 36) spawnSandWaterfall(bossX, bossY, 4, 1.25);
          if (bossScale <= 0) {
            bossState = 'burrow_hidden';
            stateTimer = 0;
            const holeY = Math.max(height * 0.46, bossY);
            wormHoles.push({ x: bossX, y: holeY, radius: 0, maxRadius: 76, life: 4.5, maxLife: 4.5 });
            const eruptY = Math.max(height * 0.46, targetY);
            telegraphs.push({
              kind: 'crater',
              x: targetX,
              y: eruptY,
              radius: 145,
              elapsed: 0,
              duration: 1.45,
              fired: false,
              erupt: true,
            });
            dashTargetX = targetX;
            dashTargetY = eruptY;
          }
        } else if (bossState === 'burrow_hidden') {
          bossAngle += dt * 10;
          bossX = dashTargetX + Math.cos(bossAngle) * 22;
          bossY = dashTargetY + Math.sin(bossAngle) * 22;
          if (stateTimer >= 1.45) {
            bossState = 'burrow_up';
            stateTimer = 0;
            bossAngle = Math.atan2(targetY - bossY, targetX - bossX);
            wormHoles.push({ x: bossX, y: Math.max(height * 0.46, bossY), radius: 0, maxRadius: 88, life: 5.0, maxLife: 5.0 });
            shakeAmp = 22;
            window.WPBossAudio.playErupt();
            spawnSandWaterfall(bossX, bossY, 42, 1.9);
            for (let i = 0; i < 18; i++) {
              const a = (i / 18) * Math.PI * 2;
              const spd = 240 + Math.random() * 210;
              projectiles.push({
                x: bossX,
                y: bossY,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                life: 1.35,
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 10,
                size: 12 + Math.random() * 8,
                kind: 'shale',
              });
            }
          }
        } else if (bossState === 'burrow_up') {
          bossScale = Math.min(1, bossScale + dt * 2.2);
          bossX += Math.cos(bossAngle) * 260 * dt;
          bossY += Math.sin(bossAngle) * 260 * dt;
          if (Math.random() < dt * 32) spawnSandWaterfall(bossX, bossY + 26, 3, 1.35);
          if (bossScale >= 1) {
            bossState = 'patrol';
            setStateLabel('COILED WATCH');
          }
        }

        // Tighter spacing along pathHistory creates one continuous colossal armored tube
        const headRec = pathHistory[0];
        if (!headRec || Math.hypot(bossX - headRec.x, bossY - headRec.y) > 4.2) {
          pathHistory.unshift({ x: bossX, y: bossY, angle: bossAngle, scale: bossScale });
          const maxLen = NUM_SEGMENTS * SEGMENT_SPACING + 20;
          if (pathHistory.length > maxLen) pathHistory.pop();
        }

        for (let i = wormHoles.length - 1; i >= 0; i--) {
          const h = wormHoles[i];
          h.radius = Math.min(h.maxRadius, h.radius + dt * 190);
          h.life -= dt;
          if (h.life <= 0) wormHoles.splice(i, 1);
        }

        for (let i = sandStreams.length - 1; i >= 0; i--) {
          const s = sandStreams[i];
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.life -= dt;
          if (s.life <= 0) sandStreams.splice(i, 1);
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
          p.rot += p.vRot * dt;
          p.life -= dt;
          if (p.life <= 0) projectiles.splice(i, 1);
        }

        for (let i = fallingSlabs.length - 1; i >= 0; i--) {
          const sl = fallingSlabs[i];
          sl.progress += dt / sl.duration;
          if (sl.progress >= 1 && !sl.impacted) {
            sl.impacted = true;
            shakeAmp = Math.max(shakeAmp, 11);
            window.WPBossAudio.playSlam();
            spawnSandWaterfall(sl.x, sl.y, 18, 1.5);
            wormHoles.push({ x: sl.x, y: sl.y, radius: sl.radius * 0.4, maxRadius: sl.radius * 0.9, life: 2.2, maxLife: 2.2 });
            fallingSlabs.splice(i, 1);
          }
        }
      }

      function renderWorm(t) {
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        if (shakeAmp > 0.4) {
          ctx.translate((Math.random() - 0.5) * shakeAmp, (Math.random() - 0.5) * shakeAmp);
        }

        // 1. Swirling golden desert sinkholes anchored cleanly in the dune floor
        for (const h of wormHoles) {
          const alpha = Math.min(1, h.life / 1.0);
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.globalAlpha = alpha;
          const hg = ctx.createRadialGradient(0, 0, h.radius * 0.08, 0, 0, h.radius);
          hg.addColorStop(0, '#120A05');
          hg.addColorStop(0.55, '#4A2E1A');
          hg.addColorStop(0.84, '#B9834F');
          hg.addColorStop(1, 'rgba(231,179,104,0)');
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.ellipse(0, 0, h.radius, h.radius * 0.46, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 214, 134, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.ellipse(0, 0, h.radius * 0.88, h.radius * 0.39, t * 0.45, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        const isEnraged = bossState === 'devour_vacuum' || bossState === 'devour_windup' || bossState === 'gear_spit';

        // 2. Continuous colossal tubular 45-segment sandstone body back-to-front
        for (let i = NUM_SEGMENTS - 1; i >= 1; i--) {
          const histIdx = i * Math.max(3, SEGMENT_SPACING - 2);
          const pt = pathHistory[histIdx];
          if (!pt || pt.scale <= 0.04) continue;
          const taper = 1.06 - (i / NUM_SEGMENTS) * 0.58;
          const drawSize = 198 * taper * pt.scale;
          const sprite = (isEnraged ? enragedSprites : bodySprites)[i % BODY_VARIANTS];

          // Soft desert ground shadow underneath arch
          ctx.fillStyle = 'rgba(42, 24, 12, 0.16)';
          ctx.beginPath();
          ctx.ellipse(pt.x + 10, pt.y + drawSize * 0.36, drawSize * 0.46, drawSize * 0.17, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.angle + Math.PI * 0.5);
          ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
          ctx.restore();
        }

        // 3. Billowing cream-gold dune breach clouds at the worm's emerging base
        const basePt = pathHistory[Math.min(pathHistory.length - 1, 88)];
        if (basePt && bossScale > 0.25) {
          for (let c = 0; c < 4; c++) {
            const ox = Math.sin(t * 0.7 + c * 1.9) * 44;
            const oy = Math.cos(t * 0.5 + c * 1.4) * 14 + 34;
            const rg = ctx.createRadialGradient(basePt.x + ox, basePt.y + oy, 8, basePt.x + ox, basePt.y + oy, 88);
            rg.addColorStop(0, 'rgba(244, 222, 180, 0.34)');
            rg.addColorStop(1, 'rgba(244, 222, 180, 0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(basePt.x + ox, basePt.y + oy, 88, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 4. Colossal Shai-Hulud Head Maw (198 needle baleen teeth!)
        if (bossScale > 0.03) {
          const hIdx = Math.max(0, Math.min(HEAD_STATES - 1, Math.round(headOpen * (HEAD_STATES - 1))));
          const headSprite = headSprites[hIdx];
          const headSize = 258 * bossScale;

          ctx.fillStyle = 'rgba(34, 18, 8, 0.24)';
          ctx.beginPath();
          ctx.ellipse(bossX + 16, bossY + headSize * 0.40, headSize * 0.44, headSize * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(bossX, bossY);
          ctx.rotate(bossAngle + Math.PI * 0.18);
          ctx.drawImage(headSprite, -headSize / 2, -headSize / 2, headSize, headSize);
          ctx.restore();
        }

        // 5. Dense cascading ASCII sand waterfalls & golden dust plumes
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const s of sandStreams) {
          const a = Math.max(0, Math.min(1, s.life / s.maxLife));
          if (s.dust) {
            const dr = s.size * (1.8 - a * 0.6);
            ctx.fillStyle = 'rgba(244, 218, 168, ' + (a * 0.34).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(s.x, s.y, dr, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.font = 'bold ' + Math.round(s.size) + 'px "Courier New", monospace';
            ctx.fillStyle = 'rgba(248, 224, 170, ' + (a * 0.88).toFixed(2) + ')';
            ctx.fillText(s.glyph, s.x, s.y);
          }
        }

        ctx.restore();
      }

      function renderFx(t) {
        fctx.clearRect(0, 0, width, height);

        for (const tg of telegraphs) {
          const prog = Math.max(0, Math.min(1, tg.elapsed / tg.duration));
          fctx.save();
          if (tg.kind === 'crater') {
            fctx.strokeStyle = tg.erupt ? '#FF6A1A' : '#FF9E2C';
            fctx.fillStyle = tg.erupt
              ? 'rgba(255, 106, 26, ' + (0.08 + prog * 0.18).toFixed(2) + ')'
              : 'rgba(255, 158, 44, ' + (0.07 + prog * 0.14).toFixed(2) + ')';
            fctx.lineWidth = 2.6;
            fctx.setLineDash([8, 6]);
            fctx.beginPath();
            fctx.arc(tg.x, tg.y, tg.radius, 0, Math.PI * 2);
            fctx.fill();
            fctx.stroke();
            fctx.setLineDash([]);
            fctx.strokeStyle = '#FFE4A3';
            fctx.lineWidth = 2.2;
            fctx.beginPath();
            fctx.arc(tg.x, tg.y, tg.radius * (1 - prog), 0, Math.PI * 2);
            fctx.stroke();
          } else if (tg.kind === 'cone') {
            fctx.fillStyle = 'rgba(255, 142, 43, ' + (0.1 + prog * 0.14).toFixed(2) + ')';
            fctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
            fctx.lineWidth = 2.2;
            fctx.setLineDash([10, 6]);
            fctx.beginPath();
            fctx.moveTo(tg.x, tg.y);
            fctx.arc(tg.x, tg.y, tg.radius, tg.angle - tg.spread, tg.angle + tg.spread);
            fctx.closePath();
            fctx.fill();
            fctx.stroke();
            fctx.setLineDash([]);
          } else if (tg.kind === 'ray') {
            fctx.strokeStyle = 'rgba(255, 180, 74, ' + (0.28 + prog * 0.52).toFixed(2) + ')';
            fctx.lineWidth = 1.6 + prog * 2.0;
            fctx.setLineDash([6, 6]);
            fctx.beginPath();
            fctx.moveTo(tg.x, tg.y);
            fctx.lineTo(tg.x + Math.cos(tg.angle) * tg.length, tg.y + Math.sin(tg.angle) * tg.length);
            fctx.stroke();
            fctx.setLineDash([]);
          }
          fctx.restore();
        }

        // Sculpted sandstone shale spears with dusty velocity streak trails
        for (const p of projectiles) {
          const ang = Math.atan2(p.vy, p.vx);
          fctx.save();
          // Trailing golden dust streak
          fctx.strokeStyle = 'rgba(244, 214, 152, 0.45)';
          fctx.lineWidth = 3.2;
          fctx.beginPath();
          fctx.moveTo(p.x, p.y);
          fctx.lineTo(p.x - Math.cos(ang) * 28, p.y - Math.sin(ang) * 28);
          fctx.stroke();

          fctx.translate(p.x, p.y);
          fctx.rotate(ang);
          fctx.fillStyle = '#8A5B36';
          fctx.strokeStyle = '#F2D9AA';
          fctx.lineWidth = 1.4;
          fctx.beginPath();
          fctx.moveTo(p.size * 1.35, 0);
          fctx.lineTo(-p.size * 0.55, -p.size * 0.52);
          fctx.lineTo(-p.size * 0.9, 0);
          fctx.lineTo(-p.size * 0.55, p.size * 0.52);
          fctx.closePath();
          fctx.fill();
          fctx.stroke();
          fctx.restore();
        }

        for (const sl of fallingSlabs) {
          const yNow = sl.startY + (sl.y - sl.startY) * sl.progress * sl.progress;
          fctx.save();
          fctx.translate(sl.x, yNow);
          fctx.fillStyle = '#9A6943';
          fctx.strokeStyle = '#F2D9AA';
          fctx.lineWidth = 2.6;
          fctx.fillRect(-sl.radius * 0.62, -sl.radius * 0.42, sl.radius * 1.24, sl.radius * 0.84);
          fctx.strokeRect(-sl.radius * 0.62, -sl.radius * 0.42, sl.radius * 1.24, sl.radius * 0.84);
          fctx.font = 'bold 12px "Courier New", monospace';
          fctx.fillStyle = '#FAF0D6';
          fctx.textAlign = 'center';
          fctx.fillText('#####', 0, 4);
          fctx.restore();
        }

        fctx.save();
        fctx.translate(targetX, targetY);
        fctx.strokeStyle = 'rgba(255, 244, 214, 0.75)';
        fctx.lineWidth = 1.6;
        fctx.beginPath();
        fctx.arc(0, 0, 9 + Math.sin(t * 5) * 1.4, 0, Math.PI * 2);
        fctx.stroke();
        fctx.fillStyle = '#FF8E2B';
        fctx.beginPath();
        fctx.arc(0, 0, 2.8, 0, Math.PI * 2);
        fctx.fill();
        fctx.restore();
      }

      function frame(now) {
        const dt = window.WPBossTime.tick(now);
        const t = (now - prevTime) * 0.001 + 10;
        drawDesertBackdrop(dt, t);
        update(dt, t);
        renderWorm(t);
        renderFx(t);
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
