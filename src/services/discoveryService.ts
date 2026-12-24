import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const SKIPPED_KEY = 'outsy.skipped_plans.v1';

async function readLocalSkipped(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(SKIPPED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function writeLocalSkipped(ids: string[]) {
  try {
    await AsyncStorage.setItem(SKIPPED_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches plan IDs skipped by the user (Swipe Left). Reads Supabase `skipped_plans`
 * when signed in and falls back cleanly to local AsyncStorage if signed out or if
 * migration 0006 has not been run live yet.
 */
export async function fetchSkippedPlanIds(userId?: string | null): Promise<Set<string>> {
  const local = await readLocalSkipped();
  const out = new Set<string>(local);
  if (userId && isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('skipped_plans')
        .select('plan_id')
        .eq('user_id', userId);
      if (!error && data) {
        for (const row of data) out.add(row.plan_id);
      }
    } catch {
      // Migration 0006 not applied yet — local set keeps Swipe working cleanly
    }
  }
  return out;
}

export async function skipPlan(planId: string, userId?: string | null): Promise<void> {
  const local = await readLocalSkipped();
  await writeLocalSkipped([...local, planId]);
  if (userId && isSupabaseConfigured) {
    try {
      await supabase
        .from('skipped_plans')
        .upsert({ user_id: userId, plan_id: planId }, { onConflict: 'user_id,plan_id' });
    } catch {
      // Local persistence already recorded
    }
  }
}

export async function unskipPlan(planId: string, userId?: string | null): Promise<void> {
  const local = await readLocalSkipped();
  await writeLocalSkipped(local.filter((id) => id !== planId));
  if (userId && isSupabaseConfigured) {
    try {
      await supabase
        .from('skipped_plans')
        .delete()
        .eq('user_id', userId)
        .eq('plan_id', planId);
    } catch {
      // Local removal already applied
    }
  }
}

export async function resetAllSkippedPlans(userId?: string | null): Promise<void> {
  await writeLocalSkipped([]);
  if (userId && isSupabaseConfigured) {
    try {
      await supabase.from('skipped_plans').delete().eq('user_id', userId);
    } catch {
      // Local reset already applied
    }
  }
}

export interface DiscoveryPerson {
  id: string;
  full_name: string;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  birth_year: number | null;
  phone_verified: boolean;
  identity_verified: boolean;
  interests?: string[];
}

/**
 * Fetches real public Social profiles for Explore -> People.
 * Never returns Date profiles or private PII (email/phone/DOB).
 */
export async function fetchDiscoveryPeople(params: {
  currentUserId?: string | null;
  city?: string | null;
  limit?: number;
}): Promise<DiscoveryPerson[]> {
  if (!isSupabaseConfigured) return [];
  let q = supabase
    .from('profiles')
    .select('id, full_name, avatar_url, city, bio, birth_year, phone_verified, identity_verified')
    .eq('account_status', 'active')
    .limit(params.limit ?? 30);

  if (params.currentUserId) {
    q = q.neq('id', params.currentUserId);
  }
  const { data, error } = await q;
  if (error || !data) return [];

  const ids = data.map((p) => p.id);
  const interestMap = new Map<string, string[]>();
  if (ids.length > 0) {
    try {
      const { data: ints } = await supabase
        .from('user_interests')
        .select('user_id, interest')
        .in('user_id', ids);
      for (const row of ints ?? []) {
        const list = interestMap.get(row.user_id) ?? [];
        list.push(row.interest);
        interestMap.set(row.user_id, list);
      }
    } catch {
      // Optional enrichment
    }
  }

  return data.map((p) => ({
    ...(p as DiscoveryPerson),
    interests: interestMap.get(p.id) ?? [],
  }));
}

export function extractPlanVibeTags(plan: {
  vibe_tags?: string[] | null;
  join_mode?: string;
  preferred_group_size?: string;
  estimated_budget_minor?: number;
  category_name?: string;
}): string[] {
  if (Array.isArray(plan.vibe_tags) && plan.vibe_tags.length > 0) {
    return plan.vibe_tags.slice(0, 4);
  }
  const derived: string[] = [];
  if (plan.join_mode === 'instant') derived.push('Instant');
  else derived.push('Curated');
  if (plan.preferred_group_size === 'individual') derived.push('1:1');
  else derived.push('Social');
  if ((plan.estimated_budget_minor ?? 0) === 0) derived.push('Free');
  else derived.push('Casual');
  return derived.slice(0, 3);
}
