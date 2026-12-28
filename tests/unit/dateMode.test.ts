import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  areIntentionsMutuallyCompatible,
  attractionIncludesGender,
  buildDateCardGallery,
  canAccessDateConversation,
  clampPlanRangeWithinSaved,
  computeDateChemistry,
  evaluateDateCompatibility,
  getPersonPhotosForPlan,
  isMaterialDatePlanChange,
  KIND_CLOSURE_MESSAGES,
  makeBlockPairKey,
  matchesDateDiscoverFilters,
  resolveDateCheckInStatus,
  serializePublicDateProfile,
  validateDateAgeRange,
  DEFAULT_DATE_FILTERS,
  type DateConfirmationRecord,
  type DateConversationRecord,
  type DatePlanRecord,
  type DateUserProfile,
} from '../../src/lib/dateCompatibility.ts';
import { validateProfilePhotoQuality } from '../../src/lib/photoCheck.ts';

const futureIso = () => new Date(Date.now() + 48 * 3600 * 1000).toISOString();
const pastIso = () => new Date(Date.now() - 2 * 3600 * 1000).toISOString();

function makeUser(overrides: Partial<DateUserProfile> & { userId: string }): DateUserProfile {
  return {
    displayName: overrides.userId,
    age: 27,
    dateOfBirth: '1999-05-10',
    genderIdentity: 'woman',
    city: 'Pune',
    locality: 'Koregaon Park',
    coords: { latitude: 18.5362, longitude: 73.8939 },
    interests: ['Coffee', 'Movies'],
    verified: true,
    accountActive: true,
    dateModeStatus: 'active',
    datingIntentions: ['serious'],
    openToIntentions: [],
    interestedIn: ['man'],
    preferredMinAge: 24,
    preferredMaxAge: 32,
    preferredDistanceKm: 25,
    preferredActivities: ['coffee-date'],
    discloseIntention: true,
    showAge: true,
    showLocation: true,
    optionalOrientationLabel: 'private-label',
    ...overrides,
  };
}

function makePlan(overrides: Partial<DatePlanRecord> = {}): DatePlanRecord {
  return {
    id: 'dp-1',
    mode: 'date',
    creatorId: 'user-a',
    creatorName: 'User A',
    creatorAge: 27,
    creatorAvatarUrl: null,
    creatorVerified: true,
    creatorInterests: ['Coffee', 'Movies'],
    categorySlug: 'coffee-date',
    categoryName: 'Coffee Date',
    title: 'Coffee date this Saturday?',
    shortDescription: 'Quiet cafe',
    description: 'Slow afternoon coffee',
    coverImageUrl: 'local://plan-coffee-games',
    galleryUrls: ['local://plan-coffee-games'],
    startsAt: futureIso(),
    timezone: 'Asia/Kolkata',
    city: 'Pune',
    area: 'Koregaon Park',
    venueName: 'Lane 6 Roasters',
    coords: { latitude: 18.5362, longitude: 73.8939 },
    budgetLabel: 'Under ₹500',
    maxAdditionalParticipants: 1,
    acceptedParticipantId: null,
    planMinAge: 24,
    planMaxAge: 32,
    eligibleGenders: ['man'],
    intentionOverride: 'serious',
    discloseIntention: true,
    verifiedOnly: false,
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    revision: 1,
    ...overrides,
  };
}

// ── 8-Persona Test Suite (Users A..H) ───────────────────────────────────────

