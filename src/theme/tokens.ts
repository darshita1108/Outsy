// OUTSY Design System Tokens — Warm Editorial Social Discovery
// Warm Ivory #FAF6F1 · Soft Cream #F3EAE2 · Blush #EEDBD7 · Muted Rose #D8A9A7
// Deep Charcoal #242120 · Warm Grey #817A76 · Soft Sage #DCE6D9 · Accent Coral #E7795D

export interface ThemePalette {
  mode: 'light' | 'dark';
  primary: string;          // Deep Charcoal in light / Warm Ivory in dark
  primaryText: string;      // Text on primary
  primaryInk: string;       // Primary button fill
  primaryInkText: string;   // Primary button text
  darkSurface: string;      // Deep editorial contrast surface
  darkSurfaceText: string;  // Text on dark surface
  lilac: string;            // Muted plum-lavender accent (used sparingly, e.g. Undo)
  lime: string;             // Soft Sage alias (kept for compatibility)
  bubblegum: string;        // Blush/Muted Rose for Date mode
  coral: string;            // Accent Coral #E7795D (sparing highlights)
  blush: string;            // Blush #EEDBD7
  mutedRose: string;        // Muted Rose #D8A9A7
  sage: string;             // Soft Sage #DCE6D9
  secondary: string;        // Soft Cream surface
  secondaryBorder: string;
  accent: string;           // Accent Coral / Muted sage highlight
  accentSoft: string;       // Soft Sage tint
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

export const lightPalette: ThemePalette = {
  mode: 'light',
  primary: '#242120',
  primaryText: '#FAF6F1',
  primaryInk: '#242120',
  primaryInkText: '#FAF6F1',
  darkSurface: '#242120',
  darkSurfaceText: '#FAF6F1',
  lilac: '#7E6BB8',
  lime: '#DCE6D9',
  bubblegum: '#EEDBD7',
  coral: '#E7795D',
  blush: '#EEDBD7',
  mutedRose: '#D8A9A7',
  sage: '#DCE6D9',
  secondary: '#F3EAE2',
  secondaryBorder: '#E4D8CD',
  accent: '#E7795D',
  accentSoft: '#DCE6D9',
  background: '#FAF6F1',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EAE2',
  text: '#242120',
  textSecondary: '#544E4B',
  textMuted: '#817A76',
  border: '#EBE1D8',
  borderStrong: '#D9CCC0',
  success: '#2E6A47',
  successSoft: '#DCE6D9',
  warning: '#9A631A',
  warningSoft: '#F8ECD7',
  error: '#B5423E',
  errorSoft: '#F6E1DF',
  info: '#4E6070',
  infoSoft: '#E6ECEF',
  overlay: 'rgba(36, 33, 32, 0.52)',
  glass: 'rgba(250, 246, 241, 0.96)',
  glassBorder: 'rgba(36, 33, 32, 0.08)',
  white: '#FFFFFF',
  black: '#000000',
};

export const darkPalette: ThemePalette = {
  mode: 'dark',
  primary: '#FAF6F1',
  primaryText: '#242120',
  primaryInk: '#FAF6F1',
  primaryInkText: '#242120',
  darkSurface: '#151312',
  darkSurfaceText: '#FAF6F1',
  lilac: '#B6A8E6',
  lime: '#DCE6D9',
  bubblegum: '#EEDBD7',
  coral: '#E7795D',
  blush: '#3A2C2A',
  mutedRose: '#D8A9A7',
  sage: '#28362B',
  secondary: '#2B2725',
  secondaryBorder: 'rgba(250, 246, 241, 0.12)',
  accent: '#E7795D',
  accentSoft: 'rgba(220, 230, 217, 0.14)',
  background: '#181615',
  surface: '#221F1D',
  surfaceMuted: '#2C2826',
  text: '#FAF6F1',
  textSecondary: '#D2C9C2',
  textMuted: '#9A928C',
  border: 'rgba(250, 246, 241, 0.09)',
  borderStrong: 'rgba(250, 246, 241, 0.18)',
  success: '#88C49E',
  successSoft: 'rgba(136, 196, 158, 0.16)',
  warning: '#E5BE7A',
  warningSoft: 'rgba(229, 190, 122, 0.15)',
  error: '#E78B84',
  errorSoft: 'rgba(231, 139, 132, 0.16)',
  info: '#9EB3C4',
  infoSoft: 'rgba(158, 179, 196, 0.14)',
  overlay: 'rgba(10, 8, 8, 0.72)',
  glass: 'rgba(34, 31, 29, 0.94)',
  glassBorder: 'rgba(250, 246, 241, 0.12)',
  white: '#FFFFFF',
  black: '#000000',
};

export const gradients = {
  brand: ['#242120', '#4A433F'] as const,
  brandSoft: ['#F3EAE2', '#EEDBD7'] as const,
};

export const fontFamilies = {
  serifBold: 'PlayfairDisplay_700Bold',
  serifSemi: 'PlayfairDisplay_600SemiBold',
  serif: 'PlayfairDisplay_500Medium',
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
export const colors: ThemePalette = { ...lightPalette };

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
    fontFamily: fontFamilies.serifBold,
    fontSize: 38,
    fontWeight: '700' as const,
    letterSpacing: -0.9,
    lineHeight: 44,
  },
  hero: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 30,
    fontWeight: '700' as const,
    letterSpacing: -0.55,
    lineHeight: 36,
  },
  h1: {
    fontFamily: fontFamilies.serifSemi,
    fontSize: 24,
    fontWeight: '600' as const,
    letterSpacing: -0.3,
    lineHeight: 30,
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
    letterSpacing: 0.35,
    lineHeight: 14,
  },
} as const;

