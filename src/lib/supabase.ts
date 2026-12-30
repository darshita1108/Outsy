import 'react-native-url-polyfill/auto';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const hasRealSupabaseCredentials = Boolean(
  SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('YOUR_PROJECT_REF') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
);

export const isSupabaseConfigured = Boolean(
  process.env.EXPO_PUBLIC_API_URL?.trim() || hasRealSupabaseCredentials
);

const secureStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return AsyncStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

export const supabase: SupabaseClient = createClient(
  hasRealSupabaseCredentials ? SUPABASE_URL : 'https://unconfigured.outsy.invalid',
  hasRealSupabaseCredentials ? SUPABASE_ANON_KEY : 'unconfigured-anon-key',
  {
    auth: {
      storage: secureStorageAdapter,
      autoRefreshToken: hasRealSupabaseCredentials,
      persistSession: hasRealSupabaseCredentials,
      detectSessionInUrl: Platform.OS === 'web' && hasRealSupabaseCredentials,
    },
  }
);

export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to your .env file and run the database migrations.'
    );
  }
}

export function normalizeError(err: unknown): string {
  if (!err) return 'Something went wrong. Please try again.';
  let raw =
    typeof err === 'string'
      ? err
      : err instanceof Error
      ? err.message
      : typeof (err as { message?: unknown }).message === 'string'
      ? String((err as { message: string }).message)
      : 'Unexpected error occurred.';

  // Unwrap JSON error payloads returned directly by Auth providers
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      raw = parsed.msg || parsed.error_description || parsed.message || parsed.error || raw;
    } catch {
      // keep raw
    }
  }

  const lower = raw.toLowerCase();

  if (lower.includes('sms provider') || lower.includes('unable to get sms provider')) {
    return 'SMS delivery is not configured on this server yet. Connect Twilio/MSG91 in Supabase Auth → Providers → Phone, or use Google / Email sign-in.';
  }
  if (lower.includes('unsupported provider') || lower.includes('provider is not enabled')) {
    if (lower.includes('phone')) {
      return 'Phone SMS login is not enabled on this Supabase project yet. Please use Email Sign-In instead (or enable Twilio/SMS in Supabase Auth → Providers).';
    }
    return 'This sign-in provider is not enabled yet. Please continue with Email Sign-In, or enable the provider in Supabase Auth → Providers.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Double-check your details or reset your password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address first — check your inbox (and spam folder) for the verification link.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 8 characters long.';
  }
  if (lower.includes('unable to validate email')) {
    return 'Please enter a valid email address.';
  }

  const knownMessages: Record<string, string> = {
    not_authenticated: 'Please sign in to continue.',
    account_inactive: 'Your account is currently suspended or inactive.',
    plan_full: 'This outing is already full.',
    duplicate_pending_request: 'You already have a pending request for this outing.',
    already_participant: 'You have already joined this outing.',
    already_approved: 'Your request for this outing is already approved.',
    previously_removed: 'You cannot rejoin an outing you were removed from.',
    user_blocked: 'You cannot interact with this outing.',
    invitation_required: 'This outing is invite-only.',
    verification_required: 'Only verified accounts can join this outing.',
    gender_preference_mismatch: 'This outing has a specific participant preference.',
    age_below_minimum: 'Your age is below the preferred minimum for this outing.',
    age_above_maximum: 'Your age is above the preferred maximum for this outing.',
    plan_must_be_in_future: 'Please pick a future date and time.',
    only_payee_can_confirm: 'Only the person receiving payment can confirm this settlement.',
    split_sum_mismatch: 'Expense split shares must equal the exact total amount.',
    poll_closed: 'This poll has been closed.',
    admin_required: 'Administrator access is required.',
    super_admin_required_for_ban: 'Super admin access is required to ban an account.',
    selection_exceeds_capacity: 'Selected group exceeds the remaining open spots.',
  };

  for (const [key, friendly] of Object.entries(knownMessages)) {
    if (lower.includes(key)) return friendly;
  }
  if (lower.includes('poll_votes_poll_id_user_id_key')) {
    return 'You have already voted in this poll.';
  }
  if (lower.includes('idx_reviews_unique')) {
    return 'You have already submitted a review for this outing.';
  }
  if (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('offline')
  ) {
    return 'Looks like you are offline. Check your connection and try again.';
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return 'That took a bit too long. Please try again in a moment.';
  }
  if (lower.includes('jwt') || lower.includes('session expired') || lower.includes('refresh_token')) {
    return 'Your session expired. Please sign in again to continue.';
  }
  if (
    lower.includes('pgrst') ||
    lower.includes('violates') ||
    lower.includes('syntax error') ||
    lower.includes('permission denied') ||
    lower.includes('relation "') ||
    lower.includes('column "') ||
    lower.includes('typeerror:') ||
    lower.includes('referenceerror:')
  ) {
    return 'Something went wrong while completing that request. Please try again.';
  }
  return raw;
}
