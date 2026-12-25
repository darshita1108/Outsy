// Helper converting the current authenticated / preview user into a canonical DateUserProfile
// plus mapping DatePlanRecord <-> PlanSearchRow for seamless reuse of PlanSwipeDeck!

import { calculateAgeFromDob } from './profileCompletion';
import type { DatePlanRecord, DateUserProfile } from './dateCompatibility';
import type { DateSetupState } from '../store/dateStore';
import type { PlanSearchRow } from '../types/database';
import type { DemoPlan } from '../data/demoData';

export function getActiveDateUserProfile(params: {
  authUserId?: string | null;
  profile?: {
    full_name?: string | null;
    birth_year?: number | null;
    city?: string | null;
    avatar_url?: string | null;
    bio?: string | null;
    phone_verified?: boolean;
    identity_verified?: boolean;
  } | null;
  outsee: {
    fullName: string;
    city: string;
    coords: { latitude: number; longitude: number } | null;
    interests: string[];
    customInterests: string[];
    richProfile: {
      bio: string;
      dateOfBirth: string;
      locality: string;
      occupation: string;
      languages: string;
      photos: Array<{ uri: string }>;
    };
  };
  datePrefs: DateSetupState;
}): DateUserProfile {
  const { authUserId, profile, outsee, datePrefs } = params;
  const userId = authUserId ?? 'local-user-me';
  const dobAge = calculateAgeFromDob(outsee.richProfile.dateOfBirth);
  const age =
    dobAge ??
    (profile?.birth_year ? new Date().getFullYear() - profile.birth_year : 26);

  return {
    userId,
    displayName: outsee.fullName || profile?.full_name || 'You',
    age,
    dateOfBirth: outsee.richProfile.dateOfBirth || null,
    genderIdentity: datePrefs.genderIdentity,
    city: outsee.city || profile?.city || 'Pune',
    locality: outsee.richProfile.locality || null,
    coords: outsee.coords ?? null,
    avatarUrl: outsee.richProfile.photos[0]?.uri || profile?.avatar_url || null,
    photos:
      outsee.richProfile.photos.length > 0
        ? outsee.richProfile.photos.map((p) => p.uri)
        : profile?.avatar_url
        ? [profile.avatar_url]
        : [],
    bio: outsee.richProfile.bio || profile?.bio || '',
    interests: Array.from(new Set([...outsee.interests, ...outsee.customInterests])),
    languages: outsee.richProfile.languages
      ? outsee.richProfile.languages.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
    occupation: outsee.richProfile.occupation || null,
    verified: Boolean(profile?.identity_verified || profile?.phone_verified),
    accountActive: true,
    dateModeStatus: datePrefs.dateModeStatus,
    datingIntentions: datePrefs.datingIntentions,
    openToIntentions: datePrefs.openToIntentions,
    interestedIn: datePrefs.interestedIn,
    preferredMinAge: datePrefs.preferredMinAge,
    preferredMaxAge: datePrefs.preferredMaxAge,
    preferredDistanceKm: datePrefs.preferredDistanceKm,
    preferredActivities: datePrefs.preferredActivities,
    idealFirstDate: datePrefs.idealFirstDate,
    prompts: datePrefs.prompts,
    discloseIntention: datePrefs.discloseIntention,
    showAge: datePrefs.showAge,
    showLocation: datePrefs.showLocation,
    optionalOrientationLabel: datePrefs.optionalOrientationLabel || null,
  };
}

/**
 * Adapts a canonical DatePlanRecord into the shared PlanSwipeDeck card shape
 * so Social and Date share ONE smooth GPU-accelerated swipe deck component.
 */
export function toDateSwipeDeckItem(
  plan: DatePlanRecord,
  distanceKm: number | null,
  currentUserId: string
): PlanSearchRow & Partial<DemoPlan> {
  return {
    id: plan.id,
    title: plan.title,
    short_description: plan.shortDescription,
    description: plan.description,
    category_id: plan.categorySlug,
    category_name: plan.categoryName,
    category_slug: plan.categorySlug,
    category_color: '#EEDBD7',
    category_icon: 'heart-outline',
    cover_image_url: plan.coverImageUrl,
    gallery_urls: plan.galleryUrls.length > 0 ? plan.galleryUrls : [plan.coverImageUrl],
    starts_at: plan.startsAt,
    ends_at: null,
    venue_name: plan.venueName,
    city: plan.city,
    area: plan.area,
    address: plan.area,
    latitude: plan.coords?.latitude ?? null,
    longitude: plan.coords?.longitude ?? null,
    distance_km: distanceKm,
    estimated_budget_minor: (plan.budgetMinInr ?? 0) * 100,
    budget_range_label: plan.budgetLabel,
    currency: 'INR',
    max_participants: 2,
    current_participants: plan.acceptedParticipantId ? 2 : 1,
    available_spots: plan.acceptedParticipantId ? 0 : 1,
    status: plan.status === 'active' ? 'open' : plan.status === 'filled' ? 'closed' : 'cancelled',
    host_id: plan.creatorId,
    host_name: plan.creatorName,
    host_avatar_url: plan.creatorAvatarUrl,
    host_age: plan.creatorAge ?? undefined,
    host_identity_verified: plan.creatorVerified,
    host_phone_verified: plan.creatorVerified,
    preferred_group_size: 2,
    min_age: plan.planMinAge,
    max_age: plan.planMaxAge,
    gender_preference: 'any',
    verified_only: plan.verifiedOnly,
    invite_only: false,
    is_user_created: plan.creatorId === currentUserId,
    host_mode: 'date',
    vibe_tags: plan.discloseIntention && plan.intentionOverride ? [plan.intentionOverride] : [],
    participants_preview: [],
  } as unknown as PlanSearchRow & Partial<DemoPlan>;
}