export const shadows = {
  card: {
    shadowColor: '#242120',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  elevated: {
    shadowColor: '#242120',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.12,
    shadowRadius: 28,
    elevation: 8,
  },
} as const;

export const LAUNCH_LOCALITIES: Record<string, string[]> = {
  Pune: ['Koregaon Park', 'Kalyani Nagar', 'Viman Nagar', 'Baner', 'Hinjawadi', 'Wakad'],
  Hyderabad: ['Gachibowli', 'Madhapur', 'Hitech City', 'Kondapur', 'Jubilee Hills', 'Banjara Hills'],
  Bengaluru: ['Indiranagar', 'Koramangala', 'HSR Layout', 'JP Nagar', 'Whitefield', 'MG Road'],
  Mumbai: ['Bandra', 'Lower Parel', 'Colaba', 'Andheri West', 'Powai', 'Juhu'],
};

type CategoryStyle = { bg: string; icon: string; fg: string };

const LIGHT_CATEGORY_STYLE: Record<string, CategoryStyle> = {
  movies: { bg: '#ECEAF4', icon: 'film-outline', fg: '#4D4573' },
  cafes: { bg: '#F3EAE2', icon: 'cafe-outline', fg: '#7A5536' },
  dining: { bg: '#DCE6D9', icon: 'restaurant-outline', fg: '#2E5938' },
  concerts: { bg: '#EEDBD7', icon: 'musical-notes-outline', fg: '#804140' },
  music: { bg: '#EAE8F2', icon: 'headset-outline', fg: '#4E4670' },
  shopping: { bg: '#F1E7DF', icon: 'bag-outline', fg: '#704B35' },
  sports: { bg: '#E1ECE3', icon: 'trophy-outline', fg: '#2C5C3D' },
  badminton: { bg: '#E1ECE3', icon: 'tennisball-outline', fg: '#2C5C3D' },
  cricket: { bg: '#E3EDE2', icon: 'baseball-outline', fg: '#2E5B34' },
  football: { bg: '#E1ECE3', icon: 'football-outline', fg: '#2C5C3D' },
  gym: { bg: '#EBE9EE', icon: 'barbell-outline', fg: '#4D4858' },
  running: { bg: '#F4E8E0', icon: 'walk-outline', fg: '#864B30' },
  cycling: { bg: '#E4ECEF', icon: 'bicycle-outline', fg: '#395A6B' },
  'road-trips': { bg: '#E6ECEF', icon: 'car-outline', fg: '#3B546B' },
  travel: { bg: '#E3ECEA', icon: 'airplane-outline', fg: '#2F5C56' },
  hiking: { bg: '#DCE6D9', icon: 'trail-sign-outline', fg: '#2E5938' },
  gaming: { bg: '#ECE8F3', icon: 'game-controller-outline', fg: '#534173' },
  workshops: { bg: '#F1E4E6', icon: 'brush-outline', fg: '#7A424E' },
  parties: { bg: '#F3E3DE', icon: 'sparkles-outline', fg: '#914635' },
  'local-events': { bg: '#E4ECE2', icon: 'calendar-outline', fg: '#2F5838' },
  bowling: { bg: '#E6ECEF', icon: 'bowling-ball-outline', fg: '#355469' },
  other: { bg: '#F3EAE2', icon: 'compass-outline', fg: '#544E4B' },
};

const DARK_CATEGORY_STYLE: Record<string, CategoryStyle> = {
  movies: { bg: '#2A2736', icon: 'film-outline', fg: '#CFC6EA' },
  cafes: { bg: '#302822', icon: 'cafe-outline', fg: '#E7C8A9' },
  dining: { bg: '#243026', icon: 'restaurant-outline', fg: '#B9D6BC' },
  concerts: { bg: '#352627', icon: 'musical-notes-outline', fg: '#E6B8B7' },
  music: { bg: '#282534', icon: 'headset-outline', fg: '#C7BFE6' },
  shopping: { bg: '#2F2621', icon: 'bag-outline', fg: '#DFBFA8' },
  sports: { bg: '#213026', icon: 'trophy-outline', fg: '#A8D4B7' },
  badminton: { bg: '#213026', icon: 'tennisball-outline', fg: '#A8D4B7' },
  cricket: { bg: '#223024', icon: 'baseball-outline', fg: '#B0D6B3' },
  football: { bg: '#213026', icon: 'football-outline', fg: '#A8D4B7' },
  gym: { bg: '#292730', icon: 'barbell-outline', fg: '#CCC7D6' },
  running: { bg: '#322620', icon: 'walk-outline', fg: '#E6B79E' },
  cycling: { bg: '#222D33', icon: 'bicycle-outline', fg: '#A9C9D6' },
  'road-trips': { bg: '#222B33', icon: 'car-outline', fg: '#B2C8DB' },
  travel: { bg: '#212E2C', icon: 'airplane-outline', fg: '#A8D1CB' },
  hiking: { bg: '#223025', icon: 'trail-sign-outline', fg: '#B3D6B8' },
  gaming: { bg: '#2B2536', icon: 'game-controller-outline', fg: '#CFC0E8' },
  workshops: { bg: '#332529', icon: 'brush-outline', fg: '#E3B8C2' },
  parties: { bg: '#362723', icon: 'sparkles-outline', fg: '#EABBA9' },
  'local-events': { bg: '#243026', icon: 'calendar-outline', fg: '#C0DBC3' },
  bowling: { bg: '#232C33', icon: 'bowling-ball-outline', fg: '#B0CCE0' },
  other: { bg: '#2C2826', icon: 'compass-outline', fg: '#DDD3CC' },
};

export const CATEGORY_STYLE: Record<string, CategoryStyle> = { ...LIGHT_CATEGORY_STYLE };

export function applyPalette(palette: ThemePalette) {
  if (palette.mode === colors.mode && themeVersion > 0) return;
  Object.assign(colors, palette);
  Object.assign(CATEGORY_STYLE, palette.mode === 'dark' ? DARK_CATEGORY_STYLE : LIGHT_CATEGORY_STYLE);
  themeVersion += 1;
}
