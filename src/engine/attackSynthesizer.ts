import {
  mirrorRigJoints,
  renderRiggedGriffin,
  type AnatomicalPartId,
  type GriffinRigPose,
} from './griffinRig';
import type {
  AttackHitbox,
  AttackPhase,
  AttackPreset,
  RebuiltFrame,
  RigJoints,
} from './types';

export const ATTACK_PRESETS: AttackPreset[] = [
  {
    id: 'atk-talon-lunge',
    name: 'Talon Lunge Strike',
    shortLabel: 'Talon Lunge',
    description:
      'Cocks its lead talon high, raises its wings and head back, then whips the foreleg and beak through a claw-slash lunge.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'atk-gale-slash',
    name: 'Gale Wing Blast',
    shortLabel: 'Gale Blast',
    description:
      'Flared wings spread high overhead while rearing back, then clap violently downward to launch a crescent gale wave.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'atk-sky-dive',
    name: 'Sky Dive Slam',
    shortLabel: 'Sky Dive',
    description:
      'Beats both wings to vault skyward with tucked legs, dives beak-first, and stomps both talons down into a shockwave.',
    frameCount: 12,
    recommendedFps: 15,
  },
  {
    id: 'atk-roar-burst',
    name: 'Heraldic Roar Burst',
    shortLabel: 'Roar Burst',
    description:
      'Crouches, then rears rampant with both forelegs lifted, wings flared wide, and head thrown skyward emitting sonic rings.',
    frameCount: 10,
    recommendedFps: 12,
  },
];

export const DEFAULT_ATTACK_ID = 'atk-talon-lunge';

interface AttackKeyframe {
  sourceIdx: number;
  pose: GriffinRigPose;
  flashBoost: number;
  phase: AttackPhase;
  hitbox: AttackHitbox | null;
  durationScale: number;
  vfxProgress: number; // 0 = none, 0..1 = active VFX timeline
  limbTrailParts?: AnatomicalPartId[];
}

