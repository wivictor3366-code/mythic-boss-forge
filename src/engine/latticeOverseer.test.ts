import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  LATTICE_COLS,
  LATTICE_ROWS,
  LATTICE_INKS,
  renderLatticeFrame,
  type LatticePose,
} from './latticeOverseerGenerator';

describe('Lattice Overseer — Apiary of Ash evolved ASCII generator & vector-locked standalone HTML', () => {
  it('defines a 16-ink Solar-Amber & Crimson-Iron hex palette', () => {
    assert.equal(LATTICE_INKS.length, 16);
    for (const hex of LATTICE_INKS) {
      assert.match(hex, /^#[0-9A-F]{6}$/i);
    }
  });

  it('renders uncropped high-detail pure 7-bit ASCII frames across idle, windup, and attack poses', () => {
    const poses: LatticePose[] = [
      {
        phase: 0.15,
        wingFlap: 0.25,
        wingFlare: 0.0,
        jawBite: 0.1,
        haloSpin: 0.6,
        corePulse: 0.45,
        cablePhase: 0.8,
        chargeGlow: 0.0,
        tremble: 0.0,
      },
      {
        phase: 0.45,
        wingFlap: 0.78,
        wingFlare: 0.65,
        jawBite: -0.7,
        haloSpin: 2.2,
        corePulse: 0.9,
        cablePhase: 2.5,
        chargeGlow: 0.85,
        tremble: 0.4,
      },
      {
        phase: 0.75,
        wingFlap: -0.75,
        wingFlare: 1.0,
        jawBite: 0.95,
        haloSpin: 4.1,
        corePulse: 1.0,
        cablePhase: 4.8,
        chargeGlow: 1.0,
        tremble: 0.15,
      },
    ];

    for (const pose of poses) {
      const f = renderLatticeFrame(pose);
      assert.equal(f.cols, LATTICE_COLS);
      assert.equal(f.rows, LATTICE_ROWS);
      assert.equal(f.lines.length, LATTICE_ROWS);
      assert.equal(f.paletteCodes.length, LATTICE_COLS * LATTICE_ROWS);

      for (let r = 0; r < LATTICE_ROWS; r++) {
        assert.equal(f.lines[r].length, LATTICE_COLS);
        for (let c = 0; c < LATTICE_COLS; c++) {
          const code = f.lines[r].charCodeAt(c);
          assert.ok(code >= 32 && code <= 126, `Non-ASCII char ${code} at (${r},${c})`);
        }
      }

      // Rich high-detail ASCII silhouette with chassis + halo/aura detail
      assert.ok(f.nonSpaceCount > 2400, `Expected rich silhouette (>2400 cells), got ${f.nonSpaceCount}`);
      assert.ok(f.chassisCellCount > 1600, `Expected dense boss chassis, got ${f.chassisCellCount}`);
      assert.ok(f.auraCellCount > 150, `Expected halo/aura presence, got ${f.auraCellCount}`);

      // Verify zero border cropping on outermost rows/columns
      assert.equal(f.lines[0].trim(), '', 'Top border row must be uncropped');
      assert.equal(f.lines[LATTICE_ROWS - 1].trim(), '', 'Bottom border row must be uncropped');
      for (let r = 0; r < LATTICE_ROWS; r++) {
        assert.equal(f.lines[r][0], ' ', `Left border cropped at row ${r}`);
        assert.equal(f.lines[r][LATTICE_COLS - 1], ' ', `Right border cropped at row ${r}`);
      }

      // Verify core & 3 live eye anchors inside the ocular socket
      assert.ok(f.core[0] > 0.42 && f.core[0] < 0.58);
      assert.ok(f.core[1] > 0.35 && f.core[1] < 0.65);
      assert.equal(f.eyes.length, 3);
      for (const [nx, ny, nr] of f.eyes) {
        assert.ok(nx > 0.38 && nx < 0.62);
        assert.ok(ny > 0.32 && ny < 0.68);
        assert.ok(nr > 0.01 && nr < 0.12);
      }
    }
  });

  it('bakes 48 pure 7-bit ASCII frames to public/assets/aistudio/lattice_overseer_48f.txt', () => {
    const txtPath = path.resolve(process.cwd(), 'public/assets/aistudio/lattice_overseer_48f.txt');
    assert.ok(fs.existsSync(txtPath), 'lattice_overseer_48f.txt must exist');
    const txt = fs.readFileSync(txtPath, 'utf8');
    const frameHeaders = txt.match(/^FRAME \d+$/gm) || [];
    assert.equal(frameHeaders.length, 48, `Expected 48 frames, found ${frameHeaders.length}`);
    assert.ok(txt.includes('FRAME 0') && txt.includes('FRAME 47'));
    assert.equal(/[^\x0A\x0D\x20-\x7E]/.test(txt), false, '48f .txt must be pure 7-bit ASCII');
  });

  it('bakes syntactically valid public/Lattice_Overseer.html preserving exact emojis, 6 attacks, lore, and vector-locked telegraphs', () => {
    const htmlPath = path.resolve(process.cwd(), 'public/Lattice_Overseer.html');
    assert.ok(fs.existsSync(htmlPath), 'Lattice_Overseer.html must exist');
    const html = fs.readFileSync(htmlPath, 'utf8');

    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length >= 2, 'Expected WPBossTime/Loading and main boss scripts');
    for (let i = 0; i < scripts.length; i++) {
      assert.doesNotThrow(
        () => new Function(scripts[i][1]),
        `Inline script #${i} must parse without syntax errors`,
      );
    }

    // Preserve exact original emoji projectile palette & fiery-gold filter
    assert.ok(
      html.includes("['🔶', '💠', '👁️', '🔺', '🟡', '⚡', '✨', '🔸', '🔻', '🔲']"),
      'Original monsterEmojis array must be preserved verbatim',
    );
    assert.ok(html.includes('hue-rotate(330deg) saturate(500%)'), 'Fiery-gold emoji filter must be preserved');

    // Preserve all 6 classic attacks & Studio command hooks
    for (const key of [
      "pat === 'grid_lock'",
      "pat === 'horizon_slash'",
      "pat === 'diagonal_cross'",
      "pat === 'prison_box'",
      "pat === 'laser_beam'",
      "pat === 'orbital_strike'",
      "msg.cmd === 'GRID_LOCK'",
      "msg.cmd === 'HORIZON_SLASH'",
      "msg.cmd === 'DIAGONAL_CROSS'",
      "msg.cmd === 'PRISON_BOX'",
      "msg.cmd === 'LASER_BEAM'",
      "msg.cmd === 'ORBITAL_STRIKE'",
    ]) {
      assert.ok(html.includes(key), `Missing attack hook: ${key}`);
    }

    assert.ok(html.includes('id="telegraph-canvas"'), 'Must render vector-locked canvas telegraphs');
    assert.ok(html.includes('drawTrackingAsciiEyes'), 'Must render 3 live player-tracking ASCII eyes');
    assert.ok(html.includes('data-ws-mimic-boss="true"'), 'Must keep Purgatory boss marker');
    assert.ok(html.includes("setAttribute('data-ws-mimic', 'true')"), 'Must keep Purgatory projectile marker');
    assert.ok(html.includes('Behold my cathedral of warm wax and stolen sun.'));
    assert.ok(html.includes('The comb breaketh'));
    assert.ok(html.includes('__bossArenaDebug'));
  });
});
