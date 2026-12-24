// Supabase Edge Function: places-feed
// Real places to go in a city per category, from OpenStreetMap (Nominatim
// "special phrase" search, e.g. "cinemas in Pune"). Results are cached for
// 7 days per city+category in the `places-cache` Storage bucket so the public
// Nominatim service sees at most a handful of requests per city per week,
// in line with its usage policy (https://operations.osmfoundation.org/policies/nominatim/).
// Output is Photon-compatible GeoJSON so the app parses both sources the same way.
// Public (verify_jwt = false): read-only and works for signed-out visitors.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const BUCKET = 'places-cache';
const CACHE_DAYS = 7;
const CITY_RE = /^[\p{L} .'-]{2,40}$/u;
const NOMINATIM_URL = (Deno.env.get('NOMINATIM_URL') ?? 'https://nominatim.openstreetmap.org').replace(/\/+$/, '');
const USER_AGENT = Deno.env.get('NOMINATIM_USER_AGENT') ?? 'OUTSY/1.0 (https://outsy.app; places-feed)';

// Keep keys in sync with PLACE_CATEGORIES in src/lib/places.ts.
const PHRASES: Record<string, string[]> = {
  movies: ['cinemas'],
  cafes: ['cafes'],
  food: ['restaurants'],
  nightlife: ['bars', 'pubs', 'nightclubs'],
  games: ['theme parks', 'water parks', 'bowling alleys', 'amusement arcades'],
  sports: ['sports centres', 'stadiums'],
  outdoors: ['parks', 'viewpoints'],
  culture: ['museums', 'theatres', 'art galleries', 'arts centres'],
  shopping: ['malls'],
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// deno-lint-ignore no-explicit-any
function toFeature(n: any) {
  const a = n.address ?? {};
  const lat = Number(n.lat);
  const lon = Number(n.lon);
  if (!n.name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: {
      name: n.name,
      osm_type: String(n.osm_type ?? '').charAt(0).toUpperCase(),
      osm_id: n.osm_id,
      osm_key: n.category,
      osm_value: n.type,
      countrycode: String(a.country_code ?? '').toUpperCase(),
      city: a.city ?? a.town ?? a.state_district ?? '',
      locality: a.suburb ?? a.neighbourhood ?? a.quarter ?? '',
      street: a.road ?? '',
      housenumber: a.house_number ?? '',
      postcode: a.postcode ?? '',
      state: a.state ?? '',
    },
  };
}

async function fetchCategory(city: string, phrases: string[]) {
  const features: unknown[] = [];
  for (let i = 0; i < phrases.length; i++) {
    if (i > 0) await sleep(1100); // Nominatim policy: max 1 request/second
    const url = new URL(`${NOMINATIM_URL}/search`);
    url.searchParams.set('q', `${phrases[i]} in ${city}`);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('limit', '40');
    const res = await fetch(url.toString(), { headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' } });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const rows = await res.json();
    for (const r of Array.isArray(rows) ? rows : []) {
      const f = toFeature(r);
      if (f) features.push(f);
    }
  }
  return features;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const city = String(body?.city ?? '').trim();
    const category = String(body?.category ?? '');
    if (!CITY_RE.test(city)) return json({ error: 'A valid city name is required.' }, 400);
    const phrases = PHRASES[category];
    if (!phrases) return json({ error: 'Unknown category.' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    const path = `${city.toLowerCase().replace(/[^a-z]+/g, '-')}/${category}.json`;

    const cached = await admin.storage.from(BUCKET).download(path);
    let stale: Record<string, unknown> | null = null;
    if (cached.data) {
      try {
        stale = JSON.parse(await cached.data.text());
        if (Date.now() - Date.parse(String(stale!.fetchedAt)) < CACHE_DAYS * 86_400_000) {
          return json({ ...stale, cached: true });
        }
      } catch {
        stale = null;
      }
    }

    let features: unknown[];
    try {
      features = await fetchCategory(city, phrases);
    } catch (err) {
      if (stale) return json({ ...stale, cached: true, stale: true });
      const detail = err instanceof Error ? err.message : String(err);
      console.error('places-feed upstream failure:', detail);
      return json({ error: 'Places provider is unavailable right now.', detail }, 502);
    }

    const payload = { city, category, fetchedAt: new Date().toISOString(), type: 'FeatureCollection', features };
    const upload = () =>
      admin.storage.from(BUCKET).upload(path, JSON.stringify(payload), { upsert: true, contentType: 'application/json' });
    const up = await upload();
    if (up.error && /not found/i.test(up.error.message)) {
      await admin.storage.createBucket(BUCKET, { public: false });
      await upload();
    }
    return json({ ...payload, cached: false });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
