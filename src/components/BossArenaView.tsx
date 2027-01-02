import { useRef, useState } from 'react';
import {
  Download,
  Droplets,
  Flame,
  Layers,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import { COLOR_THEME_PRESETS, TEXT_SET_PRESETS } from '../engine/presets';
import type {
  ColorThemePreset,
  CreatureId,
  RebuildOptions,
  TextSetMode,
} from '../engine/types';

interface BossArenaViewProps {
  creature: CreatureId;
  bossHtml: string;
  bossTitle: string;
  bossSubtitle: string;
  activePresetId: string;
  options: RebuildOptions;
  textSetName: string;
  theme: ColorThemePreset;
  onSelectCreature: (creature: CreatureId) => void;
  onChangeBossTitle: (title: string) => void;
  onChangeBossSubtitle: (subtitle: string) => void;
  onSelectTextPreset: (presetId: string) => void;
  onChangeCustomChars: (chars: string) => void;
  onChangeMode: (mode: TextSetMode) => void;
  onChangeContrast: (contrast: number) => void;
  onChangeThreshold: (threshold: number) => void;
  onToggleInvert: () => void;
  onSelectTheme: (themeId: string) => void;
  onResetDefaults: () => void;
  onDownloadBossHtml: () => void;
}

type BossCommand =
  | 'FLAMETHROWER'
  | 'REVIVE_SUPERNOVA'
  | 'WING_FIREWALL'
  | 'SOLAR_DIVE'
  | 'EMBER_RAIN'
  | 'ASH_CYCLONE'
  | 'TENTACLE_LASH'
  | 'BARBED_SWEEP'
  | 'INK_SPEW'
  | 'CRUSHING_COIL'
  | 'WHIRLPOOL'
  | 'TIDAL_PILLARS'
  | 'TRI_BITE'
  | 'TAIL_WHIP'
  | 'CLAW_STOMP'
  | 'VENOM_DELUGE'
  | 'TALON_LUNGE'
  | 'GALE_BLAST'
  | 'SKY_DIVE'
  | 'ROAR_BURST'
  | 'PHASE_1'
  | 'PHASE_2'
  | 'PHASE_3'
  | 'PHASE_4'
  | 'PHASE_5'
  | 'MORPH_NEXT'
  | 'ROSE_BEAM'
  | 'WEB_TRAP'
  | 'ZIG_DASH'
  | 'COSMIC_SPIRAL'
  | 'THREAD_LASH'
  | 'HALO_BEAM'
  | 'SHARD_VOLLEY'
  | 'INK_CATACLYSM'
  | 'DELAYED_CLEAVE'
  | 'BEAST_ROAR'
  | 'DESTINED_DEATH'
  | 'CRIMSON_FLURRY'
  | 'SAND_BURROW'
  | 'MAW_DEVOUR'
  | 'SHALE_VOLLEY'
  | 'DUNE_COLLAPSE'
  | 'ABYSSAL_PULSE'
  | 'TIDAL_WAVE'
  | 'DEPTH_CHARGE'
  | 'TAIL_WHIP'
  | 'HARPOON_BARRAGE'
  | 'SPORE_CLOUD'
  | 'VINE_SLASH'
  | 'ROOT_BURST'
  | 'PETAL_STORM'
  | 'VINE_WALL'
  | 'GRID_LOCK'
  | 'HORIZON_SLASH'
  | 'DIAGONAL_CROSS'
  | 'PRISON_BOX'
  | 'LASER_BEAM'
  | 'ORBITAL_STRIKE'
  | 'RESET';

const LATTICE_OVERSEER_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'GRID_LOCK', label: 'Grid Lock', icon: Layers },
  { cmd: 'HORIZON_SLASH', label: 'Horizon Slash', icon: Wind },
  { cmd: 'DIAGONAL_CROSS', label: 'Diagonal Cross', icon: Swords },
  { cmd: 'PRISON_BOX', label: 'Prison Box', icon: Sparkles },
  { cmd: 'LASER_BEAM', label: 'Laser Beam', icon: Zap },
  { cmd: 'ORBITAL_STRIKE', label: 'Orbital Strike', icon: Flame },
];

const CALYX_OF_BONE_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'SPORE_CLOUD', label: 'Spore Cloud', icon: Sparkles },
  { cmd: 'VINE_SLASH', label: 'Vine Slash', icon: Wind },
  { cmd: 'ROOT_BURST', label: 'Root Burst', icon: Zap },
  { cmd: 'PETAL_STORM', label: 'Petal Storm', icon: Flame },
  { cmd: 'VINE_WALL', label: 'Briar Wall', icon: Layers },
];

const DEEP_CURRENT_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'ABYSSAL_PULSE', label: 'Abyssal Pulse', icon: Sparkles },
  { cmd: 'TIDAL_WAVE', label: 'Tidal Wave', icon: Waves },
  { cmd: 'DEPTH_CHARGE', label: 'Depth Charge', icon: Droplets },
  { cmd: 'TAIL_WHIP', label: 'Tail Whip', icon: Wind },
];

const SANDWORM_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'SAND_BURROW', label: 'Sand Burrow', icon: Waves },
  { cmd: 'MAW_DEVOUR', label: 'Maw Devour', icon: Flame },
  { cmd: 'SHALE_VOLLEY', label: 'Shale Volley', icon: Sparkles },
  { cmd: 'DUNE_COLLAPSE', label: 'Dune Collapse', icon: Zap },
];

const MALIKETH_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'DELAYED_CLEAVE', label: 'Delayed Cleave', icon: Swords },
  { cmd: 'BEAST_ROAR', label: 'Growling Roar', icon: Flame },
  { cmd: 'DESTINED_DEATH', label: 'Destined Death', icon: Zap },
  { cmd: 'CRIMSON_FLURRY', label: 'Triple Blade Arcs', icon: Wind },
];

const VOID_SERAPH_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'THREAD_LASH', label: 'Sacred Geometry', icon: Zap },
  { cmd: 'SHARD_VOLLEY', label: 'Itano Circus', icon: Sparkles },
  { cmd: 'HALO_BEAM', label: 'Bullet Dance', icon: Flame },
  { cmd: 'INK_CATACLYSM', label: 'Organic Ink', icon: Waves },
];

