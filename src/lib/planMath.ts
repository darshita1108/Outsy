// Canonical spot calculation & validation helpers for OUTSY Create Plan,
// Discovery, Join Requests, Manage Plan, and Edit Plan.
// Rule: Host is NOT included in `extraPeopleRequested`.
// Accepted participants consume spots; pending requests do NOT consume spots.

export interface PlanSpotSnapshot {
  /** Additional spots opened by host (excludes host). Total capacity = 1 + extraSpots. */
  maxParticipants: number;
  /** Current total confirmed count including host (minimum 1). */
  currentParticipants: number;
  /** Number of pending join requests (does NOT consume available spots). */
  pendingRequests: number;
}

export interface PlanSpotResult {
  hostIncluded: 1;
  additionalCapacity: number;
  acceptedGuests: number;
  spotsRemaining: number;
  isFull: boolean;
  isAlmostFull: boolean;
  canAcceptOneMore: boolean;
}

export function calculatePlanSpots(snapshot: PlanSpotSnapshot): PlanSpotResult {
  const maxTotal = Math.max(2, Math.floor(snapshot.maxParticipants));
  const currentTotal = Math.max(1, Math.floor(snapshot.currentParticipants));
  const additionalCapacity = maxTotal - 1;
  const acceptedGuests = Math.max(0, currentTotal - 1);
  const spotsRemaining = Math.max(0, maxTotal - currentTotal);
  const isFull = spotsRemaining === 0;
  const isAlmostFull = spotsRemaining > 0 && spotsRemaining <= 2;

  return {
    hostIncluded: 1,
    additionalCapacity,
    acceptedGuests,
    spotsRemaining,
    isFull,
    isAlmostFull,
    canAcceptOneMore: spotsRemaining > 0,
  };
}

/**
 * Ensures editing a plan cannot silently drop already accepted participants.
 */
export function validateReducedCapacity(
  nextExtraPeople: number,
  currentAcceptedGuests: number
): { ok: true; maxParticipants: number } | { ok: false; error: string } {
  const normalizedExtra = Math.floor(nextExtraPeople);
  if (!Number.isFinite(normalizedExtra) || normalizedExtra < 1) {
    return { ok: false, error: 'You need at least 1 additional spot for others to join.' };
  }
  if (normalizedExtra < currentAcceptedGuests) {
    return {
      ok: false,
      error: `You already have ${currentAcceptedGuests} accepted participant${currentAcceptedGuests === 1 ? '' : 's'}. Remove a participant first or keep at least ${currentAcceptedGuests} spot${currentAcceptedGuests === 1 ? '' : 's'}.`,
    };
  }
  return { ok: true, maxParticipants: normalizedExtra + 1 };
}

/**
 * Checks whether a chosen date + time is in the past (preventing past plan publishing).
 */
export function isPlanDateTimeInPast(
  dateStr: string,
  timeStr: string,
  now: Date = new Date()
): boolean {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const tm = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!dm || !tm) return true;
  const candidate = new Date(
    Number(dm[1]),
    Number(dm[2]) - 1,
    Number(dm[3]),
    Number(tm[1]),
    Number(tm[2]),
    0,
    0
  );
  if (Number.isNaN(candidate.getTime())) return true;
  // Allow a 60-second grace buffer
  return candidate.getTime() < now.getTime() - 60_000;
}

/**
 * Never leak private residential addresses to non-accepted / non-host viewers.
 */
export function getVisiblePlanLocation(input: {
  publicArea: string;
  venueName: string;
  city: string;
  isPrivateVenue?: boolean;
  locationTbd?: boolean;
  privateAddress?: string | null;
  viewerIsHost: boolean;
  viewerIsAccepted: boolean;
}): { primaryLocation: string; detailNote: string; canViewPrivateAddress: boolean } {
  const publicLabel = input.publicArea?.trim() || input.venueName?.trim() || input.city;
  const canViewPrivateAddress =
    Boolean(input.privateAddress?.trim()) && (input.viewerIsHost || input.viewerIsAccepted);

  if (input.locationTbd) {
    return {
      primaryLocation: `${publicLabel}, ${input.city}`,
      detailNote: canViewPrivateAddress
        ? input.privateAddress!.trim()
        : 'Exact venue to be decided — shared in group chat once confirmed.',
      canViewPrivateAddress,
    };
  }

  if (input.isPrivateVenue) {
    return {
      primaryLocation: `${publicLabel}, ${input.city}`,
      detailNote: canViewPrivateAddress
        ? input.privateAddress!.trim()
        : 'Exact address is private and revealed only after your request is accepted.',
      canViewPrivateAddress,
    };
  }

  return {
    primaryLocation:
      input.venueName && input.venueName !== publicLabel
        ? `${input.venueName}, ${publicLabel}`
        : `${publicLabel}, ${input.city}`,
    detailNote: canViewPrivateAddress
      ? input.privateAddress!.trim()
      : 'Exact meeting spot shared once your request is accepted.',
    canViewPrivateAddress,
  };
}
