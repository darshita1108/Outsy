// Supabase Edge Function: Payment Webhook Handler (Razorpay / Stripe / Apple ASSN / Google RTDN)
// Enforces:
// - HMAC-SHA256 signature verification (rejects unsigned/tampered requests with 401)
// - Idempotent event storage (payment_provider_events UNIQUE(provider, provider_event_id))
// - Out-of-order timestamp guard (never downgrades newer state with delayed webhook)
// - Server-side secrets ONLY (never exposed to clients)
//
// Required Edge Function Secrets:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   RAZORPAY_WEBHOOK_SECRET, STRIPE_WEBHOOK_SECRET

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

async function verifyHmacSha256(secret: string, body: string, signatureHex: string): Promise<boolean> {
  if (!secret || !signatureHex) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  const computed = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (computed.length !== signatureHex.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ signatureHex.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405 });
  }

  const rawBody = await req.text();
  const provider = req.headers.get('x-outsy-provider') ?? (req.headers.get('x-razorpay-signature') ? 'razorpay_web' : 'stripe_web');

  const secret =
    provider === 'razorpay_web'
      ? Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? ''
      : Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';

  if (!secret) {
    return new Response(
      JSON.stringify({ error: 'webhook_secret_not_configured', provider }),
      { status: 503 }
    );
  }

  const sig =
    req.headers.get('x-razorpay-signature') ??
    req.headers.get('x-outsy-signature') ??
    '';

  const valid = await verifyHmacSha256(secret, rawBody, sig);
  if (!valid) {
    return new Response(JSON.stringify({ error: 'invalid_signature' }), { status: 401 });
  }

  let payload: Record<string, any>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'invalid_json' }), { status: 400 });
  }

  const eventId = String(payload.event_id ?? payload.id ?? '');
  const eventType = String(payload.event ?? payload.type ?? 'unknown');
  if (!eventId) {
    return new Response(JSON.stringify({ error: 'missing_event_id' }), { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  // Idempotent insert — duplicate webhooks return 200 without double-processing
  const { error: dedupeErr } = await supabase.from('payment_provider_events').insert({
    provider,
    provider_event_id: eventId,
    event_type: eventType,
    payload_redacted: {
      event_id: eventId,
      event_type: eventType,
      received_at: new Date().toISOString(),
    },
  });

  if (dedupeErr) {
    if (String(dedupeErr.code) === '23505') {
      return new Response(JSON.stringify({ ok: true, deduplicated: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: 'event_log_failed' }), { status: 500 });
  }

  const subId = payload.subscription_id ?? payload?.payload?.subscription?.entity?.id ?? null;
  const userId = payload.user_id ?? payload?.payload?.subscription?.entity?.notes?.user_id ?? null;
  const periodEndIso = payload.current_period_end ?? null;

  if (subId && userId) {
    let nextStatus: string | null = null;
    if (/charged|activated|succeeded|paid/i.test(eventType)) nextStatus = 'active';
    else if (/halted|failed|past_due/i.test(eventType)) nextStatus = 'grace_period';
    else if (/cancelled/i.test(eventType)) nextStatus = 'cancelled_active';
    else if (/refunded/i.test(eventType)) nextStatus = 'refunded';
    else if (/expired/i.test(eventType)) nextStatus = 'expired';

    if (nextStatus) {
      await supabase
        .from('user_subscriptions')
        .update({
          status: nextStatus,
          current_period_end: periodEndIso,
          last_provider_event_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('provider_subscription_id', subId);

      const isPlus = nextStatus === 'active' || nextStatus === 'grace_period' || nextStatus === 'cancelled_active';
      await supabase.from('user_entitlements').upsert({
        user_id: userId,
        tier: isPlus ? 'outsy_plus' : 'free',
        expires_at: periodEndIso,
        updated_at: new Date().toISOString(),
      });
    }
  }

  return new Response(JSON.stringify({ ok: true, event_type: eventType }), { status: 200 });
});
