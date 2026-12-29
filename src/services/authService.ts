import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { assertSupabaseConfigured, SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from '../lib/supabase';
import {
  apiFetch,
  clearApiTokens,
  isCustomBackendConfigured,
  saveApiTokens,
} from '../lib/apiClient';
import type { AdminRoleType, Profile } from '../types/database';

WebBrowser.maybeCompleteAuthSession();

function getAuthRedirectUrl(): string {
  const raw = Linking.createURL('auth/callback');
  // In Expo Go on iOS over an HTTPS tunnel, Linking.createURL returns `exps://...`,
  // which Safari cannot open if not registered; Expo Go always handles `exp://`.
  if (Platform.OS !== 'web' && raw.startsWith('exps://')) {
    return raw.replace(/^exps:\/\//, 'exp://');
  }
  return raw;
}

export interface AuthProviderStatus {
  email: boolean;
  google: boolean;
  phone: boolean;
}

/**
 * Checks real enabled auth providers directly from Supabase /auth/v1/settings
 * so web clients never redirect the browser tab to a raw JSON 400 error page
 * when Google OAuth or Phone SMS is disabled in the Supabase dashboard.
 */
export async function fetchAuthProviderStatus(): Promise<AuthProviderStatus> {
  assertSupabaseConfigured();
  const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: SUPABASE_ANON_KEY },
  });
  if (!res.ok) {
    return { email: true, google: false, phone: false };
  }
  const data = await res.json();
  return {
    email: Boolean(data?.external?.email ?? true),
    google: Boolean(data?.external?.google),
    phone: Boolean(data?.external?.phone),
  };
}

export async function signUpWithEmail(email: string, password: string, fullName: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{
      user: { id: string; email: string; roles: string[] };
      accessToken: string;
      refreshToken: string;
    }>('/api/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email: email.trim(), password, fullName: fullName.trim() }),
    });
    await saveApiTokens(res.accessToken, res.refreshToken);
    return { user: res.user as any, session: { access_token: res.accessToken, user: res.user } as any };
  }
  assertSupabaseConfigured();
  const redirectTo = getAuthRedirectUrl();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: redirectTo,
      data: { full_name: fullName.trim() },
    },
  });
  if (error) throw error;
  return data;
}

export async function signInWithEmail(email: string, password: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{
      user: { id: string; email: string; roles: string[] };
      accessToken: string;
      refreshToken: string;
    }>('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email: email.trim(), password }),
    });
    await saveApiTokens(res.accessToken, res.refreshToken);
    return { user: res.user as any, session: { access_token: res.accessToken, user: res.user } as any };
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data;
}

export async function sendEmailMagicLink(email: string) {
  assertSupabaseConfigured();
  const redirectTo = getAuthRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo },
  });
  if (error) throw error;
  return data;
}

export async function sendPhoneOtp(phone: string) {
  assertSupabaseConfigured();
  const status = await fetchAuthProviderStatus().catch(() => null);
  if (status && !status.phone) {
    throw new Error(
      'Phone SMS login is not enabled on this Supabase project yet. Use Email or Magic Link right now, or enable Twilio/MSG91 in Supabase Dashboard → Authentication → Providers → Phone.'
    );
  }
  const { data, error } = await supabase.auth.signInWithOtp({
    phone: phone.trim(),
  });
  if (error) throw error;
  return data;
}

export async function verifyPhoneOtp(phone: string, token: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.auth.verifyOtp({
    phone: phone.trim(),
    token: token.trim(),
    type: 'sms',
  });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  assertSupabaseConfigured();
  // Prevent redirecting the web browser tab to supabase.co/auth/v1/authorize raw 400 JSON!
  const status = await fetchAuthProviderStatus().catch(() => null);
  if (status && !status.google) {
    throw new Error(
      'Google Sign-In is not enabled on this Supabase project yet. Use Email or Magic Link right now, or enable Google in Supabase Dashboard → Authentication → Providers → Google.'
    );
  }
  const redirectTo = getAuthRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: Platform.OS !== 'web',
    },
  });
  if (error) throw error;

  if (Platform.OS !== 'web' && data?.url) {
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type === 'cancel' || result.type === 'dismiss') {
      return { ...data, completed: false };
    }
    if (result.type === 'success' && result.url) {
      const parsed = new URL(result.url);
      const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
      const errDesc =
        hashParams.get('error_description') ??
        parsed.searchParams.get('error_description') ??
        parsed.searchParams.get('error');
      if (errDesc) {
        throw new Error(decodeURIComponent(errDesc));
      }

      const code = parsed.searchParams.get('code');
      if (code) {
        const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
        if (exErr) throw exErr;
        return { ...data, completed: true };
      } else {
        const access_token = hashParams.get('access_token') ?? parsed.searchParams.get('access_token');
        const refresh_token = hashParams.get('refresh_token') ?? parsed.searchParams.get('refresh_token');
        if (access_token && refresh_token) {
          const { error: sessErr } = await supabase.auth.setSession({ access_token, refresh_token });
          if (sessErr) throw sessErr;
          return { ...data, completed: true };
        }
      }
    }
  }
  return { ...data, completed: false };
}

export async function requestPasswordReset(email: string) {
  assertSupabaseConfigured();
  const redirectTo = getAuthRedirectUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw error;
}

export async function signOut() {
  if (isCustomBackendConfigured) {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    await clearApiTokens();
    return;
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function deleteMyAccount() {
  if (isCustomBackendConfigured) {
    const res = await apiFetch('/api/auth/account', { method: 'DELETE' });
    await clearApiTokens();
    return res;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke('delete-account', {
    method: 'POST',
  });
  if (error) throw error;
  await supabase.auth.signOut();
  return data;
}

export async function fetchMyProfileAndRole(userId: string): Promise<{
  profile: Profile | null;
  adminRole: AdminRoleType | null;
}> {
  assertSupabaseConfigured();
  const [profileRes, roleRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('admin_roles').select('role').eq('user_id', userId).maybeSingle(),
  ]);
  if (profileRes.error) throw profileRes.error;
  return {
    profile: (profileRes.data as Profile | null) ?? null,
    adminRole: (roleRes.data?.role as AdminRoleType | undefined) ?? null,
  };
}
