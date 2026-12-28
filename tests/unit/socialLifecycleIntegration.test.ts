import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  calculatePlanSpots,
  getVisiblePlanLocation,
  isPlanDateTimeInPast,
  validateReducedCapacity,
} from '../../src/lib/planMath.ts';
import {
  canAccessPlanGroup,
  computeInboxUnreadCounts,
  dedupeMessagesById,
  groupMessagesWithDateSeparators,
  makeDirectPairKey,
} from '../../src/lib/messaging.ts';
import {
  calculateAgeFromDob,
  calculateProfileCompletion,
  computeSharedInterests,
} from '../../src/lib/profileCompletion.ts';

// In-memory canonical state harness mirroring the exact invariants enforced by outseeStore
// and Supabase atomic RPCs (`create_plan_atomic`, `join_plan_atomic`, `review_join_request_atomic`).
interface SimPlan {
  id: string;
  hostId: string;
  city: string;
  status: 'open' | 'closed' | 'cancelled';
  isPrivateVenue: boolean;
  publicArea: string;
  maxParticipants: number;
  currentParticipants: number;
  participants: string[];
  interestedUserIds: Set<string>;
  requests: Map<string, 'pending' | 'accepted' | 'declined' | 'withdrawn'>;
  groupRevokedIds: Set<string>;
  groupMessages: Array<{ id: string; senderId: string; text: string; createdAt: string; isSystem?: boolean }>;
}

function createSimPlan(input: {
  id: string;
  hostId: string;
  city: string;
  extraPeople: number;
  isPrivateVenue?: boolean;
  publicArea: string;
}): SimPlan {
  return {
    id: input.id,
    hostId: input.hostId,
    city: input.city,
    status: 'open',
    isPrivateVenue: Boolean(input.isPrivateVenue),
    publicArea: input.publicArea,
    maxParticipants: input.extraPeople + 1,
    currentParticipants: 1,
    participants: [input.hostId],
    interestedUserIds: new Set(),
    requests: new Map(),
    groupRevokedIds: new Set(),
    groupMessages: [
      { id: `sys-created-${input.id}`, senderId: 'system', text: 'Your plan group is ready!', createdAt: new Date().toISOString(), isSystem: true },
    ],
  };
}

function requestJoin(plan: SimPlan, userId: string): { ok: true } | { ok: false; reason: string } {
  if (userId === plan.hostId) return { ok: false, reason: 'host_cannot_join_own_plan' };
  if (plan.status === 'cancelled') return { ok: false, reason: 'plan_cancelled' };
  const spots = calculatePlanSpots({
    maxParticipants: plan.maxParticipants,
    currentParticipants: plan.currentParticipants,
    pendingRequests: [...plan.requests.values()].filter((s) => s === 'pending').length,
  });
  if (spots.isFull) return { ok: false, reason: 'plan_full' };
  const existing = plan.requests.get(userId);
  if (existing === 'pending' || existing === 'accepted') return { ok: false, reason: 'duplicate_request' };
  plan.requests.set(userId, 'pending');
  return { ok: true };
}

function acceptRequest(plan: SimPlan, userId: string): { ok: true } | { ok: false; reason: string } {
  if (plan.status === 'cancelled') return { ok: false, reason: 'plan_cancelled' };
  if (plan.requests.get(userId) !== 'pending') return { ok: false, reason: 'not_pending' };
  const spots = calculatePlanSpots({
    maxParticipants: plan.maxParticipants,
    currentParticipants: plan.currentParticipants,
    pendingRequests: 0,
  });
  if (!spots.canAcceptOneMore) return { ok: false, reason: 'plan_full' };
  plan.requests.set(userId, 'accepted');
  plan.participants.push(userId);
  plan.currentParticipants += 1;
  plan.groupRevokedIds.delete(userId);
  if (plan.currentParticipants >= plan.maxParticipants) {
    plan.status = 'closed';
  }
  plan.groupMessages.push({
    id: `sys-join-${plan.id}-${userId}`,
    senderId: 'system',
    text: `${userId} has joined the group.`,
    createdAt: new Date().toISOString(),
    isSystem: true,
  });
  return { ok: true };
}

