import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateAgeFromDob,
  calculateProfileCompletion,
  computeSharedInterests,
} from '../../src/lib/profileCompletion.ts';

test('calculateProfileCompletion computes accurate weighted percentage and next section', () => {
  const empty = calculateProfileCompletion({
    photoCount: 0,
    hasBio: false,
    interestsCount: 0,
    promptsCount: 0,
    hasCity: false,
    lookingForCount: 0,
    hasLifestyleOrWork: false,
  });
  assert.equal(empty.percent, 0);
  assert.equal(empty.nextSection, 'photos');

  const partial = calculateProfileCompletion({
    photoCount: 2, // 30
    hasBio: true, // 15
    interestsCount: 4, // 15
    promptsCount: 0, // 0
    hasCity: true, // 10
    lookingForCount: 1, // 10
    hasLifestyleOrWork: false, // 0
  });
  assert.equal(partial.percent, 80);
  assert.equal(partial.nextSection, 'prompts');

  const full = calculateProfileCompletion({
    photoCount: 3,
    hasBio: true,
    interestsCount: 5,
    promptsCount: 2,
    hasCity: true,
    lookingForCount: 3,
    hasLifestyleOrWork: true,
  });
  assert.equal(full.percent, 100);
  assert.equal(full.nextSection, null);
});

test('computeSharedInterests finds case-insensitive deduplicated matches', () => {
  const shared = computeSharedInterests(
    ['Food & Dining', 'Cafes', 'Music'],
    ['cafes', 'Travel', 'MUSIC', 'Cafes']
  );
  assert.deepEqual(shared, ['cafes', 'MUSIC']);
});

test('calculateAgeFromDob computes birthday-aware age and rejects invalid dates', () => {
  const now = new Date(2026, 11, 25); // Dec 25, 2026
  assert.equal(calculateAgeFromDob('1999-12-20', now), 27);
  assert.equal(calculateAgeFromDob('1999-12-28', now), 26);
  assert.equal(calculateAgeFromDob('invalid', now), null);
  assert.equal(calculateAgeFromDob('2000-02-31', now), null);
});
