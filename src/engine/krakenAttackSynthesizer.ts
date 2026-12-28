import { mirrorRigOverlay } from './hydraRig';
import {
  renderRiggedKraken,
  type KrakenPartId,
  type KrakenRigJoints,
  type KrakenRigPose,
} from './krakenRig';
import type {
  AttackHitbox,
  AttackPhase,
  AttackPreset,
  RebuiltFrame,
} from './types';

export const KRAKEN_ATTACK_PRESETS: AttackPreset[] = [
  {
    id: 'kraken-tentacle-lash',
    name: 'Tentacle Whip Combo',
    shortLabel: 'Tentacle Lash',
    description:
      'Coils both outer tentacles tightly inward, then snaps them outward in alternating supersonic abyssal whip cracks.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'kraken-barbed-sweep',
    name: 'Barbed Tide Sweep',
    shortLabel: 'Barbed Sweep',
    description:
      'Rears its bulbous mantle high, spreads all four arms wide, and rakes a razor tide crescent across the trench.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'kraken-ink-spew',
    name: 'Abyssal Ink Spew',
    shortLabel: 'Ink Spew',
    description:
      'Compresses the mantle dome like a pressurized siphon, then blasts a fan of blinding abyssal ink bolts from the central beak.',
    frameCount: 12,
    recommendedFps: 13,
  },
  {
    id: 'kraken-maelstrom',
    name: 'Maelstrom & Tidal Pillars',
    shortLabel: 'Maelstrom',
    description:
      'Churns the wave ring into a roaring whirlpool while slamming both inner arms down to erupt surging tidal pillars.',
    frameCount: 12,
    recommendedFps: 15,
  },
];

export const DEFAULT_KRAKEN_ATTACK_ID = 'kraken-tentacle-lash';

interface KrakenAttackKeyframe {
  sourceIdx: number;
  pose: KrakenRigPose;
  flashBoost: number;
  phase: AttackPhase;
  hitbox: AttackHitbox | null;
  durationScale: number;
  vfxProgress: number;
  limbTrailParts?: KrakenPartId[];
}