test('Full two-user + three-user Social lifecycle integration', () => {
  // User A creates & publishes a house party in Pune with 2 extra spots (total 3 incl. host)
  const plan = createSimPlan({
    id: 'plan-1',
    hostId: 'user-a',
    city: 'Pune',
    extraPeople: 2,
    isPrivateVenue: true,
    publicArea: 'Koregaon Park',
  });
  const privateAddr = 'Flat 402, Rosewood Towers, Lane 7';

  // User B saves Interested — strictly separate from join request & group!
  plan.interestedUserIds.add('user-b');
  assert.equal(plan.requests.has('user-b'), false);
  assert.equal(plan.participants.includes('user-b'), false);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: plan.participants.includes('user-b') }), false);

  // Private address hidden from User B before acceptance
  const preLoc = getVisiblePlanLocation({
    publicArea: plan.publicArea,
    venueName: plan.publicArea,
    city: plan.city,
    isPrivateVenue: plan.isPrivateVenue,
    privateAddress: privateAddr,
    viewerIsHost: false,
    viewerIsAccepted: false,
  });
  assert.equal(preLoc.canViewPrivateAddress, false);
  assert.equal(preLoc.detailNote.includes('Rosewood'), false);

  // Direct Message between User A & User B produces one canonical conversation without creating a join request
  const dmKey1 = makeDirectPairKey('user-b', 'user-a');
  const dmKey2 = makeDirectPairKey('user-a', 'user-b');
  assert.equal(dmKey1, dmKey2);
  assert.equal(plan.requests.has('user-b'), false);

  // Host cannot join own plan
  assert.deepEqual(requestJoin(plan, 'user-a'), { ok: false, reason: 'host_cannot_join_own_plan' });

  // User B sends join request -> Pending (still NO group access!)
  assert.deepEqual(requestJoin(plan, 'user-b'), { ok: true });
  assert.deepEqual(requestJoin(plan, 'user-b'), { ok: false, reason: 'duplicate_request' });
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: plan.participants.includes('user-b') }), false);

  // User C & User D also request the remaining spots simultaneously
  assert.deepEqual(requestJoin(plan, 'user-c'), { ok: true });
  assert.deepEqual(requestJoin(plan, 'user-d'), { ok: true });

  // User A accepts User B & User C -> fills all 2 extra spots!
  assert.deepEqual(acceptRequest(plan, 'user-b'), { ok: true });
  assert.deepEqual(acceptRequest(plan, 'user-c'), { ok: true });
  assert.equal(plan.status, 'closed');

  // Race condition guard: User D CANNOT overbook the full plan!
  assert.deepEqual(acceptRequest(plan, 'user-d'), { ok: false, reason: 'plan_full' });
  assert.equal(plan.participants.length, 3);

  // User B & User C both share the EXACT same single plan group and can see private address
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: plan.participants.includes('user-b') }), true);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: plan.participants.includes('user-c') }), true);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: plan.participants.includes('user-d') }), false);

  const postLoc = getVisiblePlanLocation({
    publicArea: plan.publicArea,
    venueName: plan.publicArea,
    city: plan.city,
    isPrivateVenue: plan.isPrivateVenue,
    privateAddress: privateAddr,
    viewerIsHost: false,
    viewerIsAccepted: true,
  });
  assert.equal(postLoc.canViewPrivateAddress, true);
  assert.equal(postLoc.detailNote.includes('Rosewood Towers'), true);

  // Host cannot reduce capacity below 2 already-accepted guests
  const badEdit = validateReducedCapacity(1, 2);
  assert.equal(badEdit.ok, false);

  // Revocation: removing User B immediately revokes group access
  plan.groupRevokedIds.add('user-b');
  assert.equal(
    canAccessPlanGroup({ isHost: false, isAcceptedParticipant: true, isRemoved: plan.groupRevokedIds.has('user-b') }),
    false
  );

  // Cancelled plan blocks any new join request
  plan.status = 'cancelled';
  assert.deepEqual(requestJoin(plan, 'user-e'), { ok: false, reason: 'plan_cancelled' });
});

