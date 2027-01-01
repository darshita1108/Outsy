import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch, API_BASE_URL, getAccessToken, isCustomBackendConfigured } from '../lib/apiClient';
import type {
  ActivityCategory,
  GenderOption,
  GroupSizePref,
  Profile,
  SupportedCity,
  UserPrivateData,
  UserPrivacySettings,
} from '../types/database';

export async function fetchActivityCategories(): Promise<ActivityCategory[]> {
  if (isCustomBackendConfigured) {
    return [
      { id: 'cat-coffee', slug: 'coffee', name: 'Coffee & Cafes', icon: 'cafe-outline', sort_order: 1, is_active: true },
      { id: 'cat-food', slug: 'dining', name: 'Dinner & Drinks', icon: 'restaurant-outline', sort_order: 2, is_active: true },
      { id: 'cat-outdoors', slug: 'outdoors', name: 'Walks & Outdoors', icon: 'walk-outline', sort_order: 3, is_active: true },
      { id: 'cat-music', slug: 'concerts', name: 'Live Music & Events', icon: 'musical-notes-outline', sort_order: 4, is_active: true },
      { id: 'cat-movies', slug: 'movies', name: 'Movies & Theatre', icon: 'film-outline', sort_order: 5, is_active: true },
      { id: 'cat-sports', slug: 'sports', name: 'Sports & Fitness', icon: 'tennisball-outline', sort_order: 6, is_active: true },
      { id: 'cat-games', slug: 'games', name: 'Board Games & Hangouts', icon: 'game-controller-outline', sort_order: 7, is_active: true },
      { id: 'cat-art', slug: 'arts', name: 'Art, Books & Museums', icon: 'color-palette-outline', sort_order: 8, is_active: true },
    ] as unknown as ActivityCategory[];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('activity_categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ActivityCategory[];
}

export async function fetchSupportedCities(): Promise<SupportedCity[]> {
  if (isCustomBackendConfigured) {
    return [
      { id: 'city-pune', name: 'Pune', state: 'MH', country: 'IN', country_code: 'IN', latitude: 18.5204, longitude: 73.8567, is_active: true, sort_order: 1 },
      { id: 'city-mumbai', name: 'Mumbai', state: 'MH', country: 'IN', country_code: 'IN', latitude: 19.076, longitude: 72.8777, is_active: true, sort_order: 2 },
      { id: 'city-bengaluru', name: 'Bengaluru', state: 'KA', country: 'IN', country_code: 'IN', latitude: 12.9716, longitude: 77.5946, is_active: true, sort_order: 3 },
      { id: 'city-delhi', name: 'New Delhi', state: 'DL', country: 'IN', country_code: 'IN', latitude: 28.6139, longitude: 77.209, is_active: true, sort_order: 4 },
      { id: 'city-nyc', name: 'New York', state: 'NY', country: 'US', country_code: 'US', latitude: 40.7128, longitude: -74.006, is_active: true, sort_order: 5 },
      { id: 'city-sf', name: 'San Francisco', state: 'CA', country: 'US', country_code: 'US', latitude: 37.7749, longitude: -122.4194, is_active: true, sort_order: 6 },
      { id: 'city-london', name: 'London', state: 'ENG', country: 'GB', country_code: 'GB', latitude: 51.5074, longitude: -0.1278, is_active: true, sort_order: 7 },
    ] as unknown as SupportedCity[];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('supported_cities')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SupportedCity[];
}

export interface OnboardingPayload {
  full_name: string;
  date_of_birth: string;
  gender: GenderOption;
  avatar_url?: string | null;
  city: string;
  preferred_areas?: string[];
  new_to_city?: boolean;
  approx_lat?: number | null;
  approx_lng?: number | null;
  bio: string;
  preferred_group_size: GroupSizePref;
  social_preferences: string[];
  budget_min_minor: number | null;
  budget_max_minor: number | null;
  women_only_preference: boolean;
  interests: string[];
  favorite_category_ids: string[];
  privacy: Partial<UserPrivacySettings>;
}

export async function saveOnboarding(userId: string, payload: OnboardingPayload): Promise<Profile> {
  if (isCustomBackendConfigured) {
    const approxLat = payload.approx_lat != null ? Math.round(payload.approx_lat * 100) / 100 : null;
    const approxLng = payload.approx_lng != null ? Math.round(payload.approx_lng * 100) / 100 : null;
    const res = await apiFetch<{ profile: Record<string, any> }>('/api/profiles/me', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: payload.full_name.trim(),
        dateOfBirth: payload.date_of_birth,
        gender: payload.gender,
        avatarUrl: payload.avatar_url ?? undefined,
        city: payload.city.trim(),
        approxLat,
        approxLng,
        bio: payload.bio.trim(),
        interests: payload.interests,
        onboardingCompleted: true,
        ...(payload.privacy.show_age !== undefined ? { showAge: payload.privacy.show_age } : {}),
        ...(payload.privacy.show_city !== undefined ? { showCity: payload.privacy.show_city } : {}),
      }),
    });
    return {
      id: userId,
      full_name: res.profile.fullName,
      city: res.profile.city,
      avatar_url: res.profile.avatarUrl ?? null,
      bio: res.profile.bio ?? '',
      onboarding_completed: true,
    } as unknown as Profile;
  }
  assertSupabaseConfigured();
  const birthYear = Number(payload.date_of_birth.slice(0, 4));
  // Round approximate coordinates to ~1.1km precision for user privacy
  const approxLat = payload.approx_lat != null ? Math.round(payload.approx_lat * 100) / 100 : null;
  const approxLng = payload.approx_lng != null ? Math.round(payload.approx_lng * 100) / 100 : null;

  const { data: profile, error: profErr } = await supabase
    .from('profiles')
    .update({
      full_name: payload.full_name.trim(),
      birth_year: birthYear,
      gender: payload.gender,
      avatar_url: payload.avatar_url ?? undefined,
      city: payload.city.trim(),
      preferred_areas: payload.preferred_areas ?? [],
      new_to_city: payload.new_to_city ?? false,
      approx_lat: approxLat,
      approx_lng: approxLng,
      bio: payload.bio.trim() || null,
      preferred_group_size: payload.preferred_group_size,
      social_preferences: payload.social_preferences,
      budget_min_minor: payload.budget_min_minor,
      budget_max_minor: payload.budget_max_minor,
      women_only_preference: payload.women_only_preference,
      onboarding_completed: true,
    })
    .eq('id', userId)
    .select('*')
    .single();
  if (profErr) throw profErr;

  const { error: privErr } = await supabase
    .from('user_private_data')
    .upsert({ user_id: userId, date_of_birth: payload.date_of_birth });
  if (privErr) throw privErr;

  if (Object.keys(payload.privacy).length > 0) {
    const { error: psErr } = await supabase
      .from('user_privacy_settings')
      .upsert({ user_id: userId, ...payload.privacy });
    if (psErr) throw psErr;
  }

  await replaceInterestsAndFavorites(userId, payload.interests, payload.favorite_category_ids);
  return profile as Profile;
}