test('8-user mutual compatibility matrix: only compatible User B & G see User A Date plan', () => {
  const userA = makeUser({ userId: 'user-a', genderIdentity: 'woman', interestedIn: ['man'], age: 27, preferredMinAge: 25, preferredMaxAge: 32, datingIntentions: ['serious'] });
  const userB = makeUser({ userId: 'user-b', genderIdentity: 'man', interestedIn: ['woman'], age: 28, preferredMinAge: 24, preferredMaxAge: 31, datingIntentions: ['serious'] });
  const userC = makeUser({ userId: 'user-c', genderIdentity: 'man', interestedIn: ['woman'], age: 28, preferredMinAge: 24, preferredMaxAge: 31, datingIntentions: ['casual'] });
  const userD = makeUser({ userId: 'user-d', genderIdentity: 'man', interestedIn: ['woman'], age: 38, preferredMinAge: 25, preferredMaxAge: 40, datingIntentions: ['serious'] });
  const userE = makeUser({ userId: 'user-e', genderIdentity: 'man', interestedIn: ['man'], age: 28, preferredMinAge: 24, preferredMaxAge: 32, datingIntentions: ['serious'] });
  const userF = makeUser({ userId: 'user-f', genderIdentity: 'man', interestedIn: ['woman'], age: 28, preferredMinAge: 24, preferredMaxAge: 32, datingIntentions: ['serious'] });
  const userG = makeUser({ userId: 'user-g', genderIdentity: 'man', interestedIn: ['woman'], age: 30, preferredMinAge: 25, preferredMaxAge: 32, datingIntentions: ['long_term'] });
  const userH = makeUser({ userId: 'user-h', genderIdentity: 'man', interestedIn: ['woman'], age: 28, dateModeStatus: 'paused', datingIntentions: ['serious'] });

  const plan = makePlan({ creatorId: userA.userId, planMinAge: 25, planMaxAge: 32, eligibleGenders: ['man'] });
  const blocked = new Set([makeBlockPairKey(userA.userId, userF.userId)]);

  // Self excluded
  assert.equal(evaluateDateCompatibility({ plan, creator: userA, viewer: userA, blockedPairs: blocked }).compatible, false);
  // B compatible
  assert.equal(evaluateDateCompatibility({ plan, creator: userA, viewer: userB, blockedPairs: blocked }).compatible, true);
  // C incompatible dating intention (casual vs serious)
  const rC = evaluateDateCompatibility({ plan, creator: userA, viewer: userC, blockedPairs: blocked });
  assert.equal(rC.compatible, false);
  assert.equal(rC.reasons.includes('intention_mismatch'), true);
  // D outside age preference
  const rD = evaluateDateCompatibility({ plan, creator: userA, viewer: userD, blockedPairs: blocked });
  assert.equal(rD.compatible, false);
  assert.equal(rD.reasons.includes('viewer_age_out_of_range'), true);
  // E incompatible attraction preference (mutual check fails!)
  const rE = evaluateDateCompatibility({ plan, creator: userA, viewer: userE, blockedPairs: blocked });
  assert.equal(rE.compatible, false);
  assert.equal(rE.reasons.includes('viewer_attraction_mismatch'), true);
  // F blocked
  const rF = evaluateDateCompatibility({ plan, creator: userA, viewer: userF, blockedPairs: blocked });
  assert.equal(rF.compatible, false);
  assert.equal(rF.reasons.includes('blocked'), true);
  // G compatible (long_term + serious!)
  assert.equal(evaluateDateCompatibility({ plan, creator: userA, viewer: userG, blockedPairs: blocked }).compatible, true);
  // H paused Date mode (Social-only)
  const rH = evaluateDateCompatibility({ plan, creator: userA, viewer: userH, blockedPairs: blocked });
  assert.equal(rH.compatible, false);
  assert.equal(rH.reasons.includes('viewer_paused'), true);
});

test('Age boundary checks, 18+ strict enforcement, and non-binary multi-selection attraction', () => {
  assert.equal(validateDateAgeRange(17, 25).ok, false);
  assert.equal(validateDateAgeRange(30, 25).ok, false);
  assert.equal(validateDateAgeRange(18, 18).ok, true);
  assert.equal(clampPlanRangeWithinSaved(24, 32, 22, 30).ok, false);
  assert.equal(clampPlanRangeWithinSaved(24, 32, 25, 30).ok, true);

  // Exact boundary ages pass; ±1 fail
  const creator = makeUser({ userId: 'a', age: 27, genderIdentity: 'non_binary', interestedIn: ['woman', 'non_binary'], preferredMinAge: 25, preferredMaxAge: 30, datingIntentions: ['exploring'] });
  const plan = makePlan({ creatorId: 'a', planMinAge: 25, planMaxAge: 30, eligibleGenders: ['woman', 'non_binary'], intentionOverride: 'exploring' });

  const exactMin = makeUser({ userId: 'b', age: 25, genderIdentity: 'non_binary', interestedIn: ['non_binary', 'man'], preferredMinAge: 24, preferredMaxAge: 30, datingIntentions: ['exploring'] });
  const belowMin = makeUser({ userId: 'c', age: 24, genderIdentity: 'non_binary', interestedIn: ['non_binary'], preferredMinAge: 24, preferredMaxAge: 30, datingIntentions: ['exploring'] });
  const aboveMax = makeUser({ userId: 'd', age: 31, genderIdentity: 'woman', interestedIn: ['everyone'], preferredMinAge: 24, preferredMaxAge: 35, datingIntentions: ['exploring'] });

  assert.equal(evaluateDateCompatibility({ plan, creator, viewer: exactMin, blockedPairs: new Set() }).compatible, true);
  assert.equal(evaluateDateCompatibility({ plan, creator, viewer: belowMin, blockedPairs: new Set() }).compatible, false);
  assert.equal(evaluateDateCompatibility({ plan, creator, viewer: aboveMax, blockedPairs: new Set() }).compatible, false);

  assert.equal(attractionIncludesGender(['woman', 'non_binary'], 'non_binary'), true);
  assert.equal(attractionIncludesGender(['everyone'], 'man'), true);
  assert.equal(attractionIncludesGender(['man'], 'prefer_not_to_say'), false);
});

