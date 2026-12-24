// ============================================================================
// OUTSY Monetisation Architecture — Entitlement Readiness Layer
// No fake subscriptions, no fake payment screens, no forced paywalls.
// Wire Stripe / Razorpay / Apple IAP / Google Play Billing to populate
// `subscription_entitlements` when ready to launch OUTSY Plus.
// ============================================================================

export type SubscriptionTier = 'free' | 'outsy_plus' | 'host_pro';

export type EntitlementFeature =
  | 'unlimited_active_plans'
  | 'advanced_discovery_filters'
  | 'featured_plan_boost'
  | 'date_see_who_liked_you'
  | 'date_unlimited_likes'
  | 'host_analytics';

export interface TierConfig {
  tier: SubscriptionTier;
  label: string;
  description: string;
  features: EntitlementFeature[];
}

export const TIER_CONFIGS: Record<SubscriptionTier, TierConfig> = {
  free: {
    tier: 'free',
    label: 'OUTSY Free',
    description: 'Discover plans, create outings, join groups, chat, vote, and split expenses.',
    features: ['unlimited_active_plans', 'advanced_discovery_filters'],
  },
  outsy_plus: {
    tier: 'outsy_plus',
    label: 'OUTSY Plus',
    description: 'Planned future tier — requires live billing provider configuration.',
    features: [
      'unlimited_active_plans',
      'advanced_discovery_filters',
      'date_see_who_liked_you',
      'date_unlimited_likes',
    ],
  },
  host_pro: {
    tier: 'host_pro',
    label: 'OUTSY Host Pro',
    description: 'Planned future tier for community organizers and recurring experiences.',
    features: [
      'unlimited_active_plans',
      'advanced_discovery_filters',
      'featured_plan_boost',
      'host_analytics',
    ],
  },
};

export function hasEntitlement(
  tier: SubscriptionTier | null | undefined,
  feature: EntitlementFeature
): boolean {
  const effective: SubscriptionTier = tier ?? 'free';
  return TIER_CONFIGS[effective].features.includes(feature);
}

export const isPaymentsConfigured = false;
