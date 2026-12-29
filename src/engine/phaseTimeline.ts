import type { CreatureId } from './types';

export const BOSS_TOTAL_DURATION = 480;

export interface BossPhaseEntry {
  time: number;
  pattern: string;
  cooldown: number;
  burst: number;
  speed: number;
  sMin: number;
  sMax: number;
  text: string;
}

export interface HostGameSnapshot {
  active?: boolean;
  paused?: boolean;
  time?: number;
  timeScale?: number;
  bossHp?: number;
  bossMaxHp?: number;
  enemyHp?: number;
  enemyMaxHp?: number;
  hp?: number;
  maxHp?: number;
  boss?: {
    hp?: number;
    maxHp?: number;
    health?: number;
    maxHealth?: number;
  };
  enemies?: Array<{
    type?: string;
    id?: string;
    kind?: string;
    name?: string;
    hp?: number;
    maxHp?: number;
    health?: number;
    maxHealth?: number;
  }>;
  player?: {
    x?: number;
    y?: number;
  };
}

export interface BossPhaseClockInput {
  game: HostGameSnapshot | null | undefined;
  gameTime: number;
  prePhaseActive: boolean;
  timelineStarted: boolean;
  isBossDead: boolean;
  dt: number;
  totalDuration?: number;
}

export interface BossPhaseClockResult {
  gameTime: number;
  hpRatio: number | null;
  progressPercent: number;
  shouldReset: boolean;
  shouldStartTimedPhases: boolean;
  shouldDefeat: boolean;
}

const PHASE_TIMESTAMPS = [
  0, 25, 52, 80, 110, 138, 165, 192,
  220, 248, 276, 304, 332, 360, 390, 420,
] as const;

const PHASE_COOLDOWNS = [
  2.5, 2.8, 2.6, 2.4, 2.0, 1.8, 2.0, 1.9,
  1.9, 1.5, 1.3, 1.5, 1.3, 0.9, 0.9, 0.65,
] as const;

const PHASE_BURSTS = [
  8, 16, 14, 18, 15, 12, 22, 18,
  26, 20, 16, 28, 22, 20, 34, 26,
] as const;

const PHASE_SPEEDS = [
  1.2, 1.5, 1.8, 2.0, 2.0, 1.8, 2.3, 2.4,
  2.5, 2.8, 2.2, 2.8, 2.9, 2.5, 3.4, 3.0,
] as const;

const PHASE_SCALE_MIN = [
  0.20, 0.20, 0.24, 0.25, 0.25, 0.30, 0.30, 0.32,
  0.35, 0.35, 0.40, 0.40, 0.44, 0.52, 0.55, 0.60,
] as const;

const PHASE_SCALE_MAX = [
  0.35, 0.36, 0.40, 0.42, 0.45, 0.50, 0.50, 0.54,
  0.55, 0.60, 0.65, 0.68, 0.72, 0.82, 0.88, 0.95,
] as const;

