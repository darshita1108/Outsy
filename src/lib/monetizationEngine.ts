// OUTSY Plus — Pure Regional Pricing, Entitlements, Rolling 7-Day Quotas & Subscription State Machine.
// Backend-authoritative parity: same exact rules run in unit tests, Edge Functions, and Postgres RPCs.

export type RegionCode = 'IN' | 'US' | 'CA' | 'GB' | 'EU' | 'DEFAULT';
export type BillingInterval = 'monthly' | 'quarterly' | 'annual';
export type PlanTier = 'free' | 'outsy_plus';

export type SubscriptionStatus =
  | 'free'
  | 'pending_purchase'
  | 'active'
  | 'grace_period'
  | 'payment_failed'
  | 'cancelled_active'
  | 'expired'
  | 'refunded'
  | 'revoked';

export type PaymentProviderId = 'apple_iap' | 'google_play' | 'razorpay_web' | 'stripe_web';

export type QuotaMetric =
  | 'social_join_requests'
  | 'date_interests'
  | 'saved_plans'
  | 'rewind_skips'
  | 'active_joined_plans'
  | 'active_created_plans';

export interface RegionalPriceOption {
  interval: BillingInterval;
  productId: string;
  amountMinor: number; // paise / cents / pence
  currency: 'INR' | 'USD' | 'CAD' | 'GBP' | 'EUR';
  displayPrice: string; // total payable per billing cycle
  monthlyEquivalentDisplay: string;
  billingLabel: string;
  renewalDisclosure: string;
  savingsLabel?: string;
}

export interface IntroOfferConfig {
  enabled: boolean;
  amountMinor: number;
  displayPrice: string;
  durationLabel: string;
  cohortTag: string;
  expiresAtIso: string | null; // null = no deadline (never fake countdowns!)
}

export interface BoostPackOption {
  packId: string;
  quantity: number;
  amountMinor: number;
  currency: 'INR' | 'USD' | 'CAD' | 'GBP' | 'EUR';
  displayPrice: string;
  durationHours: number;
}

export interface TierQuotas {
  socialJoinRequestsPer7d: number;
  dateInterestsPer7d: number;
  activeJoinedPlans: number;
  activeCreatedPlans: number;
  savedPlans: number | null; // null = unlimited
  rewindSkipsPer7d: number;
  advancedFilters: boolean;
  travelMode: boolean;
  detailedInsights: boolean;
  includedMonthlyBoosts: number;
}

export interface RegionalConfig {
  region: RegionCode;
  displayName: string;
  currency: 'INR' | 'USD' | 'CAD' | 'GBP' | 'EUR';
  taxNote: string;
  prices: Record<BillingInterval, RegionalPriceOption>;
  introOffer: IntroOfferConfig | null;
  boostPacks: BoostPackOption[];
  limits: Record<PlanTier, TierQuotas>;
  supportedWebMethods: string[];
}

