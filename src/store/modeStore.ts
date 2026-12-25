import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type AppMode = 'social' | 'date';

const MODE_KEY = 'outsee.active_mode.v2';

interface ModeState {
  activeMode: AppMode;
  sheetOpen: boolean;
  hydrated: boolean;
  setMode: (mode: AppMode, userId?: string | null) => Promise<void>;
  setActiveModeLocal: (mode: AppMode) => void;
  openSheet: () => void;
  closeSheet: () => void;
  hydrate: () => Promise<void>;
}

export const useModeStore = create<ModeState>((set) => ({
  activeMode: 'social',
  sheetOpen: false,
  hydrated: false,

  setActiveModeLocal: (activeMode) => {
    set({ activeMode });
    AsyncStorage.setItem(MODE_KEY, activeMode).catch(() => {});
  },

  setMode: async (activeMode, userId) => {
    set({ activeMode, sheetOpen: false });
    AsyncStorage.setItem(MODE_KEY, activeMode).catch(() => {});
    if (userId && isSupabaseConfigured) {
      try {
        await supabase.from('profiles').update({ active_mode: activeMode }).eq('id', userId);
      } catch {
        // Keep local preference if column/migration isn't applied yet
      }
    }
  },

  openSheet: () => set({ sheetOpen: true }),
  closeSheet: () => set({ sheetOpen: false }),

  hydrate: async () => {
    try {
      const saved = await AsyncStorage.getItem(MODE_KEY);
      if (saved === 'social' || saved === 'date') {
        set({ activeMode: saved });
      }
    } finally {
      set({ hydrated: true });
    }
  },
}));

/** Warm editorial dual-mode accents for OUTSY. */
export const MODE_ACCENTS = {
  social: {
    label: 'Social',
    tagline: 'Plans, people & group experiences',
    badgeBg: '#DCE6D9',
    badgeFg: '#242120',
    accent: '#242120',
    accentSoft: '#DCE6D9',
    heroBg: '#FAF6F1',
  },
  date: {
    label: 'Date',
    tagline: 'Meaningful date experiences',
    badgeBg: '#EEDBD7',
    badgeFg: '#242120',
    accent: '#D8A9A7',
    accentSoft: '#EEDBD7',
    heroBg: '#F8EFECE8',
  },
} as const;
