import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type AppMode = 'social' | 'date';

const MODE_KEY = 'outsy.active_mode.v1';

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

/** Refined dual-mode accents matching the Obsidian + Mint Sage design system. */
export const MODE_ACCENTS = {
  social: {
    label: 'Social',
    tagline: 'Plans, events & friends',
    badgeBg: '#D4ECE2',
    badgeFg: '#090C0B',
    accent: '#D4ECE2',
    accentSoft: 'rgba(212, 236, 226, 0.14)',
    heroBg: '#131715',
  },
  date: {
    label: 'Date',
    tagline: '18+ matches & dates',
    badgeBg: '#F2A8BE',
    badgeFg: '#160B10',
    accent: '#F2A8BE',
    accentSoft: 'rgba(242, 168, 190, 0.16)',
    heroBg: '#1B1117',
  },
} as const;
