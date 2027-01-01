import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import type {
  GroupSizePref,
  JoinMode,
  Plan,
  PlanJoinRequest,
  PlanParticipant,
  PlanSearchRow,
  PlanStatus,
  PlanVisibility,
} from '../types/database';

export interface SearchPlansParams {
  query?: string | null;
  categoryId?: string | null;
  city?: string | null;
  startsAfter?: string | null;
  startsBefore?: string | null;
  maxBudgetMinor?: number | null;
  minBudgetMinor?: number | null;
  groupSize?: GroupSizePref | null;
  genderPreference?: string | null;
  hasSpots?: boolean;
  verifiedOnly?: boolean;
  userLat?: number | null;
  userLng?: number | null;
  maxDistanceKm?: number | null;
  sort?: 'soonest' | 'closest' | 'newest' | 'most_spots';
  limit?: number;
  offset?: number;
}

export async function searchPlans(params: SearchPlansParams): Promise<PlanSearchRow[]> {
  if (isCustomBackendConfigured) {
    const qs = new URLSearchParams({ mode: 'social' });
    if (params.city) qs.set('city', params.city);
    const res = await apiFetch<{ plans: any[] }>(`/api/plans?${qs.toString()}`);
    return (res.plans ?? []).map((p) => ({
      id: p.id,
      host_id: p.hostId,
      title: p.title,
      description: p.description,
      category_id: p.categorySlug,
      category_slug: p.categorySlug,
      category_name: p.categoryName,
      city: p.city,
      area: p.area,
      venue_name: p.venueName || p.area,
      starts_at: p.startsAt,
      ends_at: p.endsAt,
      max_participants: p.maxParticipants,
      current_participants: p.acceptedCount,
      available_spots: p.availableSpots,
      status: p.status,
      budget_range_label: p.budgetLabel,
      estimated_budget_minor: p.estimatedBudgetMinor,
      currency: p.currency,
      cover_image_url: p.coverImageUrl,
      gallery_urls: p.galleryUrls ?? [],
    })) as unknown as PlanSearchRow[];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('search_plans', {
    p_query: params.query || null,
    p_category_id: params.categoryId || null,
    p_city: params.city || null,
    p_starts_after: params.startsAfter || null,
    p_starts_before: params.startsBefore || null,
    p_max_budget_minor: params.maxBudgetMinor ?? null,
    p_min_budget_minor: params.minBudgetMinor ?? null,
    p_group_size: params.groupSize || null,
    p_gender_preference: params.genderPreference || null,
    p_has_spots: params.hasSpots ?? true,
    p_verified_only: params.verifiedOnly ?? false,
    p_user_lat: params.userLat ?? null,
    p_user_lng: params.userLng ?? null,
    p_max_distance_km: params.maxDistanceKm ?? null,
    p_sort: params.sort ?? 'soonest',
    p_limit: params.limit ?? 20,
    p_offset: params.offset ?? 0,
  });
  if (error) throw error;
  return (data ?? []) as PlanSearchRow[];
}

export interface CreatePlanInput {
  category_id: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at?: string | null;
  venue_name: string;
  address?: string | null;
  meeting_point?: string | null;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  estimated_budget_minor: number;
  currency: string;
  max_participants: number;
  min_age?: number | null;
  max_age?: number | null;
  gender_preference: string;
  preferred_group_size: GroupSizePref;
  visibility: PlanVisibility;
  join_mode: JoinMode;
  joining_rules?: string | null;
  verified_only: boolean;
  is_public_place: boolean;
  cover_image_url?: string | null;
  status: 'draft' | 'open';
}

export async function createPlan(input: CreatePlanInput): Promise<Plan> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ plan: any }>('/api/plans', {
      method: 'POST',
      body: JSON.stringify({
        mode: 'social',
        title: input.title,
        description: input.description,
        categorySlug: input.category_id,
        categoryName: input.category_id,
        city: input.city,
        area: input.venue_name || input.city,
        venueName: input.venue_name,
        privateAddress: input.address ?? null,
        lat: input.latitude ?? null,
        lng: input.longitude ?? null,
        startsAt: input.starts_at,
        endsAt: input.ends_at ?? null,
        maxParticipants: input.max_participants,
        estimatedBudgetMinor: input.estimated_budget_minor,
        currency: input.currency,
        coverImageUrl: input.cover_image_url ?? null,
      }),
    });
    return {
      ...input,
      id: res.plan.id,
      host_id: res.plan.hostId,
      current_participants: res.plan.acceptedCount,
      status: res.plan.status,
      created_at: new Date().toISOString(),
    } as unknown as Plan;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('create_plan_atomic', {
    p_category_id: input.category_id,
    p_title: input.title,
    p_description: input.description,
    p_starts_at: input.starts_at,
    p_venue_name: input.venue_name,
    p_city: input.city,
    p_max_participants: input.max_participants,
    p_ends_at: input.ends_at ?? null,
    p_address: input.address ?? null,
    p_meeting_point: input.meeting_point ?? null,
    p_latitude: input.latitude ?? null,
    p_longitude: input.longitude ?? null,
    p_estimated_budget_minor: input.estimated_budget_minor,
    p_currency: input.currency,
    p_min_age: input.min_age ?? null,
    p_max_age: input.max_age ?? null,
    p_gender_preference: input.gender_preference,
    p_preferred_group_size: input.preferred_group_size,
    p_visibility: input.visibility,
    p_join_mode: input.join_mode,
    p_joining_rules: input.joining_rules ?? null,
    p_verified_only: input.verified_only,
    p_is_public_place: input.is_public_place,
    p_cover_image_url: input.cover_image_url ?? null,
    p_status: input.status,
  });
  if (error) throw error;
  return data as Plan;
}

