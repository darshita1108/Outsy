// Supabase Edge Function: places-autocomplete
// Proxies Google Places API (New / legacy autocomplete + place details)
// so GOOGLE_MAPS_API_KEY stays strictly server-side.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const apiKey = Deno.env.get('GOOGLE_MAPS_API_KEY');

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          error: 'GOOGLE_MAPS_API_KEY is not configured on the server.',
          configured: false,
          predictions: [],
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !supabaseUrl || !anonKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { action, input, place_id, session_token } = await req.json();

    if (action === 'details' && place_id) {
      const url = new URL('https://maps.googleapis.com/maps/api/place/details/json');
      url.searchParams.set('place_id', String(place_id));
      url.searchParams.set('fields', 'name,formatted_address,geometry,address_components');
      if (session_token) url.searchParams.set('sessiontoken', String(session_token));
      url.searchParams.set('key', apiKey);

      const res = await fetch(url.toString());
      const data = await res.json();
      if (data.status !== 'OK') {
        return new Response(JSON.stringify({ error: data.error_message || data.status }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const r = data.result;
      const cityComp = (r.address_components || []).find((c: { types: string[] }) =>
        c.types.includes('locality') || c.types.includes('administrative_area_level_2')
      );
      return new Response(
        JSON.stringify({
          configured: true,
          place: {
            place_id,
            name: r.name,
            address: r.formatted_address,
            city: cityComp?.long_name ?? '',
            latitude: r.geometry?.location?.lat ?? null,
            longitude: r.geometry?.location?.lng ?? null,
          },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!input || String(input).trim().length < 2) {
      return new Response(JSON.stringify({ configured: true, predictions: [] }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const url = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
    url.searchParams.set('input', String(input).trim());
    if (session_token) url.searchParams.set('sessiontoken', String(session_token));
    url.searchParams.set('key', apiKey);

    const res = await fetch(url.toString());
    const data = await res.json();
    if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
      return new Response(JSON.stringify({ error: data.error_message || data.status }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const predictions = (data.predictions || []).map((p: any) => ({
      place_id: p.place_id,
      description: p.description,
      main_text: p.structured_formatting?.main_text ?? p.description,
      secondary_text: p.structured_formatting?.secondary_text ?? '',
    }));

    return new Response(JSON.stringify({ configured: true, predictions }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
