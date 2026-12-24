// Supabase Edge Function: send-notification
// Delivers Expo Push Notifications for stored backend notifications using EXPO_ACCESS_TOKEN.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface PushPayload {
  notification_id: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Missing Supabase server credentials.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as PushPayload;
    if (!body?.notification_id) {
      return new Response(JSON.stringify({ error: 'notification_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: notif, error: notifErr } = await adminClient
      .from('notifications')
      .select('*')
      .eq('id', body.notification_id)
      .single();

    if (notifErr || !notif) {
      return new Response(JSON.stringify({ error: 'Notification not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (notif.push_sent_at) {
      return new Response(JSON.stringify({ skipped: true, reason: 'already_sent' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: prefs } = await adminClient
      .from('notification_preferences')
      .select('*')
      .eq('user_id', notif.user_id)
      .single();

    if (prefs && !prefs.push_enabled) {
      return new Response(JSON.stringify({ skipped: true, reason: 'push_disabled' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: devices } = await adminClient
      .from('user_devices')
      .select('expo_push_token')
      .eq('user_id', notif.user_id)
      .eq('is_active', true);

    if (!devices?.length) {
      return new Response(JSON.stringify({ skipped: true, reason: 'no_active_devices' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const messages = devices.map((d) => ({
      to: d.expo_push_token,
      title: notif.title,
      body: notif.body,
      data: {
        notification_id: notif.id,
        type: notif.type,
        entity_type: notif.entity_type,
        entity_id: notif.entity_id,
      },
      sound: 'default',
    }));

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (expoAccessToken) {
      headers['Authorization'] = `Bearer ${expoAccessToken}`;
    }

    const pushRes = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    });

    const pushJson = await pushRes.json();

    if (pushRes.ok) {
      await adminClient
        .from('notifications')
        .update({ push_sent_at: new Date().toISOString() })
        .eq('id', notif.id);
    }

    return new Response(JSON.stringify({ ok: pushRes.ok, result: pushJson }), {
      status: pushRes.ok ? 200 : 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