export const REGIONAL_PRICING_CONFIG: Record<RegionCode, RegionalConfig> = {
  IN: {
    region: 'IN',
    displayName: 'India',
    currency: 'INR',
    taxNote: 'Prices include applicable GST where required.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_in_monthly',
        amountMinor: 21900,
        currency: 'INR',
        displayPrice: '₹219',
        monthlyEquivalentDisplay: '₹219/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at ₹219 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_in_quarterly',
        amountMinor: 54900,
        currency: 'INR',
        displayPrice: '₹549',
        monthlyEquivalentDisplay: '₹183/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at ₹549 every 3 months until cancelled.',
        savingsLabel: 'Save 16%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_in_annual',
        amountMinor: 149900,
        currency: 'INR',
        displayPrice: '₹1,499',
        monthlyEquivalentDisplay: '₹125/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at ₹1,499 every year until cancelled.',
        savingsLabel: 'Save 43%',
      },
    },
    introOffer: {
      enabled: true,
      amountMinor: 17900,
      displayPrice: '₹179',
      durationLabel: 'for your first month',
      cohortTag: 'launch_cohort_in',
      expiresAtIso: null,
    },
    boostPacks: [
      { packId: 'boost_in_1', quantity: 1, amountMinor: 4900, currency: 'INR', displayPrice: '₹49', durationHours: 24 },
      { packId: 'boost_in_3', quantity: 3, amountMinor: 11900, currency: 'INR', displayPrice: '₹119', durationHours: 24 },
      { packId: 'boost_in_5', quantity: 5, amountMinor: 17900, currency: 'INR', displayPrice: '₹179', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 4,
        dateInterestsPer7d: 4,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 20,
        dateInterestsPer7d: 20,
        activeJoinedPlans: 10,
        activeCreatedPlans: 8,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['UPI & UPI AutoPay', 'Credit / Debit Cards'],
  },
  US: {
    region: 'US',
    displayName: 'United States',
    currency: 'USD',
    taxNote: 'Applicable state/local taxes calculated at checkout.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_us_monthly',
        amountMinor: 499,
        currency: 'USD',
        displayPrice: '$4.99',
        monthlyEquivalentDisplay: '$4.99/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at $4.99 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_us_quarterly',
        amountMinor: 1299,
        currency: 'USD',
        displayPrice: '$12.99',
        monthlyEquivalentDisplay: '$4.33/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at $12.99 every 3 months until cancelled.',
        savingsLabel: 'Save 13%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_us_annual',
        amountMinor: 3999,
        currency: 'USD',
        displayPrice: '$39.99',
        monthlyEquivalentDisplay: '$3.33/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at $39.99 every year until cancelled.',
        savingsLabel: 'Save 33%',
      },
    },
    introOffer: null,
    boostPacks: [
      { packId: 'boost_us_1', quantity: 1, amountMinor: 199, currency: 'USD', displayPrice: '$1.99', durationHours: 24 },
      { packId: 'boost_us_3', quantity: 3, amountMinor: 499, currency: 'USD', displayPrice: '$4.99', durationHours: 24 },
      { packId: 'boost_us_5', quantity: 5, amountMinor: 699, currency: 'USD', displayPrice: '$6.99', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 5,
        dateInterestsPer7d: 5,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 25,
        dateInterestsPer7d: 25,
        activeJoinedPlans: 12,
        activeCreatedPlans: 10,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['Visa', 'Mastercard', 'American Express'],
  },
  CA: {
    region: 'CA',
    displayName: 'Canada',
    currency: 'CAD',
    taxNote: 'Applicable provincial/federal taxes calculated at checkout.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_ca_monthly',
        amountMinor: 699,
        currency: 'CAD',
        displayPrice: 'CA$6.99',
        monthlyEquivalentDisplay: 'CA$6.99/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at CA$6.99 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_ca_quarterly',
        amountMinor: 1799,
        currency: 'CAD',
        displayPrice: 'CA$17.99',
        monthlyEquivalentDisplay: 'CA$6.00/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at CA$17.99 every 3 months until cancelled.',
        savingsLabel: 'Save 14%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_ca_annual',
        amountMinor: 5499,
        currency: 'CAD',
        displayPrice: 'CA$54.99',
        monthlyEquivalentDisplay: 'CA$4.58/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at CA$54.99 every year until cancelled.',
        savingsLabel: 'Save 34%',
      },
    },
    introOffer: null,
    boostPacks: [
      { packId: 'boost_ca_1', quantity: 1, amountMinor: 249, currency: 'CAD', displayPrice: 'CA$2.49', durationHours: 24 },
      { packId: 'boost_ca_3', quantity: 3, amountMinor: 599, currency: 'CAD', displayPrice: 'CA$5.99', durationHours: 24 },
      { packId: 'boost_ca_5', quantity: 5, amountMinor: 899, currency: 'CAD', displayPrice: 'CA$8.99', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 5,
        dateInterestsPer7d: 5,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 25,
        dateInterestsPer7d: 25,
        activeJoinedPlans: 12,
        activeCreatedPlans: 10,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['Visa', 'Mastercard', 'American Express'],
  },
  GB: {
    region: 'GB',
    displayName: 'United Kingdom',
    currency: 'GBP',
    taxNote: 'Prices include applicable VAT.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_gb_monthly',
        amountMinor: 449,
        currency: 'GBP',
        displayPrice: '£4.49',
        monthlyEquivalentDisplay: '£4.49/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at £4.49 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_gb_quarterly',
        amountMinor: 1199,
        currency: 'GBP',
        displayPrice: '£11.99',
        monthlyEquivalentDisplay: '£4.00/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at £11.99 every 3 months until cancelled.',
        savingsLabel: 'Save 11%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_gb_annual',
        amountMinor: 3499,
        currency: 'GBP',
        displayPrice: '£34.99',
        monthlyEquivalentDisplay: '£2.92/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at £34.99 every year until cancelled.',
        savingsLabel: 'Save 35%',
      },
    },
    introOffer: null,
    boostPacks: [
      { packId: 'boost_gb_1', quantity: 1, amountMinor: 149, currency: 'GBP', displayPrice: '£1.49', durationHours: 24 },
      { packId: 'boost_gb_3', quantity: 3, amountMinor: 399, currency: 'GBP', displayPrice: '£3.99', durationHours: 24 },
      { packId: 'boost_gb_5', quantity: 5, amountMinor: 599, currency: 'GBP', displayPrice: '£5.99', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 5,
        dateInterestsPer7d: 5,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 25,
        dateInterestsPer7d: 25,
        activeJoinedPlans: 12,
        activeCreatedPlans: 10,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['Visa', 'Mastercard', 'American Express'],
  },
  EU: {
    region: 'EU',
    displayName: 'Eurozone',
    currency: 'EUR',
    taxNote: 'Prices include applicable VAT.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_eu_monthly',
        amountMinor: 499,
        currency: 'EUR',
        displayPrice: '€4.99',
        monthlyEquivalentDisplay: '€4.99/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at €4.99 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_eu_quarterly',
        amountMinor: 1299,
        currency: 'EUR',
        displayPrice: '€12.99',
        monthlyEquivalentDisplay: '€4.33/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at €12.99 every 3 months until cancelled.',
        savingsLabel: 'Save 13%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_eu_annual',
        amountMinor: 3999,
        currency: 'EUR',
        displayPrice: '€39.99',
        monthlyEquivalentDisplay: '€3.33/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at €39.99 every year until cancelled.',
        savingsLabel: 'Save 33%',
      },
    },
    introOffer: null,
    boostPacks: [
      { packId: 'boost_eu_1', quantity: 1, amountMinor: 199, currency: 'EUR', displayPrice: '€1.99', durationHours: 24 },
      { packId: 'boost_eu_3', quantity: 3, amountMinor: 499, currency: 'EUR', displayPrice: '€4.99', durationHours: 24 },
      { packId: 'boost_eu_5', quantity: 5, amountMinor: 699, currency: 'EUR', displayPrice: '€6.99', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 5,
        dateInterestsPer7d: 5,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 25,
        dateInterestsPer7d: 25,
        activeJoinedPlans: 12,
        activeCreatedPlans: 10,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['Visa', 'Mastercard', 'American Express'],
  },
  DEFAULT: {
    region: 'DEFAULT',
    displayName: 'International',
    currency: 'USD',
    taxNote: 'Localized store pricing & taxes apply at checkout.',
    prices: {
      monthly: {
        interval: 'monthly',
        productId: 'outsy_plus_global_monthly',
        amountMinor: 499,
        currency: 'USD',
        displayPrice: '$4.99',
        monthlyEquivalentDisplay: '$4.99/mo',
        billingLabel: 'Billed monthly',
        renewalDisclosure: 'Auto-renews at $4.99 every month until cancelled.',
      },
      quarterly: {
        interval: 'quarterly',
        productId: 'outsy_plus_global_quarterly',
        amountMinor: 1299,
        currency: 'USD',
        displayPrice: '$12.99',
        monthlyEquivalentDisplay: '$4.33/mo',
        billingLabel: 'Billed every 3 months',
        renewalDisclosure: 'Auto-renews at $12.99 every 3 months until cancelled.',
        savingsLabel: 'Save 13%',
      },
      annual: {
        interval: 'annual',
        productId: 'outsy_plus_global_annual',
        amountMinor: 3999,
        currency: 'USD',
        displayPrice: '$39.99',
        monthlyEquivalentDisplay: '$3.33/mo',
        billingLabel: 'Billed annually',
        renewalDisclosure: 'Auto-renews at $39.99 every year until cancelled.',
        savingsLabel: 'Save 33%',
      },
    },
    introOffer: null,
    boostPacks: [
      { packId: 'boost_global_1', quantity: 1, amountMinor: 199, currency: 'USD', displayPrice: '$1.99', durationHours: 24 },
      { packId: 'boost_global_3', quantity: 3, amountMinor: 499, currency: 'USD', displayPrice: '$4.99', durationHours: 24 },
      { packId: 'boost_global_5', quantity: 5, amountMinor: 699, currency: 'USD', displayPrice: '$6.99', durationHours: 24 },
    ],
    limits: {
      free: {
        socialJoinRequestsPer7d: 4,
        dateInterestsPer7d: 4,
        activeJoinedPlans: 3,
        activeCreatedPlans: 2,
        savedPlans: 10,
        rewindSkipsPer7d: 1,
        advancedFilters: false,
        travelMode: false,
        detailedInsights: false,
        includedMonthlyBoosts: 0,
      },
      outsy_plus: {
        socialJoinRequestsPer7d: 20,
        dateInterestsPer7d: 20,
        activeJoinedPlans: 10,
        activeCreatedPlans: 8,
        savedPlans: null,
        rewindSkipsPer7d: 10,
        advancedFilters: true,
        travelMode: true,
        detailedInsights: true,
        includedMonthlyBoosts: 1,
      },
    },
    supportedWebMethods: ['Visa', 'Mastercard'],
  },
};

