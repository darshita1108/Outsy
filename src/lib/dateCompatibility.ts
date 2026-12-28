// OUTSY Date Mode — Pure Compatibility Engine, Types & 1-to-1 Lifecycle State Machine.
// Zero UI / network dependencies so both backend parity and unit tests share one source of truth.

export type DatingIntention =
  | 'serious'
  | 'long_term'
  | 'casual'
  | 'exploring'
  | 'open'
  | 'not_sure';

export type GenderIdentity = 'man' | 'woman' | 'non_binary' | 'prefer_not_to_say';
export type AttractionOption = 'man' | 'woman' | 'non_binary' | 'everyone';
export type DateModeStatus = 'active' | 'paused';

export type DateInterestStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'withdrawn'
  | 'confirmation_pending'
  | 'confirmed'
  | 'expired'
  | 'cancelled';

export type DateConfirmationStatus =
  | 'pending'
  | 'confirmed'
  | 'reconfirmation_required'
  | 'cancelled';

export type DatePlanStatus = 'active' | 'filled' | 'cancelled' | 'completed' | 'expired';

export type DateVibe =
  | 'chill'
  | 'fun'
  | 'romantic'
  | 'adventure'
  | 'deep'
  | 'casual';

export const DATE_VIBE_OPTIONS: Array<{ key: DateVibe; label: string; emoji: string }> = [
  { key: 'chill', label: 'Chill & Cozy', emoji: '☁️' },
  { key: 'fun', label: 'Fun & Playful', emoji: '🎉' },
  { key: 'romantic', label: 'Romantic', emoji: '🌹' },
  { key: 'adventure', label: 'Adventure & Explore', emoji: '🏕️' },
  { key: 'deep', label: 'Deep Conversations', emoji: '💬' },
  { key: 'casual', label: 'Casual & Easygoing', emoji: '✨' },
];

export const DATE_PERSONALITY_PROMPTS: Array<{
  question: string;
  presets: string[];
}> = [
  {
    question: 'My perfect Sunday looks like...',
    presets: ['Cafe hopping', 'Sleeping in', 'Exploring new places', 'Movie marathon', 'Trying new food'],
  },
  {
    question: 'The way to impress me is...',
    presets: ['Good humour', 'Thoughtful gestures', 'Great conversations', 'Good food', 'Spontaneous plans'],
  },
  {
    question: 'My ideal first date is...',
    presets: ['Coffee and conversations', 'Dinner at a nice place', 'A fun activity', 'Exploring a new place', 'A sunset walk'],
  },
  {
    question: 'My conversation style is...',
    presets: ['Deep conversations', 'Silly and funny', 'A little bit of everything', 'Quiet initially, comfortable later'],
  },
  {
    question: 'A green flag I appreciate...',
    presets: ['Consistency', 'Kindness', 'Good communication', 'Sense of humour', 'Emotional maturity'],
  },
];

export const DATE_PRESET_INTROS: string[] = [
  'Coffee, good conversations and no awkward silences',
  "Let's try somewhere new together",
  'Good food and better conversations',
  'Looking for someone to explore the city with',
  'A little adventure sounds nice',
  "Let's keep it simple and spontaneous",
];

export const DATE_ICEBREAKERS: string[] = [
  'Coffee or dessert first?',
  'What movie would you pick?',
  'Sunset or dinner?',
  "What's your go-to comfort food?",
  "Let's pick a place together",
  'Your ideal weekend plan?',
  'This plan sounds fun!',
];

export const KIND_CLOSURE_MESSAGES: Array<{ key: string; label: string; text: string }> = [
  {
    key: 'no_spark',
    label: 'Kind & honest',
    text: "I had a really nice time with you, though I don't feel a romantic spark. Wishing you the very best!",
  },
  {
    key: 'friends',
    label: 'Better as friends',
    text: "Thank you for meeting up! I think we'd be better as friends — hope you have a great week ahead.",
  },
  {
    key: 'different_pace',
    label: 'Different timing',
    text: "Loved getting to know you, just looking for something a little different right now. Take care!",
  },
  {
    key: 'pause',
    label: 'Gentle pause',
    text: "Thanks for the lovely plan — I'm going to pause things on my end. Wishing you well!",
  },
];

