// ============================================================================
// OUTSY Transparent Reliability Indicators
// Factual counts from confirmed attendance records and real reviews.
// Never invents arbitrary reputation scores.
// ============================================================================

import type { AttendanceRecord, Review } from '../types/database';

export interface ReliabilitySummary {
  confirmedAttended: number;
  userCancelled: number;
  noShows: number;
  disputed: number;
  totalRecords: number;
  attendanceRateLabel: string | null;
  reviewCount: number;
  averageRating: number | null;
}

export function calculateReliabilitySummary(
  records: Pick<AttendanceRecord, 'status'>[],
  reviews: Pick<Review, 'rating' | 'is_hidden'>[]
): ReliabilitySummary {
  let confirmedAttended = 0;
  let userCancelled = 0;
  let noShows = 0;
  let disputed = 0;

  for (const r of records) {
    if (r.status === 'confirmed_attended') confirmedAttended += 1;
    else if (r.status === 'user_cancelled') userCancelled += 1;
    else if (r.status === 'no_show') noShows += 1;
    else if (r.status === 'disputed') disputed += 1;
  }

  const resolvedTotal = confirmedAttended + noShows;
  const attendanceRateLabel =
    resolvedTotal > 0
      ? `${confirmedAttended} of ${resolvedTotal} attended`
      : null;

  const visibleReviews = reviews.filter((r) => !r.is_hidden);
  const reviewCount = visibleReviews.length;
  const averageRating =
    reviewCount > 0
      ? Math.round(
          (visibleReviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount) * 10
        ) / 10
      : null;

  return {
    confirmedAttended,
    userCancelled,
    noShows,
    disputed,
    totalRecords: records.length,
    attendanceRateLabel,
    reviewCount,
    averageRating,
  };
}