async function replaceInterestsAndFavorites(userId: string, interests: string[], categoryIds: string[]) {
  const { error: delIntErr } = await supabase.from('user_interests').delete().eq('user_id', userId);
  if (delIntErr) throw delIntErr;
  const interestRows = Array.from(new Set(interests.map((i) => i.trim()).filter(Boolean))).map(
    (interest) => ({ user_id: userId, interest })
  );
  if (interestRows.length > 0) {
    const { error } = await supabase.from('user_interests').insert(interestRows);
    if (error) throw error;
  }

  const { error: delCatErr } = await supabase.from('user_activity_preferences').delete().eq('user_id', userId);
  if (delCatErr) throw delCatErr;
  const catRows = Array.from(new Set(categoryIds)).map((category_id) => ({
    user_id: userId,
    category_id,
    is_favorite: true,
  }));
  if (catRows.length > 0) {
    const { error } = await supabase.from('user_activity_preferences').insert(catRows);
    if (error) throw error;
  }
}

export interface ProfileDetailsPayload {
  full_name: string;
  avatar_url?: string | null;
  city: string;
  /** Only sent when the city changed and fresh approximate coordinates are known. */
  approx_lat?: number | null;
  approx_lng?: number | null;
  bio: string;
  preferred_group_size: GroupSizePref;
  budget_min_minor: number | null;
  budget_max_minor: number | null;
  interests: string[];
  favorite_category_ids: string[];
}