const EU_COUNTRIES = new Set([
  'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'IE', 'PT', 'FI', 'GR', 'LU', 'EE', 'LV', 'LT', 'SK', 'SI', 'MT', 'CY', 'HR',
]);

export function resolveRegionCode(countryCode?: string | null): RegionCode {
  const cc = (countryCode ?? '').trim().toUpperCase();
  if (cc === 'IN') return 'IN';
  if (cc === 'US') return 'US';
  if (cc === 'CA') return 'CA';
  if (cc === 'GB' || cc === 'UK') return 'GB';
  if (EU_COUNTRIES.has(cc)) return 'EU';
  return 'DEFAULT';
}

export function getRegionalConfig(countryOrRegion?: string | null): RegionalConfig {
  const key = (countryOrRegion ?? '').toUpperCase();
  if (key in REGIONAL_PRICING_CONFIG) {
    return REGIONAL_PRICING_CONFIG[key as RegionCode];
  }
  return REGIONAL_PRICING_CONFIG[resolveRegionCode(countryOrRegion)];
}

/**
 * Platform-compliant payment provider router:
 * - iOS store builds MUST use Apple In-App Purchase / StoreKit (never external Razorpay UPI).
 * - Android store builds MUST use Google Play Billing unless enrolled in eligible alt billing.
 * - Web uses Razorpay for India (UPI/AutoPay/cards) or Stripe/international cards elsewhere.
 */
