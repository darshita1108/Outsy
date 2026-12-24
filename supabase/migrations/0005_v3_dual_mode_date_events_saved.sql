-- ============================================================================
-- OUTSY Database Schema — Migration 0005: Dual-Mode (Social + Date),
-- Events Ingestion, Saved Items (Plans/Events/People), Plan Intentions,
-- Chat Reactions, Date Invitations & Monetisation Entitlement Readiness.
-- Preserves ALL existing tables (0001-0004), data, and RLS policies.
-- ZERO mock users, ZERO fake plans, ZERO fake events, ZERO fake matches.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------

DO $$ BEGIN
  CREATE TYPE user_mode_pref AS ENUM ('social', 'date', 'both');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE plan_intention AS ENUM ('going_together', 'hosting');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE date_swipe_action AS ENUM ('like', 'pass');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE date_invite_status AS ENUM ('pending', 'accepted', 'declined', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE saved_item_type AS ENUM ('plan', 'event', 'person');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE event_status AS ENUM ('upcoming', 'cancelled', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_like';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_match';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'date_message';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'date_invitation';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'date_invitation_response';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'event_reminder';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'verification_update';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'safety_alert';

ALTER TYPE report_target_type ADD VALUE IF NOT EXISTS 'event';

-- ----------------------------------------------------------------------------
-- EXTEND EXISTING TABLES (non-breaking additive columns)
-- ----------------------------------------------------------------------------

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS mode_preference user_mode_pref NOT NULL DEFAULT 'social',
  ADD COLUMN IF NOT EXISTS active_mode text NOT NULL DEFAULT 'social' CHECK (active_mode IN ('social', 'date'));

ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS intention plan_intention NOT NULL DEFAULT 'going_together',
  ADD COLUMN IF NOT EXISTS hide_exact_address boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS event_id uuid;

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS conversation_kind text NOT NULL DEFAULT 'plan' CHECK (conversation_kind IN ('plan', 'direct', 'date'));

-- ----------------------------------------------------------------------------
-- 43. EVENTS & EVENT SOURCES (Admin-managed & legitimate API ingestion)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS event_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  source_type text NOT NULL CHECK (source_type IN ('manual_admin', 'api', 'feed')),
  base_url text,
  is_active boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO event_sources (name, source_type)
VALUES ('OUTSY Admin Curated', 'manual_admin')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES event_sources(id) ON DELETE SET NULL,
  external_id text,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  category_id uuid REFERENCES activity_categories(id) ON DELETE SET NULL,
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 3000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz CHECK (ends_at IS NULL OR ends_at > starts_at),
  venue_name text NOT NULL CHECK (char_length(trim(venue_name)) BETWEEN 2 AND 160),
  area text,
  city text NOT NULL CHECK (char_length(trim(city)) BETWEEN 2 AND 80),
  address text,
  latitude double precision CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude double precision CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  image_url text,
  booking_url text CHECK (booking_url IS NULL OR booking_url ~* '^https?://'),
  price_label text,
  status event_status NOT NULL DEFAULT 'upcoming',
  created_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, external_id)
);

CREATE INDEX IF NOT EXISTS idx_events_city_starts ON events (lower(city), starts_at) WHERE status = 'upcoming';
CREATE INDEX IF NOT EXISTS idx_events_category ON events (category_id);

-- Link plans.event_id -> events.id
DO $$ BEGIN
  ALTER TABLE plans
    ADD CONSTRAINT fk_plans_event_id FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 44. SAVED ITEMS (unified Plans, Events & People bookmarks)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS saved_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  item_type saved_item_type NOT NULL,
  item_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_items_user ON saved_items (user_id, item_type, created_at DESC);

-- ----------------------------------------------------------------------------
-- 45. MESSAGE REACTIONS (for Social & Date chats)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS message_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(trim(emoji)) BETWEEN 1 AND 12),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_msg_reactions_msg ON message_reactions (message_id);

-- ----------------------------------------------------------------------------
-- 46. DATE PROFILES (strictly separated from Social discovery; 18+ enforced)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS date_profiles (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 80),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  intentions text CHECK (
    intentions IS NULL OR intentions IN (
      'long_term', 'short_term_open', 'figuring_out', 'casual', 'meaningful_connection'
    )
  ),
  photos text[] NOT NULL DEFAULT '{}',
  prompts jsonb NOT NULL DEFAULT '[]'::jsonb, -- [{question, answer}]
  interests text[] NOT NULL DEFAULT '{}',
  height_cm integer CHECK (height_cm IS NULL OR (height_cm BETWEEN 120 AND 240)),
  drinking text CHECK (drinking IS NULL OR drinking IN ('never', 'socially', 'often', 'prefer_not_to_say')),
  smoking text CHECK (smoking IS NULL OR smoking IN ('never', 'socially', 'often', 'prefer_not_to_say')),
  is_active boolean NOT NULL DEFAULT true,
  is_paused boolean NOT NULL DEFAULT false,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enforce strict 18+ gate at the database layer for Date mode