/** Updates editable profile fields only — never touches date of birth or onboarding-only data. */
export async function updateProfileDetails(userId: string, payload: ProfileDetailsPayload): Promise<Profile> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ profile: Record<string, any> }>('/api/profiles/me', {
      method: 'PUT',
      body: JSON.stringify({
        fullName: payload.full_name.trim(),
        city: payload.city.trim(),
        bio: payload.bio.trim(),
        interests: payload.interests,
        ...(payload.avatar_url !== undefined ? { avatarUrl: payload.avatar_url } : {}),
        ...(payload.approx_lat !== undefined ? { approxLat: payload.approx_lat } : {}),
        ...(payload.approx_lng !== undefined ? { approxLng: payload.approx_lng } : {}),
      }),
    });
    return {
      id: userId,
      full_name: res.profile.fullName,
      city: res.profile.city,
      avatar_url: res.profile.avatarUrl ?? null,
      bio: res.profile.bio ?? '',
      onboarding_completed: Boolean(res.profile.onboardingCompleted),
    } as unknown as Profile;
  }
  assertSupabaseConfigured();
  const updates: Record<string, unknown> = {
    full_name: payload.full_name.trim(),
    city: payload.city.trim(),
    bio: payload.bio.trim() || null,
    preferred_group_size: payload.preferred_group_size,
    budget_min_minor: payload.budget_min_minor,
    budget_max_minor: payload.budget_max_minor,
  };
  if (payload.avatar_url !== undefined) updates.avatar_url = payload.avatar_url;
  if (payload.approx_lat !== undefined && payload.approx_lng !== undefined) {
    updates.approx_lat = payload.approx_lat != null ? Math.round(payload.approx_lat * 100) / 100 : null;
    updates.approx_lng = payload.approx_lng != null ? Math.round(payload.approx_lng * 100) / 100 : null;
  }
  const { data, error } = await supabase.from('profiles').update(updates).eq('id', userId).select('*').single();
  if (error) throw error;
  await replaceInterestsAndFavorites(userId, payload.interests, payload.favorite_category_ids);
  return data as Profile;
}

export async function fetchProfileDetail(userId: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ profile: Record<string, any> }>(`/api/profiles/${userId}`);
    const p = res.profile;
    return {
      profile: {
        id: String(p.userId || userId),
        full_name: p.fullName,
        avatar_url: p.avatarUrl ?? null,
        city: p.city ?? null,
        bio: p.bio ?? '',
        preferred_group_size: p.preferredGroupSize ?? 'small_group',
        birth_year: typeof p.age === 'number' ? new Date().getFullYear() - p.age : null,
        phone_verified: Boolean(p.verified),
        identity_verified: Boolean(p.verified),
        reliability_rating: Number(p.reliabilityRating ?? 5),
        rating_count: Number(p.ratingCount ?? 0),
        last_minute_cancel_count: Number(p.lastMinuteCancelCount ?? 0),
      } as unknown as Profile,
      interests: (p.interests ?? []) as string[],
      favoriteCategoryIds: [] as string[],
      attendanceRecords: [] as any[],
      reviews: [] as any[],
      completedOutingsCount: 0,
    };
  }
  assertSupabaseConfigured();
  const [profileRes, interestsRes, prefsRes, attendanceRes, reviewsRes, completedRes] =
    await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).single(),
      supabase.from('user_interests').select('interest').eq('user_id', userId),
      supabase
        .from('user_activity_preferences')
        .select('category_id, is_favorite')
        .eq('user_id', userId),
      supabase.from('attendance_records').select('*').eq('user_id', userId),
      supabase
        .from('reviews')
        .select('*, reviewer:profiles!reviews_reviewer_id_fkey(id, full_name, avatar_url)')
        .eq('reviewee_id', userId)
        .eq('is_hidden', false)
        .order('created_at', { ascending: false }),
      supabase
        .from('plan_participants')
        .select('plan_id, plans!inner(status)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .eq('plans.status', 'completed'),
    ]);

  if (profileRes.error) throw profileRes.error;
  return {
    profile: profileRes.data as Profile,
    interests: (interestsRes.data ?? []).map((r: { interest: string }) => r.interest),
    favoriteCategoryIds: (prefsRes.data ?? []).map((r: { category_id: string }) => r.category_id),
    attendanceRecords: attendanceRes.data ?? [],
    reviews: reviewsRes.data ?? [],
    completedOutingsCount: (completedRes.data ?? []).length,
  };
}