export function selectCompliantProvider(platform: 'ios' | 'android' | 'web', region: RegionCode): PaymentProviderId {
  if (platform === 'ios') return 'apple_iap';
  if (platform === 'android') return 'google_play';
  if (region === 'IN') return 'razorpay_web';
  return 'stripe_web';
}

export function isIntroOfferEligible(params: {
  region: RegionCode;
  hasUsedIntroBefore: boolean;
  now?: Date;
}): boolean {
  const cfg = getRegionalConfig(params.region);
  const offer = cfg.introOffer;
  if (!offer || !offer.enabled || params.hasUsedIntroBefore) return false;
  if (offer.expiresAtIso) {
    const exp = new Date(offer.expiresAtIso).getTime();
    if ((params.now ?? new Date()).getTime() >= exp) return false;
  }
  return true;
}

// ── Subscription State Machine ──────────────────────────────────────────────

export function isEntitledToPlus(status: SubscriptionStatus, currentPeriodEndIso: string | null, now = new Date()): boolean {
  if (status === 'active' || status === 'grace_period' || status === 'cancelled_active') {
    if (!currentPeriodEndIso) return true;
    return new Date(currentPeriodEndIso).getTime() > now.getTime();
  }
  return false;
}

export function transitionSubscriptionStatus(params: {
  currentStatus: SubscriptionStatus;
  event:
    | 'payment_succeeded'
    | 'payment_failed'
    | 'user_cancelled'
    | 'period_expired'
    | 'refunded'
    | 'revoked'
    | 'grace_entered';
}): SubscriptionStatus {
  const { currentStatus, event } = params;
  switch (event) {
    case 'payment_succeeded':
      return 'active';
    case 'grace_entered':
      return currentStatus === 'active' || currentStatus === 'payment_failed' ? 'grace_period' : currentStatus;
    case 'payment_failed':
      return currentStatus === 'active' ? 'grace_period' : 'payment_failed';
    case 'user_cancelled':
      // Cancelled retains Plus access until paid-through date!
      return currentStatus === 'active' || currentStatus === 'grace_period' ? 'cancelled_active' : currentStatus;
    case 'period_expired':
      return 'expired';
    case 'refunded':
      return 'refunded';
    case 'revoked':
      return 'revoked';
    default:
      return currentStatus;
  }
}

// ── Rolling 7-Day Quota Engine ──────────────────────────────────────────────

export const ROLLING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export interface UsageEventEntry {
  id: string;
  idempotencyKey: string;
  metric: QuotaMetric;
  createdAtIso: string;
  planId?: string;
}

export interface QuotaCheckResult {
  allowed: boolean;
  used: number;
  limit: number | null; // null = unlimited
  remaining: number | null;
  nextResetAtIso: string | null;
  reason?: 'quota_exceeded' | 'feature_locked';
}