test('Intention matrix, distance gate, expired/cancelled/full plans, and Social isolation', () => {
  assert.equal(areIntentionsMutuallyCompatible(['serious'], ['serious']), true);
  assert.equal(areIntentionsMutuallyCompatible(['serious'], ['long_term']), true);
  assert.equal(areIntentionsMutuallyCompatible(['serious'], ['casual']), false);
  // Explicit opt-in allows exploring + serious
  assert.equal(areIntentionsMutuallyCompatible(['serious'], ['exploring'], ['exploring'], ['serious']), true);

  const creator = makeUser({ userId: 'a', coords: { latitude: 18.5362, longitude: 73.8939 }, preferredDistanceKm: 10 });
  const farViewer = makeUser({ userId: 'b', genderIdentity: 'man', interestedIn: ['woman'], coords: { latitude: 19.076, longitude: 72.8777 }, preferredDistanceKm: 50 });
  const expiredPlan = makePlan({ startsAt: pastIso() });
  const cancelledPlan = makePlan({ status: 'cancelled' });
  const fullPlan = makePlan({ acceptedParticipantId: 'user-z' });
  const socialPlan = makePlan({ mode: 'social' as unknown as 'date' });

  assert.equal(evaluateDateCompatibility({ plan: makePlan(), creator, viewer: farViewer, blockedPairs: new Set() }).reasons.includes('distance_exceeded'), true);
  assert.equal(evaluateDateCompatibility({ plan: expiredPlan, creator, viewer: makeUser({ userId: 'b', genderIdentity: 'man', interestedIn: ['woman'] }), blockedPairs: new Set() }).reasons.includes('plan_expired'), true);
  assert.equal(evaluateDateCompatibility({ plan: cancelledPlan, creator, viewer: makeUser({ userId: 'b', genderIdentity: 'man', interestedIn: ['woman'] }), blockedPairs: new Set() }).reasons.includes('plan_not_active'), true);
  assert.equal(evaluateDateCompatibility({ plan: fullPlan, creator, viewer: makeUser({ userId: 'b', genderIdentity: 'man', interestedIn: ['woman'] }), blockedPairs: new Set() }).reasons.includes('plan_full'), true);
  assert.equal(evaluateDateCompatibility({ plan: socialPlan, creator, viewer: makeUser({ userId: 'b', genderIdentity: 'man', interestedIn: ['woman'] }), blockedPairs: new Set() }).reasons.includes('not_date_plan'), true);
});

test('Filters narrow results without disclosing hidden intentions', () => {
  const hiddenPlan = makePlan({ discloseIntention: false, intentionOverride: 'serious' });
  assert.equal(
    matchesDateDiscoverFilters(hiddenPlan, { ...DEFAULT_DATE_FILTERS, intentions: ['serious'] }, 3, ['serious']),
    false
  );
  const shownPlan = makePlan({ discloseIntention: true, intentionOverride: 'serious', budgetLabel: 'Free' });
  assert.equal(
    matchesDateDiscoverFilters(shownPlan, { ...DEFAULT_DATE_FILTERS, intentions: ['serious'], budget: 'free' }, 3, ['serious']),
    true
  );
});