const WEB_BLOOM_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'ROSE_BEAM', label: 'Rose Beam', icon: Flame },
  { cmd: 'WEB_TRAP', label: 'Web Snare', icon: Waves },
  { cmd: 'ZIG_DASH', label: 'Thread Dash', icon: Zap },
  { cmd: 'COSMIC_SPIRAL', label: 'Cosmic Pollen', icon: Sparkles },
];

const CHIMERA_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'PHASE_1', label: 'P1 Twin', icon: Layers },
  { cmd: 'PHASE_2', label: 'P2 Twin', icon: Layers },
  { cmd: 'PHASE_3', label: 'P3 Fusion', icon: Sparkles },
  { cmd: 'PHASE_4', label: 'P4 Fusion', icon: Sparkles },
  { cmd: 'PHASE_5', label: 'P5 4-Quad', icon: Flame },
  { cmd: 'MORPH_NEXT', label: 'Morph & Attack', icon: Zap },
];

const PHOENIX_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'FLAMETHROWER', label: 'Flamethrower', icon: Flame },
  { cmd: 'REVIVE_SUPERNOVA', label: 'Revive Supernova', icon: Zap },
  { cmd: 'WING_FIREWALL', label: 'Wing Firewall', icon: Wind },
  { cmd: 'SOLAR_DIVE', label: 'Talon Cleave', icon: Swords },
  { cmd: 'EMBER_RAIN', label: 'Ember Rain', icon: Droplets },
  { cmd: 'ASH_CYCLONE', label: 'Ash Cyclone', icon: Waves },
];

const KRAKEN_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'TENTACLE_LASH', label: 'Tentacle Lash', icon: Swords },
  { cmd: 'BARBED_SWEEP', label: 'Barbed Sweep', icon: Wind },
  { cmd: 'INK_SPEW', label: 'Ink Spew', icon: Droplets },
  { cmd: 'CRUSHING_COIL', label: 'Crushing Coil', icon: Zap },
  { cmd: 'WHIRLPOOL', label: 'Whirlpool', icon: Waves },
  { cmd: 'TIDAL_PILLARS', label: 'Tidal Pillars', icon: Flame },
];

const HYDRA_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'TRI_BITE', label: 'Tri-Head Bite', icon: Swords },
  { cmd: 'TAIL_WHIP', label: 'Tail Cleave', icon: Wind },
  { cmd: 'CLAW_STOMP', label: 'Mire Split', icon: Zap },
  { cmd: 'VENOM_DELUGE', label: 'Venom Deluge', icon: Flame },
];

const GRIFFIN_TRIGGERS: Array<{
  cmd: BossCommand;
  label: string;
  icon: typeof Swords;
}> = [
  { cmd: 'TALON_LUNGE', label: 'Talon Lunge', icon: Swords },
  { cmd: 'GALE_BLAST', label: 'Gale Blast', icon: Wind },
  { cmd: 'SKY_DIVE', label: 'Sky Dive', icon: Zap },
  { cmd: 'ROAR_BURST', label: 'Roar Burst', icon: Flame },
];

