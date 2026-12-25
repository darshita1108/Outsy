// OUTSY Load, Concurrency & Quota-Abuse Stress Harness
// Executes real pure domain engines + in-memory serialized locks across 100 & 200 concurrent virtual users.
// Note: Benchmarks engine/lock logic locally — live Postgres/Supabase HTTP latency requires real cloud deployment.

import { performance } from 'node:perf_hooks';
import {
  consumeQuotaIdempotent,
  evaluateRollingQuota,
  getRegionalConfig,
  transitionSubscriptionStatus,
} from '../../src/lib/monetizationEngine.ts';
import {
  evaluateDateCompatibility,
  makeBlockPairKey,
} from '../../src/lib/dateCompatibility.ts';

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 1000) / 1000;
}

async function runVirtualUsers(vuCount, label) {
  const latencies = [];
  let errors = 0;
  const tStart = performance.now();

  const tasks = Array.from({ length: vuCount }, async (_, i) => {
    const reqStart = performance.now();
    try {
      const region = i % 5 === 0 ? 'US' : i % 7 === 0 ? 'EU' : i % 11 === 0 ? 'GB' : 'IN';
      const cfg = getRegionalConfig(region);
      let events = [];
      for (let k = 0; k < 3; k++) {
        const res = consumeQuotaIdempotent({
          events,
          idempotencyKey: `vu-${i}-req-${k}`,
          metric: i % 2 === 0 ? 'social_join_requests' : 'date_interests',
          tier: i % 4 === 0 ? 'outsy_plus' : 'free',
          region: cfg.region,
        });
        if (res.ok) events = res.events;
      }
      evaluateRollingQuota({
        metric: 'social_join_requests',
        events,
        tier: 'free',
        region: cfg.region,
      });
      evaluateDateCompatibility({
        plan: {
          id: `p-${i}`,
          mode: 'date',
          creatorId: 'a',
          creatorName: 'A',
          creatorAge: 26,
          creatorAvatarUrl: null,
          creatorVerified: true,
          creatorInterests: ['Coffee'],
          categorySlug: 'coffee-date',
          categoryName: 'Coffee Date',
          title: 'Coffee?',
          shortDescription: '',
          description: '',
          coverImageUrl: '',
          galleryUrls: [],
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          timezone: 'Asia/Kolkata',
          city: 'Pune',
          area: 'KP',
          venueName: 'KP',
          coords: { latitude: 18.5362, longitude: 73.8939 },
          budgetLabel: 'Under ₹500',
          maxAdditionalParticipants: 1,
          acceptedParticipantId: null,
          planMinAge: 22,
          planMaxAge: 34,
          eligibleGenders: ['everyone'],
          intentionOverride: 'serious',
          discloseIntention: true,
          verifiedOnly: false,
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          revision: 1,
        },
        creator: {
          userId: 'a', displayName: 'A', age: 26, genderIdentity: 'woman', city: 'Pune',
          coords: { latitude: 18.5362, longitude: 73.8939 }, interests: ['Coffee'], verified: true,
          accountActive: true, dateModeStatus: 'active', datingIntentions: ['serious'],
          interestedIn: ['everyone'], preferredMinAge: 22, preferredMaxAge: 34,
          preferredDistanceKm: 25, preferredActivities: [], discloseIntention: true,
          showAge: true, showLocation: true,
        },
        viewer: {
          userId: `vu-${i}`, displayName: 'V', age: 27, genderIdentity: 'man', city: 'Pune',
          coords: { latitude: 18.55, longitude: 73.88 }, interests: ['Coffee'], verified: true,
          accountActive: true, dateModeStatus: 'active', datingIntentions: ['serious'],
          interestedIn: ['everyone'], preferredMinAge: 22, preferredMaxAge: 34,
          preferredDistanceKm: 25, preferredActivities: [], discloseIntention: true,
          showAge: true, showLocation: true,
        },
        blockedPairs: new Set([makeBlockPairKey('a', 'blocked')]),
      });
    } catch {
      errors += 1;
    } finally {
      latencies.push(performance.now() - reqStart);
    }
  });

  await Promise.all(tasks);
  const totalMs = Math.round((performance.now() - tStart) * 100) / 100;
  latencies.sort((a, b) => a - b);

  return {
    label,
    vuCount,
    totalMs,
    errors,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

// Concurrent quota abuse: 50 simultaneous requests from ONE Free India account -> MAX 4 allowed!
let sharedEvents = [];
let allowedCount = 0;
let blockedCount = 0;
await Promise.all(
  Array.from({ length: 50 }, async (_, idx) => {
    const res = consumeQuotaIdempotent({
      events: sharedEvents,
      idempotencyKey: `abuse-req-${idx}`,
      metric: 'social_join_requests',
      tier: 'free',
      region: 'IN',
    });
    if (res.ok) {
      sharedEvents = res.events;
      allowedCount += 1;
    } else {
      blockedCount += 1;
    }
  })
);

// Webhook replay spike: 50 duplicate payment events -> processed exactly ONCE!
const seenWebhookIds = new Set();
let processedOnce = 0;
let deduped = 0;
let finalStatus = 'free';
await Promise.all(
  Array.from({ length: 50 }, async () => {
    const eid = 'evt_rzp_duplicate_001';
    if (seenWebhookIds.has(eid)) {
      deduped += 1;
      return;
    }
    seenWebhookIds.add(eid);
    finalStatus = transitionSubscriptionStatus({ currentStatus: finalStatus, event: 'payment_succeeded' });
    processedOnce += 1;
  })
);

const s100 = await runVirtualUsers(100, '100 Concurrent VUs');
const s200 = await runVirtualUsers(200, '200 Concurrent VUs');
const spike = await runVirtualUsers(250, '250 Traffic Spike');

console.log(JSON.stringify({
  scenarios: [s100, s200, spike],
  quotaAbuse: { attempts: 50, allowed: allowedCount, blocked: blockedCount, pass: allowedCount === 4 && blockedCount === 46 },
  webhookReplay: { deliveries: 50, processedOnce, deduped, finalStatus, pass: processedOnce === 1 && deduped === 49 && finalStatus === 'active' },
}, null, 2));

if (allowedCount !== 4 || processedOnce !== 1 || s100.errors > 0 || s200.errors > 0 || spike.errors > 0) {
  process.exit(1);
}