test('Negative tests: past dates, deduping, unread cap, profile privacy & completion', () => {
  const ref = new Date(2026, 11, 25, 12, 0, 0);
  assert.equal(isPlanDateTimeInPast('2026-12-25', '09:00', ref), true);
  assert.equal(isPlanDateTimeInPast('2026-12-26', '19:30', ref), false);

  assert.equal(dedupeMessagesById([{ id: 'x' }, { id: 'x' }, { id: 'y' }]).length, 2);

  const unread = computeInboxUnreadCounts([{ unreadCount: 5 }], [{ unreadCount: 6 }]);
  assert.equal(unread.totalUnread, 11);
  assert.equal(unread.badgeLabel, '9+');

  const shared = computeSharedInterests(['Cafes', 'Music'], ['cafes', 'Travel', 'MUSIC']);
  assert.deepEqual(shared, ['cafes', 'MUSIC']);

  assert.equal(calculateAgeFromDob('2000-01-01', ref), 26);
  assert.equal(calculateAgeFromDob('not-a-date', ref), null);

  const comp = calculateProfileCompletion({
    photoCount: 2,
    hasBio: true,
    interestsCount: 3,
    promptsCount: 1,
    hasCity: true,
    lookingForCount: 1,
    hasLifestyleOrWork: false,
  });
  assert.equal(comp.percent, 95);
  assert.equal(comp.nextSection, 'lifestyle');

  const grouped = groupMessagesWithDateSeparators([
    { id: '1', senderId: 'a', createdAt: '2026-12-25T10:00:00Z' },
    { id: '2', senderId: 'a', createdAt: '2026-12-25T10:01:00Z' },
  ], ref);
  assert.equal(grouped[0].kind, 'date');
  assert.equal(grouped[0].dateLabel, 'Today');
  assert.equal(grouped[1].showSenderHeader, true);
  assert.equal(grouped[2].showSenderHeader, false);
});

test('Branding integrity: app.json and primary wordmarks use OUTSY / outsy without trailing dot', () => {
  const root = path.resolve(import.meta.dirname, '..', '..');
  const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  assert.equal(appJson.expo.name, 'OUTSY');
  assert.equal(appJson.expo.web.name, 'OUTSY');
  assert.equal(appJson.expo.web.shortName, 'OUTSY');

  const brandMarkSrc = fs.readFileSync(path.join(root, 'src/components/BrandMark.tsx'), 'utf8');
  assert.equal(/>\s*outsy\s*</i.test(brandMarkSrc), true, 'BrandMark.tsx must contain outsy wordmark');
  assert.equal(/>\s*outsy\.\s*</i.test(brandMarkSrc), false, 'BrandMark.tsx must not contain outsy.');

  for (const relPath of [
    'app/(tabs)/explore.tsx',
    'app/(auth)/welcome.tsx',
    'app/(auth)/login.tsx',
    'app/(auth)/register.tsx',
    'app/onboarding.tsx',
    'app/date-onboarding.tsx',
    'src/components/AppShell.tsx',
  ]) {
    const src = fs.readFileSync(path.join(root, relPath), 'utf8');
    assert.equal(/>\s*outsee\.\s*</i.test(src), false, `${relPath} must not contain outsee.`);
    assert.equal(/>\s*outsy\.\s*</i.test(src), false, `${relPath} must not contain outsy.`);
    assert.equal(
      />\s*outsy\s*</i.test(src) || /<OutsyBrandLockup\b/.test(src),
      true,
      `${relPath} must contain outsy wordmark or OutsyBrandLockup`
    );
  }

  const inboxSrc = fs.readFileSync(path.join(root, 'app/(tabs)/inbox.tsx'), 'utf8');
  assert.equal(inboxSrc.includes(' OUTSEE'), false);
  assert.equal(inboxSrc.includes(' Outsee'), false);
  assert.equal(inboxSrc.includes('>outsee.<'), false);
  assert.equal(inboxSrc.includes('>outsy.<'), false);

  const profileSrc = fs.readFileSync(path.join(root, 'app/(tabs)/profile.tsx'), 'utf8');
  assert.equal(profileSrc.includes(' Outsee'), false);
  assert.equal(profileSrc.includes('>outsee.<'), false);
  assert.equal(profileSrc.includes('>outsy.<'), false);
});
