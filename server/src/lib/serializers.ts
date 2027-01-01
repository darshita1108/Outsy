import type { ProfileDoc, PlanDoc } from '../models';

export function calculateAgeFromDob(dob: Date | string | null | undefined): number | null {
  if (!dob) return null;
  const d = dob instanceof Date ? dob : new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const mDiff = now.getUTCMonth() - d.getUTCMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getUTCDate() < d.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

/**
 * Public Profile Serializer:
 * Strictly strips `dateOfBirth`, `approxLat`, `approxLng`, and private account flags.
 */
export function serializePublicProfile(profile: ProfileDoc & { _id?: unknown }) {
  return {
    userId: String(profile.userId),
    fullName: profile.fullName,
    age: profile.showAge ? (profile.age ?? calculateAgeFromDob(profile.dateOfBirth)) : null,
    gender: profile.gender,
    city: profile.showCity ? profile.city : null,
    locality: profile.showCity ? profile.locality : null,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    photos: profile.photos ?? [],
    interests: profile.showInterests ? (profile.interests ?? []) : [],
    languages: profile.languages ?? ['English'],
    occupation: profile.showLifestyle ? profile.occupation : null,
    prompts: profile.prompts ?? [],
    verified: Boolean(profile.verified),
    reliabilityRating: Number((profile as any).reliabilityRating ?? 5),
    ratingCount: Number((profile as any).ratingCount ?? 0),
    lastMinuteCancelCount: Number((profile as any).lastMinuteCancelCount ?? 0),
    completedPlansCount: Number((profile as any).completedPlansCount ?? 0),
    allowDirectMessages: Boolean(profile.allowDirectMessages),
  };
}

/**
 * Plan Serializer:
 * Hides `privateAddress` from everyone except the host or an accepted participant.
 */
export function serializePlan(
  plan: PlanDoc & { _id?: unknown },
  canSeePrivateAddress: boolean
) {
  return {
    id: String(plan._id ?? ''),
    mode: plan.mode,
    hostId: String(plan.hostId),
    title: plan.title,
    description: plan.description,
    categorySlug: plan.categorySlug,
    categoryName: plan.categoryName,
    city: plan.city,
    area: plan.area,
    venueName: plan.venueName,
    privateAddress: canSeePrivateAddress ? plan.privateAddress : null,
    startsAt: plan.startsAt,
    endsAt: plan.endsAt,
    maxParticipants: plan.maxParticipants,
    acceptedCount: plan.acceptedCount,
    availableSpots: Math.max(0, plan.maxParticipants - plan.acceptedCount),
    status: plan.status,
    budgetLabel: plan.budgetLabel,
    estimatedBudgetMinor: plan.estimatedBudgetMinor,
    currency: plan.currency,
    coverImageUrl: plan.coverImageUrl,
    galleryUrls: plan.galleryUrls ?? [],
    vibe: plan.vibe,
    planMinAge: plan.planMinAge,
    planMaxAge: plan.planMaxAge,
  };
}
