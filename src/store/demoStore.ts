import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured } from '../lib/supabase';

const DEMO_KEY = 'outsy.demo_preview.v1';

interface DemoState {
  enabled: boolean;
  hydrated: boolean;
  setEnabled: (enabled: boolean) => void;
  toggle: () => void;
  hydrate: () => Promise<void>;
}

/**
 * Isolated, clearly labeled Demo Preview toggle.
 * Never mutates live Supabase data or production database migrations.
 */
export const useDemoStore = create<DemoState>((set, get) => ({
  enabled: !isSupabaseConfigured,
  hydrated: false,
  setEnabled: (enabled) => {
    if (isSupabaseConfigured && enabled) return;
    set({ enabled });
    AsyncStorage.setItem(DEMO_KEY, enabled ? '1' : '0').catch(() => {});
  },
  toggle: () => {
    if (isSupabaseConfigured) {
      set({ enabled: false });
      return;
    }
    const next = !get().enabled;
    set({ enabled: next });
    AsyncStorage.setItem(DEMO_KEY, next ? '1' : '0').catch(() => {});
  },
  hydrate: async () => {
    try {
      if (isSupabaseConfigured) {
        set({ enabled: false });
        return;
      }
      const saved = await AsyncStorage.getItem(DEMO_KEY);
      if (saved === '0') set({ enabled: false });
      else if (saved === '1') set({ enabled: true });
    } finally {
      set({ hydrated: true });
    }
  },
}));
