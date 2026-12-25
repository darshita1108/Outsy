import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computePlanConversion,
  consumeQuotaIdempotent,
  detectUserRegion,
  evaluateRollingQuota,
  getHeadlinePricing,
  getRegionalConfig,
  isEntitledToPlus,
  isIntroOfferEligible,
  resolveRegionCode,
  selectCompliantProvider,
  transitionSubscriptionStatus,
  type UsageEventEntry,
} from '../../src/lib/monetizationEngine.ts';

test('Regional pricing & quota matrices match specification across IN, US, CA, GB, EU, DEFAULT', () => {
  const inCfg = getRegionalConfig('IN');
  assert.equal(inCfg.currency, 'INR');
  assert.equal(inCfg.prices.monthly.displayPrice, '₹219');
  assert.equal(inCfg.prices.quarterly.displayPrice, '₹549');
  assert.equal(inCfg.prices.annual.displayPrice, '₹1,499');
  assert.equal(inCfg.introOffer?.displayPrice, '₹179');
  assert.deepEqual(inCfg.boostPacks.map((b) => b.displayPrice), ['₹49', '₹119', '₹179']);
  assert.equal(inCfg.limits.free.socialJoinRequestsPer7d, 4);
  assert.equal(inCfg.limits.outsy_plus.socialJoinRequestsPer7d, 20);
  assert.equal(inCfg.limits.free.dateInterestsPer7d, 4);
  assert.equal(inCfg.limits.outsy_plus.dateInterestsPer7d, 20);
  assert.equal(inCfg.limits.free.activeJoinedPlans, 3);
  assert.equal(inCfg.limits.outsy_plus.activeJoinedPlans, 10);
  assert.equal(inCfg.limits.free.activeCreatedPlans, 2);
  assert.equal(inCfg.limits.outsy_plus.activeCreatedPlans, 8);
  assert.equal(inCfg.limits.free.savedPlans, 10);
  assert.equal(inCfg.limits.outsy_plus.savedPlans, null);

  const usCfg = getRegionalConfig('US');
  assert.equal(usCfg.prices.monthly.displayPrice, '$4.99');
  assert.equal(usCfg.prices.quarterly.displayPrice, '$12.99');
  assert.equal(usCfg.prices.annual.displayPrice, '$39.99');
  assert.equal(usCfg.limits.free.socialJoinRequestsPer7d, 5);
  assert.equal(usCfg.limits.outsy_plus.socialJoinRequestsPer7d, 25);
  assert.equal(usCfg.limits.outsy_plus.activeJoinedPlans, 12);

  const gbCfg = getRegionalConfig('GB');
  assert.equal(gbCfg.prices.monthly.displayPrice, '£4.49');
  assert.equal(gbCfg.prices.quarterly.displayPrice, '£11.99');
  assert.equal(gbCfg.prices.annual.displayPrice, '£34.99');

  const euCfg = getRegionalConfig(resolveRegionCode('DE'));
  assert.equal(euCfg.region, 'EU');
  assert.equal(euCfg.prices.monthly.displayPrice, '€4.99');
  assert.equal(euCfg.prices.quarterly.displayPrice, '€12.99');
  assert.equal(euCfg.prices.annual.displayPrice, '€39.99');

  const defCfg = getRegionalConfig('JP');
  assert.equal(defCfg.region, 'DEFAULT');
  assert.equal(defCfg.limits.free.socialJoinRequestsPer7d, 4);
});

test('Platform-compliant payment routing never exposes external UPI inside iOS/Android builds', () => {
  assert.equal(selectCompliantProvider('ios', 'IN'), 'apple_iap');
  assert.equal(selectCompliantProvider('ios', 'US'), 'apple_iap');
  assert.equal(selectCompliantProvider('android', 'IN'), 'google_play');
  assert.equal(selectCompliantProvider('web', 'IN'), 'razorpay_web');
  assert.equal(selectCompliantProvider('web', 'US'), 'stripe_web');
  assert.equal(selectCompliantProvider('web', 'EU'), 'stripe_web');
});