test('Public Date profile serializer strictly strips private DOB, coords, attraction & orientation', () => {
  const user = makeUser({ userId: 'a', showAge: false, showLocation: true });
  const pub = serializePublicDateProfile(user) as unknown as Record<string, unknown>;
  assert.equal(pub.age, null);
  assert.equal('dateOfBirth' in pub, false);
  assert.equal('coords' in pub, false);
  assert.equal('interestedIn' in pub, false);
  assert.equal('openToIntentions' in pub, false);
  assert.equal('optionalOrientationLabel' in pub, false);
  assert.equal(pub.city, 'Pune');
});

test('Material plan edit detection and private Date conversation authorization', () => {
  const plan = makePlan();
  assert.equal(isMaterialDatePlanChange(plan, { title: 'New catchy title' }), false);
  assert.equal(isMaterialDatePlanChange(plan, { area: 'Baner' }), true);
  assert.equal(isMaterialDatePlanChange(plan, { startsAt: new Date(Date.now() + 96 * 3600 * 1000).toISOString() }), true);

  const conv: DateConversationRecord = {
    id: 'dc-1',
    mode: 'date',
    planId: 'dp-1',
    planTitle: 'Coffee date',
    planCoverUrl: '',
    planStartsAt: futureIso(),
    planArea: 'KP',
    participantA: 'user-a',
    participantB: 'user-b',
    status: 'active',
    mutedBy: [],
    unreadBy: {},
    lastMessagePreview: null,
    lastMessageAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const pendingConf: DateConfirmationRecord = {
    id: 'cf-1', planId: 'dp-1', interestId: 'di-1',
    participantA: 'user-a', participantB: 'user-b',
    participantAConfirmed: true, participantBConfirmed: false,
    confirmationStatus: 'pending', confirmedAt: null, planRevision: 1,
    createdAt: '', updatedAt: '',
  };
  const confirmedConf: DateConfirmationRecord = { ...pendingConf, participantBConfirmed: true, confirmationStatus: 'confirmed' };

  // Chat strictly locked while confirmation is pending
  assert.equal(canAccessDateConversation({ userId: 'user-a', conv, confirmation: pendingConf, blockedPairs: new Set() }), false);
  // Confirmed participants gain access
  assert.equal(canAccessDateConversation({ userId: 'user-a', conv, confirmation: confirmedConf, blockedPairs: new Set() }), true);
  assert.equal(canAccessDateConversation({ userId: 'user-b', conv, confirmation: confirmedConf, blockedPairs: new Set() }), true);
  // Third party User C strictly denied!
  assert.equal(canAccessDateConversation({ userId: 'user-c', conv, confirmation: confirmedConf, blockedPairs: new Set() }), false);
  // Blocked pair denied!
  assert.equal(
    canAccessDateConversation({
      userId: 'user-a', conv, confirmation: confirmedConf,
      blockedPairs: new Set([makeBlockPairKey('user-a', 'user-b')]),
    }),
    false
  );
});

test('SQL migration 0007 enforces RLS, 18+ gate, FOR UPDATE atomic locks, and zero mock data', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/0007_v5_activity_first_date_mode.sql'),
    'utf8'
  );
  for (const tbl of [
    'date_plan_details',
    'date_saved_plans',
    'date_interests',
    'date_confirmations',
    'date_conversations',
    'date_messages',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`), `Missing ${tbl}`);
    assert.match(sql, new RegExp(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing on ${tbl}`);
  }
  assert.match(sql, /date_mode_restricted_to_adults_18_plus/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /send_date_interest_atomic/);
  assert.match(sql, /respond_date_interest_atomic/);
  assert.match(sql, /confirm_date_atomic/);
  // Verify zero top-level mock seed INSERT statements (statements inside SECURITY DEFINER RPC bodies are indented)
  assert.doesNotMatch(sql, /^INSERT INTO (profiles|plans|date_plans|date_interests|date_messages)\b/im);
});

