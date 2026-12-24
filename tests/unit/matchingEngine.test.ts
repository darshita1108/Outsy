import test from 'node:test';
import assert from 'node:assert/strict';
import {
  explainInterestedCandidate,
  scorePlanMatch,
  suggestBalancedGroup,
} from '../../src/lib/matchingEngine.ts';

test('scorePlanMatch ranks closer matching plans higher with explainable reasons', () => {
  const user = {
    favorite_category_ids: ['cat-movies'],
    interests: ['Movies', 'Cafes'],
    budget_min_minor: 30000,
    budget_max_minor: 100000,
    preferred_group_size: 'small_group',
    social_preferences: ['Introvert-friendly'],
    professional_category: 'designer',
    allow_profession_in_discovery: true,
  };

  const great = scorePlanMatch(user, {
    id: 'p1',
    category_id: 'cat-movies',
    estimated_budget_minor: 60000,
    preferred_group_size: 'small_group',
    distance_km: 3.2,
    host_verified: true,
    preferred_professions: ['designer'],
    preferred_social_styles: ['Introvert-friendly'],
  });

  const weak = scorePlanMatch(user, {
    id: 'p2',
    category_id: 'cat-cricket',
    estimated_budget_minor: 250000,
    preferred_group_size: 'individual',
    distance_km: 28,
    host_verified: false,
  });

  assert.ok(great.rankScore > weak.rankScore);
  assert.ok(great.reasons.some((r) => r.includes('activity you like')));
  assert.ok(great.reasons.some((r) => r.includes('3.2 km')));
  assert.ok(great.reasons.some((r) => r.includes('Fits your budget')));
  assert.ok(great.reasons.some((r) => r.includes('community preference')));
});

test('profession matching is strictly ignored when user did not opt in', () => {
  const res = scorePlanMatch(
    {
      favorite_category_ids: [],
      interests: [],
      budget_min_minor: null,
      budget_max_minor: null,
      preferred_group_size: 'both',
      social_preferences: [],
      professional_category: 'engineer',
      allow_profession_in_discovery: false,
    },
    {
      id: 'p1',
      category_id: 'c1',
      estimated_budget_minor: 0,
      preferred_group_size: 'both',
      distance_km: null,
      host_verified: false,
      preferred_professions: ['engineer'],
    }
  );
  assert.equal(res.reasons.some((r) => r.includes('community')), false);
});

test('suggestBalancedGroup respects capacity and ranks shared interests + trust', () => {
  const candidates = [
    {
      user_id: 'u1',
      interests: ['Badminton'],
      distance_from_venue_km: 15,
      preferred_group_size: 'small_group',
      social_preferences: [],
      professional_category: null,
      new_to_city: false,
      phone_verified: false,
      identity_verified: false,
      confirmed_attended: 0,
      no_shows: 1,
    },
    {
      user_id: 'u2',
      interests: ['Movies', 'Cafes'],
      distance_from_venue_km: 2.5,
      preferred_group_size: 'small_group',
      social_preferences: [],
      professional_category: 'engineer',
      new_to_city: true,
      phone_verified: true,
      identity_verified: true,
      confirmed_attended: 4,
      no_shows: 0,
    },
    {
      user_id: 'u3',
      interests: ['Movies'],
      distance_from_venue_km: 4.0,
      preferred_group_size: 'both',
      social_preferences: [],
      professional_category: null,
      new_to_city: false,
      phone_verified: true,
      identity_verified: false,
      confirmed_attended: 2,
      no_shows: 0,
    },
  ];

  const picked = suggestBalancedGroup(
    candidates,
    { hostInterests: ['Movies', 'Cafes'], preferredGroupSize: 'small_group', preferNewToCity: true },
    2
  );
  assert.equal(picked.length, 2);
  assert.deepEqual(picked, ['u2', 'u3']);

  const fit = explainInterestedCandidate(candidates[1], {
    hostInterests: ['Movies', 'Cafes'],
    preferredGroupSize: 'small_group',
    preferNewToCity: true,
  });
  assert.ok(fit.reasons.some((r) => r.includes('Lives nearby')));
  assert.ok(fit.reasons.some((r) => r.includes('attended outing')));
});
