// ============================================================================
// OUTSY Transparent Group Fit Indicator
// NOT a dating compatibility score! Strictly lists explainable, factual
// overlap across real user preferences (interests, activities, budget, size, city).
// ============================================================================

import type { GroupSizePref } from '../types/database';

export interface GroupFitInput {
  interests: string[];
  favoriteCategoryIds: string[];
  budgetMinMinor: number | null;
  budgetMaxMinor: number | null;
  preferredGroupSize: GroupSizePref;
  city: string | null;
}

export interface GroupFitResult {
  level: 'strong' | 'good' | 'light' | 'minimal';
  matchedFactors: string[];
  sharedInterests: string[];
  sharedCategoryCount: number;
  budgetOverlaps: boolean;
  groupSizeMatches: boolean;
  sameCity: boolean;
}

export function calculateGroupFit(me: GroupFitInput, other: GroupFitInput): GroupFitResult {
  const myInterestSet = new Set(me.interests.map((i) => i.trim().toLowerCase()).filter(Boolean));
  const sharedInterests = other.interests
    .filter((i) => myInterestSet.has(i.trim().toLowerCase()))
    .slice(0, 6);

  const myCatSet = new Set(me.favoriteCategoryIds);
  const sharedCategoryCount = other.favoriteCategoryIds.filter((c) => myCatSet.has(c)).length;

  const budgetOverlaps =
    me.budgetMinMinor !== null &&
    me.budgetMaxMinor !== null &&
    other.budgetMinMinor !== null &&
    other.budgetMaxMinor !== null &&
    me.budgetMinMinor <= other.budgetMaxMinor &&
    other.budgetMinMinor <= me.budgetMaxMinor;

  const groupSizeMatches =
    me.preferredGroupSize === 'both' ||
    other.preferredGroupSize === 'both' ||
    me.preferredGroupSize === other.preferredGroupSize;

  const sameCity =
    Boolean(me.city && other.city) &&
    me.city!.trim().toLowerCase() === other.city!.trim().toLowerCase();

  const matchedFactors: string[] = [];
  if (sharedInterests.length > 0) {
    matchedFactors.push(
      `${sharedInterests.length} shared interest${sharedInterests.length === 1 ? '' : 's'}`
    );
  }
  if (sharedCategoryCount > 0) {
    matchedFactors.push(
      `${sharedCategoryCount} shared activit${sharedCategoryCount === 1 ? 'y' : 'ies'}`
    );
  }
  if (budgetOverlaps) matchedFactors.push('Similar budget range');
  if (groupSizeMatches) matchedFactors.push('Matching group size style');
  if (sameCity) matchedFactors.push('Same city');

  let score = 0;
  if (sharedInterests.length > 0) score += Math.min(2, sharedInterests.length);
  if (sharedCategoryCount > 0) score += Math.min(2, sharedCategoryCount);
  if (budgetOverlaps) score += 1;
  if (groupSizeMatches) score += 1;
  if (sameCity) score += 1;

  const level: GroupFitResult['level'] =
    score >= 5 ? 'strong' : score >= 3 ? 'good' : score >= 1 ? 'light' : 'minimal';

  return {
    level,
    matchedFactors,
    sharedInterests,
    sharedCategoryCount,
    budgetOverlaps,
    groupSizeMatches,
    sameCity,
  };
}