export async function updatePlan(
  planId: string,
  updates: Partial<Omit<CreatePlanInput, 'status'>> & {
    status?: PlanStatus;
    area?: string | null;
    min_participants?: number;
    flexible_time?: boolean;
    activity_metadata?: Record<string, string>;
  }
) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ plan: any }>(`/api/plans/${planId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        ...(updates.title !== undefined ? { title: updates.title } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.area !== undefined ? { area: updates.area } : {}),
        ...(updates.venue_name !== undefined ? { venueName: updates.venue_name } : {}),
        ...(updates.address !== undefined ? { privateAddress: updates.address } : {}),
        ...(updates.starts_at !== undefined ? { startsAt: updates.starts_at } : {}),
        ...(updates.ends_at !== undefined ? { endsAt: updates.ends_at } : {}),
        ...(updates.max_participants !== undefined ? { maxParticipants: updates.max_participants } : {}),
        ...(updates.estimated_budget_minor !== undefined ? { estimatedBudgetMinor: updates.estimated_budget_minor } : {}),
        ...(updates.cover_image_url !== undefined ? { coverImageUrl: updates.cover_image_url } : {}),
        ...(updates.status !== undefined ? { status: updates.status } : {}),
      }),
    });
    return res.plan as Plan;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('plans')
    .update(updates)
    .eq('id', planId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Plan;
}

export async function fetchPlanDetail(planId: string, userId?: string | null) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{
      plan: any;
      participants?: Array<{ user_id: string; profile: any }>;
      myMembershipStatus: string | null;
    }>(`/api/plans/${planId}`);
    const p = res.plan;
    const h = p.host;
    return {
      plan: {
        ...p,
        host_id: p.hostId,
        starts_at: p.startsAt,
        ends_at: p.endsAt,
        max_participants: p.maxParticipants,
        current_participants: p.acceptedCount,
        estimated_budget_minor: p.estimatedBudgetMinor,
        cover_image_url: p.coverImageUrl,
        venue_name: p.venueName || p.area,
        address: p.privateAddress,
        category: { id: p.categorySlug, slug: p.categorySlug, name: p.categoryName },
        host: h
          ? {
              id: String(h.userId || p.hostId),
              full_name: h.fullName,
              avatar_url: h.avatarUrl ?? null,
              bio: h.bio ?? '',
              identity_verified: Boolean(h.verified),
              birth_year: typeof h.age === 'number' ? new Date().getFullYear() - h.age : null,
            }
          : null,
      },
      participants: (res.participants ?? []).map((m) => ({
        user_id: m.user_id,
        profile: m.profile
          ? {
              id: String(m.profile.userId || m.user_id),
              full_name: m.profile.fullName,
              avatar_url: m.profile.avatarUrl ?? null,
            }
          : null,
      })) as unknown as PlanParticipant[],
      isSaved: res.myMembershipStatus === 'interested',
      myRequest: res.myMembershipStatus
        ? ({ id: `${p.id}:${userId || 'me'}`, plan_id: p.id, status: res.myMembershipStatus === 'accepted' ? 'approved' : res.myMembershipStatus === 'declined' ? 'rejected' : res.myMembershipStatus } as unknown as PlanJoinRequest)
        : null,
      conversation: null,
    };
  }
  assertSupabaseConfigured();
  const [planRes, participantsRes, savedRes, myReqRes, convRes] = await Promise.all([
    supabase
      .from('plans')
      .select('*, category:activity_categories(*), host:profiles!plans_host_id_fkey(*)')
      .eq('id', planId)
      .single(),
    supabase
      .from('plan_participants')
      .select('*, profile:profiles(*)')
      .eq('plan_id', planId)
      .eq('status', 'active')
      .order('joined_at', { ascending: true }),
    userId
      ? supabase.from('saved_plans').select('id').eq('user_id', userId).eq('plan_id', planId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    userId
      ? supabase
          .from('plan_join_requests')
          .select('*')
          .eq('plan_id', planId)
          .eq('user_id', userId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    userId
      ? supabase.from('conversations').select('id, is_read_only').eq('plan_id', planId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (planRes.error) throw planRes.error;
  return {
    plan: planRes.data,
    participants: (participantsRes.data ?? []) as PlanParticipant[],
    isSaved: Boolean(savedRes.data),
    myRequest: (myReqRes.data as PlanJoinRequest | null) ?? null,
    conversation: convRes.data ?? null,
  };
}

export async function fetchJoinRequests(planId: string): Promise<PlanJoinRequest[]> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ requests: any[] }>(`/api/plans/${planId}/requests`);
    return (res.requests ?? []).map((r) => ({
      id: r.id,
      plan_id: r.planId,
      user_id: r.userId,
      status: r.status === 'accepted' ? 'approved' : r.status === 'declined' ? 'rejected' : r.status,
      note: r.note,
      created_at: r.createdAt,
      profile: r.profile
        ? {
            id: r.profile.userId,
            full_name: r.profile.fullName,
            avatar_url: r.profile.avatarUrl,
            city: r.profile.city,
          }
        : undefined,
    })) as unknown as PlanJoinRequest[];
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('plan_join_requests')
    .select('*, profile:profiles(*)')
    .eq('plan_id', planId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PlanJoinRequest[];
}

export async function joinOrRequestPlan(planId: string, note?: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/plans/${planId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'request_join', message: note ?? undefined }),
    });
    return { outcome: 'requested' as const, request_id: `${planId}:pending` };
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('join_plan_atomic', {
    p_plan_id: planId,
    p_note: note ?? null,
  });
  if (error) throw error;
  return data as { outcome: 'joined' | 'requested'; request_id?: string };
}

export async function reviewJoinRequest(requestId: string, decision: 'approved' | 'rejected') {
  if (isCustomBackendConfigured) {
    const [planId, guestUserId] = requestId.split(':');
    return apiFetch(`/api/plans/${planId}/respond`, {
      method: 'POST',
      body: JSON.stringify({
        guestUserId,
        decision: decision === 'approved' ? 'accepted' : 'declined',
      }),
    });
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('review_join_request_atomic', {
    p_request_id: requestId,
    p_decision: decision,
  });
  if (error) throw error;
  return data;
}

export async function withdrawJoinRequest(requestId: string) {
  if (isCustomBackendConfigured) {
    const [planId] = requestId.split(':');
    await apiFetch(`/api/plans/${planId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: 'withdraw' }),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('withdraw_join_request_atomic', {
    p_request_id: requestId,
  });
  if (error) throw error;
}