const CREATURE_PHASE_PATTERNS: Record<CreatureId, readonly string[]> = {
  phoenix: [
    'FLAMETHROWER',
    'SOLAR_DIVE',
    'WING_FIREWALL',
    'EMBER_RAIN',
    'REVIVE_SUPERNOVA',
    'FLAMETHROWER',
    'SOLAR_DIVE',
    'ASH_CYCLONE',
    'EMBER_RAIN',
    'REVIVE_SUPERNOVA',
    'FLAMETHROWER',
    'SOLAR_DIVE',
    'WING_FIREWALL',
    'ASH_CYCLONE',
    'FLAMETHROWER',
    'REVIVE_SUPERNOVA',
  ],
  hydra: [
    'TRI_BITE',
    'VENOM_DELUGE',
    'TAIL_WHIP',
    'CLAW_STOMP',
    'TRI_BITE',
    'VENOM_DELUGE',
    'CLAW_STOMP',
    'TAIL_WHIP',
    'TRI_BITE',
    'VENOM_DELUGE',
    'CLAW_STOMP',
    'TAIL_WHIP',
    'TRI_BITE',
    'VENOM_DELUGE',
    'CLAW_STOMP',
    'TRI_BITE',
  ],
  kraken: [
    'TENTACLE_LASH',
    'INK_SPEW',
    'BARBED_SWEEP',
    'CRUSHING_COIL',
    'WHIRLPOOL',
    'TIDAL_PILLARS',
    'TENTACLE_LASH',
    'BARBED_SWEEP',
    'INK_SPEW',
    'CRUSHING_COIL',
    'WHIRLPOOL',
    'TIDAL_PILLARS',
    'TENTACLE_LASH',
    'CRUSHING_COIL',
    'WHIRLPOOL',
    'TENTACLE_LASH',
  ],
  griffin: [
    'TALON_LUNGE',
    'GALE_BLAST',
    'SKY_DIVE',
    'ROAR_BURST',
    'TALON_LUNGE',
    'GALE_BLAST',
    'SKY_DIVE',
    'ROAR_BURST',
    'TALON_LUNGE',
    'GALE_BLAST',
    'SKY_DIVE',
    'ROAR_BURST',
    'TALON_LUNGE',
    'GALE_BLAST',
    'SKY_DIVE',
    'ROAR_BURST',
  ],
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Extracts normalized remaining boss HP ratio (1 = full HP, 0 = defeated) when
 * the host game exposes explicit boss HP fields. Returns null if the host uses
 * the Purgatory time-bound HP timeline (`window.game.time`) exclusively.
 */
export function extractHostBossHpRatio(
  game: HostGameSnapshot | null | undefined
): number | null {
  if (!game || typeof game !== 'object') return null;

  if (Array.isArray(game.enemies)) {
    for (const enemy of game.enemies) {
      if (!enemy || typeof enemy !== 'object') continue;
      const tag = enemy.type ?? enemy.id ?? enemy.name ?? enemy.kind;
      if (tag === 'MIMIC_CORE') {
        const hp = typeof enemy.hp === 'number' ? enemy.hp : enemy.health;
        const maxHp =
          typeof enemy.maxHp === 'number' ? enemy.maxHp : enemy.maxHealth;
        if (
          typeof hp === 'number' &&
          typeof maxHp === 'number' &&
          Number.isFinite(hp) &&
          Number.isFinite(maxHp) &&
          maxHp > 0
        ) {
          return clamp01(hp / maxHp);
        }
      }
    }
  }

  const pairs: Array<[unknown, unknown]> = [
    [game.bossHp, game.bossMaxHp],
    [game.boss?.hp, game.boss?.maxHp],
    [game.boss?.health, game.boss?.maxHealth],
    [game.enemyHp, game.enemyMaxHp],
    [game.hp, game.maxHp],
  ];

  for (const [hp, maxHp] of pairs) {
    if (
      typeof hp === 'number' &&
      typeof maxHp === 'number' &&
      Number.isFinite(hp) &&
      Number.isFinite(maxHp) &&
      maxHp > 0
    ) {
      return clamp01(hp / maxHp);
    }
  }
  return null;
}

/**
 * Builds the 16-phase Ember Sentinel-compatible escalation schedule (0s..420s
 * across the 480s boss HP timeline) for any creature.
 */
export function buildBossPhaseSchedule(
  creature: CreatureId,
  storyPhases: readonly string[]
): BossPhaseEntry[] {
  const patterns = CREATURE_PHASE_PATTERNS[creature];
  return PHASE_TIMESTAMPS.map((time, idx) => ({
    time,
    pattern: patterns[idx % patterns.length],
    cooldown: PHASE_COOLDOWNS[idx],
    burst: PHASE_BURSTS[idx],
    speed: PHASE_SPEEDS[idx],
    sMin: PHASE_SCALE_MIN[idx],
    sMax: PHASE_SCALE_MAX[idx],
    text: storyPhases[Math.min(storyPhases.length - 1, idx)] ?? '',
  }));
}

/**
 * Resolves the active phase entry for a given HP-bound / time-bound phase clock.
 */
export function resolveActivePhase(
  phases: readonly BossPhaseEntry[],
  gameTime: number
): BossPhaseEntry {
  let active = phases[0];
  for (let i = 0; i < phases.length; i++) {
    if (gameTime >= phases[i].time) {
      active = phases[i];
    }
  }
  return active;
}

/**
 * Maps the 0..480 HP-bound timeline onto Chimera's 5 shapeshift phases (1..5):
 * Phase 1: 100%-80% HP (0-96s)
 * Phase 2:  80%-60% HP (96-192s)
 * Phase 3:  60%-40% HP (192-288s)
 * Phase 4:  40%-20% HP (288-384s)
 * Phase 5:  20%-0%  HP (384-480s)
 */
export function resolveChimeraPhaseNumber(
  gameTime: number,
  totalDuration: number = BOSS_TOTAL_DURATION
): 1 | 2 | 3 | 4 | 5 {
  const ratio = clamp01(gameTime / Math.max(1, totalDuration));
  const raw = Math.min(5, Math.floor(ratio * 5) + 1);
  return raw as 1 | 2 | 3 | 4 | 5;
}

/**
 * Pure phase-timer / HP binding resolver matching Ember Sentinel's exact
 * `window.game` sync contract AND direct boss-HP binding when HP is exposed.
 */
export function resolveBossHpPhaseClock(
  input: BossPhaseClockInput
): BossPhaseClockResult {
  const totalDuration = input.totalDuration ?? BOSS_TOTAL_DURATION;
  const g = input.game;
  const hpRatio = extractHostBossHpRatio(g);

  if (g && typeof g === 'object') {
    const isActive = g.active === true;
    const remoteTime =
      typeof g.time === 'number' && Number.isFinite(g.time) ? g.time : 0;
    const hpProgress = hpRatio !== null ? clamp01(1 - hpRatio) : null;
    const hpBoundTime = hpProgress !== null ? hpProgress * totalDuration : null;

    // Exact Ember Sentinel reset condition when game stops or rewinds to start
    if (
      !isActive ||
      (remoteTime < 0.5 &&
        (hpProgress === null || hpProgress < 0.005) &&
        (input.isBossDead || !input.prePhaseActive))
    ) {
      const shouldReset =
        input.isBossDead || !input.prePhaseActive || input.gameTime > 0;
      return {
        gameTime: 0,
        hpRatio,
        progressPercent: 0,
        shouldReset,
        shouldStartTimedPhases: false,
        shouldDefeat: false,
      };
    }

    // Advance encounter time using whichever progresses further between elapsed
    // game time and HP loss ((1 - hpRatio) * totalDuration).
    const timeElapsed = Math.max(0, remoteTime);
    const nextGameTime =
      hpBoundTime !== null
        ? Math.max(0, Math.min(totalDuration, Math.max(timeElapsed, hpBoundTime)))
        : timeElapsed;

    const shouldStartTimedPhases =
      input.prePhaseActive &&
      (timeElapsed > 0.5 || (hpProgress !== null && hpProgress > 0.005));
    const shouldDefeat = hpRatio !== null && hpRatio <= 0;

    return {
      gameTime: nextGameTime,
      hpRatio,
      progressPercent: Math.min(100, (nextGameTime / totalDuration) * 100),
      shouldReset: false,
      shouldStartTimedPhases,
      shouldDefeat,
    };
  }

  // Standalone mode (no host wrapper): advance gameTime once timed phases start
  let nextGameTime = input.gameTime;
  if (input.timelineStarted && !input.prePhaseActive && !input.isBossDead) {
    nextGameTime = Math.max(0, input.gameTime + Math.max(0, input.dt));
  }

  return {
    gameTime: nextGameTime,
    hpRatio: null,
    progressPercent: Math.min(100, (nextGameTime / totalDuration) * 100),
    shouldReset: false,
    shouldStartTimedPhases: false,
    shouldDefeat: false,
  };
}