export async function fetchMyPrivateData(userId: string): Promise<UserPrivateData | null> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('user_private_data')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as UserPrivateData | null;
}

export async function fetchMyPrivacySettings(userId: string): Promise<UserPrivacySettings | null> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ profile: Record<string, any> | null }>('/api/profiles/me');
    const p = res.profile;
    if (!p) return null;
    return {
      user_id: userId,
      show_age: Boolean(p.showAge ?? true),
      show_city: Boolean(p.showCity ?? true),
      show_attendance_history: Boolean(p.showActivity ?? true),
    } as unknown as UserPrivacySettings;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('user_privacy_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as UserPrivacySettings | null;
}

export async function updatePrivacySettings(
  userId: string,
  updates: Partial<Omit<UserPrivacySettings, 'user_id'>>
): Promise<UserPrivacySettings> {
  if (isCustomBackendConfigured) {
    await apiFetch('/api/profiles/me', {
      method: 'PUT',
      body: JSON.stringify({
        ...(updates.show_age !== undefined ? { showAge: updates.show_age } : {}),
        ...(updates.show_city !== undefined ? { showCity: updates.show_city } : {}),
        ...(updates.show_attendance_history !== undefined ? { showActivity: updates.show_attendance_history } : {}),
      }),
    });
    return { user_id: userId, ...updates } as UserPrivacySettings;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('user_privacy_settings')
    .upsert({ user_id: userId, ...updates })
    .select('*')
    .single();
  if (error) throw error;
  return data as UserPrivacySettings;
}

export async function uploadAvatarImage(userId: string, uri: string, mimeType = 'image/jpeg'): Promise<string> {
  if (isCustomBackendConfigured) {
    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const signed = await apiFetch<{ mode: 's3' | 'local'; uploadUrl: string; publicUrl: string }>(
      '/api/media/signed-url',
      {
        method: 'POST',
        body: JSON.stringify({ folder: 'avatars', contentType: mimeType, ext }),
      }
    );
    const response = await fetch(uri);
    const blob = await response.blob();
    if (blob.size > 5 * 1024 * 1024) {
      throw new Error('Profile photo must be smaller than 5 MB.');
    }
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
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const filePath = `${userId}/avatar-${Date.now()}.${ext}`;
  const response = await fetch(uri);
  const blob = await response.blob();
  if (blob.size > 5 * 1024 * 1024) {
    throw new Error('Profile photo must be smaller than 5 MB.');
  }
  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(filePath, blob, { contentType: mimeType, upsert: true });
  if (uploadErr) throw uploadErr;
  const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function discoverPeople(params: {
  myUserId: string;
  city?: string | null;
  categoryId?: string | null;
  groupSize?: GroupSizePref | null;
  limit?: number;
}) {
  assertSupabaseConfigured();
  let query = supabase
    .from('profiles')
    .select('*, user_interests(interest), user_activity_preferences(category_id)')
    .eq('account_status', 'active')
    .eq('onboarding_completed', true)
    .neq('id', params.myUserId)
    .limit(params.limit ?? 30);

  if (params.city?.trim()) {
    query = query.ilike('city', params.city.trim());
  }
  if (params.groupSize && params.groupSize !== 'both') {
    query = query.in('preferred_group_size', [params.groupSize, 'both']);
  }

  const { data, error } = await query;
  if (error) throw error;

  let rows = data ?? [];
  if (params.categoryId) {
    rows = rows.filter((p: any) =>
      (p.user_activity_preferences ?? []).some(
        (pref: { category_id: string }) => pref.category_id === params.categoryId
      )
    );
  }
  return rows;
}
