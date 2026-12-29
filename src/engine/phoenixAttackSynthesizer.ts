import { mirrorRigOverlay } from './hydraRig';
import {
  renderRiggedPhoenix,
  type PhoenixPartId,
  type PhoenixRigJoints,
  type PhoenixRigPose,
} from './phoenixRig';
import type {
  AttackHitbox,
  AttackPhase,
  AttackPreset,
  RebuiltFrame,
} from './types';

export const PHOENIX_ATTACK_PRESETS: AttackPreset[] = [
  {
    id: 'phoenix-flamethrower',
    name: 'Solar Flamethrower Torrent',
    shortLabel: 'Flamethrower',
    description:
      'Draws both pinions back and inhales a white-hot ember core, then sweeps a sustained flamethrower torrent straight from its beak.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'phoenix-revive-supernova',
    name: 'Ash Collapse & Revive Supernova',
    shortLabel: 'Revive Supernova',
    description:
      'Folds inward into a smoldering ash core before erupting outward in a blinding fiery supernova rebirth explosion.',
    frameCount: 12,
    recommendedFps: 13,
  },
  {
    id: 'phoenix-wing-firewall',
    name: 'Blazing Wing Firewall',
    shortLabel: 'Wing Blaze',
    description:
      'Spreads both burning wings to full solar span and slams twin flaming shockwaves across the arena.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'phoenix-solar-dive',
    name: 'Ember Talon Cleave',
    shortLabel: 'Talon Cleave',
    description:
      'Coils tight over the locked target with burning pinions cocked back, then unleashes an instant curved 3-talon fire cleave.',
    frameCount: 12,
    recommendedFps: 14,
  },
];

export const DEFAULT_PHOENIX_ATTACK_ID = 'phoenix-flamethrower';

interface PhoenixAttackKeyframe {
  sourceIdx: number;
  pose: PhoenixRigPose;
  flashBoost: number;
  phase: AttackPhase;
  hitbox: AttackHitbox | null;
  durationScale: number;
  vfxProgress: number;
  limbTrailParts?: PhoenixPartId[];
}

