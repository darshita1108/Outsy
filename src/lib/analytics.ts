// Lightweight analytics event logger for OUTSY lifecycle observability.
// Never logs exact residential addresses, emails, tokens, or private user content.

export type OutseeAnalyticsEvent =
  | 'create_plan_started'
  | 'create_plan_path_selected'
  | 'create_plan_category_selected'
  | 'create_plan_draft_saved'
  | 'create_plan_draft_resumed'
  | 'create_plan_published'
  | 'create_plan_edited'
  | 'create_plan_cancelled'
  | 'event_selected'
  | 'plan_viewed'
  | 'plan_interested_added'
  | 'plan_interested_removed'
  | 'plan_join_request_sent'
  | 'plan_join_request_withdrawn'
  | 'plan_join_request_accepted'
  | 'plan_join_request_declined'
  | 'plan_participant_removed'
  | 'plan_shared';

export function trackEvent(
  event: OutseeAnalyticsEvent,
  properties?: Record<string, string | number | boolean | null | undefined>
): void {
  if (__DEV__) {
    console.info(`[outsee:analytics] ${event}`, properties ?? {});
  }
}
