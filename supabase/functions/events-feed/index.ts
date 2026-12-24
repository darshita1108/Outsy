// Supabase Edge Function: events-feed
// Real upcoming events in a city from Google Events via SerpApi.
// SERPAPI_KEY stays server-side. Results are cached per city in the
// `events-cache` Storage bucket so the free SerpApi quota lasts.
// Public (verify_jwt = false): read-only and works for signed-out visitors.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET = 'events-cache';
const CACHE_HOURS = Number(Deno.env.get('EVENTS_CACHE_HOURS') ?? '12') || 12;
const CITY_RE = /^[\p{L} .'-]{2,40}$/u;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

interface FeedEvent {
  id: string;
  title: string;
  startDateLabel: string;
  when: string;
  venueName: string;
  address: string;
  description: string;
  thumbnail: string | null;
  link: string | null;
  tickets: Array<{ source: string; link: string }>;
}

const httpsOnly = (u: unknown): string | null =>
  typeof u === 'string' && u.startsWith('https://') ? u : null;

// deno-lint-ignore no-explicit-any
function normalize(e: any, i: number): FeedEvent | null {
  const title = typeof e?.title === 'string' ? e.title.trim() : '';
  if (!title) return null;
  const address: string[] = Array.isArray(e.address) ? e.address.filter((a: unknown) => typeof a === 'string') : [];
  const tickets = (Array.isArray(e.ticket_info) ? e.ticket_info : [])
    // deno-lint-ignore no-explicit-any
    .map((t: any) => ({ source: String(t?.source ?? '').trim(), link: httpsOnly(t?.link) }))
    .filter((t: { source: string; link: string | null }) => t.source && t.link)
    .slice(0, 4) as Array<{ source: string; link: string }>;
  return {
    id: `${i}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`,
    title,
    startDateLabel: String(e.date?.start_date ?? ''),
    when: String(e.date?.when ?? ''),
    venueName: String(e.venue?.name ?? address[0]?.split(',')[0] ?? ''),
    address: address.join(', '),
    description: String(e.description ?? '').slice(0, 400),
    thumbnail: httpsOnly(e.image) ?? httpsOnly(e.thumbnail),
    link: httpsOnly(e.link),
    tickets,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get('SERPAPI_KEY');
    if (!apiKey) {
      return json({ configured: false, error: 'SERPAPI_KEY is not configured on the server.', events: [] }, 503);
    }

    const body = await req.json().catch(() => ({}));
    const city = String(body?.city ?? '').trim();
    if (!CITY_RE.test(city)) return json({ error: 'A valid city name is required.' }, 400);
    const cityKey = city.toLowerCase().replace(/[^a-z]+/g, '-');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const path = `${cityKey}.json`;

    const cached = await admin.storage.from(BUCKET).download(path);
    if (cached.data) {
      try {
        const parsed = JSON.parse(await cached.data.text());
        if (Date.now() - Date.parse(parsed.fetchedAt) < CACHE_HOURS * 3600_000) {
          return json({ ...parsed, configured: true, cached: true });
        }
      } catch {
        // stale or corrupt cache: refetch
      }
    }

    const url = new URL('https://serpapi.com/search.json');
    url.searchParams.set('engine', 'google_events');
    url.searchParams.set('q', `events in ${city}`);
    url.searchParams.set('hl', 'en');
    url.searchParams.set('gl', 'in');
    url.searchParams.set('api_key', apiKey);

    const res = await fetch(url.toString());
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      // Serve stale cache rather than nothing if SerpApi fails / quota is exhausted.
      if (cached.data) {
        const stale = JSON.parse(await cached.data.text());
        return json({ ...stale, configured: true, cached: true, stale: true });
      }
      const noResults = typeof data.error === 'string' && /hasn't returned any results/i.test(data.error);
      if (noResults) return json({ configured: true, city, fetchedAt: new Date().toISOString(), events: [] });
      return json({ configured: true, error: 'Events provider is unavailable right now.' }, 502);
    }

    const events = (Array.isArray(data.events_results) ? data.events_results : [])
      .map(normalize)
      .filter(Boolean) as FeedEvent[];
    const payload = { city, fetchedAt: new Date().toISOString(), events };

    const upload = () =>
      admin.storage.from(BUCKET).upload(path, JSON.stringify(payload), {
        upsert: true,
        contentType: 'application/json',
      });
    let up = await upload();
    if (up.error && /not found/i.test(up.error.message)) {
      await admin.storage.createBucket(BUCKET, { public: false });
      up = await upload();
    }

    return json({ ...payload, configured: true, cached: false });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
