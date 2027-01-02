import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  CALYX_COLS,
  CALYX_ROWS,
  CALYX_INKS,
  renderCalyxFrame,
  type CalyxPose,
} from './calyxOfBoneGenerator';

function samplePose(overrides: Partial<CalyxPose> = {}): CalyxPose {
  return {
    phase: 0.25,
    swayPhase: 0.6,
    swayAmp: 1.0,
    spineLift: 0,
    skullTilt: 0,
    jawOpen: 0.1,
    bloomOpen: 0.9,
    petalSpin: 0,
    sporeGlow: 0.3,
    whipSwing: 0,
    whipLag: 0,
    rootHeave: 0,
    sideBloom: 0.9,
    tremble: 0,
    sporeBurst: 0,
    whipSlash: 0,
    rootShock: 0,
    petalVortex: 0,
    ...overrides,
  };
}

test('calyxOfBone palette has 16 calibrated hex inks', () => {
  assert.equal(CALYX_INKS.length, 16);
  for (const hex of CALYX_INKS) {
    assert.match(hex, /^#[0-9A-Fa-f]{6}$/);
  }
});

test('renderCalyxFrame balances bone + asciiFlowers flora with zero border cropping', () => {
  const poses: Array<[string, CalyxPose]> = [
    ['idle', samplePose()],
    ['spore-open', samplePose({ jawOpen: 1.0, sporeGlow: 0.95, sporeBurst: 0.9 })],
    ['whip-coil', samplePose({ whipSwing: -1.2, whipLag: -0.9, tremble: 0.9 })],
    ['whip-lash', samplePose({ whipSwing: 1.3, whipLag: 1.1, whipSlash: 0.95 })],
    ['root-slam', samplePose({ rootHeave: -0.18, rootShock: 0.9 })],
    ['petal-storm', samplePose({ bloomOpen: 1.28, petalSpin: 1.2, petalVortex: 0.9 })],
  ];

  const grids = new Map<string, ReturnType<typeof renderCalyxFrame>>();

  for (const [name, pose] of poses) {
    const g = renderCalyxFrame(pose);
    grids.set(name, g);
    assert.equal(g.cols, CALYX_COLS, `${name} cols`);
    assert.equal(g.rows, CALYX_ROWS, `${name} rows`);
    assert.ok(g.boneCellCount >= 1200, `${name} bone density (${g.boneCellCount})`);
    assert.ok(g.floraCellCount >= 1800, `${name} flora density (${g.floraCellCount})`);

    // Zero border cropping on top/bottom 2 rows and outer 2 cols
    for (const edgeRow of [0, 1, CALYX_ROWS - 2, CALYX_ROWS - 1]) {
      assert.equal(g.lines[edgeRow].trim(), '', `${name} row ${edgeRow} must be empty`);
    }
    for (let r = 0; r < CALYX_ROWS; r++) {
      const line = g.lines[r];
      assert.equal(line[0], ' ', `${name} left border col 0 row ${r}`);
      assert.equal(line[1], ' ', `${name} left border col 1 row ${r}`);
      assert.equal(line[CALYX_COLS - 2], ' ', `${name} right border col -2 row ${r}`);
      assert.equal(line[CALYX_COLS - 1], ' ', `${name} right border col -1 row ${r}`);
    }
  }

  // Articulation checks: mandible drops during spore unhinge, whip tips swing dramatically
  const idle = grids.get('idle')!;
  const spore = grids.get('spore-open')!;
  assert.ok(spore.mouth[1] > idle.mouth[1] + 0.02, 'hinged mandible should drop mouth anchor on spore roar');

  const coil = grids.get('whip-coil')!;
  const lash = grids.get('whip-lash')!;
  const vineLTravel = Math.hypot(lash.vineL[0] - coil.vineL[0], lash.vineL[1] - coil.vineL[1]);
  assert.ok(vineLTravel > 0.12, `left briar whip should travel noticeably (${vineLTravel.toFixed(3)})`);
});

test('baked 48-frame calyx_of_bone_48f.txt is valid pure 7-bit ASCII', () => {
  const txt = fs.readFileSync('public/assets/aistudio/calyx_of_bone_48f.txt', 'utf8');
  assert.ok(txt.includes('FRAME 0\n'), 'contains FRAME 0');
  assert.ok(txt.includes('FRAME 47\n'), 'contains FRAME 47');
  // Fast pure 7-bit ASCII check
  assert.equal(/[^\x0A\x20-\x7E]/.test(txt), false, '48f txt must be pure 7-bit ASCII');
  const frameBlocks = txt.trim().split(/\n\n(?=FRAME \d+\n)/);
  assert.equal(frameBlocks.length, 48);
  const f0Lines = frameBlocks[0].split('\n').slice(1);
  assert.equal(f0Lines.length, CALYX_ROWS);
  assert.equal(f0Lines[0].length, CALYX_COLS);
});

test('baked Calyx_of_Bone.html contains 5 banks, Thorn Garden lore, and valid JS syntax', () => {
  const html = fs.readFileSync('public/Calyx_of_Bone.html', 'utf8');
  assert.ok(html.includes('Calyx of Bone — Reliquary Overgrown'), 'title present');
  assert.ok(html.includes('Tread soft, O stray. My thorns drink bitter glare.'), 'intro lore present');
  assert.ok(html.includes('My pale petals fold… into quiet ash…'), 'defeat lore present');
  // No raw emoji sprites
  assert.equal(/[🌸🌺🌿🍄🍃🐉🌹🌵💮🏵️🌱]/.test(html), false, 'must use pure canvas sprites, not emojis');

  // Parse embedded JSON bank counts
  const jsonMatch = html.match(/<script id="calyx-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(jsonMatch, 'embedded calyx-data JSON found');
  const data = JSON.parse(jsonMatch[1]);
  assert.equal(data.banks.idle.length, 16);
  assert.equal(data.banks.spore.length, 16);
  assert.equal(data.banks.vinewhip.length, 18);
  assert.equal(data.banks.rootslam.length, 16);
  assert.equal(data.banks.petalstorm.length, 16);

  // Verify every inline JS script parses cleanly
  const scriptRegex = /<script(?![^>]*type="application\/json")[^>]*>([\s\S]*?)<\/script>/g;
  let m: RegExpExecArray | null;
  let checked = 0;
  while ((m = scriptRegex.exec(html)) !== null) {
    new Function(m[1]);
    checked++;
  }
  assert.ok(checked >= 3, `expected >= 3 executable scripts, got ${checked}`);

  // Petal Storm: 20% slower speed multiplier + expanding orbit range per cast
  assert.ok(html.includes('PETAL_SPEED_MULT = 0.80'), 'petal storm must run 20% slower (0.80)');
  assert.ok(html.includes('petalOrbitTier') && html.includes('petalOrbitRangeScale'), 'petal storm orbit range expands per cast');

  // Kraken-style Vine Bump Wall + explicit bump wall notes for other agents
  assert.equal(data.banks.armlessSpore.length, 12, 'armlessSpore bank baked so stretched arms replace stub arms cleanly');
  assert.ok(Array.isArray(data.banks.idle[0].shoulderL) && Array.isArray(data.banks.idle[0].shoulderR), 'shoulder anchors exported');
  assert.ok(html.includes('id="vine-arms-canvas"'), 'dedicated live rigged ASCII vine-arms canvas present');
  assert.ok(html.includes('computeRiggedVineArmCurve') && html.includes('renderLiveRiggedVineArms'), 'exact drawBriarWhip rigged arm rasterizer wired');
  assert.ok(html.includes('NOTE FOR OTHER AGENTS — BUMP WALL MECHANIC'), 'explicit bump wall agent note present');
  assert.ok(html.includes('data-ws-bump-wall'), 'bump wall DOM attribute present');
  assert.ok(html.includes('data-ws-wall-role'), 'bump wall role attribute present');
  assert.ok(html.includes('window.__CALYX_BUMP_WALLS'), 'global bump wall geometry hook present');
  assert.ok(html.includes('VINE_WALL_HOLD_STEPS = 150'), 'long stretched hold duration present');
  assert.ok(html.includes("msg.cmd === 'VINE_WALL'"), 'Studio bridge handles VINE_WALL');
  assert.ok(html.includes('vineWallCycle === 0'), '2-cycle stretch -> spore -> retract -> repeat present');
});