export async function leaveOrRemoveParticipant(
  planId: string,
  userId: string,
  reopenIfClosed = true
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('leave_or_remove_participant_atomic', {
    p_plan_id: planId,
    p_user_id: userId,
    p_reopen_if_closed: reopenIfClosed,
  });
  if (error) throw error;
  return data;
}

export async function cancelPlan(planId: string, reason?: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/plans/${planId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('cancel_plan_atomic', {
    p_plan_id: planId,
    p_reason: reason ?? null,
  });
  if (error) throw error;
}

export async function completePlan(planId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/plans/${planId}/complete`, { method: 'POST' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('complete_plan_atomic', {
    p_plan_id: planId,
  });
  if (error) throw error;
}

export async function ratePlanParticipant(
  planId: string,
  rateeId: string,
  stars: number,
  comment?: string
) {
  if (isCustomBackendConfigured) {
    return apiFetch<{
      ok: boolean;
      reliabilityRating: number;
      ratingCount: number;
      lastMinuteCancelCount: number;
    }>(`/api/plans/${planId}/rate`, {
      method: 'POST',
      body: JSON.stringify({ rateeId, stars, comment }),
    });
  }
  throw new Error('Participant rating requires the custom backend.');
}

export async function toggleSavePlan(userId: string, planId: string, currentlySaved: boolean) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/plans/${planId}/action`, {
      method: 'POST',
      body: JSON.stringify({ action: currentlySaved ? 'withdraw' : 'interested' }),
    });
    return !currentlySaved;
  }
  assertSupabaseConfigured();
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_plans')
      .delete()
      .eq('user_id', userId)
      .eq('plan_id', planId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase.from('saved_plans').insert({ user_id: userId, plan_id: planId });
    if (error) throw error;
    return true;
  }
}

