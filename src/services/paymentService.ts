// OUTSY Payment Provider Abstraction Layer.
// Routes purchases compliantly per platform & region:
// - iOS: Apple In-App Purchase / StoreKit (NEVER external Razorpay UPI links!)
// - Android: Google Play Billing (unless enrolled in eligible alternative billing)
// - Web (IN): Razorpay (UPI, UPI AutoPay, Cards)
// - Web (US/CA/GB/EU/Global): Stripe / International Cards (3DS supported)
//
// NOTE: All secret keys stay strictly server-side in Supabase Edge Functions.
// When live merchant credentials are NOT configured, `startCheckout()` honestly
// reports `not_configured` and never fakes a live charge.

import { Platform } from 'react-native';
import {
  selectCompliantProvider,
  type BillingInterval,
  type PaymentProviderId,
  type RegionCode,
} from '../lib/monetizationEngine';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';

export interface CheckoutRequest {
  userId: string;
  region: RegionCode;
  interval: BillingInterval;
  productId: string;
  idempotencyKey: string;
}

export interface CheckoutResult {
  ok: boolean;
  provider: PaymentProviderId;
  mode: 'live' | 'not_configured';
  error?: string;
  message?: string;
  checkoutUrl?: string;
}

export function getActivePlatform(): 'ios' | 'android' | 'web' {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

export function isProviderLiveConfigured(provider: PaymentProviderId): boolean {
  if (provider === 'razorpay_web') {
    return Boolean(process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID);
  }
  if (provider === 'stripe_web') {
    return Boolean(process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY);
  }
  if (provider === 'apple_iap') {
    return process.env.EXPO_PUBLIC_APPLE_IAP_ENABLED === 'true';
  }
  if (provider === 'google_play') {
    return process.env.EXPO_PUBLIC_GOOGLE_PLAY_ENABLED === 'true';
  }
  return false;
}

export function getProviderDisplayName(provider: PaymentProviderId): string {
  switch (provider) {
    case 'apple_iap':
      return 'Apple App Store (In-App Purchase)';
    case 'google_play':
      return 'Google Play Billing';
    case 'razorpay_web':
      return 'Razorpay (UPI, UPI AutoPay & Cards)';
    case 'stripe_web':
      return 'Stripe (International Cards & 3DS)';
  }
}

export function getManageSubscriptionUrl(provider: PaymentProviderId): string {
  switch (provider) {
    case 'apple_iap':
      return 'https://apps.apple.com/account/subscriptions';
    case 'google_play':
      return 'https://play.google.com/store/account/subscriptions';
    default:
      return '/plus/manage';
  }
}

export async function initiateCompliantCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
  const provider = selectCompliantProvider(getActivePlatform(), req.region);

  if (!isProviderLiveConfigured(provider)) {
    return {
      ok: false,
      provider,
      mode: 'not_configured',
      error: `${getProviderDisplayName(provider)} credentials are not configured in this environment yet.`,
      message: 'Configure merchant credentials in server secrets / .env before accepting live charges.',
    };
  }

  // Live path calls authenticated backend Edge Function to create provider session securely
  assertSupabaseConfigured();
  const { data, error } = await supabase.functions.invoke('create-checkout', {
    body: {
      provider,
      region: req.region,
      interval: req.interval,
      product_id: req.productId,
      idempotency_key: req.idempotencyKey,
    },
  });

  if (error) {
    return {
      ok: false,
      provider,
      mode: 'live',
      error: error.message || 'Could not start checkout session.',
    };
  }

  return {
    ok: true,
    provider,
    mode: 'live',
    checkoutUrl: (data as any)?.checkout_url,
  };
}

export async function consumeQuotaLive(params: {
  metric: 'social_join_requests' | 'date_interests' | 'rewind_skips';
  idempotencyKey: string;
  planId?: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('consume_quota_atomic', {
    p_metric: params.metric,
    p_idempotency_key: params.idempotencyKey,
    p_plan_id: params.planId ?? null,
  });
  if (error) throw error;
  return data;
}

export async function activatePlanBoostLive(planId: string, durationHours = 24) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('activate_plan_boost_atomic', {
    p_plan_id: planId,
    p_duration_hours: durationHours,
  });
  if (error) throw error;
  return data;
}