const KRAKEN_ATTACK_KEYFRAMES: Record<string, KrakenAttackKeyframe[]> = {
  'kraken-tentacle-lash': [
    // Wind-up: coil both outer tentacles tightly back toward the mantle
    {
      sourceIdx: 2,
      pose: {
        mawDx: 0, mawDy: 1, mawAngle: -2, mantleAngle: -4,
        tentL1Angle: 16, tentL1TipBend: 18, tentL1Dx: 3,
        tentL2Angle: 8, tentL2TipBend: 8,
        tentR1Angle: -16, tentR1TipBend: -18, tentR1Dx: -3,
        tentR2Angle: -8, tentR2TipBend: -8,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.1,
    },
    {
      sourceIdx: 6,
      pose: {
        mawDx: -2, mawDy: 2, mawAngle: -4, mantleAngle: -8, mantleScaleY: 0.94,
        tentL1Angle: 30, tentL1TipBend: 32, tentL1Dx: 6, tentL1Dy: -2,
        tentL2Angle: 14, tentL2TipBend: 14,
        tentR1Angle: -30, tentR1TipBend: -32, tentR1Dx: -6, tentR1Dy: -2,
        tentR2Angle: -14, tentR2TipBend: -14,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.2,
    },
    {
      sourceIdx: 11,
      pose: {
        mawDx: -3, mawDy: 2, mawAngle: -6, mantleAngle: -10, mantleScaleX: 1.06, mantleScaleY: 0.92,
        tentL1Angle: 38, tentL1TipBend: 40, tentL1Dx: 8, tentL1Dy: -3,
        tentL2Angle: 18, tentL2TipBend: 18,
        tentR1Angle: -38, tentR1TipBend: -40, tentR1Dx: -8, tentR1Dy: -3,
        tentR2Angle: -18, tentR2TipBend: -18,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    // Active Whip 1: Right outer arm cracks far outward-right while Left arm prepares
    {
      sourceIdx: 16,
      pose: {
        mawDx: 3, mawDy: -1, mawAngle: 5, mantleAngle: 6,
        tentL1Angle: 20, tentL1TipBend: 24,
        tentL2Angle: -10, tentL2TipBend: -10,
        tentR1Angle: 18, tentR1TipBend: 30, tentR1Dx: 9, tentR1Dy: 2, tentR1Scale: 1.12,
        tentR2Angle: 16, tentR2TipBend: 18,
        waveScaleX: 1.06,
      },
      flashBoost: 0.22, phase: 'active',
      hitbox: { x: 0.56, y: 0.22, w: 0.40, h: 0.56 },
      durationScale: 0.85, vfxProgress: 0.48,
      limbTrailParts: ['tentacleR1', 'tentacleR2'],
    },
    // Active Whip 2 (Peak Hitstop): Both outer tentacles fully extended in twin sonic whip crack!
    {
      sourceIdx: 22,
      pose: {
        mawDx: 1, mawDy: -2, mawAngle: 2, mantleAngle: 4, mantleScaleY: 1.07,
        tentL1Angle: -28, tentL1TipBend: -36, tentL1Dx: -10, tentL1Dy: 1, tentL1Scale: 1.14,
        tentL2Angle: -18, tentL2TipBend: -20,
        tentR1Angle: 28, tentR1TipBend: 36, tentR1Dx: 10, tentR1Dy: 1, tentR1Scale: 1.14,
        tentR2Angle: 18, tentR2TipBend: 20,
        waveScaleX: 1.12,
      },
      flashBoost: 0.3, phase: 'active',
      hitbox: { x: 0.04, y: 0.20, w: 0.92, h: 0.58 },
      durationScale: 1.65, vfxProgress: 0.72,
      limbTrailParts: ['tentacleL1', 'tentacleR1', 'tentacleL2', 'tentacleR2'],
    },
    // Active Follow-through
    {
      sourceIdx: 27,
      pose: {
        mawDx: 0, mawDy: -1, mawAngle: -3, mantleAngle: -4,
        tentL1Angle: -22, tentL1TipBend: -22, tentL1Dx: -7, tentL1Scale: 1.08,
        tentL2Angle: -12,
        tentR1Angle: 18, tentR1TipBend: 18, tentR1Dx: 6, tentR1Scale: 1.06,
        tentR2Angle: 10,
        waveScaleX: 1.06,
      },
      flashBoost: 0.16, phase: 'active',
      hitbox: { x: 0.06, y: 0.24, w: 0.88, h: 0.52 },
      durationScale: 1.05, vfxProgress: 0.88,
      limbTrailParts: ['tentacleL1', 'tentacleR1'],
    },
    {
      sourceIdx: 31,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: -1, mantleAngle: -2,
        tentL1Angle: -10, tentL1TipBend: -10,
        tentL2Angle: -6,
        tentR1Angle: 10, tentR1TipBend: 10,
        tentR2Angle: 5,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.12, y: 0.28, w: 0.76, h: 0.44 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    // Recovery
    {
      sourceIdx: 35,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -4, tentL2Angle: -2, tentR1Angle: 4, tentR2Angle: 2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -2, tentL2Angle: 0, tentR1Angle: 2, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 45,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'kraken-barbed-sweep': [
    // Wind-up: lean far left, raise all four tentacles up-left ready to rake horizontally
    {
      sourceIdx: 4,
      pose: {
        mawDx: -4, mawDy: -2, mawAngle: -6, mantleAngle: -8,
        tentL1Angle: 18, tentL1TipBend: 14, tentL2Angle: 16,
        tentR1Angle: -24, tentR1TipBend: -20, tentR2Angle: -16,
      },
      flashBoost: 0.04, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.12,
    },
    {
      sourceIdx: 9,
      pose: {
        mawDx: -8, mawDy: -4, mawAngle: -11, mantleAngle: -14, mantleScaleY: 1.06,
        tentL1Angle: 28, tentL1TipBend: 22, tentL1Dx: -4,
        tentL2Angle: 24, tentL2TipBend: 16,
        tentR1Angle: -38, tentR1TipBend: -32, tentR1Dx: -8, tentR1Dy: -4,
        tentR2Angle: -26, tentR2TipBend: -20,
      },
      flashBoost: 0.12, phase: 'windup', hitbox: null, durationScale: 1.25, vfxProgress: 0.24,
    },
    // Active Sweep across right!
    {
      sourceIdx: 15,
      pose: {
        mawDx: 2, mawDy: -1, mawAngle: 6, mantleAngle: 8,
        tentL1Angle: -18, tentL1TipBend: -20, tentL1Dx: 4,
        tentL2Angle: -14, tentL2TipBend: -14,
        tentR1Angle: 14, tentR1TipBend: 26, tentR1Dx: 8, tentR1Scale: 1.12,
        tentR2Angle: 18, tentR2TipBend: 22, tentR2Scale: 1.1,
        waveDx: 4, waveScaleX: 1.08,
      },
      flashBoost: 0.22, phase: 'active',
      hitbox: { x: 0.42, y: 0.24, w: 0.54, h: 0.56 },
      durationScale: 0.9, vfxProgress: 0.46,
      limbTrailParts: ['tentacleR1', 'tentacleR2', 'tentacleL1'],
    },
    {
      sourceIdx: 21,
      pose: {
        mawDx: 9, mawDy: 1, mawAngle: 12, mantleAngle: 14,
        tentL1Angle: -28, tentL1TipBend: -28, tentL1Dx: 7,
        tentL2Angle: -24, tentL2TipBend: -20,
        tentR1Angle: 32, tentR1TipBend: 38, tentR1Dx: 12, tentR1Dy: 3, tentR1Scale: 1.16,
        tentR2Angle: 28, tentR2TipBend: 30, tentR2Dx: 7, tentR2Scale: 1.12,
        waveDx: 8, waveScaleX: 1.14,
      },
      flashBoost: 0.3, phase: 'active',
      hitbox: { x: 0.36, y: 0.26, w: 0.60, h: 0.58 },
      durationScale: 1.6, vfxProgress: 0.72,
      limbTrailParts: ['tentacleR1', 'tentacleR2', 'tentacleL1', 'tentacleL2'],
    },
    {
      sourceIdx: 26,
      pose: {
        mawDx: 7, mawDy: 1, mawAngle: 8, mantleAngle: 9,
        tentL1Angle: -18, tentL1TipBend: -14,
        tentL2Angle: -14,
        tentR1Angle: 24, tentR1TipBend: 24, tentR1Dx: 8, tentR1Scale: 1.08,
        tentR2Angle: 18, tentR2TipBend: 18,
        waveDx: 5, waveScaleX: 1.08,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.44, y: 0.30, w: 0.50, h: 0.50 },
      durationScale: 1.05, vfxProgress: 0.88,
      limbTrailParts: ['tentacleR1', 'tentacleR2'],
    },
    {
      sourceIdx: 30,
      pose: {
        mawDx: 4, mawDy: 0, mawAngle: 4, mantleAngle: 5,
        tentL1Angle: -8, tentL2Angle: -6,
        tentR1Angle: 12, tentR1TipBend: 10, tentR2Angle: 8,
        waveDx: 2,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.50, y: 0.34, w: 0.42, h: 0.42 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    // Recovery
    {
      sourceIdx: 34,
      pose: {
        mawDx: 2, mawDy: 0, mawAngle: 2, mantleAngle: 2,
        tentL1Angle: -3, tentL2Angle: -2, tentR1Angle: 5, tentR2Angle: 3,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: {
        mawDx: 1, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 2, tentR2Angle: 1,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'kraken-ink-spew': [
    // Wind-up Inhale: inflate mantle dome wide, tuck tentacles inward around the beak
    {
      sourceIdx: 3,
      pose: {
        mawDx: 0, mawDy: -2, mawAngle: 0, mantleAngle: 0, mantleScaleX: 1.1, mantleScaleY: 1.08,
        tentL1Angle: 14, tentL1TipBend: 12, tentL2Angle: 10,
        tentR1Angle: -14, tentR1TipBend: -12, tentR2Angle: -10,
      },
      flashBoost: 0.06, phase: 'windup', hitbox: null, durationScale: 1.05, vfxProgress: 0.14,
    },
    {
      sourceIdx: 8,
      pose: {
        mawDx: 0, mawDy: -4, mawAngle: 0, mantleAngle: 0, mantleScaleX: 1.18, mantleScaleY: 1.14,
        tentL1Angle: 24, tentL1TipBend: 20, tentL1Dx: 4,
        tentL2Angle: 16, tentL2TipBend: 14,
        tentR1Angle: -24, tentR1TipBend: -20, tentR1Dx: -4,
        tentR2Angle: -16, tentR2TipBend: -14,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.26,
    },
    // Active Siphon Blast: compress mantle sharply downward while flaring tentacles open!
    {
      sourceIdx: 14,
      pose: {
        mawDx: 0, mawDy: 3, mawAngle: 0, mantleAngle: 0, mantleDy: 3, mantleScaleX: 0.9, mantleScaleY: 0.86,
        tentL1Angle: -20, tentL1TipBend: -18, tentL1Dx: -6,
        tentL2Angle: -22, tentL2TipBend: -16,
        tentR1Angle: 20, tentR1TipBend: 18, tentR1Dx: 6,
        tentR2Angle: 22, tentR2TipBend: 16,
        waveScaleX: 1.1,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.16, y: 0.42, w: 0.68, h: 0.54 },
      durationScale: 1.0, vfxProgress: 0.46,
      limbTrailParts: ['mantle', 'tentacleL1', 'tentacleR1'],
    },
    {
      sourceIdx: 20,
      pose: {
        mawDx: 0, mawDy: 4, mawAngle: 0, mantleAngle: 0, mantleDy: 4, mantleScaleX: 0.88, mantleScaleY: 0.84,
        tentL1Angle: -28, tentL1TipBend: -24, tentL1Dx: -9,
        tentL2Angle: -28, tentL2TipBend: -20,
        tentR1Angle: 28, tentR1TipBend: 24, tentR1Dx: 9,
        tentR2Angle: 28, tentR2TipBend: 20,
        waveScaleX: 1.14,
      },
      flashBoost: 0.28, phase: 'active',
      hitbox: { x: 0.10, y: 0.44, w: 0.80, h: 0.54 },
      durationScale: 1.5, vfxProgress: 0.68,
      limbTrailParts: ['tentacleL1', 'tentacleR1', 'tentacleL2', 'tentacleR2'],
    },
    {
      sourceIdx: 25,
      pose: {
        mawDx: 0, mawDy: 2, mawAngle: 0, mantleAngle: 0, mantleDy: 2, mantleScaleX: 0.94, mantleScaleY: 0.92,
        tentL1Angle: -20, tentL1TipBend: -16, tentL1Dx: -5,
        tentL2Angle: -18,
        tentR1Angle: 20, tentR1TipBend: 16, tentR1Dx: 5,
        tentR2Angle: 18,
        waveScaleX: 1.08,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.12, y: 0.48, w: 0.76, h: 0.48 },
      durationScale: 1.1, vfxProgress: 0.84,
    },
    {
      sourceIdx: 29,
      pose: {
        mawDx: 0, mawDy: 1, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -10, tentL2Angle: -10,
        tentR1Angle: 10, tentR2Angle: 10,
      },
      flashBoost: 0.1, phase: 'active',
      hitbox: { x: 0.18, y: 0.52, w: 0.64, h: 0.42 },
      durationScale: 0.95, vfxProgress: 0.96,
    },
    // Recovery
    {
      sourceIdx: 34,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -4, tentL2Angle: -4, tentR1Angle: 4, tentR2Angle: 4,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -2, tentL2Angle: -1, tentR1Angle: 2, tentR2Angle: 1,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'kraken-maelstrom': [
    // Wind-up Rise: Kraken rises high out of the vortex, lifting all 4 tentacles skyward
    {
      sourceIdx: 4,
      pose: {
        mawDx: 0, mawDy: -4, mawAngle: 0, mantleAngle: 0, mantleDy: -2,
        tentL1Angle: 22, tentL1TipBend: 18, tentL1Dy: -4,
        tentL2Angle: 18, tentL2Dy: -3,
        tentR1Angle: -22, tentR1TipBend: -18, tentR1Dy: -4,
        tentR2Angle: -18, tentR2Dy: -3,
        waveScaleX: 0.94,
      },
      flashBoost: 0.06, phase: 'windup', hitbox: null, durationScale: 1.05, vfxProgress: 0.14,
    },
    {
      sourceIdx: 11,
      pose: {
        mawDx: 0, mawDy: -8, mawAngle: 0, mantleAngle: 0, mantleDy: -3, mantleScaleY: 1.08,
        tentL1Angle: 36, tentL1TipBend: 30, tentL1Dy: -7,
        tentL2Angle: 28, tentL2TipBend: 22, tentL2Dy: -6,
        tentR1Angle: -36, tentR1TipBend: -30, tentR1Dy: -7,
        tentR2Angle: -28, tentR2TipBend: -22, tentR2Dy: -6,
        waveScaleX: 0.88,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.26,
    },
    // Active Slam & Vortex Eruption: crash down into the whirlpool, erupting twin tidal pillars!
    {
      sourceIdx: 18,
      pose: {
        mawDx: 0, mawDy: 3, mawAngle: 0, mantleAngle: 0, mantleScaleX: 1.08, mantleScaleY: 0.94,
        tentL1Angle: -26, tentL1TipBend: -22, tentL1Dx: -6, tentL1Dy: 4,
        tentL2Angle: -16, tentL2Dy: 4,
        tentR1Angle: 26, tentR1TipBend: 22, tentR1Dx: 6, tentR1Dy: 4,
        tentR2Angle: 16, tentR2Dy: 4,
        waveDy: 2, waveScaleX: 1.16,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.06, y: 0.42, w: 0.88, h: 0.54 },
      durationScale: 0.9, vfxProgress: 0.5,
      limbTrailParts: ['tentacleL1', 'tentacleR1', 'tentacleL2', 'tentacleR2'],
    },
    {
      sourceIdx: 24,
      pose: {
        mawDx: 0, mawDy: 5, mawAngle: 0, mantleAngle: 0, mantleScaleX: 1.12, mantleScaleY: 0.9,
        tentL1Angle: -34, tentL1TipBend: -30, tentL1Dx: -9, tentL1Dy: 5, tentL1Scale: 1.1,
        tentL2Angle: -22, tentL2Dy: 5,
        tentR1Angle: 34, tentR1TipBend: 30, tentR1Dx: 9, tentR1Dy: 5, tentR1Scale: 1.1,
        tentR2Angle: 22, tentR2Dy: 5,
        waveDy: 3, waveScaleX: 1.22,
      },
      flashBoost: 0.32, phase: 'active',
      hitbox: { x: 0.04, y: 0.14, w: 0.92, h: 0.82 },
      durationScale: 1.65, vfxProgress: 0.74,
      limbTrailParts: ['tentacleL1', 'tentacleR1', 'waveBase'],
    },
    {
      sourceIdx: 29,
      pose: {
        mawDx: 0, mawDy: 3, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -22, tentL1TipBend: -18, tentL1Dx: -5,
        tentL2Angle: -12,
        tentR1Angle: 22, tentR1TipBend: 18, tentR1Dx: 5,
        tentR2Angle: 12,
        waveScaleX: 1.14,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.04, y: 0.18, w: 0.92, h: 0.78 },
      durationScale: 1.1, vfxProgress: 0.9,
    },
    {
      sourceIdx: 33,
      pose: {
        mawDx: 0, mawDy: 1, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -10, tentL2Angle: -6,
        tentR1Angle: 10, tentR2Angle: 6,
        waveScaleX: 1.06,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.08, y: 0.24, w: 0.84, h: 0.70 },
      durationScale: 0.95, vfxProgress: 1.0,
    },
    // Recovery
    {
      sourceIdx: 36,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -4, tentL2Angle: -2, tentR1Angle: 4, tentR2Angle: 2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: -2, tentL2Angle: 0, tentR1Angle: 2, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        mawDx: 0, mawDy: 0, mawAngle: 0, mantleAngle: 0,
        tentL1Angle: 0, tentL2Angle: 0, tentR1Angle: 0, tentR2Angle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function setVfxCell(
  chars: string[],
  shades: Float32Array,
  vfxMask: Uint8Array,
  rows: number,
  cols: number,
  r: number,
  c: number,
  glyph: string,
  shade: number
) {
  const ri = Math.round(r);
  const ci = Math.round(c);
  if (ri < 0 || ri >= rows || ci < 0 || ci >= cols) return;
  const idx = ri * cols + ci;
  chars[idx] = glyph;
  shades[idx] = clamp01(shade);
  vfxMask[idx] = 1;
}

const MIRROR_GLYPH_MAP: Record<string, string> = {
  '╱': '╲',
  '╲': '╱',
  '»': '«',
  '«': '»',
  ')': '(',
  '(': ')',
};

function paintKrakenVfxCanonical(
  attackId: string,
  kf: KrakenAttackKeyframe,
  joints: KrakenRigJoints,
  chars: string[],
  shades: Float32Array,
  vfxMask: Uint8Array,
  rows: number,
  cols: number
) {
  const p = kf.vfxProgress;
  if (p <= 0) return;

  const tL1x = joints.tentL1Tip.x * cols;
  const tL1y = joints.tentL1Tip.y * rows;
  const tR1x = joints.tentR1Tip.x * cols;
  const tR1y = joints.tentR1Tip.y * rows;
  const mawX = joints.maw.x * cols;
  const mawY = joints.maw.y * rows;
  const waveX = joints.waveCenter.x * cols;
  const waveY = joints.waveCenter.y * rows;

  if (attackId === 'kraken-tentacle-lash') {
    if (kf.phase === 'windup') {
      for (const tip of [{ x: tL1x, y: tL1y }, { x: tR1x, y: tR1y }]) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + p * 6;
          const rad = 10 - p * 12;
          setVfxCell(chars, shades, vfxMask, rows, cols, tip.y + Math.sin(a) * rad * 0.5, tip.x + Math.cos(a) * rad, i % 2 === 0 ? '≈' : '·', 0.85);
        }
      }
      return;
    }

    const snapT = clamp01((p - 0.35) / 0.65);
    const tips = [
      { x: tL1x - 4, y: tL1y, dir: -1 },
      { x: tR1x + 4, y: tR1y, dir: 1 },
    ];
    for (const tip of tips) {
      for (let layer = 0; layer < 2; layer++) {
        const rx = 8 + layer * 4 + snapT * 6;
        const ry = 9 + layer * 2.5;
        for (let s = 0; s <= 26; s++) {
          const t = s / 26;
          const a = -1.25 + t * 2.5;
          const c = tip.x + tip.dir * Math.cos(a) * rx;
          const r = tip.y + Math.sin(a) * ry;
          const glyph = layer === 0 ? (tip.dir > 0 ? '»' : '«') : '~';
          setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, 0.96 - layer * 0.22);
          if (layer === 0 && s % 4 === 0) {
            setVfxCell(chars, shades, vfxMask, rows, cols, r, c + tip.dir, '✦', 0.98);
          }
        }
      }
    }
    return;
  }

  if (attackId === 'kraken-barbed-sweep') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 5;
        setVfxCell(chars, shades, vfxMask, rows, cols, tR1y + Math.sin(a) * 5, tR1x + Math.cos(a) * 9, '✦', 0.84);
      }
      return;
    }

    const sweepT = clamp01((p - 0.35) / 0.65);
    const arcX = tR1x - 4 + sweepT * 6;
    const arcY = mawY + 2;
    for (let layer = 0; layer < 3; layer++) {
      const rx = 11 + layer * 4 + sweepT * 6;
      const ry = 14 + layer * 3;
      const glyph = layer === 0 ? '»' : layer === 1 ? '╱' : '≈';
      for (let s = 0; s <= 38; s++) {
        const t = s / 38;
        const a = -1.3 + t * 2.6;
        const c = arcX + Math.cos(a) * rx;
        const r = arcY + Math.sin(a) * ry;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, 0.96 - layer * 0.2);
      }
    }
    return;
  }

  if (attackId === 'kraken-ink-spew') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 5;
        setVfxCell(chars, shades, vfxMask, rows, cols, mawY + 4 + Math.sin(a) * 4, mawX + Math.cos(a) * 8, '○', 0.88);
      }
      return;
    }

    const jetT = clamp01((p - 0.35) / 0.65);
    const rays = [-0.95, -0.45, 0, 0.45, 0.95];
    const lenSteps = Math.round(12 + jetT * 18);
    for (const angOff of rays) {
      const dx = Math.sin(angOff) * 1.55;
      const dy = Math.cos(angOff) * 0.95;
      for (let s = 1; s <= lenSteps; s++) {
        const frac = s / lenSteps;
        const cx = mawX + dx * s * 1.2;
        const cy = mawY + 5 + dy * s * 0.95;
        const wobble = Math.sin(s * 0.9 + p * 12) * 1.1;
        const glyph = frac < 0.35 ? '▓' : frac < 0.72 ? '≈' : '✦';
        setVfxCell(chars, shades, vfxMask, rows, cols, cy, cx + wobble, glyph, 0.98 - frac * 0.3);
      }
    }
    return;
  }

  if (attackId === 'kraken-maelstrom') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + p * 6;
        setVfxCell(chars, shades, vfxMask, rows, cols, waveY + Math.sin(a) * 4, waveX + Math.cos(a) * 28, '≈', 0.84);
      }
      return;
    }

    const slamT = clamp01((p - 0.42) / 0.58);
    const pillarOffsets = [-38, -20, 20, 38];
    const pillarHeight = Math.round(18 + slamT * 34);
    for (let pi = 0; pi < pillarOffsets.length; pi++) {
      const baseC = waveX + pillarOffsets[pi];
      for (let h = 0; h < pillarHeight; h++) {
        const frac = h / Math.max(1, pillarHeight);
        const r = waveY - h;
        const sway = Math.sin(h * 0.45 + p * 10 + pi) * 1.5;
        const glyph = frac < 0.25 ? '▓' : frac < 0.7 ? '║' : '✦';
        setVfxCell(chars, shades, vfxMask, rows, cols, r, baseC + sway, glyph, 0.96 - frac * 0.25);
        setVfxCell(chars, shades, vfxMask, rows, cols, r, baseC + sway + 1, '≈', 0.82 - frac * 0.25);
      }
    }
  }
}

/**
 * Synthesizes 12-frame articulated Kraken attacks with uniform expanded grid (`cols+46`, `rows+20`).
 */
export function synthesizeKrakenAttackFrames(
  allRebuiltFrames: RebuiltFrame[],
  attackId: string,
  flipX: boolean
): RebuiltFrame[] {
  const keyframes =
    KRAKEN_ATTACK_KEYFRAMES[attackId] ?? KRAKEN_ATTACK_KEYFRAMES[DEFAULT_KRAKEN_ATTACK_ID];
  if (allRebuiltFrames.length === 0) return [];

  const baseRows = allRebuiltFrames[0].rows;
  const baseCols = allRebuiltFrames[0].cols;

  const marginLeft = 23;
  const marginRight = 23;
  const marginTop = 12;
  const marginBottom = 8;
  const outCols = baseCols + marginLeft + marginRight;
  const outRows = baseRows + marginTop + marginBottom;

  return keyframes.map((kf, slotIdx) => {
    const safeSrcIdx = Math.min(allRebuiltFrames.length - 1, Math.max(0, kf.sourceIdx));
    const src = allRebuiltFrames[safeSrcIdx];
    const prevKf = slotIdx > 0 ? keyframes[slotIdx - 1] : null;

    const { chars, shades, joints, overlay } = renderRiggedKraken({
      src,
      pose: kf.pose,
      prevPose: prevKf?.pose ?? null,
      limbTrailParts: kf.limbTrailParts,
      flashBoost: kf.flashBoost,
      marginLeft,
      marginTop,
      outRows,
      outCols,
      flipX,
    });

    const vfxMask = new Uint8Array(outRows * outCols);

    paintKrakenVfxCanonical(
      attackId,
      kf,
      joints,
      chars,
      shades,
      vfxMask,
      outRows,
      outCols
    );

    const finalShades = flipX ? new Float32Array(outRows * outCols) : shades;
    const finalVfxMask = flipX ? new Uint8Array(outRows * outCols) : vfxMask;
    const lines = new Array<string>(outRows);
    let activeCells = 0;

    for (let r = 0; r < outRows; r++) {
      let rowStr = '';
      const rowOffset = r * outCols;
      for (let c = 0; c < outCols; c++) {
        const srcCol = flipX ? outCols - 1 - c : c;
        const srcIdx = rowOffset + srcCol;
        const dstIdx = rowOffset + c;
        let ch = chars[srcIdx];
        const isVfx = vfxMask[srcIdx] === 1;
        if (flipX && isVfx && MIRROR_GLYPH_MAP[ch]) {
          ch = MIRROR_GLYPH_MAP[ch];
        }
        rowStr += ch;
        const s = shades[srcIdx];
        if (flipX) {
          finalShades[dstIdx] = s;
          finalVfxMask[dstIdx] = vfxMask[srcIdx];
        }
        if (s > 0) activeCells++;
      }
      lines[r] = rowStr;
    }

    const hitbox: AttackHitbox | null = kf.hitbox
      ? flipX
        ? {
            x: Number((1 - kf.hitbox.x - kf.hitbox.w).toFixed(3)),
            y: kf.hitbox.y,
            w: kf.hitbox.w,
            h: kf.hitbox.h,
          }
        : kf.hitbox
      : null;

    const finalOverlay = flipX ? mirrorRigOverlay(overlay) : overlay;

    return {
      id: safeSrcIdx,
      rows: outRows,
      cols: outCols,
      lines,
      shades: finalShades,
      vfxMask: finalVfxMask,
      phase: kf.phase,
      hitbox,
      durationScale: kf.durationScale,
      rigOverlay: finalOverlay,
      activeCells,
    };
  });
}