const PHOENIX_ATTACK_KEYFRAMES: Record<string, PhoenixAttackKeyframe[]> = {
  'phoenix-flamethrower': [
    // Wind-up inhale: pull head back, raise wings high
    {
      sourceIdx: 2,
      pose: {
        torsoDx: -2, torsoDy: -2, torsoAngle: -5,
        headAngle: -16, headDx: -2, headDy: -1,
        wingLAngle: 18, wingLTipBend: 14,
        wingRAngle: -18, wingRTipBend: -14,
        tailAngle: 8, talonsAngle: -6,
      },
      flashBoost: 0.06, phase: 'windup', hitbox: null, durationScale: 1.05, vfxProgress: 0.14,
    },
    {
      sourceIdx: 8,
      pose: {
        torsoDx: -4, torsoDy: -4, torsoAngle: -10,
        headAngle: -26, headDx: -4, headDy: -2,
        wingLAngle: 30, wingLTipBend: 22, wingLDy: -2,
        wingRAngle: -30, wingRTipBend: -22, wingRDy: -2,
        tailAngle: 14, tailTipBend: 10, talonsAngle: -12,
      },
      flashBoost: 0.16, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    // Active Flamethrower jet: thrust neck forward and sweep burning cone!
    {
      sourceIdx: 14,
      pose: {
        torsoDx: 3, torsoDy: 1, torsoAngle: 8,
        headAngle: 20, headDx: 4, headDy: 2,
        wingLAngle: -14, wingLTipBend: -12, wingLScale: 1.06,
        wingRAngle: 14, wingRTipBend: 12, wingRScale: 1.06,
        tailAngle: -12, talonsAngle: 8,
      },
      flashBoost: 0.26, phase: 'active',
      hitbox: { x: 0.42, y: 0.14, w: 0.54, h: 0.48 },
      durationScale: 1.05, vfxProgress: 0.48,
      limbTrailParts: ['head', 'wingL', 'wingR'],
    },
    {
      sourceIdx: 20,
      pose: {
        torsoDx: 6, torsoDy: 2, torsoAngle: 12,
        headAngle: 28, headDx: 6, headDy: 3,
        wingLAngle: -24, wingLTipBend: -20, wingLScale: 1.1,
        wingRAngle: 24, wingRTipBend: 20, wingRScale: 1.1,
        tailAngle: -18, tailTipBend: -14, talonsAngle: 12,
      },
      flashBoost: 0.34, phase: 'active',
      hitbox: { x: 0.40, y: 0.12, w: 0.56, h: 0.56 },
      durationScale: 1.65, vfxProgress: 0.72,
      limbTrailParts: ['head', 'wingL', 'wingR', 'tailPlumes'],
    },
    {
      sourceIdx: 25,
      pose: {
        torsoDx: 5, torsoDy: 2, torsoAngle: 10,
        headAngle: 22, headDx: 5, headDy: 2,
        wingLAngle: -18, wingLTipBend: -14, wingLScale: 1.08,
        wingRAngle: 18, wingRTipBend: 14, wingRScale: 1.08,
        tailAngle: -14, talonsAngle: 8,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.42, y: 0.16, w: 0.54, h: 0.50 },
      durationScale: 1.15, vfxProgress: 0.88,
    },
    {
      sourceIdx: 30,
      pose: {
        torsoDx: 2, torsoDy: 1, torsoAngle: 5,
        headAngle: 10, headDx: 2,
        wingLAngle: -8, wingRAngle: 8,
        tailAngle: -6, talonsAngle: 4,
      },
      flashBoost: 0.12, phase: 'active',
      hitbox: { x: 0.46, y: 0.20, w: 0.48, h: 0.42 },
      durationScale: 1.0, vfxProgress: 0.98,
    },
    // Recovery
    {
      sourceIdx: 34,
      pose: { torsoDx: 1, torsoDy: 0, torsoAngle: 2, headAngle: 4, wingLAngle: -4, wingRAngle: 4, tailAngle: -2, talonsAngle: 0 },
      flashBoost: 0.04, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 2, wingLAngle: -2, wingRAngle: 2, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'phoenix-revive-supernova': [
    // Wind-up Ash Collapse: wings fold tightly inward and body shrinks into an ember egg!
    {
      sourceIdx: 4,
      pose: {
        torsoDx: 0, torsoDy: 3, torsoAngle: 0, torsoScale: 0.84,
        headAngle: 22, headDy: 4,
        wingLAngle: -34, wingLTipBend: -28, wingLDx: 8, wingLScale: 0.82,
        wingRAngle: 34, wingRTipBend: 28, wingRDx: -8, wingRScale: 0.82,
        tailAngle: -16, tailScale: 0.8, talonsAngle: 12,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.16,
    },
    {
      sourceIdx: 10,
      pose: {
        torsoDx: 0, torsoDy: 6, torsoAngle: 0, torsoScale: 0.64,
        headAngle: 34, headDy: 6,
        wingLAngle: -48, wingLTipBend: -42, wingLDx: 14, wingLScale: 0.7,
        wingRAngle: 48, wingRTipBend: 42, wingRDx: -14, wingRScale: 0.7,
        tailAngle: -24, tailScale: 0.66, talonsAngle: 18,
      },
      flashBoost: 0.2, phase: 'windup', hitbox: null, durationScale: 1.45, vfxProgress: 0.3,
    },
    // Active Supernova Rebirth Burst: explodes outward to 1.18x glory!
    {
      sourceIdx: 17,
      pose: {
        torsoDx: 0, torsoDy: -4, torsoAngle: 0, torsoScale: 1.14,
        headAngle: -18, headDy: -3,
        wingLAngle: 28, wingLTipBend: 24, wingLDx: -8, wingLScale: 1.16,
        wingRAngle: -28, wingRTipBend: -24, wingRDx: 8, wingRScale: 1.16,
        tailAngle: 18, tailTipBend: 16, tailScale: 1.14, talonsAngle: -16,
      },
      flashBoost: 0.42, phase: 'active',
      hitbox: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
      durationScale: 1.0, vfxProgress: 0.54,
      limbTrailParts: ['wingL', 'wingR', 'tailPlumes', 'head'],
    },
    {
      sourceIdx: 22,
      pose: {
        torsoDx: 0, torsoDy: -6, torsoAngle: 0, torsoScale: 1.2,
        headAngle: -24, headDy: -4,
        wingLAngle: 36, wingLTipBend: 30, wingLDx: -11, wingLScale: 1.22,
        wingRAngle: -36, wingRTipBend: -30, wingRDx: 11, wingRScale: 1.22,
        tailAngle: 24, tailTipBend: 22, tailScale: 1.18, talonsAngle: -20,
      },
      flashBoost: 0.52, phase: 'active',
      hitbox: { x: 0.03, y: 0.04, w: 0.94, h: 0.92 },
      durationScale: 1.75, vfxProgress: 0.78,
      limbTrailParts: ['wingL', 'wingR', 'tailPlumes', 'head', 'talons'],
    },
    {
      sourceIdx: 27,
      pose: {
        torsoDx: 0, torsoDy: -4, torsoAngle: 0, torsoScale: 1.12,
        headAngle: -14,
        wingLAngle: 22, wingLTipBend: 18, wingLDx: -6, wingLScale: 1.12,
        wingRAngle: -22, wingRTipBend: -18, wingRDx: 6, wingRScale: 1.12,
        tailAngle: 14, tailScale: 1.08, talonsAngle: -10,
      },
      flashBoost: 0.3, phase: 'active',
      hitbox: { x: 0.06, y: 0.08, w: 0.88, h: 0.84 },
      durationScale: 1.15, vfxProgress: 0.92,
    },
    {
      sourceIdx: 31,
      pose: {
        torsoDx: 0, torsoDy: -2, torsoAngle: 0, torsoScale: 1.05,
        headAngle: -6,
        wingLAngle: 10, wingRAngle: -10,
        tailAngle: 6, talonsAngle: -4,
      },
      flashBoost: 0.14, phase: 'active',
      hitbox: { x: 0.12, y: 0.14, w: 0.76, h: 0.72 },
      durationScale: 0.95, vfxProgress: 1.0,
    },
    // Recovery
    {
      sourceIdx: 35,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, torsoScale: 1.02, headAngle: -2, wingLAngle: 4, wingRAngle: -4, tailAngle: 2, talonsAngle: 0 },
      flashBoost: 0.06, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 2, wingRAngle: -2, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'phoenix-wing-firewall': [
    {
      sourceIdx: 3,
      pose: {
        torsoDx: 0, torsoDy: -3, torsoAngle: 0,
        headAngle: -10,
        wingLAngle: 28, wingLTipBend: 22, wingLDy: -3,
        wingRAngle: -28, wingRTipBend: -22, wingRDy: -3,
        tailAngle: 10, talonsAngle: -8,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.05, vfxProgress: 0.14,
    },
    {
      sourceIdx: 9,
      pose: {
        torsoDx: 0, torsoDy: -6, torsoAngle: 0,
        headAngle: -16,
        wingLAngle: 42, wingLTipBend: 34, wingLDy: -5,
        wingRAngle: -42, wingRTipBend: -34, wingRDy: -5,
        tailAngle: 16, talonsAngle: -12,
      },
      flashBoost: 0.16, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    {
      sourceIdx: 16,
      pose: {
        torsoDx: 0, torsoDy: 2, torsoAngle: 0,
        headAngle: 12,
        wingLAngle: -22, wingLTipBend: -24, wingLDx: -8, wingLScale: 1.12,
        wingRAngle: 22, wingRTipBend: 24, wingRDx: 8, wingRScale: 1.12,
        tailAngle: -10, talonsAngle: 8,
      },
      flashBoost: 0.28, phase: 'active',
      hitbox: { x: 0.04, y: 0.22, w: 0.92, h: 0.56 },
      durationScale: 0.95, vfxProgress: 0.5,
      limbTrailParts: ['wingL', 'wingR'],
    },
    {
      sourceIdx: 22,
      pose: {
        torsoDx: 0, torsoDy: 4, torsoAngle: 0,
        headAngle: 16,
        wingLAngle: -34, wingLTipBend: -32, wingLDx: -11, wingLScale: 1.16,
        wingRAngle: 34, wingRTipBend: 32, wingRDx: 11, wingRScale: 1.16,
        tailAngle: -16, talonsAngle: 12,
      },
      flashBoost: 0.36, phase: 'active',
      hitbox: { x: 0.02, y: 0.20, w: 0.96, h: 0.62 },
      durationScale: 1.6, vfxProgress: 0.74,
      limbTrailParts: ['wingL', 'wingR', 'tailPlumes'],
    },
    {
      sourceIdx: 27,
      pose: {
        torsoDx: 0, torsoDy: 2, torsoAngle: 0,
        headAngle: 8,
        wingLAngle: -20, wingLTipBend: -18, wingLDx: -6,
        wingRAngle: 20, wingRTipBend: 18, wingRDx: 6,
        tailAngle: -8, talonsAngle: 6,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.06, y: 0.26, w: 0.88, h: 0.52 },
      durationScale: 1.05, vfxProgress: 0.9,
    },
    {
      sourceIdx: 31,
      pose: {
        torsoDx: 0, torsoDy: 1, torsoAngle: 0,
        headAngle: 4, wingLAngle: -8, wingRAngle: 8, tailAngle: -4, talonsAngle: 2,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.12, y: 0.30, w: 0.76, h: 0.44 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    {
      sourceIdx: 35,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: -3, wingRAngle: 3, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'phoenix-solar-dive': [
    // Coiled anticipation: pull back horizontally, raise burning talons & sweep wing pinions tight
    {
      sourceIdx: 4,
      pose: {
        torsoDx: -4, torsoDy: -1, torsoAngle: -8,
        headAngle: -10,
        wingLAngle: 28, wingLTipBend: 22,
        wingRAngle: -24, wingRTipBend: -18,
        tailAngle: 12, talonsAngle: -22, talonsDx: -3, talonsDy: -2,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.14,
    },
    {
      sourceIdx: 10,
      pose: {
        torsoDx: -8, torsoDy: -2, torsoAngle: -14,
        headAngle: -14,
        wingLAngle: 40, wingLTipBend: 30,
        wingRAngle: -34, wingRTipBend: -26,
        tailAngle: 20, talonsAngle: -32, talonsDx: -5, talonsDy: -3,
      },
      flashBoost: 0.18, phase: 'windup', hitbox: null, durationScale: 1.4, vfxProgress: 0.28,
    },
    // Instant curved razor-wing & 3-talon cleave across the locked target
    {
      sourceIdx: 18,
      pose: {
        torsoDx: 6, torsoDy: 1, torsoAngle: 14,
        headAngle: 14,
        wingLAngle: -28, wingLTipBend: -22, wingLScale: 1.08,
        wingRAngle: 32, wingRTipBend: 24, wingRScale: 1.08,
        tailAngle: -18, tailScale: 1.1, talonsAngle: 30, talonsDx: 7, talonsDy: 2,
      },
      flashBoost: 0.32, phase: 'active',
      hitbox: { x: 0.30, y: 0.24, w: 0.64, h: 0.56 },
      durationScale: 0.85, vfxProgress: 0.54,
      limbTrailParts: ['wingL', 'wingR', 'talons', 'head'],
    },
    {
      sourceIdx: 24,
      pose: {
        torsoDx: 10, torsoDy: 2, torsoAngle: 18,
        headAngle: 18,
        wingLAngle: -38, wingLTipBend: -28, wingLScale: 1.12,
        wingRAngle: 42, wingRTipBend: 30, wingRScale: 1.12,
        tailAngle: -24, tailScale: 1.14, talonsAngle: 38, talonsDx: 10, talonsDy: 3,
      },
      flashBoost: 0.42, phase: 'active',
      hitbox: { x: 0.24, y: 0.22, w: 0.72, h: 0.60 },
      durationScale: 1.55, vfxProgress: 0.80,
      limbTrailParts: ['wingL', 'wingR', 'talons', 'tailPlumes'],
    },
    {
      sourceIdx: 29,
      pose: {
        torsoDx: 6, torsoDy: 1, torsoAngle: 10,
        headAngle: 10,
        wingLAngle: -18, wingRAngle: 20,
        tailAngle: -12, talonsAngle: 18, talonsDx: 5,
      },
      flashBoost: 0.2, phase: 'active',
      hitbox: { x: 0.28, y: 0.28, w: 0.62, h: 0.52 },
      durationScale: 1.0, vfxProgress: 0.92,
    },
    {
      sourceIdx: 33,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 4,
        headAngle: 5, wingLAngle: -6, wingRAngle: 8, tailAngle: -5, talonsAngle: 6,
      },
      flashBoost: 0.1, phase: 'active',
      hitbox: { x: 0.32, y: 0.32, w: 0.50, h: 0.44 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    {
      sourceIdx: 36,
      pose: { torsoDx: 1, torsoDy: 0, torsoAngle: 2, headAngle: 2, wingLAngle: 3, wingRAngle: -3, tailAngle: -2, talonsAngle: 2 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 46,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: { torsoDx: 0, torsoDy: 0, torsoAngle: 0, headAngle: 0, wingLAngle: 0, wingRAngle: 0, tailAngle: 0, talonsAngle: 0 },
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

function paintPhoenixVfxCanonical(
  attackId: string,
  kf: PhoenixAttackKeyframe,
  joints: PhoenixRigJoints,
  chars: string[],
  shades: Float32Array,
  vfxMask: Uint8Array,
  rows: number,
  cols: number
) {
  const p = kf.vfxProgress;
  if (p <= 0) return;

  const beakX = joints.beakTip.x * cols;
  const beakY = joints.beakTip.y * rows;
  const torsoX = joints.torso.x * cols;
  const torsoY = joints.torso.y * rows;
  const wLx = joints.wingLTip.x * cols;
  const wLy = joints.wingLTip.y * rows;
  const wRx = joints.wingRTip.x * cols;
  const wRy = joints.wingRTip.y * rows;
  const talX = joints.talonsTip.x * cols;
  const talY = joints.talonsTip.y * rows;

  if (attackId === 'phoenix-flamethrower') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 6;
        const rad = 8 - p * 12;
        setVfxCell(chars, shades, vfxMask, rows, cols, beakY + Math.sin(a) * rad * 0.55, beakX + 3 + Math.cos(a) * rad, i % 2 === 0 ? '✦' : '*', 0.92);
      }
      return;
    }

    const jetT = clamp01((p - 0.35) / 0.65);
    const jetLen = Math.round(24 + jetT * 34);
    for (let s = 1; s <= jetLen; s++) {
      const frac = s / jetLen;
      const spread = 1.2 + frac * 9.5;
      const cx = beakX + 2 + s * 1.15;
      const cy = beakY + 2 + s * 0.38;
      const bands = Math.max(2, Math.round(spread));
      for (let b = -bands; b <= bands; b += 2) {
        const norm = Math.abs(b) / Math.max(1, bands);
        const flicker = Math.sin(s * 0.8 + b * 1.3 + p * 14) * 1.1;
        const glyph = norm < 0.35 ? '▓' : norm < 0.7 ? '🔥' : '✦';
        const safeGlyph = glyph === '🔥' ? '*' : glyph;
        setVfxCell(
          chars,
          shades,
          vfxMask,
          rows,
          cols,
          cy + b * 0.7 + flicker * 0.4,
          cx + flicker,
          norm < 0.25 ? '█' : norm < 0.55 ? '▓' : norm < 0.82 ? '~' : safeGlyph,
          0.98 - norm * 0.34 - frac * 0.14
        );
      }
    }
    return;
  }

  if (attackId === 'phoenix-revive-supernova') {
    if (kf.phase === 'windup') {
      // Swirling ember collapse inward
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + p * 7;
        const rX = 28 - p * 44;
        const rY = 16 - p * 26;
        setVfxCell(chars, shades, vfxMask, rows, cols, torsoY + Math.sin(a) * Math.max(3, rY), torsoX + Math.cos(a) * Math.max(5, rX), i % 2 === 0 ? '✦' : '·', 0.9);
      }
      return;
    }

    const novaT = clamp01((p - 0.38) / 0.62);
    // Double expanding supernova ring + 12 solar flare spikes
    for (let ring = 0; ring < 2; ring++) {
      const rx = 18 + novaT * 40 - ring * 10;
      const ry = 10 + novaT * 24 - ring * 5;
      for (let i = 0; i < 42; i++) {
        const a = (i / 42) * Math.PI * 2;
        const glyph = ring === 0 ? (i % 3 === 0 ? '✦' : '▓') : '*';
        setVfxCell(chars, shades, vfxMask, rows, cols, torsoY + Math.sin(a) * ry, torsoX + Math.cos(a) * rx, glyph, 0.98 - ring * 0.18);
      }
    }
    for (let ray = 0; ray < 12; ray++) {
      const a = (ray / 12) * Math.PI * 2 + novaT * 0.4;
      const rayLen = Math.round(12 + novaT * 26);
      for (let s = 4; s <= rayLen; s += 2) {
        const frac = s / rayLen;
        setVfxCell(
          chars,
          shades,
          vfxMask,
          rows,
          cols,
          torsoY + Math.sin(a) * s * 0.65,
          torsoX + Math.cos(a) * s * 1.3,
          frac > 0.7 ? '✦' : '»',
          0.96 - frac * 0.28
        );
      }
    }
    return;
  }

  if (attackId === 'phoenix-wing-firewall') {
    if (kf.phase === 'windup') {
      for (const tip of [{ x: wLx, y: wLy }, { x: wRx, y: wRy }]) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + p * 5;
          setVfxCell(chars, shades, vfxMask, rows, cols, tip.y + Math.sin(a) * 4, tip.x + Math.cos(a) * 7, '✦', 0.88);
        }
      }
      return;
    }

    const wallT = clamp01((p - 0.36) / 0.64);
    for (const side of [-1, 1]) {
      const baseC = torsoX + side * (26 + wallT * 24);
      for (let r = -18; r <= 18; r += 2) {
        const curve = Math.cos((r / 18) * 1.3) * 7 * side;
        setVfxCell(chars, shades, vfxMask, rows, cols, torsoY + r, baseC + curve, side > 0 ? '»' : '«', 0.96);
        setVfxCell(chars, shades, vfxMask, rows, cols, torsoY + r, baseC + curve - side * 2, '▓', 0.84);
      }
    }
    return;
  }

  if (attackId === 'phoenix-solar-dive') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 5;
        setVfxCell(chars, shades, vfxMask, rows, cols, torsoY - 8 + Math.sin(a) * 5, torsoX + Math.cos(a) * 12, '✧', 0.86);
      }
      return;
    }

    const diveT = clamp01((p - 0.38) / 0.62);
    for (let s = 0; s <= 24; s++) {
      const frac = s / 24;
      const spread = 6 + frac * 14 * diveT;
      setVfxCell(chars, shades, vfxMask, rows, cols, talY + 4 - frac * 14, talX - spread, '╲', 0.92 - frac * 0.25);
      setVfxCell(chars, shades, vfxMask, rows, cols, talY + 4 - frac * 14, talX + spread, '╱', 0.92 - frac * 0.25);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      setVfxCell(chars, shades, vfxMask, rows, cols, talY + 4 + Math.sin(a) * (4 + diveT * 6), talX + Math.cos(a) * (8 + diveT * 14), i % 2 === 0 ? '✦' : '*', 0.96);
    }
  }
}

/**
 * Synthesizes 12-frame articulated Solar Phoenix attacks with uniform expanded grid (`cols+46`, `rows+20`).
 */
export function synthesizePhoenixAttackFrames(
  allRebuiltFrames: RebuiltFrame[],
  attackId: string,
  flipX: boolean
): RebuiltFrame[] {
  const keyframes =
    PHOENIX_ATTACK_KEYFRAMES[attackId] ?? PHOENIX_ATTACK_KEYFRAMES[DEFAULT_PHOENIX_ATTACK_ID];
  if (allRebuiltFrames.length === 0) return [];

  const baseRows = allRebuiltFrames[0].rows;
  const baseCols = allRebuiltFrames[0].cols;

  const marginLeft = 23;
  const marginRight = 23;
  const marginTop = 10;
  const marginBottom = 10;
  const outCols = baseCols + marginLeft + marginRight;
  const outRows = baseRows + marginTop + marginBottom;

  return keyframes.map((kf, slotIdx) => {
    const safeSrcIdx = Math.min(allRebuiltFrames.length - 1, Math.max(0, kf.sourceIdx));
    const src = allRebuiltFrames[safeSrcIdx];
    const prevKf = slotIdx > 0 ? keyframes[slotIdx - 1] : null;

    const { chars, shades, joints, overlay } = renderRiggedPhoenix({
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

    paintPhoenixVfxCanonical(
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
