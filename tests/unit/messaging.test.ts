import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canAccessPlanGroup,
  computeInboxUnreadCounts,
  dedupeMessagesById,
  groupMessagesWithDateSeparators,
  makeDirectPairKey,
} from '../../src/lib/messaging.ts';

test('makeDirectPairKey returns identical canonical key regardless of initiator', () => {
  const ab = makeDirectPairKey('user-alpha', 'user-beta');
  const ba = makeDirectPairKey('user-beta', 'user-alpha');
  assert.equal(ab, ba);
  assert.equal(ab, 'user-alpha::user-beta');
});

test('canAccessPlanGroup enforces strict membership rules', () => {
  assert.equal(canAccessPlanGroup({ isHost: true, isAcceptedParticipant: false }), true);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: true }), true);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: false }), false);
  assert.equal(canAccessPlanGroup({ isHost: false, isAcceptedParticipant: true, isRemoved: true }), false);
});

test('computeInboxUnreadCounts keeps DM and Plan Group counts separate and caps badge at 9+', () => {
  const low = computeInboxUnreadCounts(
    [{ unreadCount: 2 }, { unreadCount: 1, archived: true }],
    [{ unreadCount: 3 }]
  );
  assert.equal(low.directUnread, 2);
  assert.equal(low.groupUnread, 3);
  assert.equal(low.totalUnread, 5);
  assert.equal(low.badgeLabel, '5');

  const high = computeInboxUnreadCounts(
    [{ unreadCount: 6 }],
    [{ unreadCount: 7 }]
  );
  assert.equal(high.totalUnread, 13);
  assert.equal(high.badgeLabel, '9+');
});

test('dedupeMessagesById removes duplicate retries cleanly', () => {
  const res = dedupeMessagesById([
    { id: 'm1', text: 'hi' },
    { id: 'm1', text: 'hi' },
    { id: 'm2', text: 'hello' },
  ]);
  assert.equal(res.length, 2);
  assert.deepEqual(
    res.map((m) => m.id),
    ['m1', 'm2']
  );
});

test('groupMessagesWithDateSeparators inserts date separators and groups consecutive sender messages', () => {
  const now = new Date('2026-12-25T12:00:00Z');
  const timeline = groupMessagesWithDateSeparators(
    [
      { id: '1', senderId: 'u1', createdAt: '2026-12-24T10:00:00Z' },
      { id: '2', senderId: 'u2', createdAt: '2026-12-25T09:00:00Z' },
      { id: '3', senderId: 'u2', createdAt: '2026-12-25T09:02:00Z' },
      { id: '4', senderId: 'system', createdAt: '2026-12-25T09:10:00Z', isSystem: true },
    ],
    now
  );

  const dates = timeline.filter((e) => e.kind === 'date').map((e) => e.dateLabel);
  assert.deepEqual(dates, ['Yesterday', 'Today']);

  const m2 = timeline.find((e) => e.key === '2');
  const m3 = timeline.find((e) => e.key === '3');
  assert.equal(m2?.showSenderHeader, true);
  assert.equal(m3?.showSenderHeader, false);
  assert.equal(m3?.isLastInGroup, true);
});
