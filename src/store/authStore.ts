import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import type { AdminRoleType, Profile } from '../types/database';

interface LocationState {
  latitude: number | null;
  longitude: number | null;
  city: string | null;
}

interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  adminRole: AdminRoleType | null;
  location: LocationState;
  initialized: boolean;
  setSession: (session: Session | null) => void;
  setProfile: (profile: Profile | null) => void;
  setAdminRole: (role: AdminRoleType | null) => void;
  setLocation: (loc: Partial<LocationState>) => void;
  setInitialized: (initialized: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  profile: null,
  adminRole: null,
  location: { latitude: null, longitude: null, city: null },
  initialized: false,
  setSession: (session) => set({ session, user: session?.user ?? null }),
  setProfile: (profile) => set({ profile }),
  setAdminRole: (adminRole) => set({ adminRole }),
  setLocation: (loc) => set((state) => ({ location: { ...state.location, ...loc } })),
  setInitialized: (initialized) => set({ initialized }),
  reset: () =>
    set({
      session: null,
      user: null,
      profile: null,
      adminRole: null,
    }),
}));

/**
 * The location used for distance search: the session location when set, otherwise
 * the profile's approximate coordinates when they belong to the active city.
 */
export function selectEffectiveLocation(state: Pick<AuthState, 'location' | 'profile'>): LocationState {
  const { location, profile } = state;
  const city = location.city ?? profile?.city ?? null;
  if (location.latitude != null && location.longitude != null) return { ...location, city };
  const sameCity = !location.city || location.city.toLowerCase() === (profile?.city ?? '').toLowerCase();
  if (sameCity && profile?.approx_lat != null && profile?.approx_lng != null) {
    return { latitude: profile.approx_lat, longitude: profile.approx_lng, city };
  }
  return { latitude: null, longitude: null, city };
}
