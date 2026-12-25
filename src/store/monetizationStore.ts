// OUTSY Plus Monetization Store — Persisted Entitlements, Rolling 7-Day Quotas, Boosts, Travel Mode & Analytics.
// Enforces exact parity with backend RPCs & regional pricing config.
// Sandbox test activations are explicitly tagged `isSandbox: true` and never claim real payment charges.

import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  consumeQuotaIdempotent,
  detectUserRegion,
  evaluateRollingQuota,
  getRegionalConfig,
  isEntitledToPlus,
  transitionSubscriptionStatus,
  type BillingInterval,
  type PaymentProviderId,
  type PlanAnalyticsMetrics,
  type PlanTier,
  type QuotaCheckResult,
  type QuotaMetric,
  type RegionCode,
  type SubscriptionStatus,
  type UsageEventEntry,
} from '../lib/monetizationEngine';

const STORAGE_KEY = 'outsy.monetization.v1';

export interface ActiveBoostRecord {
  planId: string;
  startsAtIso: string;
  expiresAtIso: string;
  status: 'active' | 'expired';
}

export interface PurchaseHistoryEntry {
  id: string;
  productId: string;
  label: string;
  amountDisplay: string;
  provider: PaymentProviderId;
  status: 'succeeded' | 'refunded' | 'cancelled';
  isSandbox: boolean;
  createdAtIso: string;
}

interface PersistedMonetizationState {
  hydrated: boolean;
  region: RegionCode;
  status: SubscriptionStatus;
  billingInterval: BillingInterval | null;
  provider: PaymentProviderId | null;
  currentPeriodEndIso: string | null;
  introOfferUsed: boolean;
  boostCredits: number;
  travelModeCity: string | null;
  usageEvents: UsageEventEntry[];
  boostActivations: Record<string, ActiveBoostRecord>; // keyed by planId
  planAnalytics: Record<string, PlanAnalyticsMetrics>; // keyed by planId
  history: PurchaseHistoryEntry[];
  // Transient paywall modal trigger
  paywallContext: { visible: boolean; metric: QuotaMetric | 'travel_mode' | 'advanced_filters' | 'boost' | null; mode: 'social' | 'date' };
}

const EMPTY_STATE: PersistedMonetizationState = {
  hydrated: false,
  region: detectUserRegion(),
  status: 'free',
  billingInterval: null,
  provider: null,
  currentPeriodEndIso: null,
  introOfferUsed: false,
  boostCredits: 0,
  travelModeCity: null,
  usageEvents: [],
  boostActivations: {},
  planAnalytics: {},
  history: [],
  paywallContext: { visible: false, metric: null, mode: 'social' },
};

function persist(state: PersistedMonetizationState) {
  const { hydrated: _h, paywallContext: _p, ...serializable } = state;
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(serializable)).catch(() => {});
}

interface MonetizationActions {
  hydrate: () => Promise<void>;
  setRegion: (region: RegionCode) => void;
  syncRegionFromLocation: (city?: string | null, countryCode?: string | null) => void;
  getEffectiveTier: () => PlanTier;
  checkQuota: (metric: QuotaMetric, currentActiveCount?: number) => QuotaCheckResult;
  consumeQuota: (
    metric: QuotaMetric,
    idempotencyKey: string,
    planId?: string
  ) => { ok: true; status: QuotaCheckResult } | { ok: false; status: QuotaCheckResult };

  // Paywall modal control
  openPaywall: (metric: QuotaMetric | 'travel_mode' | 'advanced_filters' | 'boost', mode: 'social' | 'date') => void;
  closePaywall: () => void;

  // Travel Mode (Plus-only)
  setTravelModeCity: (city: string | null) => { ok: true } | { ok: false; reason: 'plus_required' };

  // Boosts
  activateBoost: (planId: string, durationHours?: number) => { ok: true; boost: ActiveBoostRecord } | { ok: false; error: string };
  isPlanBoosted: (planId: string) => boolean;

