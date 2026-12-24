// OUTSY Design System Tokens — Obsidian + Glacial Mint Sage Editorial
// Inspired by premium dark social planning aesthetics:
// Obsidian #090C0B · Forest Charcoal #131715 · Deep Moss #1B201E
// Glacial Mint #D4ECE2 · Ambient Teal #62C8C2 · Soft Rose (Date) #F2A8BE

export interface ThemePalette {
  mode: 'light' | 'dark';
  primary: string;          // Glacial Mint (#D4ECE2) in dark / Obsidian (#0B0E0D) in light
  primaryText: string;      // Text on primary
  primaryInk: string;       // Primary button fill
  primaryInkText: string;   // Primary button text
  darkSurface: string;      // Deep editorial contrast surface
  darkSurfaceText: string;  // Text on dark surface
  lilac: string;            // Ambient indigo-lilac highlight
  lime: string;             // Soft mint-sage highlight (kept alias for compatibility)
  bubblegum: string;        // Date-mode soft rose accent
  secondary: string;        // Subtle elevated surface
  secondaryBorder: string;
  accent: string;           // Glacial teal secondary accent
  accentSoft: string;       // Soft tinted highlight surface
  background: string;       // App canvas
  surface: string;          // Card surface
  surfaceMuted: string;     // Recessed pill / input surface
  text: string;             // Primary ink
  textSecondary: string;
  textMuted: string;
  border: string;           // Hairline border
  borderStrong: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  glass: string;            // Frosted floating dock surface
  glassBorder: string;
  white: string;
  black: string;
}

export const darkPalette: ThemePalette = {
  mode: 'dark',
  primary: '#D4ECE2',
  primaryText: '#090C0B',
  primaryInk: '#D4ECE2',
  primaryInkText: '#090C0B',
  darkSurface: '#050706',
  darkSurfaceText: '#F4F7F5',
  lilac: '#A9B0F5',
  lime: '#D4ECE2',
  bubblegum: '#F2A8BE',
  secondary: '#171C1A',
  secondaryBorder: 'rgba(255, 255, 255, 0.10)',
  accent: '#62C8C2',
  accentSoft: 'rgba(212, 236, 226, 0.12)',
  background: '#090C0B',
  surface: '#131715',
  surfaceMuted: '#1B211E',
  text: '#F4F7F5',
  textSecondary: '#BAC4BF',
  textMuted: '#7F8C86',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  success: '#6EE7B7',
  successSoft: 'rgba(110, 231, 183, 0.12)',
  warning: '#F2C572',
  warningSoft: 'rgba(242, 197, 114, 0.12)',
  error: '#F47A82',
  errorSoft: 'rgba(244, 122, 130, 0.14)',
  info: '#62C8C2',
  infoSoft: 'rgba(98, 200, 194, 0.12)',
  overlay: 'rgba(3, 5, 4, 0.78)',
  glass: 'rgba(18, 23, 21, 0.88)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  white: '#FFFFFF',
  black: '#000000',
};

export const lightPalette: ThemePalette = {
  mode: 'light',
  primary: '#0B0E0D',
  primaryText: '#F4F7F5',
  primaryInk: '#0B0E0D',
  primaryInkText: '#FFFFFF',
  darkSurface: '#0B0E0D',
  darkSurfaceText: '#F4F7F5',
  lilac: '#7A82D9',
  lime: '#D4ECE2',
  bubblegum: '#F2A8BE',
  secondary: '#EAF0ED',
  secondaryBorder: '#D4DDD9',
  accent: '#1E8A84',
  accentSoft: '#E3F2EC',
  background: '#F3F5F4',
  surface: '#FFFFFF',
  surfaceMuted: '#EBEEEC',
  text: '#0B0E0D',
  textSecondary: '#444F4A',
  textMuted: '#6D7A74',
  border: '#DFE5E2',
  borderStrong: '#C5CFCB',
  success: '#147A53',
  successSoft: '#E2F4EC',
  warning: '#995E08',
  warningSoft: '#FBF0DC',
  error: '#C83447',
  errorSoft: '#FDE8EC',
  info: '#1B6F8A',
  infoSoft: '#E1F2F7',
  overlay: 'rgba(11, 14, 13, 0.56)',
  glass: 'rgba(255, 255, 255, 0.90)',
  glassBorder: 'rgba(11, 14, 13, 0.10)',
  white: '#FFFFFF',
  black: '#000000',
};

