export type GenderOption = 'woman' | 'man' | 'non_binary' | 'prefer_not_to_say';
export type GroupSizePref = 'individual' | 'small_group' | 'both';
export type PlanVisibility = 'public' | 'private' | 'invite_only';
export type JoinMode = 'instant' | 'approval';
export type PlanStatus = 'draft' | 'open' | 'closed' | 'completed' | 'cancelled';
export type ParticipantStatus = 'active' | 'removed' | 'left' | 'cancelled';
export type JoinRequestStatus = 'pending' | 'waitlisted' | 'approved' | 'rejected' | 'withdrawn';
export type FriendStatus = 'pending' | 'accepted' | 'rejected';
export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired';
export type ExpenseSplitMethod = 'equal' | 'custom' | 'percentage';
export type SettlementStatus = 'pending' | 'confirmed' | 'disputed' | 'voided';
export type AttendanceStatus = 'confirmed_attended' | 'user_cancelled' | 'no_show' | 'disputed';
export type VerificationType = 'phone' | 'selfie_identity';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';
export type ReportTargetType = 'user' | 'plan' | 'message' | 'review';
export type ReportStatus = 'open' | 'under_review' | 'resolved' | 'dismissed';
export type DisputeTargetType = 'attendance' | 'review' | 'settlement';
export type DisputeStatus = 'open' | 'under_review' | 'upheld' | 'rejected';
export type AccountStatus = 'active' | 'suspended' | 'banned' | 'deleted';
export type AdminRoleType = 'moderator' | 'admin' | 'super_admin';
export type ProfileVisibility = 'public' | 'participants_only' | 'friends_only';
export type ExpenseCategory =
  | 'food'
  | 'tickets'
  | 'transport'
  | 'accommodation'
  | 'shopping'
  | 'activities'
  | 'other';
export type PollCategory =
  | 'restaurant'
  | 'movie'
  | 'showtime'
  | 'location'
  | 'date'
  | 'activity'
  | 'other';

export interface SupportedCity {
  id: string;
  name: string;
  state: string | null;
  country: string;
  currency: string;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  sort_order: number;
}