export async function inviteFriendToPlan(
  planId: string,
  inviterId: string,
  inviteeId: string,
  message?: string
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('plan_invitations')
    .insert({ plan_id: planId, inviter_id: inviterId, invitee_id: inviteeId, message })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchMyPlansBuckets(userId: string) {
  if (isCustomBackendConfigured) {
    return apiFetch<{
      createdByMe: any[];
      joinedByMe: any[];
      upcoming: any[];
      pendingRequests: any[];
      completed: any[];
      cancelled: any[];
      saved: any[];
    }>('/api/plans/mine/buckets');
  }
  assertSupabaseConfigured();
  const [hostedRes, participatingRes, requestsRes, savedRes] = await Promise.all([
    supabase
      .from('plans')
      .select('*, category:activity_categories(*)')
      .eq('host_id', userId)
      .order('starts_at', { ascending: true }),
    supabase
      .from('plan_participants')
      .select('status, plan:plans(*, category:activity_categories(*))')
      .eq('user_id', userId)
      .eq('status', 'active'),
    supabase
      .from('plan_join_requests')
      .select('*, plan:plans(*, category:activity_categories(*))')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false }),
    supabase
      .from('saved_plans')
      .select('plan:plans(*, category:activity_categories(*))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (hostedRes.error) throw hostedRes.error;
  if (participatingRes.error) throw participatingRes.error;
  if (requestsRes.error) throw requestsRes.error;
  if (savedRes.error) throw savedRes.error;

  const createdByMe = hostedRes.data ?? [];
  const allJoined = (participatingRes.data ?? [])
    .map((r: any) => r.plan)
    .filter((p: any) => p && p.host_id !== userId);
  const allMine = [
    ...createdByMe,
    ...allJoined.filter((j: any) => !createdByMe.some((c: any) => c.id === j.id)),
  ];

  const now = Date.now();
  return {
    createdByMe,
    joinedByMe: allJoined,
    upcoming: allMine.filter(
      (p: any) =>
        (p.status === 'open' || p.status === 'closed') &&
        new Date(p.starts_at).getTime() >= now - 3 * 3600 * 1000
    ),
    pendingRequests: requestsRes.data ?? [],
    completed: allMine.filter((p: any) => p.status === 'completed'),
    cancelled: allMine.filter((p: any) => p.status === 'cancelled'),
    saved: (savedRes.data ?? []).map((r: any) => r.plan).filter(Boolean),
  };
}