export const gradients = {
  brand: ['#D4ECE2', '#62C8C2'] as const,
  brandSoft: ['rgba(212,236,226,0.14)', 'rgba(98,200,194,0.08)'] as const,
};

export const fontFamilies = {
  headingBold: 'PlusJakartaSans_800ExtraBold',
  headingSemi: 'PlusJakartaSans_700Bold',
  headingMed: 'PlusJakartaSans_600SemiBold',
  body: 'Inter_400Regular',
  bodyMed: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

/**
 * Live palette mutated in place by `applyPalette` so themedStyles stay reactive.
 */
export const colors: ThemePalette = { ...darkPalette };

let themeVersion = 0;
export const getThemeVersion = () => themeVersion;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  full: 9999,
} as const;

export const typography = {
  display: {
    fontFamily: fontFamilies.headingBold,
    fontSize: 36,
    fontWeight: '800' as const,
    letterSpacing: -1.1,
    lineHeight: 41,
  },
  hero: {
    fontFamily: fontFamilies.headingBold,
    fontSize: 28,
    fontWeight: '800' as const,
    letterSpacing: -0.7,
    lineHeight: 34,
  },
  h1: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 23,
    fontWeight: '700' as const,
    letterSpacing: -0.45,
    lineHeight: 29,
  },
  h2: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 18,
    fontWeight: '700' as const,
    letterSpacing: -0.25,
    lineHeight: 24,
  },
  h3: {
    fontFamily: fontFamilies.headingMed,
    fontSize: 16,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
    lineHeight: 22,
  },
  body: {
    fontFamily: fontFamilies.body,
    fontSize: 14.5,
    fontWeight: '400' as const,
    lineHeight: 21,
  },
  bodyMedium: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 14.5,
    fontWeight: '500' as const,
    lineHeight: 21,
  },
  bodyStrong: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 14.5,
    fontWeight: '600' as const,
    lineHeight: 21,
  },
  caption: {
    fontFamily: fontFamilies.body,
    fontSize: 13,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  captionStrong: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 13,
    fontWeight: '600' as const,
    lineHeight: 18,
  },
  micro: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.45,
    lineHeight: 14,
  },
} as const;

export const shadows = {
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 4,
  },
  elevated: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.42,
    shadowRadius: 30,
    elevation: 10,
  },
} as const;

export const LAUNCH_LOCALITIES: Record<string, string[]> = {
  Hyderabad: ['Gachibowli', 'Madhapur', 'Hitech City', 'Kondapur', 'Jubilee Hills', 'Banjara Hills'],
  Pune: ['Kalyani Nagar', 'Viman Nagar', 'Koregaon Park', 'Baner', 'Hinjawadi', 'Wakad'],
};

type CategoryStyle = { bg: string; icon: string; fg: string };

