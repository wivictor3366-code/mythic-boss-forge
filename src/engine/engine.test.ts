import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseGriffinTxt, getSourceCharDensity } from './parser';
import { advancePlaybackSlot, rebuildFrame, shadeToColor } from './remapper';
import {
  computeSpriteSheetLayout,
  generateSpriteAtlasJson,
  serializeRebuiltFramesTxt,
} from './atlas';
import { COLOR_THEME_PRESETS, FRAME_CLIP_PRESETS, TEXT_SET_PRESETS } from './presets';
import {
  ATTACK_PRESETS,
  DEFAULT_ATTACK_ID,
  synthesizeAttackFrames,
} from './attackSynthesizer';
import { classifyPrimaryAnatomy, type AnatomicalPartId } from './griffinRig';
import {
  classifyHydraAnatomy,
  type HydraPartId,
} from './hydraRig';
import {
  DEFAULT_HYDRA_ATTACK_ID,
  HYDRA_ATTACK_PRESETS,
  synthesizeHydraAttackFrames,
} from './hydraAttackSynthesizer';
import {
  classifyKrakenAnatomy,
  extractKrakenTentacleRibbons,
  type KrakenPartId,
} from './krakenRig';
import {
  DEFAULT_KRAKEN_ATTACK_ID,
  KRAKEN_ATTACK_PRESETS,
  synthesizeKrakenAttackFrames,
} from './krakenAttackSynthesizer';
import {
  classifyPhoenixAnatomy,
  type PhoenixPartId,
} from './phoenixRig';
import {
  DEFAULT_PHOENIX_ATTACK_ID,
  PHOENIX_ATTACK_PRESETS,
  synthesizePhoenixAttackFrames,
} from './phoenixAttackSynthesizer';
import {
  decodeFrameCompact,
  encodeFrameCompact,
  generateBossHtml,
  generateGriffinBossHtml,
  resolveBossArenaPalette,
} from './bossHtmlGenerator';
import {
  buildChimeraSchedule,
  CHIMERA_FORMS,
  generateChimeraBossHtml,
  sampleBossMorphParticles,
  type ChimeraFormId,
} from './chimeraHtmlGenerator';
import {
  BOSS_TOTAL_DURATION,
  buildBossPhaseSchedule,
  extractHostBossHpRatio,
  resolveActivePhase,
  resolveBossHpPhaseClock,
  resolveChimeraPhaseNumber,
} from './phaseTimeline';
import {
  buildWebBloomAnimationBanks,
  generateWebBloomBossHtml,
  generateWebBloomTxtAsset,
  WEB_BLOOM_INKS,
} from './webBloomGenerator';
import {
  buildVoidSeraphAnimationBanks,
  generateVoidSeraphBossHtml,
  generateVoidSeraphTxtAsset,
  loadSeraphSourceAsset,
  PART_ARM_L,
  PART_ARM_R,
  PART_HALO,
  PART_HEAD,
  PART_INK_CURTAIN,
  PART_SKIRT,
  PART_THREADS_L,
  PART_THREADS_R,
  PART_TORSO,
  VOID_SERAPH_COLS,
  VOID_SERAPH_INKS,
  VOID_SERAPH_ROWS,
} from './voidSeraphGenerator';
import {
  buildAllMalikethBanks,
  generateMalikethBossHtml,
  generateMalikethTxt48,
  loadMalikethSourceAsset,
  MALIKETH_COLS,
  MALIKETH_INKS,
  MALIKETH_ROWS,
  PART_BLADE,
  PART_CAPE,
  PART_FRONT_ARM_L,
  PART_FRONT_LEG_R,
  PART_HAIR,
  PART_HEAD as MALIKETH_PART_HEAD,
  PART_HIND_LEG_FAR,
  PART_HIND_LEG_NEAR,
  PART_JAW,
  PART_TAIL,
  PART_TORSO as MALIKETH_PART_TORSO,
} from './malikethGenerator';
import {
  generateSandwormBossHtml,
  generateSandwormTxt48,
  renderLeviathanAsciiFrame,
  SANDWORM_INKS,
  SANDWORM_TXT_FRAMES,
} from './sandwormGenerator';

const GRIFFIN_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/griffin_03e9df7c.txt'
);
const HYDRA_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/hydra_79abbedf.txt'
);
const KRAKEN_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/kraken_7eac4235.txt'
);
const PHOENIX_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/phoenix_865f210c.txt'
);

test('parseGriffinTxt parses all 48 frames with uniform tight bounding box', () => {
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);

  assert.equal(parsed.frames.length, 48);
  assert.equal(parsed.rows, 54);
  assert.equal(parsed.cols, 118);
  assert.equal(parsed.sourceCharCount, 59);

  for (let i = 0; i < parsed.frames.length; i++) {
    const f = parsed.frames[i];
    assert.equal(f.id, i);
    assert.equal(f.lines.length, parsed.rows);
    assert.equal(f.lines[0].length, parsed.cols);
    assert.equal(f.densities.length, parsed.rows * parsed.cols);
    assert.ok(f.nonSpaceCount > 2500, `Frame ${i} should have dense griffin geometry`);
  }
});

test('source char density calibration orders sparse before dense', () => {
  assert.equal(getSourceCharDensity(' '), 0);
  assert.ok(getSourceCharDensity('.') < getSourceCharDensity('='));
  assert.ok(getSourceCharDensity('=') < getSourceCharDensity('0'));
  assert.ok(getSourceCharDensity('0') < getSourceCharDensity('@'));
});

test('rebuildFrame supports word-flow, ramp, original, flipX, and threshold', () => {
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const frame0 = parsed.frames[0];

  // Word-flow mode
  const wordRebuilt = rebuildFrame(frame0, {
    mode: 'word-flow',
    chars: 'GRIFFIN SKY',
    contrast: 1.1,
    invertDensity: false,
    minDensityThreshold: 0,
    flipX: false,
  });
  assert.equal(wordRebuilt.rows, frame0.rows);
  assert.equal(wordRebuilt.cols, frame0.cols);
  assert.equal(wordRebuilt.activeCells, frame0.nonSpaceCount);
  const wordText = wordRebuilt.lines.join('');
  assert.ok(wordText.includes('G') || wordText.includes('g'));
  assert.ok(!wordText.includes('@'), 'Word-flow should replace source @ symbols');
  assert.ok(
    !wordText.toUpperCase().includes('SKYGRIFFIN'),
    'Multi-word phrase should separate repeats cleanly with a middle dot'
  );

  // Ramp mode with Unicode pixel blocks
  const blockRebuilt = rebuildFrame(frame0, {
    mode: 'ramp',
    chars: '·∙░▒▓█',
    contrast: 1.0,
    invertDensity: false,
    minDensityThreshold: 0,
    flipX: false,
  });
  const blockChars = new Set(Array.from(blockRebuilt.lines.join('')).filter((c) => c !== ' '));
  for (const ch of blockChars) {
    assert.ok('·∙░▒▓█'.includes(ch), `Unexpected ramp char: ${ch}`);
  }

  // Flip horizontal mirrors characters
  const flipped = rebuildFrame(frame0, {
    mode: 'ramp',
    chars: '.:-=+*#%@',
    contrast: 1.0,
    invertDensity: false,
    minDensityThreshold: 0,
    flipX: true,
  });
  const unflipped = rebuildFrame(frame0, {
    mode: 'ramp',
    chars: '.:-=+*#%@',
    contrast: 1.0,
    invertDensity: false,
    minDensityThreshold: 0,
    flipX: false,
  });
  assert.equal(
    flipped.lines[20],
    Array.from(unflipped.lines[20]).reverse().join('')
  );

  // Threshold trims sparse background specks
  const trimmed = rebuildFrame(frame0, {
    mode: 'ramp',
    chars: '·░▒▓█',
    contrast: 1.0,
    invertDensity: false,
    minDensityThreshold: 0.3,
    flipX: false,
  });
  assert.ok(trimmed.activeCells < frame0.nonSpaceCount);
});

test('advancePlaybackSlot handles loop, reverse, and ping-pong deterministically', () => {
  assert.deepEqual(advancePlaybackSlot(3, 4, 'loop', 1), { nextSlot: 0, nextDirection: 1 });
  assert.deepEqual(advancePlaybackSlot(0, 4, 'reverse', -1), { nextSlot: 3, nextDirection: -1 });
  assert.deepEqual(advancePlaybackSlot(3, 4, 'ping-pong', 1), { nextSlot: 2, nextDirection: -1 });
  assert.deepEqual(advancePlaybackSlot(0, 4, 'ping-pong', -1), { nextSlot: 1, nextDirection: 1 });
  assert.deepEqual(advancePlaybackSlot(0, 1, 'ping-pong', 1), { nextSlot: 0, nextDirection: 1 });
});