export interface ActivityCategory {
  id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

export type ProfessionalCategory =
  | 'student'
  | 'working_professional'
  | 'entrepreneur'
  | 'freelancer'
  | 'doctor'
  | 'engineer'
  | 'designer'
  | 'finance'
  | 'marketing'
  | 'education'
  | 'healthcare'
  | 'technology'
  | 'other';

export interface UserProfessionalDetails {
  user_id: string;
  occupation: string | null;
  industry: string | null;
  company: string | null;
  professional_category: ProfessionalCategory | null;
  experience_range: 'student' | '0_2' | '2_5' | '5_10' | '10_plus' | null;
  show_occupation: boolean;
  show_company: boolean;
  allow_in_discovery: boolean;
  company_verified: boolean;
}

export interface PlanPreferences {
  plan_id: string;
  prefer_similar_age: boolean;
  preferred_professions: string[];
  preferred_industries: string[];
  prefer_new_to_city: boolean;
  prefer_shared_interests: boolean;
  prefer_experienced: boolean;
  preferred_social_styles: string[];
  preferred_distance_km: number | null;
}

export interface VoiceRecord {
  id: string;
  storage_path: string;
  duration_ms: number;
  waveform: number[];
  transcript: string | null;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface InterestedPersonRow {
  request_id: string;
  user_id: string;
  status: JoinRequestStatus;
  note: string | null;
  created_at: string;
  full_name: string;
  age: number | null;
  city: string | null;
  avatar_url: string | null;
  bio: string | null;
  preferred_group_size: GroupSizePref;
  social_preferences: string[];
  new_to_city: boolean;
  phone_verified: boolean;
  identity_verified: boolean;
  distance_from_venue_km: number | null;
  occupation: string | null;
  industry: string | null;
  professional_category: string | null;
  interests: string[];
  confirmed_attended: number;
  no_shows: number;
  voice_profile_path: string | null;
  voice_profile_duration_ms: number | null;
  voice_profile_waveform: number[] | null;
  voice_note_path: string | null;
  voice_note_duration_ms: number | null;
  voice_note_waveform: number[] | null;
}

export interface PlanMemory {
  id: string;
  plan_id: string;
  user_id: string;
  storage_path: string;
  caption: string | null;
  is_public: boolean;
  created_at: string;
}

export type UserModePref = 'social' | 'date' | 'both';
export type PlanIntention = 'going_together' | 'hosting';

export interface Profile {
  id: string;
  full_name: string;
  birth_year: number | null;
  gender: GenderOption | null;
  avatar_url: string | null;
  city: string | null;
  preferred_areas?: string[];
  new_to_city?: boolean;
  social_goals?: string[];
  mode_preference?: UserModePref;
  active_mode?: 'social' | 'date';
  approx_lat: number | null;
  approx_lng: number | null;
  bio: string | null;
  preferred_group_size: GroupSizePref;
  social_preferences: string[];
  budget_min_minor: number | null;
  budget_max_minor: number | null;
  currency: string;
  women_only_preference: boolean;
  phone_verified: boolean;
  identity_verified: boolean;
  account_status: AccountStatus;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserPrivateData {
  user_id: string;
  phone_number: string | null;
  email: string | null;
  date_of_birth: string | null;
  suspended_until: string | null;
  moderation_reason: string | null;
}

export interface UserPrivacySettings {
  user_id: string;
  show_age: boolean;
  show_gender: boolean;
  show_city: boolean;
  show_attendance_history: boolean;
  profile_visibility: ProfileVisibility;
  allow_friend_requests: boolean;
  allow_plan_invitations: boolean;
}

export interface Plan {
  id: string;
  host_id: string;
  category_id: string;
  title: string;
  description: string;
  cover_image_url: string | null;
  starts_at: string;
  ends_at: string | null;
  venue_name: string;
  address: string | null;
  meeting_point: string | null;
  city: string;
  latitude: number | null;
  longitude: number | null;
  estimated_budget_minor: number;
  currency: string;
  max_participants: number;
  current_participants: number;
  /** v4 columns (migration 0004). */
  min_participants?: number;
  area?: string | null;
  flexible_time?: boolean;
  activity_metadata?: Record<string, string>;
  min_age: number | null;
  max_age: number | null;
  gender_preference: string;
  preferred_group_size: GroupSizePref;
  visibility: PlanVisibility;
  join_mode: JoinMode;
  joining_rules: string | null;
  verified_only: boolean;
  status: PlanStatus;
  is_public_place: boolean;
  cancellation_reason: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlanSearchRow extends Omit<Plan, 'joining_rules' | 'is_public_place' | 'cancellation_reason' | 'completed_at' | 'updated_at'> {
  host_name: string;
  host_avatar_url: string | null;
  host_phone_verified: boolean;
  host_identity_verified: boolean;
  category_name: string;
  category_slug: string;
  category_color: string;
  category_icon: string;
  available_spots: number;
  distance_km: number | null;
}

export interface PlanParticipant {
  id: string;
  plan_id: string;
  user_id: string;
  role: 'host' | 'member';
  status: ParticipantStatus;
  joined_at: string;
  left_at: string | null;
  profile?: Profile;
}

export interface PlanJoinRequest {
  id: string;
  plan_id: string;
  user_id: string;
  note: string | null;
  status: JoinRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  profile?: Profile;
}

export interface FriendRecord {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendStatus;
  created_at: string;
  updated_at: string;
  other_profile?: Profile;
}

export interface Conversation {
  id: string;
  plan_id: string;
  title: string;
  is_read_only: boolean;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  image_path: string | null;
  message_type: 'text' | 'image' | 'audio' | 'system';
  is_deleted: boolean;
  created_at: string;
  sender?: Pick<Profile, 'id' | 'full_name' | 'avatar_url' | 'phone_verified' | 'identity_verified'>;
}

export interface PollOption {
  id: string;
  poll_id: string;
  label: string;
  sort_order: number;
}

export interface PollVote {
  id: string;
  poll_id: string;
  option_id: string;
  user_id: string;
  created_at: string;
}

export interface Poll {
  id: string;
  plan_id: string;
  created_by: string;
  question: string;
  poll_category: PollCategory;
  is_closed: boolean;
  closed_at: string | null;
  created_at: string;
  options: PollOption[];
  votes: PollVote[];
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  user_id: string;
  share_minor: number;
  percentage_bps: number | null;
}

export interface ExpenseReceipt {
  id: string;
  expense_id: string;
  plan_id: string;
  uploaded_by: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface Expense {
  id: string;
  plan_id: string;
  created_by: string;
  paid_by: string;
  title: string;
  amount_minor: number;
  currency: string;
  category: ExpenseCategory;
  split_method: ExpenseSplitMethod;
  expense_date: string;
  notes: string | null;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
  splits: ExpenseSplit[];
  receipts?: ExpenseReceipt[];
}

export interface Settlement {
  id: string;
  plan_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_minor: number;
  currency: string;
  status: SettlementStatus;
  method_note: string | null;
  recorded_by: string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  plan_id: string;
  user_id: string;
  status: AttendanceStatus;
  confirmed_by: string;
  note: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  plan_id: string;
  reviewer_id: string;
  reviewee_id: string | null;
  rating: number;
  comment: string | null;
  review_scope: 'experience' | 'companion';
  is_hidden: boolean;
  created_at: string;
  reviewer?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'>;
}

export interface Report {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  reviewed_by: string | null;
  resolution_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface Dispute {
  id: string;
  user_id: string;
  target_type: DisputeTargetType;
  target_id: string;
  reason: string;
  status: DisputeStatus;
  reviewed_by: string | null;
  resolution_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface TrustedContact {
  id: string;
  user_id: string;
  name: string;
  phone_number: string;
  relationship: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPreferences {
  user_id: string;
  push_enabled: boolean;
  join_updates: boolean;
  chat_messages: boolean;
  polls: boolean;
  expenses: boolean;
  plan_reminders: boolean;
  social_updates: boolean;
}

export interface VerificationRecord {
  id: string;
  user_id: string;
  verification_type: VerificationType;
  status: VerificationStatus;
  provider: string;
  evidence_storage_path: string | null;
  review_note: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface AdminAnalytics {
  total_users: number;
  active_users: number;
  suspended_users: number;
  social_mode_users?: number;
  date_mode_users?: number;
  active_matches?: number;
  total_events?: number;
  total_plans: number;
  open_plans: number;
  completed_plans: number;
  cancelled_plans: number;
  total_messages: number;
  total_expenses: number;
  open_reports: number;
  open_disputes: number;
  pending_verifications: number;
}
