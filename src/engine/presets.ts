import type { ColorThemePreset, FrameClipPreset, TextSetPreset } from './types';

export const TEXT_SET_PRESETS: TextSetPreset[] = [
  {
    id: 'word-griffin',
    name: 'Mythic Word Flow',
    description: 'Rebuilds the sprite silhouette out of repeating heraldic words shaded by density.',
    mode: 'word-flow',
    chars: 'GRIFFIN·WING·CLAW·GOLD·SKY·CROWN·',
    samplePreview: 'GRIFFIN·',
  },
  {
    id: 'word-phoenix',
    name: 'Phoenix Solar Flow',
    description: 'Weaves solar pyre and rebirth runes across wings, flame crest, and supernova tail plumes.',
    mode: 'word-flow',
    chars: 'PHOENIX·FLAME·ASH·REBIRTH·NOVA·PYRE·',
    samplePreview: 'PHOENIX·',
  },
  {
    id: 'word-kraken',
    name: 'Kraken Abyss Flow',
    description: 'Weaves abyssal trench runes across the mantle, beak, curling tentacles, and whirlpool base.',
    mode: 'word-flow',
    chars: 'KRAKEN·TIDE·LASH·INK·COIL·ABYSS·',
    samplePreview: 'KRAKEN·',
  },
  {
    id: 'word-hydra',
    name: 'Hydra Venom Flow',
    description: 'Weaves draconic serpent text across every head, scale, claw, and coiled tail.',
    mode: 'word-flow',
    chars: 'HYDRA·FANG·COIL·VENOM·TAIL·SCALE·',
    samplePreview: 'HYDRA·',
  },
  {
    id: 'pixel-blocks',
    name: 'Pixel Blocks',
    description: 'Retro 6-tone Unicode shading blocks for crisp 2D roguelike sprite textures.',
    mode: 'ramp',
    chars: '·∙░▒▓█',
    samplePreview: '·∙░▒▓█',
  },
  {
    id: 'braille-stipple',
    name: 'Braille Stipple',
    description: 'High-detail 9-step Braille dot-matrix stippling for fine plumage gradients.',
    mode: 'ramp',
    chars: '⠁⠂⠃⠇⠏⠟⠿⡿⣿',
    samplePreview: '⠁⠃⠇⠟⠿⣿',
  },
  {
    id: 'hellenic-glyphs',
    name: 'Hellenic Glyphs',
    description: 'Classical Greek lettering mapped from delicate strokes to heavy Ω cores.',
    mode: 'ramp',
    chars: '·ιτνσεπδθφψΩ',
    samplePreview: 'ιτνσεδθΩ',
  },
  {
    id: 'geometric-facets',
    name: 'Geometric Facets',
    description: 'Diamond and crystal polygon glyphs for stylized fantasy sprites.',
    mode: 'ramp',
    chars: '·∙◦○◊◈◆■',
    samplePreview: '·◦○◊◈◆■',
  },
  {
    id: 'blueprint-lines',
    name: 'Drafting Lattice',
    description: 'Architectural box-drawing strokes forming a clean technical sprite grid.',
    mode: 'ramp',
    chars: '·-─┼╪╬█',
    samplePreview: '·-─┼╪╬█',
  },
  {
    id: 'binary-matrix',
    name: 'Binary Stream',
    description: 'Repeating binary bitstream encoding "GRIFFIN" across every animated wingbeat.',
    mode: 'word-flow',
    chars: '01000111010100100100100101000110010001100100100101001110',
    samplePreview: '01001101',
  },
  {
    id: 'minimal-ascii',
    name: 'Clean Minimal ASCII',
    description: 'Distilled 9-glyph ASCII density ramp stripping away the raw 66-char noise.',
    mode: 'ramp',
    chars: '.:-=+*#%@',
    samplePreview: '.:-=+*#%@',
  },
  {
    id: 'original-source',
    name: 'Original Source',
    description: 'Unmodified 66-character source text from the attached griffin file.',
    mode: 'original',
    chars: '',
    samplePreview: 'J#&Q@M=%',
  },
];

