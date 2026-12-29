import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import type {
  AttendanceStatus,
  DisputeTargetType,
  FriendRecord,
  ReportTargetType,
  TrustedContact,
} from '../types/database';

export async function fetchFriendsAndRequests(userId: string): Promise<{
  friends: FriendRecord[];
  incoming: FriendRecord[];
  outgoing: FriendRecord[];
}> {
  if (isCustomBackendConfigured) {
    return apiFetch('/api/social/friends');
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('friends')
    .select(
      '*, requester:profiles!friends_requester_id_fkey(*), addressee:profiles!friends_addressee_id_fkey(*)'
    )
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
  if (error) throw error;

  const normalized = (data ?? []).map((row: any) => ({
    id: row.id,
    requester_id: row.requester_id,
    addressee_id: row.addressee_id,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    other_profile: row.requester_id === userId ? row.addressee : row.requester,
  })) as FriendRecord[];

  return {
    friends: normalized.filter((f) => f.status === 'accepted'),
    incoming: normalized.filter((f) => f.status === 'pending' && f.addressee_id === userId),
    outgoing: normalized.filter((f) => f.status === 'pending' && f.requester_id === userId),
  };
}

export async function fetchPreviousCompanions(userId: string) {
  assertSupabaseConfigured();
  const { data: myPlans } = await supabase
    .from('plan_participants')
    .select('plan_id, plans!inner(status)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .eq('plans.status', 'completed');

  const planIds = (myPlans ?? []).map((r: any) => r.plan_id);
  if (planIds.length === 0) return [];

  const { data, error } = await supabase
    .from('plan_participants')
    .select('user_id, profile:profiles(*)')
    .in('plan_id', planIds)
    .eq('status', 'active')
    .neq('user_id', userId);
  if (error) throw error;

  const map = new Map<string, any>();
  for (const row of data ?? []) {
    if (row.profile && !map.has(row.user_id)) {
      map.set(row.user_id, row.profile);
    }
  }
  return Array.from(map.values());
}

export async function sendFriendRequest(requesterId: string, addresseeId: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ friend: any }>('/api/social/friends/request', {
      method: 'POST',
      body: JSON.stringify({ addresseeId }),
    });
    return res.friend;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('friends')
    .insert({ requester_id: requesterId, addressee_id: addresseeId, status: 'pending' })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function respondFriendRequest(friendId: string, status: 'accepted' | 'rejected') {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/social/friends/${friendId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ status: status === 'accepted' ? 'accepted' : 'declined' }),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.from('friends').update({ status }).eq('id', friendId);
  if (error) throw error;
}

export async function removeFriend(friendId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/social/friends/${friendId}`, { method: 'DELETE' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.from('friends').delete().eq('id', friendId);
  if (error) throw error;
}

export async function blockUser(blockerId: string, blockedId: string, reason?: string) {
  if (isCustomBackendConfigured) {
    await apiFetch('/api/profiles/block', {
      method: 'POST',
      body: JSON.stringify({ userId: blockedId, reason: reason ?? undefined }),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('user_blocks')
    .upsert({ blocker_id: blockerId, blocked_id: blockedId, reason: reason ?? null });
  if (error) throw error;
}

export async function unblockUser(blockerId: string, blockedId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/profiles/block/${blockedId}`, { method: 'DELETE' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('user_blocks')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error) throw error;
}

export async function submitReport(params: {
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details?: string;
}) {
  if (isCustomBackendConfigured) {
    return apiFetch('/api/profiles/report', {
      method: 'POST',
      body: JSON.stringify({
        targetType: params.targetType,
        targetId: params.targetId,
        reason: params.reason.trim(),
        details: params.details?.trim() || undefined,
      }),
    });
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('reports')
    .insert({
      reporter_id: params.reporterId,
      target_type: params.targetType,
      target_id: params.targetId,
      reason: params.reason.trim(),
      details: params.details?.trim() || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function submitDispute(params: {
  userId: string;
  targetType: DisputeTargetType;
  targetId: string;
  reason: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('disputes')
    .insert({
      user_id: params.userId,
      target_type: params.targetType,
      target_id: params.targetId,
      reason: params.reason.trim(),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function confirmAttendance(params: {
  planId: string;
  userId: string;
  status: AttendanceStatus;
  confirmedBy: string;
  note?: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('attendance_records')
    .upsert(
      {
        plan_id: params.planId,
        user_id: params.userId,
        status: params.status,
        confirmed_by: params.confirmedBy,
        note: params.note ?? null,
      },
      { onConflict: 'plan_id,user_id' }
    )
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function submitReview(params: {
  planId: string;
  reviewerId: string;
  revieweeId?: string | null;
  rating: number;
  comment?: string;
  scope: 'experience' | 'companion';
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('reviews')
    .insert({
      plan_id: params.planId,
      reviewer_id: params.reviewerId,
      reviewee_id: params.revieweeId ?? null,
      rating: params.rating,
      comment: params.comment?.trim() || null,
      review_scope: params.scope,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchTrustedContacts(userId: string): Promise<TrustedContact[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('trusted_contacts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as TrustedContact[];
}

export async function addTrustedContact(
  userId: string,
  name: string,
  phoneNumber: string,
  relationship?: string
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('trusted_contacts')
    .insert({
      user_id: userId,
      name: name.trim(),
      phone_number: phoneNumber.trim(),
      relationship: relationship?.trim() || null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as TrustedContact;
}

export async function deleteTrustedContact(id: string) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('trusted_contacts').delete().eq('id', id);
  if (error) throw error;
}

export async function submitIdentityVerification(
  userId: string,
  selfieUri: string,
  mimeType = 'image/jpeg'
) {
  assertSupabaseConfigured();
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/selfie-${Date.now()}.${ext}`;
  const res = await fetch(selfieUri);
  const blob = await res.blob();
  if (blob.size > 5 * 1024 * 1024) throw new Error('Selfie must be smaller than 5 MB.');

  const { error: upErr } = await supabase.storage
    .from('verification')
    .upload(path, blob, { contentType: mimeType });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('verification_records')
    .insert({
      user_id: userId,
      verification_type: 'selfie_identity',
      status: 'pending',
      provider: 'manual_review',
      evidence_storage_path: path,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}