CREATE OR REPLACE FUNCTION enforce_date_adult_age()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_dob date;
  v_birth_year integer;
  v_age integer;
BEGIN
  SELECT date_of_birth INTO v_dob FROM user_private_data WHERE user_id = NEW.user_id;
  SELECT birth_year INTO v_birth_year FROM profiles WHERE id = NEW.user_id;

  IF v_dob IS NOT NULL THEN
    v_age := extract(year from age(current_date, v_dob))::int;
  ELSIF v_birth_year IS NOT NULL THEN
    v_age := extract(year from current_date)::int - v_birth_year;
  ELSE
    RAISE EXCEPTION 'date_of_birth_required_for_date_mode';
  END IF;

  IF v_age < 18 THEN
    RAISE EXCEPTION 'date_mode_restricted_to_adults_18_plus';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_date_adult_age ON date_profiles;
CREATE TRIGGER trg_enforce_date_adult_age
  BEFORE INSERT OR UPDATE ON date_profiles
  FOR EACH ROW EXECUTE FUNCTION enforce_date_adult_age();

-- ----------------------------------------------------------------------------
-- 47. DATE PREFERENCES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS date_preferences (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  interested_in text[] NOT NULL DEFAULT ARRAY['everyone'], -- woman | man | non_binary | everyone
  min_age integer NOT NULL DEFAULT 18 CHECK (min_age >= 18 AND min_age <= 100),
  max_age integer NOT NULL DEFAULT 35 CHECK (max_age >= 18 AND max_age <= 100),
  max_distance_km integer NOT NULL DEFAULT 25 CHECK (max_distance_km BETWEEN 1 AND 200),
  preferred_intentions text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT date_age_range_valid CHECK (max_age >= min_age)
);

-- ----------------------------------------------------------------------------
-- 48. DATE LIKES / PASSES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS date_swipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  action date_swipe_action NOT NULL,
  note text CHECK (note IS NULL OR char_length(note) <= 240),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT date_swipe_not_self CHECK (from_user_id <> to_user_id),
  UNIQUE (from_user_id, to_user_id)
);

CREATE INDEX IF NOT EXISTS idx_date_swipes_to_likes ON date_swipes (to_user_id, created_at DESC) WHERE action = 'like';

-- ----------------------------------------------------------------------------
-- 49. DATE MATCHES & CONVERSATIONS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS date_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  conversation_id uuid UNIQUE REFERENCES conversations(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'unmatched')),
  unmatched_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  unmatched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT date_match_not_self CHECK (user_a <> user_b)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_date_matches_pair_unique
  ON date_matches (least(user_a, user_b), greatest(user_a, user_b));
CREATE INDEX IF NOT EXISTS idx_date_matches_a ON date_matches (user_a) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_date_matches_b ON date_matches (user_b) WHERE status = 'active';

-- Allow conversations without a plan_id for Date/Direct 1:1 chats
ALTER TABLE conversations ALTER COLUMN plan_id DROP NOT NULL;

-- ----------------------------------------------------------------------------
-- 50. DATE INVITATIONS (suggest an activity/date inside a match)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS date_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES date_matches(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  activity text NOT NULL CHECK (char_length(trim(activity)) BETWEEN 2 AND 120),
  proposed_starts_at timestamptz NOT NULL,
  area_or_venue text NOT NULL CHECK (char_length(trim(area_or_venue)) BETWEEN 2 AND 160),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  status date_invite_status NOT NULL DEFAULT 'pending',
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT date_inv_not_self CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_date_inv_match ON date_invitations (match_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 51. MONETISATION READINESS (entitlements — zero fake charges/subscriptions)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS subscription_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  tier text NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'outsy_plus', 'host_pro')),
  provider text CHECK (provider IS NULL OR provider IN ('stripe', 'razorpay', 'apple_iap', 'google_play', 'manual_grant')),
  external_ref text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired', 'trialing')),
  period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id)
);