export const COLOR_THEME_PRESETS: ColorThemePreset[] = [
  {
    id: 'solar-inferno',
    name: 'Solar Inferno',
    stageBg: '#120504',
    isLight: false,
    palette: ['#7C1B0E', '#D93D1A', '#FF832B', '#FFF0A8'],
  },
  {
    id: 'abyssal-trench',
    name: 'Abyssal Trench',
    stageBg: '#040C12',
    isLight: false,
    palette: ['#0F4C5C', '#0098A6', '#2EE6D6', '#C8FFF6'],
  },
  {
    id: 'crimson-bay',
    name: 'Crimson Kamuy',
    stageBg: '#12040A',
    isLight: false,
    palette: ['#6B1228', '#B81D40', '#FF3B59', '#FFD06A'],
  },
  {
    id: 'arcane-jade',
    name: 'Hydra Jade',
    stageBg: '#08130E',
    isLight: false,
    palette: ['#18543B', '#259E6A', '#4CE69A', '#D6FFF0'],
  },
  {
    id: 'gilded-heraldry',
    name: 'Gilded Heraldry',
    stageBg: '#0D0F14',
    isLight: false,
    palette: ['#5A4D39', '#A87D3B', '#E5B24C', '#FFF0C2'],
  },
  {
    id: 'ivory-woodcut',
    name: 'Ivory Woodcut',
    stageBg: '#0F1116',
    isLight: false,
    palette: ['#4D5768', '#8996AB', '#CBD5E1', '#F8FAFC'],
  },
  {
    id: 'ember-forge',
    name: 'Ember Forge',
    stageBg: '#140D0E',
    isLight: false,
    palette: ['#6B3128', '#BF4E34', '#F28144', '#FFE2AB'],
  },
  {
    id: 'parchment-ink',
    name: 'Manuscript Ink',
    stageBg: '#EDE5D4',
    isLight: true,
    palette: ['#A99B84', '#6E5E4B', '#3B3025', '#14100C'],
  },
];

function range(start: number, endInclusive: number, step = 1): number[] {
  const out: number[] = [];
  for (let i = start; i <= endInclusive; i += step) {
    out.push(i);
  }
  return out;
}

export const FRAME_CLIP_PRESETS: FrameClipPreset[] = [
  {
    id: 'cycle-16',
    name: '16-Frame Wing Cycle',
    shortLabel: '16-Frame Cycle',
    description: 'Balanced 16-frame game-ready sprite sheet sampling the complete wingbeat loop.',
    frameIndices: range(0, 47, 3),
    recommendedFps: 12,
  },
  {
    id: 'cycle-8',
    name: '8-Frame Retro Sprite',
    shortLabel: '8-Frame Retro',
    description: 'Compact 8-frame pixel-game loop ideal for lightweight 4x2 character sheets.',
    frameIndices: range(0, 47, 6),
    recommendedFps: 8,
  },
  {
    id: 'cycle-12',
    name: '12-Frame Action Loop',
    shortLabel: '12-Frame Loop',
    description: 'Smooth 12-frame arcade cycle fitting neatly into 4x3 or 6x2 atlas layouts.',
    frameIndices: range(0, 47, 4),
    recommendedFps: 10,
  },
  {
    id: 'state-spread',
    name: 'Wing Spread (00-15)',
    shortLabel: 'Wing Spread',
    description: 'Opening wings and lifting crest—ideal for battle cry or takeoff states.',
    frameIndices: range(0, 15, 1),
    recommendedFps: 16,
  },
  {
    id: 'state-gust',
    name: 'Downstroke Gust (16-31)',
    shortLabel: 'Downstroke',
    description: 'Heavy forward wing sweep—ideal for wind-slash or lunge attack animations.',
    frameIndices: range(16, 31, 1),
    recommendedFps: 18,
  },
  {
    id: 'state-perch',
    name: 'Perch Guard (32-47)',
    shortLabel: 'Perch Guard',
    description: 'Controlled wing fold and roost reset—ideal for idle or recovery loops.',
    frameIndices: range(32, 47, 1),
    recommendedFps: 14,
  },
  {
    id: 'all-48',
    name: 'Full Master (48 Frames)',
    shortLabel: 'All 48 Frames',
    description: 'Every single frame from the source animation in a complete 8x6 master sheet.',
    frameIndices: range(0, 47, 1),
    recommendedFps: 20,
  },
];

export const DEFAULT_TEXT_SET_ID = 'word-griffin';
export const DEFAULT_THEME_ID = 'gilded-heraldry';
export const DEFAULT_CLIP_ID = 'cycle-16';
