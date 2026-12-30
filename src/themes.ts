export type ThemeId = 'charcoal' | 'blueprint' | 'daylight' | 'signage';

export interface PaletteSwatch {
  hex: string;
  rgb: [number, number, number];
}

export interface TeamDef {
  label: string;
  colorIdx: number;
  dash: number[];
}

export interface ChooserTheme {
  id: ThemeId;
  name: string;
  shortName: string;
  bg: string;
  surface: string;
  surfaceElevated: string;
  hairline: string;
  hairlineStrong: string;
  ink: string;
  inkMuted: string;
  inkSubtle: string;
  thumb: string;
  thumbInk: string;
  accent: string;
  fontFamily: string;
  canvasFontFamily: string;
  numeralWeight: number;
  letterSpacing: string;
  statusBarStyle: 'black-translucent' | 'default';
  badgeBg: string;
  leadingDotColor: string;
  haloColor: string;
  isLight: boolean;
  palette: PaletteSwatch[];
  teamDefs: TeamDef[];
  swatchPreview: [string, string];
  washBaseRgb: [number, number, number];
  washBaseAlpha: number;
  ringFillAlpha: number;
  edgeStrokeRgb: [number, number, number];
}

export const THEME_ORDER: ThemeId[] = ['charcoal', 'blueprint', 'daylight', 'signage'];

