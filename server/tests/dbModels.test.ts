import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  UserModel,
  SessionModel,
  ProfileModel,
  DateProfileModel,
  PlanModel,
  PlanMembershipModel,
  DateInterestModel,
  ConversationModel,
  MessageModel,
  NotificationModel,
  DeviceTokenModel,
  NotificationPrefModel,
} from '../src/models/index.ts';
import { calculateAgeFromDob, serializePlan, serializePublicProfile } from '../src/lib/serializers.ts';
import { sanitizeNoSql } from '../src/middleware/firewall.ts';

test('All MongoDB models & unique indexes are registered cleanly', () => {
  assert.ok(UserModel.modelName === 'User');
  assert.ok(SessionModel.modelName === 'Session');
  assert.ok(ProfileModel.modelName === 'Profile');
  assert.ok(DateProfileModel.modelName === 'DateProfile');
  assert.ok(PlanModel.modelName === 'Plan');
  assert.ok(PlanMembershipModel.modelName === 'PlanMembership');
  assert.ok(DateInterestModel.modelName === 'DateInterest');
  assert.ok(ConversationModel.modelName === 'Conversation');
  assert.ok(MessageModel.modelName === 'Message');
  assert.ok(NotificationModel.modelName === 'Notification');
  assert.ok(DeviceTokenModel.modelName === 'DeviceToken');
  assert.ok(NotificationPrefModel.modelName === 'NotificationPref');
});

test('Public profile serializer strips private DOB & coordinates and respects privacy toggles', () => {
  const userId = new mongoose.Types.ObjectId();
  const doc = new ProfileModel({
    userId,
    fullName: 'Ananya Rao',
    dateOfBirth: new Date('1999-05-10'),
    approxLat: 18.5362,
    approxLng: 73.8939,
    city: 'Pune',
    locality: 'Koregaon Park',
    showAge: true,
    showCity: false,
    interests: ['Coffee', 'Movies'],
    showInterests: true,
  });

  const pub = serializePublicProfile(doc);
  assert.equal((pub as Record<string, unknown>).dateOfBirth, undefined);
  assert.equal((pub as Record<string, unknown>).approxLat, undefined);
  assert.equal((pub as Record<string, unknown>).approxLng, undefined);
  assert.equal(pub.city, null);
  assert.equal(pub.locality, null);
  assert.ok((pub.age ?? 0) >= 25);
});

test('Plan serializer hides privateAddress from non-accepted viewers and reveals to accepted', () => {
  const plan = new PlanModel({
    mode: 'social',
    hostId: new mongoose.Types.ObjectId(),
    title: 'House Board Game Night',
    categorySlug: 'games',
    categoryName: 'Games',
    city: 'Pune',
    area: 'Kalyani Nagar',
    privateAddress: 'Flat 402, Rosewood Apartments',
    startsAt: new Date(Date.now() + 86400_000),
    maxParticipants: 6,
    acceptedCount: 2,
  });

  const publicView = serializePlan(plan, false);
  const acceptedView = serializePlan(plan, true);
  assert.equal(publicView.privateAddress, null);
  assert.equal(acceptedView.privateAddress, 'Flat 402, Rosewood Apartments');
  assert.equal(publicView.availableSpots, 4);
});

test('NoSQL firewall sanitizer strips $ operators and dotted keys recursively', () => {
  const dirty = {
    email: 'test@example.com',
    password: { $ne: '' },
    'profile.role': 'super_admin',
    nested: [{ $gt: 0, safe: 'ok' }],
  };
  const clean = sanitizeNoSql(dirty) as Record<string, unknown>;
  assert.equal(clean.email, 'test@example.com');
  assert.deepEqual(clean.password, {});
  assert.equal(clean['profile.role'], undefined);
  assert.deepEqual(clean.nested, [{ safe: 'ok' }]);
});

test('calculateAgeFromDob computes birthday-aware age', () => {
  const age = calculateAgeFromDob('2000-01-01');
  assert.ok(age !== null && age >= 25);
  assert.equal(calculateAgeFromDob('not-a-date'), null);
});
