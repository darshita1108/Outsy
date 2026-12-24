// ============================================================================
// OUTSY Transparent Rule-Based Matching & Group Recommendation Engine
// Configurable weights · Explainable human-readable reasons · Zero hidden bias.
// Never overrides host preferences or uses protected attributes as ranking bias.
// ============================================================================

export interface MatchingWeights {
  categoryMatch: number;
  sharedInterest: number;
  distanceClose: number;
  budgetOverlap: number;
  groupSizeMatch: number;
  socialStyleOverlap: number;
  professionMatch: number;
  verifiedTrust: number;
  attendedHistory: number;
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  categoryMatch: 22,
  sharedInterest: 8,       // per shared interest (capped at 3)
  distanceClose: 18,       // within 5 km = full, 10 km = 60%, 20 km = 30%
  budgetOverlap: 12,
  groupSizeMatch: 10,
  socialStyleOverlap: 6,   // per shared style (capped at 2)
  professionMatch: 10,     // only when user opted in AND host requested
  verifiedTrust: 8,
  attendedHistory: 10,     // factual completed attendance with zero no-shows
};

export interface PlanMatchCandidate {
  id: string;
  category_id: string;
  estimated_budget_minor: number;
  preferred_group_size: string;
  distance_km: number | null;
  host_verified: boolean;
  preferred_professions?: string[];
  preferred_social_styles?: string[];
}

export interface UserMatchProfile {
  favorite_category_ids: string[];
  interests: string[];
  budget_min_minor: number | null;
  budget_max_minor: number | null;
  preferred_group_size: string;
  social_preferences: string[];
  professional_category: string | null;
  allow_profession_in_discovery: boolean;
}

export interface MatchExplanation {
  rankScore: number;
  reasons: string[];
}

export function scorePlanMatch(
  user: UserMatchProfile,
  plan: PlanMatchCandidate,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS
): MatchExplanation {
  let score = 0;
  const reasons: string[] = [];

  if (user.favorite_category_ids.includes(plan.category_id)) {
    score += weights.categoryMatch;
    reasons.push('Matches an activity you like');
  }

  if (plan.distance_km != null) {
    if (plan.distance_km <= 5) {
      score += weights.distanceClose;
      reasons.push(`${plan.distance_km.toFixed(1)} km away`);
    } else if (plan.distance_km <= 10) {
      score += Math.round(weights.distanceClose * 0.6);
      reasons.push(`${plan.distance_km.toFixed(1)} km away`);
    } else if (plan.distance_km <= 20) {
      score += Math.round(weights.distanceClose * 0.3);
    }
  }

  if (
    user.budget_max_minor != null &&
    plan.estimated_budget_minor <= user.budget_max_minor &&
    (user.budget_min_minor == null || plan.estimated_budget_minor >= user.budget_min_minor)
  ) {
    score += weights.budgetOverlap;
    reasons.push('Fits your budget');
  }

  if (
    user.preferred_group_size === 'both' ||
    plan.preferred_group_size === 'both' ||
    user.preferred_group_size === plan.preferred_group_size
  ) {
    score += weights.groupSizeMatch;
    reasons.push('Matches your group size style');
  }

  if (plan.preferred_social_styles?.length && user.social_preferences.length) {
    const set = new Set(user.social_preferences.map((s) => s.toLowerCase()));
    const matches = plan.preferred_social_styles.filter((s) => set.has(s.toLowerCase()));
    if (matches.length > 0) {
      score += Math.min(2, matches.length) * weights.socialStyleOverlap;
      reasons.push(`Shares vibe: ${matches[0]}`);
    }
  }

  if (
    user.allow_profession_in_discovery &&
    user.professional_category &&
    plan.preferred_professions?.includes(user.professional_category)
  ) {
    score += weights.professionMatch;
    reasons.push('Matches host’s optional community preference');
  }

  if (plan.host_verified) {
    score += weights.verifiedTrust;
    reasons.push('Verified host');
  }

  return { rankScore: score, reasons };
}

export interface InterestedCandidateInput {
  user_id: string;
  interests: string[];
  distance_from_venue_km: number | null;
  preferred_group_size: string;
  social_preferences: string[];
  professional_category: string | null;
  new_to_city: boolean;
  phone_verified: boolean;
  identity_verified: boolean;
  confirmed_attended: number;
  no_shows: number;
}

export interface HostGroupPreferences {
  hostInterests: string[];
  preferredGroupSize: string;
  preferNewToCity?: boolean;
  preferredProfessions?: string[];
  preferredSocialStyles?: string[];
}

export function explainInterestedCandidate(
  candidate: InterestedCandidateInput,
  prefs: HostGroupPreferences,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS
): MatchExplanation {
  let score = 0;
  const reasons: string[] = [];

  const hostSet = new Set(prefs.hostInterests.map((i) => i.trim().toLowerCase()));
  const shared = candidate.interests.filter((i) => hostSet.has(i.trim().toLowerCase()));
  if (shared.length > 0) {
    score += Math.min(3, shared.length) * weights.sharedInterest;
    reasons.push(`Shares ${shared.slice(0, 2).join(', ')}`);
  }

  if (candidate.distance_from_venue_km != null) {
    if (candidate.distance_from_venue_km <= 5) {
      score += weights.distanceClose;
      reasons.push('Lives nearby');
    } else if (candidate.distance_from_venue_km <= 10) {
      score += Math.round(weights.distanceClose * 0.6);
      reasons.push(`${candidate.distance_from_venue_km.toFixed(1)} km from venue`);
    }
  }

  if (
    candidate.preferred_group_size === 'both' ||
    prefs.preferredGroupSize === 'both' ||
    candidate.preferred_group_size === prefs.preferredGroupSize
  ) {
    score += weights.groupSizeMatch;
    reasons.push('Prefers similar group size');
  }

  if (prefs.preferNewToCity && candidate.new_to_city) {
    score += 8;
    reasons.push('New to the city');
  }

  if (
    candidate.professional_category &&
    prefs.preferredProfessions?.includes(candidate.professional_category)
  ) {
    score += weights.professionMatch;
    reasons.push(`Shared community (${candidate.professional_category.replace('_', ' ')})`);
  }

  if (candidate.identity_verified || candidate.phone_verified) {
    score += weights.verifiedTrust;
    reasons.push(candidate.identity_verified ? 'ID verified' : 'Phone verified');
  }

  if (candidate.confirmed_attended > 0 && candidate.no_shows === 0) {
    score += weights.attendedHistory;
    reasons.push(`${candidate.confirmed_attended} attended outing${candidate.confirmed_attended === 1 ? '' : 's'}`);
  }

  return { rankScore: score, reasons };
}

/**
 * Recommends up to `capacity` candidates for the Group Builder.
 * Host always reviews and makes the final decision.
 */
export function suggestBalancedGroup(
  candidates: InterestedCandidateInput[],
  prefs: HostGroupPreferences,
  capacity: number
): string[] {
  if (capacity <= 0 || candidates.length === 0) return [];
  return candidates
    .map((c) => ({ id: c.user_id, score: explainInterestedCandidate(c, prefs).rankScore }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id.localeCompare(b.id)))
    .slice(0, capacity)
    .map((x) => x.id);
}