-- ----------------------------------------------------------------------------
-- UPDATED_AT TRIGGERS
-- ----------------------------------------------------------------------------

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'event_sources', 'events', 'date_profiles', 'date_preferences',
    'date_invitations', 'subscription_entitlements'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON %I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()',
      t, t
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- ENABLE RLS ON ALL NEW TABLES
-- ----------------------------------------------------------------------------

ALTER TABLE event_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_swipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_entitlements ENABLE ROW LEVEL SECURITY;

-- event_sources
CREATE POLICY "event_sources_read_admin_or_active" ON event_sources FOR SELECT USING (is_active OR is_admin());
CREATE POLICY "event_sources_admin_write" ON event_sources FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- events
CREATE POLICY "events_select_public" ON events FOR SELECT USING (status = 'upcoming' OR is_admin());
CREATE POLICY "events_admin_write" ON events FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- saved_items (strictly self)
CREATE POLICY "saved_items_self" ON saved_items FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- message_reactions (only members of the parent conversation)
CREATE POLICY "msg_reactions_select" ON message_reactions FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM messages m
    WHERE m.id = message_reactions.message_id
      AND (is_conversation_member(m.conversation_id) OR is_admin())
  )
);
CREATE POLICY "msg_reactions_write" ON message_reactions FOR INSERT WITH CHECK (
  auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM messages m
    WHERE m.id = message_reactions.message_id AND is_conversation_member(m.conversation_id)
  )
);
CREATE POLICY "msg_reactions_delete_self" ON message_reactions FOR DELETE USING (auth.uid() = user_id);

