import { API_BASE_URL, apiFetch, getAccessToken, isCustomBackendConfigured } from '../lib/apiClient';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';

export interface DateProfile {
  user_id: string;
  display_name: string;
  bio: string;
  intentions: 'long_term' | 'short_term_open' | 'figuring_out' | 'casual' | 'meaningful_connection' | null;
  photos: string[];
  prompts: Array<{ question: string; answer: string }>;
  interests: string[];
  height_cm: number | null;
  drinking: 'never' | 'socially' | 'often' | 'prefer_not_to_say' | null;
  smoking: 'never' | 'socially' | 'often' | 'prefer_not_to_say' | null;
  is_active: boolean;
  is_paused: boolean;
  is_hidden: boolean;
}

export interface DatePreferences {
  user_id: string;
  interested_in: string[];
  min_age: number;
  max_age: number;
  max_distance_km: number;
  preferred_intentions: string[];
}

export interface DateDiscoveryCandidate {
  user_id: string;
  display_name: string;
  age: number | null;
  city: string | null;
  bio: string;
  intentions: string | null;
  photos: string[];
  prompts: Array<{ question: string; answer: string }>;
  interests: string[];
  height_cm: number | null;
  drinking: string | null;
  smoking: string | null;
  distance_km: number | null;
  phone_verified: boolean;
  identity_verified: boolean;
}

export interface DateMatchRow {
  id: string;
  user_a: string;
  user_b: string;
  conversation_id: string | null;
  status: 'active' | 'unmatched';
  created_at: string;
  other_profile?: {
    user_id: string;
    display_name: string;
    photos: string[];
    bio: string;
    intentions: string | null;
  };
}

export interface DateInvitation {
  id: string;
  match_id: string;
  sender_id: string;
  recipient_id: string;
  activity: string;
  proposed_starts_at: string;
  area_or_venue: string;
  note: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
}

export async function fetchMyDateProfile(userId: string): Promise<DateProfile | null> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ preferences: any }>('/api/date/preferences');
    if (!res.preferences) return null;
    return {
      user_id: userId,
      display_name: 'Member',
      bio: '',
      intentions: res.preferences.datingIntentions?.[0] ?? null,
      photos: [],
      prompts: res.preferences.prompts ?? [],
      interests: res.preferences.preferredActivities ?? [],
      height_cm: null,
      drinking: null,
      smoking: null,
      is_active: res.preferences.dateModeStatus === 'active',
      is_paused: res.preferences.dateModeStatus === 'paused',
      is_hidden: false,
    };
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as DateProfile | null) ?? null;
}

export async function upsertDateProfile(
  userId: string,
  payload: Partial<Omit<DateProfile, 'user_id'>> & { display_name: string }
): Promise<DateProfile> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_profiles')
    .upsert({ user_id: userId, ...payload })
    .select('*')
    .single();
  if (error) throw error;
  return data as DateProfile;
}

export async function uploadDatePhoto(
  userId: string,
  uri: string,
  mimeType = 'image/jpeg'
): Promise<string> {
  if (isCustomBackendConfigured) {
    const ext = mimeType === 'image/png' ? 'png' : 'jpg';
    const res = await fetch(uri);
    const blob = await res.blob();
    if (blob.size > 5 * 1024 * 1024) throw new Error('Photo must be smaller than 5 MB.');
    const signed = await apiFetch<{ mode: 's3' | 'local'; uploadUrl: string; publicUrl: string }>(
      '/api/media/signed-url',
      {
        method: 'POST',
        body: JSON.stringify({ folder: 'avatars', contentType: mimeType, ext }),
      }
    );
    const targetUrl = signed.uploadUrl.startsWith('/') ? `${API_BASE_URL}${signed.uploadUrl}` : signed.uploadUrl;
    const token = signed.mode === 'local' ? await getAccessToken() : null;
    await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    return signed.publicUrl.startsWith('/') ? `${API_BASE_URL}${signed.publicUrl}` : signed.publicUrl;
  }
  assertSupabaseConfigured();
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const filePath = `${userId}/date-${Date.now()}.${ext}`;
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 5 * 1024 * 1024) throw new Error('Photo must be smaller than 5 MB.');
  const { error } = await supabase.storage
    .from('date-photos')
    .upload(filePath, blob, { contentType: mimeType, upsert: true });
  if (error) throw error;
  const { data } = supabase.storage.from('date-photos').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function fetchDatePreferences(userId: string): Promise<DatePreferences | null> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ preferences: any }>('/api/date/preferences');
    const p = res.preferences;
    if (!p) return null;
    return {
      user_id: userId,
      interested_in: p.interestedIn ?? ['everyone'],
      min_age: p.preferredMinAge ?? 21,
      max_age: p.preferredMaxAge ?? 35,
      max_distance_km: p.preferredDistanceKm ?? 25,
      preferred_intentions: p.datingIntentions ?? [],
    };
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_preferences')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as DatePreferences | null) ?? null;
}

