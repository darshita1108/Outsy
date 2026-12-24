import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AccountStatus,
  AdminAnalytics,
  DisputeStatus,
  ReportStatus,
  VerificationStatus,
} from '../types/database';

export async function fetchAdminAnalytics(): Promise<AdminAnalytics> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('admin_get_analytics');
  if (error) throw error;
  if (!data) throw new Error('Administrator access is required.');
  return data as AdminAnalytics;
}

export async function adminListUsers(query?: string) {
  assertSupabaseConfigured();
  let req = supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (query?.trim()) {
    req = req.or(`full_name.ilike.%${query.trim()}%,city.ilike.%${query.trim()}%`);
  }
  const { data, error } = await req;
  if (error) throw error;
  return data ?? [];
}

export async function adminModerateUser(
  targetUserId: string,
  newStatus: AccountStatus,
  reason?: string
) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('admin_moderate_user', {
    p_target_user_id: targetUserId,
    p_new_status: newStatus,
    p_reason: reason ?? null,
    p_suspended_until: null,
  });
  if (error) throw error;
}

export async function adminListReports() {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('reports')
    .select('*, reporter:profiles!reports_reporter_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function adminResolveReport(
  reportId: string,
  status: ReportStatus,
  note?: string
) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('admin_resolve_report', {
    p_report_id: reportId,
    p_status: status,
    p_resolution_note: note ?? null,
  });
  if (error) throw error;
}

export async function adminListDisputes() {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('disputes')
    .select('*, user:profiles!disputes_user_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function adminResolveDispute(
  disputeId: string,
  status: DisputeStatus,
  note?: string
) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('admin_resolve_dispute', {
    p_dispute_id: disputeId,
    p_status: status,
    p_resolution_note: note ?? null,
  });
  if (error) throw error;
}

export async function adminListVerifications() {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('verification_records')
    .select('*, user:profiles!verification_records_user_id_fkey(full_name, city)')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function adminReviewVerification(
  recordId: string,
  decision: VerificationStatus,
  note?: string
) {
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('admin_review_verification', {
    p_record_id: recordId,
    p_decision: decision,
    p_note: note ?? null,
  });
  if (error) throw error;
}

export async function adminListPlans() {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('plans')
    .select('*, category:activity_categories(name), host:profiles!plans_host_id_fkey(full_name)')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function adminCreateCategory(input: {
  name: string;
  slug: string;
  icon: string;
  color: string;
  description?: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from('activity_categories').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function adminToggleCategory(id: string, isActive: boolean) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('activity_categories').update({ is_active: isActive }).eq('id', id);
  if (error) throw error;
}

export async function adminCreateCity(input: {
  name: string;
  state?: string;
  country: string;
  currency: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from('supported_cities').insert(input).select('*').single();
  if (error) throw error;
  return data;
}

export async function adminToggleCity(id: string, isActive: boolean) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('supported_cities').update({ is_active: isActive }).eq('id', id);
  if (error) throw error;
}