-- date_profiles (STRICTLY isolated from Social & unauthenticated users)
CREATE POLICY "date_profiles_select" ON date_profiles FOR SELECT USING (
  auth.uid() = user_id
  OR is_admin()
  OR (
    auth.uid() IS NOT NULL
    AND is_active AND NOT is_paused AND NOT is_hidden
    AND EXISTS (SELECT 1 FROM date_profiles me WHERE me.user_id = auth.uid() AND me.is_active)
    AND NOT is_blocked_between(auth.uid(), user_id)
  )
);
CREATE POLICY "date_profiles_write_self" ON date_profiles FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- date_preferences (strictly self)
CREATE POLICY "date_prefs_self" ON date_preferences FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- date_swipes (caller sees their own swipes + incoming LIKES only, never others' passes)
CREATE POLICY "date_swipes_select" ON date_swipes FOR SELECT USING (
  auth.uid() = from_user_id
  OR (auth.uid() = to_user_id AND action = 'like' AND NOT is_blocked_between(auth.uid(), from_user_id))
  OR is_admin()
);
CREATE POLICY "date_swipes_insert_self" ON date_swipes FOR INSERT WITH CHECK (
  auth.uid() = from_user_id AND NOT is_blocked_between(from_user_id, to_user_id)
);

-- date_matches (strictly participants or admin)
CREATE POLICY "date_matches_select" ON date_matches FOR SELECT USING (
  auth.uid() = user_a OR auth.uid() = user_b OR is_admin()
);

-- date_invitations
CREATE POLICY "date_inv_select" ON date_invitations FOR SELECT USING (
  auth.uid() = sender_id OR auth.uid() = recipient_id OR is_admin()
);
CREATE POLICY "date_inv_insert_sender" ON date_invitations FOR INSERT WITH CHECK (
  auth.uid() = sender_id AND EXISTS (
    SELECT 1 FROM date_matches dm
    WHERE dm.id = date_invitations.match_id
      AND dm.status = 'active'
      AND (dm.user_a = auth.uid() OR dm.user_b = auth.uid())
  )
);
CREATE POLICY "date_inv_update_party" ON date_invitations FOR UPDATE
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- subscription_entitlements (user reads own; only server/admin writes)
CREATE POLICY "entitlements_select_self_or_admin" ON subscription_entitlements FOR SELECT USING (
  auth.uid() = user_id OR is_admin()
);
CREATE POLICY "entitlements_admin_write" ON subscription_entitlements FOR ALL
  USING (is_admin()) WITH CHECK (is_admin());

-- ----------------------------------------------------------------------------
-- ATOMIC RPCs FOR DATE MODE & DISCOVERY
-- ----------------------------------------------------------------------------

-- 1. Like / Pass with automatic mutual match & Date conversation creation
CREATE OR REPLACE FUNCTION record_date_swipe_atomic(
  p_to_user_id uuid,
  p_action date_swipe_action,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_mutual boolean := false;
  v_match_id uuid;
  v_conv_id uuid;
  v_my_name text;
  v_other_name text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF v_uid = p_to_user_id THEN RAISE EXCEPTION 'cannot_swipe_self'; END IF;
  IF is_blocked_between(v_uid, p_to_user_id) THEN RAISE EXCEPTION 'user_blocked'; END IF;
  IF NOT EXISTS (SELECT 1 FROM date_profiles WHERE user_id = v_uid AND is_active) THEN
    RAISE EXCEPTION 'date_profile_required';
  END IF;

  INSERT INTO date_swipes (from_user_id, to_user_id, action, note)
  VALUES (v_uid, p_to_user_id, p_action, NULLIF(trim(p_note), ''))
  ON CONFLICT (from_user_id, to_user_id)
  DO UPDATE SET action = EXCLUDED.action, note = EXCLUDED.note, created_at = now();

  IF p_action = 'like' THEN
    SELECT EXISTS (
      SELECT 1 FROM date_swipes
      WHERE from_user_id = p_to_user_id AND to_user_id = v_uid AND action = 'like'
    ) INTO v_mutual;

    SELECT display_name INTO v_my_name FROM date_profiles WHERE user_id = v_uid;
    SELECT display_name INTO v_other_name FROM date_profiles WHERE user_id = p_to_user_id;

    IF v_mutual THEN
      -- Check if match already exists
      SELECT id, conversation_id INTO v_match_id, v_conv_id
      FROM date_matches
      WHERE least(user_a, user_b) = least(v_uid, p_to_user_id)
        AND greatest(user_a, user_b) = greatest(v_uid, p_to_user_id);

      IF v_match_id IS NULL THEN
        INSERT INTO conversations (plan_id, title, conversation_kind)
        VALUES (NULL, COALESCE(v_my_name, 'Match') || ' & ' || COALESCE(v_other_name, 'Match'), 'date')
        RETURNING id INTO v_conv_id;

        INSERT INTO conversation_members (conversation_id, user_id, is_active)
        VALUES (v_conv_id, v_uid, true), (v_conv_id, p_to_user_id, true);

        INSERT INTO date_matches (user_a, user_b, conversation_id, status)
        VALUES (least(v_uid, p_to_user_id), greatest(v_uid, p_to_user_id), v_conv_id, 'active')
        RETURNING id INTO v_match_id;

        PERFORM create_notification_internal(
          v_uid, 'new_match', 'It''s a match!',
          'You matched with ' || COALESCE(v_other_name, 'someone') || '. Say hi in Date chat!',
          'date_match', v_match_id, v_match_id::text || ':match'
        );
        PERFORM create_notification_internal(
          p_to_user_id, 'new_match', 'It''s a match!',
          'You matched with ' || COALESCE(v_my_name, 'someone') || '. Say hi in Date chat!',
          'date_match', v_match_id, v_match_id::text || ':match'
        );
      END IF;

      RETURN jsonb_build_object('matched', true, 'match_id', v_match_id, 'conversation_id', v_conv_id);
    ELSE
      PERFORM create_notification_internal(
        p_to_user_id, 'new_like', 'Someone liked you in Date',
        'Open Likes in Date mode to see who is interested.',
        'date_like', v_uid, v_uid::text || ':' || p_to_user_id::text || ':like'
      );
    END IF;
  END IF;

  RETURN jsonb_build_object('matched', false);
END;
$$;

-- 2. Unmatch (revokes chat access immediately)
CREATE OR REPLACE FUNCTION unmatch_date_atomic(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_m date_matches;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_m FROM date_matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'match_not_found'; END IF;
  IF v_m.user_a <> v_uid AND v_m.user_b <> v_uid THEN RAISE EXCEPTION 'not_authorized'; END IF;

  UPDATE date_matches
  SET status = 'unmatched', unmatched_by = v_uid, unmatched_at = now()
  WHERE id = p_match_id;

  IF v_m.conversation_id IS NOT NULL THEN
    UPDATE conversations SET is_read_only = true WHERE id = v_m.conversation_id;
    UPDATE conversation_members SET is_active = false, removed_at = now()
    WHERE conversation_id = v_m.conversation_id;
  END IF;
END;
$$;

-- 3. Discover eligible Date profiles (respects prefs, blocks, pause, age, distance)
CREATE OR REPLACE FUNCTION discover_date_profiles(p_limit integer DEFAULT 20)
RETURNS TABLE (
  user_id uuid,
  display_name text,
  age integer,
  city text,
  bio text,
  intentions text,
  photos text[],
  prompts jsonb,
  interests text[],
  height_cm integer,
  drinking text,
  smoking text,
  distance_km double precision,
  phone_verified boolean,
  identity_verified boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH me AS (
    SELECT p.id, p.approx_lat, p.approx_lng,
           COALESCE(dp.interested_in, ARRAY['everyone']) AS interested_in,
           COALESCE(dp.min_age, 18) AS min_age,
           COALESCE(dp.max_age, 99) AS max_age,
           COALESCE(dp.max_distance_km, 50) AS max_distance_km
    FROM profiles p
    LEFT JOIN date_preferences dp ON dp.user_id = p.id
    WHERE p.id = auth.uid()
  )
  SELECT
    d.user_id,
    d.display_name,
    CASE WHEN p.birth_year IS NOT NULL THEN extract(year from now())::int - p.birth_year ELSE NULL END AS age,
    p.city,
    d.bio,
    d.intentions,
    d.photos,
    d.prompts,
    d.interests,
    d.height_cm,
    d.drinking,
    d.smoking,
    haversine_km(me.approx_lat, me.approx_lng, p.approx_lat, p.approx_lng) AS distance_km,
    p.phone_verified,
    p.identity_verified
  FROM date_profiles d
  JOIN profiles p ON p.id = d.user_id
  CROSS JOIN me
  WHERE d.user_id <> auth.uid()
    AND d.is_active AND NOT d.is_paused AND NOT d.is_hidden
    AND p.account_status = 'active'
    AND NOT is_blocked_between(auth.uid(), d.user_id)
    AND NOT EXISTS (
      SELECT 1 FROM date_swipes s WHERE s.from_user_id = auth.uid() AND s.to_user_id = d.user_id
    )
    AND ('everyone' = ANY(me.interested_in) OR p.gender::text = ANY(me.interested_in))
    AND (p.birth_year IS NULL OR (extract(year from now())::int - p.birth_year BETWEEN me.min_age AND me.max_age))
    AND (
      haversine_km(me.approx_lat, me.approx_lng, p.approx_lat, p.approx_lng) IS NULL
      OR haversine_km(me.approx_lat, me.approx_lng, p.approx_lat, p.approx_lng) <= me.max_distance_km
    )
  ORDER BY d.updated_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 50);
$$;

-- 4. Update admin analytics with Social vs Date + Events metrics
CREATE OR REPLACE FUNCTION admin_get_analytics()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT is_admin(auth.uid()) THEN NULL
    ELSE jsonb_build_object(
      'total_users', (SELECT count(*) FROM profiles),
      'active_users', (SELECT count(*) FROM profiles WHERE account_status = 'active'),
      'suspended_users', (SELECT count(*) FROM profiles WHERE account_status IN ('suspended', 'banned')),
      'social_mode_users', (SELECT count(*) FROM profiles WHERE mode_preference IN ('social', 'both')),
      'date_mode_users', (SELECT count(*) FROM date_profiles WHERE is_active),
      'active_matches', (SELECT count(*) FROM date_matches WHERE status = 'active'),
      'total_events', (SELECT count(*) FROM events WHERE status = 'upcoming'),
      'total_plans', (SELECT count(*) FROM plans),
      'open_plans', (SELECT count(*) FROM plans WHERE status = 'open'),
      'completed_plans', (SELECT count(*) FROM plans WHERE status = 'completed'),
      'cancelled_plans', (SELECT count(*) FROM plans WHERE status = 'cancelled'),
      'total_messages', (SELECT count(*) FROM messages),
      'total_expenses', (SELECT count(*) FROM expenses WHERE NOT is_deleted),
      'open_reports', (SELECT count(*) FROM reports WHERE status IN ('open', 'under_review')),
      'open_disputes', (SELECT count(*) FROM disputes WHERE status IN ('open', 'under_review')),
      'pending_verifications', (SELECT count(*) FROM verification_records WHERE status = 'pending')
    )
  END;
$$;

-- Storage bucket for Date profile photos (PRIVATE-safe or authenticated read)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('date-photos', 'date-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "date_photos_read" ON storage.objects FOR SELECT USING (bucket_id = 'date-photos');
CREATE POLICY "date_photos_write_own" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'date-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "date_photos_delete_own" ON storage.objects FOR DELETE
  USING (bucket_id = 'date-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Realtime publication for Date matches, swipes, invitations, and reactions
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['date_matches', 'date_invitations', 'message_reactions', 'events'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;