test('Rolling 7-day quotas stay separate per mode, idempotent on retries, and expire after 7 days', () => {
  let events: UsageEventEntry[] = [];
  const t0 = new Date('2026-12-01T10:00:00Z');

  // Consume 4 free Social requests in India
  for (let i = 1; i <= 4; i++) {
    const res = consumeQuotaIdempotent({
      events,
      idempotencyKey: `soc-${i}`,
      metric: 'social_join_requests',
      tier: 'free',
      region: 'IN',
      now: new Date(t0.getTime() + i * 1000),
    });
    assert.equal(res.ok, true);
    if (res.ok) events = res.events;
  }

  // Duplicate retry of soc-4 must succeed as deduplicated (never double charge or fail!)
  const retry = consumeQuotaIdempotent({
    events,
    idempotencyKey: 'soc-4',
    metric: 'social_join_requests',
    tier: 'free',
    region: 'IN',
    now: t0,
  });
  assert.equal(retry.ok, true);
  if (retry.ok) assert.equal(retry.deduplicated, true);

  // 5th distinct Social request MUST be blocked!
  const fifth = consumeQuotaIdempotent({
    events,
    idempotencyKey: 'soc-5',
    metric: 'social_join_requests',
    tier: 'free',
    region: 'IN',
    now: t0,
  });
  assert.equal(fifth.ok, false);
  assert.equal(fifth.status.reason, 'quota_exceeded');
  assert.ok(fifth.status.nextResetAtIso);

  // Separate Date Interest quota MUST still allow 4 free requests!
  const dateReq = consumeQuotaIdempotent({
    events,
    idempotencyKey: 'date-1',
    metric: 'date_interests',
    tier: 'free',
    region: 'IN',
    now: t0,
  });
  assert.equal(dateReq.ok, true);

  // Upgrading to Plus immediately unlocks 20/week!
  const plusCheck = evaluateRollingQuota({
    metric: 'social_join_requests',
    events,
    tier: 'outsy_plus',
    region: 'IN',
    now: t0,
  });
  assert.equal(plusCheck.allowed, true);
  assert.equal(plusCheck.remaining, 16);

  // After 8 days, all 4 old Social requests roll off!
  const eightDaysLater = new Date(t0.getTime() + 8 * 24 * 3600 * 1000);
  const rolledOff = evaluateRollingQuota({
    metric: 'social_join_requests',
    events,
    tier: 'free',
    region: 'IN',
    now: eightDaysLater,
  });
  assert.equal(rolledOff.used, 0);
  assert.equal(rolledOff.allowed, true);
});

test('Subscription lifecycle, intro offer eligibility, and real Plan Insights conversion math', () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();

  assert.equal(isIntroOfferEligible({ region: 'IN', hasUsedIntroBefore: false }), true);
  assert.equal(isIntroOfferEligible({ region: 'IN', hasUsedIntroBefore: true }), false);
  assert.equal(isIntroOfferEligible({ region: 'US', hasUsedIntroBefore: false }), false);

  const cancelled = transitionSubscriptionStatus({ currentStatus: 'active', event: 'user_cancelled' });
  assert.equal(cancelled, 'cancelled_active');
  assert.equal(isEntitledToPlus(cancelled, future), true);
  assert.equal(isEntitledToPlus(cancelled, past), false);
  assert.equal(isEntitledToPlus(transitionSubscriptionStatus({ currentStatus: 'active', event: 'refunded' }), future), false);

  const conv = computePlanConversion({ views: 200, saves: 40, interests: 0, requests: 20, accepted: 5, confirmedParticipants: 5 });
  assert.equal(conv.requestConversionPct, 10);
  assert.equal(conv.saveToRequestPct, 50);
});

