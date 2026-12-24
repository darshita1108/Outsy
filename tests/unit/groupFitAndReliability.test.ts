import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateGroupFit } from '../../src/lib/groupFit.ts';
import { calculateReliabilitySummary } from '../../src/lib/reliability.ts';

test('calculateGroupFit produces explainable factual factors', () => {
  const fit = calculateGroupFit(
    {
      interests: ['Coffee', 'Badminton', 'Board Games'],
      favoriteCategoryIds: ['cat-1', 'cat-2'],
      budgetMinMinor: 30000,
      budgetMaxMinor: 100000,
      preferredGroupSize: 'small_group',
      city: 'Bengaluru',
    },
    {
      interests: ['coffee', 'Trekking', 'board games'],
      favoriteCategoryIds: ['cat-2', 'cat-3'],
      budgetMinMinor: 80000,
      budgetMaxMinor: 150000,
      preferredGroupSize: 'both',
      city: 'bengaluru',
    }
  );

  assert.equal(fit.level, 'strong');
  assert.equal(fit.sharedInterests.length, 2);
  assert.equal(fit.sharedCategoryCount, 1);
  assert.equal(fit.budgetOverlaps, true);
  assert.equal(fit.groupSizeMatches, true);
  assert.equal(fit.sameCity, true);
  assert.ok(fit.matchedFactors.some((f) => f.includes('2 shared interests')));
  assert.ok(fit.matchedFactors.some((f) => f.includes('Similar budget')));
});

test('calculateGroupFit returns minimal when nothing overlaps', () => {
  const fit = calculateGroupFit(
    {
      interests: ['Cricket'],
      favoriteCategoryIds: ['c1'],
      budgetMinMinor: 10000,
      budgetMaxMinor: 30000,
      preferredGroupSize: 'individual',
      city: 'Mumbai',
    },
    {
      interests: ['Pottery'],
      favoriteCategoryIds: ['c2'],
      budgetMinMinor: 100000,
      budgetMaxMinor: 200000,
      preferredGroupSize: 'small_group',
      city: 'Delhi',
    }
  );
  assert.equal(fit.level, 'minimal');
  assert.equal(fit.matchedFactors.length, 0);
});

test('calculateReliabilitySummary counts real records without arbitrary scores', () => {
  const summary = calculateReliabilitySummary(
    [
      { status: 'confirmed_attended' },
      { status: 'confirmed_attended' },
      { status: 'confirmed_attended' },
      { status: 'user_cancelled' },
      { status: 'no_show' },
    ],
    [
      { rating: 5, is_hidden: false },
      { rating: 4, is_hidden: false },
      { rating: 1, is_hidden: true }, // moderated hidden review excluded
    ]
  );

  assert.equal(summary.confirmedAttended, 3);
  assert.equal(summary.userCancelled, 1);
  assert.equal(summary.noShows, 1);
  assert.equal(summary.attendanceRateLabel, '3 of 4 attended');
  assert.equal(summary.reviewCount, 2);
  assert.equal(summary.averageRating, 4.5);
});
