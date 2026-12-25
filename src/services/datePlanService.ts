// OUTSY Activity-First Date Mode Supabase Service Layer.
// Connects directly to migration 0007 tables & atomic FOR UPDATE RPCs when live backend is configured.

import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AttractionOption,
  DateModeStatus,
  DatingIntention,
  GenderIdentity,
} from '../lib/dateCompatibility';

export async function saveDatePreferencesLive(params: {
  userId: string;
  genderIdentity: GenderIdentity | null;
  datingIntentions: DatingIntention[];
  openToIntentions: DatingIntention[];
  interestedIn: AttractionOption[];
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  preferredActivities: string[];
  idealFirstDate: string;
  discloseIntention: boolean;
  optionalOrientationLabel?: string | null;
  dateModeStatus: DateModeStatus;
  showAge: boolean;
  showLocation: boolean;
  onboardingCompleted: boolean;
}) {
  assertSupabaseConfigured();
  const { error } = await supabase.from('date_preferences').upsert({
    user_id: params.userId,
    gender_identity: params.genderIdentity,
    dating_intentions: params.datingIntentions,
    open_to_intentions: params.openToIntentions,
    interested_in: params.interestedIn,
    min_age: params.minAge,
    max_age: params.maxAge,
    max_distance_km: params.maxDistanceKm,
    preferred_activities: params.preferredActivities,
    ideal_first_date: params.idealFirstDate.trim() || null,
    optional_orientation_label: params.optionalOrientationLabel?.trim() || null,
    disclose_intention: params.discloseIntention,
    date_mode_status: params.dateModeStatus,
    onboarding_completed: params.onboardingCompleted,
    visibility_settings: {
      show_age: params.showAge,
      show_location: params.showLocation,
    },
  });
  if (error) throw error;
}

export async function setDateModeStatusLive(userId: string, status: DateModeStatus) {
  assertSupabaseConfigured();
  const { error } = await supabase
    .from('date_preferences')
    .update({ date_mode_status: status })
    .eq('user_id', userId);
  if (error) throw error;
}

export async function saveDatePlanBookmarkLive(userId: string, planId: string, save: boolean) {
  assertSupabaseConfigured();
  if (save) {
    const { error } = await supabase
      .from('date_saved_plans')
      .upsert({ user_id: userId, plan_id: planId });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('date_saved_plans')
      .delete()
      .eq('user_id', userId)
      .eq('plan_id', planId);
    if (error) throw error;
  }
}

export async function sendDateInterestLive(planId: string, introductionMessage = '') {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('send_date_interest_atomic', {
    p_plan_id: planId,
    p_intro: introductionMessage.trim(),
  });
  if (error) throw error;
  return data;
}

export async function respondDateInterestLive(
  interestId: string,
  action: 'accept' | 'decline'
) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('respond_date_interest_atomic', {
    p_interest_id: interestId,
    p_action: action,
  });
  if (error) throw error;
  return data;
}

export async function confirmDateLive(planId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('confirm_date_atomic', {
    p_plan_id: planId,
  });
  if (error) throw error;
  return data;
}

export async function fetchDateConversationsLive(userId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_conversations')
    .select('*')
    .or(`participant_a.eq.${userId},participant_b.eq.${userId}`)
    .order('last_message_at', { ascending: false, nullsFirst: false });
  if (error) throw error;
  return data ?? [];
}

export async function sendDateMessageLive(params: {
  conversationId: string;
  senderId: string;
  body: string;
  clientTempId?: string;
}) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from('date_messages')
    .insert({
      conversation_id: params.conversationId,
      sender_id: params.senderId,
      body: params.body.trim(),
      client_temp_id: params.clientTempId ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}