export const THEMES: Record<ThemeId, ChooserTheme> = {
  charcoal: {
    id: 'charcoal',
    name: 'Matte Charcoal',
    shortName: 'Charcoal',
    bg: '#0D0D0F',
    surface: '#18181C',
    surfaceElevated: '#24242B',
    hairline: 'rgba(244, 244, 246, 0.09)',
    hairlineStrong: 'rgba(244, 244, 246, 0.16)',
    ink: '#F4F4F6',
    inkMuted: 'rgba(244, 244, 246, 0.58)',
    inkSubtle: 'rgba(244, 244, 246, 0.44)',
    thumb: '#F4F4F6',
    thumbInk: '#0D0D0F',
    accent: '#E87166',
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
    canvasFontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
    numeralWeight: 700,
    letterSpacing: '-0.015em',
    statusBarStyle: 'black-translucent',
    badgeBg: '#0D0D0F',
    leadingDotColor: '#F4F4F6',
    haloColor: 'rgba(244, 244, 246, 0.54)',
    isLight: false,
    palette: [
      { hex: '#E87166', rgb: [232, 113, 102] },
      { hex: '#5C8FD6', rgb: [92, 143, 214] },
      { hex: '#D9A05B', rgb: [217, 160, 91] },
      { hex: '#52B088', rgb: [82, 176, 136] },
      { hex: '#9580D1', rgb: [149, 128, 209] },
      { hex: '#4EA8A8', rgb: [78, 168, 168] },
      { hex: '#CE749B', rgb: [206, 116, 155] },
      { hex: '#CBB159', rgb: [203, 177, 89] },
      { hex: '#D48362', rgb: [212, 131, 98] },
      { hex: '#788FE0', rgb: [120, 143, 224] },
      { hex: '#89A86A', rgb: [137, 168, 106] },
      { hex: '#67AECB', rgb: [103, 174, 203] },
    ],
    teamDefs: [
      { label: 'A', colorIdx: 0, dash: [] },
      { label: 'B', colorIdx: 1, dash: [10, 7] },
      { label: 'C', colorIdx: 3, dash: [3, 7] },
    ],
    swatchPreview: ['#0D0D0F', '#E87166'],
    washBaseRgb: [6, 6, 8],
    washBaseAlpha: 0.26,
    ringFillAlpha: 0.13,
    edgeStrokeRgb: [244, 244, 246],
  },

  blueprint: {
    id: 'blueprint',
    name: 'Blueprint Grid',
    shortName: 'Blueprint',
    bg: '#0E243D',
    surface: '#14304F',
    surfaceElevated: '#1C3F66',
    hairline: 'rgba(186, 221, 252, 0.18)',
    hairlineStrong: 'rgba(214, 236, 255, 0.30)',
    ink: '#EAF3FC',
    inkMuted: 'rgba(214, 236, 255, 0.68)',
    inkSubtle: 'rgba(186, 221, 252, 0.52)',
    thumb: '#EAF3FC',
    thumbInk: '#0E243D',
    accent: '#F0B45B',
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
    canvasFontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    numeralWeight: 700,
    letterSpacing: '0.01em',
    statusBarStyle: 'black-translucent',
    badgeBg: '#0E243D',
    leadingDotColor: '#FFFFFF',
    haloColor: 'rgba(234, 243, 252, 0.62)',
    isLight: false,
    palette: [
      { hex: '#F2A65A', rgb: [242, 166, 90] },  // Drafting Amber
      { hex: '#7CC6FE', rgb: [124, 198, 254] }, // Cyan Chalk
      { hex: '#F26D6D', rgb: [242, 109, 109] }, // Redline Ink
      { hex: '#7AD1A6', rgb: [122, 209, 166] }, // Mint Lead
      { hex: '#E6D68A', rgb: [230, 214, 138] }, // Drafting Yellow
      { hex: '#C6A6F5', rgb: [198, 166, 245] }, // Blueprint Lilac
      { hex: '#F094B4', rgb: [240, 148, 180] }, // Rose Pencil
      { hex: '#9EE0E8', rgb: [158, 224, 232] }, // Frost Aqua
      { hex: '#F2B880', rgb: [242, 184, 128] },
      { hex: '#A5C4F7', rgb: [165, 196, 247] },
      { hex: '#B1DE8C', rgb: [177, 222, 140] },
      { hex: '#F5C4D1', rgb: [245, 196, 209] },
    ],
    teamDefs: [
      { label: 'A', colorIdx: 0, dash: [] },
      { label: 'B', colorIdx: 1, dash: [10, 7] },
      { label: 'C', colorIdx: 3, dash: [3, 7] },
    ],
    swatchPreview: ['#0E243D', '#7CC6FE'],
    washBaseRgb: [7, 20, 36],
    washBaseAlpha: 0.28,
    ringFillAlpha: 0.14,
    edgeStrokeRgb: [220, 238, 255],
  },

  daylight: {
    id: 'daylight',
    name: 'Daylight High-Contrast',
    shortName: 'Daylight',
    bg: '#F4F3EF',
    surface: '#E9E7E0',
    surfaceElevated: '#FFFFFF',
    hairline: 'rgba(17, 18, 20, 0.12)',
    hairlineStrong: 'rgba(17, 18, 20, 0.22)',
    ink: '#111214',
    inkMuted: 'rgba(17, 18, 20, 0.62)',
    inkSubtle: 'rgba(17, 18, 20, 0.48)',
    thumb: '#111214',
    thumbInk: '#F4F3EF',
    accent: '#C94238',
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
    canvasFontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif',
    numeralWeight: 700,
    letterSpacing: '-0.015em',
    statusBarStyle: 'default',
    badgeBg: '#F4F3EF',
    leadingDotColor: '#111214',
    haloColor: 'rgba(17, 18, 20, 0.46)',
    isLight: true,
    palette: [
      { hex: '#C94238', rgb: [201, 66, 56] },   // Signal Vermilion
      { hex: '#1F5FAF', rgb: [31, 95, 175] },   // Cobalt Ink
      { hex: '#B86E14', rgb: [184, 110, 20] },  // Burnt Ochre
      { hex: '#1D7A56', rgb: [29, 122, 86] },   // Pine Green
      { hex: '#5E44A8', rgb: [94, 68, 168] },   // Deep Violet
      { hex: '#176E75', rgb: [23, 110, 117] },  // Harbour Teal
      { hex: '#A9366E', rgb: [169, 54, 110] },  // Berry Plum
      { hex: '#8B7212', rgb: [139, 114, 18] },  // Olive Brass
      { hex: '#B5522D', rgb: [181, 82, 45] },
      { hex: '#3852B3', rgb: [56, 82, 179] },
      { hex: '#4C7A2B', rgb: [76, 122, 43] },
      { hex: '#1F6D9E', rgb: [31, 109, 158] },
    ],
    teamDefs: [
      { label: 'A', colorIdx: 0, dash: [] },
      { label: 'B', colorIdx: 1, dash: [10, 7] },
      { label: 'C', colorIdx: 3, dash: [3, 7] },
    ],
    swatchPreview: ['#F4F3EF', '#111214'],
    washBaseRgb: [228, 226, 218],
    washBaseAlpha: 0.34,
    ringFillAlpha: 0.14,
    edgeStrokeRgb: [17, 18, 20],
  },

  signage: {
    id: 'signage',
    name: 'Road-Signage',
    shortName: 'Signage',
    bg: '#131517',
    surface: '#1D2024',
    surfaceElevated: '#272B31',
    hairline: 'rgba(248, 250, 252, 0.14)',
    hairlineStrong: 'rgba(242, 201, 76, 0.42)',
    ink: '#F8FAFC',
    inkMuted: 'rgba(248, 250, 252, 0.68)',
    inkSubtle: 'rgba(248, 250, 252, 0.50)',
    thumb: '#F2C94C',
    thumbInk: '#131517',
    accent: '#F2C94C',
    fontFamily: '"DIN Condensed", "Barlow Condensed", "Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif',
    canvasFontFamily: '"DIN Condensed", "Barlow Condensed", "Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", sans-serif',
    numeralWeight: 800,
    letterSpacing: '0.02em',
    statusBarStyle: 'black-translucent',
    badgeBg: '#131517',
    leadingDotColor: '#F2C94C',
    haloColor: 'rgba(242, 201, 76, 0.72)',
    isLight: false,
    palette: [
      { hex: '#F2C94C', rgb: [242, 201, 76] },  // Highway Amber Yellow
      { hex: '#F8FAFC', rgb: [248, 250, 252] }, // Reflective White
      { hex: '#E05A47', rgb: [224, 90, 71] },   // Stop Vermilion
      { hex: '#2F9E66', rgb: [47, 158, 102] },  // Interstate Green
      { hex: '#3B82C4', rgb: [59, 130, 196] },  // Route Blue
      { hex: '#E88A38', rgb: [232, 138, 56] },  // Detour Orange
      { hex: '#8F7AD6', rgb: [143, 122, 214] }, // Transit Violet
      { hex: '#36A3A3', rgb: [54, 163, 163] },  // Guide Teal
      { hex: '#D97B9A', rgb: [217, 123, 154] },
      { hex: '#B8C4CF', rgb: [184, 196, 207] },
      { hex: '#94B84D', rgb: [148, 184, 77] },
      { hex: '#63B3ED', rgb: [99, 179, 237] },
    ],
    teamDefs: [
      { label: 'A', colorIdx: 0, dash: [] },
      { label: 'B', colorIdx: 1, dash: [11, 7] },
      { label: 'C', colorIdx: 3, dash: [3, 7] },
    ],
    swatchPreview: ['#131517', '#F2C94C'],
    washBaseRgb: [8, 9, 11],
    washBaseAlpha: 0.30,
    ringFillAlpha: 0.14,
    edgeStrokeRgb: [242, 201, 76],
  },
};

export const STORAGE_THEME_KEY = 'chooser_theme_v1';
export const STORAGE_MUTE_KEY = 'chooser_muted_v1';
export const STORAGE_MODE_KEY = 'chooser_mode_v1';
export const STORAGE_WINNERS_KEY = 'chooser_winners_v1';
export const STORAGE_TEAMS_KEY = 'chooser_teams_v1';

export function readStoredTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    if (raw && raw in THEMES) {
      return raw as ThemeId;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'charcoal';
}
