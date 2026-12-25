// Central production-release environment helper.
// Ensures testing shortcuts (Mock Login, Demo Preview cards, Sandbox billing toggles)
// work seamlessly during local dev / Expo Go previews WITHOUT ever leaking into
// a real App Store / Play Store production binary connected to live Supabase.

import { isSupabaseConfigured } from './supabase';

/**
 * True ONLY when running a compiled release build (__DEV__ === false)
 * connected to a live Supabase project.
 */
export const IS_PROD_RELEASE: boolean =
  typeof __DEV__ !== 'undefined' ? !__DEV__ && isSupabaseConfigured : isSupabaseConfigured;

export const ALLOW_TESTING_SHORTCUTS: boolean = !IS_PROD_RELEASE;