export type DateCheckInOutcome =
  | 'met'
  | 'rescheduled'
  | 'could_not_make_it'
  | 'no_show'
  | 'prefer_not_to_say';

export const DATE_CHECKIN_OPTIONS: Array<{ key: DateCheckInOutcome; label: string }> = [
  { key: 'met', label: 'We met!' },
  { key: 'rescheduled', label: 'We rescheduled' },
  { key: 'could_not_make_it', label: "We couldn't make it" },
  { key: 'no_show', label: "The other person didn't show" },
  { key: 'prefer_not_to_say', label: 'I prefer not to say' },
];

export interface DatePrivateFeedback {
  wouldMeetAgain?: 'yes' | 'maybe' | 'no';
  experience?: 'great' | 'good' | 'okay';
  showedUp?: 'yes' | 'no';
}

export interface DateCheckInRecord {
  planId: string;
  responses: Record<string, DateCheckInOutcome>; // keyed by userId (private!)
  feedback: Record<string, DatePrivateFeedback>; // keyed by userId (never public!)
  resolvedStatus: 'pending' | 'completed' | 'rescheduled' | 'not_met' | 'unresolved';
  updatedAt: string;
}

export interface DatePlanCategoryDef {
  slug: string;
  name: string;
  icon: string;
  suggestedTitle: string;
  defaultBudget: string;
}

export const DATE_PLAN_CATEGORIES: DatePlanCategoryDef[] = [
  { slug: 'movie-date', name: 'Movie Date', icon: 'film-outline', suggestedTitle: 'Movie date this weekend?', defaultBudget: '₹500–₹1,000' },
  { slug: 'coffee-date', name: 'Coffee Date', icon: 'cafe-outline', suggestedTitle: 'Coffee and conversation?', defaultBudget: 'Under ₹500' },
  { slug: 'dinner-date', name: 'Dinner Date', icon: 'restaurant-outline', suggestedTitle: 'Anyone up for a dinner date?', defaultBudget: '₹1,000–₹2,000' },
  { slug: 'cafe-hopping', name: 'Cafe Hopping', icon: 'storefront-outline', suggestedTitle: 'Cafe hopping around town', defaultBudget: '₹500–₹1,000' },
  { slug: 'walk-date', name: 'Walk Date', icon: 'walk-outline', suggestedTitle: 'Evening walk & sunset date', defaultBudget: 'Free' },
  { slug: 'adventure-date', name: 'Activity Date', icon: 'compass-outline', suggestedTitle: 'Try a fun activity together', defaultBudget: '₹500–₹1,000' },
  { slug: 'sports-date', name: 'Sports Date', icon: 'tennisball-outline', suggestedTitle: 'Casual match & chai after', defaultBudget: 'Under ₹500' },
  { slug: 'concert-date', name: 'Concert / Music', icon: 'musical-notes-outline', suggestedTitle: 'Live music evening together', defaultBudget: '₹1,000–₹2,000' },
  { slug: 'gallery-date', name: 'Art / Gallery', icon: 'color-palette-outline', suggestedTitle: 'Gallery stroll & coffee', defaultBudget: 'Under ₹500' },
  { slug: 'explore-date', name: 'Explore Together', icon: 'map-outline', suggestedTitle: 'Explore a new spot together', defaultBudget: 'Flexible' },
  { slug: 'other-date', name: 'Other', icon: 'sparkles-outline', suggestedTitle: 'A thoughtful date plan', defaultBudget: 'Flexible' },
];

export const DATING_INTENTION_LABELS: Record<DatingIntention, string> = {
  serious: 'Serious relationship',
  long_term: 'Long-term relationship',
  casual: 'Casual dating',
  exploring: 'Meeting people & exploring',
  open: 'Open to seeing where things go',
  not_sure: 'Not sure yet',
};

