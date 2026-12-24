import { assertSupabaseConfigured, supabase } from '../lib/supabase';

export interface DbEvent {
  id: string;
  source_id: string | null;
  external_id: string | null;
  title: string;
  category_id: string | null;
  description: string;
  starts_at: string;
  ends_at: string | null;
  venue_name: string;
  area: string | null;
  city: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  booking_url: string | null;
  price_label: string | null;
  status: 'upcoming' | 'cancelled' | 'expired';
  created_at: string;
}

export async function fetchDbEvents(city?: string | null): Promise<DbEvent[]> {
  assertSupabaseConfigured();
  let q = supabase
    .from('events')
    .select('*')
    .eq('status', 'upcoming')
    .gte('starts_at', new Date(Date.now() - 3 * 3600 * 1000).toISOString())
    .order('starts_at', { ascending: true })
    .limit(40);
  if (city?.trim()) q = q.ilike('city', city.trim());
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as DbEvent[];
}

export async function fetchEventDetail(eventId: string) {
  assertSupabaseConfigured();
  const [evRes, plansRes] = await Promise.all([
    supabase.from('events').select('*').eq('id', eventId).maybeSingle(),
    supabase
      .from('plans')
      .select('*, host:profiles!plans_host_id_fkey(full_name, avatar_url), category:activity_categories(name, slug)')
      .eq('event_id', eventId)
      .eq('status', 'open')
      .order('starts_at', { ascending: true }),
  ]);
  if (evRes.error) throw evRes.error;
  return {
    event: (evRes.data as DbEvent | null) ?? null,
    plans: plansRes.data ?? [],
  };
}

export async function adminCreateEvent(input: {
  title: string;
  city: string;
  venue_name: string;
  area?: string;
  starts_at: string;
  description?: string;
  booking_url?: string;
  price_label?: string;
  image_url?: string;
}) {
  assertSupabaseConfigured();
  const { data: src } = await supabase
    .from('event_sources')
    .select('id')
    .eq('source_type', 'manual_admin')
    .maybeSingle();

  const { data, error } = await supabase
    .from('events')
    .insert({
      ...input,
      source_id: src?.id ?? null,
      booking_url: input.booking_url?.trim() || null,
      image_url: input.image_url?.trim() || null,
      status: 'upcoming',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as DbEvent;
}

export async function adminUpdateEventStatus(
  id: string,
  status: 'upcoming' | 'cancelled' | 'expired'
) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('events').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function toggleSavedItem(
  userId: string,
  itemType: 'plan' | 'event' | 'person',
  itemId: string,
  currentlySaved: boolean
) {
  assertSupabaseConfigured();
  if (currentlySaved) {
    const { error } = await supabase
      .from('saved_items')
      .delete()
      .eq('user_id', userId)
      .eq('item_type', itemType)
      .eq('item_id', itemId);
    if (error) throw error;
    return false;
  } else {
    const { error } = await supabase
      .from('saved_items')
      .upsert({ user_id: userId, item_type: itemType, item_id: itemId });
    if (error) throw error;
    return true;
  }
}

export async function fetchMySavedItems(userId: string) {
  assertSupabaseConfigured();
  const { data: rows, error } = await supabase
    .from('saved_items')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  const planIds = (rows ?? []).filter((r) => r.item_type === 'plan').map((r) => r.item_id);
  const eventIds = (rows ?? []).filter((r) => r.item_type === 'event').map((r) => r.item_id);
  const personIds = (rows ?? []).filter((r) => r.item_type === 'person').map((r) => r.item_id);

  const [plansRes, eventsRes, peopleRes, legacySavedPlans] = await Promise.all([
    planIds.length
      ? supabase.from('plans').select('*, category:activity_categories(name, slug)').in('id', planIds)
      : Promise.resolve({ data: [] }),
    eventIds.length
      ? supabase.from('events').select('*').in('id', eventIds)
      : Promise.resolve({ data: [] }),
    personIds.length
      ? supabase.from('profiles').select('id, full_name, city, avatar_url, bio, phone_verified, identity_verified').in('id', personIds)
      : Promise.resolve({ data: [] }),
    supabase
      .from('saved_plans')
      .select('plan:plans(*, category:activity_categories(name, slug))')
      .eq('user_id', userId),
  ]);

  const mergedPlans = [...(plansRes.data ?? [])];
  for (const r of legacySavedPlans.data ?? []) {
    const p = (r as any).plan;
    if (p && !mergedPlans.some((x: any) => x.id === p.id)) mergedPlans.push(p);
  }

  return {
    plans: mergedPlans,
    events: (eventsRes.data ?? []) as DbEvent[],
    people: peopleRes.data ?? [],
  };
}
