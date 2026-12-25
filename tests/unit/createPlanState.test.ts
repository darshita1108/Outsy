import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculatePlanSpots,
  getVisiblePlanLocation,
  isPlanDateTimeInPast,
  validateReducedCapacity,
} from '../../src/lib/planMath.ts';

test('excludes host from additional capacity and does not let pending requests consume spots', () => {
  const spots = calculatePlanSpots({
    maxParticipants: 4, // host + 3 additional spots
    currentParticipants: 1, // host only
    pendingRequests: 5, // pending MUST NOT consume spots
  });
  assert.equal(spots.additionalCapacity, 3);
  assert.equal(spots.acceptedGuests, 0);
  assert.equal(spots.spotsRemaining, 3);
  assert.equal(spots.isFull, false);
  assert.equal(spots.canAcceptOneMore, true);
});

test('marks plan full and blocks acceptance once accepted guests fill all additional spots', () => {
  const spots = calculatePlanSpots({
    maxParticipants: 3, // host + 2 spots
    currentParticipants: 3, // host + 2 accepted
    pendingRequests: 2,
  });
  assert.equal(spots.acceptedGuests, 2);
  assert.equal(spots.spotsRemaining, 0);
  assert.equal(spots.isFull, true);
  assert.equal(spots.canAcceptOneMore, false);
});

test('prevents editing capacity below already accepted participants', () => {
  const blocked = validateReducedCapacity(1, 2);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.match(blocked.error, /2 accepted participants/);
  }

  const allowed = validateReducedCapacity(2, 2);
  assert.deepEqual(allowed, { ok: true, maxParticipants: 3 });
});

test('blocks past plan dates/times and allows future ones', () => {
  const refNow = new Date(2026, 11, 25, 14, 0, 0);
  assert.equal(isPlanDateTimeInPast('2026-12-25', '12:00', refNow), true);
  assert.equal(isPlanDateTimeInPast('2026-12-24', '20:00', refNow), true);
  assert.equal(isPlanDateTimeInPast('2026-12-25', '19:30', refNow), false);
  assert.equal(isPlanDateTimeInPast('2026-12-26', '09:00', refNow), false);
});

test('hides exact private residential address from non-accepted viewers and reveals to host or accepted guests', () => {
  const publicView = getVisiblePlanLocation({
    publicArea: 'Koregaon Park',
    venueName: 'Koregaon Park',
    city: 'Pune',
    isPrivateVenue: true,
    privateAddress: 'Flat 402, Rosewood Towers, Lane 7',
    viewerIsHost: false,
    viewerIsAccepted: false,
  });
  assert.equal(publicView.canViewPrivateAddress, false);
  assert.equal(publicView.primaryLocation, 'Koregaon Park, Pune');
  assert.equal(publicView.detailNote.includes('Rosewood'), false);

  const acceptedView = getVisiblePlanLocation({
    publicArea: 'Koregaon Park',
    venueName: 'Koregaon Park',
    city: 'Pune',
    isPrivateVenue: true,
    privateAddress: 'Flat 402, Rosewood Towers, Lane 7',
    viewerIsHost: false,
    viewerIsAccepted: true,
  });
  assert.equal(acceptedView.canViewPrivateAddress, true);
  assert.equal(acceptedView.detailNote.includes('Rosewood Towers'), true);

  const hostView = getVisiblePlanLocation({
    publicArea: 'Koregaon Park',
    venueName: 'Koregaon Park',
    city: 'Pune',
    isPrivateVenue: true,
    privateAddress: 'Flat 402, Rosewood Towers, Lane 7',
    viewerIsHost: true,
    viewerIsAccepted: false,
  });
  assert.equal(hostView.canViewPrivateAddress, true);
  assert.equal(hostView.detailNote.includes('Rosewood Towers'), true);
});