test('Chemistry Preview uses real shared data only (zero fake scores) and Check-In resolves safely', () => {
  const viewer = makeUser({
    userId: 'u1',
    interests: ['Cafes', 'Movies'],
    preferredActivities: ['coffee-date'],
    prompts: [{ question: 'My perfect Sunday looks like...', answer: 'Cafe hopping' }],
  });
  const creator = makeUser({
    userId: 'u2',
    interests: ['Movies', 'Photography'],
    preferredActivities: ['coffee-date'],
    prompts: [{ question: 'My perfect Sunday looks like...', answer: 'Cafe hopping' }],
  });
  const plan = makePlan({ categorySlug: 'coffee-date', categoryName: 'Coffee Date' });
  const chemistry = computeDateChemistry(viewer, creator, plan);
  assert.equal(chemistry.length, 3);
  assert.equal(chemistry.some((l) => l.includes('movies')), true);
  assert.equal(chemistry.some((l) => l.includes('Cafe hopping')), true);
  assert.equal(chemistry.some((l) => l.includes('%')), false);

  // Check-In resolution: both 'met' => completed; conflicting => unresolved (never penalizes on 1 report)
  assert.equal(resolveDateCheckInStatus({ a: 'met', b: 'met' }, ['a', 'b']), 'completed');
  assert.equal(resolveDateCheckInStatus({ a: 'met' }, ['a', 'b']), 'pending');
  assert.equal(resolveDateCheckInStatus({ a: 'met', b: 'no_show' }, ['a', 'b']), 'unresolved');
  assert.equal(resolveDateCheckInStatus({ a: 'rescheduled', b: 'rescheduled' }, ['a', 'b']), 'rescheduled');
});

test('SQL migration 0008 adds vibe, icebreakers, voice columns, and RLS-locked date_checkins', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/0008_v6_date_vibe_checkin_social_requests.sql'),
    'utf8'
  );
  assert.match(sql, /ADD COLUMN IF NOT EXISTS vibe/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS icebreaker/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS voice_uri/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS date_checkins/);
  assert.match(sql, /ALTER TABLE date_checkins ENABLE ROW LEVEL SECURITY/);
  assert.match(sql, /date_checkins_owner_only/);
  assert.doesNotMatch(sql, /^INSERT INTO/im);
});

test('Social Inbox includes Requests tab with VoicePlayer playback', () => {
  const inboxSrc = fs.readFileSync(path.resolve(process.cwd(), 'app/(tabs)/inbox.tsx'), 'utf8');
  assert.match(inboxSrc, /key: 'requests'/);
  assert.match(inboxSrc, /RECEIVED REQUESTS/);
  assert.match(inboxSrc, /SENT REQUESTS/);
  assert.match(inboxSrc, /VoicePlayer/);
});

test('Front-face photo quality checker and Kind Closure presets validate cleanly', () => {
  const lowRes = validateProfilePhotoQuality({ uri: 'file:///a.jpg', width: 200, height: 200, mimeType: 'image/jpeg' });
  assert.equal(lowRes.ok, false);
  assert.equal(lowRes.status, 'needs_retake');

  const wide = validateProfilePhotoQuality({ uri: 'file:///b.jpg', width: 1600, height: 600, mimeType: 'image/jpeg' });
  assert.equal(wide.ok, true);
  assert.equal(wide.warnings.length > 0, true);

  const good = validateProfilePhotoQuality({ uri: 'file:///c.jpg', width: 1080, height: 1350, mimeType: 'image/jpeg', fileSize: 500_000 });
  assert.equal(good.ok, true);
  assert.equal(good.errors.length, 0);

  const badFmt = validateProfilePhotoQuality({ uri: 'file:///d.pdf', mimeType: 'application/pdf' });
  assert.equal(badFmt.ok, false);

  assert.equal(KIND_CLOSURE_MESSAGES.length >= 4, true);
});

test('Multi-photo Date gallery puts all person photos first, deduplicated, then activity photos', () => {
  const plan = makePlan({
    creatorAvatarUrl: 'photo-1',
    creatorPhotos: ['photo-1', 'photo-2', 'photo-3'],
    coverImageUrl: 'activity-1',
    galleryUrls: ['activity-1', 'activity-2', 'photo-2'],
  });
  assert.deepEqual(getPersonPhotosForPlan(plan), ['photo-1', 'photo-2', 'photo-3']);
  assert.deepEqual(buildDateCardGallery(plan), [
    'photo-1',
    'photo-2',
    'photo-3',
    'activity-1',
    'activity-2',
  ]);
});