test('SQL migration 0009 enables RLS on all 12 tables, FOR UPDATE locks, zero mock rows & webhook HMAC verification', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/0009_v7_outsy_plus_monetization.sql'),
    'utf8'
  );
  for (const tbl of [
    'regional_pricing_config',
    'subscription_products',
    'subscription_plans',
    'user_subscriptions',
    'user_entitlements',
    'payment_transactions',
    'payment_provider_events',
    'usage_quotas',
    'usage_events',
    'plan_boost_purchases',
    'plan_boost_activations',
    'plan_engagement_analytics',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`), `Missing ${tbl}`);
    assert.match(sql, new RegExp(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }
  assert.match(sql, /consume_quota_atomic/);
  assert.match(sql, /activate_plan_boost_atomic/);
  assert.match(sql, /FOR UPDATE/);
  assert.doesNotMatch(sql, /^INSERT INTO (profiles|plans|user_subscriptions|payment_transactions)\b/im);

  const webhookSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/functions/payment-webhook/index.ts'),
    'utf8'
  );
  assert.match(webhookSrc, /verifyHmacSha256/);
  assert.match(webhookSrc, /23505/); // idempotent duplicate event protection
  assert.match(webhookSrc, /RAZORPAY_WEBHOOK_SECRET/);
});

test('Auto region detection resolves country accurately and paywall hides multi-region switcher', () => {
  assert.equal(detectUserRegion({ countryCode: 'IN' }), 'IN');
  assert.equal(detectUserRegion({ countryCode: 'US' }), 'US');
  assert.equal(detectUserRegion({ countryCode: 'CA' }), 'CA');
  assert.equal(detectUserRegion({ countryCode: 'GB' }), 'GB');
  assert.equal(detectUserRegion({ countryCode: 'DE' }), 'EU');
  assert.equal(detectUserRegion({ countryCode: 'BR' }), 'DEFAULT');

  assert.equal(detectUserRegion({ city: 'Pune' }), 'IN');
  assert.equal(detectUserRegion({ city: 'Mumbai' }), 'IN');
  assert.equal(detectUserRegion({ city: 'New York' }), 'US');
  assert.equal(detectUserRegion({ city: 'Toronto' }), 'CA');
  assert.equal(detectUserRegion({ city: 'London' }), 'GB');
  assert.equal(detectUserRegion({ city: 'Paris' }), 'EU');

  assert.equal(detectUserRegion({ timeZone: 'Asia/Kolkata', locale: 'en-US' }), 'IN');
  assert.equal(detectUserRegion({ timeZone: 'Europe/London', locale: 'en-GB' }), 'GB');
  assert.equal(detectUserRegion({ timeZone: 'America/New_York', locale: 'en-US' }), 'US');
  assert.equal(detectUserRegion({ timeZone: 'America/Toronto', locale: 'en-CA' }), 'CA');
  assert.equal(detectUserRegion({ timeZone: 'Europe/Berlin', locale: 'de-DE' }), 'EU');
  assert.equal(detectUserRegion({ timeZone: 'Asia/Tokyo', locale: 'ja-JP' }), 'DEFAULT');

  const paywallSrc = fs.readFileSync(path.resolve(process.cwd(), 'app/plus/index.tsx'), 'utf8');
  assert.doesNotMatch(paywallSrc, /REGION_CHIPS/);
  assert.doesNotMatch(paywallSrc, /REGION & CURRENCY/);
});

test('Headline pricing copy stays consistent across Promo Card, Quota Modal, and Paywall', () => {
  const inIntro = getHeadlinePricing('IN', false);
  assert.equal(inIntro.entryPrice, '₹179');
  assert.equal(inIntro.entryCtaLabel, '₹179 first mo');
  assert.equal(inIntro.intervalCtaLabel('monthly'), 'Continue · ₹179 (1st mo)');
  assert.equal(inIntro.intervalCtaLabel('quarterly'), 'Continue · ₹549 / 3 mo');
  assert.equal(inIntro.intervalCtaLabel('annual'), 'Continue · ₹1,499 / yr');
  assert.match(inIntro.promoSubtitle, /₹179 1st mo/);
  assert.match(inIntro.promoSubtitle, /₹219\/mo/);
  assert.match(inIntro.promoSubtitle, /₹125\/mo billed yearly/);

  const inReturning = getHeadlinePricing('IN', true);
  assert.equal(inReturning.entryPrice, '₹219');
  assert.equal(inReturning.entryCtaLabel, '₹219/mo');
  assert.equal(inReturning.intervalCtaLabel('monthly'), 'Continue · ₹219/mo');

  const us = getHeadlinePricing('US', false);
  assert.equal(us.entryPrice, '$4.99');
  assert.equal(us.entryCtaLabel, '$4.99/mo');

  // Ensure no component hardcodes conflicting pricing strings
  for (const rel of [
    'src/components/OutsyPlusEntry.tsx',
    'src/components/QuotaPaywallModal.tsx',
    'app/plus/index.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.match(src, /getHeadlinePricing/, `${rel} must use getHeadlinePricing`);
    assert.doesNotMatch(src, /₹(149|169|179|199|219|499|549|1,499)/, `${rel} must not hardcode INR prices`);
  }
});
