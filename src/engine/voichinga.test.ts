import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildVoichingaPose,
  encodeVoichingaFrame,
  generateVoichingaBossHtml,
  generateVoichingaTxt48,
  loadVoichingaSourceAsset,
  PART_EAR_L,
  PART_EAR_R,
  PART_FRONT_LEG_L,
  PART_FRONT_LEG_R,
  PART_HEAD,
  PART_HIND_LEG_FAR,
  PART_HIND_LEG_NEAR,
  PART_TAIL,
  PART_TORSO,
  PART_TRUNK,
  PART_TUSKS_L_BACK,
  PART_TUSKS_L_MAIN,
  PART_TUSKS_R_BACK,
  PART_TUSKS_R_MAIN,
  renderRiggedVoichingaFrame,
  VOICHINGA_COLS,
  VOICHINGA_INKS,
  VOICHINGA_ROWS,
  type VoichingaBanks,
} from './voichingaGenerator';

test('voichingaGenerator strips background, rigs all 14 bones, articulates stomp/charge/cleave/trumpet, and builds valid Voi_Chin_Nga.html', () => {
  const asset = loadVoichingaSourceAsset();
  assert.equal(asset.width, 423);
  assert.equal(asset.height, 725);

  // 1. Verify all 14 anatomical bones are segmented cleanly and background corners are 100% empty
  const partCounts = new Map<number, number>();
  for (let i = 0; i < asset.partMask.length; i++) {
    const p = asset.partMask[i];
    if (p > 0) partCounts.set(p, (partCounts.get(p) || 0) + 1);
  }
  const requiredParts = [
    PART_TAIL,
    PART_HIND_LEG_FAR,
    PART_EAR_L,
    PART_FRONT_LEG_L,
    PART_TORSO,
    PART_HIND_LEG_NEAR,
    PART_FRONT_LEG_R,
    PART_HEAD,
    PART_EAR_R,
    PART_TUSKS_L_BACK,
    PART_TUSKS_L_MAIN,
    PART_TRUNK,
    PART_TUSKS_R_BACK,
    PART_TUSKS_R_MAIN,
  ];
  for (const part of requiredParts) {
    assert.ok(
      (partCounts.get(part) || 0) > 1000,
      `Expected Voichinga part ${part} to have >1000 segmented pixels, got ${partCounts.get(part) || 0}`
    );
  }
  // Top-right banner, bottom-left red seal, and top sky must be completely stripped (PART_EMPTY = 0)
  const samplePart = (nx: number, ny: number) =>
    asset.partMask[Math.floor(ny * (asset.height - 1)) * asset.width + Math.floor(nx * (asset.width - 1))];
  assert.equal(samplePart(0.85, 0.15), 0, 'Top-right yellow calligraphy banner must be stripped');
  assert.equal(samplePart(0.12, 0.94), 0, 'Bottom-left red seal stamp must be stripped');
  assert.equal(samplePart(0.50, 0.10), 0, 'Top sky & mist clouds must be stripped');
  assert.equal(samplePart(0.50, 0.92), 0, 'Bottom stone pedestal must be stripped');

  // 1b. Verify occluded front-leg pixels behind tusks are preserved via underPartMask + inpainting (no hollow legs!)
  let underFrontL = 0;
  let underFrontR = 0;
  let underFrontLInpainted = 0;
  let underFrontRInpainted = 0;
  for (let i = 0; i < asset.underPartMask.length; i++) {
    const up = asset.underPartMask[i];
    if (up === PART_FRONT_LEG_L) {
      underFrontL++;
      if (asset.underLum[i] > 0.02) underFrontLInpainted++;
    } else if (up === PART_FRONT_LEG_R) {
      underFrontR++;
      if (asset.underLum[i] > 0.02) underFrontRInpainted++;
    }
  }
  assert.ok(underFrontL > 150, `Expected >150 occluded front-left leg pixels preserved, got ${underFrontL}`);
  assert.ok(underFrontR > 150, `Expected >150 occluded front-right leg pixels preserved, got ${underFrontR}`);
  assert.ok(underFrontLInpainted / underFrontL > 0.9, 'Occluded front-left leg pixels must be inpainted cleanly');
  assert.ok(underFrontRInpainted / underFrontR > 0.9, 'Occluded front-right leg pixels must be inpainted cleanly');

  // Verify Ivory Ward emerald (#00FF99) & lotus-pink (#FF64C8) palette inks are present
  assert.ok(VOICHINGA_INKS.includes('#00FF99'), 'Ivory Ward emerald #00FF99 must be in VOICHINGA_INKS');
  assert.ok(VOICHINGA_INKS.includes('#FF64C8'), 'Ivory Ward lotus-pink #FF64C8 must be in VOICHINGA_INKS');

  // 2. Fast pure-ASCII .txt sample check (4 frames in test; full 48f asset verified on disk below)
  const txtSample = generateVoichingaTxt48(asset, 4);
  assert.ok(/^[\x09\x0A\x0D\x20-\x7E]*$/.test(txtSample), 'Voichinga .txt must be pure 7-bit ASCII');
  assert.equal((txtSample.match(/^FRAME \d+$/gm) || []).length, 4);

  // Verify pre-baked 48-frame .txt asset on disk
  const txt48Path = path.resolve(process.cwd(), 'public/assets/aistudio/voichinga_48f.txt');
  const txt48 = fs.readFileSync(txt48Path, 'utf8');
  assert.equal((txt48.match(/^FRAME \d+$/gm) || []).length, 48);

  // 3. Fast representative bank synthesis (4 key frames per bank = 20 frames total, <1.2s CPU!)
  const sampleBank = (bank: keyof VoichingaBanks) =>
    [0, 5, 10, 14].map((idx) =>
      encodeVoichingaFrame(renderRiggedVoichingaFrame(asset, buildVoichingaPose(bank, idx, 16)))
    );
  const banks: VoichingaBanks = {
    idle: sampleBank('idle'),
    stomp: sampleBank('stomp'),
    charge: sampleBank('charge'),
    cleave: sampleBank('cleave'),
    trumpet: sampleBank('trumpet'),
  };

  // Verify ZERO border cropping and rich detail across sampled poses
  for (const [bankName, frames] of Object.entries(banks)) {
    for (let fi = 0; fi < frames.length; fi++) {
      const f = frames[fi];
      assert.equal(f.w, VOICHINGA_COLS);
      assert.equal(f.h, VOICHINGA_ROWS);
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

  // Verify genuine anatomical articulation for stomp foot, trunk whip cleave, war-trumpet curl, and 4-phase anticipated charge
  const stompFootY = banks.stomp.map((f) => f.stompFoot[1]);
  assert.ok(Math.max(...stompFootY) - Math.min(...stompFootY) > 0.08, 'Stomping foreleg must hoist and slam vertically');
  const cleaveTrunkX = banks.cleave.map((f) => f.trunkTip[0]);
  const cleaveTrunkY = banks.cleave.map((f) => f.trunkTip[1]);
  assert.ok(
    Math.max(...cleaveTrunkX) - Math.min(...cleaveTrunkX) > 0.06 ||
      Math.max(...cleaveTrunkY) - Math.min(...cleaveTrunkY) > 0.08,
    'Ringed trunk must whip dynamically during cleave'
  );
  const trumpetTrunkY = banks.trumpet.map((f) => f.trunkTip[1]);
  assert.ok(Math.max(...trumpetTrunkY) - Math.min(...trumpetTrunkY) > 0.12, 'Trunk must curl skyward during war-trumpet');

  // Verify 4-phase anticipated charge poses: coil-back -> frozen glint hold -> explosive gallop
  const chargeCoil = buildVoichingaPose('charge', 3, 16);
  const chargeGlint = buildVoichingaPose('charge', 7, 16);
  const chargeDash = buildVoichingaPose('charge', 10, 16);
  assert.ok(chargeCoil.bodyShiftX > 0.04, `Charge coil must recoil backward (got bodyShiftX=${chargeCoil.bodyShiftX})`);
  assert.ok(
    chargeGlint.tremble >= 0.9 && chargeGlint.tuskGlow >= 0.9,
    `Charge glint hold must peak tremble & tuskGlow (got ${chargeGlint.tremble}, ${chargeGlint.tuskGlow})`
  );
  assert.ok(
    chargeDash.bodyShiftX < 0 && chargeDash.chargeWind > 0.65,
    `Charge gallop must surge forward with wind streaks (got bodyShiftX=${chargeDash.bodyShiftX}, chargeWind=${chargeDash.chargeWind})`
  );

  // 4. Verify standalone Voi_Chin_Nga.html generation + full pre-baked 84-frame file on disk
  const html = generateVoichingaBossHtml({ banks });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="wp-boss-favicon"'));
  assert.ok(html.includes('window.__VOICHINGA_DATA__ = JSON.parse('));
  assert.ok(html.includes('MIMIC_CORE') && html.includes('ws-shattered'));
  assert.ok(
    html.includes('SEISMIC_STOMP') &&
      html.includes('TUSK_CHARGE') &&
      html.includes('TRUNK_TUSK_CLEAVE') &&
      html.includes('TRUMPET_BARRAGE') &&
      html.includes('ROOT_ERUPTION')
  );
  assert.ok(
    html.includes('chargePhase') &&
      html.includes('lotus_fan') &&
      html.includes('jade_quake') &&
      html.includes('pillar_hazard') &&
      html.includes('rootTelegraphs') &&
      html.includes('spawnDominoRootChain') &&
      html.includes('DOMINO_STEP_FRAMES') &&
      html.includes('wp-boss-story-style') &&
      html.includes('window.WPBossStory') &&
      html.includes('narrative-container') &&
      !html.includes("VOICHINGA: JADE QUAKE FEN STOMP") &&
      html.includes('#00FF99') &&
      html.includes('#FF64C8'),
    'Standalone Voi_Chin_Nga.html must include WPBossStory dialogue HUD, domino bamboo root eruption, Ivory Ward palette, and upgraded attack mechanics'
  );

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) {
    new Function(s);
  }

  // Verify the baked 84-frame public/Voi_Chin_Nga.html payload counts and Ivory Ward inks
  const diskHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/Voi_Chin_Nga.html'), 'utf8');
  assert.ok(diskHtml.includes('chargePhase') && diskHtml.includes('lotus_fan') && diskHtml.includes('jade_quake'));
  const match = diskHtml.match(/window\.__VOICHINGA_DATA__ = JSON\.parse\(("[\s\S]*?")\);\s*<\/script>/);
  assert.ok(match && match[1], 'Baked public/Voi_Chin_Nga.html must contain embedded payload');
  const payload = JSON.parse(JSON.parse(match[1]));
  assert.equal(payload.meta.creature, 'voichinga-nine-tusk');
  assert.equal(payload.meta.inks.length, VOICHINGA_INKS.length);
  assert.ok(payload.meta.inks.includes('#00FF99') && payload.meta.inks.includes('#FF64C8'));
  assert.equal(payload.banks.idle.length, 16);
  assert.equal(payload.banks.stomp.length, 18);
  assert.equal(payload.banks.charge.length, 16);
  assert.equal(payload.banks.cleave.length, 18);
  assert.equal(payload.banks.trumpet.length, 16);
});
