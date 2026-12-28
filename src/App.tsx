/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasJsonView } from './components/AtlasJsonView';
import { BossArenaView } from './components/BossArenaView';
import { CompareView } from './components/CompareView';
import { InspectorSidebar } from './components/InspectorSidebar';
import { SpriteSheetFullView } from './components/SpriteSheetFullView';
import { SpriteSheetStrip } from './components/SpriteSheetStrip';
import { StagePlayer } from './components/StagePlayer';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import {
  computeSpriteSheetLayout,
  generateSpriteAtlasJson,
  serializeRebuiltFramesTxt,
} from './engine/atlas';
import {
  ATTACK_PRESETS,
  DEFAULT_ATTACK_ID,
  synthesizeAttackFrames,
} from './engine/attackSynthesizer';
import { generateBossHtml } from './engine/bossHtmlGenerator';
import { renderSpriteSheetToCanvas } from './engine/canvasRenderer';
import {
  DEFAULT_HYDRA_ATTACK_ID,
  HYDRA_ATTACK_PRESETS,
  synthesizeHydraAttackFrames,
} from './engine/hydraAttackSynthesizer';
import {
  DEFAULT_KRAKEN_ATTACK_ID,
  KRAKEN_ATTACK_PRESETS,
  synthesizeKrakenAttackFrames,
} from './engine/krakenAttackSynthesizer';
import {
  DEFAULT_PHOENIX_ATTACK_ID,
  PHOENIX_ATTACK_PRESETS,
  synthesizePhoenixAttackFrames,
} from './engine/phoenixAttackSynthesizer';
import { parseGriffinTxt } from './engine/parser';
import {
  COLOR_THEME_PRESETS,
  DEFAULT_CLIP_ID,
  DEFAULT_TEXT_SET_ID,
  DEFAULT_THEME_ID,
  FRAME_CLIP_PRESETS,
  TEXT_SET_PRESETS,
} from './engine/presets';
import { advancePlaybackSlot, rebuildFrame } from './engine/remapper';
import type {
  CreatureId,
  LoopMode,
  ParsedSpriteSet,
  RebuildOptions,
  SpriteSheetConfig,
  StageBackdrop,
  TextSetMode,
} from './engine/types';

const CREATURE_ASSET_URLS: Record<CreatureId, string> = {
  phoenix: '/assets/aistudio/phoenix_865f210c.txt',
  kraken: '/assets/aistudio/kraken_7eac4235.txt',
  hydra: '/assets/aistudio/hydra_79abbedf.txt',
  griffin: '/assets/aistudio/griffin_03e9df7c.txt',
};

const CREATURE_DEFAULTS: Record<
  CreatureId,
  {
    textPresetId: string;
    themeId: string;
    attackId: string;
    bossTitle: string;
    bossSubtitle: string;
  }