export const GENDER_IDENTITY_LABELS: Record<GenderIdentity, string> = {
  man: 'Man',
  woman: 'Woman',
  non_binary: 'Non-binary',
  prefer_not_to_say: 'Prefer not to say',
};

export const ATTRACTION_LABELS: Record<AttractionOption, string> = {
  man: 'Men',
  woman: 'Women',
  non_binary: 'Non-binary people',
  everyone: 'Everyone',
};

export const DATE_BUDGET_OPTIONS = [
  'Free',
  'Under ₹500',
  '₹500–₹1,000',
  '₹1,000–₹2,000',
  '₹2,000+',
  'Flexible',
] as const;

export const DATE_DISTANCE_OPTIONS = [5, 10, 25, 50, 100] as const;

/**
 * Returns deduplicated person profile photos for a Date plan (all uploaded photos).
 */
export function getPersonPhotosForPlan(
  plan: Pick<DatePlanRecord, 'creatorAvatarUrl' | 'creatorPhotos'>,
  creatorPhotosFallback?: string[]
): string[] {
  const candidates = [
    ...(plan.creatorPhotos ?? []),
    ...(creatorPhotosFallback ?? []),
    ...(plan.creatorAvatarUrl ? [plan.creatorAvatarUrl] : []),
  ].filter((u): u is string => Boolean(u && u.trim()));
  return Array.from(new Set(candidates));
}

/**
 * Builds the Date card photo carousel:
 * ALL of the person's uploaded photos first, followed by activity/venue photos.
 */
export function buildDateCardGallery(
  plan: Pick<DatePlanRecord, 'creatorAvatarUrl' | 'creatorPhotos' | 'galleryUrls' | 'coverImageUrl'>,
  creatorPhotosFallback?: string[]
): string[] {
  const personPhotos = getPersonPhotosForPlan(plan, creatorPhotosFallback);
  const activityPhotos = (plan.galleryUrls.length > 0 ? plan.galleryUrls : [plan.coverImageUrl]).filter(
    (u): u is string => Boolean(u && u.trim())
  );
  return Array.from(new Set([...personPhotos, ...activityPhotos]));
}

export const DATE_PROMPTS = [
  'My ideal first date is...',
  'A perfect weekend for me looks like...',
  'One thing I enjoy doing is...',
  'You should join me if...',
  'The quickest way to make me laugh is...',
  'A spot in my city I love sharing is...',
] as const;

export interface DateUserProfile {
  userId: string;
  displayName: string;
  age: number | null; // Calculated from DOB on backend; DOB itself never exposed publicly
  dateOfBirth?: string | null; // Private — never returned by public serializer
  genderIdentity: GenderIdentity;
  city: string;
  locality?: string | null;
  coords?: { latitude: number; longitude: number } | null; // Private — approximate distance only
  avatarUrl?: string | null;
  photos?: string[];
  bio?: string;
  interests: string[];
  languages?: string[];
  occupation?: string | null;
  verified: boolean;
  accountActive: boolean;
  // Private Date Preferences
  dateModeStatus: DateModeStatus;
  datingIntentions: DatingIntention[];
  openToIntentions?: DatingIntention[];
  interestedIn: AttractionOption[];
  preferredMinAge: number;
  preferredMaxAge: number;
  preferredDistanceKm: number;
  preferredActivities: string[];
  idealFirstDate?: string;
  prompts?: Array<{ question: string; answer: string }>;
  discloseIntention: boolean;
  showAge: boolean;
  showLocation: boolean;
  optionalOrientationLabel?: string | null; // Strictly private
}

