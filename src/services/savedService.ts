import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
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
  if (isCustomBackendConfigured) {
    const q = city?.trim() ? `?city=${encodeURIComponent(city.trim())}` : '';
    const data = await apiFetch<{ events: any[] }>(`/api/social/events${q}`);
    return (data.events ?? []).map((e) => ({
      id: String(e._id ?? e.id),
      source_id: null,
      external_id: null,
      title: e.title,
      category_id: e.categoryId ?? null,
      description: e.description ?? '',
      starts_at: e.startsAt,
      ends_at: e.endsAt ?? null,
      venue_name: e.venueName,
      area: e.area ?? null,
      city: e.city,
      address: e.address ?? null,
      latitude: e.lat ?? null,
      longitude: e.lng ?? null,
      image_url: e.imageUrl ?? null,
      booking_url: e.bookingUrl ?? null,
      price_label: e.priceLabel ?? null,
      status: e.status ?? 'upcoming',
      created_at: e.createdAt ?? new Date().toISOString(),
    }));
  }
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
  if (isCustomBackendConfigured) {
    const data = await apiFetch<{ event: any; plans: any[] }>(`/api/social/events/${eventId}`);
    return {
      event: data.event
        ? ({
            id: String(data.event._id ?? data.event.id),
            source_id: null,
            external_id: null,
            title: data.event.title,
            category_id: data.event.categoryId ?? null,
            description: data.event.description ?? '',
            starts_at: data.event.startsAt,
            ends_at: data.event.endsAt ?? null,
            venue_name: data.event.venueName,
            area: data.event.area ?? null,
            city: data.event.city,
            address: data.event.address ?? null,
            latitude: data.event.lat ?? null,
            longitude: data.event.lng ?? null,
            image_url: data.event.imageUrl ?? null,
            booking_url: data.event.bookingUrl ?? null,
            price_label: data.event.priceLabel ?? null,
            status: data.event.status ?? 'upcoming',
            created_at: data.event.createdAt ?? new Date().toISOString(),
          } as DbEvent)
        : null,
      plans: data.plans ?? [],
    };
  }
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
  if (isCustomBackendConfigured) {
    const data = await apiFetch<{ event: any }>('/api/social/events', {
      method: 'POST',
      body: JSON.stringify({
        title: input.title,
        city: input.city,
        venueName: input.venue_name,
        area: input.area,
        startsAt: input.starts_at,
        description: input.description,
        bookingUrl: input.booking_url,
        priceLabel: input.price_label,
        imageUrl: input.image_url,
      }),
    });
    return {
      ...input,
      id: String(data.event._id ?? data.event.id),
      source_id: null,
      external_id: null,
      category_id: null,
      description: input.description ?? '',
      ends_at: null,
      area: input.area ?? null,
      address: null,
      latitude: null,
      longitude: null,
      booking_url: input.booking_url ?? null,
      price_label: input.price_label ?? null,
      image_url: input.image_url ?? null,
      status: 'upcoming' as const,
      created_at: data.event.createdAt ?? new Date().toISOString(),
    } as DbEvent;
  }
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
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/social/events/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return;
  }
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
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ saved: boolean }>('/api/social/saved/toggle', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId }),
    });
    return res.saved;
  }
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
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ items: Array<{ itemType: string; itemId: string; title?: string; subtitle?: string; imageUrl?: string; metadata?: any }> }>('/api/social/saved');
    const items = res.items ?? [];
    return {
      plans: items.filter((i) => i.itemType === 'plan').map((i) => ({ id: i.itemId, title: i.title ?? 'Saved plan', ...(i.metadata || {}) })),
      events: items.filter((i) => i.itemType === 'event').map((i) => ({ id: i.itemId, title: i.title ?? 'Saved event', ...(i.metadata || {}) })) as DbEvent[],
      people: items.filter((i) => i.itemType === 'person').map((i) => ({ id: i.itemId, full_name: i.title ?? 'Member', avatar_url: i.imageUrl ?? null })),
    };
  }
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