test('sprite sheet layout and JSON atlas produce consistent grid coordinates', () => {
  const clip = FRAME_CLIP_PRESETS[0]; // 16-Frame Wing Cycle
  const layout = computeSpriteSheetLayout(
    clip.frameIndices.length,
    118,
    54,
    {
      columns: 4,
      cellFontSize: 6,
      padding: 8,
      showGrid: true,
      showFrameNumbers: false,
      transparentBg: true,
    },
    clip.frameIndices
  );

  assert.equal(layout.columns, 4);
  assert.equal(layout.rows, 4);
  assert.equal(layout.cells.length, 16);
  assert.equal(layout.sheetWidth, layout.cellWidth * 4);
  assert.equal(layout.sheetHeight, layout.cellHeight * 4);
  assert.equal(layout.cells[5].col, 1);
  assert.equal(layout.cells[5].row, 1);
  assert.equal(layout.cells[5].x, layout.cellWidth);
  assert.equal(layout.cells[5].y, layout.cellHeight);

  const atlas = generateSpriteAtlasJson({
    layout,
    clipName: clip.name,
    fps: 12,
    loopMode: 'loop',
    presetName: TEXT_SET_PRESETS[0].name,
    mode: TEXT_SET_PRESETS[0].mode,
    charset: TEXT_SET_PRESETS[0].chars,
  });

  assert.equal(Object.keys(atlas.frames).length, 16);
  assert.equal(atlas.meta.size.w, layout.sheetWidth);
  assert.equal(atlas.meta.size.h, layout.sheetHeight);
  assert.equal(atlas.frames['griffin_05'].sourceFrame, clip.frameIndices[5]);
  assert.equal(atlas.frames['griffin_05'].durationMs, 83);

  // Shade to color maps into 4 palette stops
  const theme = COLOR_THEME_PRESETS[0];
  assert.equal(shadeToColor(0.1, theme), theme.palette[0]);
  assert.equal(shadeToColor(0.95, theme), theme.palette[3]);

  // Serialize rebuilt text
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const sampleRebuilt = [0, 3].map((idx) =>
    rebuildFrame(parsed.frames[idx], {
      mode: 'ramp',
      chars: '·░▒▓█',
      contrast: 1,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );
  const txt = serializeRebuiltFramesTxt(sampleRebuilt);
  assert.ok(txt.includes('--- 0 (source #0)'));
  assert.ok(txt.includes('--- 1 (source #3)'));
});

test('synthesizeAttackFrames generates uniform multi-phase attack frames with VFX and hitboxes', () => {
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'GRIFFIN SKY',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  assert.equal(ATTACK_PRESETS.length, 4);

  for (const preset of ATTACK_PRESETS) {
    const attackFrames = synthesizeAttackFrames(allRebuilt, preset.id, false);
    assert.equal(
      attackFrames.length,
      preset.frameCount,
      `${preset.id} frame count should match preset`
    );

    let activePhaseCount = 0;
    let windupCount = 0;
    let recoveryCount = 0;

    for (const f of attackFrames) {
      assert.equal(f.cols, parsed.cols + 44, 'Expanded uniform attack width');
      assert.equal(f.rows, parsed.rows + 20, 'Expanded uniform attack height');
      assert.equal(f.lines.length, f.rows);
      assert.equal(f.lines[0].length, f.cols);
      assert.ok(f.vfxMask, 'Attack frame should include vfxMask');
      assert.equal(f.vfxMask.length, f.rows * f.cols);
      assert.ok(f.rigJoints, 'Attack frame should expose articulated rigJoints');
      assert.ok(f.id >= 0 && f.id < 48, 'Source frame ID should remain valid 0..47');

      if (f.phase === 'windup') {
        windupCount++;
        assert.equal(f.hitbox, null, 'Wind-up frames should not have active hitboxes');
      } else if (f.phase === 'active') {
        activePhaseCount++;
        assert.ok(f.hitbox, 'Active attack frames must expose a combat hitbox');
        assert.ok(f.hitbox.w > 0 && f.hitbox.h > 0);
        let vfxCount = 0;
        for (let i = 0; i < f.vfxMask.length; i++) {
          if (f.vfxMask[i] === 1) vfxCount++;
        }
        assert.ok(vfxCount > 20, `${preset.id} active frame should draw strike VFX glyphs`);
      } else if (f.phase === 'recovery') {
        recoveryCount++;
        assert.equal(f.hitbox, null, 'Recovery frames should not have active hitboxes');
      }
    }

    assert.ok(windupCount >= 2, `${preset.id} should have windup anticipation`);
    assert.ok(activePhaseCount >= 4, `${preset.id} should have active strike frames`);
    assert.ok(recoveryCount >= 4, `${preset.id} should have recovery frames`);
  }

  // FlipX horizontally mirrors hitboxes and keeps bounds valid
  const normalTalon = synthesizeAttackFrames(allRebuilt, DEFAULT_ATTACK_ID, false);
  const flippedTalon = synthesizeAttackFrames(allRebuilt, DEFAULT_ATTACK_ID, true);
  const peakNormal = normalTalon[4];
  const peakFlipped = flippedTalon[4];
  assert.ok(peakNormal.hitbox && peakFlipped.hitbox);
  assert.ok(
    Math.abs(peakFlipped.hitbox.x - (1 - peakNormal.hitbox.x - peakNormal.hitbox.w)) < 0.002,
    'Flipped hitbox X should mirror across the frame'
  );

  // Atlas JSON includes phase, hitstop durationMs scaling, and pixel hitbox rects
  const attackLayout = computeSpriteSheetLayout(
    normalTalon.length,
    normalTalon[0].cols,
    normalTalon[0].rows,
    {
      columns: 4,
      cellFontSize: 6,
      padding: 8,
      showGrid: true,
      showFrameNumbers: false,
      transparentBg: true,
    },
    normalTalon.map((f) => f.id)
  );
  const attackAtlas = generateSpriteAtlasJson({
    layout: attackLayout,
    frames: normalTalon,
    clipName: 'Talon Lunge Strike',
    fps: 14,
    loopMode: 'loop',
    presetName: 'Mythic Word Flow',
    mode: 'word-flow',
    charset: 'GRIFFIN SKY',
  });

  const windupMeta = attackAtlas.frames['griffin_00'];
  const hitstopMeta = attackAtlas.frames['griffin_04'];
  assert.equal(windupMeta.phase, 'windup');
  assert.equal(windupMeta.hitbox, null);
  assert.equal(hitstopMeta.phase, 'active');
  assert.ok(hitstopMeta.hitbox && hitstopMeta.hitbox.w > 0 && hitstopMeta.hitbox.h > 0);
  assert.ok(
    hitstopMeta.durationMs > windupMeta.durationMs,
    'Peak impact hitstop frame should have longer durationMs than standard frames'
  );
});

test('anatomical rig classifies all 7 griffin parts and articulates wings, legs, and head independently', () => {
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const frame0 = parsed.frames[0];

  // Verify every anatomical part contains substantial real griffin geometry
  const counts: Record<AnatomicalPartId, number> = {
    ground: 0,
    wingL: 0,
    wingR: 0,
    torso: 0,
    head: 0,
    legL: 0,
    legR: 0,
  };
  for (let r = 0; r < frame0.rows; r++) {
    for (let c = 0; c < frame0.cols; c++) {
      if (frame0.densities[r * frame0.cols + c] > 0) {
        counts[classifyPrimaryAnatomy(r, c)]++;
      }
    }
  }
  for (const [part, count] of Object.entries(counts)) {
    assert.ok(count > 80, `Anatomical region ${part} should contain >80 cells, got ${count}`);
  }

  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'GRIFFIN SKY',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  // Talon Lunge Strike: right talon raises high on wind-up (F02), then whips forward & down on strike (F04-F05)
  const talonFrames = synthesizeAttackFrames(allRebuilt, 'atk-talon-lunge', false);
  const rest = talonFrames[11].rigJoints!;
  const windup = talonFrames[2].rigJoints!;
  const strike = talonFrames[4].rigJoints!;

  // Lead right talon rises significantly during windup compared to neutral stance
  assert.ok(
    windup.legRTalon.y < rest.legRTalon.y - 0.08,
    `Right talon should lift high during windup (${windup.legRTalon.y} vs rest ${rest.legRTalon.y})`
  );
  // Lead right talon lunges far forward during active strike
  assert.ok(
    strike.legRTalon.x > rest.legRTalon.x + 0.06,
    `Right talon should extend forward on active strike (${strike.legRTalon.x} vs rest ${rest.legRTalon.x})`
  );
  // Left wing sweeps from raised windup down to slammed active downstroke
  assert.ok(
    strike.wingLTip.y > windup.wingLTip.y + 0.14,
    `Left wingtip should sweep dramatically down from windup (${windup.wingLTip.y}) to strike (${strike.wingLTip.y})`
  );
  // Head tilts back/up on windup then snaps down/forward on strike
  assert.ok(
    strike.headTip.y > windup.headTip.y + 0.06,
    `Head beak should snap downward from windup (${windup.headTip.y}) to strike (${strike.headTip.y})`
  );

  // Heraldic Roar Burst: both forelegs rear upward & head tilts skyward on peak roar (F03)
  const roarFrames = synthesizeAttackFrames(allRebuilt, 'atk-roar-burst', false);
  const roarPeak = roarFrames[3].rigJoints!;
  const roarRest = roarFrames[9].rigJoints!;
  assert.ok(roarPeak.legRTalon.y < roarRest.legRTalon.y - 0.08, 'Roar should rear right foreleg upward');
  assert.ok(roarPeak.legLTalon.y < roarRest.legLTalon.y - 0.03, 'Roar should rear left foreleg upward');
  assert.ok(roarPeak.headTip.y < roarRest.headTip.y - 0.06, 'Roar should throw head skyward');

  // FlipX mirrors all rig joints cleanly
  const flippedTalon = synthesizeAttackFrames(allRebuilt, 'atk-talon-lunge', true);
  assert.ok(
    Math.abs(flippedTalon[4].rigJoints!.headTip.x - (1 - strike.headTip.x)) < 0.002,
    'FlipX should mirror headTip X coordinate'
  );
  assert.ok(
    Math.abs(flippedTalon[4].rigJoints!.legRTalon.x - (1 - strike.legRTalon.x)) < 0.002,
    'FlipX should mirror legRTalon X coordinate'
  );
});

test('bossHtmlGenerator encodes frames losslessly and builds valid standalone boss HTML with all runtime contracts', () => {
  const raw = fs.readFileSync(GRIFFIN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const theme = COLOR_THEME_PRESETS[0]; // Gilded Heraldry
  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'GRIFFIN·WING·CLAW·GOLD·SKY·CROWN·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  // 1. Round-trip compact encoding on an idle frame
  const idleEncoded = encodeFrameCompact(allRebuilt[0], theme);
  const idleDecoded = decodeFrameCompact(idleEncoded);
  assert.equal(idleDecoded.cols, allRebuilt[0].cols);
  assert.equal(idleDecoded.rows, allRebuilt[0].rows);
  assert.deepEqual(idleDecoded.lines, allRebuilt[0].lines);

  // 2. Round-trip compact encoding on an active attack frame with VFX accents
  const talonFrames = synthesizeAttackFrames(allRebuilt, 'atk-talon-lunge', false);
  const peakAttack = talonFrames[4];
  const atkEncoded = encodeFrameCompact(peakAttack, theme);
  const atkDecoded = decodeFrameCompact(atkEncoded);
  assert.equal(atkDecoded.cols, peakAttack.cols);
  assert.equal(atkDecoded.rows, peakAttack.rows);
  assert.equal(atkDecoded.phaseCode, 2);
  assert.ok(atkDecoded.durationScale > 1.5, 'Peak impact hitstop durationScale should persist');
  assert.deepEqual(atkDecoded.lines, peakAttack.lines);

  let hasVfxStyle = false;
  for (let i = 0; i < atkDecoded.styleGrid.length; i++) {
    if (atkDecoded.styleGrid[i] === 5 || atkDecoded.styleGrid[i] === 6) {
      hasVfxStyle = true;
      break;
    }
  }
  assert.ok(hasVfxStyle, 'Attack encoding should preserve VFX highlight style stops');

  // 3. Full standalone HTML generation + required False_Phoenix contracts + XSS escaping
  const html = generateGriffinBossHtml({
    allRebuiltFrames: allRebuilt,
    theme,
    textSetName: 'Mythic Word Flow',
    bossTitle: 'Gilded Griffin </script><img src=x onerror=alert(1)>',
    bossSubtitle: 'Sovereign of the Sun Spire',
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('data-ws-mimic-boss="true"'));
  assert.ok(html.includes('data-ws-mimic'));
  assert.ok(html.includes('window.WPBossLoading'));
  assert.ok(html.includes('window.WPBossTime'));
  assert.ok(html.includes('window.WPBossStory'));
  assert.ok(html.includes('window.WPBossAudio'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(html.includes('purgatory-boss-reset'));
  assert.ok(html.includes('TALON_LUNGE'));
  assert.ok(html.includes('GALE_BLAST'));
  assert.ok(html.includes('SKY_DIVE'));
  assert.ok(html.includes('ROAR_BURST'));

  // XSS & script-breakout safety checks
  assert.ok(
    !html.includes('<img src=x onerror=alert(1)>'),
    'Boss title HTML must be entity-escaped'
  );
  assert.ok(
    !html.includes('Gilded Griffin </script>'),
    'Embedded JSON payload must escape closing script tags'
  );

  // Extract embedded JSON payload and confirm all 62 baked frames exist (16 + 12 + 12 + 12 + 10)
  const match = html.match(
    /<script id="griffin-boss-data" type="application\/json">([\s\S]*?)<\/script>/
  );
  assert.ok(match && match[1], 'Embedded griffin-boss-data JSON script should exist');
  const payload = JSON.parse(match[1]);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.talon.length, 12);
  assert.equal(payload.banks.gale.length, 12);
  assert.equal(payload.banks.dive.length, 12);
  assert.equal(payload.banks.roar.length, 10);
});

test('hydraRig classifies all 8 anatomical parts and articulates 3 heads, 3 legs, and tail independently', () => {
  const raw = fs.readFileSync(HYDRA_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);

  assert.equal(parsed.frames.length, 48);
  assert.equal(parsed.rows, 51);
  assert.equal(parsed.cols, 115);

  const frame0 = parsed.frames[0];
  const counts: Record<HydraPartId, number> = {
    headL: 0,
    headC: 0,
    headR: 0,
    torso: 0,
    legFL: 0,
    legFR: 0,
    legRear: 0,
    tail: 0,
  };
  for (let r = 0; r < frame0.rows; r++) {
    for (let c = 0; c < frame0.cols; c++) {
      if (frame0.densities[r * frame0.cols + c] > 0) {
        counts[classifyHydraAnatomy(r, c)]++;
      }
    }
  }
  for (const [part, count] of Object.entries(counts)) {
    assert.ok(count > 55, `Hydra anatomical region ${part} should contain >55 cells, got ${count}`);
  }

  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'HYDRA·FANG·COIL·VENOM·TAIL·SCALE·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  assert.equal(HYDRA_ATTACK_PRESETS.length, 4);

  for (const preset of HYDRA_ATTACK_PRESETS) {
    const frames = synthesizeHydraAttackFrames(allRebuilt, preset.id, false);
    assert.equal(frames.length, preset.frameCount);

    let windup = 0;
    let active = 0;
    let recovery = 0;

    for (const f of frames) {
      assert.equal(f.cols, parsed.cols + 46, 'Uniform expanded Hydra attack width');
      assert.equal(f.rows, parsed.rows + 21, 'Uniform expanded Hydra attack height');
      assert.ok(f.vfxMask && f.vfxMask.length === f.rows * f.cols);
      assert.ok(f.rigOverlay, 'Hydra attack frame should expose generalized rigOverlay');
      assert.ok(f.rigOverlay.bones.length >= 10, 'Hydra rigOverlay should include all 3 heads, 3 legs, and tail');
      assert.ok(f.rigOverlay.nodes.length >= 12);

      if (f.phase === 'windup') {
        windup++;
        assert.equal(f.hitbox, null);
      } else if (f.phase === 'active') {
        active++;
        assert.ok(f.hitbox && f.hitbox.w > 0 && f.hitbox.h > 0);
        let vfxCount = 0;
        for (let i = 0; i < f.vfxMask.length; i++) {
          if (f.vfxMask[i] === 1) vfxCount++;
        }
        assert.ok(vfxCount > 15, `${preset.id} active frame should draw VFX glyphs`);
      } else {
        recovery++;
        assert.equal(f.hitbox, null);
      }
    }
    assert.ok(windup >= 2 && active >= 4 && recovery >= 4);
  }

  // FlipX mirrors Hydra hitboxes and rigOverlay nodes cleanly
  const normal = synthesizeHydraAttackFrames(allRebuilt, DEFAULT_HYDRA_ATTACK_ID, false);
  const flipped = synthesizeHydraAttackFrames(allRebuilt, DEFAULT_HYDRA_ATTACK_ID, true);
  assert.ok(normal[4].hitbox && flipped[4].hitbox);
  assert.ok(
    Math.abs(flipped[4].hitbox.x - (1 - normal[4].hitbox.x - normal[4].hitbox.w)) < 0.002,
    'Flipped Hydra hitbox X should mirror across frame'
  );
  assert.ok(
    Math.abs(
      flipped[4].rigOverlay!.nodes[0].p.x - (1 - normal[4].rigOverlay!.nodes[0].p.x)
    ) < 0.002,
    'Flipped Hydra rigOverlay node X should mirror across frame'
  );
});

test('generateBossHtml compiles 64-frame Venom Hydra standalone HTML boss with all contracts', () => {
  const raw = fs.readFileSync(HYDRA_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const theme =
    COLOR_THEME_PRESETS.find((t) => t.id === 'arcane-jade') ?? COLOR_THEME_PRESETS[0];
  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'HYDRA·FANG·COIL·VENOM·TAIL·SCALE·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  const html = generateBossHtml({
    creature: 'hydra',
    allRebuiltFrames: allRebuilt,
    theme,
    textSetName: 'Hydra Venom Flow',
    bossTitle: 'Venom Hydra </script><img src=x onerror=alert(1)>',
    bossSubtitle: 'Tri-Headed Mire Sovereign',
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('data-ws-mimic-boss="true"'));
  assert.ok(html.includes('window.WPBossLoading'));
  assert.ok(html.includes('window.WPBossTime'));
  assert.ok(html.includes('window.WPBossStory'));
  assert.ok(html.includes('window.WPBossAudio'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(html.includes('purgatory-boss-reset'));
  assert.ok(html.includes('TRI_BITE'));
  assert.ok(html.includes('TAIL_WHIP'));
  assert.ok(html.includes('CLAW_STOMP'));
  assert.ok(html.includes('VENOM_DELUGE'));
  assert.ok(html.includes('laneKinematics'));
  assert.ok(html.includes('spawnLaneTelegraph'));
  assert.ok(html.includes('spawnLaneVolley'));
  assert.ok(!html.includes('<img src=x onerror=alert(1)>'));
  assert.ok(!html.includes('Venom Hydra </script>'));

  // Verify Hydra Jade palette uses true jade-green VFX stops instead of orange
  const jadeArena = resolveBossArenaPalette(theme);
  assert.equal(jadeArena.inkColors[4], '#2EE89A');
  assert.equal(jadeArena.inkColors[5], '#D8FFF0');
  assert.ok(html.includes('#2EE89A'), 'Hydra HTML should embed jade-green VFX ink');

  assert.ok(html.includes('spawnVenomFlame'));
  assert.ok(html.includes('spawnHydraMirePod'));
  assert.ok(html.includes('spawnHydraSnapBurst'));
  assert.ok(html.includes("'poison'"));
  assert.ok(html.includes('startTimedPhases'));
  assert.ok(html.includes('readHostBossHpRatio'));
  assert.ok(!html.includes("boss.state === 'CLAW_STOMP') {\n          const p = boss.stateTimer"), 'Hydra CLAW_STOMP must not use Griffin SKY_DIVE jump');

  const match = html.match(
    /<script id="griffin-boss-data" type="application\/json">([\s\S]*?)<\/script>/
  );
  assert.ok(match && match[1], 'Embedded JSON bank script should exist');
  const payload = JSON.parse(match[1]);
  assert.equal(payload.meta.creature, 'hydra');
  assert.equal(payload.meta.totalDuration, BOSS_TOTAL_DURATION);
  assert.equal(payload.meta.phases.length, 16);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.triBite.length, 12);
  assert.equal(payload.banks.tailWhip.length, 12);
  assert.equal(payload.banks.clawStomp.length, 12);
  assert.equal(payload.banks.venomDeluge.length, 12);
});

test('krakenRig classifies all 7 Kraken parts and synthesizes 4 articulated attacks cleanly', () => {
  const raw = fs.readFileSync(KRAKEN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);

  assert.equal(parsed.frames.length, 48);
  assert.equal(parsed.rows, 68);
  assert.equal(parsed.cols, 120);

  const frame0 = parsed.frames[0];
  const counts: Record<KrakenPartId, number> = {
    waveBase: 0,
    mantle: 0,
    maw: 0,
    tentacleL1: 0,
    tentacleL2: 0,
    tentacleR1: 0,
    tentacleR2: 0,
  };
  for (let r = 0; r < frame0.rows; r++) {
    for (let c = 0; c < frame0.cols; c++) {
      if (frame0.densities[r * frame0.cols + c] > 0) {
        counts[classifyKrakenAnatomy(r, c)]++;
      }
    }
  }
  for (const [part, count] of Object.entries(counts)) {
    assert.ok(count > 50, `Kraken anatomical region ${part} should contain >50 cells, got ${count}`);
  }

  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'KRAKEN·TIDE·LASH·INK·COIL·ABYSS·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  assert.equal(KRAKEN_ATTACK_PRESETS.length, 4);

  for (const preset of KRAKEN_ATTACK_PRESETS) {
    const frames = synthesizeKrakenAttackFrames(allRebuilt, preset.id, false);
    assert.equal(frames.length, preset.frameCount);

    let windup = 0;
    let active = 0;
    let recovery = 0;

    for (const f of frames) {
      assert.equal(f.cols, parsed.cols + 46, 'Uniform expanded Kraken attack width');
      assert.equal(f.rows, parsed.rows + 20, 'Uniform expanded Kraken attack height');
      assert.ok(f.vfxMask && f.vfxMask.length === f.rows * f.cols);
      assert.ok(f.rigOverlay && f.rigOverlay.bones.length >= 10);

      if (f.phase === 'windup') {
        windup++;
        assert.equal(f.hitbox, null);
      } else if (f.phase === 'active') {
        active++;
        assert.ok(f.hitbox && f.hitbox.w > 0 && f.hitbox.h > 0);
        let vfxCount = 0;
        for (let i = 0; i < f.vfxMask.length; i++) {
          if (f.vfxMask[i] === 1) vfxCount++;
        }
        assert.ok(vfxCount > 15, `${preset.id} active frame should draw VFX glyphs`);
      } else {
        recovery++;
        assert.equal(f.hitbox, null);
      }
    }
    assert.ok(windup >= 2 && active >= 4 && recovery >= 4);
  }

  // FlipX mirrors Kraken hitboxes cleanly
  const normal = synthesizeKrakenAttackFrames(allRebuilt, DEFAULT_KRAKEN_ATTACK_ID, false);
  const flipped = synthesizeKrakenAttackFrames(allRebuilt, DEFAULT_KRAKEN_ATTACK_ID, true);
  assert.ok(normal[3].hitbox && flipped[3].hitbox);
  assert.ok(
    Math.abs(flipped[3].hitbox.x - (1 - normal[3].hitbox.x - normal[3].hitbox.w)) < 0.002
  );
});

test('generateBossHtml compiles 64-frame Abyssal Kraken standalone HTML boss with frame-rigged whiplash tentacles, 2x mobile layout, and False Phoenix story HUD', () => {
  const raw = fs.readFileSync(KRAKEN_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const theme =
    COLOR_THEME_PRESETS.find((t) => t.id === 'abyssal-trench') ?? COLOR_THEME_PRESETS[0];
  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'KRAKEN·TIDE·LASH·INK·COIL·ABYSS·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  const ribbons = extractKrakenTentacleRibbons(allRebuilt[0], theme, 16);
  assert.equal(ribbons.length, 4);
  for (const r of ribbons) {
    assert.equal(r.restSpine.length, 16);
    assert.equal(r.slices.length, 16);
    for (const slice of r.slices) {
      assert.ok(slice.cells.length > 0, `${r.id} slice must contain real sampled glyphs`);
      for (const [, ch, styleIdx] of slice.cells) {
        assert.ok(ch && ch !== ' ');
        assert.ok(styleIdx >= 0 && styleIdx <= 3);
      }
    }
  }

  const html = generateBossHtml({
    creature: 'kraken',
    allRebuiltFrames: allRebuilt,
    theme,
    textSetName: 'Kraken Abyss Flow',
    bossTitle: 'Abyssal Kraken',
    bossSubtitle: 'Lash of the Abyssal Trench',
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('data-ws-mimic-boss="true"'));
  assert.ok(html.includes('window.WPBossLoading'));
  assert.ok(html.includes('window.WPBossTime'));
  assert.ok(html.includes('window.WPBossStory'));
  assert.ok(html.includes('window.WPBossAudio'));
  assert.ok(html.includes('TENTACLE_LASH'));
  assert.ok(html.includes('BARBED_SWEEP'));
  assert.ok(html.includes('INK_SPEW'));
  assert.ok(html.includes('CRUSHING_COIL'));
  assert.ok(html.includes('WHIRLPOOL'));
  assert.ok(html.includes('TIDAL_PILLARS'));
  assert.ok(html.includes('laneKinematics'));
  assert.ok(html.includes('spawnLaneTelegraph'));

  assert.ok(!html.includes('TENTACLE_COUNT = 6'));
  assert.ok(!html.includes('initTentacles'));
  assert.ok(html.includes('initFrameTentacles'));
  assert.ok(html.includes('armFrameTentacleWhiplash'));
  assert.ok(html.includes('ensureKrakenSplit'));

  assert.ok(html.includes('const BASE_W = 1040;'));
  assert.ok(html.includes('const BASE_H = 720;'));
  assert.ok(html.includes('computeArenaLayout'));
  assert.ok(html.includes('(orientation: landscape)'));

  assert.ok(html.includes('const ICON_SPEED_SCALE = 0.8;'));
  assert.ok(html.includes('const ATTACK_COOLDOWN_SCALE = 1.2;'));
  assert.ok(html.includes('id="wp-boss-story-style"'));
  assert.ok(html.includes('CHARS_PER_SEC = 42'));
  assert.ok(html.includes('HOLD_SEC = 5.8'));
  assert.ok(html.includes('DIM_OPACITY = 0.22'));
  assert.ok(html.includes('triggerSpeakRoarAndJiggle'));
  assert.ok(html.includes('wpStoryCaret'));

  const match = html.match(
    /<script id="griffin-boss-data" type="application\/json">([\s\S]*?)<\/script>/
  );
  assert.ok(match && match[1]);
  const payload = JSON.parse(match[1]);
  assert.equal(payload.meta.creature, 'kraken');
  assert.equal(payload.meta.krakenRibbons.length, 4);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.lash.length, 12);
  assert.equal(payload.banks.sweep.length, 12);
  assert.equal(payload.banks.ink.length, 12);
  assert.equal(payload.banks.maelstrom.length, 12);
});

test('phoenixRig classifies all 6 Phoenix parts and synthesizes 4 articulated attacks cleanly', () => {
  const raw = fs.readFileSync(PHOENIX_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);

  assert.equal(parsed.frames.length, 48);
  assert.equal(parsed.rows, 65);
  assert.equal(parsed.cols, 102);

  const frame0 = parsed.frames[0];
  const counts: Record<PhoenixPartId, number> = {
    head: 0,
    wingL: 0,
    wingR: 0,
    torso: 0,
    tailPlumes: 0,
    talons: 0,
  };
  for (let r = 0; r < frame0.rows; r++) {
    for (let c = 0; c < frame0.cols; c++) {
      if (frame0.densities[r * frame0.cols + c] > 0) {
        counts[classifyPhoenixAnatomy(r, c)]++;
      }
    }
  }
  for (const [part, count] of Object.entries(counts)) {
    assert.ok(count > 100, `Phoenix anatomical region ${part} should contain >100 cells, got ${count}`);
  }

  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'PHOENIX·FLAME·ASH·REBIRTH·NOVA·PYRE·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  assert.equal(PHOENIX_ATTACK_PRESETS.length, 4);
  for (const preset of PHOENIX_ATTACK_PRESETS) {
    const frames = synthesizePhoenixAttackFrames(allRebuilt, preset.id, false);
    assert.equal(frames.length, preset.frameCount);

    let windup = 0;
    let active = 0;
    let recovery = 0;
    for (const f of frames) {
      assert.equal(f.cols, parsed.cols + 46);
      assert.equal(f.rows, parsed.rows + 20);
      assert.ok(f.vfxMask && f.vfxMask.length === f.rows * f.cols);
      assert.ok(f.rigOverlay && f.rigOverlay.bones.length >= 10);
      if (f.phase === 'windup') {
        windup++;
        assert.equal(f.hitbox, null);
      } else if (f.phase === 'active') {
        active++;
        assert.ok(f.hitbox && f.hitbox.w > 0 && f.hitbox.h > 0);
      } else {
        recovery++;
        assert.equal(f.hitbox, null);
      }
    }
    assert.ok(windup >= 2 && active >= 4 && recovery >= 4);
  }

  const normal = synthesizePhoenixAttackFrames(allRebuilt, DEFAULT_PHOENIX_ATTACK_ID, false);
  const flipped = synthesizePhoenixAttackFrames(allRebuilt, DEFAULT_PHOENIX_ATTACK_ID, true);
  assert.ok(normal[3].hitbox && flipped[3].hitbox);
  assert.ok(
    Math.abs(flipped[3].hitbox.x - (1 - normal[3].hitbox.x - normal[3].hitbox.w)) < 0.002
  );
  // Flamethrower main Phoenix animation must contain zero baked leftover fire lines (vfxMask === 0)
  // and stay faithful to the source Phoenix frame cell density (no ghost smear bloat)
  for (let i = 0; i < normal.length; i++) {
    const f = normal[i];
    let bakedVfx = 0;
    for (let k = 0; k < f.vfxMask!.length; k++) {
      if (f.vfxMask![k] === 1) bakedVfx++;
    }
    assert.equal(bakedVfx, 0, `phoenix-flamethrower frame ${i} must have 0 baked leftover fire lines`);
    assert.ok(
      f.activeCells >= 2400 && f.activeCells <= 3000,
      `phoenix-flamethrower frame ${i} silhouette cell count should stay close to source (${f.activeCells})`
    );
  }
});

test('generateBossHtml compiles 64-frame Solar Phoenix standalone HTML boss with flamethrower, revive supernova, and 20% pacing tuning', () => {
  const raw = fs.readFileSync(PHOENIX_PATH, 'utf8');
  const parsed = parseGriffinTxt(raw);
  const theme =
    COLOR_THEME_PRESETS.find((t) => t.id === 'solar-inferno') ?? COLOR_THEME_PRESETS[0];
  const allRebuilt = parsed.frames.map((frame) =>
    rebuildFrame(frame, {
      mode: 'word-flow',
      chars: 'PHOENIX·FLAME·ASH·REBIRTH·NOVA·PYRE·',
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    })
  );

  const html = generateBossHtml({
    creature: 'phoenix',
    allRebuiltFrames: allRebuilt,
    theme,
    textSetName: 'Phoenix Solar Flow',
    bossTitle: 'Solar Phoenix',
    bossSubtitle: 'Pyre of the Endless Rebirth',
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('FLAMETHROWER'));
  assert.ok(html.includes('REVIVE_SUPERNOVA'));
  assert.ok(html.includes('WING_FIREWALL'));
  assert.ok(html.includes('SOLAR_DIVE'));
  assert.ok(html.includes('updateAndDrawPhoenixFx'));
  assert.ok(html.includes('const ICON_SPEED_SCALE = 0.8;'));
  assert.ok(html.includes('const ATTACK_COOLDOWN_SCALE = 1.2;'));
  assert.ok(html.includes('id="wp-boss-story-style"'));

  assert.ok(html.includes('spawnFireFlame'));
  assert.ok(html.includes('executeCurvedCleaveSlice'));
  assert.ok(html.includes('frameNormToScreen'));
  assert.ok(html.includes('computeFlameReach'));
  assert.ok(html.includes('Math.pow(0.988, step)'));
  assert.ok(html.includes("phoenixSlash.stage = 'track'"));
  assert.ok(html.includes("phoenixSlash.stage = 'lock'"));
  assert.ok(html.includes("phoenixSlash.stage = 'cleave'"));
  assert.ok(html.includes("'LOCKED!'"));
  assert.ok(!html.includes('originAt(0.08 * boss.facing, -0.26)'), 'phoenixBeakOrigin must not double-flip boss.facing or use guessed offset');
  assert.ok(html.includes("'burn'"));
  assert.ok(html.includes("'🔥'"));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('startTimedPhases'));
  assert.ok(html.includes('readHostBossHpRatio'));
  assert.ok(html.includes("MIMIC_CORE"));
  assert.ok(!html.includes("boss.state === 'SOLAR_DIVE') {\n          const p = boss.stateTimer"), 'Phoenix SOLAR_DIVE must not use Griffin SKY_DIVE jump');

  const match = html.match(
    /<script id="griffin-boss-data" type="application\/json">([\s\S]*?)<\/script>/
  );
  assert.ok(match && match[1]);
  const payload = JSON.parse(match[1]);
  assert.equal(payload.meta.creature, 'phoenix');
  assert.equal(payload.meta.totalDuration, BOSS_TOTAL_DURATION);
  assert.equal(payload.meta.phases.length, 16);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.flamethrower.length, 12);
  assert.equal(payload.banks.supernova.length, 12);
  assert.equal(payload.banks.wingBlaze.length, 12);
  assert.equal(payload.banks.solarDive.length, 12);
  assert.equal(payload.meta.phoenixBeakByBank.idle.length, 16);
  assert.equal(payload.meta.phoenixBeakByBank.flamethrower.length, 12);
  assert.ok(payload.meta.phoenixBeakByBank.flamethrower[3][0] > 0.55 && payload.meta.phoenixBeakByBank.flamethrower[3][0] < 0.85);
});

test('chimeraHtmlGenerator builds valid 5-phase random schedule, 192 ASCII morph particles, and standalone 4-boss Chimera HTML', () => {
  // Deterministic PRNG verifying Phases 1+2 cover all 4 bosses and Phases 3+4 stitch all 4 bosses in pairs
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const sched = buildChimeraSchedule(rng);
  assert.equal(new Set([...sched.phase1, ...sched.phase2]).size, 4, 'Phases 1 & 2 must cover all 4 bosses');
  assert.equal(new Set([...sched.phase3, ...sched.phase4]).size, 4, 'Phases 3 & 4 stitched mashups must cover all 4 bosses');
  assert.equal(new Set(sched.phase5).size, 4, 'Phase 5 must include all 4 bosses');

  const specs: Record<ChimeraFormId, { file: string; themeId: string; chars: string; textSetName: string }> = {
    griffin: { file: GRIFFIN_PATH, themeId: 'gilded-heraldry', chars: 'GRIFFIN·WING·CLAW·GOLD·SKY·CROWN·', textSetName: 'Mythic Word Flow' },
    hydra: { file: HYDRA_PATH, themeId: 'arcane-jade', chars: 'HYDRA·FANG·COIL·VENOM·TAIL·SCALE·', textSetName: 'Hydra Venom Flow' },
    kraken: { file: KRAKEN_PATH, themeId: 'abyssal-trench', chars: 'KRAKEN·TIDE·LASH·INK·COIL·ABYSS·', textSetName: 'Kraken Abyss Flow' },
    phoenix: { file: PHOENIX_PATH, themeId: 'solar-inferno', chars: 'PHOENIX·FLAME·ASH·REBIRTH·NOVA·PYRE·', textSetName: 'Phoenix Solar Flow' },
  };

  const bosses = {} as Record<ChimeraFormId, { creature: ChimeraFormId; allRebuiltFrames: ReturnType<typeof rebuildFrame>[]; theme: (typeof COLOR_THEME_PRESETS)[number]; textSetName: string }>;
  for (const id of CHIMERA_FORMS) {
    const s = specs[id];
    const parsed = parseGriffinTxt(fs.readFileSync(s.file, 'utf8'));
    const theme = COLOR_THEME_PRESETS.find((t) => t.id === s.themeId);
    if (!theme) throw new Error(`Missing theme preset: ${s.themeId}`);
    const rebuilt = parsed.frames.map((frame) =>
      rebuildFrame(frame, {
        mode: 'word-flow',
        chars: s.chars,
        contrast: 1.15,
        invertDensity: false,
        minDensityThreshold: 0,
        flipX: false,
      })
    );
    const particles = sampleBossMorphParticles(rebuilt[0], theme, 192);
    assert.equal(particles.length, 192);
    bosses[id] = { creature: id, allRebuiltFrames: rebuilt, theme, textSetName: s.textSetName };
  }

  const html = generateChimeraBossHtml({
    bosses,
    bossTitle: 'Chimera Singularity',
    bossSubtitle: 'Five-Phase Fourfold Shapeshifter',
  });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('const ICON_SPEED_SCALE = 0.8;'));
  assert.ok(html.includes('const ATTACK_COOLDOWN_SCALE = 1.2;'));
  assert.ok(html.includes('const MORPH_COUNT = 192;'));
  assert.ok(html.includes('triggerAsciiMorph'));
  assert.ok(!html.includes('drawStitchedMashup'), 'Chimera must not use clipped/stitched mashup rendering');
  assert.ok(!html.includes('STITCHED TOGETHER'), 'Chimera copy must not reference stitching');
  assert.ok(html.includes('drawAsciiBlendedMashup'));
  assert.ok(html.includes('drawRotatingQuadrantFusion'));
  assert.ok(html.includes('blendAsciiChar'));
  assert.ok(html.includes('blendRgbCss'));
  assert.ok(html.includes('boss.quadrantAngle'));
  assert.ok(html.includes('fusionGrids'));
  assert.ok(html.includes('PHASE_3'));
  assert.ok(html.includes('PHASE_5'));
  assert.ok(html.includes('id="wp-boss-story-style"'));
  assert.ok(html.includes('spawnFireFlame'));
  assert.ok(html.includes('phoenixBeakOrigin'));
  assert.ok(html.includes('computeFlameReach'));
  assert.ok(html.includes("phoenixSlash.stage = 'track'"));
  assert.ok(html.includes("phoenixSlash.stage = 'lock'"));
  assert.ok(!html.includes('originAt(flameStream.offNx + 0.04, -0.26)'), 'Chimera flameStream must use exact phoenixBeakOrigin');
  assert.ok(html.includes('spawnVenomFlame'));
  assert.ok(html.includes('spawnHydraMirePod'));
  assert.ok(html.includes('id="wp-boss-favicon"'), 'Chimera HTML must preserve #wp-boss-favicon');
  assert.ok(html.includes('window.__CHIMERA_BOSS_DATA__ = JSON.parse('), 'Chimera payload must be MV3-CSP JS assignment');
  assert.ok(!html.includes('id="chimera-boss-data" type="application/json"'), 'Chimera must not use raw application/json script tag');
  assert.ok(html.includes('MIMIC_CORE'), 'readHostBossHpRatio must read MIMIC_CORE from window.game.enemies first');
  assert.ok(html.includes('phaseBannerHoldSec'), 'Phase-change banners must not be overwritten by story lines');
  assert.ok(html.includes('haltEncounterDefeated'), 'Chimera must halt cleanly on 0% HP or ws-shattered');
  assert.ok(html.includes('GALE BLAST') && html.includes('TALON LUNGE') && html.includes('SKY DIVE'));
  assert.ok(html.includes('readHostBossHpRatio'));
  assert.ok(html.includes('startTimedPhases'));
  assert.ok(html.includes('ws-shattered'));

  const match = html.match(
    /window\.__CHIMERA_BOSS_DATA__ = JSON\.parse\(("[\s\S]*?")\);/
  );
  assert.ok(match && match[1], 'window.__CHIMERA_BOSS_DATA__ JSON.parse payload must be extractable');
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'chimera');
  assert.equal(payload.meta.totalDuration, BOSS_TOTAL_DURATION);
  assert.equal(payload.forms.hydra.themeId, 'arcane-jade');
  assert.equal(payload.forms.kraken.themeId, 'abyssal-trench');
  assert.equal(payload.forms.phoenix.themeId, 'solar-inferno');
  assert.equal(payload.forms.griffin.themeId, 'gilded-heraldry');
  assert.equal(
    new Set(CHIMERA_FORMS.map((id) => payload.forms[id].accentHex)).size,
    4,
    'All 4 Chimera forms must have distinct default accent colors'
  );
  for (const id of CHIMERA_FORMS) {
    assert.equal(payload.forms[id].idle.length, 8);
    assert.equal(payload.forms[id].attack.length, 6);
    assert.equal(payload.forms[id].particles.length, 192);
  }
  assert.equal(payload.forms.kraken.krakenRibbons.length, 4);
  assert.equal(payload.forms.phoenix.beakByBank.idle.length, 8);
  assert.equal(payload.forms.phoenix.beakByBank.attack.length, 6);
});

test('phaseTimeline binds boss phases strictly to HP and Ember Sentinel window.game.time contracts', () => {
  const sampleLines = Array.from({ length: 16 }, (_, i) => `Phase line ${i + 1}`);
  for (const creature of ['phoenix', 'hydra', 'kraken', 'griffin'] as const) {
    const sched = buildBossPhaseSchedule(creature, sampleLines);
    assert.equal(sched.length, 16, `${creature} schedule should have 16 escalating phases`);
    assert.equal(sched[0].time, 0);
    assert.equal(sched[sched.length - 1].time, 420);
    for (let i = 1; i < sched.length; i++) {
      assert.ok(sched[i].time > sched[i - 1].time, 'Phase timestamps must strictly increase');
      assert.ok(sched[i].cooldown > 0, 'Phase cooldown must be positive');
    }
    assert.ok(
      sched[sched.length - 1].cooldown < sched[0].cooldown,
      'Final phase cooldown should be faster than opening phase'
    );
  }

  // Host HP ratio extraction across supported host shapes (MIMIC_CORE in enemies takes priority)
  assert.equal(
    extractHostBossHpRatio({
      active: true,
      bossHp: 400,
      bossMaxHp: 480,
      enemies: [
        { type: 'ADDS', hp: 10, maxHp: 100 },
        { type: 'MIMIC_CORE', hp: 120, maxHp: 480 },
      ],
    }),
    0.25
  );
  assert.equal(extractHostBossHpRatio({ active: true, bossHp: 240, bossMaxHp: 480 }), 0.5);
  assert.equal(extractHostBossHpRatio({ active: true, boss: { hp: 120, maxHp: 480 } }), 0.25);
  assert.equal(extractHostBossHpRatio({ active: true, enemyHp: 0, enemyMaxHp: 100 }), 0);
  assert.equal(extractHostBossHpRatio({ active: true, time: 90 }), null);

  // 1. Inactive host resets boss cleanly (matching Ember Sentinel)
  const resetRes = resolveBossHpPhaseClock({
    game: { active: false, time: 0 },
    gameTime: 120,
    dt: 0.016,
    prePhaseActive: false,
    timelineStarted: true,
    isBossDead: false,
  });
  assert.equal(resetRes.shouldReset, true);
  assert.equal(resetRes.gameTime, 0);
  assert.equal(resetRes.progressPercent, 0);

  // 2. Host window.game.time drives phases across 480s and auto-starts timed phases past 0.5s
  const timeSync = resolveBossHpPhaseClock({
    game: { active: true, time: 210 },
    gameTime: 0,
    dt: 0.016,
    prePhaseActive: true,
    timelineStarted: false,
    isBossDead: false,
  });
  assert.equal(timeSync.shouldStartTimedPhases, true);
  assert.equal(timeSync.gameTime, 210);
  assert.equal(timeSync.progressPercent, (210 / BOSS_TOTAL_DURATION) * 100);

  const phoenixSched = buildBossPhaseSchedule('phoenix', sampleLines);
  assert.equal(resolveActivePhase(phoenixSched, 210).time, 192);

  // 3. Explicit boss HP advances via Math.max(timeElapsed, (1 - hpRatio) * totalDuration)
  const halfHp = resolveBossHpPhaseClock({
    game: { active: true, time: 5, enemies: [{ type: 'MIMIC_CORE', hp: 240, maxHp: 480 }] },
    gameTime: 0,
    dt: 0.016,
    prePhaseActive: true,
    timelineStarted: false,
    isBossDead: false,
  });
  assert.equal(halfHp.shouldStartTimedPhases, true);
  assert.equal(halfHp.gameTime, 240);
  assert.equal(halfHp.progressPercent, 50);
  assert.equal(halfHp.shouldDefeat, false);
  assert.equal(resolveActivePhase(phoenixSched, halfHp.gameTime).time, 220);

  const timeAhead = resolveBossHpPhaseClock({
    game: { active: true, time: 300, enemies: [{ type: 'MIMIC_CORE', hp: 240, maxHp: 480 }] },
    gameTime: 240,
    dt: 0.016,
    prePhaseActive: false,
    timelineStarted: true,
    isBossDead: false,
  });
  assert.equal(timeAhead.gameTime, 300);

  const zeroHp = resolveBossHpPhaseClock({
    game: { active: true, time: 12, bossHp: 0, bossMaxHp: 480 },
    gameTime: 240,
    dt: 0.016,
    prePhaseActive: false,
    timelineStarted: true,
    isBossDead: false,
  });
  assert.equal(zeroHp.gameTime, BOSS_TOTAL_DURATION);
  assert.equal(zeroHp.shouldDefeat, true);

  // 4. Chimera 5-phase HP mapping across 480s
  assert.equal(resolveChimeraPhaseNumber(0), 1);
  assert.equal(resolveChimeraPhaseNumber(100), 2);
  assert.equal(resolveChimeraPhaseNumber(210), 3);
  assert.equal(resolveChimeraPhaseNumber(310), 4);
  assert.equal(resolveChimeraPhaseNumber(400), 5);
  assert.equal(resolveChimeraPhaseNumber(480), 5);
});

test('webBloomGenerator builds uncropped 48-frame .txt asset and 78-frame articulated Web_Bloom.html', () => {
  const txt = generateWebBloomTxtAsset(8);
  const parsed = parseGriffinTxt(txt);
  assert.equal(parsed.frames.length, 8);
  assert.ok(parsed.cols >= 80, `Expected >= 80 cols, got ${parsed.cols}`);
  assert.ok(parsed.rows >= 50, `Expected >= 50 rows, got ${parsed.rows}`);
  assert.ok(parsed.sourceCharCount >= 40, `Expected rich >=40 glyph ramp, got ${parsed.sourceCharCount}`);
  assert.ok(parsed.frames[0].nonSpaceCount >= 1800, 'Frame 0 should have dense sculpted ASCII coverage');

  const banks = buildWebBloomAnimationBanks();
  assert.equal(banks.idle.length, 16);
  assert.equal(banks.beamWindup.length, 12);
  assert.equal(banks.beamFire.length, 10);
  assert.equal(banks.webSpin.length, 16);
  assert.equal(banks.dashStrike.length, 12);
  assert.equal(banks.guardSpiral.length, 12);

  // Verify zero border cropping across ALL 78 frames of ALL 6 animation banks!
  for (const [bankName, frames] of Object.entries(banks)) {
    for (let fi = 0; fi < frames.length; fi++) {
      const f = frames[fi];
      for (const [rowIdx, spans] of f.r) {
        assert.ok(rowIdx > 0 && rowIdx < f.h - 1, `${bankName}[${fi}] cropped vertically at row ${rowIdx}/${f.h}`);
        for (const [startCol, text] of spans) {
          assert.ok(startCol > 0 && startCol + text.length < f.w - 1, `${bankName}[${fi}] cropped horizontally at col ${startCol}..${startCol + text.length}/${f.w}`);
        }
      }
    }
  }

  // Verify webSpin genuinely articulates its whipping abdomen spinneret laterally
  const spinneretXs = banks.webSpin.map((f) => f.spinneret[0]);
  const spinneretSpan = Math.max(...spinneretXs) - Math.min(...spinneretXs);
  assert.ok(spinneretSpan > 0.12, `Expected articulated webSpin spinneret sway > 0.12, got ${spinneretSpan.toFixed(4)}`);

  const html = generateWebBloomBossHtml({ banks });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('window.__WEB_BLOOM_DATA__ = JSON.parse('));
  assert.ok(html.includes('MIMIC_CORE'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(html.includes('spawnLaneWarning') && html.includes('spawnCircleWarning') && html.includes('createWebSnareWarning'));
  assert.ok(html.includes('silkTethers') && html.includes('slashArcs') && html.includes('chargeMotes'));

  // Verify original Web Bloom dialogue is preserved verbatim
  for (const line of [
    'WEB BLOOM ACTIVE',
    'WEAVING ACCESS NET',
    'WEB: FIRST THREAD',
    'VOID THREAD TRAP',
    'THREAD DASH',
    'NETWORK POLLEN',
    'BEAMS CONVERGE',
    'WEB GARDEN',
    'RAPID THREAD',
    'BLOOM VOLLEY',
    'GROWTH CHECK',
    'SPIRAL TRAP',
    'FINAL WEB SEAL',
    'THE WEB LOSES TENSION',
  ]) {
    assert.ok(html.includes(line), `Missing original Web Bloom dialogue line: ${line}`);
  }

  const match = html.match(/window\.__WEB_BLOOM_DATA__ = JSON\.parse\(("[\s\S]*?")\);/);
  assert.ok(match && match[1]);
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'web-bloom');
  assert.equal(payload.meta.inks.length, WEB_BLOOM_INKS.length);
  assert.equal(payload.banks.webSpin.length, 16);
  assert.equal(payload.banks.dashStrike.length, 12);
});

test('voidSeraphGenerator decodes source artwork, segments all 9 rigged parts, and builds uncropped 68-frame Void_Seraph.html', () => {
  const asset = loadSeraphSourceAsset();
  assert.equal(asset.width, 1280);
  assert.equal(asset.height, 720);

  // Confirm every single anatomical bone part is richly populated from the actual PNG pixels
  const partCounts = new Map<number, number>();
  for (let i = 0; i < asset.partMask.length; i++) {
    const p = asset.partMask[i];
    if (p > 0) partCounts.set(p, (partCounts.get(p) ?? 0) + 1);
  }
  for (const partId of [
    PART_HALO,
    PART_HEAD,
    PART_ARM_L,
    PART_ARM_R,
    PART_TORSO,
    PART_SKIRT,
    PART_THREADS_L,
    PART_THREADS_R,
    PART_INK_CURTAIN,
  ]) {
    const cnt = partCounts.get(partId) ?? 0;
    assert.ok(cnt > 2000, `Void Seraph anatomical part ${partId} should have >2000 source pixels, got ${cnt}`);
  }

  // Pure-ASCII 48-frame source .txt asset (test with 6 frames for fast CI)
  const txt = generateVoidSeraphTxtAsset(6);
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(txt), 'Void Seraph .txt asset must be pure 7-bit ASCII');
  const parsed = parseGriffinTxt(txt);
  assert.equal(parsed.frames.length, 6);
  assert.ok(parsed.cols >= 120 && parsed.cols < VOID_SERAPH_COLS, `Tight parsed cols should leave safe margin inside ${VOID_SERAPH_COLS}, got ${parsed.cols}`);
  assert.ok(parsed.rows >= 44 && parsed.rows < VOID_SERAPH_ROWS, `Tight parsed rows should leave safe margin inside ${VOID_SERAPH_ROWS}, got ${parsed.rows}`);
  assert.ok(parsed.frames[0].nonSpaceCount >= 2200, `Frame 0 should preserve dense pen-and-ink strokes, got ${parsed.frames[0].nonSpaceCount}`);

  // All 5 animation banks (68 total frames)
  const banks = buildVoidSeraphAnimationBanks();
  assert.equal(banks.idle.length, 16);
  assert.equal(banks.idle[0].w, VOID_SERAPH_COLS);
  assert.equal(banks.idle[0].h, VOID_SERAPH_ROWS);
  assert.equal(banks.threadLash.length, 14);
  assert.equal(banks.haloBeam.length, 14);
  assert.equal(banks.shardVolley.length, 12);
  assert.equal(banks.inkCataclysm.length, 12);

  // Zero border cropping across ALL 68 frames of ALL 5 rigged banks
  for (const [bankName, frames] of Object.entries(banks)) {
    for (let fi = 0; fi < frames.length; fi++) {
      const f = frames[fi];
      for (const [rowIdx, spans] of f.r) {
        assert.ok(rowIdx > 0 && rowIdx < f.h - 1, `${bankName}[${fi}] cropped vertically at row ${rowIdx}/${f.h}`);
        for (const [startCol, text] of spans) {
          assert.ok(
            startCol > 0 && startCol + text.length < f.w - 1,
            `${bankName}[${fi}] cropped horizontally at col ${startCol}..${startCol + text.length}/${f.w}`
          );
        }
      }
    }
  }

  // Verify genuine skeletal hand/halo articulation during attacks
  const lashHandLY = banks.threadLash.map((f) => f.handL[1]);
  const lashHandRY = banks.threadLash.map((f) => f.handR[1]);
  assert.ok(Math.max(...lashHandLY) - Math.min(...lashHandLY) > 0.2, 'Left arm must articulate broadly during threadLash');
  assert.ok(Math.max(...lashHandRY) - Math.min(...lashHandRY) > 0.2, 'Right arm must articulate broadly during threadLash');

  const html = generateVoidSeraphBossHtml({ banks });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('window.__VOID_SERAPH_DATA__ = JSON.parse('));
  assert.ok(html.includes('MIMIC_CORE'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(html.includes('THREAD_LASH') && html.includes('HALO_BEAM') && html.includes('SHARD_VOLLEY') && html.includes('INK_CATACLYSM'));
  assert.ok(
    html.includes('coverScale') &&
      html.includes('buildTrianglePoly') &&
      html.includes('buildCrescentPoly') &&
      html.includes('buildOrganicInkPoly') &&
      html.includes('pointInPoly') &&
      html.includes('itano_homing') &&
      html.includes('spawnGeometricFormation') &&
      html.includes('sine_helix') &&
      html.includes('roseBlueprints') &&
      html.includes('prismRays')
  );

  // Validate every inline script compiles cleanly
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) {
    new Function(s);
  }

  const match = html.match(/window\.__VOID_SERAPH_DATA__ = JSON\.parse\(("[\s\S]*?")\);/);
  assert.ok(match && match[1]);
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'void-seraph');
  assert.equal(payload.meta.inks.length, VOID_SERAPH_INKS.length);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.threadLash.length, 14);
  assert.equal(payload.banks.haloBeam.length, 14);
  assert.equal(payload.banks.shardVolley.length, 12);
  assert.equal(payload.banks.inkCataclysm.length, 12);
});

test('malikethGenerator decodes pixel art, rigs all 11 bones, and builds uncropped 84-frame Black_Blade.html', () => {
  const asset = loadMalikethSourceAsset();
  assert.ok(asset.width >= 1000 && asset.height >= 700);

  // Confirm all 11 anatomical skeletal parts are segmented cleanly
  const partCounts = new Map<number, number>();
  for (let i = 0; i < asset.partMask.length; i++) {
    const p = asset.partMask[i];
    if (p > 0) partCounts.set(p, (partCounts.get(p) || 0) + 1);
  }
  const requiredParts = [
    PART_BLADE,
    PART_HAIR,
    MALIKETH_PART_HEAD,
    PART_JAW,
    MALIKETH_PART_TORSO,
    PART_FRONT_ARM_L,
    PART_FRONT_LEG_R,
    PART_HIND_LEG_FAR,
    PART_HIND_LEG_NEAR,
    PART_CAPE,
    PART_TAIL,
  ];
  for (const part of requiredParts) {
    assert.ok((partCounts.get(part) || 0) > 500, `Expected part ${part} to have >500 segmented pixels`);
  }

  // Verify 48-frame plain ASCII .txt export
  const txt = generateMalikethTxt48(asset);
  const frameHeaders = txt.match(/^FRAME \d+$/gm) || [];
  assert.equal(frameHeaders.length, 48);

  // Build all 5 animation banks (84 total frames) and verify ZERO border cropping
  const banks = buildAllMalikethBanks(asset);
  assert.equal(banks.idle.length, 16);
  assert.equal(banks.roar.length, 16);
  assert.equal(banks.bladeCleave.length, 18);
  assert.equal(banks.destinedDeath.length, 18);
  assert.equal(banks.bladeWaves.length, 16);

  for (const [bankName, frames] of Object.entries(banks)) {
    for (let fi = 0; fi < frames.length; fi++) {
      const f = frames[fi];
      assert.equal(f.w, MALIKETH_COLS);
      assert.equal(f.h, MALIKETH_ROWS);
      for (const [rowIdx, spans] of f.r) {
        assert.ok(rowIdx > 0 && rowIdx < f.h - 1, `${bankName}[${fi}] cropped vertically at row ${rowIdx}/${f.h}`);
        for (const [startCol, text] of spans) {
          assert.ok(
            startCol > 0 && startCol + text.length < f.w - 1,
            `${bankName}[${fi}] cropped horizontally at col ${startCol}..${startCol + text.length}/${f.w}`
          );
        }
      }
    }
  }

  // Verify default idle keeps the iconic downward-stab sword pose (tip strictly well below hilt)
  for (let fi = 0; fi < banks.idle.length; fi++) {
    const f = banks.idle[fi];
    assert.ok(
      f.bladeTip[1] - f.bladeHilt[1] > 0.30,
      `idle[${fi}] must keep downward-stab sword pose (tipY=${f.bladeTip[1]}, hiltY=${f.bladeHilt[1]})`
    );
  }

  // Verify giant Black Blade swings dramatically both horizontally & vertically during delayed cleave,
  // under-layer leg-style third arm articulates independently, and jaw articulates during roar
  const cleaveTipX = banks.bladeCleave.map((f) => f.bladeTip[0]);
  const cleaveTipY = banks.bladeCleave.map((f) => f.bladeTip[1]);
  assert.ok(Math.max(...cleaveTipX) - Math.min(...cleaveTipX) > 0.35, 'Giant Black Blade must sweep broadly horizontally during bladeCleave');
  assert.ok(Math.max(...cleaveTipY) - Math.min(...cleaveTipY) > 0.40, 'Giant Black Blade must sweep broadly vertically during bladeCleave');
  const cleaveExtraY = banks.bladeCleave.map((f) => f.extraClaw[1]);
  assert.ok(Math.max(...cleaveExtraY) - Math.min(...cleaveExtraY) > 0.08, 'Under-layer leg-style third arm must articulate across bladeCleave');
  const roarJawY = banks.roar.map((f) => f.jaw[1]);
  assert.ok(Math.max(...roarJawY) - Math.min(...roarJawY) > 0.02, 'Beast jaw must articulate during growling roar');

  const html = generateMalikethBossHtml({ banks });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('window.__MALIKETH_DATA__ = JSON.parse('));
  assert.ok(html.includes('MIMIC_CORE'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(!html.includes('Living Crimson Blood-Pool Shimmer'), 'Floor red shadow lines under paws must be removed');
  assert.ok(html.includes('onFire: (cv)') && html.includes('onFire: (ln)'), 'Telegraph corridors must drive locked onFire projectile launches');
  assert.ok(
    html.includes('DELAYED_CLEAVE') &&
      html.includes('BEAST_ROAR') &&
      html.includes('DESTINED_DEATH') &&
      html.includes('CRIMSON_FLURRY')
  );
  assert.ok(html.includes('spawnGlint') && html.includes('buildCrescentPoly') && html.includes('pointInPoly'));

  // Validate every inline script compiles cleanly
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) {
    new Function(s);
  }

  const match = html.match(/window\.__MALIKETH_DATA__ = JSON\.parse\(("[\s\S]*?")\);\s*<\/script>/);
  assert.ok(match && match[1]);
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'maliketh-black-blade');
  assert.equal(payload.meta.inks.length, MALIKETH_INKS.length);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.roar.length, 16);
  assert.equal(payload.banks.bladeCleave.length, 18);
  assert.equal(payload.banks.destinedDeath.length, 18);
  assert.equal(payload.banks.bladeWaves.length, 16);
});