export function evaluateRollingQuota(params: {
  metric: QuotaMetric;
  events: UsageEventEntry[];
  tier: PlanTier;
  region: RegionCode;
  currentActiveCount?: number;
  now?: Date;
}): QuotaCheckResult {
  const { metric, events, tier, region, currentActiveCount = 0, now = new Date() } = params;
  const limits = getRegionalConfig(region).limits[tier];

  if (metric === 'active_joined_plans') {
    const limit = limits.activeJoinedPlans;
    return {
      allowed: currentActiveCount < limit,
      used: currentActiveCount,
      limit,
      remaining: Math.max(0, limit - currentActiveCount),
      nextResetAtIso: null,
      reason: currentActiveCount < limit ? undefined : 'quota_exceeded',
    };
  }
  if (metric === 'active_created_plans') {
    const limit = limits.activeCreatedPlans;
    return {
      allowed: currentActiveCount < limit,
      used: currentActiveCount,
      limit,
      remaining: Math.max(0, limit - currentActiveCount),
      nextResetAtIso: null,
      reason: currentActiveCount < limit ? undefined : 'quota_exceeded',
    };
  }
  if (metric === 'saved_plans') {
    const limit = limits.savedPlans;
    if (limit === null) {
      return { allowed: true, used: currentActiveCount, limit: null, remaining: null, nextResetAtIso: null };
    }
    return {
      allowed: currentActiveCount < limit,
      used: currentActiveCount,
      limit,
      remaining: Math.max(0, limit - currentActiveCount),
      nextResetAtIso: null,
      reason: currentActiveCount < limit ? undefined : 'quota_exceeded',
    };
  }

  const limit =
    metric === 'social_join_requests'
      ? limits.socialJoinRequestsPer7d
      : metric === 'date_interests'
      ? limits.dateInterestsPer7d
      : limits.rewindSkipsPer7d;

  const cutoff = now.getTime() - ROLLING_WINDOW_MS;
  const activeEvents = events
    .filter((e) => e.metric === metric && new Date(e.createdAtIso).getTime() > cutoff)
    .sort((a, b) => new Date(a.createdAtIso).getTime() - new Date(b.createdAtIso).getTime());

  const used = activeEvents.length;
  const allowed = used < limit;
  const oldest = activeEvents[0];
  const nextResetAtIso = oldest
    ? new Date(new Date(oldest.createdAtIso).getTime() + ROLLING_WINDOW_MS).toISOString()
    : null;

  return {
    allowed,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    nextResetAtIso,
    reason: allowed ? undefined : 'quota_exceeded',
  };
}

/**
 * Concurrency-safe atomic quota consumer (used in tests & store parity for Postgres FOR UPDATE RPC).
 * Guarantees idempotency keys never double-charge and simultaneous calls never bypass limits.
 */
export function consumeQuotaIdempotent(params: {
  events: UsageEventEntry[];
  idempotencyKey: string;
  metric: QuotaMetric;
  tier: PlanTier;
  region: RegionCode;
  planId?: string;
  now?: Date;
}): { ok: true; deduplicated: boolean; events: UsageEventEntry[]; status: QuotaCheckResult } | { ok: false; status: QuotaCheckResult } {
  const { events, idempotencyKey, metric, tier, region, planId, now = new Date() } = params;
  const already = events.find((e) => e.idempotencyKey === idempotencyKey);
  if (already) {
    const status = evaluateRollingQuota({ metric, events, tier, region, now });
    return { ok: true, deduplicated: true, events, status };
  }
  const check = evaluateRollingQuota({ metric, events, tier, region, now });
  if (!check.allowed) {
    return { ok: false, status: check };
  }
  const nextEvent: UsageEventEntry = {
    id: `ue-${Date.now()}-${events.length}`,
    idempotencyKey,
    metric,
    createdAtIso: now.toISOString(),
    planId,
  };
  const nextEvents = [...events, nextEvent];
  return {
    ok: true,
    deduplicated: false,
    events: nextEvents,
    status: evaluateRollingQuota({ metric, events: nextEvents, tier, region, now }),
  };
}

// ── Real Measured Plan Insights Calculator ──────────────────────────────────

export interface PlanAnalyticsMetrics {
  views: number;
  saves: number;
  interests: number;
  requests: number;
  accepted: number;
  confirmedParticipants: number;
}

export function computePlanConversion(m: PlanAnalyticsMetrics): {
  requestConversionPct: number;
  saveToRequestPct: number;
} {
  const requestConversionPct =
    m.views > 0 ? Math.round(((m.requests + m.interests) / m.views) * 1000) / 10 : 0;
  const saveToRequestPct =
    m.saves > 0 ? Math.round(((m.requests + m.interests) / m.saves) * 1000) / 10 : 0;
  return { requestConversionPct, saveToRequestPct };
}