const DARK_CATEGORY_STYLE: Record<string, CategoryStyle> = {
  movies: { bg: '#1B1D2E', icon: 'film-outline', fg: '#B8C0FF' },
  cafes: { bg: '#221C16', icon: 'cafe-outline', fg: '#E6BF93' },
  dining: { bg: '#241819', icon: 'restaurant-outline', fg: '#F2A3A0' },
  concerts: { bg: '#231722', icon: 'musical-notes-outline', fg: '#F2A8BE' },
  music: { bg: '#1A1C2A', icon: 'headset-outline', fg: '#A9B0F5' },
  shopping: { bg: '#151F24', icon: 'bag-outline', fg: '#7DD3D8' },
  sports: { bg: '#15221C', icon: 'trophy-outline', fg: '#86E3B8' },
  badminton: { bg: '#14211E', icon: 'tennisball-outline', fg: '#6EE7B7' },
  cricket: { bg: '#18221A', icon: 'baseball-outline', fg: '#A8E6B0' },
  football: { bg: '#14211A', icon: 'football-outline', fg: '#7DE0A4' },
  gym: { bg: '#1A1B27', icon: 'barbell-outline', fg: '#B4B9F2' },
  running: { bg: '#221B17', icon: 'walk-outline', fg: '#EBB38E' },
  cycling: { bg: '#142026', icon: 'bicycle-outline', fg: '#74CEE6' },
  'road-trips': { bg: '#161E29', icon: 'car-outline', fg: '#9AC2F5' },
  travel: { bg: '#161F24', icon: 'airplane-outline', fg: '#7CD1CC' },
  hiking: { bg: '#15211A', icon: 'trail-sign-outline', fg: '#9ADBA8' },
  gaming: { bg: '#1D1829', icon: 'game-controller-outline', fg: '#C7A6F5' },
  workshops: { bg: '#211921', icon: 'brush-outline', fg: '#E6A8CC' },
  parties: { bg: '#231A1D', icon: 'sparkles-outline', fg: '#F0B69C' },
  'local-events': { bg: '#152220', icon: 'calendar-outline', fg: '#D4ECE2' },
  bowling: { bg: '#171E26', icon: 'bowling-ball-outline', fg: '#90D0F0' },
  other: { bg: '#1A1F1D', icon: 'compass-outline', fg: '#D4ECE2' },
};

const LIGHT_CATEGORY_STYLE: Record<string, CategoryStyle> = {
  movies: { bg: '#ECEDF9', icon: 'film-outline', fg: '#444CA6' },
  cafes: { bg: '#F7EFE6', icon: 'cafe-outline', fg: '#805224' },
  dining: { bg: '#F9ECEC', icon: 'restaurant-outline', fg: '#9E3E3B' },
  concerts: { bg: '#F8ECF1', icon: 'musical-notes-outline', fg: '#9E3860' },
  music: { bg: '#EBEDF8', icon: 'headset-outline', fg: '#4A52A6' },
  shopping: { bg: '#E6F3F3', icon: 'bag-outline', fg: '#1D6B6B' },
  sports: { bg: '#E3F3EC', icon: 'trophy-outline', fg: '#156E4C' },
  badminton: { bg: '#E2F3EE', icon: 'tennisball-outline', fg: '#126B52' },
  cricket: { bg: '#E7F4E8', icon: 'baseball-outline', fg: '#266B2F' },
  football: { bg: '#E3F3E9', icon: 'football-outline', fg: '#196B3A' },
  gym: { bg: '#ECECF7', icon: 'barbell-outline', fg: '#454A9E' },
  running: { bg: '#F9EFE8', icon: 'walk-outline', fg: '#9A542B' },
  cycling: { bg: '#E5F2F7', icon: 'bicycle-outline', fg: '#1D637D' },
  'road-trips': { bg: '#E8EFF8', icon: 'car-outline', fg: '#2D558F' },
  travel: { bg: '#E5F3F2', icon: 'airplane-outline', fg: '#1A6B66' },
  hiking: { bg: '#E6F3EA', icon: 'trail-sign-outline', fg: '#24683A' },
  gaming: { bg: '#EFEAF8', icon: 'game-controller-outline', fg: '#5D3C9E' },
  workshops: { bg: '#F6ECF3', icon: 'brush-outline', fg: '#8D3D70' },
  parties: { bg: '#F8ECE8', icon: 'sparkles-outline', fg: '#9E4B32' },
  'local-events': { bg: '#E4F2EC', icon: 'calendar-outline', fg: '#135E45' },
  bowling: { bg: '#E6F1F8', icon: 'bowling-ball-outline', fg: '#1F5C87' },
  other: { bg: '#EAEFED', icon: 'compass-outline', fg: '#394540' },
};

export const CATEGORY_STYLE: Record<string, CategoryStyle> = { ...DARK_CATEGORY_STYLE };

export function applyPalette(palette: ThemePalette) {
  if (palette.mode === colors.mode && themeVersion > 0) return;
  Object.assign(colors, palette);
  Object.assign(CATEGORY_STYLE, palette.mode === 'dark' ? DARK_CATEGORY_STYLE : LIGHT_CATEGORY_STYLE);
  themeVersion += 1;
}
