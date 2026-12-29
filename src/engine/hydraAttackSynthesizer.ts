import {
  mirrorRigOverlay,
  renderRiggedHydra,
  type HydraPartId,
  type HydraRigJoints,
  type HydraRigPose,
} from './hydraRig';
import type {
  AttackHitbox,
  AttackPhase,
  AttackPreset,
  RebuiltFrame,
} from './types';

export const HYDRA_ATTACK_PRESETS: AttackPreset[] = [
  {
    id: 'hydra-tri-bite',
    name: 'Tri-Head Serpentine Snap',
    shortLabel: 'Tri-Head Snap',
    description:
      'All three serpentine heads coil independently and snap forward in staggered live-tracking lunges with venomous jaw bursts.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'hydra-tail-whip',
    name: 'Serpent Tail Cleave',
    shortLabel: 'Tail Cleave',
    description:
      'Coils its armored serpentine body and whips its barbed tail across the mire in a sweeping venom-scale arc.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'hydra-claw-stomp',
    name: 'Mire Split Regrowth',
    shortLabel: 'Mire Split',
    description:
      'Coils low and heaves its serpentine bulk into the swamp—spawning toxic mire boils that split into twin regenerating pods.',
    frameCount: 12,
    recommendedFps: 14,
  },
  {
    id: 'hydra-venom-deluge',
    name: 'Tri-Head Venom Deluge',
    shortLabel: 'Venom Deluge',
    description:
      'Inhales deeply into all three throats, then fans every crown wide to pour overlapping billowing jade venom streams.',
    frameCount: 12,
    recommendedFps: 13,
  },
];

export const DEFAULT_HYDRA_ATTACK_ID = 'hydra-tri-bite';

interface HydraAttackKeyframe {
  sourceIdx: number;
  pose: HydraRigPose;
  flashBoost: number;
  phase: AttackPhase;
  hitbox: AttackHitbox | null;
  durationScale: number;
  vfxProgress: number;
  limbTrailParts?: HydraPartId[];
}

