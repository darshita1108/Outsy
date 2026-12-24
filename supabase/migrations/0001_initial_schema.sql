-- ============================================================================
-- OUTSY Database Schema — Migration 0001: Initial Normalized Schema
-- "Make plans. Find your people."
-- Zero mock user data, zero fake plans. Strict relational integrity.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------

DO $$ BEGIN
  CREATE TYPE gender_option AS ENUM ('woman', 'man', 'non_binary', 'prefer_not_to_say');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE group_size_pref AS ENUM ('individual', 'small_group', 'both');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE plan_visibility AS ENUM ('public', 'private', 'invite_only');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE join_mode AS ENUM ('instant', 'approval');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE plan_status AS ENUM ('draft', 'open', 'closed', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE participant_status AS ENUM ('active', 'removed', 'left', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE join_request_status AS ENUM ('pending', 'approved', 'rejected', 'withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE friend_status AS ENUM ('pending', 'accepted', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE invitation_status AS ENUM ('pending', 'accepted', 'declined', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE expense_split_method AS ENUM ('equal', 'custom', 'percentage');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE settlement_status AS ENUM ('pending', 'confirmed', 'disputed', 'voided');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('confirmed_attended', 'user_cancelled', 'no_show', 'disputed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_type AS ENUM ('phone', 'selfie_identity');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_status AS ENUM ('unverified', 'pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_target_type AS ENUM ('user', 'plan', 'message', 'review');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE report_status AS ENUM ('open', 'under_review', 'resolved', 'dismissed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE dispute_target_type AS ENUM ('attendance', 'review', 'settlement');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE dispute_status AS ENUM ('open', 'under_review', 'upheld', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE account_status AS ENUM ('active', 'suspended', 'banned', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE admin_role_type AS ENUM ('moderator', 'admin', 'super_admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM (
    'join_request_received',
    'request_approved',
    'request_rejected',
    'new_participant',
    'new_chat_message',
    'new_poll',
    'poll_closed',
    'plan_reminder',
    'plan_updated',
    'plan_cancelled',
    'new_expense',
    'settlement_recorded',
    'settlement_confirmed',
    'friend_request',
    'friend_accepted',
    'spot_reopened',
    'plan_invitation',
    'moderation_update'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE profile_visibility AS ENUM ('public', 'participants_only', 'friends_only');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- UPDATED_AT TRIGGER HELPER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. SUPPORTED CITIES (admin-managed geography reference)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS supported_cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  state text,
  country text NOT NULL DEFAULT 'India',
  currency text NOT NULL DEFAULT 'INR',
  latitude double precision,
  longitude double precision,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. ACTIVITY CATEGORIES (admin-managed taxonomy)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS activity_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL UNIQUE,
  icon text NOT NULL DEFAULT 'compass',
  color text NOT NULL DEFAULT '#5B3DF5',
  description text,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. PROFILES (public-safe user fields only; private PII lives in user_private_data)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  birth_year integer CHECK (birth_year IS NULL OR (birth_year >= 1900 AND birth_year <= extract(year from now())::int - 13)),
  gender gender_option,
  avatar_url text,
  city text,
  approx_lat double precision CHECK (approx_lat IS NULL OR (approx_lat >= -90 AND approx_lat <= 90)),
  approx_lng double precision CHECK (approx_lng IS NULL OR (approx_lng >= -180 AND approx_lng <= 180)),
  bio text CHECK (bio IS NULL OR char_length(bio) <= 500),
  preferred_group_size group_size_pref NOT NULL DEFAULT 'both',
  social_preferences text[] NOT NULL DEFAULT '{}',
  budget_min_minor integer CHECK (budget_min_minor IS NULL OR budget_min_minor >= 0),
  budget_max_minor integer CHECK (budget_max_minor IS NULL OR budget_max_minor >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  women_only_preference boolean NOT NULL DEFAULT false,
  phone_verified boolean NOT NULL DEFAULT false,
  identity_verified boolean NOT NULL DEFAULT false,
  account_status account_status NOT NULL DEFAULT 'active',
  onboarding_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT budget_range_valid CHECK (
    budget_min_minor IS NULL OR budget_max_minor IS NULL OR budget_max_minor >= budget_min_minor
  )
);

CREATE INDEX IF NOT EXISTS idx_profiles_city ON profiles (lower(city)) WHERE account_status = 'active';
CREATE INDEX IF NOT EXISTS idx_profiles_status ON profiles (account_status);
CREATE INDEX IF NOT EXISTS idx_profiles_group_size ON profiles (preferred_group_size);

-- ----------------------------------------------------------------------------
-- 4. USER PRIVATE DATA (strictly self + admin only)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_private_data (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  phone_number text,
  email text,
  date_of_birth date CHECK (date_of_birth IS NULL OR date_of_birth <= current_date - interval '13 years'),
  suspended_until timestamptz,
  moderation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. USER INTERESTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  interest text NOT NULL CHECK (char_length(trim(interest)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, interest)
);

CREATE INDEX IF NOT EXISTS idx_user_interests_user ON user_interests (user_id);
CREATE INDEX IF NOT EXISTS idx_user_interests_tag ON user_interests (lower(interest));

-- ----------------------------------------------------------------------------
-- 6. USER ACTIVITY PREFERENCES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_activity_preferences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES activity_categories(id) ON DELETE CASCADE,
  is_favorite boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_user_activity_prefs_user ON user_activity_preferences (user_id);
CREATE INDEX IF NOT EXISTS idx_user_activity_prefs_cat ON user_activity_preferences (category_id);

-- ----------------------------------------------------------------------------
-- 7. USER PRIVACY SETTINGS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_privacy_settings (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  show_age boolean NOT NULL DEFAULT true,
  show_gender boolean NOT NULL DEFAULT true,
  show_city boolean NOT NULL DEFAULT true,
  show_attendance_history boolean NOT NULL DEFAULT true,
  profile_visibility profile_visibility NOT NULL DEFAULT 'public',
  allow_friend_requests boolean NOT NULL DEFAULT true,
  allow_plan_invitations boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. PLANS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES activity_categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  cover_image_url text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz CHECK (ends_at IS NULL OR ends_at > starts_at),
  venue_name text NOT NULL CHECK (char_length(trim(venue_name)) BETWEEN 2 AND 160),
  address text,
  meeting_point text,
  city text NOT NULL CHECK (char_length(trim(city)) BETWEEN 2 AND 80),
  latitude double precision CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude double precision CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  estimated_budget_minor integer NOT NULL DEFAULT 0 CHECK (estimated_budget_minor >= 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  max_participants integer NOT NULL CHECK (max_participants >= 2 AND max_participants <= 100),
  current_participants integer NOT NULL DEFAULT 1 CHECK (current_participants >= 0 AND current_participants <= max_participants),
  min_age integer CHECK (min_age IS NULL OR (min_age >= 18 AND min_age <= 100)),
  max_age integer CHECK (max_age IS NULL OR (max_age >= 18 AND max_age <= 100)),
  gender_preference text NOT NULL DEFAULT 'any' CHECK (gender_preference IN ('any', 'women_only', 'men_only', 'non_binary_friendly')),
  preferred_group_size group_size_pref NOT NULL DEFAULT 'small_group',
  visibility plan_visibility NOT NULL DEFAULT 'public',
  join_mode join_mode NOT NULL DEFAULT 'approval',
  joining_rules text CHECK (joining_rules IS NULL OR char_length(joining_rules) <= 600),
  verified_only boolean NOT NULL DEFAULT false,
  status plan_status NOT NULL DEFAULT 'open',
  is_public_place boolean NOT NULL DEFAULT true,
  cancellation_reason text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT age_range_valid CHECK (min_age IS NULL OR max_age IS NULL OR max_age >= min_age)
);

CREATE INDEX IF NOT EXISTS idx_plans_status_starts ON plans (status, starts_at);
CREATE INDEX IF NOT EXISTS idx_plans_host ON plans (host_id);
CREATE INDEX IF NOT EXISTS idx_plans_category ON plans (category_id);
CREATE INDEX IF NOT EXISTS idx_plans_city_starts ON plans (lower(city), starts_at);
CREATE INDEX IF NOT EXISTS idx_plans_visibility ON plans (visibility, status);
CREATE INDEX IF NOT EXISTS idx_plans_created ON plans (created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. PLAN PARTICIPANTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plan_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  status participant_status NOT NULL DEFAULT 'active',
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  UNIQUE (plan_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_plan_participants_plan_active ON plan_participants (plan_id, status);
CREATE INDEX IF NOT EXISTS idx_plan_participants_user_active ON plan_participants (user_id, status);

-- ----------------------------------------------------------------------------
-- 10. PLAN JOIN REQUESTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plan_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note text CHECK (note IS NULL OR char_length(note) <= 400),
  status join_request_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_join_requests_plan_status ON plan_join_requests (plan_id, status);
CREATE INDEX IF NOT EXISTS idx_join_requests_user ON plan_join_requests (user_id, status);

-- ----------------------------------------------------------------------------
-- 11. SAVED PLANS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saved_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, plan_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_plans_user ON saved_plans (user_id);

-- ----------------------------------------------------------------------------
-- 12. FRIENDS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status friend_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT friends_not_self CHECK (requester_id <> addressee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_friends_pair_unique
  ON friends (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
CREATE INDEX IF NOT EXISTS idx_friends_requester ON friends (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friends_addressee ON friends (addressee_id, status);

-- ----------------------------------------------------------------------------
-- 13. PLAN INVITATIONS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plan_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  inviter_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  invitee_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  message text CHECK (message IS NULL OR char_length(message) <= 300),
  status invitation_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT inv_not_self CHECK (inviter_id <> invitee_id),
  UNIQUE (plan_id, invitee_id)
);

-- ----------------------------------------------------------------------------
-- 14. CONVERSATIONS (one outing group chat per plan)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL UNIQUE REFERENCES plans(id) ON DELETE CASCADE,
  title text NOT NULL,
  is_read_only boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 15. CONVERSATION MEMBERS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conversation_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  is_active boolean NOT NULL DEFAULT true,
  last_read_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  UNIQUE (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conv_members_user ON conversation_members (user_id, is_active);

-- ----------------------------------------------------------------------------
-- 16. MESSAGES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 2000),
  image_path text,
  message_type text NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'image', 'system')),
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_has_content CHECK (char_length(trim(body)) > 0 OR image_path IS NOT NULL OR is_deleted)
);

CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages (conversation_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 17. POLLS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question text NOT NULL CHECK (char_length(trim(question)) BETWEEN 3 AND 240),
  poll_category text NOT NULL DEFAULT 'other' CHECK (poll_category IN ('restaurant', 'movie', 'showtime', 'location', 'date', 'activity', 'other')),
  is_closed boolean NOT NULL DEFAULT false,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_polls_plan ON polls (plan_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 18. POLL OPTIONS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 120),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_poll_options_poll ON poll_options (poll_id, sort_order);

-- ----------------------------------------------------------------------------
-- 19. POLL VOTES (single-choice per user per poll)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id uuid NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_option ON poll_votes (option_id);

-- ----------------------------------------------------------------------------
-- 20. EXPENSES (strictly integer minor units — paise / cents)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  paid_by uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 140),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  category text NOT NULL DEFAULT 'food' CHECK (category IN ('food', 'tickets', 'transport', 'accommodation', 'shopping', 'activities', 'other')),
  split_method expense_split_method NOT NULL DEFAULT 'equal',
  expense_date date NOT NULL DEFAULT current_date,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 600),
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_plan ON expenses (plan_id, expense_date DESC) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by ON expenses (paid_by) WHERE NOT is_deleted;

-- ----------------------------------------------------------------------------
-- 21. EXPENSE SPLITS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS expense_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  share_minor bigint NOT NULL CHECK (share_minor >= 0),
  percentage_bps integer CHECK (percentage_bps IS NULL OR (percentage_bps >= 0 AND percentage_bps <= 10000)),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (expense_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_expense_splits_expense ON expense_splits (expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_splits_user ON expense_splits (user_id);

-- ----------------------------------------------------------------------------
-- 22. EXPENSE RECEIPTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS expense_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expense_receipts_expense ON expense_receipts (expense_id);

-- ----------------------------------------------------------------------------
-- 23. SETTLEMENTS (V1 record + audit trail; does NOT claim external UPI payment)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  to_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  status settlement_status NOT NULL DEFAULT 'pending',
  method_note text CHECK (method_note IS NULL OR char_length(method_note) <= 200),
  recorded_by uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  confirmed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT settlement_not_self CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS idx_settlements_plan ON settlements (plan_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_settlements_users ON settlements (from_user_id, to_user_id);

-- ----------------------------------------------------------------------------
-- 24. ATTENDANCE RECORDS (explicit confirmation — never auto-assumed)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status attendance_status NOT NULL,
  confirmed_by uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  note text CHECK (note IS NULL OR char_length(note) <= 400),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_user ON attendance_records (user_id, status);

-- ----------------------------------------------------------------------------
-- 25. REVIEWS (one review per reviewer per outing; prevents duplicates)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reviewee_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text CHECK (comment IS NULL OR char_length(comment) <= 600),
  review_scope text NOT NULL DEFAULT 'experience' CHECK (review_scope IN ('experience', 'companion')),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT review_not_self CHECK (reviewee_id IS NULL OR reviewer_id <> reviewee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_exp
  ON reviews (plan_id, reviewer_id) WHERE review_scope = 'experience';
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_unique_companion
  ON reviews (plan_id, reviewer_id, reviewee_id) WHERE review_scope = 'companion';
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON reviews (reviewee_id) WHERE reviewee_id IS NOT NULL AND NOT is_hidden;

-- ----------------------------------------------------------------------------
-- 26. USER BLOCKS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT block_not_self CHECK (blocker_id <> blocked_id),
  UNIQUE (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker ON user_blocks (blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON user_blocks (blocked_id);

-- ----------------------------------------------------------------------------
-- 27. REPORTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type report_target_type NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 100),
  details text CHECK (details IS NULL OR char_length(details) <= 1000),
  status report_status NOT NULL DEFAULT 'open',
  reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  resolution_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 28. DISPUTES (attendance, review, or settlement disputes)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_type dispute_target_type NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 5 AND 1000),
  status dispute_status NOT NULL DEFAULT 'open',
  reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  resolution_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disputes_status ON disputes (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 29. TRUSTED CONTACTS (Safety Centre)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS trusted_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 100),
  phone_number text NOT NULL CHECK (char_length(trim(phone_number)) BETWEEN 6 AND 24),
  relationship text CHECK (relationship IS NULL OR char_length(relationship) <= 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trusted_contacts_user ON trusted_contacts (user_id);

-- ----------------------------------------------------------------------------
-- 30. NOTIFICATIONS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  entity_type text,
  entity_id uuid,
  dedupe_key text,
  is_read boolean NOT NULL DEFAULT false,
  push_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_dedupe
  ON notifications (user_id, type, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (user_id) WHERE NOT is_read;

-- ----------------------------------------------------------------------------
-- 31. NOTIFICATION PREFERENCES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  push_enabled boolean NOT NULL DEFAULT true,
  join_updates boolean NOT NULL DEFAULT true,
  chat_messages boolean NOT NULL DEFAULT true,
  polls boolean NOT NULL DEFAULT true,
  expenses boolean NOT NULL DEFAULT true,
  plan_reminders boolean NOT NULL DEFAULT true,
  social_updates boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 32. USER DEVICES (Expo Push tokens)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  device_name text,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_devices_user ON user_devices (user_id) WHERE is_active;

-- ----------------------------------------------------------------------------
-- 33. VERIFICATION RECORDS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS verification_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  verification_type verification_type NOT NULL,
  status verification_status NOT NULL DEFAULT 'pending',
  provider text NOT NULL DEFAULT 'supabase_auth',
  provider_ref text,
  evidence_storage_path text,
  reviewed_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  review_note text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verification_user ON verification_records (user_id, verification_type);

-- ----------------------------------------------------------------------------
-- 34. ADMIN ROLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS admin_roles (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  role admin_role_type NOT NULL DEFAULT 'moderator',
  granted_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 35. AUDIT LOGS (append-only security & admin audit trail)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);

-- ----------------------------------------------------------------------------
-- ATTACH updated_at TRIGGERS
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'supported_cities', 'activity_categories', 'profiles', 'user_private_data',
    'user_privacy_settings', 'plans', 'plan_join_requests', 'friends',
    'plan_invitations', 'conversations', 'messages', 'polls', 'expenses',
    'settlements', 'attendance_records', 'reviews', 'reports', 'disputes',
    'trusted_contacts', 'notification_preferences', 'verification_records'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      t, t
    );
  END LOOP;
END $$;
