import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDeepCurrentPose,
  DEEP_CURRENT_COLS,
  DEEP_CURRENT_INKS,
  DEEP_CURRENT_ROWS,
  encodeDeepCurrentFrame,
  generateDeepCurrentBossHtml,
  generateDeepCurrentTxt48,
  renderRiggedDeepCurrentFrame,
  type DeepCurrentBanks,
} from './deepCurrentGenerator';

test('deepCurrentGenerator sculpts ultra-detailed pure-ASCII Leviathan, rigs all 5 banks at -20% scale, spawns projectiles strictly from mouth/body, and builds valid Deep_Current.html', () => {
  // 1. Fast pure 7-bit ASCII .txt sample check (4 frames in test; full 48f verified on disk below)
  const txtSample = generateDeepCurrentTxt48(4);
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(txtSample), 'Deep Current .txt must be pure 7-bit ASCII');
  assert.equal((txtSample.match(/^FRAME \d+$/gm) || []).length, 4);

  const txt48Path = path.resolve(process.cwd(), 'public/assets/aistudio/deep_current_48f.txt');
  const txt48 = fs.readFileSync(txt48Path, 'utf8');
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(txt48), 'Disk deep_current_48f.txt must be pure 7-bit ASCII');
  assert.equal((txt48.match(/^FRAME \d+$/gm) || []).length, 48);

  // 2. Fast representative bank synthesis (4 key frames per bank = 20 frames total, low CPU!)
  const sampleBank = (bank: keyof DeepCurrentBanks) =>
    [0, 5, 10, 14].map((idx) =>
      encodeDeepCurrentFrame(renderRiggedDeepCurrentFrame(buildDeepCurrentPose(bank, idx, 16)))
    );
  const banks: DeepCurrentBanks = {
    idle: sampleBank('idle'),
    tailwhip: sampleBank('tailwhip'),
    roar: sampleBank('roar'),
    sweep: sampleBank('sweep'),
    barrage: sampleBank('barrage'),
  };

  // Verify ZERO border cropping, upgraded rich fin/body detail density, and valid mouth/body anchor arrays
  for (const [bankName, frames] of Object.entries(banks)) {
    for (let fi = 0; fi < frames.length; fi++) {
      const f = frames[fi];
      assert.equal(f.w, DEEP_CURRENT_COLS);
      assert.equal(f.h, DEEP_CURRENT_ROWS);
      assert.equal(f.bodyNodes.length, 5, `${bankName}[${fi}] must expose 5 articulated spine body spawn nodes`);
      assert.ok(f.mouth[0] > 0.04 && f.mouth[0] < 0.55, 'Mouth anchor must sit on head/jaw');
      let cellCount = 0;
      for (const [rowIdx, spans] of f.r) {
        assert.ok(rowIdx > 0 && rowIdx < f.h - 1, `${bankName}[${fi}] cropped vertically at row ${rowIdx}/${f.h}`);
        for (const [startCol, text] of spans) {
          cellCount += text.length;
          assert.ok(
            startCol > 0 && startCol + text.length < f.w - 1,
            `${bankName}[${fi}] cropped horizontally at col ${startCol}..${startCol + text.length}/${f.w}`
          );
        }
      }
      assert.ok(cellCount > 2700, `${bankName}[${fi}] must be ultra-detailed with upgraded ribbon fins (>2700 cells, got ${cellCount})`);
    }
  }

  // 3. Verify 2x curvisive C-hook whiplash, delayed-gratification fin lag & turn-around tail whip articulation
  const whipCoil = buildDeepCurrentPose('tailwhip', 4, 20);
  const whipGlint = buildDeepCurrentPose('tailwhip', 8, 20);
  const whipSnap = buildDeepCurrentPose('tailwhip', 14, 20);
  const whipFinFollow = buildDeepCurrentPose('tailwhip', 15, 20);
  assert.ok(whipCoil.finLag < -0.5 && whipCoil.tailWhip < -0.5 && whipCoil.whipCurve < -0.6, 'Tail whip coil must bend spine into deep C-hook and lag fins backward');
  assert.ok(whipGlint.tremble >= 0.95 && whipGlint.finFlare >= 0.5 && whipGlint.whipCurve <= -1.3, 'Tail whip glint hold must freeze at peak 2x curvisive C-hook tension');
  assert.ok(whipSnap.tailWhip > 0.8 && whipSnap.whipCurve > 0.85 && whipSnap.tailSlash > 0.5, 'Tail whip snap must whip spine violently into opposite-C whiplash with splash arc');
  assert.ok(whipFinFollow.finLag > 1.0 && whipFinFollow.finLag > whipSnap.finLag, 'Ribbon fins must whip through with delayed-gratification follow-through after the spine snap');

  const whipGlintFrame = renderRiggedDeepCurrentFrame(whipGlint);
  const whipSnapFrame = renderRiggedDeepCurrentFrame(whipSnap);
  assert.ok(
    Math.abs(whipSnapFrame.tailTip[1] - whipGlintFrame.tailTip[1]) > 0.30,
    `2x curvisive tail whip must swing tailTip dramatically across the grid (glintY=${whipGlintFrame.tailTip[1]}, snapY=${whipSnapFrame.tailTip[1]})`
  );

  const roarPeak = buildDeepCurrentPose('roar', 9, 16);
  const idleRest = buildDeepCurrentPose('idle', 0, 16);
  assert.ok(roarPeak.jawOpen - idleRest.jawOpen > 0.5, 'Roar must unhinge lower jaw dramatically');

  const sweepTailY = banks.sweep.map((f) => f.tailTip[1]);
  assert.ok(Math.max(...sweepTailY) - Math.min(...sweepTailY) > 0.14, 'Curved scythe tail must whip dramatically vertically during sweep');

  // 4. Verify standalone Deep_Current.html syntax, 20% smaller layout, full-body physical rotation, whiplash trail, 5-phase escalation & mouth/body spawns
  const html = generateDeepCurrentBossHtml({ banks });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('window.__DEEP_CURRENT_DATA__ = JSON.parse('));
  assert.ok(html.includes('vw * 0.69') && html.includes('vh * 0.65'), 'Boss layout must use -20% smaller sizing');
  assert.ok(
    html.includes('ABYSSAL_PULSE') &&
      html.includes('TIDAL_WAVE') &&
      html.includes('DEPTH_CHARGE') &&
      html.includes('TAIL_WHIP') &&
      html.includes('beginTailWhipTurnAround') &&
      html.includes('spawnWaterSplashPlume') &&
      html.includes('bossAngle') &&
      html.includes('rotate(') &&
      html.includes('tailWhipTrail') &&
      html.includes('peakWhipRotDeg') &&
      html.includes('Calm Depths') &&
      html.includes('Buried Tide Cataclysm') &&
      html.includes('getMouthPos') &&
      html.includes('getBodyNodePos') &&
      html.includes('offBodySpawnCount')
  );
  assert.ok(!html.includes('Math.random() * width'), 'Projectiles must never spawn at random screen coordinates');

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) {
    new Function(s);
  }

  // Verify pre-baked 86-frame public/Deep_Current.html on disk
  const diskHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/Deep_Current.html'), 'utf8');
  const match = diskHtml.match(/window\.__DEEP_CURRENT_DATA__ = JSON\.parse\(("[\s\S]*?")\);\s*<\/script>/);
  assert.ok(match && match[1], 'Baked public/Deep_Current.html must contain embedded payload');
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'deep-current-leviathan');
  assert.equal(payload.meta.inks.length, DEEP_CURRENT_INKS.length);
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.tailwhip.length, 20);
  assert.equal(payload.banks.roar.length, 16);
  assert.equal(payload.banks.sweep.length, 18);
  assert.equal(payload.banks.barrage.length, 16);
});