export function BossArenaView({
  creature,
  bossHtml,
  bossTitle,
  bossSubtitle,
  activePresetId,
  options,
  textSetName,
  theme,
  onSelectCreature,
  onChangeBossTitle,
  onChangeBossSubtitle,
  onSelectTextPreset,
  onChangeCustomChars,
  onChangeMode,
  onChangeContrast,
  onChangeThreshold,
  onToggleInvert,
  onSelectTheme,
  onResetDefaults,
  onDownloadBossHtml,
}: BossArenaViewProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [lastTriggered, setLastTriggered] = useState<BossCommand | null>(null);
  const [showVisualsPanel, setShowVisualsPanel] = useState(true);
  const [specialBoss, setSpecialBoss] = useState<'none' | 'chimera' | 'web-bloom' | 'void-seraph' | 'black-blade' | 'sandworm' | 'deep-current' | 'calyx-of-bone' | 'lattice-overseer'>('lattice-overseer');
  const viewChimera = specialBoss === 'chimera';
  const viewWebBloom = specialBoss === 'web-bloom';
  const viewVoidSeraph = specialBoss === 'void-seraph';
  const viewBlackBlade = specialBoss === 'black-blade';
  const viewSandworm = specialBoss === 'sandworm';
  const viewDeepCurrent = specialBoss === 'deep-current';
  const viewCalyxOfBone = specialBoss === 'calyx-of-bone';
  const viewLatticeOverseer = specialBoss === 'lattice-overseer';

  const isPhoenix = creature === 'phoenix';
  const isKraken = creature === 'kraken';
  const isHydra = creature === 'hydra';
  const attackTriggers = viewLatticeOverseer
    ? LATTICE_OVERSEER_TRIGGERS
    : viewCalyxOfBone
      ? CALYX_OF_BONE_TRIGGERS
      : viewDeepCurrent
        ? DEEP_CURRENT_TRIGGERS
        : viewSandworm
          ? SANDWORM_TRIGGERS
          : viewBlackBlade
            ? MALIKETH_TRIGGERS
            : viewVoidSeraph
              ? VOID_SERAPH_TRIGGERS
              : viewWebBloom
                ? WEB_BLOOM_TRIGGERS
                : viewChimera
                  ? CHIMERA_TRIGGERS
                  : isPhoenix
                    ? PHOENIX_TRIGGERS
                    : isKraken
                      ? KRAKEN_TRIGGERS
                      : isHydra
                        ? HYDRA_TRIGGERS
                        : GRIFFIN_TRIGGERS;
  const bakedFrameCount = viewLatticeOverseer
    ? 48
    : viewCalyxOfBone
      ? 82
      : viewDeepCurrent
        ? 86
        : viewSandworm
          ? 48
          : viewBlackBlade
            ? 84
            : viewVoidSeraph
              ? 68
              : viewWebBloom
                ? 78
                : viewChimera
                  ? 56
                  : isPhoenix || isKraken || isHydra
                    ? 64
                    : 62;
  const fileSizeKb = Math.round(new Blob([bossHtml]).size / 1024);

  const sendCommand = (cmd: BossCommand) => {
    setLastTriggered(cmd === 'RESET' ? null : cmd);
    iframeRef.current?.contentWindow?.postMessage(
      { action: 'BOSS_ARENA_CMD', cmd },
      '*'
    );
  };

  const handleDownloadStaticFile = (href: string, filename: string) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <section
      aria-label="Standalone Boss File Builder and Live Arena Preview"
      className="flex flex-col rounded-lg border border-white/8 bg-[#14171E] overflow-hidden"
    >
      {/* Top Bar: Boss Branding, Actions & Wrapping Boss Selector */}
      <div className="flex flex-col gap-2.5 border-b border-white/8 px-4 py-3">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="font-display text-sm font-semibold text-[#F1F3F5]">
                {viewLatticeOverseer
                  ? 'Apiary of Ash — Lattice Overseer'
                  : viewCalyxOfBone
                    ? 'Calyx of Bone — Reliquary Overgrown'
                    : viewDeepCurrent
                      ? 'Deep Current — Limnic Leviathan'
                      : viewSandworm
                        ? 'Depthkeeper — Glass-Trench Nidhogg'
                      : viewBlackBlade
                        ? 'Maliketh — The Black Blade'
                        : viewVoidSeraph
                          ? 'Void Seraph — Choir of Severed Threads'
                          : viewWebBloom
                            ? 'Web Bloom — Entanglement Guard'
                            : viewChimera
                              ? '5-Phase Shapeshifting Chimera Encounter'
                              : 'Standalone Boss Encounter File'}
              </h1>
              <span className="font-mono text-xs tabular-nums text-[#8E99AB]">
                {viewLatticeOverseer
                  ? '48 rigged ASCII frames · 188×74 grid · 3 Live Tracking ASCII Eyes · Exact Vector Telegraphs · Emoji Icons Preserved · 48f .txt'
                  : viewCalyxOfBone
                    ? '82 rigged ASCII frames · 188×76 grid · Skeleton-Bone + Optimized asciiFlowers Mashup · 5 Banks · 48f .txt'
                    : viewDeepCurrent
                      ? '86 rigged ASCII frames · 192×74 grid · -20% sleek scale · 2× Curvisive Whiplash · Delayed-lag Ribbon Fins · 5-Phase Escalation · 48f .txt'
                      : viewSandworm
                        ? '156×66 live ASCII matrix · 4 splitting mandibles · 6 anchor cables · 28 spiny segments · 48f .txt'
                      : viewBlackBlade
                        ? '84 rigged ASCII frames · 192×68 grid · 11 skeletal bones · Giant Black Blade + Running Idle + Mane & Roar · 48f .txt'
                        : viewVoidSeraph
                          ? '68 rigged bit-faithful ASCII frames · 216×64 widescreen 16:9 grid · 16-ink Manga & Electric-Violet palette · 48f .txt'
                          : viewWebBloom
                            ? '78 sculpted 3D ASCII frames · 124×70 grid · 16-ink Cyber-Rose & Mantis palette · 48f .txt'
                            : viewChimera
                              ? '56 baked frames · 4 merged bosses · 192-particle ASCII morph · -20% icon speed'
                              : `${bakedFrameCount} baked frames · ${fileSizeKb} KB · ${textSetName} · ${theme.name}`}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#8E99AB]">
              {viewLatticeOverseer
                ? 'Evolved high-detail 3D-shaded ASCII Apiary of Ash keeping its iconic crossed halos, wax-honeycomb solar core, crimson streaming ring, 3 live player-tracking ASCII eyes, chattering mandibles, 6-feathered mechanical wings & clawed cables—with 100% vector-locked telegraphs matching every spawned fiery-gold emoji projectile across all 6 classic patterns.'
                : viewCalyxOfBone
                  ? 'Reworked Calyx of Bone fusing bleached ossuary anatomy (cracked skull, hinged mandible, vertebral spine, open ribcage & 5 femur-claw roots) with optimized chernobayv/asciiFlowers curled-tepal lilies, stamens & bone florets across Spore Cloud, Vine Slash, Root Burst, slower expanding-orbit Petal Storm, and Kraken-style stretched Briar Bump Wall.'
                  : viewDeepCurrent
                    ? 'Reworked Limnic Leviathan sculpted in ultra-detailed 16-ink bioluminescent ASCII at 20% smaller scale: 9-ray delayed-lag dorsal ribbon sail, 5-ray manta pectoral wing, twin-scythe tail fluke, 2× curvisive full-body rotating Tail Whip Splash with hydro-ribbon trail & heavy screenshakes, 100% mouth/body spawns, and slow-to-frenzied 5-phase escalation.'
                    : viewSandworm
                      ? 'Original pure-ASCII Depthkeeper Leviathan rasterized live character-by-character: 4 hinged splitting armored jaws, 3 counter-rotating spiral bore-tooth rings, molten spice-fulgurite throat, 6 undulating glass-cyan anchor cables, 28 spiny claw-ribbed segments, forked scorpion-anchor tail, and locked-telegraph Sand Burrow, Maw Devour, Shale Volley, and Dune Collapse attacks.'
                    : viewBlackBlade
                      ? 'Maliketh-inspired Black Blade encounter rigged across 11 skeletal layers from the pixel-art sprite: predatory 4-leg quadruped running idle, streaming silver mane & cape waves, hinged-jaw growling roar, and delayed-gratification giant Black Blade cleaves with golden dodge glints.'
                      : viewVoidSeraph
                        ? 'Full-screen stationary living-wallpaper manga Seraph with 9-layer rigged animations and 4 choreographed attacks: Sacred Geometry instant triangles/crescents, Itano Circus homing needle ribbons, Seraphic Rose bullet-dance formations + eye prism fan, and Organic Ink blooms + double-helix waltz.'
                        : viewWebBloom
                          ? 'Upgraded 3D sculpted ASCII Cyber-Rose Mantis with 4-tier ruffled petals, faceted eyes, twin serrated plasma scythes, 6 articulated legs, gossamer web architecture, and full Purgatory HP sync.'
                          : viewChimera
                            ? 'Merges Griffin, Hydra, Kraken & Solar Phoenix into 5 escalating phases: twin rosters (P1–P2), true ASCII character-blended 2-boss fusions with double attacks (P3–P4), and rotating 4-quadrant ASCII fusion (P5).'
                            : isPhoenix
                              ? '2× mobile-adaptive HTML arena pairing your rebuilt Solar Phoenix with a live-tracking Ember Sentinel flamethrower, curved Talon Cleave dash, Revive Supernova, and HP-bound phase timeline.'
                              : isKraken
                                ? '2× mobile-adaptive HTML arena where the Kraken’s own rigged frame tentacles detach and whiplash directly to the player’s position—zero extra attached tentacles.'
                                : isHydra
                                  ? '2× mobile-adaptive HTML arena pairing your rebuilt 3-headed Hydra with staggered tri-head serpentine snaps, scissoring jade venom streams, multiplying Mire Split pods, and HP-bound phases.'
                                  : '2× mobile-adaptive HTML arena using your rebuilt idle wing cycle, all 4 articulated limb attacks, vector-matched lane telegraphs, and HP-bound phase timeline.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              aria-pressed={showVisualsPanel}
              onClick={() => setShowVisualsPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showVisualsPanel
                  ? 'border-[#E5A93B]/65 bg-[#E5A93B]/12 text-[#F2C76E]'
                  : 'border-white/10 bg-[#181C24] text-[#D5DCE6] hover:bg-[#222733]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {viewLatticeOverseer
                  ? 'Lattice Guide'
                  : viewCalyxOfBone
                    ? 'Calyx Guide'
                    : viewDeepCurrent
                      ? 'Leviathan Guide'
                      : viewSandworm
                        ? 'Sandworm Guide'
                      : viewBlackBlade
                        ? 'Blade Guide'
                        : viewVoidSeraph
                          ? 'Seraph Guide'
                          : viewWebBloom
                            ? 'Bloom Guide'
                            : viewChimera
                              ? 'Phase Guide'
                              : 'Final HTML Visuals'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181C24] px-3 py-1.5 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733] whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#9AA5B8]" aria-hidden="true" />
              <span>Reload</span>
            </button>

            <button
              type="button"
              onClick={
                viewLatticeOverseer
                  ? () => handleDownloadStaticFile('/Lattice_Overseer.html', 'Lattice_Overseer.html')
                  : viewCalyxOfBone
                    ? () => handleDownloadStaticFile('/Calyx_of_Bone.html', 'Calyx_of_Bone.html')
                    : viewDeepCurrent
                      ? () => handleDownloadStaticFile('/Deep_Current.html', 'Deep_Current.html')
                      : viewSandworm
                        ? () => handleDownloadStaticFile('/Depthkeeper_Sandworm.html', 'Depthkeeper_Sandworm.html')
                      : viewBlackBlade
                        ? () => handleDownloadStaticFile('/Black_Blade.html', 'Black_Blade.html')
                        : viewVoidSeraph
                          ? () => handleDownloadStaticFile('/Void_Seraph.html', 'Void_Seraph.html')
                          : viewWebBloom
                            ? () => handleDownloadStaticFile('/Web_Bloom.html', 'Web_Bloom.html')
                            : viewChimera
                              ? () => handleDownloadStaticFile('/Chimera_Overlord.html', 'Chimera_Overlord.html')
                              : onDownloadBossHtml
              }
              className="inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#0E1014] transition-colors hover:bg-[#EEB954] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {viewLatticeOverseer
                  ? 'Download Lattice Overseer .html'
                  : viewCalyxOfBone
                    ? 'Download Calyx of Bone .html'
                    : viewDeepCurrent
                      ? 'Download Deep Current .html'
                      : viewSandworm
                        ? 'Download Sandworm .html'
                      : viewBlackBlade
                        ? 'Download Black Blade .html'
                        : viewVoidSeraph
                          ? 'Download Void Seraph .html'
                          : viewWebBloom
                            ? 'Download Web Bloom .html'
                            : viewChimera
                              ? 'Download Chimera .html'
                              : 'Download Boss .html'}
              </span>
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Select boss creature"
          className="flex flex-wrap items-center gap-0.5 rounded-md bg-[#0E1014] p-0.5 border border-white/8"
        >
          {(
            [
              { id: 'phoenix', label: 'Phoenix' },
              { id: 'kraken', label: 'Kraken' },
              { id: 'hydra', label: 'Hydra' },
              { id: 'griffin', label: 'Griffin' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={specialBoss === 'none' && creature === opt.id}
              onClick={() => {
                setSpecialBoss('none');
                setLastTriggered(null);
                onSelectCreature(opt.id);
              }}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                specialBoss === 'none' && creature === opt.id
                  ? 'bg-[#222733] text-[#F1F3F5]'
                  : 'text-[#8E99AB] hover:text-[#D5DCE6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={viewChimera}
            onClick={() => {
              setSpecialBoss('chimera');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewChimera
                ? 'bg-[#E5A93B]/20 text-[#F2C76E]'
                : 'text-[#C9D1DF] hover:text-[#F2C76E]'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>5-Phase Chimera</span>
          </button>
          <button
            type="button"
            aria-pressed={viewWebBloom}
            onClick={() => {
              setSpecialBoss('web-bloom');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewWebBloom
                ? 'bg-[#FF2A9D]/20 text-[#FF85C8]'
                : 'text-[#C9D1DF] hover:text-[#FF85C8]'
            }`}
          >
            <Flame className="h-3 w-3" aria-hidden="true" />
            <span>Web Bloom</span>
          </button>
          <button
            type="button"
            aria-pressed={viewVoidSeraph}
            onClick={() => {
              setSpecialBoss('void-seraph');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewVoidSeraph
                ? 'bg-[#8F4BFF]/25 text-[#D2A6FF]'
                : 'text-[#C9D1DF] hover:text-[#D2A6FF]'
            }`}
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            <span>Void Seraph</span>
          </button>
          <button
            type="button"
            aria-pressed={viewBlackBlade}
            onClick={() => {
              setSpecialBoss('black-blade');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewBlackBlade
                ? 'bg-[#EE2A34]/25 text-[#FF8C7A]'
                : 'text-[#C9D1DF] hover:text-[#FF8C7A]'
            }`}
          >
            <Swords className="h-3 w-3" aria-hidden="true" />
            <span>Black Blade</span>
          </button>
          <button
            type="button"
            aria-pressed={viewSandworm}
            onClick={() => {
              setSpecialBoss('sandworm');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewSandworm
                ? 'bg-[#CFA06C]/25 text-[#FAF0D6]'
                : 'text-[#C9D1DF] hover:text-[#FAF0D6]'
            }`}
          >
            <Waves className="h-3 w-3" aria-hidden="true" />
            <span>Depthkeeper</span>
          </button>
          <button
            type="button"
            aria-pressed={viewDeepCurrent}
            onClick={() => {
              setSpecialBoss('deep-current');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewDeepCurrent
                ? 'bg-[#00FFEE]/20 text-[#96FFFF] border border-[#00FFEE]/40'
                : 'text-[#C9D1DF] hover:text-[#96FFFF]'
            }`}
          >
            <Waves className="h-3 w-3" aria-hidden="true" />
            <span>Deep Current</span>
          </button>
          <button
            type="button"
            aria-pressed={viewCalyxOfBone}
            onClick={() => {
              setSpecialBoss('calyx-of-bone');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewCalyxOfBone
                ? 'bg-[#FF3D8E]/20 text-[#FF9ED2] border border-[#33FF66]/40'
                : 'text-[#C9D1DF] hover:text-[#FF9ED2]'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Calyx of Bone</span>
          </button>
          <button
            type="button"
            aria-pressed={viewLatticeOverseer}
            onClick={() => {
              setSpecialBoss('lattice-overseer');
              setLastTriggered(null);
            }}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              viewLatticeOverseer
                ? 'bg-[#FF9900]/22 text-[#FFCC55] border border-[#FF4422]/45'
                : 'text-[#C9D1DF] hover:text-[#FFCC55]'
            }`}
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            <span>Lattice Overseer</span>
          </button>
        </div>
      </div>

      {/* Boss Identity & Live Attack Trigger Strip */}
      <div className="flex flex-col gap-3 border-b border-white/8 bg-[#101319] px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:w-[460px]">
          <label className="flex items-center gap-2 text-xs text-[#9AA5B8]">
            <span className="shrink-0 font-medium text-[#C9D1DF]">Title</span>
            <input
              type="text"
              value={bossTitle}
              maxLength={48}
              onChange={(e) => onChangeBossTitle(e.target.value)}
              placeholder={
                isPhoenix
                  ? 'Solar Phoenix'
                  : isKraken
                    ? 'Abyssal Kraken'
                    : isHydra
                      ? 'Venom Hydra'
                      : 'Gilded Griffin'
              }
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0E1014] px-2.5 py-1.5 text-xs text-[#F1F3F5] placeholder:text-[#5F697D] focus:border-[#E5A93B] focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#9AA5B8]">
            <span className="shrink-0 font-medium text-[#C9D1DF]">Subtitle</span>
            <input
              type="text"
              value={bossSubtitle}
              maxLength={64}
              onChange={(e) => onChangeBossSubtitle(e.target.value)}
              placeholder={
                isPhoenix
                  ? 'Pyre of the Endless Rebirth'
                  : isKraken
                    ? 'Lash of the Abyssal Trench'
                    : isHydra
                      ? 'Tri-Headed Mire Sovereign'
                      : 'Sovereign of the Sun Spire'
              }
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0E1014] px-2.5 py-1.5 text-xs text-[#F1F3F5] placeholder:text-[#5F697D] focus:border-[#E5A93B] focus:outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-[#8E99AB] whitespace-nowrap">
            Test Pattern:
          </span>
          {attackTriggers.map(({ cmd, label, icon: Icon }) => {
            const isActive = lastTriggered === cmd;
            return (
              <button
                key={cmd}
                type="button"
                onClick={() => sendCommand(cmd)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[#E5A93B]/75 bg-[#E5A93B]/15 text-[#F2C76E]'
                    : 'border-white/8 bg-[#14171E] text-[#C9D1DF] hover:border-white/18 hover:text-[#F1F3F5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-[#E5A93B]" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => sendCommand('RESET')}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/8 bg-[#14171E] px-2.5 py-1.5 text-xs font-medium text-[#9AA5B8] transition-colors hover:border-white/18 hover:text-[#F1F3F5] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Main Split: Live Sandboxed Preview + Final HTML Visual Customizer */}
      <div className="flex flex-col lg:flex-row">
        <div className="relative h-[520px] min-w-0 flex-1 bg-[#04070A] lg:h-[640px]">
          {viewLatticeOverseer ? (
            <iframe
              key={`lattice-overseer-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Apiary of Ash Lattice Overseer Encounter Preview"
              src="/Lattice_Overseer.html"
              className="h-full w-full border-0 block"
            />
          ) : viewCalyxOfBone ? (
            <iframe
              key={`calyx-of-bone-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Calyx of Bone Reliquary Overgrown Encounter Preview"
              src="/Calyx_of_Bone.html"
              className="h-full w-full border-0 block"
            />
          ) : viewDeepCurrent ? (
            <iframe
              key={`deep-current-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Deep Current Limnic Leviathan Encounter Preview"
              src="/Deep_Current.html"
              className="h-full w-full border-0 block"
            />
          ) : viewSandworm ? (
            <iframe
              key={`sandworm-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Depthkeeper Shai-Hulud Dune Sandworm Encounter Preview"
              src="/Depthkeeper_Sandworm.html"
              className="h-full w-full border-0 block"
            />
          ) : viewBlackBlade ? (
            <iframe
              key={`black-blade-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Maliketh Black Blade Encounter Preview"
              src="/Black_Blade.html"
              className="h-full w-full border-0 block"
            />
          ) : viewVoidSeraph ? (
            <iframe
              key={`void-seraph-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Void Seraph Encounter Preview"
              src="/Void_Seraph.html"
              className="h-full w-full border-0 block"
            />
          ) : viewWebBloom ? (
            <iframe
              key={`web-bloom-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone Web Bloom Encounter Preview"
              src="/Web_Bloom.html"
              className="h-full w-full border-0 block"
            />
          ) : viewChimera ? (
            <iframe
              key={`chimera-${reloadNonce}`}
              ref={iframeRef}
              title="Live Standalone 5-Phase Chimera Encounter Preview"
              src="/Chimera_Overlord.html"
              className="h-full w-full border-0 block"
            />
          ) : (
            <iframe
              key={`${creature}-${reloadNonce}`}
              ref={iframeRef}
              title={`Live Standalone ${bossTitle} Encounter Preview`}
              srcDoc={bossHtml}
              className="h-full w-full border-0 block"
            />
          )}
        </div>

        {showVisualsPanel && viewLatticeOverseer && (
          <aside
            aria-label="Apiary of Ash Lattice Overseer rigged artwork guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              Evolved Apiary of Ash (188×74)
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Preserves the exact iconic silhouette of Lattice Overseer—twin crossed tilted halos, wax-honeycomb solar core, crimson streaming ring, chattering crab mandibles, 6-feathered mechanical wings, and 6 clawed circuit cables—evolved into 48 rigged 3D-shaded pure-ASCII frames with 3 live player-tracking ASCII eyes.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FFCC55]">100% Vector-Locked Telegraphs</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Every telegraph lane, origin, angle, radius, and spawn-node reticle matches the exact spawned fiery-gold emoji projectile vectors—fixing the Diagonal Cross pivot bug and Laser Beam patrol-drift offset while keeping all 6 classic emoji patterns intact.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FF6B4A]">6 Classic Emoji Patterns Preserved</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Grid Lock cross-lanes, Horizon Slash opposing waves, centered ±45° Diagonal Cross, contracting Prison Box, core-locked Laser Beam streams, and radial Orbital Strike—all firing the exact fiery-gold grid-artifact emoji sprites.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/lattice_overseer_48f.txt', 'lattice_overseer_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#FFCC55]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewCalyxOfBone && (
          <aside
            aria-label="Calyx of Bone skeleton-flower rigged artwork guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              Ossuary-Flora Mashup (asciiFlowers)
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Reworked Calyx of Bone on an uncropped 188×76 pure-ASCII grid (82 baked frames, 5 banks, 16-ink Ossuary-Blossom palette) fusing skeletal anatomy with optimized chernobayv/asciiFlowers botanical math.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FF9ED2]">Curled Lily-Rose Crown &amp; Hinged Skull</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Two-tier 18-tepal curled lily-rose mane with nectar grooves, throat spots, reaching golden-anther stamens, flanking bone-lilies, and ivory baby’s-breath florets surrounding a cracked hollow-eyed ossuary skull with an unhinging mandible.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#33FF66]">5 Reworked Thorn Garden Patterns</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Homing Spore Cloud from the unhinged skull maw, delayed-glint Briar-Bone Vine Slash, locked-circle Femur Root Burst, 20%-slower Petal Storm whose orbit range expands on every cast, and Kraken-style Briar Wall roots that stretch out as bump walls, hold while firing Spore Cloud, then retract and strike again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/calyx_of_bone_48f.txt', 'calyx_of_bone_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#33FF66]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewDeepCurrent && (
          <aside
            aria-label="Deep Current Limnic Leviathan rigged artwork guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              12-Part Sculpted Limnic Leviathan
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Reworked from Deep Current into an uncropped 192×74 pure-ASCII grid at 20% smaller arena scale with 86 baked frames across 5 animation banks and a 16-ink Abyssal Bioluminescent palette.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#96FFFF]">2× Curvisive Whiplash &amp; Ribbon Fins</div>
                <p className="mt-1 text-[#9AA5B8]">
                  9-ray arched dorsal ribbon sail with pearl tips, 5-ray manta pectoral wing, 4-ray undulating anal sail, and twin-scythe tail fluke—bending into deep C-hook coils with full-body ~120° rotation and a glowing hydro-ribbon trail.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#00FFEE]">Turn-Around Tail Whip &amp; 5-Phase Pacing</div>
                <p className="mt-1 text-[#9AA5B8]">
                  100% mouth &amp; body projectile spawns. Swims turning around to whip-splash its tail toward the player with heavy screenshakes and hydro-plumes, starting calm and readable in Phase 1 before accelerating into relentless multi-whip cataclysm in Phase 5.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/deep_current_48f.txt', 'deep_current_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#00FFEE]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewSandworm && (
          <aside
            aria-label="Depthkeeper Glass-Trench Nidhogg guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              Glass-Trench Nidhogg (Pure ASCII)
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Every organ animates independently inside a live 156×66 upright ASCII Z-buffer: 4 splitting armored mandibles, 3 counter-rotating spiral bore-tooth rings, 6 glowing cyan anchor-cables, serrated dorsal fins, paddling ventral claws, and a forked barbed tail.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#5EE8F0]">Sand Burrow &amp; Maw Devour</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Dives underground leaving swirling ASCII sinkholes, locks an exact-radius breach crater with shrinking countdown ring, and splits all 4 jaws wide while counter-rotating teeth drag glowing ASCII sand streams into its molten throat.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FFB24D]">Shale Volley &amp; Dune Collapse</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Dual 360° ASCII shrapnel spear volleys launched strictly along locked telegraph rays, plus falling ASCII monolith slabs slamming into shrinking crater warnings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/dune_sandworm_48f.txt', 'dune_sandworm_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#5EE8F0]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewBlackBlade && (
          <aside
            aria-label="Maliketh Black Blade rigged artwork guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              11-Bone Rigged Black Blade
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Segmented directly from the Maliketh pixel artwork into an uncropped 192×68 ASCII grid with 84 baked frames across 5 animation banks and a 16-ink Obsidian, Erdtree Gold, Silver Mane &amp; Destined Death Crimson palette.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FF8C7A]">Giant Blade, Running Idle, Hair &amp; Roar</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Full 215° overhead-to-ground giant blade sweeps with crimson ASCII smear trails, 4-leg predatory quadruped running idle, travelling wind-wave silver mane &amp; cape physics, and a rearing hinged-jaw growling roar.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#F5DA92]">4 Delayed-Gratification Attacks</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Delayed Cleave with trembling overhead hold &amp; golden dodge glint, Beast Clergyman Growling Roar with 5 fissure claw lanes, aerial Destined Death Sphere of Slashes, and Triple Delayed Crimson Blade Arcs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/black_blade_48f.txt', 'black_blade_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#FF8C7A]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewVoidSeraph && (
          <aside
            aria-label="Void Seraph rigged artwork guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              Bit-Faithful Rigged Manga ASCII
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Decoded directly from the uploaded illustration into a 216×64 widescreen 16:9 uncropped ASCII grid with 9 Z-layered skeletal bones and Sobel edge-tangent pen-stroke shading.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#D2A6FF]">9-Layer Articulated Anatomy</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Independent inverse-kinematics rigging for the double violet halo, tilted head &amp; glowing eye, left palm &amp; floating shard, flared winged right sleeve, crosshatched torso, waving gown, shoulder threads, and manga ink curtain.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#B47BFF]">4 Choreographed Attacks + Accurate Telegraphs</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Sacred Geometry instant triangles &amp; organic crescents with shrinking inner-contour countdowns, Itano Circus curling homing needles with launch arcs, Seraphic Rose rotating triangle/diamond bullet formations &amp; 3-ray prism fan, and Organic Ink blossoms with braided double-helix streams.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/void_seraph_48f.txt', 'void_seraph_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#D2A6FF]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewWebBloom && (
          <aside
            aria-label="Web Bloom visual upgrade guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              Sculpted 3D ASCII Anatomy
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Rebuilt from flat 2D SDF blobs into a 124×70 3D-shaded ASCII sovereign matching the character density and contour clarity of the 4 master .txt bosses.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#FF85C8]">4-Tier Sculpted Cyber-Rose</div>
                <p className="mt-1 text-[#9AA5B8]">
                  22 overlapping cupped petals with ruffled edges, radial veins, backlit neon-rose highlights, crevice ambient occlusion, and an incandescent beam chalice.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#5CF2D6]">Mantis Chitin &amp; Plasma Scythes</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Faceted triangular head with jewel eyes, plumed antennae, segmented carapace, 6 articulated legs, gossamer silk web, and serrated twin scythes across all 5 states.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDownloadStaticFile('/assets/aistudio/web_bloom_48f.txt', 'web_bloom_48f.txt')}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-[#181C24] px-3 py-2 text-xs font-medium text-[#D5DCE6] transition-colors hover:bg-[#222733]"
              >
                <Download className="h-3.5 w-3.5 text-[#5CF2D6]" aria-hidden="true" />
                <span>Download 48-Frame ASCII .txt</span>
              </button>
            </div>
          </aside>
        )}

        {showVisualsPanel && viewChimera && (
          <aside
            aria-label="5-Phase Chimera encounter guide"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
              5-Phase Shapeshift Arc
            </h2>
            <p className="text-xs leading-relaxed text-[#9AA5B8]">
              Each battle randomly shuffles Griffin, Hydra, Kraken, and Solar Phoenix across five phases with a fixed 192-particle rearranging ASCII morph engine.
            </p>
            <div className="space-y-2 text-xs">
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#F2C76E]">Phase 1 &amp; 2 · Twin Shuffled Roster</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Two random bosses headline Phase 1 and the remaining two headline Phase 2, alternating forms with rearranging ASCII particles.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#F2C76E]">Phase 3 &amp; 4 · ASCII Fusion Blends</div>
                <p className="mt-1 text-[#9AA5B8]">
                  Two random bosses melt directly into one another at the character level—overlapping ASCII glyphs and inks transition organically across the fusion zone with simultaneous double attacks.
                </p>
              </div>
              <div className="rounded-md border border-white/8 bg-[#14171E] p-2.5">
                <div className="font-semibold text-[#F2C76E]">Phase 5 · Rotating 4-Quadrant Fusion</div>
                <p className="mt-1 text-[#9AA5B8]">
                  All four bosses unite in four continuously rotating quadrants with character-level ASCII blending along every spoke and a 4-way singularity core.
                </p>
              </div>
            </div>
          </aside>
        )}

        {showVisualsPanel && specialBoss === 'none' && (
          <aside
            aria-label="Final HTML visual settings"
            data-testid="boss-visual-customizer"
            className="w-full border-t border-white/8 bg-[#101319] p-3.5 space-y-3 lg:w-[320px] lg:shrink-0 lg:border-t-0 lg:border-l lg:h-[640px] lg:overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F1F3F5]">
                Final HTML Visuals
              </h2>
              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-1 text-[11px] text-[#8E99AB] hover:text-[#F1F3F5] whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Defaults</span>
              </button>
            </div>

            {/* 1. Text Set Picker */}
            <div className="space-y-2">
              <label
                htmlFor="boss-textset-select"
                className="block text-xs font-medium text-[#C9D1DF]"
              >
                Text Set
              </label>
              <select
                id="boss-textset-select"
                value={activePresetId}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    onSelectTextPreset(e.target.value);
                  }
                }}
                className="w-full rounded-md border border-white/12 bg-[#0E1014] px-2.5 py-2 text-xs text-[#F1F3F5] focus:border-[#E5A93B] focus:outline-none"
              >
                {TEXT_SET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.samplePreview})
                  </option>
                ))}
                {activePresetId === 'custom' && (
                  <option value="custom">Custom Text Set</option>
                )}
              </select>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#9AA5B8]">Mode</span>
                <div
                  role="group"
                  aria-label="Final HTML text mapping mode"
                  className="flex items-center rounded bg-[#0E1014] p-0.5 border border-white/8"
                >
                  {(
                    [
                      { id: 'word-flow', label: 'Word Flow' },
                      { id: 'ramp', label: 'Ramp' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={options.mode === m.id}
                      onClick={() => onChangeMode(m.id)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        options.mode === m.id
                          ? 'bg-[#222733] text-[#F1F3F5]'
                          : 'text-[#8E99AB] hover:text-[#D5DCE6]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                aria-label="Custom characters or phrase for final HTML"
                value={options.mode === 'original' ? '' : options.chars}
                disabled={options.mode === 'original'}
                onChange={(e) => onChangeCustomChars(e.target.value)}
                placeholder={
                  options.mode === 'original'
                    ? 'Switch to Word Flow or Ramp to edit'
                    : 'Type phrase or glyph ramp...'
                }
                className="w-full rounded-md border border-white/12 bg-[#0E1014] px-2.5 py-1.5 font-mono text-xs text-[#F1F3F5] placeholder:text-[#5F697D] focus:border-[#E5A93B] focus:outline-none disabled:opacity-50"
              />
            </div>

            {/* 2. Ink Palette Swatches */}
            <div className="space-y-1.5 border-t border-white/8 pt-2.5">
              <span className="block text-xs font-medium text-[#C9D1DF]">
                Ink Palette &amp; Arena Color
              </span>
              <div className="grid grid-cols-1 gap-1">
                {COLOR_THEME_PRESETS.map((preset) => {
                  const isSelected = preset.id === theme.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectTheme(preset.id)}
                      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1 text-left transition-colors ${
                        isSelected
                          ? 'border-[#E5A93B]/75 bg-[#E5A93B]/10 text-[#F1F3F5]'
                          : 'border-white/6 bg-[#14171E] text-[#B8C2D3] hover:border-white/15 hover:text-[#F1F3F5]'
                      }`}
                    >
                      <span className="text-xs font-medium truncate">
                        {preset.name}
                      </span>
                      <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                        {preset.palette.map((hex) => (
                          <span
                            key={hex}
                            className="h-3 w-3 rounded-[2px] border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Shading, Trim & Invert */}
            <div className="space-y-2.5 border-t border-white/8 pt-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="boss-contrast-slider" className="text-[#C9D1DF]">
                    Shading Contrast
                  </label>
                  <span className="font-mono tabular-nums text-[#9AA5B8]">
                    {options.contrast.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="boss-contrast-slider"
                  type="range"
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={options.contrast}
                  onChange={(e) => onChangeContrast(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-[#E5A93B]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label htmlFor="boss-trim-slider" className="text-[#C9D1DF]">
                    Trim Wind Specks
                  </label>
                  <span className="font-mono tabular-nums text-[#9AA5B8]">
                    {Math.round(options.minDensityThreshold * 100)}%
                  </span>
                </div>
                <input
                  id="boss-trim-slider"
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.05}
                  value={options.minDensityThreshold}
                  onChange={(e) => onChangeThreshold(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-[#E5A93B]"
                />
              </div>

              <label className="flex items-center justify-between gap-2 text-xs text-[#C9D1DF] cursor-pointer">
                <span>Invert Luminance Ramp</span>
                <input
                  type="checkbox"
                  checked={options.invertDensity}
                  onChange={onToggleInvert}
                  className="h-4 w-4 accent-[#E5A93B]"
                />
              </label>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Bank Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#101319] px-4 py-2.5 text-[11px] text-[#8E99AB]">
        <span className="font-mono tabular-nums">
          {viewDeepCurrent
            ? 'Deep Current Banks: Idle (16f) · Tail Whip (20f) · Roar (16f) · Sweep (18f) · Barrage (16f) · 12-Part 2× Curvisive Rig'
            : viewSandworm
              ? 'Depthkeeper Nidhogg: 156×66 Live Pure-ASCII Matrix · 4 Splitting Jaws · 6 Anchor Cables · 28 Spiny Segments · Sand Burrow + Maw Devour + Shale Volley + Dune Collapse'
            : viewBlackBlade
              ? 'Black Blade Banks: Running Idle (16f) · Growling Roar (16f) · 2.5D Delayed Cleave (18f) · Destined Death (18f) · Blade Waves (16f)'
              : viewVoidSeraph
                ? 'Void Seraph Banks: Idle (16f) · Severed Threads (14f) · Crown of Oblivion (14f) · Astral Conductor (12f) · Fallen Ink (12f) · 9-Layer Skeletal Rig'
                : viewWebBloom
                  ? 'Web Bloom Banks: Idle (16f) · Rose Beam Windup/Fire (22f) · Full-Body Web Spin (16f) · Thread Dash (12f) · Cosmic Spiral (12f)'
                  : viewChimera
                    ? 'Chimera Banks: Griffin (14f) · Hydra (14f) · Kraken (14f + Frame Tentacles) · Phoenix (14f + Flamethrower/Supernova) · 192-Particle Morph'
                    : isPhoenix
                      ? 'Baked Banks: Phoenix Idle (16f) · Flamethrower (12f) · Revive Supernova (12f) · Wing Blaze (12f) · Talon Cleave (12f)'
                      : isKraken
                        ? 'Baked Banks: Kraken Idle (16f) · Tentacle Lash (12f) · Barbed Sweep (12f) · Ink Spew (12f) · Maelstrom (12f) · Frame-Rigged Whiplash'
                        : isHydra
                          ? 'Baked Banks: Hydra Idle (16f) · Tri-Head Bite (12f) · Tail Cleave (12f) · Mire Split (12f) · Venom Deluge (12f)'
                          : 'Baked Banks: Idle Wing Cycle (16f) · Talon Lunge (12f) · Gale Blast (12f) · Sky Dive (12f) · Roar Burst (10f)'}
        </span>
        <span>
          2× adaptive portrait &amp; landscape scaling · False Phoenix typewriter HUD · Click arena for SFX
        </span>
      </div>
    </section>
  );
}
