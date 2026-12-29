import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  InterestedPersonRow,
  PlanMemory,
  PlanPreferences,
  UserProfessionalDetails,
} from '../types/database';

export async function fetchInterestedPeople(planId: string): Promise<InterestedPersonRow[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ requests: any[] }>(`/api/plans/${planId}/requests`);
    return (res.requests ?? []).map((r) => ({
      request_id: r.id,
      user_id: r.userId,
      full_name: r.profile?.fullName ?? 'Member',
      avatar_url: r.profile?.avatarUrl ?? null,
      city: r.profile?.city ?? null,
      bio: r.profile?.bio ?? '',
      status: r.status,
      note: r.message ?? null,
      created_at: r.createdAt,
    })) as unknown as InterestedPersonRow[];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('get_interested_people_for_host', {
    p_plan_id: planId,
  });
  if (error) throw error;
  return (data ?? []) as InterestedPersonRow[];
}

export async function reviewJoinRequestV2(
  requestId: string,
  decision: 'approved' | 'rejected' | 'waitlisted'
) {
  if (isCustomBackendConfigured) {
    const mapped = decision === 'approved' ? 'accepted' : 'declined';
    return apiFetch(`/api/plans/requests/${requestId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: mapped }),
    });
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('review_join_request_v2', {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) throw error;
  return data;
}

export async function buildGroupAtomic(params: {
  planId: string;
  approveUserIds: string[];
  waitlistUserIds?: string[];
  rejectUserIds?: string[];
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('build_group_atomic', {
    p_plan_id: params.planId,
    p_approve_user_ids: params.approveUserIds,
    p_waitlist_user_ids: params.waitlistUserIds ?? [],
    p_reject_user_ids: params.rejectUserIds ?? [],
  });
  if (error) throw error;
  return data as { approved_count: number; current_participants: number; status: string };
}

export async function savePlanPreferences(prefs: Omit<PlanPreferences, 'plan_id'> & { plan_id: string }) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('plan_preferences').upsert(prefs);
  if (error) throw error;
}

export async function fetchProfessionalDetails(userId: string): Promise<UserProfessionalDetails | null> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('user_professional_details')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as UserProfessionalDetails | null) ?? null;
}

export async function saveProfessionalDetails(
  userId: string,
  details: Partial<Omit<UserProfessionalDetails, 'user_id' | 'company_verified'>>
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('user_professional_details')
    .upsert({ user_id: userId, ...details })
    .select('*')
    .single();
  if (error) throw error;
  return data as UserProfessionalDetails;
}

export async function fetchMyConversations(userId: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ conversations: any[] }>('/api/social/conversations');
    return (res.conversations ?? []).map((c) => ({
      ...c,
      lastMessage: c.latest_message,
      hasUnread: false,
    }));
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('conversation_members')
    .select(
      'conversation_id, last_read_at, conversation:conversations(id, plan_id, title, is_read_only, updated_at, plan:plans(starts_at, venue_name, city, status, category:activity_categories(name)))'
    )
    .eq('user_id', userId)
    .eq('is_active', true);
  if (error) throw error;

  const list = (data ?? []).map((row: any) => ({
    ...row.conversation,
    last_read_at: row.last_read_at,
  })).filter(Boolean);

  if (list.length === 0) return [];

  const convIds = list.map((c: any) => c.id);
  const { data: latestMsgs } = await supabase
    .from('messages')
    .select('conversation_id, body, message_type, created_at, sender:profiles!messages_sender_id_fkey(full_name)')
    .in('conversation_id', convIds)
    .order('created_at', { ascending: false })
    .limit(100);

  return list.map((c: any) => {
    const lastMessage = (latestMsgs ?? []).find((m: any) => m.conversation_id === c.id) ?? null;
    const hasUnread = Boolean(
      lastMessage && (!c.last_read_at || new Date(lastMessage.created_at) > new Date(c.last_read_at))
    );
    return { ...c, lastMessage, hasUnread };
  }).sort((a: any, b: any) => {
    const ta = a.lastMessage?.created_at ?? a.updated_at;
    const tb = b.lastMessage?.created_at ?? b.updated_at;
    return new Date(tb).getTime() - new Date(ta).getTime();
  });
}

export async function fetchPlanMemories(planId: string): Promise<PlanMemory[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('plan_memories')
    .select('*')
    .eq('plan_id', planId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PlanMemory[];
}

export async function uploadPlanMemory(
  planId: string,
  userId: string,
  uri: string,
  caption?: string,
  mimeType = 'image/jpeg'
): Promise<PlanMemory> {
  assertSupabaseConfigured();
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const path = `${planId}/${userId}-${Date.now()}.${ext}`;
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 8 * 1024 * 1024) throw new Error('Memory photo must be smaller than 8 MB.');

  const { error: upErr } = await supabase.storage
    .from('memories')
    .upload(path, blob, { contentType: mimeType });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('plan_memories')
    .insert({ plan_id: planId, user_id: userId, storage_path: path, caption: caption?.trim() || null })
    .select('*')
    .single();
  if (error) throw error;
  return data as PlanMemory;
}

export async function getMemorySignedUrl(storagePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('memories').createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

export async function fetchSearchHistory(userId: string): Promise<string[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ history: Array<{ query: string }> }>('/api/social/search-history');
    return Array.from(new Set((res.history ?? []).map((r) => r.query)));
  }
  assertSupabaseConfigured();
  const { data } = await supabase
    .from('search_history')
    .select('query')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(8);
  return Array.from(new Set((data ?? []).map((r: { query: string }) => r.query)));
}

export async function saveSearchQuery(userId: string, query: string, city?: string | null) {
  if (!query.trim()) return;
  if (isCustomBackendConfigured) {
    await apiFetch('/api/social/search-history', {
      method: 'POST',
      body: JSON.stringify({ query: query.trim().slice(0, 120) }),
    });
    return;
  }
  await supabase.from('search_history').insert({
    user_id: userId,
    query: query.trim().slice(0, 120),
    city: city ?? null,
  });
}

export async function searchPlansV2(params: {
  query?: string | null;
  categoryId?: string | null;
  city?: string | null;
  area?: string | null;
  startsAfter?: string | null;
  startsBefore?: string | null;
  timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'night' | null;
  maxBudgetMinor?: number | null;
  minBudgetMinor?: number | null;
  groupSize?: string | null;
  genderPreference?: string | null;
  joinMode?: string | null;
  minAge?: number | null;
  maxAge?: number | null;
  hasSpots?: boolean;
  verifiedOnly?: boolean;
  userLat?: number | null;
  userLng?: number | null;
  maxDistanceKm?: number | null;
  professionCategory?: string | null;
  sort?: 'soonest' | 'closest' | 'newest' | 'most_spots' | 'best_match';
  limit?: number;
}) {
  if (isCustomBackendConfigured) {
    const q = new URLSearchParams({ mode: 'social' });
    if (params.city) q.set('city', params.city);
    if (params.query) q.set('q', params.query);
    if (params.limit) q.set('limit', String(params.limit));
    const res = await apiFetch<{ plans: any[] }>(`/api/plans?${q.toString()}`);
    return res.plans ?? [];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('search_plans_v2', {
    p_query: params.query || null,
    p_category_id: params.categoryId || null,
    p_city: params.city || null,
    p_area: params.area || null,
    p_starts_after: params.startsAfter || null,
    p_starts_before: params.startsBefore || null,
    p_time_of_day: params.timeOfDay || null,
    p_max_budget_minor: params.maxBudgetMinor ?? null,
    p_min_budget_minor: params.minBudgetMinor ?? null,
    p_group_size: params.groupSize || null,
    p_gender_preference: params.genderPreference || null,
    p_join_mode: params.joinMode || null,
    p_min_age: params.minAge ?? null,
    p_max_age: params.maxAge ?? null,
    p_has_spots: params.hasSpots ?? true,
    p_verified_only: params.verifiedOnly ?? false,
    p_user_lat: params.userLat ?? null,
    p_user_lng: params.userLng ?? null,
    p_max_distance_km: params.maxDistanceKm ?? null,
    p_profession_category: params.professionCategory || null,
    p_sort: params.sort ?? 'soonest',
    p_limit: params.limit ?? 30,
    p_offset: 0,
  });
  if (error) throw error;
  return data ?? [];
}
