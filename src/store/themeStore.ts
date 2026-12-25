import { create } from 'zustand';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyPalette, darkPalette, lightPalette, type ThemePalette } from '../theme/tokens';

export type ThemeMode = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'outsee.theme.v5';

const resolve = (preference: ThemeMode): ThemePalette => {
  const mode =
    preference === 'system'
      ? Appearance.getColorScheme() === 'dark'
        ? 'dark'
        : 'light'
      : preference;
  return mode === 'dark' ? darkPalette : lightPalette;
};

interface ThemeState {
  preference: ThemeMode;
  palette: ThemePalette;
  hydrated: boolean;
  setPreference: (pref: ThemeMode) => void;
  hydrate: () => Promise<void>;
}

// Default to OUTSY Warm Ivory Editorial light aesthetic
applyPalette(lightPalette);

export const useThemeStore = create<ThemeState>((set) => ({
  preference: 'light',
  palette: lightPalette,
  hydrated: false,
  setPreference: (preference) => {
    const palette = resolve(preference);
    applyPalette(palette);
    set({ preference, palette });
    AsyncStorage.setItem(STORAGE_KEY, preference).catch(() => {});
  },
  hydrate: async () => {
    try {
      const saved = (await AsyncStorage.getItem(STORAGE_KEY)) as ThemeMode | null;
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        const palette = resolve(saved);
        applyPalette(palette);
        set({ preference: saved, palette });
      }
    } finally {
      set({ hydrated: true });
    }
  },
}));

export function useTheme(): ThemePalette {
  return useThemeStore((s) => s.palette);
}