export async function upsertDatePreferences(
  userId: string,
  prefs: Partial<Omit<DatePreferences, 'user_id'>>
): Promise<DatePreferences> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ preferences: any }>('/api/date/preferences', {
      method: 'PUT',
      body: JSON.stringify({
        ...(prefs.interested_in ? { interestedIn: prefs.interested_in } : {}),
        ...(prefs.min_age != null ? { preferredMinAge: prefs.min_age } : {}),
        ...(prefs.max_age != null ? { preferredMaxAge: prefs.max_age } : {}),
        ...(prefs.max_distance_km != null ? { preferredDistanceKm: prefs.max_distance_km } : {}),
        ...(prefs.preferred_intentions ? { datingIntentions: prefs.preferred_intentions } : {}),
      }),
    });
    const p = res.preferences ?? {};
    return {
      user_id: userId,
      interested_in: p.interestedIn ?? ['everyone'],
      min_age: p.preferredMinAge ?? 21,
      max_age: p.preferredMaxAge ?? 35,
      max_distance_km: p.preferredDistanceKm ?? 25,
      preferred_intentions: p.datingIntentions ?? [],
    };
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_preferences')
    .upsert({ user_id: userId, ...prefs })
    .select('*')
    .single();
  if (error) throw error;
  return data as DatePreferences;
}

export async function discoverDateCandidates(limit = 20): Promise<DateDiscoveryCandidate[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ candidates: DateDiscoveryCandidate[] }>('/api/date/discovery');
    return (res.candidates ?? []).slice(0, limit);
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('discover_date_profiles', { p_limit: limit });
  if (error) throw error;
  return (data ?? []) as DateDiscoveryCandidate[];
}

export async function recordDateSwipe(
  toUserId: string,
  action: 'like' | 'pass',
  note?: string
): Promise<{ matched: boolean; match_id?: string; conversation_id?: string }> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('record_date_swipe_atomic', {
    p_to_user_id: toUserId,
    p_action: action,
    p_note: note ?? null,
  });
  if (error) throw error;
  return data as { matched: boolean; match_id?: string; conversation_id?: string };
}

export async function fetchIncomingLikes(userId: string) {
  assertSupabaseConfigured();
  const { data: swipes, error } = await supabase
    .from('date_swipes')
    .select('id, from_user_id, note, created_at')
    .eq('to_user_id', userId)
    .eq('action', 'like')
    .order('created_at', { ascending: false });
  if (error) throw error;
  if (!swipes?.length) return [];

  const fromIds = swipes.map((s) => s.from_user_id);
  const [{ data: profiles }, { data: mySwipes }] = await Promise.all([
    supabase
      .from('date_profiles')
      .select('user_id, display_name, photos, bio, intentions, interests')
      .in('user_id', fromIds),
    supabase.from('date_swipes').select('to_user_id, action').eq('from_user_id', userId),
  ]);
  const actedSet = new Set((mySwipes ?? []).map((m) => m.to_user_id));

  return swipes
    .filter((s) => !actedSet.has(s.from_user_id))
    .map((s) => ({
      ...s,
      profile: (profiles ?? []).find((p) => p.user_id === s.from_user_id) ?? null,
    }))
    .filter((item) => item.profile !== null);
}

export async function fetchDateMatches(userId: string): Promise<DateMatchRow[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ matches: DateMatchRow[] }>('/api/date/matches');
    return res.matches ?? [];
  }
  assertSupabaseConfigured();
  const { data: matches, error } = await supabase
    .from('date_matches')
    .select('*')
    .or(`user_a.eq.${userId},user_b.eq.${userId}`)
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  if (!matches?.length) return [];

  const otherIds = matches.map((m) => (m.user_a === userId ? m.user_b : m.user_a));
  const { data: profiles } = await supabase
    .from('date_profiles')
    .select('user_id, display_name, photos, bio, intentions')
    .in('user_id', otherIds);

  return matches.map((m) => {
    const otherId = m.user_a === userId ? m.user_b : m.user_a;
    return {
      ...m,
      other_profile: (profiles ?? []).find((p) => p.user_id === otherId) ?? undefined,
    } as DateMatchRow;
  });
}

export async function unmatchDate(matchId: string) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('unmatch_date_atomic', { p_match_id: matchId });
  if (error) throw error;
}

export async function fetchDateInvitations(matchId: string): Promise<DateInvitation[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_invitations')
    .select('*')
    .eq('match_id', matchId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as DateInvitation[];
}

export async function createDateInvitation(params: {
  match_id: string;
  sender_id: string;
  recipient_id: string;
  activity: string;
  proposed_starts_at: string;
  area_or_venue: string;
  note?: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_invitations')
    .insert({ ...params, note: params.note?.trim() || null })
    .select('*')
    .single();
  if (error) throw error;
  return data as DateInvitation;
}

export async function respondDateInvitation(
  id: string,
  status: 'accepted' | 'declined' | 'cancelled'
) {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('date_invitations')
    .update({ status, responded_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}