const HYDRA_ATTACK_KEYFRAMES: Record<string, HydraAttackKeyframe[]> = {
  'hydra-tri-bite': [
    // Wind-up: all 3 heads recoil back, forelegs dig in, tail whips high
    {
      sourceIdx: 2,
      pose: {
        torsoDx: -2, torsoDy: 1, torsoAngle: -3,
        headLAngle: -14, headLTipBend: -8,
        headCAngle: -10, headCTipBend: -6,
        headRAngle: -16, headRTipBend: -10,
        legFLAngle: 6, legFRAngle: 4, legRearAngle: 5,
        tailAngle: -16, tailTipBend: -12,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.08,
    },
    {
      sourceIdx: 6,
      pose: {
        torsoDx: -5, torsoDy: 2, torsoAngle: -6,
        headLAngle: -24, headLTipBend: -14, headLDx: -3,
        headCAngle: -18, headCTipBend: -12, headCDx: -2,
        headRAngle: -26, headRTipBend: -16, headRDx: -3,
        legFLAngle: 12, legFRAngle: 8, legRearAngle: 8,
        tailAngle: -28, tailTipBend: -20,
      },
      flashBoost: 0.06, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.16,
    },
    {
      sourceIdx: 10,
      pose: {
        torsoDx: -6, torsoDy: 2, torsoAngle: -8,
        headLAngle: -30, headLTipBend: -18, headLDx: -4, headLDy: -1,
        headCAngle: -24, headCTipBend: -16, headCDx: -3, headCDy: -2,
        headRAngle: -32, headRTipBend: -20, headRDx: -4, headRDy: -1,
        legFLAngle: 14, legFRAngle: 10, legRearAngle: 10,
        tailAngle: -34, tailTipBend: -24,
      },
      flashBoost: 0.12, phase: 'windup', hitbox: null, durationScale: 1.25, vfxProgress: 0.24,
    },
    // Active Strike 1: Left Head snaps forward-left while Center & Right prepare
    {
      sourceIdx: 14,
      pose: {
        torsoDx: 3, torsoDy: 0, torsoAngle: 4,
        headLAngle: 28, headLTipBend: 18, headLDx: 7, headLDy: 2, headLScale: 1.08,
        headCAngle: -10, headCTipBend: -8,
        headRAngle: 12, headRTipBend: 10, headRDx: 4,
        legFLAngle: -18, legFLDy: -2, legFRAngle: 10, legRearAngle: 12,
        tailAngle: 12, tailTipBend: 10,
      },
      flashBoost: 0.18, phase: 'active',
      hitbox: { x: 0.16, y: 0.14, w: 0.42, h: 0.48 },
      durationScale: 0.9, vfxProgress: 0.42,
      limbTrailParts: ['headL', 'headR'],
    },
    // Active Strike 2 (Peak Hitstop): Center Apex Head & Right Head snap simultaneously in full fang lunge!
    {
      sourceIdx: 20,
      pose: {
        torsoDx: 8, torsoDy: -1, torsoAngle: 8,
        headLAngle: 18, headLTipBend: 12, headLDx: 5, headLDy: 1,
        headCAngle: 30, headCTipBend: 22, headCDx: 10, headCDy: 4, headCScale: 1.1,
        headRAngle: 26, headRTipBend: 20, headRDx: 11, headRDy: 2, headRScale: 1.1,
        legFLAngle: -24, legFLDx: 4, legFLDy: -3, legFRAngle: 14, legRearAngle: 16,
        tailAngle: 22, tailTipBend: 18,
      },
      flashBoost: 0.26, phase: 'active',
      hitbox: { x: 0.44, y: 0.10, w: 0.48, h: 0.56 },
      durationScale: 1.6, vfxProgress: 0.68,
      limbTrailParts: ['headC', 'headR', 'legFL', 'tail'],
    },
    // Active Strike 3: Follow-through snap across all three jaws
    {
      sourceIdx: 25,
      pose: {
        torsoDx: 9, torsoDy: 0, torsoAngle: 6,
        headLAngle: 12, headLTipBend: 8, headLDx: 3,
        headCAngle: 22, headCTipBend: 14, headCDx: 7, headCDy: 2,
        headRAngle: 20, headRTipBend: 14, headRDx: 8, headRDy: 1,
        legFLAngle: -10, legFRAngle: 8, legRearAngle: 10,
        tailAngle: 16, tailTipBend: 12,
      },
      flashBoost: 0.16, phase: 'active',
      hitbox: { x: 0.46, y: 0.14, w: 0.44, h: 0.50 },
      durationScale: 1.05, vfxProgress: 0.86,
      limbTrailParts: ['headC', 'headR'],
    },
    {
      sourceIdx: 29,
      pose: {
        torsoDx: 5, torsoDy: 0, torsoAngle: 3,
        headLAngle: 6, headCAngle: 12, headRAngle: 12, headRDx: 4,
        legFLAngle: -4, legFRAngle: 4, legRearAngle: 6,
        tailAngle: 8,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.50, y: 0.18, w: 0.36, h: 0.44 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    // Recovery
    {
      sourceIdx: 33,
      pose: {
        torsoDx: 3, torsoDy: 0, torsoAngle: 2,
        headLAngle: 3, headCAngle: 6, headRAngle: 6,
        legFLAngle: 0, legFRAngle: 2, legRearAngle: 3, tailAngle: 4,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 37,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 0,
        headLAngle: 1, headCAngle: 2, headRAngle: 3,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 1, tailAngle: 2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'hydra-tail-whip': [
    // Wind-up: tail coils high overhead, torso twists left, rear leg plants hard
    {
      sourceIdx: 3,
      pose: {
        torsoDx: -2, torsoDy: 1, torsoAngle: -4,
        headLAngle: -10, headCAngle: -8, headRAngle: -6,
        legFLAngle: 8, legFRAngle: 6, legRearAngle: -8,
        tailAngle: -22, tailTipBend: -18, tailDy: -2, tailScale: 1.04,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.1,
    },
    {
      sourceIdx: 8,
      pose: {
        torsoDx: -4, torsoDy: 1, torsoAngle: -8,
        headLAngle: -18, headCAngle: -14, headRAngle: -10,
        legFLAngle: 14, legFRAngle: 10, legRearAngle: -14,
        tailAngle: -40, tailTipBend: -30, tailDy: -4, tailScale: 1.08,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.2,
    },
    {
      sourceIdx: 12,
      pose: {
        torsoDx: -5, torsoDy: 2, torsoAngle: -10,
        headLAngle: -22, headCAngle: -16, headRAngle: -12,
        legFLAngle: 18, legFRAngle: 12, legRearAngle: -18,
        tailAngle: -50, tailTipBend: -36, tailDx: -2, tailDy: -5, tailScale: 1.1,
      },
      flashBoost: 0.14, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    // Active Cleave: tail lashes massively downward & outward across the arena!
    {
      sourceIdx: 18,
      pose: {
        torsoDx: 4, torsoDy: 0, torsoAngle: 6,
        headLAngle: 12, headCAngle: 10, headRAngle: 14,
        legFLAngle: -10, legFRAngle: -6, legRearAngle: 18,
        tailAngle: 8, tailTipBend: 24, tailDx: 5, tailScale: 1.12,
      },
      flashBoost: 0.22, phase: 'active',
      hitbox: { x: 0.56, y: 0.24, w: 0.40, h: 0.56 },
      durationScale: 0.85, vfxProgress: 0.46,
      limbTrailParts: ['tail', 'legRear'],
    },
    {
      sourceIdx: 22,
      pose: {
        torsoDx: 8, torsoDy: 1, torsoAngle: 10,
        headLAngle: 16, headCAngle: 14, headRAngle: 18,
        legFLAngle: -14, legFRAngle: -8, legRearAngle: 24, legRearDx: 4,
        tailAngle: 32, tailTipBend: 36, tailDx: 10, tailDy: 2, tailScale: 1.16,
      },
      flashBoost: 0.28, phase: 'active',
      hitbox: { x: 0.54, y: 0.28, w: 0.44, h: 0.60 },
      durationScale: 1.6, vfxProgress: 0.72,
      limbTrailParts: ['tail', 'legRear', 'headR'],
    },
    {
      sourceIdx: 26,
      pose: {
        torsoDx: 6, torsoDy: 1, torsoAngle: 7,
        headLAngle: 10, headCAngle: 8, headRAngle: 12,
        legFLAngle: -8, legFRAngle: -4, legRearAngle: 16,
        tailAngle: 26, tailTipBend: 22, tailDx: 7, tailScale: 1.08,
      },
      flashBoost: 0.16, phase: 'active',
      hitbox: { x: 0.58, y: 0.34, w: 0.38, h: 0.52 },
      durationScale: 1.05, vfxProgress: 0.88,
      limbTrailParts: ['tail'],
    },
    {
      sourceIdx: 30,
      pose: {
        torsoDx: 4, torsoDy: 0, torsoAngle: 4,
        headLAngle: 5, headCAngle: 4, headRAngle: 6,
        legFLAngle: -4, legFRAngle: 0, legRearAngle: 8,
        tailAngle: 14, tailTipBend: 10, tailDx: 3,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.62, y: 0.40, w: 0.32, h: 0.42 },
      durationScale: 0.95, vfxProgress: 0.98,
    },
    // Recovery
    {
      sourceIdx: 34,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 2,
        headLAngle: 2, headCAngle: 2, headRAngle: 3,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 4, tailAngle: 6,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 1, tailAngle: 2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'hydra-claw-stomp': [
    // Wind-up Rear: hind leg & tail brace low while torso, BOTH front clawed legs, and all 3 heads rise high!
    {
      sourceIdx: 4,
      pose: {
        torsoDx: -2, torsoDy: 1, torsoAngle: -3,
        headLAngle: -18, headLTipBend: -10,
        headCAngle: -12, headCTipBend: -8,
        headRAngle: 18, headRTipBend: 10,
        legFLAngle: -10, legFLDy: 0, legFRAngle: -8, legFRDy: 0,
        legRearAngle: 8,
        tailAngle: 14, tailTipBend: 12,
      },
      flashBoost: 0, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.1,
    },
    {
      sourceIdx: 10,
      pose: {
        torsoDx: -3, torsoDy: 2, torsoAngle: -5,
        headLAngle: -28, headLTipBend: -18, headLDx: -3,
        headCAngle: -20, headCTipBend: -14, headCDy: -2,
        headRAngle: 28, headRTipBend: 18, headRDx: 3,
        legFLAngle: -14, legFLDx: -1, legFLDy: 1, legFLScaleY: 0.96,
        legFRAngle: -12, legFRDx: 1, legFRDy: 1, legFRScaleY: 0.96,
        legRearAngle: 12, legRearDy: 1,
        tailAngle: 22, tailTipBend: 18, tailDy: 2,
      },
      flashBoost: 0.08, phase: 'windup', hitbox: null, durationScale: 1.15, vfxProgress: 0.2,
    },
    {
      sourceIdx: 15,
      pose: {
        torsoDx: -4, torsoDy: 3, torsoAngle: -6,
        headLAngle: -34, headLTipBend: -22, headLDx: -5,
        headCAngle: -24, headCTipBend: -18, headCDy: -3,
        headRAngle: 34, headRTipBend: 22, headRDx: 5,
        legFLAngle: -16, legFLDx: -2, legFLDy: 2, legFLScaleY: 0.94,
        legFRAngle: -14, legFRDx: 2, legFRDy: 2, legFRScaleY: 0.94,
        legRearAngle: 14, legRearDy: 2,
        tailAngle: 28, tailTipBend: 22, tailDy: 2,
      },
      flashBoost: 0.16, phase: 'windup', hitbox: null, durationScale: 1.3, vfxProgress: 0.28,
    },
    // Active Mire Split: grounded serpentine heave driving all 3 crowns & coils into the swamp
    {
      sourceIdx: 21,
      pose: {
        torsoDx: 3, torsoDy: 2, torsoAngle: 6,
        headLAngle: 24, headLDx: -4, headCAngle: 18, headRAngle: -24, headRDx: 4,
        legFLAngle: 12, legFLDx: -2, legFLDy: 2, legFLScaleY: 1.06,
        legFRAngle: 10, legFRDx: 2, legFRDy: 2, legFRScaleY: 1.06,
        legRearAngle: -8,
        tailAngle: -22, tailTipBend: -18,
      },
      flashBoost: 0.22, phase: 'active',
      hitbox: { x: 0.14, y: 0.54, w: 0.72, h: 0.38 },
      durationScale: 0.85, vfxProgress: 0.5,
      limbTrailParts: ['headL', 'headC', 'headR', 'tail'],
    },
    {
      sourceIdx: 24,
      pose: {
        torsoDx: 5, torsoDy: 4, torsoAngle: 9,
        headLAngle: 32, headLTipBend: 18, headLDx: -6,
        headCAngle: 24, headCTipBend: 16,
        headRAngle: -32, headRTipBend: -18, headRDx: 6,
        legFLAngle: 18, legFLDx: -3, legFLDy: 3, legFLScaleY: 1.1,
        legFRAngle: 16, legFRDx: 3, legFRDy: 3, legFRScaleY: 1.1,
        legRearAngle: -10,
        tailAngle: -32, tailTipBend: -24,
      },
      flashBoost: 0.3, phase: 'active',
      hitbox: { x: 0.08, y: 0.58, w: 0.84, h: 0.36 },
      durationScale: 1.7, vfxProgress: 0.72,
      limbTrailParts: ['headL', 'headC', 'headR', 'tail'],
    },
    {
      sourceIdx: 27,
      pose: {
        torsoDx: 5, torsoDy: 3, torsoAngle: 8,
        headLAngle: 16, headCAngle: 14, headRAngle: 16,
        legFLAngle: 16, legFLDx: -2, legFLDy: 2,
        legFRAngle: 14, legFRDx: 2, legFRDy: 2,
        legRearAngle: -8,
        tailAngle: -20, tailTipBend: -14,
      },
      flashBoost: 0.16, phase: 'active',
      hitbox: { x: 0.06, y: 0.68, w: 0.88, h: 0.28 },
      durationScale: 1.1, vfxProgress: 0.88,
    },
    {
      sourceIdx: 30,
      pose: {
        torsoDx: 3, torsoDy: 1, torsoAngle: 4,
        headLAngle: 8, headCAngle: 6, headRAngle: 8,
        legFLAngle: 8, legFRAngle: 6, legRearAngle: -4,
        tailAngle: -10,
      },
      flashBoost: 0.08, phase: 'active',
      hitbox: { x: 0.06, y: 0.72, w: 0.88, h: 0.24 },
      durationScale: 0.95, vfxProgress: 1.0,
    },
    // Recovery
    {
      sourceIdx: 34,
      pose: {
        torsoDx: 2, torsoDy: 0, torsoAngle: 2,
        headLAngle: 4, headCAngle: 3, headRAngle: 4,
        legFLAngle: 4, legFRAngle: 3, legRearAngle: -2, tailAngle: -5,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 38,
      pose: {
        torsoDx: 1, torsoDy: 0, torsoAngle: 0,
        headLAngle: 1, headCAngle: 1, headRAngle: 1,
        legFLAngle: 1, legFRAngle: 1, legRearAngle: 0, tailAngle: -2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 41,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 44,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
  ],

  'hydra-venom-deluge': [
    // Wind-up Inhale: crouch low, draw all 3 heads tightly inward charging venom
    {
      sourceIdx: 5,
      pose: {
        torsoDx: -1, torsoDy: 2, torsoAngle: 4,
        headLAngle: 16, headLDx: 3, headLDy: 2,
        headCAngle: 8, headCDy: 3,
        headRAngle: -14, headRDx: -3, headRDy: 2,
        legFLAngle: 10, legFRAngle: 8, legRearAngle: 8,
        tailAngle: -12, tailTipBend: -10,
      },
      flashBoost: 0.04, phase: 'windup', hitbox: null, durationScale: 1.0, vfxProgress: 0.12,
    },
    {
      sourceIdx: 11,
      pose: {
        torsoDx: -2, torsoDy: 3, torsoAngle: 7,
        headLAngle: 24, headLTipBend: 12, headLDx: 5, headLDy: 3,
        headCAngle: 14, headCTipBend: 10, headCDy: 5,
        headRAngle: -22, headRTipBend: -12, headRDx: -5, headRDy: 3,
        legFLAngle: 14, legFRAngle: 12, legRearAngle: 12,
        tailAngle: -22, tailTipBend: -18,
      },
      flashBoost: 0.12, phase: 'windup', hitbox: null, durationScale: 1.25, vfxProgress: 0.24,
    },
    // Active Deluge: all 3 heads fan dramatically outward, firing 3 simultaneous venom streams!
    {
      sourceIdx: 16,
      pose: {
        torsoDx: 1, torsoDy: -2, torsoAngle: -6,
        headLAngle: -24, headLTipBend: -14, headLDx: -5, headLDy: -2, headLScale: 1.06,
        headCAngle: -8, headCTipBend: -10, headCDy: -4, headCScale: 1.08,
        headRAngle: 18, headRTipBend: 14, headRDx: 6, headRDy: -2, headRScale: 1.06,
        legFLAngle: -16, legFLDy: -2, legFRAngle: -8, legRearAngle: 12,
        tailAngle: -28, tailTipBend: -22, tailScale: 1.08,
      },
      flashBoost: 0.24, phase: 'active',
      hitbox: { x: 0.06, y: 0.04, w: 0.88, h: 0.56 },
      durationScale: 1.15, vfxProgress: 0.44,
      limbTrailParts: ['headL', 'headC', 'headR', 'tail'],
    },
    {
      sourceIdx: 21,
      pose: {
        torsoDx: 2, torsoDy: -3, torsoAngle: -8,
        headLAngle: -30, headLTipBend: -20, headLDx: -7, headLDy: -3, headLScale: 1.08,
        headCAngle: -12, headCTipBend: -14, headCDy: -5, headCScale: 1.1,
        headRAngle: 24, headRTipBend: 18, headRDx: 9, headRDy: -2, headRScale: 1.08,
        legFLAngle: -20, legFLDy: -3, legFRAngle: -10, legRearAngle: 14,
        tailAngle: -34, tailTipBend: -26, tailScale: 1.1,
      },
      flashBoost: 0.28, phase: 'active',
      hitbox: { x: 0.04, y: 0.02, w: 0.92, h: 0.58 },
      durationScale: 1.45, vfxProgress: 0.64,
      limbTrailParts: ['headL', 'headC', 'headR'],
    },
    {
      sourceIdx: 25,
      pose: {
        torsoDx: 2, torsoDy: -2, torsoAngle: -7,
        headLAngle: -26, headLTipBend: -16, headLDx: -6, headLDy: -2, headLScale: 1.06,
        headCAngle: -6, headCTipBend: -8, headCDy: -4, headCScale: 1.08,
        headRAngle: 22, headRTipBend: 16, headRDx: 8, headRDy: -1, headRScale: 1.06,
        legFLAngle: -14, legFRAngle: -6, legRearAngle: 10,
        tailAngle: -28, tailTipBend: -18,
      },
      flashBoost: 0.2, phase: 'active',
      hitbox: { x: 0.04, y: 0.02, w: 0.92, h: 0.56 },
      durationScale: 1.15, vfxProgress: 0.80,
    },
    {
      sourceIdx: 29,
      pose: {
        torsoDx: 1, torsoDy: -1, torsoAngle: -4,
        headLAngle: -18, headLTipBend: -10, headLDx: -3,
        headCAngle: -4, headCDy: -2,
        headRAngle: 16, headRTipBend: 10, headRDx: 5,
        legFLAngle: -8, legFRAngle: -3, legRearAngle: 6,
        tailAngle: -18, tailTipBend: -10,
      },
      flashBoost: 0.12, phase: 'active',
      hitbox: { x: 0.06, y: 0.04, w: 0.88, h: 0.52 },
      durationScale: 1.0, vfxProgress: 0.94,
    },
    {
      sourceIdx: 32,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: -2,
        headLAngle: -10, headCAngle: -2, headRAngle: 10, headRDx: 2,
        legFLAngle: -4, legFRAngle: 0, legRearAngle: 3,
        tailAngle: -10,
      },
      flashBoost: 0.06, phase: 'active',
      hitbox: { x: 0.10, y: 0.06, w: 0.80, h: 0.46 },
      durationScale: 0.95, vfxProgress: 1.0,
    },
    // Recovery
    {
      sourceIdx: 36,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: -5, headCAngle: 0, headRAngle: 5,
        legFLAngle: -1, legFRAngle: 0, legRearAngle: 1, tailAngle: -5,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 39,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: -2, headCAngle: 0, headRAngle: 2,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: -2,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 42,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 45,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
      },
      flashBoost: 0, phase: 'recovery', hitbox: null, durationScale: 1.0, vfxProgress: 0,
    },
    {
      sourceIdx: 47,
      pose: {
        torsoDx: 0, torsoDy: 0, torsoAngle: 0,
        headLAngle: 0, headCAngle: 0, headRAngle: 0,
        legFLAngle: 0, legFRAngle: 0, legRearAngle: 0, tailAngle: 0,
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

function paintHydraVfxCanonical(
  attackId: string,
  kf: HydraAttackKeyframe,
  joints: HydraRigJoints,
  chars: string[],
  shades: Float32Array,
  vfxMask: Uint8Array,
  rows: number,
  cols: number
) {
  const p = kf.vfxProgress;
  if (p <= 0) return;

  const hLx = joints.headLTip.x * cols;
  const hLy = joints.headLTip.y * rows;
  const hCx = joints.headCTip.x * cols;
  const hCy = joints.headCTip.y * rows;
  const hRx = joints.headRTip.x * cols;
  const hRy = joints.headRTip.y * rows;
  const tailX = joints.tailTip.x * cols;
  const tailY = joints.tailTip.y * rows;

  if (attackId === 'hydra-tri-bite') {
    if (kf.phase === 'windup') {
      // Venomous charge glints around all 3 coiled jaws
      const heads = [
        { x: hLx, y: hLy },
        { x: hCx, y: hCy },
        { x: hRx, y: hRy },
      ];
      for (const h of heads) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + p * 5;
          const rad = Math.max(2, 7 * (1 - p * 2.2));
          setVfxCell(chars, shades, vfxMask, rows, cols, h.y + Math.sin(a) * rad * 0.6, h.x + Math.cos(a) * rad * 1.1, i % 2 === 0 ? '✦' : '·', 0.86);
        }
      }
      return;
    }

    // Active fang-snap cross-jaws at each lunging head!
    const snapT = clamp01((p - 0.35) / 0.65);
    const strikeHeads = [
      { x: hLx + 4, y: hLy + 1, dir: 1 },
      { x: hCx + 8, y: hCy + 2, dir: 1 },
      { x: hRx + 7, y: hRy + 1, dir: 1 },
    ];
    for (let hi = 0; hi < strikeHeads.length; hi++) {
      const sh = strikeHeads[hi];
      const rx = 9 + hi * 2 + snapT * 6;
      const ry = 7 + snapT * 3;
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const a = -1.15 + t * 2.3;
        const c = sh.x + Math.cos(a) * rx;
        const r = sh.y + Math.sin(a) * ry;
        const glyph = t > 0.35 && t < 0.65 ? '»' : t < 0.5 ? '╲' : '╱';
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, 0.94 - snapT * 0.2);
        if (s % 4 === 0) {
          setVfxCell(chars, shades, vfxMask, rows, cols, r, c + 1, '✦', 0.96);
        }
      }
    }
    return;
  }

  if (attackId === 'hydra-tail-whip') {
    if (kf.phase === 'windup') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + p * 6;
        const rad = 11 - p * 14;
        setVfxCell(chars, shades, vfxMask, rows, cols, tailY + Math.sin(a) * rad * 0.55, tailX + Math.cos(a) * rad * 1.1, '~', 0.8);
      }
      return;
    }

    // Massive crescent tail-whip shockwave radiating ahead of the snapping tailTip
    const sweepT = clamp01((p - 0.35) / 0.65);
    const arcX = tailX - 5 + sweepT * 4;
    const arcY = tailY - 2;
    for (let layer = 0; layer < 3; layer++) {
      const rx = 9 + layer * 3.2 + sweepT * 4.5;
      const ry = 10 + layer * 2.2;
      const glyph = layer === 0 ? '»' : layer === 1 ? '╱' : '~';
      const shade = 0.98 - layer * 0.2;
      for (let s = 0; s <= 36; s++) {
        const t = s / 36;
        const a = -1.35 + t * 2.65;
        const c = arcX + Math.cos(a) * rx;
        const r = arcY + Math.sin(a) * ry;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, shade);
        if (layer === 0 && s % 2 === 0) {
          setVfxCell(chars, shades, vfxMask, rows, cols, r, c + 1, '▓', shade * 0.9);
        }
      }
    }
    return;
  }

  if (attackId === 'hydra-claw-stomp') {
    if (kf.phase === 'windup') {
      // Rising tension lines under lifted front claws
      const cFL = joints.legFLClaw.x * cols;
      const rFL = joints.legFLClaw.y * rows;
      const cFR = joints.legFRClaw.x * cols;
      const rFR = joints.legFRClaw.y * rows;
      for (let i = 0; i < 6; i++) {
        setVfxCell(chars, shades, vfxMask, rows, cols, rFL + i * 1.3, cFL + (i % 2 === 0 ? -2 : 2), '⋮', 0.78);
        setVfxCell(chars, shades, vfxMask, rows, cols, rFR + i * 1.3, cFR + (i % 2 === 0 ? -2 : 2), '⋮', 0.78);
      }
      return;
    }

    // Twin seismic earth shockwaves exploding beneath BOTH front clawed feet!
    const slamT = clamp01((p - 0.45) / 0.55);
    const centerX = ((joints.legFLClaw.x + joints.legFRClaw.x) * 0.5) * cols;
    const groundY = rows * 0.89;
    const spread = 14 + slamT * (cols * 0.36);

    for (const dir of [-1, 1]) {
      const peakX = centerX + dir * spread;
      for (let s = 0; s < 15; s++) {
        const t = s / 14;
        const r = groundY - Math.sin(t * Math.PI) * (9.5 - slamT * 3);
        const c = peakX - dir * (t * 15);
        const glyph = s < 4 ? '▓' : s < 9 ? (dir > 0 ? '╲' : '╱') : '~';
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, glyph, 0.96 - t * 0.32);
        setVfxCell(chars, shades, vfxMask, rows, cols, r + 1, c, '═', 0.85 - t * 0.28);
      }
      for (let sp = 0; sp < 5; sp++) {
        const c = centerX + dir * (spread * (0.45 + sp * 0.14));
        const r = groundY - 4 - sp * 2.5 - slamT * 4;
        setVfxCell(chars, shades, vfxMask, rows, cols, r, c, sp % 2 === 0 ? '✦' : '*', 0.92);
      }
    }
    return;
  }

  if (attackId === 'hydra-venom-deluge') {
    if (kf.phase === 'windup') {
      const heads = [
        { x: hLx, y: hLy },
        { x: hCx, y: hCy },
        { x: hRx, y: hRy },
      ];
      for (const h of heads) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + p * 5;
          setVfxCell(chars, shades, vfxMask, rows, cols, h.y + Math.sin(a) * 3.5, h.x + Math.cos(a) * 6, '○', 0.88);
        }
      }
      return;
    }

    // Three simultaneous venomous breath streams spraying from all 3 fanned heads!
    const beamT = clamp01((p - 0.35) / 0.65);
    const streams = [
      { ox: hLx - 2, oy: hLy, dx: -1.65, dy: -0.25 },
      { ox: hCx + 2, oy: hCy - 1, dx: 0.12, dy: -0.95 },
      { ox: hRx + 3, oy: hRy, dx: 1.7, dy: -0.12 },
    ];
    const lengthSteps = Math.round(14 + beamT * 18);
    for (const st of streams) {
      for (let s = 1; s <= lengthSteps; s++) {
        const frac = s / lengthSteps;
        const cx = st.ox + st.dx * s * 1.15;
        const cy = st.oy + st.dy * s * 0.85;
        const wobble = Math.sin(s * 0.8 + p * 12) * (1.2 + frac * 1.8);
        const glyph = frac < 0.35 ? '▓' : frac < 0.72 ? '≈' : '✦';
        const shade = 0.98 - frac * 0.3;
        setVfxCell(chars, shades, vfxMask, rows, cols, cy + wobble * 0.5, cx, glyph, shade);
        setVfxCell(chars, shades, vfxMask, rows, cols, cy - wobble * 0.5, cx + 1, frac < 0.5 ? '~' : '·', shade * 0.86);
      }
    }
  }
}

/**
 * Synthesizes articulated multi-head, multi-limb, and whip-tail Hydra attack animations.
 */
export function synthesizeHydraAttackFrames(
  allRebuiltFrames: RebuiltFrame[],
  attackId: string,
  flipX: boolean
): RebuiltFrame[] {
  const keyframes =
    HYDRA_ATTACK_KEYFRAMES[attackId] ?? HYDRA_ATTACK_KEYFRAMES[DEFAULT_HYDRA_ATTACK_ID];
  if (allRebuiltFrames.length === 0) return [];

  const baseRows = allRebuiltFrames[0].rows;
  const baseCols = allRebuiltFrames[0].cols;

  // Generous uniform attack canvas so 3 fanning heads + whipping tail never clip
  const marginLeft = 22;
  const marginRight = 24;
  const marginTop = 14;
  const marginBottom = 7;
  const outCols = baseCols + marginLeft + marginRight;
  const outRows = baseRows + marginTop + marginBottom;

  return keyframes.map((kf, slotIdx) => {
    const safeSrcIdx = Math.min(allRebuiltFrames.length - 1, Math.max(0, kf.sourceIdx));
    const src = allRebuiltFrames[safeSrcIdx];
    const prevKf = slotIdx > 0 ? keyframes[slotIdx - 1] : null;

    const { chars, shades, joints, overlay } = renderRiggedHydra({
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

    paintHydraVfxCanonical(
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