test('sandwormGenerator builds fast pure-ASCII Depthkeeper Nidhogg HTML, multi-organ frames, and valid contracts', () => {
  const t0 = performance.now();

  // Verify live multi-organ ASCII rasterizer produces crisp, genuinely animated 7-bit ASCII
  const f0 = renderLeviathanAsciiFrame(0, 100, 44);
  const fHalf = renderLeviathanAsciiFrame(0.5, 100, 44);
  assert.equal(f0.cols, 100);
  assert.equal(f0.rows, 44);
  assert.equal(f0.lines.length, 44);
  const s0 = f0.lines.join('\n');
  const sHalf = fHalf.lines.join('\n');
  assert.ok(/^[\x0A\x20-\x7E]*$/.test(s0), 'Leviathan ASCII frame must be pure 7-bit ASCII');
  const nonSpace = s0.replace(/\s/g, '').length;
  assert.ok(nonSpace > 600, `Expected rich ASCII silhouette (>600 glyphs), got ${nonSpace}`);
  assert.notEqual(s0, sHalf, 'Independent multi-organ anatomy must animate across phases');

  // Lightweight .txt export check (fast & CPU-light, parses via parseGriffinTxt)
  assert.equal(SANDWORM_TXT_FRAMES, 48);
  const sampleTxt = generateSandwormTxt48(6, 92, 40);
  const parsed = parseGriffinTxt(sampleTxt);
  assert.equal(parsed.frames.length, 6);
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(sampleTxt), 'Depthkeeper .txt must be pure 7-bit ASCII');

  const html = generateSandwormBossHtml();
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('data-ws-mimic-boss="true"'));
  assert.ok(html.includes('window.WPBossLoading'));
  assert.ok(html.includes('window.WPBossTime'));
  assert.ok(html.includes('window.WPBossStory'));
  assert.ok(html.includes('window.WPBossAudio'));
  assert.ok(html.includes('window.__SANDWORM_DATA__ = JSON.parse('));
  assert.ok(html.includes('MIMIC_CORE'));
  assert.ok(html.includes('ws-shattered'));
  assert.ok(html.includes('purgatory-boss-reset'));
  assert.ok(html.includes("bossState = 'emerging'"), 'Must start emerging from bottom edge like original Nidhogg');
  assert.ok(html.includes('data-ws-mimic'), 'Must spawn original Nidhogg .matrix-image DOM mimic projectiles');
  assert.ok(html.includes('252 * scale'), 'Mimic projectile icons must be reduced by 30% (252 * scale)');
  assert.ok(!html.includes('id="hud-top"') && !html.includes('id="boss-badge"') && !html.includes('id="state-readout"'), 'Must remove top HUD clutter so only the single clean dialogue line remains');
  assert.ok(html.includes('white-space: nowrap'), 'Dialogue UI must stay on one clean line');
  assert.ok(!html.includes('fallingSlabs'), 'Dune Collapse must drop only icons with no ASCII falling slabs');
  assert.ok(html.includes('jawSlap') && html.includes('inSlap1'), 'Shale Volley must animate head mandibles slapping shut before firing');
  assert.ok(html.includes('pPos.x - ux * 20') && html.includes('pPos.y - uy * 20'), 'MAW_DEVOUR lock must offset back/close by 20px from player');
  assert.ok(
    html.includes('SAND_BURROW') &&
      html.includes('MAW_DEVOUR') &&
      html.includes('SHALE_VOLLEY') &&
      html.includes('DUNE_COLLAPSE') &&
      html.includes('burrow_erupt') &&
      html.includes('drill_sparks') &&
      html.includes('devour_burst')
  );
  assert.ok(html.includes("I bind the needle's root."));
  assert.ok(html.includes('My grip slackeneth'));

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) {
    new Function(s);
  }

  const match = html.match(/window\.__SANDWORM_DATA__ = JSON\.parse\(("[\s\S]*?")\);/);
  assert.ok(match && match[1]);
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'depthkeeper-nidhogg');
  assert.equal(payload.meta.inks.length, SANDWORM_INKS.length);
  assert.equal(payload.meta.numSegments, 28);
  assert.equal(payload.phases.length, 15);

  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 1500, `Sandworm test must stay fast (<1500ms), took ${Math.round(elapsedMs)}ms`);
});