export interface DatePlanRecord {
  id: string;
  mode: 'date';
  creatorId: string;
  creatorName: string;
  creatorAge: number | null;
  creatorAvatarUrl: string | null;
  creatorPhotos?: string[];
  creatorVerified: boolean;
  creatorInterests: string[];
  categorySlug: string;
  categoryName: string;
  title: string;
  shortDescription: string;
  description: string;
  coverImageUrl: string;
  galleryUrls: string[];
  eventReference?: string | null;
  manualEventUnverified?: boolean;
  startsAt: string; // ISO
  timezone: string;
  city: string;
  area: string;
  venueName: string;
  locationTbd?: boolean;
  isPrivateVenue?: boolean;
  coords?: { latitude: number; longitude: number } | null; // Private exact venue/approx area center
  budgetLabel: string;
  budgetMinInr?: number | null;
  budgetMaxInr?: number | null;
  maxAdditionalParticipants: 1; // Strictly 1-to-1 in Date mode!
  acceptedParticipantId: string | null;
  // Plan-level narrowing (cannot widen creator's saved boundaries)
  planMinAge: number;
  planMaxAge: number;
  eligibleGenders: AttractionOption[];
  intentionOverride: DatingIntention | null;
  discloseIntention: boolean;
  verifiedOnly: boolean;
  vibe?: DateVibe | null;
  status: DatePlanStatus;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export interface DateInterestRecord {
  id: string;
  planId: string;
  senderId: string;
  creatorId: string;
  senderName: string;
  senderAge: number | null;
  senderAvatarUrl: string | null;
  senderVerified: boolean;
  senderInterests: string[];
  senderBio?: string;
  icebreaker?: string | null;
  introductionMessage: string;
  voiceUri?: string | null;
  voiceDurationMs?: number | null;
  status: DateInterestStatus;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

export interface DateConfirmationRecord {
  id: string;
  planId: string;
  interestId: string;
  participantA: string; // creator
  participantB: string; // accepted guest
  participantAConfirmed: boolean;
  participantBConfirmed: boolean;
  confirmationStatus: DateConfirmationStatus;
  confirmedAt: string | null;
  planRevision: number;
  createdAt: string;
  updatedAt: string;
}

export interface DateConversationRecord {
  id: string;
  mode: 'date';
  planId: string;
  planTitle: string;
  planCoverUrl: string;
  planStartsAt: string;
  planArea: string;
  participantA: string;
  participantB: string;
  status: 'active' | 'read_only' | 'cancelled' | 'unmatched';
  mutedBy: string[];
  unreadBy: Record<string, number>;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DateMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  voiceUri?: string | null;
  voiceDurationMs?: number | null;
  createdAt: string;
  status: 'sent' | 'pending' | 'failed';
  isSystem?: boolean;
  clientTempId?: string;
}

export interface DateNotificationRecord {
  id: string;
  recipientId: string;
  type:
    | 'interest_received'
    | 'interest_accepted'
    | 'interest_declined'
    | 'confirmation_requested'
    | 'date_confirmed'
    | 'date_cancelled'
    | 'date_updated'
    | 'date_message'
    | 'request_expired';
  planId?: string;
  interestId?: string;
  conversationId?: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  dedupeKey: string;
}

export interface DateDiscoverFilters {
  categories: string[];
  when: 'any' | 'today' | 'tomorrow' | 'weekend' | 'custom';
  customDate: string | null; // YYYY-MM-DD
  maxDistanceKm: number | null;
  budget: 'any' | 'free' | 'under_500' | '500_1000' | '1000_2000' | '2000_plus' | 'flexible';
  minAge: number | null;
  maxAge: number | null;
  intentions: DatingIntention[];
  verifiedOnly: boolean;
}

export const DEFAULT_DATE_FILTERS: DateDiscoverFilters = {
  categories: [],
  when: 'any',
  customDate: null,
  maxDistanceKm: null,
  budget: 'any',
  minAge: null,
  maxAge: null,
  intentions: [],
  verifiedOnly: false,
};

export interface CompatibilityResult {
  compatible: boolean;
  reasons: string[];
  distanceKm: number | null;
}

// ── Geometry ─────────────────────────────────────────────────────────────────

export function calculateApproxDistanceKm(
  a?: { latitude: number; longitude: number } | null,
  b?: { latitude: number; longitude: number } | null
): number | null {
  if (!a || !b) return null;
  if (
    !Number.isFinite(a.latitude) ||
    !Number.isFinite(a.longitude) ||
    !Number.isFinite(b.latitude) ||
    !Number.isFinite(b.longitude)
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinLon * sinLon;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10;
}

// ── Intention Compatibility Matrix ──────────────────────────────────────────

const DEFAULT_INTENTION_MATRIX: Record<DatingIntention, readonly DatingIntention[]> = {
  serious: ['serious', 'long_term'],
  long_term: ['long_term', 'serious', 'open'],
  casual: ['casual', 'exploring', 'open'],
  exploring: ['exploring', 'casual', 'open', 'not_sure', 'long_term'],
  open: ['open', 'long_term', 'casual', 'exploring', 'not_sure'],
  not_sure: ['not_sure', 'exploring', 'open', 'casual'],
};

export function areIntentionsMutuallyCompatible(
  creatorIntentions: DatingIntention[],
  viewerIntentions: DatingIntention[],
  creatorOpenTo?: DatingIntention[],
  viewerOpenTo?: DatingIntention[]
): boolean {
  if (creatorIntentions.length === 0 || viewerIntentions.length === 0) return false;

  const creatorAllowed = new Set<DatingIntention>(creatorOpenTo ?? []);
  for (const ci of creatorIntentions) {
    for (const compat of DEFAULT_INTENTION_MATRIX[ci]) creatorAllowed.add(compat);
  }

  const viewerAllowed = new Set<DatingIntention>(viewerOpenTo ?? []);
  for (const vi of viewerIntentions) {
    for (const compat of DEFAULT_INTENTION_MATRIX[vi]) viewerAllowed.add(compat);
  }

  const creatorAcceptsViewer = viewerIntentions.some((vi) => creatorAllowed.has(vi));
  const viewerAcceptsCreator = creatorIntentions.some((ci) => viewerAllowed.has(ci));
  return creatorAcceptsViewer && viewerAcceptsCreator;
}

export function attractionIncludesGender(
  attraction: AttractionOption[],
  gender: GenderIdentity
): boolean {
  if (!attraction.length) return false;
  if (attraction.includes('everyone')) return true;
  if (gender === 'prefer_not_to_say') return false;
  return attraction.includes(gender);
}

// ── Age Helpers ─────────────────────────────────────────────────────────────

export function validateDateAgeRange(
  minAge: number,
  maxAge: number
): { ok: true; min: number; max: number } | { ok: false; error: string } {
  if (!Number.isFinite(minAge) || !Number.isFinite(maxAge)) {
    return { ok: false, error: 'Please enter valid minimum and maximum ages.' };
  }
  const min = Math.floor(minAge);
  const max = Math.floor(maxAge);
  if (min < 18) return { ok: false, error: 'Date mode is strictly 18+ only.' };
  if (max > 100) return { ok: false, error: 'Maximum age must be 100 or under.' };
  if (min > max) return { ok: false, error: 'Minimum age cannot exceed maximum age.' };
  return { ok: true, min, max };
}

export function clampPlanRangeWithinSaved(
  savedMin: number,
  savedMax: number,
  requestedMin: number,
  requestedMax: number
): { ok: true; min: number; max: number } | { ok: false; error: string } {
  const valid = validateDateAgeRange(requestedMin, requestedMax);
  if (!valid.ok) return valid;
  if (valid.min < savedMin || valid.max > savedMax) {
    return {
      ok: false,
      error: `Plan age range must stay within your saved preferences (${savedMin}–${savedMax}).`,
    };
  }
  return valid;
}

// ── Master Mutual Compatibility Gate (Server-side Parity) ───────────────────

export function evaluateDateCompatibility(params: {
  plan: DatePlanRecord;
  creator: DateUserProfile;
  viewer: DateUserProfile;
  blockedPairs: Set<string>; // normalized "idA::idB"
  now?: Date;
}): CompatibilityResult {
  const { plan, creator, viewer, blockedPairs, now = new Date() } = params;
  const reasons: string[] = [];

  if (plan.mode !== 'date') return { compatible: false, reasons: ['not_date_plan'], distanceKm: null };
  if (plan.creatorId === viewer.userId) return { compatible: false, reasons: ['own_plan'], distanceKm: null };
  if (plan.status !== 'active') return { compatible: false, reasons: ['plan_not_active'], distanceKm: null };
  if (plan.acceptedParticipantId) return { compatible: false, reasons: ['plan_full'], distanceKm: null };
  if (new Date(plan.startsAt).getTime() <= now.getTime()) {
    return { compatible: false, reasons: ['plan_expired'], distanceKm: null };
  }

  // Account & safety gates (strictly 18+)
  if (!creator.accountActive || !viewer.accountActive) {
    reasons.push('account_inactive');
  }
  if (creator.age == null || creator.age < 18 || viewer.age == null || viewer.age < 18) {
    reasons.push('under_18_restricted');
  }
  if (creator.dateModeStatus === 'paused') {
    reasons.push('creator_paused');
  }
  if (viewer.dateModeStatus === 'paused') {
    reasons.push('viewer_paused');
  }

  const pairKey = [creator.userId, viewer.userId].sort().join('::');
  if (blockedPairs.has(pairKey)) {
    reasons.push('blocked');
  }

  if (plan.verifiedOnly && !viewer.verified) {
    reasons.push('verification_required');
  }

  // Mutual Age Compatibility (effective creator range intersected with plan-level narrowing)
  const effectiveCreatorMinAge = Math.max(creator.preferredMinAge, plan.planMinAge);
  const effectiveCreatorMaxAge = Math.min(creator.preferredMaxAge, plan.planMaxAge);
  if (viewer.age != null) {
    if (viewer.age < effectiveCreatorMinAge || viewer.age > effectiveCreatorMaxAge) {
      reasons.push('viewer_age_out_of_range');
    }
  }
  if (creator.age != null) {
    if (creator.age < viewer.preferredMinAge || creator.age > viewer.preferredMaxAge) {
      reasons.push('creator_age_out_of_range');
    }
  }

  // Mutual Gender / Attraction Compatibility
  const effectiveCreatorAttraction = plan.eligibleGenders.includes('everyone')
    ? creator.interestedIn
    : creator.interestedIn.includes('everyone')
    ? plan.eligibleGenders
    : plan.eligibleGenders.filter((g) => creator.interestedIn.includes(g));

  if (!attractionIncludesGender(effectiveCreatorAttraction, viewer.genderIdentity)) {
    reasons.push('creator_attraction_mismatch');
  }
  if (!attractionIncludesGender(viewer.interestedIn, creator.genderIdentity)) {
    reasons.push('viewer_attraction_mismatch');
  }

  // Mutual Dating Intention Compatibility
  const creatorPlanIntentions: DatingIntention[] = plan.intentionOverride
    ? [plan.intentionOverride]
    : creator.datingIntentions;
  if (
    !areIntentionsMutuallyCompatible(
      creatorPlanIntentions,
      viewer.datingIntentions,
      plan.intentionOverride ? undefined : creator.openToIntentions,
      viewer.openToIntentions
    )
  ) {
    reasons.push('intention_mismatch');
  }

  // Mutual Distance Compatibility (same city fallback when coords missing)
  const distanceKm = calculateApproxDistanceKm(plan.coords ?? creator.coords, viewer.coords);
  if (distanceKm != null) {
    const allowedDist = Math.min(creator.preferredDistanceKm, viewer.preferredDistanceKm);
    if (distanceKm > allowedDist) {
      reasons.push('distance_exceeded');
    }
  } else if (plan.city.toLowerCase() !== viewer.city.toLowerCase()) {
    reasons.push('different_city');
  }

  return { compatible: reasons.length === 0, reasons, distanceKm };
}

// ── Discover Filter Matcher (can only narrow, never bypass compatibility!) ──

export function matchesDateDiscoverFilters(
  plan: DatePlanRecord,
  filters: DateDiscoverFilters,
  distanceKm: number | null,
  creatorIntentions: DatingIntention[],
  now = new Date()
): boolean {
  if (filters.categories.length > 0 && !filters.categories.includes(plan.categorySlug)) {
    return false;
  }
  if (filters.verifiedOnly && !plan.creatorVerified) return false;

  if (filters.maxDistanceKm != null && distanceKm != null && distanceKm > filters.maxDistanceKm) {
    return false;
  }

  if (filters.minAge != null && plan.creatorAge != null && plan.creatorAge < filters.minAge) {
    return false;
  }
  if (filters.maxAge != null && plan.creatorAge != null && plan.creatorAge > filters.maxAge) {
    return false;
  }

  if (filters.intentions.length > 0) {
    const effective = plan.intentionOverride ? [plan.intentionOverride] : creatorIntentions;
    if (!plan.discloseIntention) return false;
    if (!effective.some((i) => filters.intentions.includes(i))) return false;
  }

  if (filters.budget !== 'any') {
    const lbl = plan.budgetLabel.toLowerCase();
    if (filters.budget === 'free' && !lbl.includes('free')) return false;
    if (filters.budget === 'flexible' && !lbl.includes('flexible') && !lbl.includes('undecided')) return false;
    if (filters.budget === 'under_500' && !(lbl.includes('under') || lbl.includes('free'))) return false;
    if (filters.budget === '500_1000' && !lbl.includes('500')) return false;
    if (filters.budget === '1000_2000' && !lbl.includes('1,000') && !lbl.includes('1000')) return false;
    if (filters.budget === '2000_plus' && !lbl.includes('2,000') && !lbl.includes('2000')) return false;
  }

  if (filters.when !== 'any') {
    const d = new Date(plan.startsAt);
    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (filters.when === 'today' && !sameDay(d, now)) return false;
    if (filters.when === 'tomorrow') {
      const tom = new Date(now);
      tom.setDate(tom.getDate() + 1);
      if (!sameDay(d, tom)) return false;
    }
    if (filters.when === 'weekend') {
      const day = d.getDay();
      if (day !== 0 && day !== 6) return false;
    }
    if (filters.when === 'custom' && filters.customDate) {
      const localYmd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      if (localYmd !== filters.customDate) return false;
    }
  }

  return true;
}

// ── Public Profile Privacy Serializer ───────────────────────────────────────

export interface PublicDateProfileView {
  userId: string;
  displayName: string;
  age: number | null;
  city: string | null;
  locality: string | null;
  avatarUrl: string | null;
  photos: string[];
  bio: string;
  interests: string[];
  languages: string[];
  occupation: string | null;
  verified: boolean;
  idealFirstDate: string | null;
  prompts: Array<{ question: string; answer: string }>;
  disclosedIntentions: DatingIntention[] | null;
}

/**
 * Strips strictly private fields (DOB, exact coordinates, attraction preferences,
 * sexual orientation label, openToIntentions) before returning to other users.
 */
export function serializePublicDateProfile(user: DateUserProfile): PublicDateProfileView {
  return {
    userId: user.userId,
    displayName: user.displayName,
    age: user.showAge ? user.age : null,
    city: user.showLocation ? user.city : null,
    locality: user.showLocation ? user.locality ?? null : null,
    avatarUrl: user.avatarUrl ?? null,
    photos: user.photos ?? (user.avatarUrl ? [user.avatarUrl] : []),
    bio: user.bio ?? '',
    interests: user.interests,
    languages: user.languages ?? [],
    occupation: user.occupation ?? null,
    verified: user.verified,
    idealFirstDate: user.idealFirstDate ?? null,
    prompts: user.prompts ?? [],
    disclosedIntentions: user.discloseIntention ? user.datingIntentions : null,
  };
}

// ── Material Edit Detection ─────────────────────────────────────────────────

export function isMaterialDatePlanChange(
  prev: Pick<DatePlanRecord, 'startsAt' | 'area' | 'venueName' | 'locationTbd'>,
  next: Partial<Pick<DatePlanRecord, 'startsAt' | 'area' | 'venueName' | 'locationTbd'>>
): boolean {
  if (next.startsAt && new Date(next.startsAt).getTime() !== new Date(prev.startsAt).getTime()) {
    return true;
  }
  if (next.area !== undefined && next.area.trim().toLowerCase() !== prev.area.trim().toLowerCase()) {
    return true;
  }
  if (
    next.venueName !== undefined &&
    next.venueName.trim().toLowerCase() !== prev.venueName.trim().toLowerCase()
  ) {
    return true;
  }
  if (next.locationTbd !== undefined && next.locationTbd !== prev.locationTbd) {
    return true;
  }
  return false;
}

// ── Conversation Access Control ─────────────────────────────────────────────

export function canAccessDateConversation(params: {
  userId: string;
  conv: DateConversationRecord;
  confirmation: DateConfirmationRecord | null;
  blockedPairs: Set<string>;
}): boolean {
  const { userId, conv, confirmation, blockedPairs } = params;
  if (conv.mode !== 'date') return false;
  const isParticipant = conv.participantA === userId || conv.participantB === userId;
  if (!isParticipant) return false;
  if (!confirmation || confirmation.confirmationStatus === 'pending') return false;
  const pairKey = [conv.participantA, conv.participantB].sort().join('::');
  if (blockedPairs.has(pairKey)) return false;
  return true;
}

export function makeBlockPairKey(userA: string, userB: string): string {
  return [userA, userB].sort().join('::');
}

export function makeDateNotifyDedupeKey(
  type: DateNotificationRecord['type'],
  entityId: string,
  recipientId: string
): string {
  return `${type}::${entityId}::${recipientId}`;
}

// ── Real Data-Backed Chemistry Preview (ZERO fake AI scores!) ───────────────

export function computeDateChemistry(
  viewer: Pick<DateUserProfile, 'interests' | 'preferredActivities' | 'prompts' | 'idealFirstDate'>,
  creator: Pick<DateUserProfile, 'interests' | 'preferredActivities' | 'prompts' | 'idealFirstDate'>,
  plan?: Pick<DatePlanRecord, 'categorySlug' | 'categoryName'>
): string[] {
  const highlights: string[] = [];

  // Shared interests (case-insensitive)
  const viewerInts = new Set(viewer.interests.map((i) => i.toLowerCase()));
  for (const ci of creator.interests) {
    if (viewerInts.has(ci.toLowerCase()) && highlights.length < 3) {
      highlights.push(`You both enjoy ${ci.toLowerCase()}`);
    }
  }

  // Matching prompt answers (exact preset overlap)
  if (highlights.length < 3 && viewer.prompts?.length && creator.prompts?.length) {
    for (const vp of viewer.prompts) {
      const match = creator.prompts.find(
        (cp) =>
          cp.question === vp.question &&
          cp.answer.trim().toLowerCase() === vp.answer.trim().toLowerCase()
      );
      if (match && highlights.length < 3) {
        highlights.push(`You both picked "${match.answer}"`);
      }
    }
  }

  // Shared activity preference
  if (highlights.length < 3 && plan && viewer.preferredActivities.includes(plan.categorySlug)) {
    highlights.push(`Matches your favorite ${plan.categoryName.toLowerCase()} vibe`);
  }

  return highlights.slice(0, 3);
}

// ── Post-Date Check-In Resolution (never penalizes on a single report!) ────

export function resolveDateCheckInStatus(
  responses: Record<string, DateCheckInOutcome>,
  participantIds: [string, string]
): DateCheckInRecord['resolvedStatus'] {
  const rA = responses[participantIds[0]];
  const rB = responses[participantIds[1]];
  if (!rA || !rB) return 'pending';
  if (rA === 'met' && rB === 'met') return 'completed';
  if (rA === 'rescheduled' && rB === 'rescheduled') return 'rescheduled';
  if (rA === 'could_not_make_it' && rB === 'could_not_make_it') return 'not_met';
  if (rA === 'prefer_not_to_say' || rB === 'prefer_not_to_say') return 'unresolved';
  return rA === rB ? 'unresolved' : 'unresolved';
}