  // Real measured plan analytics
  recordPlanEvent: (planId: string, field: keyof PlanAnalyticsMetrics) => void;
  getPlanAnalytics: (planId: string) => PlanAnalyticsMetrics;

  // Explicit Sandbox / Test Lifecycle Controls (NEVER claims live charge!)
  activateSandboxSubscription: (interval: BillingInterval, provider: PaymentProviderId) => void;
  grantSandboxBoostPack: (packId: string, quantity: number, displayPrice: string, provider: PaymentProviderId) => void;
  cancelSandboxSubscription: () => void;
  expireSandboxSubscription: () => void;
  restoreSandboxPurchases: () => { restored: boolean; message: string };
  resetMonetizationForTest: () => void;
}

export const useMonetizationStore = create<PersistedMonetizationState & MonetizationActions>((set, get) => ({
  ...EMPTY_STATE,

  hydrate: async () => {
    const detected = detectUserRegion();
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedMonetizationState>;
        set({
          ...EMPTY_STATE,
          ...parsed,
          region: parsed.region ?? detected,
          paywallContext: EMPTY_STATE.paywallContext,
          hydrated: true,
        });
        return;
      }
    } catch {
      // ignore corrupt cache
    }
    set({ region: detected, hydrated: true });
  },

  setRegion: (region) => {
    set((s) => {
      const next = { ...s, region };
      persist(next);
      return next;
    });
  },

  syncRegionFromLocation: (city, countryCode) => {
    const detected = detectUserRegion({ city, countryCode });
    set((s) => {
      if (s.region === detected) return s;
      const next = { ...s, region: detected };
      persist(next);
      return next;
    });
  },

  getEffectiveTier: () => {
    const s = get();
    return isEntitledToPlus(s.status, s.currentPeriodEndIso) ? 'outsy_plus' : 'free';
  },

  checkQuota: (metric, currentActiveCount = 0) => {
    const s = get();
    return evaluateRollingQuota({
      metric,
      events: s.usageEvents,
      tier: s.getEffectiveTier(),
      region: s.region,
      currentActiveCount,
    });
  },

  consumeQuota: (metric, idempotencyKey, planId) => {
    const s = get();
    const res = consumeQuotaIdempotent({
      events: s.usageEvents,
      idempotencyKey,
      metric,
      tier: s.getEffectiveTier(),
      region: s.region,
      planId,
    });
    if (!res.ok) return res;
    if (!res.deduplicated) {
      set((prev) => {
        const next = { ...prev, usageEvents: res.events };
        persist(next);
        return next;
      });
    }
    return { ok: true, status: res.status };
  },

  openPaywall: (metric, mode) => set({ paywallContext: { visible: true, metric, mode } }),
  closePaywall: () => set({ paywallContext: { visible: false, metric: null, mode: 'social' } }),

  setTravelModeCity: (city) => {
    if (city && get().getEffectiveTier() !== 'outsy_plus') {
      return { ok: false, reason: 'plus_required' };
    }
    set((s) => {
      const next = { ...s, travelModeCity: city };
      persist(next);
      return next;
    });
    return { ok: true };
  },

  activateBoost: (planId, durationHours = 24) => {
    const s = get();
    if (s.isPlanBoosted(planId)) {
      return { ok: false, error: 'This plan already has an active Boost.' };
    }
    if (s.boostCredits < 1) {
      return { ok: false, error: 'No Boost credits available. Get a Boost pack or upgrade to OUTSY Plus.' };
    }
    const now = new Date();
    const boost: ActiveBoostRecord = {
      planId,
      startsAtIso: now.toISOString(),
      expiresAtIso: new Date(now.getTime() + durationHours * 3600 * 1000).toISOString(),
      status: 'active',
    };
    set((prev) => {
      const next = {
        ...prev,
        boostCredits: prev.boostCredits - 1,
        boostActivations: { ...prev.boostActivations, [planId]: boost },
      };
      persist(next);
      return next;
    });
    return { ok: true, boost };
  },

  isPlanBoosted: (planId) => {
    const b = get().boostActivations[planId];
    if (!b || b.status !== 'active') return false;
    return new Date(b.expiresAtIso).getTime() > Date.now();
  },

  recordPlanEvent: (planId, field) => {
    set((s) => {
      const cur: PlanAnalyticsMetrics = s.planAnalytics[planId] ?? {
        views: 0,
        saves: 0,
        interests: 0,
        requests: 0,
        accepted: 0,
        confirmedParticipants: 0,
      };
      const next = {
        ...s,
        planAnalytics: {
          ...s.planAnalytics,
          [planId]: { ...cur, [field]: cur[field] + 1 },
        },
      };
      persist(next);
      return next;
    });
  },

  getPlanAnalytics: (planId) =>
    get().planAnalytics[planId] ?? {
      views: 0,
      saves: 0,
      interests: 0,
      requests: 0,
      accepted: 0,
      confirmedParticipants: 0,
    },

  activateSandboxSubscription: (interval, provider) => {
    const s = get();
    const cfg = getRegionalConfig(s.region);
    const price = cfg.prices[interval];
    const days = interval === 'annual' ? 365 : interval === 'quarterly' ? 90 : 30;
    const end = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
    const useIntro = interval === 'monthly' && Boolean(cfg.introOffer?.enabled && !s.introOfferUsed);

    const entry: PurchaseHistoryEntry = {
      id: `sbx-${Date.now()}`,
      productId: price.productId,
      label: `OUTSY Plus · ${interval} (Sandbox)`,
      amountDisplay: useIntro && cfg.introOffer ? cfg.introOffer.displayPrice : price.displayPrice,
      provider,
      status: 'succeeded',
      isSandbox: true,
      createdAtIso: new Date().toISOString(),
    };

    set((prev) => {
      const next = {
        ...prev,
        status: transitionSubscriptionStatus({ currentStatus: prev.status, event: 'payment_succeeded' }),
        billingInterval: interval,
        provider,
        currentPeriodEndIso: end,
        introOfferUsed: prev.introOfferUsed || useIntro,
        boostCredits: prev.boostCredits + cfg.limits.outsy_plus.includedMonthlyBoosts,
        history: [entry, ...prev.history].slice(0, 30),
      };
      persist(next);
      return next;
    });
  },

  grantSandboxBoostPack: (packId, quantity, displayPrice, provider) => {
    const entry: PurchaseHistoryEntry = {
      id: `sbx-b-${Date.now()}`,
      productId: packId,
      label: `${quantity} Plan Boost${quantity === 1 ? '' : 's'} (Sandbox)`,
      amountDisplay: displayPrice,
      provider,
      status: 'succeeded',
      isSandbox: true,
      createdAtIso: new Date().toISOString(),
    };
    set((prev) => {
      const next = {
        ...prev,
        boostCredits: prev.boostCredits + quantity,
        history: [entry, ...prev.history].slice(0, 30),
      };
      persist(next);
      return next;
    });
  },

  cancelSandboxSubscription: () => {
    set((prev) => {
      const next = {
        ...prev,
        status: transitionSubscriptionStatus({ currentStatus: prev.status, event: 'user_cancelled' }),
      };
      persist(next);
      return next;
    });
  },

  expireSandboxSubscription: () => {
    set((prev) => {
      const next = {
        ...prev,
        status: transitionSubscriptionStatus({ currentStatus: prev.status, event: 'period_expired' }),
        currentPeriodEndIso: new Date(Date.now() - 1000).toISOString(),
        travelModeCity: null,
      };
      persist(next);
      return next;
    });
  },

  restoreSandboxPurchases: () => {
    const s = get();
    if (isEntitledToPlus(s.status, s.currentPeriodEndIso)) {
      return { restored: true, message: 'OUTSY Plus subscription restored.' };
    }
    return { restored: false, message: 'No active subscription found for this account.' };
  },

  resetMonetizationForTest: () => {
    set({ ...EMPTY_STATE, hydrated: true });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));