const ATTACK_KEYFRAMES: Record<string, AttackKeyframe[]> = {
  'atk-talon-lunge': [
    // Wind-up: crouch, pull head back, raise wings high, cock lead right talon up near chest
    {
      sourceIdx: 3,
      pose: {
        torsoDx: -2, torsoDy: 1, torsoAngle: -4,
        headAngle: -8, headDx: -1,
        wingLAngle: 16, wingLTipBend: 8,
        wingRAngle: -14, wingRTipBend: -6,
        legLAngle: 6,
        legRAngle: -26, legRDy: -2,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.08,
    },
    {
      sourceIdx: 9,
      pose: {
        torsoDx: -5, torsoDy: 2, torsoAngle: -7,
        headAngle: -15, headDx: -2, headDy: -1,
        wingLAngle: 30, wingLTipBend: 16, wingLScale: 1.04,
        wingRAngle: -26, wingRTipBend: -12,
        legLAngle: 12,
        legRAngle: -54, legRDx: -2, legRDy: -4, legRScaleY: 0.94,
      },
      flashBoost: 0.05, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.16,
    },
    {
      sourceIdx: 14,
      pose: {
        torsoDx: -7, torsoDy: 2, torsoAngle: -9,
        headAngle: -20, headDx: -3, headDy: -1,
        wingLAngle: 38, wingLTipBend: 20, wingLScale: 1.06,
        wingRAngle: -32, wingRTipBend: -16,
        legLAngle: 16,
        legRAngle: -68, legRDx: -3, legRDy: -5, legRScaleY: 0.92,
      },
      flashBoost: 0.12, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.24,
    },
    // Active Strike: lunge forward, wings sweep down & wide, head thrusts forward to bite, right talon whips forward & down
    {
      sourceIdx: 19,
      pose: {
        torsoDx: 3, torsoDy: -1, torsoAngle: 5,
        headAngle: 6, headDx: 5, headDy: 0,
        wingLAngle: -6, wingLTipBend: -8, wingLScale: 1.04,
        wingRAngle: 8, wingRTipBend: 6,
        legLAngle: 20, legLDx: -2,
        legRAngle: -48, legRDx: 7, legRDy: -4, legRScaleY: 1.12,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.58, y: 0.22, w: 0.34, h: 0.56 },
      durationScale: 0.85, vfxProgress: 0.44,
      limbTrailParts: ['legR', 'wingL', 'head'],
    },
    {
      sourceIdx: 23,
      pose: {
        torsoDx: 9, torsoDy: -2, torsoAngle: 9,
        headAngle: 11, headDx: 8, headDy: 1,
        wingLAngle: -18, wingLTipBend: -12, wingLScale: 1.05,
        wingRAngle: 18, wingRTipBend: 10,
        legLAngle: 26, legLDx: -4,
        legRAngle: -26, legRDx: 10, legRDy: -2, legRScaleY: 1.16,
      },
      flashBoost: 0.26, phase: 'active',
      hitbox: { x: 0.62, y: 0.18, w: 0.35, h: 0.62 },
      durationScale: 1.65, vfxProgress: 0.70,
      limbTrailParts: ['legR', 'wingL', 'head'],
    },
    {
      sourceIdx: 26,
      pose: {
        torsoDx: 10, torsoDy: -1, torsoAngle: 7,
        headAngle: 9, headDx: 6, headDy: 1,
        wingLAngle: -22, wingLTipBend: -8,
        wingRAngle: 20, wingRTipBend: 8,
        legLAngle: 22, legLDx: -3,
        legRAngle: 10, legRDx: 6, legRDy: 1, legRScaleY: 1.06,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.62, y: 0.22, w: 0.33, h: 0.58 },
      durationScale: 1.1, vfxProgress: 0.88,
      limbTrailParts: ['legR', 'wingL'],
    },
    {
      sourceIdx: 28,
      pose: {
        torsoDx: 7, torsoDy: 0, torsoAngle: 5,
        headAngle: 6, headDx: 3,
        wingLAngle: -15, wingLTipBend: -4,
        wingRAngle: 14,
        legLAngle: 15,
        legRAngle: 16, legRDx: 3,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.62, y: 0.30, w: 0.28, h: 0.46 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    // Recovery: wings fold back to guard, head rises, lead talon steps back to ground
    {
      sourceIdx: 31,
      pose: {
        torsoDx: 5, torsoDy: 0, torsoAngle: 3,
        headAngle: 6, headDx: 1,
        wingLAngle: -18, wingRAngle: 14,
        legLAngle: 10, legRAngle: 12,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 35,
      pose: {
        torsoDx: 3, torsoDy: 0, torsoAngle: 1,
        headAngle: 3,
        wingLAngle: -9, wingRAngle: 7,
        legLAngle: 5, legRAngle: 5,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 0,
        headAngle: 1,
        wingLAngle: -3, wingRAngle: 2,
        legLAngle: 2, legRAngle: 2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 43,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0,
        wingLAngle: 0, wingRAngle: 0,
        legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0,
        wingLAngle: 0, wingRAngle: 0,
        legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'atk-gale-slash': [
    // Wind-up: rear torso up, flare BOTH wings massively wide & high, lift head & front paws slightly
    {
      sourceIdx: 4,
      pose: {
        torsoDx: -2, torsoDy: -1, torsoAngle: -4,
        headAngle: -7,
        wingLAngle: 20, wingLTipBend: 10, wingLScale: 1.03,
        wingRAngle: -18, wingRTipBend: -8, wingRScale: 1.03,
        legLAngle: -6, legRAngle: -12,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.1,
    },
    {
      sourceIdx: 10,
      pose: {
        torsoDx: -4, torsoDy: -2, torsoAngle: -8,
        headAngle: -14, headDy: -1,
        wingLAngle: 36, wingLTipBend: 18, wingLScale: 1.06,
        wingRAngle: -34, wingRTipBend: -16, wingRScale: 1.06,
        legLAngle: -12, legRAngle: -22, legRDy: -2,
      },
      flashBoost: 0.06, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.2,
    },
    {
      sourceIdx: 15,
      pose: {
        torsoDx: -5, torsoDy: -3, torsoAngle: -10,
        headAngle: -18, headDy: -1,
        wingLAngle: 46, wingLTipBend: 24, wingLScale: 1.09,
        wingRAngle: -44, wingRTipBend: -22, wingRScale: 1.09,
        legLAngle: -14, legRAngle: -26, legRDy: -2,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.25, vfxProgress: 0.3,
    },
    // Active Downstroke Clap: both wings whip cleanly down & wide, head thrusts into gale, legs plant firmly
    {
      sourceIdx: 20,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 5,
        headAngle: 6, headDx: 4,
        wingLAngle: -10, wingLTipBend: -12, wingLScale: 1.06,
        wingRAngle: 14, wingRTipBend: 10, wingRScale: 1.06,
        legLAngle: 12, legRAngle: 8,
      },
      flashBoost: 0.2, phase: 'active',
      hitbox: { x: 0.56, y: 0.18, w: 0.22, h: 0.62 },
      durationScale: 0.9, vfxProgress: 0.45,
      limbTrailParts: ['wingL', 'wingR'],
    },
    {
      sourceIdx: 23,
      pose: {
        torsoDx: 5, torsoDy: 1, torsoAngle: 9,
        headAngle: 12, headDx: 6, headDy: 1,
        wingLAngle: -24, wingLTipBend: -14, wingLScale: 1.06,
        wingRAngle: 24, wingRTipBend: 12, wingRScale: 1.06,
        legLAngle: 18, legRAngle: 14,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.64, y: 0.14, w: 0.24, h: 0.68 },
      durationScale: 1.25, vfxProgress: 0.62,
      limbTrailParts: ['wingL', 'wingR'],
    },
    {
      sourceIdx: 26,
      pose: {
        torsoDx: 4, torsoDy: 1, torsoAngle: 6,
        headAngle: 9, headDx: 4,
        wingLAngle: -20, wingLTipBend: -8,
        wingRAngle: 20, wingRTipBend: 8,
        legLAngle: 14, legRAngle: 10,
      },
      flashBoost: 0.12, phase: 'active',
      hitbox: { x: 0.72, y: 0.14, w: 0.22, h: 0.68 },
      durationScale: 1.0, vfxProgress: 0.78,
    },
    {
      sourceIdx: 28,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 4,
        headAngle: 8, headDx: 1,
        wingLAngle: -24, wingRAngle: 22,
        legLAngle: 8, legRAngle: 6,
      },
      flashBoost: 0.05, phase: 'active',
      hitbox: { x: 0.80, y: 0.18, w: 0.18, h: 0.60 },
      durationScale: 0.95, vfxProgress: 0.92,
    },
    {
      sourceIdx: 31,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 2,
        headAngle: 4,
        wingLAngle: -14, wingRAngle: 12,
        legLAngle: 4, legRAngle: 3,
      },
      flashBoost: 0, phase: 'active',
      hitbox: { x: 0.86, y: 0.24, w: 0.12, h: 0.48 },
      durationScale: 0.9, vfxProgress: 1.0,
    },
    // Recovery
    {
      sourceIdx: 35,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 2,
        wingLAngle: -7, wingRAngle: 6,
        legLAngle: 2, legRAngle: 1,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0,
        wingLAngle: -2, wingRAngle: 2,
        legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 43,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'atk-sky-dive': [
    // Wind-up Ascent: powerful downward wing-beat pushes torso skyward, legs tuck up, head locks onto target below
    {
      sourceIdx: 8,
      pose: {
        torsoDx: -2, torsoDy: -4, torsoAngle: -6,
        headAngle: 8,
        wingLAngle: -34, wingLTipBend: -14,
        wingRAngle: 32, wingRTipBend: 14,
        legLAngle: -22, legLDy: -2,
        legRAngle: -28, legRDy: -2,
        groundAlpha: 0.65, groundScaleX: 0.85,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 0.95, vfxProgress: 0.1,
    },
    {
      sourceIdx: 13,
      pose: {
        torsoDx: -4, torsoDy: -9, torsoAngle: -10,
        headAngle: 16,
        wingLAngle: 26, wingLTipBend: 14,
        wingRAngle: -26, wingRTipBend: -14,
        legLAngle: -34, legLDy: -4,
        legRAngle: -42, legRDy: -4,
        groundAlpha: 0.42, groundScaleX: 0.7,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.05, vfxProgress: 0.2,
    },
    {
      sourceIdx: 16,
      pose: {
        torsoDx: -5, torsoDy: -12, torsoAngle: -6,
        headAngle: 24, headDx: 2,
        wingLAngle: 44, wingLTipBend: 20, wingLScale: 1.05,
        wingRAngle: -42, wingRTipBend: -18, wingRScale: 1.05,
        legLAngle: -36, legLDy: -4,
        legRAngle: -44, legRDy: -4,
        groundAlpha: 0.3, groundScaleX: 0.62,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    // Active Plunge & Ground Stomp: falcon-stoop wings folded back, beak-first dive, then twin talon ground impact
    {
      sourceIdx: 21,
      pose: {
        torsoDx: 2, torsoDy: -5, torsoAngle: 20,
        headAngle: 28, headDx: 4, headDy: 1,
        wingLAngle: 48, wingLTipBend: 26,
        wingRAngle: -46, wingRTipBend: -22,
        legLAngle: 18, legLDy: 1,
        legRAngle: -32, legRDx: 4, legRDy: 2, legRScaleY: 1.12,
        groundAlpha: 0.65, groundScaleX: 0.85,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.34, y: 0.30, w: 0.42, h: 0.48 },
      durationScale: 0.8, vfxProgress: 0.45,
      limbTrailParts: ['wingL', 'wingR', 'legR', 'head'],
    },
    {
      sourceIdx: 24,
      pose: {
        torsoDx: 8, torsoDy: 4, torsoAngle: 14,
        headAngle: 22, headDx: 4, headDy: 2,
        wingLAngle: -32, wingLTipBend: -18, wingLScale: 1.06,
        wingRAngle: 32, wingRTipBend: 18, wingRScale: 1.06,
        legLAngle: 28, legLDx: -5, legLDy: 1,
        legRAngle: -26, legRDx: 6, legRDy: 1,
        groundAlpha: 1.0, groundScaleX: 1.18,
      },
      flashBoost: 0.28, phase: 'active',
      hitbox: { x: 0.18, y: 0.62, w: 0.72, h: 0.34 },
      durationScale: 1.7, vfxProgress: 0.7,
      limbTrailParts: ['wingL', 'wingR'],
    },
    {
      sourceIdx: 26,
      pose: {
        torsoDx: 9, torsoDy: 4, torsoAngle: 10,
        headAngle: 16, headDx: 3, headDy: 1,
        wingLAngle: -24, wingLTipBend: -10,
        wingRAngle: 24, wingRTipBend: 10,
        legLAngle: 22, legLDx: -3,
        legRAngle: -20, legRDx: 4,
        groundAlpha: 1.0, groundScaleX: 1.12,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.12, y: 0.68, w: 0.82, h: 0.28 },
      durationScale: 1.15, vfxProgress: 0.88,
    },
    {
      sourceIdx: 29,
      pose: {
        torsoDx: 6, torsoDy: 2, torsoAngle: 6,
        headAngle: 10, headDx: 2,
        wingLAngle: -14, wingRAngle: 14,
        legLAngle: 12, legRAngle: -12,
        groundAlpha: 1.0, groundScaleX: 1.06,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.08, y: 0.74, w: 0.86, h: 0.22 },
      durationScale: 0.95, vfxProgress: 1.0,
    },
    // Recovery rebound
    {
      sourceIdx: 33,
      pose: {
        torsoDx: 4, torsoDy: 1, torsoAngle: 3,
        headAngle: 5,
        wingLAngle: -8, wingRAngle: 8,
        legLAngle: 6, legRAngle: -6,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 37,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 1,
        headAngle: 2,
        wingLAngle: -4, wingRAngle: 4,
        legLAngle: 3, legRAngle: -2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 0,
        headAngle: 0,
        wingLAngle: -1, wingRAngle: 1,
        legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'atk-roar-burst': [
    // Wind-up Coil: crouch, tuck head down, wrap wings inward inhaling
    {
      sourceIdx: 6,
      pose: {
        torsoDx: -2, torsoDy: 2, torsoAngle: 5,
        headAngle: 12, headDy: 1,
        wingLAngle: -16, wingLTipBend: -8,
        wingRAngle: 16, wingRTipBend: 8,
        legLAngle: 8, legRAngle: 8,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.12,
    },
    {
      sourceIdx: 12,
      pose: {
        torsoDx: -4, torsoDy: 3, torsoAngle: 9,
        headAngle: 20, headDy: 2,
        wingLAngle: -28, wingLTipBend: -14,
        wingRAngle: 26, wingRTipBend: 14,
        legLAngle: 12, legRAngle: 14,
      },
      flashBoost: 0.1, phase: 'windup', hitbox: null, durationScale: 1.25, vfxProgress: 0.22,
    },
    // Active Rampant Roar: torso rears back, BOTH forelegs lift rampant, BOTH wings flare huge, head throws skyward!
    {
      sourceIdx: 16,
      pose: {
        torsoDx: 1, torsoDy: -2, torsoAngle: -10,
        headAngle: -18, headDx: 2, headDy: -2,
        wingLAngle: 36, wingLTipBend: 16, wingLScale: 1.06,
        wingRAngle: -34, wingRTipBend: -14, wingRScale: 1.06,
        legLAngle: -26, legLDy: -2,
        legRAngle: -44, legRDx: 2, legRDy: -4,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.26, y: 0.10, w: 0.48, h: 0.68 },
      durationScale: 1.35, vfxProgress: 0.42,
      limbTrailParts: ['wingL', 'wingR', 'legR', 'head'],
    },
    {
      sourceIdx: 21,
      pose: {
        torsoDx: 2, torsoDy: -3, torsoAngle: -13,
        headAngle: -23, headDx: 3, headDy: -3,
        wingLAngle: 44, wingLTipBend: 22, wingLScale: 1.08,
        wingRAngle: -42, wingRTipBend: -20, wingRScale: 1.08,
        legLAngle: -32, legLDy: -3,
        legRAngle: -52, legRDx: 3, legRDy: -5,
      },
      flashBoost: 0.22, phase: 'active',
      hitbox: { x: 0.18, y: 0.06, w: 0.64, h: 0.78 },
      durationScale: 1.2, vfxProgress: 0.62,
      limbTrailParts: ['wingL', 'wingR'],
    },
    {
      sourceIdx: 24,
      pose: {
        torsoDx: 2, torsoDy: -2, torsoAngle: -11,
        headAngle: -26, headDx: 2, headDy: -1,
        wingLAngle: 38, wingLTipBend: 16, wingLScale: 1.05,
        wingRAngle: -36, wingRTipBend: -14, wingRScale: 1.05,
        legLAngle: -24, legLDy: -2,
        legRAngle: -40, legRDx: 2, legRDy: -3,
      },
      flashBoost: 0.15, phase: 'active',
      hitbox: { x: 0.12, y: 0.04, w: 0.76, h: 0.86 },
      durationScale: 1.05, vfxProgress: 0.8,
    },
    {
      sourceIdx: 28,
      pose: {
        torsoDx: 1, torsoDy: -1, torsoAngle: -6,
        headAngle: -16, headDx: 1,
        wingLAngle: 24, wingRAngle: -22,
        legLAngle: -14, legRAngle: -22, legRDy: -1,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.08, y: 0.04, w: 0.84, h: 0.90 },
      durationScale: 0.95, vfxProgress: 0.96,
    },
    // Recovery: forelegs plant back down, head levels, wings fold
    {
      sourceIdx: 33,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: -2,
        headAngle: -8,
        wingLAngle: 12, wingRAngle: -10,
        legLAngle: -6, legRAngle: -10,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: -3,
        wingLAngle: 5, wingRAngle: -4,
        legLAngle: -2, legRAngle: -3,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headAngle: 0, wingLAngle: 0, wingRAngle: 0, legLAngle: 0, legRAngle: 0,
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

/**
 * Draws synthesized text-glyph combat VFX in canonical right-facing space,
 * dynamically anchored to the articulated limbs and head!
 */
function paintAttackVfxCanonical(
  attackId: string,
  kf: AttackKeyframe,
  joints: RigJoints,
  chars: string[],
  shades: Float32Array,
  vfxMask: Uint8Array,
  rows: number,
  cols: number
) {
  const p = kf.vfxProgress;
  if (p <= 0) return;

  const talonX = joints.legRTalon.x * cols;
  const talonY = joints.legRTalon.y * rows;
  const beakX = joints.headTip.x * cols;
  const beakY = joints.headTip.y * rows;

  if (attackId === 'atk-talon-lunge') {
    if (kf.phase === 'windup') {
      // Gathering energy sparks tightly around the raised cocked right talon
      const radius = 10 * (1 - p * 2.1);
      const sparkChars = ['✦', '·', '+', '*'];
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + p * 4;
        const r = talonY + Math.sin(angle) * Math.max(2.5, radius * 0.55);
        const c = talonX + Math.cos(angle) * Math.max(5, radius * 1.25);
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, sparkChars[i % 4], 0.86);
      }
      return;
    }

    // Active triple claw-slash arcs sweeping cleanly ahead of the extended striking talon
    const slashProgress = clamp01((p - 0.35) / 0.65);
    const arcCenterX = talonX + 3;
    const arcCenterY = talonY - 5;
    const clawOffsets = [-4.5, 0, 4.5];
    const startAngle = -1.25;
    const endAngle = startAngle + slashProgress * 2.45;

    for (let clawIdx = 0; clawIdx < clawOffsets.length; clawIdx++) {
      const rx = 18 + clawIdx * 4.5;
      const ry = 16 + clawIdx * 2.2;
      const steps = 44;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const angle = startAngle + (endAngle - startAngle) * t;
        if (t < Math.max(0, slashProgress - 0.65)) continue;
        const localHeat = clamp01((t - Math.max(0, slashProgress - 0.65)) / 0.65);
        const c = arcCenterX + Math.cos(angle) * rx;
        const r = arcCenterY + clawOffsets[clawIdx] * 0.55 + Math.sin(angle) * ry;
        const glyph =
          localHeat > 0.82 ? '╱' : localHeat > 0.5 ? '»' : '·';
        const shade = 0.45 + localHeat * 0.55;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, shade);
        if (localHeat > 0.6) {
          setVfxCell(chars, shades, vfxMask, rows, cols, r, c + 1, glyph, shade * 0.92);
          setVfxCell(chars, shades, vfxMask, rows, cols, r + 1, c, localHeat > 0.85 ? '█' : '▓', shade * 0.85);
        }
      }
    }

    // Impact cross-star flash ahead of peak talon strike
    if (p >= 0.6 && p <= 0.9) {
      const ix = Math.min(cols - 9, talonX + 18);
      const iy = talonY - 2;
      for (let d = -6; d <= 6; d++) {
        setVfxCell(chars, shades, vfxMask, rows, cols, iy, ix + d * 1.4, d === 0 ? '✦' : '─', 0.98);
        setVfxCell(chars, shades, vfxMask, rows, cols, iy + d * 0.65, ix, d === 0 ? '✦' : '│', 0.98);
      }
    }
    return;
  }

  if (attackId === 'atk-gale-slash') {
    if (kf.phase === 'windup') {
      // Swirling wind streaks converging around both raised wingtips
      const wLx = joints.wingLTip.x * cols;
      const wLy = joints.wingLTip.y * rows;
      const wRx = joints.wingRTip.x * cols;
      const wRy = joints.wingRTip.y * rows;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 6;
        const rad = 14 - p * 18;
        setVfxCell(chars, shades, vfxMask, rows, cols, wLy + Math.sin(a) * rad * 0.6, wLx + Math.cos(a) * rad * 1.1, '~', 0.76);
        setVfxCell(chars, shades, vfxMask, rows, cols, wRy + Math.sin(a) * rad * 0.6, wRx + Math.cos(a) * rad * 1.1, '≈', 0.76);
      }
      return;
    }

    // Traveling 3-layer crescent gale wave launched from the wing clap
    const waveT = clamp01((p - 0.35) / 0.65);
    const waveX = cols * (0.58 + waveT * 0.34);
    const waveY = rows * 0.50;
    const height = rows * (0.34 + waveT * 0.08);
    const steps = 44;

    for (let layer = 0; layer < 3; layer++) {
      const layerOffset = layer * 4;
      const layerShade = 1.0 - layer * 0.24;
      const glyph = layer === 0 ? '»' : layer === 1 ? ')' : '~';
      for (let s = 0; s <= steps; s++) {
        const norm = (s / steps) * 2 - 1;
        const curveX = waveX - layerOffset - norm * norm * 14;
        const r = waveY + norm * height;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, curveX, glyph, layerShade);
        setVfxCell(chars, shades, vfxMask, rows, cols, r, curveX - 1, glyph, layerShade * 0.85);
      }
    }
    return;
  }

  if (attackId === 'atk-sky-dive') {
    if (p < 0.55) {
      // Vertical wind-rush speed lines trailing the ascending/diving griffin
      const lineCount = 12;
      for (let i = 0; i < lineCount; i++) {
        const c = cols * (0.20 + (i / lineCount) * 0.58);
        const topR = rows * (0.06 + ((i * 7) % 10) * 0.03);
        const len = 8 + (i % 4) * 3;
        for (let k = 0; k < len; k++) {
          setVfxCell(chars, shades, vfxMask, rows, cols, topR + k, c, k < 3 ? '│' : '⋮', 0.75 - k * 0.04);
        }
      }
      return;
    }

    // Ground impact twin shockwave erupting outward beneath the stomping talons
    const slamT = clamp01((p - 0.55) / 0.45);
    const centerX = ((joints.legLTalon.x + joints.legRTalon.x) * 0.5) * cols;
    const groundY = rows * 0.89;
    const spread = 12 + slamT * (cols * 0.36);

    for (const dir of [-1, 1]) {
      const peakX = centerX + dir * spread;
      for (let s = 0; s < 14; s++) {
        const t = s / 13;
        const r = groundY - Math.sin(t * Math.PI) * (9 - slamT * 3);
        const c = peakX - dir * (t * 14);
        const glyph = s < 4 ? '▓' : s < 9 ? (dir > 0 ? '╲' : '╱') : '~';
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, 0.96 - t * 0.35);
        setVfxCell(chars, shades, vfxMask, rows, cols, r + 1, c, '═', 0.82 - t * 0.3);
      }
      for (let sp = 0; sp < 5; sp++) {
        const c = centerX + dir * (spread * (0.5 + sp * 0.14));
        const r = groundY - 4 - sp * 2.4 - slamT * 4;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, sp % 2 === 0 ? '✦' : '*', 0.9);
      }
    }
    return;
  }

  if (attackId === 'atk-roar-burst') {
    // Sonic waves radiate directly from the roaring skyward eagle beak!
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        setVfxCell(chars, shades, vfxMask, rows, cols, beakY + Math.sin(a) * 4.5, beakX + Math.cos(a) * 9, '·', 0.84);
      }
      return;
    }

    const ringT = clamp01((p - 0.3) / 0.7);
    const radii = [11 + ringT * 36, 5 + ringT * 24];
    for (let rIdx = 0; rIdx < radii.length; rIdx++) {
      const rx = radii[rIdx] * 1.45;
      const ry = radii[rIdx] * 0.74;
      const pts = 56;
      const glyph = rIdx === 0 ? '○' : '·';
      const shade = rIdx === 0 ? 0.96 - ringT * 0.25 : 0.75 - ringT * 0.2;
      for (let i = 0; i < pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const c = beakX + Math.cos(a) * rx;
        const r = beakY + Math.sin(a) * ry;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, shade);
      }
    }
  }
}

/**
 * Synthesizes a complete multi-frame game attack animation sequence with true
 * anatomical articulation of wings, forelegs/talons, torso, and head/beak,
 * plus dynamically anchored combat VFX, hitboxes, and rig joint data.
 */
export function synthesizeAttackFrames(
  allRebuiltFrames: RebuiltFrame[],
  attackId: string,
  flipX: boolean
): RebuiltFrame[] {
  const keyframes = ATTACK_KEYFRAMES[attackId] ?? ATTACK_KEYFRAMES[DEFAULT_ATTACK_ID];
  if (allRebuiltFrames.length === 0) return [];

  const baseRows = allRebuiltFrames[0].rows;
  const baseCols = allRebuiltFrames[0].cols;

  // Expanded uniform attack cell with generous wing-flare & leap clearance
  const marginLeft = 18;
  const marginRight = 26;
  const marginTop = 14;
  const marginBottom = 6;
  const outCols = baseCols + marginLeft + marginRight;
  const outRows = baseRows + marginTop + marginBottom;

  return keyframes.map((kf, slotIdx) => {
    const safeSrcIdx = Math.min(allRebuiltFrames.length - 1, Math.max(0, kf.sourceIdx));
    const src = allRebuiltFrames[safeSrcIdx];
    const prevKf = slotIdx > 0 ? keyframes[slotIdx - 1] : null;

    // 1. Render articulated griffin anatomy in canonical right-facing space
    const { chars, shades, joints } = renderRiggedGriffin({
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

    // 2. Paint combat VFX glyphs anchored to the articulated limbs & beak
    paintAttackVfxCanonical(
      attackId,
      kf,
      joints,
      chars,
      shades,
      vfxMask,
      outRows,
      outCols
    );

    // 3. Pack rows into strings (mirroring columns & directional VFX glyphs if flipX=true)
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

    // 4. Mirror hitbox and rig joints horizontally when facing left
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

    const finalJoints = flipX ? mirrorRigJoints(joints) : joints;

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
      rigJoints: finalJoints,
      activeCells,
    };
  });
}