> = {
  phoenix: {
    textPresetId: 'word-phoenix',
    themeId: 'solar-inferno',
    attackId: DEFAULT_PHOENIX_ATTACK_ID,
    bossTitle: 'Solar Phoenix',
    bossSubtitle: 'Pyre of the Endless Rebirth',
  },
  kraken: {
    textPresetId: 'word-kraken',
    themeId: 'abyssal-trench',
    attackId: DEFAULT_KRAKEN_ATTACK_ID,
    bossTitle: 'Abyssal Kraken',
    bossSubtitle: 'Lash of the Abyssal Trench',
  },
  hydra: {
    textPresetId: 'word-hydra',
    themeId: 'arcane-jade',
    attackId: DEFAULT_HYDRA_ATTACK_ID,
    bossTitle: 'Venom Hydra',
    bossSubtitle: 'Tri-Headed Mire Sovereign',
  },
  griffin: {
    textPresetId: DEFAULT_TEXT_SET_ID,
    themeId: DEFAULT_THEME_ID,
    attackId: DEFAULT_ATTACK_ID,
    bossTitle: 'Gilded Griffin',
    bossSubtitle: 'Sovereign of the Sun Spire',
  },
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [creature, setCreature] = useState<CreatureId>('phoenix');
  const parsedCacheRef = useRef<Partial<Record<CreatureId, ParsedSpriteSet>>>({});
  const [parsedSet, setParsedSet] = useState<ParsedSpriteSet | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');

  // Text rebuild state (defaults to Phoenix Solar Flow + Solar Inferno)
  const initialDefaults = CREATURE_DEFAULTS.phoenix;
  const defaultPreset =
    TEXT_SET_PRESETS.find((p) => p.id === initialDefaults.textPresetId) ??
    TEXT_SET_PRESETS[0];
  const [activePresetId, setActivePresetId] = useState<string>(defaultPreset.id);
  const [rebuildOptions, setRebuildOptions] = useState<RebuildOptions>({
    mode: defaultPreset.mode,
    chars: defaultPreset.chars,
    contrast: 1.15,
    invertDensity: false,
    minDensityThreshold: 0,
    flipX: false,
  });

  // Theme & stage view state
  const [themeId, setThemeId] = useState<string>(initialDefaults.themeId);
  const [backdrop, setBackdrop] = useState<StageBackdrop>('stage');
  const [onionSkin, setOnionSkin] = useState(false);
  const [showGroundGuide, setShowGroundGuide] = useState(true);
  const [showHitbox, setShowHitbox] = useState(false);
  const [showRig, setShowRig] = useState(false);

  // Animation clip & attack synthesis state
  const defaultAttack =
    PHOENIX_ATTACK_PRESETS.find((a) => a.id === initialDefaults.attackId) ??
    PHOENIX_ATTACK_PRESETS[0];
  const defaultClip =
    FRAME_CLIP_PRESETS.find((c) => c.id === DEFAULT_CLIP_ID) ?? FRAME_CLIP_PRESETS[0];

  const [animationKind, setAnimationKind] = useState<'attack' | 'clip'>('attack');
  const [activeAttackId, setActiveAttackId] = useState<string>(defaultAttack.id);
  const [activeClipId, setActiveClipId] = useState<string>(defaultClip.id);
  const [selectedIndices, setSelectedIndices] = useState<number[]>(
    defaultClip.frameIndices
  );
  const [isCustomSelection, setIsCustomSelection] = useState(false);

  const [isPlaying, setIsPlaying] = useState(true);
  const [fps, setFps] = useState(defaultAttack.recommendedFps);
  const [loopMode, setLoopMode] = useState<LoopMode>('loop');
  const [activeSlot, setActiveSlot] = useState(0);
  const directionRef = useRef<1 | -1>(1);

  // Sprite sheet export configuration
  const [sheetConfig, setSheetConfig] = useState<SpriteSheetConfig>({
    columns: 4,
    cellFontSize: 6,
    padding: 8,
    showGrid: true,
    showFrameNumbers: false,
    transparentBg: true,
  });

  const [bossTitle, setBossTitle] = useState(initialDefaults.bossTitle);
  const [bossSubtitle, setBossSubtitle] = useState(initialDefaults.bossSubtitle);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  // Load and parse active creature source frames (with client-side memo cache)
  const loadCreatureSource = useCallback(async (targetCreature: CreatureId) => {
    const cached = parsedCacheRef.current[targetCreature];
    if (cached) {
      setParsedSet(cached);
      setLoadError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(CREATURE_ASSET_URLS[targetCreature]);
      if (!res.ok) {
        throw new Error(`Could not load ${targetCreature} source (${res.status})`);
      }
      const raw = await res.text();
      const parsed = parseGriffinTxt(raw);
      if (parsed.frames.length === 0) {
        throw new Error(`No animation frames found in ${targetCreature} source file.`);
      }
      parsedCacheRef.current[targetCreature] = parsed;
      setParsedSet(parsed);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : `Failed to load ${targetCreature} frames.`
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCreatureSource(creature);
  }, [creature, loadCreatureSource]);

  const activeTheme = useMemo(
    () =>
      COLOR_THEME_PRESETS.find((t) => t.id === themeId) ?? COLOR_THEME_PRESETS[0],
    [themeId]
  );

  const activePreset = useMemo(
    () => TEXT_SET_PRESETS.find((p) => p.id === activePresetId) ?? null,
    [activePresetId]
  );

  const textSetName = activePreset
    ? activePreset.name
    : rebuildOptions.mode === 'word-flow'
      ? 'Custom Word Flow'
      : 'Custom Glyph Ramp';

  const currentAttackPresets = useMemo(
    () =>
      creature === 'phoenix'
        ? PHOENIX_ATTACK_PRESETS
        : creature === 'kraken'
          ? KRAKEN_ATTACK_PRESETS
          : creature === 'hydra'
            ? HYDRA_ATTACK_PRESETS
            : ATTACK_PRESETS,
    [creature]
  );

  const activeAttackPreset = useMemo(
    () =>
      currentAttackPresets.find((a) => a.id === activeAttackId) ??
      currentAttackPresets[0],
    [currentAttackPresets, activeAttackId]
  );

  const clipName = useMemo(() => {
    if (animationKind === 'attack') {
      return activeAttackPreset.name;
    }
    if (isCustomSelection) {
      return `Custom Set (${selectedIndices.length} frames)`;
    }
    return (
      FRAME_CLIP_PRESETS.find((c) => c.id === activeClipId)?.name ??
      'Sprite Sheet Cycle'
    );
  }, [
    animationKind,
    activeAttackPreset.name,
    activeClipId,
    isCustomSelection,
    selectedIndices.length,
  ]);

  // Rebuild all 48 frames deterministically whenever rebuild options change
  const allRebuiltFrames = useMemo(() => {
    if (!parsedSet) return [];
    return parsedSet.frames.map((frame) => rebuildFrame(frame, rebuildOptions));
  }, [parsedSet, rebuildOptions]);

  // Canonical right-facing rebuilt frames used when baking the standalone Boss HTML
  const canonicalBossRebuiltFrames = useMemo(() => {
    if (!parsedSet) return [];
    if (!rebuildOptions.flipX) return allRebuiltFrames;
    const canonicalOpts = { ...rebuildOptions, flipX: false };
    return parsedSet.frames.map((frame) => rebuildFrame(frame, canonicalOpts));
  }, [parsedSet, rebuildOptions, allRebuiltFrames]);

  // Lazily bake the standalone Boss HTML when the Boss File tab is active
  const bossHtml = useMemo(() => {
    if (activeTab !== 'boss' || canonicalBossRebuiltFrames.length === 0) return '';
    return generateBossHtml({
      creature,
      allRebuiltFrames: canonicalBossRebuiltFrames,
      theme: activeTheme,
      textSetName,
      bossTitle,
      bossSubtitle,
    });
  }, [
    activeTab,
    creature,
    canonicalBossRebuiltFrames,
    activeTheme,
    textSetName,
    bossTitle,
    bossSubtitle,
  ]);

  // Active frames: either synthesized attack animation or curated idle cycle
  const activeFrames = useMemo(() => {
    if (allRebuiltFrames.length === 0) return [];
    if (animationKind === 'attack') {
      if (creature === 'phoenix') {
        return synthesizePhoenixAttackFrames(
          allRebuiltFrames,
          activeAttackPreset.id,
          rebuildOptions.flipX
        );
      }
      if (creature === 'kraken') {
        return synthesizeKrakenAttackFrames(
          allRebuiltFrames,
          activeAttackPreset.id,
          rebuildOptions.flipX
        );
      }
      if (creature === 'hydra') {
        return synthesizeHydraAttackFrames(
          allRebuiltFrames,
          activeAttackPreset.id,
          rebuildOptions.flipX
        );
      }
      return synthesizeAttackFrames(
        allRebuiltFrames,
        activeAttackPreset.id,
        rebuildOptions.flipX
      );
    }
    return selectedIndices
      .map((idx) => allRebuiltFrames[idx])
      .filter((f): f is NonNullable<typeof f> => Boolean(f));
  }, [
    allRebuiltFrames,
    animationKind,
    creature,
    activeAttackPreset.id,
    rebuildOptions.flipX,
    selectedIndices,
  ]);

  // Original frame for side-by-side Compare view
  const safeSlot = Math.min(activeSlot, Math.max(0, activeFrames.length - 1));
  const currentSourceIndex = activeFrames[safeSlot]?.id ?? 0;

  const currentOriginalFrame = useMemo(() => {
    if (!parsedSet) return null;
    const rawFrame = parsedSet.frames[currentSourceIndex];
    if (!rawFrame) return null;
    return rebuildFrame(rawFrame, {
      mode: 'original',
      chars: '',
      contrast: 1.0,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: rebuildOptions.flipX,
    });
  }, [parsedSet, currentSourceIndex, rebuildOptions.flipX]);

  // Sprite sheet pixel layout & JSON atlas (uses activeFrames grid dimensions for expanded attack frames)
  const sheetLayout = useMemo(() => {
    const cols = activeFrames[0]?.cols ?? parsedSet?.cols ?? 118;
    const rows = activeFrames[0]?.rows ?? parsedSet?.rows ?? 54;
    return computeSpriteSheetLayout(
      activeFrames.length,
      cols,
      rows,
      sheetConfig,
      activeFrames.map((f) => f.id)
    );
  }, [activeFrames, parsedSet, sheetConfig]);

  const atlasJson = useMemo(
    () =>
      generateSpriteAtlasJson({
        layout: sheetLayout,
        frames: activeFrames,
        clipName,
        fps,
        loopMode,
        presetName: textSetName,
        mode: rebuildOptions.mode,
        charset:
          rebuildOptions.mode === 'original'
            ? '(original 59-char source)'
            : rebuildOptions.chars,
      }),
    [sheetLayout, activeFrames, clipName, fps, loopMode, textSetName, rebuildOptions]
  );

  // Playback timer honoring per-frame durationScale (e.g., attack impact hitstop)
  useEffect(() => {
    if (!isPlaying || activeFrames.length <= 1) return;
    const scale = activeFrames[safeSlot]?.durationScale ?? 1;
    const delayMs = Math.max(
      24,
      Math.round((1000 / Math.max(1, fps)) * scale)
    );
    const timer = window.setTimeout(() => {
      setActiveSlot((prev) => {
        const { nextSlot, nextDirection } = advancePlaybackSlot(
          prev,
          activeFrames.length,
          loopMode,
          directionRef.current
        );
        directionRef.current = nextDirection;
        return nextSlot;
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isPlaying, fps, loopMode, safeSlot, activeFrames]);

  // Keyboard shortcuts for Space (play/pause) and ArrowLeft/ArrowRight (step)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setActiveSlot((s) =>
          activeFrames.length > 0 ? (s + 1) % activeFrames.length : 0
        );
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setActiveSlot((s) =>
          activeFrames.length > 0
            ? (s - 1 + activeFrames.length) % activeFrames.length
            : 0
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeFrames.length]);

  // Handlers
  const handleSelectCreature = (nextCreature: CreatureId) => {
    if (nextCreature === creature) return;
    const defs = CREATURE_DEFAULTS[nextCreature];
    const preset =
      TEXT_SET_PRESETS.find((p) => p.id === defs.textPresetId) ?? TEXT_SET_PRESETS[0];
    const presetsList =
      nextCreature === 'phoenix'
        ? PHOENIX_ATTACK_PRESETS
        : nextCreature === 'kraken'
          ? KRAKEN_ATTACK_PRESETS
          : nextCreature === 'hydra'
            ? HYDRA_ATTACK_PRESETS
            : ATTACK_PRESETS;
    const firstAtk =
      presetsList.find((a) => a.id === defs.attackId) ?? presetsList[0];

    setCreature(nextCreature);
    setActivePresetId(preset.id);
    setRebuildOptions((prev) => ({
      ...prev,
      mode: preset.mode,
      chars: preset.chars,
    }));
    setThemeId(defs.themeId);
    setBossTitle(defs.bossTitle);
    setBossSubtitle(defs.bossSubtitle);
    setAnimationKind('attack');
    setActiveAttackId(firstAtk.id);
    setFps(firstAtk.recommendedFps);
    setActiveSlot(0);
    directionRef.current = 1;
    setIsPlaying(true);
    setSheetConfig((prev) => ({ ...prev, columns: 4 }));
  };

  const handleSelectTextPreset = (presetId: string) => {
    const found = TEXT_SET_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setRebuildOptions((prev) => ({
      ...prev,
      mode: found.mode,
      chars: found.chars,
    }));
  };

  const handleChangeCustomChars = (chars: string) => {
    setActivePresetId('custom');
    setRebuildOptions((prev) => ({
      ...prev,
      mode: prev.mode === 'original' ? 'word-flow' : prev.mode,
      chars,
    }));
  };

  const handleChangeMode = (mode: TextSetMode) => {
    setActivePresetId('custom');
    setRebuildOptions((prev) => ({
      ...prev,
      mode,
      chars:
        prev.chars.trim().length > 0
          ? prev.chars
          : mode === 'word-flow'
            ? creature === 'phoenix'
              ? 'PHOENIX·FLAME·ASH·REBIRTH·NOVA·PYRE·'
              : creature === 'kraken'
                ? 'KRAKEN·TIDE·LASH·INK·COIL·ABYSS·'
                : creature === 'hydra'
                  ? 'HYDRA·FANG·COIL·VENOM·'
                  : 'GRIFFIN·WING·CLAW·GOLD·'
            : '·∙░▒▓█',
    }));
  };

  const handleSelectAttack = (attackId: string) => {
    const atk =
      currentAttackPresets.find((a) => a.id === attackId) ??
      currentAttackPresets[0];
    if (!atk) return;
    setAnimationKind('attack');
    setActiveAttackId(atk.id);
    setFps(atk.recommendedFps);
    setActiveSlot(0);
    directionRef.current = 1;
    setIsPlaying(true);
    setSheetConfig((prev) => ({
      ...prev,
      columns: atk.frameCount === 10 ? 5 : 4,
    }));
  };

  const handleTriggerAttack = () => {
    setAnimationKind('attack');
    setActiveSlot(0);
    directionRef.current = 1;
    setIsPlaying(true);
  };

  const handleSelectClip = (clipId: string) => {
    const clip = FRAME_CLIP_PRESETS.find((c) => c.id === clipId);
    if (!clip) return;
    setAnimationKind('clip');
    setActiveClipId(clip.id);
    setSelectedIndices(clip.frameIndices);
    setIsCustomSelection(false);
    setFps(clip.recommendedFps);
    setActiveSlot(0);
    // Pick a clean matching column count
    const suggestedCols =
      clip.frameIndices.length === 8
        ? 4
        : clip.frameIndices.length === 12
          ? 4
          : clip.frameIndices.length === 48
            ? 8
            : 4;
    setSheetConfig((prev) => ({ ...prev, columns: suggestedCols }));
  };

  const handleToggleSourceFrame = (sourceIdx: number) => {
    setAnimationKind('clip');
    setSelectedIndices((prev) => {
      const exists = prev.includes(sourceIdx);
      if (exists && prev.length <= 1) return prev; // Keep at least 1 frame
      const next = exists
        ? prev.filter((id) => id !== sourceIdx)
        : [...prev, sourceIdx].sort((a, b) => a - b);
      setActiveSlot((slot) => Math.min(slot, Math.max(0, next.length - 1)));
      return next;
    });
    setIsCustomSelection(true);
  };

  const handleCycleLoopMode = () => {
    setLoopMode((prev) =>
      prev === 'loop' ? 'ping-pong' : prev === 'ping-pong' ? 'reverse' : 'loop'
    );
  };

  const handleResetDefaults = () => {
    const defs = CREATURE_DEFAULTS[creature];
    const preset =
      TEXT_SET_PRESETS.find((p) => p.id === defs.textPresetId) ?? TEXT_SET_PRESETS[0];
    setActivePresetId(preset.id);
    setRebuildOptions({
      mode: preset.mode,
      chars: preset.chars,
      contrast: 1.15,
      invertDensity: false,
      minDensityThreshold: 0,
      flipX: false,
    });
    setThemeId(defs.themeId);
    setBossTitle(defs.bossTitle);
    setBossSubtitle(defs.bossSubtitle);
    handleSelectAttack(defs.attackId);
    setBackdrop('stage');
    setOnionSkin(false);
    setShowHitbox(false);
    setShowRig(false);
    flashStatus(`Restored default ${creature} attack build.`);
  };

  const exportSlug =
    animationKind === 'attack'
      ? `${creature}-${activeAttackPreset.id}-${activeFrames.length}f`
      : `${creature}-spritesheet-${activeFrames.length}f`;

  const handleExportPng = () => {
    if (activeFrames.length === 0) return;
    const offscreen = document.createElement('canvas');
    renderSpriteSheetToCanvas(
      offscreen,
      activeFrames,
      sheetLayout,
      activeTheme,
      sheetConfig
    );
    offscreen.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(blob, `${exportSlug}.png`);
      flashStatus(
        `Exported ${sheetLayout.sheetWidth}×${sheetLayout.sheetHeight}px PNG.`
      );
    }, 'image/png');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(atlasJson, null, 2)], {
      type: 'application/json',
    });
    triggerDownload(blob, `${exportSlug}-atlas.json`);
    flashStatus('Exported sprite sheet JSON atlas.');
  };

  const handleExportTxt = () => {
    const content = serializeRebuiltFramesTxt(activeFrames);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${exportSlug}.txt`);
    flashStatus('Exported rebuilt text frames (.txt).');
  };

  const handleExportBossHtml = () => {
    if (canonicalBossRebuiltFrames.length === 0) return;
    const html =
      bossHtml ||
      generateBossHtml({
        creature,
        allRebuiltFrames: canonicalBossRebuiltFrames,
        theme: activeTheme,
        textSetName,
        bossTitle,
        bossSubtitle,
      });
    const fallbackSlug =
      creature === 'phoenix'
        ? 'Solar_Phoenix'
        : creature === 'kraken'
          ? 'Abyssal_Kraken'
          : creature === 'hydra'
            ? 'Venom_Hydra'
            : 'Gilded_Griffin';
    const safeSlug =
      bossTitle
        .trim()
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || fallbackSlug;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, `${safeSlug}.html`);
    flashStatus(`Exported standalone ${safeSlug}.html boss file.`);
  };

  return (
    <div className="min-h-screen bg-[#0E1014] text-[#F1F3F5] flex flex-col">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onExportPng={handleExportPng}
        exportDisabled={loading || activeFrames.length === 0}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        {loading ? (
          <div className="flex min-h-[460px] items-center justify-center rounded-lg border border-white/8 bg-[#14171E]">
            <p className="text-sm text-[#9AA5B8]">
              Parsing 48 {creature} frames and synthesizing articulated attack sequences...
            </p>
          </div>
        ) : loadError ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-lg border border-white/8 bg-[#14171E] p-6 text-center">
            <p className="text-sm font-medium text-[#F1F3F5]">{loadError}</p>
            <button
              type="button"
              onClick={() => loadCreatureSource(creature)}
              className="rounded-md bg-[#E5A93B] px-4 py-2 text-xs font-semibold text-[#0E1014] hover:bg-[#EEB954]"
            >
              Retry Loading Source
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'studio' && (
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
                <div className="min-w-0 flex-1 space-y-5">
                  <StagePlayer
                    frames={activeFrames}
                    activeSlot={safeSlot}
                    isPlaying={isPlaying}
                    fps={fps}
                    loopMode={loopMode}
                    flipX={rebuildOptions.flipX}
                    onionSkin={onionSkin}
                    showGroundGuide={showGroundGuide}
                    showHitbox={showHitbox}
                    showRig={showRig}
                    isAttackMode={animationKind === 'attack'}
                    attackPresets={currentAttackPresets}
                    activeAttackId={activeAttackPreset.id}
                    backdrop={backdrop}
                    theme={activeTheme}
                    textSetName={textSetName}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    onStepPrev={() => {
                      setIsPlaying(false);
                      setActiveSlot((s) =>
                        (s - 1 + activeFrames.length) % activeFrames.length
                      );
                    }}
                    onStepNext={() => {
                      setIsPlaying(false);
                      setActiveSlot((s) => (s + 1) % activeFrames.length);
                    }}
                    onSeekSlot={(slot) => {
                      setIsPlaying(false);
                      setActiveSlot(slot);
                    }}
                    onChangeFps={setFps}
                    onCycleLoopMode={handleCycleLoopMode}
                    onToggleFlipX={() =>
                      setRebuildOptions((prev) => ({
                        ...prev,
                        flipX: !prev.flipX,
                      }))
                    }
                    onToggleOnionSkin={() => setOnionSkin((o) => !o)}
                    onToggleGroundGuide={() => setShowGroundGuide((g) => !g)}
                    onToggleHitbox={() => setShowHitbox((h) => !h)}
                    onToggleRig={() => setShowRig((r) => !r)}
                    onSelectAttack={handleSelectAttack}
                    onTriggerAttack={handleTriggerAttack}
                    onChangeBackdrop={setBackdrop}
                  />

                  <SpriteSheetStrip
                    activeFrames={activeFrames}
                    allRebuiltFrames={allRebuiltFrames}
                    selectedIndices={selectedIndices}
                    activeSlot={safeSlot}
                    theme={activeTheme}
                    clipName={clipName}
                    isAttackMode={animationKind === 'attack'}
                    onSelectSlot={(slot) => {
                      setIsPlaying(false);
                      setActiveSlot(slot);
                    }}
                    onToggleSourceFrame={handleToggleSourceFrame}
                    onOpenFullSheet={() => setActiveTab('sheet')}
                  />
                </div>

                <InspectorSidebar
                  creature={creature}
                  activePresetId={activePresetId}
                  options={rebuildOptions}
                  theme={activeTheme}
                  animationKind={animationKind}
                  attackPresets={currentAttackPresets}
                  activeAttackId={activeAttackPreset.id}
                  activeClipId={activeClipId}
                  isCustomSelection={isCustomSelection}
                  sheetColumns={sheetConfig.columns}
                  layout={sheetLayout}
                  statusMessage={statusMessage}
                  onSelectCreature={handleSelectCreature}
                  onSelectTextPreset={handleSelectTextPreset}
                  onChangeCustomChars={handleChangeCustomChars}
                  onChangeMode={handleChangeMode}
                  onChangeContrast={(contrast) =>
                    setRebuildOptions((prev) => ({ ...prev, contrast }))
                  }
                  onChangeThreshold={(minDensityThreshold) =>
                    setRebuildOptions((prev) => ({
                      ...prev,
                      minDensityThreshold,
                    }))
                  }
                  onToggleInvert={() =>
                    setRebuildOptions((prev) => ({
                      ...prev,
                      invertDensity: !prev.invertDensity,
                    }))
                  }
                  onSelectTheme={setThemeId}
                  onSelectAttack={handleSelectAttack}
                  onSelectClip={handleSelectClip}
                  onChangeColumns={(columns) =>
                    setSheetConfig((prev) => ({ ...prev, columns }))
                  }
                  onResetDefaults={handleResetDefaults}
                  onExportPng={handleExportPng}
                  onExportJson={handleExportJson}
                  onExportTxt={handleExportTxt}
                  onExportBossHtml={handleExportBossHtml}
                />
              </div>
            )}

            {activeTab === 'sheet' && (
              <SpriteSheetFullView
                frames={activeFrames}
                layout={sheetLayout}
                config={sheetConfig}
                theme={activeTheme}
                activeSlot={safeSlot}
                isPlaying={isPlaying}
                clipName={clipName}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSelectSlot={(slot) => {
                  setIsPlaying(false);
                  setActiveSlot(slot);
                }}
                onChangeConfig={(patch) =>
                  setSheetConfig((prev) => ({ ...prev, ...patch }))
                }
                onExportPng={handleExportPng}
                onExportJson={handleExportJson}
                onExportTxt={handleExportTxt}
              />
            )}

            {activeTab === 'compare' && (
              <CompareView
                originalFrame={currentOriginalFrame}
                rebuiltFrame={activeFrames[safeSlot] ?? null}
                activeSlot={safeSlot}
                totalSlots={activeFrames.length}
                isPlaying={isPlaying}
                textSetName={textSetName}
                charsetSummary={
                  rebuildOptions.mode === 'original'
                    ? 'Original 59-char source'
                    : rebuildOptions.chars || 'Default ramp'
                }
                theme={activeTheme}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onSeekSlot={(slot) => {
                  setIsPlaying(false);
                  setActiveSlot(slot);
                }}
              />
            )}

            {activeTab === 'atlas' && (
              <AtlasJsonView
                atlas={atlasJson}
                activeFrame={activeFrames[safeSlot] ?? null}
                onExportJson={handleExportJson}
                onExportTxt={handleExportTxt}
              />
            )}

            {activeTab === 'boss' && (
              <BossArenaView
                creature={creature}
                bossHtml={bossHtml}
                bossTitle={bossTitle}
                bossSubtitle={bossSubtitle}
                activePresetId={activePresetId}
                options={rebuildOptions}
                textSetName={textSetName}
                theme={activeTheme}
                onSelectCreature={handleSelectCreature}
                onChangeBossTitle={setBossTitle}
                onChangeBossSubtitle={setBossSubtitle}
                onSelectTextPreset={handleSelectTextPreset}
                onChangeCustomChars={handleChangeCustomChars}
                onChangeMode={handleChangeMode}
                onChangeContrast={(contrast) =>
                  setRebuildOptions((prev) => ({ ...prev, contrast }))
                }
                onChangeThreshold={(minDensityThreshold) =>
                  setRebuildOptions((prev) => ({
                    ...prev,
                    minDensityThreshold,
                  }))
                }
                onToggleInvert={() =>
                  setRebuildOptions((prev) => ({
                    ...prev,
                    invertDensity: !prev.invertDensity,
                  }))
                }
                onSelectTheme={setThemeId}
                onResetDefaults={handleResetDefaults}
                onDownloadBossHtml={handleExportBossHtml}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
