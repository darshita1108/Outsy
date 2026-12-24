-- ============================================================================
-- OUTSY Database Schema — Migration 0004: V2 Product Architecture Upgrade
-- Adds: Professional details (opt-in), Plan preferences, Waitlist & Group
-- Builder, Voice Vibe, Voice Join Requests, Message Attachments (voice/image),
-- Plan Memories, Search History, Hyderabad/Pune launch priority, search_plans_v2.
-- Preserves all existing tables, data, and RLS policies intact.
-- ZERO mock users, ZERO fake plans.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUM EXTENSIONS
-- ----------------------------------------------------------------------------

ALTER TYPE join_request_status ADD VALUE IF NOT EXISTS 'waitlisted';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'waitlisted';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_voice_message';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'group_confirmed';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'plan_memory_added';

-- ----------------------------------------------------------------------------
-- EXTEND EXISTING TABLES (non-breaking additive columns)
-- ----------------------------------------------------------------------------

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS preferred_areas text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS new_to_city boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS social_goals text[] NOT NULL DEFAULT '{}';

ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS area text,
  ADD COLUMN IF NOT EXISTS min_participants integer NOT NULL DEFAULT 2 CHECK (min_participants >= 2),
  ADD COLUMN IF NOT EXISTS flexible_time boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS activity_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE plan_join_requests
  ADD COLUMN IF NOT EXISTS waitlisted_at timestamptz;

ALTER TABLE messages
  DROP CONSTRAINT IF EXISTS message_has_content;
ALTER TABLE messages
  DROP CONSTRAINT IF EXISTS messages_message_type_check;
ALTER TABLE messages
  ADD CONSTRAINT messages_message_type_check
    CHECK (message_type IN ('text', 'image', 'audio', 'system'));
ALTER TABLE messages
  ADD CONSTRAINT message_has_content
    CHECK (char_length(trim(body)) > 0 OR image_path IS NOT NULL OR message_type IN ('audio', 'system') OR is_deleted);

-- Prioritize Hyderabad & Pune as initial launch cities (reference geography only)
INSERT INTO supported_cities (name, state, country, currency, latitude, longitude, sort_order)
VALUES
  ('Hyderabad', 'Telangana', 'India', 'INR', 17.3850, 78.4867, 1),
  ('Pune', 'Maharashtra', 'India', 'INR', 18.5204, 73.8567, 2)
ON CONFLICT (name) DO UPDATE SET sort_order = EXCLUDED.sort_order;

UPDATE supported_cities SET sort_order = 3 WHERE name = 'Bengaluru';
UPDATE supported_cities SET sort_order = 4 WHERE name = 'Mumbai';
UPDATE supported_cities SET sort_order = 5 WHERE name = 'Delhi NCR';
UPDATE supported_cities SET sort_order = 6 WHERE name = 'Chennai';

-- ----------------------------------------------------------------------------
-- 36. USER PROFESSIONAL DETAILS (strictly optional & opt-in visibility)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_professional_details (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  occupation text CHECK (occupation IS NULL OR char_length(occupation) <= 100),
  industry text CHECK (industry IS NULL OR char_length(industry) <= 100),
  company text CHECK (company IS NULL OR char_length(company) <= 120),
  professional_category text CHECK (
    professional_category IS NULL OR professional_category IN (
      'student', 'working_professional', 'entrepreneur', 'freelancer',
      'doctor', 'engineer', 'designer', 'finance', 'marketing',
      'education', 'healthcare', 'technology', 'other'
    )
  ),
  experience_range text CHECK (
    experience_range IS NULL OR experience_range IN ('student', '0_2', '2_5', '5_10', '10_plus')
  ),
  show_occupation boolean NOT NULL DEFAULT false,
  show_company boolean NOT NULL DEFAULT false,
  allow_in_discovery boolean NOT NULL DEFAULT false,
  company_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Guard company_verified so users cannot self-verify employment
CREATE OR REPLACE FUNCTION guard_professional_system_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT is_admin(auth.uid()) THEN
    IF NEW.company_verified IS DISTINCT FROM OLD.company_verified THEN
      RAISE EXCEPTION 'cannot_modify_company_verified';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_professional_columns ON user_professional_details;
CREATE TRIGGER trg_guard_professional_columns
  BEFORE UPDATE ON user_professional_details
  FOR EACH ROW EXECUTE FUNCTION guard_professional_system_columns();

-- ----------------------------------------------------------------------------
-- 37. PLAN PREFERENCES (Step 7: Who would you like to join?)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plan_preferences (
  plan_id uuid PRIMARY KEY REFERENCES plans(id) ON DELETE CASCADE,
  prefer_similar_age boolean NOT NULL DEFAULT false,
  preferred_professions text[] NOT NULL DEFAULT '{}',
  preferred_industries text[] NOT NULL DEFAULT '{}',
  prefer_new_to_city boolean NOT NULL DEFAULT false,
  prefer_shared_interests boolean NOT NULL DEFAULT true,
  prefer_experienced boolean NOT NULL DEFAULT false,
  preferred_social_styles text[] NOT NULL DEFAULT '{}',
  preferred_distance_km double precision CHECK (preferred_distance_km IS NULL OR preferred_distance_km > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 38. VOICE PROFILES (optional 15–30s Voice Vibe intro)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS voice_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  duration_ms integer NOT NULL CHECK (duration_ms BETWEEN 1000 AND 35000),
  waveform jsonb NOT NULL DEFAULT '[]'::jsonb,
  transcript text CHECK (transcript IS NULL OR char_length(transcript) <= 600),
  mime_type text NOT NULL CHECK (mime_type IN ('audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 3145728),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 39. VOICE JOIN REQUESTS (optional voice note attached to a join request)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS voice_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  join_request_id uuid NOT NULL UNIQUE REFERENCES plan_join_requests(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  duration_ms integer NOT NULL CHECK (duration_ms BETWEEN 1000 AND 35000),
  waveform jsonb NOT NULL DEFAULT '[]'::jsonb,
  transcript text CHECK (transcript IS NULL OR char_length(transcript) <= 600),
  mime_type text NOT NULL CHECK (mime_type IN ('audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 3145728),
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_join_req_plan ON voice_join_requests (plan_id);

-- ----------------------------------------------------------------------------
-- 40. MESSAGE ATTACHMENTS (voice notes + images inside group chats)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS message_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  attachment_type text NOT NULL CHECK (attachment_type IN ('image', 'audio')),
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 8388608),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms BETWEEN 500 AND 120000),
  waveform jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_msg_attachments_msg ON message_attachments (message_id);

-- ----------------------------------------------------------------------------
-- 41. PLAN MEMORIES (post-outing shared photos & captions)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS plan_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  caption text CHECK (caption IS NULL OR char_length(caption) <= 300),
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_plan_memories_plan ON plan_memories (plan_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 42. SEARCH HISTORY (user-private recent searches)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  query text NOT NULL CHECK (char_length(trim(query)) BETWEEN 1 AND 120),
  city text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_search_history_user ON search_history (user_id, created_at DESC);

-- Attach updated_at triggers
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_professional_details', 'plan_preferences', 'voice_profiles'] LOOP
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

ALTER TABLE user_professional_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_history ENABLE ROW LEVEL SECURITY;

-- user_professional_details (strictly opt-in!)
CREATE POLICY "prof_details_select" ON user_professional_details FOR SELECT USING (
  auth.uid() = user_id
  OR is_admin()
  OR (allow_in_discovery = true AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), user_id)))
);
CREATE POLICY "prof_details_write_self" ON user_professional_details FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- plan_preferences
CREATE POLICY "plan_prefs_select" ON plan_preferences FOR SELECT USING (
  is_admin()
  OR is_plan_host(plan_id)
  OR is_plan_participant(plan_id)
  OR EXISTS (SELECT 1 FROM plans p WHERE p.id = plan_preferences.plan_id AND p.visibility = 'public')
);
CREATE POLICY "plan_prefs_write_host" ON plan_preferences FOR ALL
  USING (is_plan_host(plan_id) OR is_admin())
  WITH CHECK (is_plan_host(plan_id) OR is_admin());

-- voice_profiles
CREATE POLICY "voice_profiles_select" ON voice_profiles FOR SELECT USING (
  auth.uid() = user_id
  OR is_admin()
  OR (NOT is_hidden AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), user_id)))
);
CREATE POLICY "voice_profiles_write_self" ON voice_profiles FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- voice_join_requests (PRIVATE: only sender, plan host, or admin)
CREATE POLICY "voice_join_select" ON voice_join_requests FOR SELECT USING (
  auth.uid() = sender_id OR is_plan_host(plan_id) OR is_admin()
);
CREATE POLICY "voice_join_insert_sender" ON voice_join_requests FOR INSERT WITH CHECK (
  auth.uid() = sender_id
);
CREATE POLICY "voice_join_delete_sender_or_admin" ON voice_join_requests FOR DELETE USING (
  auth.uid() = sender_id OR is_admin()
);

-- message_attachments (strictly conversation members!)
CREATE POLICY "msg_attach_select" ON message_attachments FOR SELECT USING (
  is_conversation_member(conversation_id) OR is_admin()
);
CREATE POLICY "msg_attach_insert" ON message_attachments FOR INSERT WITH CHECK (
  is_conversation_member(conversation_id)
);

-- plan_memories
CREATE POLICY "memories_select" ON plan_memories FOR SELECT USING (
  is_plan_participant(plan_id) OR is_admin() OR (is_public = true AND auth.uid() IS NOT NULL)
);
CREATE POLICY "memories_insert_participant" ON plan_memories FOR INSERT WITH CHECK (
  auth.uid() = user_id AND is_plan_participant(plan_id)
);
CREATE POLICY "memories_delete_owner_or_admin" ON plan_memories FOR DELETE USING (
  auth.uid() = user_id OR is_admin()
);

-- search_history (strictly self-only!)
CREATE POLICY "search_history_self" ON search_history FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- NEW STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('voice-profiles', 'voice-profiles', false, 3145728, ARRAY['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav']),
  ('voice-notes', 'voice-notes', false, 3145728, ARRAY['audio/m4a', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/wav']),
  ('memories', 'memories', false, 8388608, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "voice_profiles_storage_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'voice-profiles' AND auth.uid() IS NOT NULL);
CREATE POLICY "voice_profiles_storage_write" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'voice-profiles' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "voice_profiles_storage_delete" ON storage.objects FOR DELETE
  USING (bucket_id = 'voice-profiles' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "voice_notes_storage_read" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'voice-notes'
    AND (
      is_admin()
      OR auth.uid()::text = (storage.foldername(name))[2]
      OR is_plan_host(((storage.foldername(name))[1])::uuid)
    )
  );
CREATE POLICY "voice_notes_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'voice-notes'
    AND auth.uid()::text = (storage.foldername(name))[2]
  );

CREATE POLICY "memories_storage_read" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'memories'
    AND (is_admin() OR is_plan_participant(((storage.foldername(name))[1])::uuid))
  );
CREATE POLICY "memories_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'memories'
    AND is_plan_participant(((storage.foldername(name))[1])::uuid)
  );

-- ----------------------------------------------------------------------------
-- V2 TRANSACTION-SAFE RPCs: WAITLIST, GROUP BUILDER, HOST INTERESTED LIST
-- ----------------------------------------------------------------------------

-- Waitlist-aware review RPC
CREATE OR REPLACE FUNCTION review_join_request_v2(p_request_id uuid, p_decision text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req plan_join_requests;
  v_plan plans;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF p_decision IN ('approved', 'rejected') THEN
    RETURN review_join_request_atomic(p_request_id, p_decision);
  END IF;
  IF p_decision <> 'waitlisted' THEN RAISE EXCEPTION 'invalid_decision'; END IF;

  SELECT * INTO v_req FROM plan_join_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'request_not_found'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = v_req.plan_id;
  IF v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE plan_join_requests
  SET status = 'waitlisted', waitlisted_at = now(), reviewed_by = v_uid, reviewed_at = now()
  WHERE id = p_request_id;

  PERFORM create_notification_internal(
    v_req.user_id, 'waitlisted', 'Added to waitlist',
    'You are on the waitlist for ' || v_plan.title || '. We will notify you if a spot opens.',
    'plan', v_plan.id, v_req.id::text || ':waitlisted'
  );

  RETURN jsonb_build_object('decision', 'waitlisted', 'plan_id', v_plan.id);
END;
$$;

-- Group Builder: host confirms multiple selected interested users atomically
CREATE OR REPLACE FUNCTION build_group_atomic(
  p_plan_id uuid,
  p_approve_user_ids uuid[] DEFAULT '{}',
  p_waitlist_user_ids uuid[] DEFAULT '{}',
  p_reject_user_ids uuid[] DEFAULT '{}'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
  v_conv_id uuid;
  v_remaining integer;
  v_target uuid;
  v_approved_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan_not_found'; END IF;
  IF v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;

  v_remaining := v_plan.max_participants - v_plan.current_participants;
  IF COALESCE(array_length(p_approve_user_ids, 1), 0) > v_remaining THEN
    RAISE EXCEPTION 'selection_exceeds_capacity';
  END IF;

  SELECT id INTO v_conv_id FROM conversations WHERE plan_id = p_plan_id;

  -- Approve selected
  IF p_approve_user_ids IS NOT NULL THEN
    FOREACH v_target IN ARRAY p_approve_user_ids LOOP
      UPDATE plan_join_requests
      SET status = 'approved', reviewed_by = v_uid, reviewed_at = now()
      WHERE plan_id = p_plan_id AND user_id = v_target AND status IN ('pending', 'waitlisted');

      INSERT INTO plan_participants (plan_id, user_id, role, status, joined_at, left_at)
      VALUES (p_plan_id, v_target, 'member', 'active', now(), NULL)
      ON CONFLICT (plan_id, user_id)
      DO UPDATE SET status = 'active', joined_at = now(), left_at = NULL;

      IF v_conv_id IS NOT NULL THEN
        INSERT INTO conversation_members (conversation_id, user_id, is_active, removed_at)
        VALUES (v_conv_id, v_target, true, NULL)
        ON CONFLICT (conversation_id, user_id)
        DO UPDATE SET is_active = true, removed_at = NULL;
      END IF;

      PERFORM create_notification_internal(
        v_target, 'group_confirmed', 'You are in the group!',
        'The host selected you for ' || v_plan.title || '. Open chat to coordinate!',
        'plan', p_plan_id, p_plan_id::text || ':' || v_target::text || ':group_confirmed'
      );
      v_approved_count := v_approved_count + 1;
    END LOOP;
  END IF;

  -- Waitlist selected
  IF p_waitlist_user_ids IS NOT NULL THEN
    FOREACH v_target IN ARRAY p_waitlist_user_ids LOOP
      UPDATE plan_join_requests
      SET status = 'waitlisted', waitlisted_at = now(), reviewed_by = v_uid, reviewed_at = now()
      WHERE plan_id = p_plan_id AND user_id = v_target AND status = 'pending';

      PERFORM create_notification_internal(
        v_target, 'waitlisted', 'Added to waitlist',
        'You are on the waitlist for ' || v_plan.title,
        'plan', p_plan_id, p_plan_id::text || ':' || v_target::text || ':waitlisted'
      );
    END LOOP;
  END IF;

  -- Reject selected
  IF p_reject_user_ids IS NOT NULL THEN
    FOREACH v_target IN ARRAY p_reject_user_ids LOOP
      UPDATE plan_join_requests
      SET status = 'rejected', reviewed_by = v_uid, reviewed_at = now()
      WHERE plan_id = p_plan_id AND user_id = v_target AND status IN ('pending', 'waitlisted');
    END LOOP;
  END IF;

  UPDATE plans
  SET current_participants = (
        SELECT count(*) FROM plan_participants WHERE plan_id = p_plan_id AND status = 'active'
      ),
      status = CASE
        WHEN (SELECT count(*) FROM plan_participants WHERE plan_id = p_plan_id AND status = 'active') >= max_participants
          THEN 'closed'::plan_status
        ELSE status
      END
  WHERE id = p_plan_id
  RETURNING * INTO v_plan;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'plan.group_built', 'plan', p_plan_id, jsonb_build_object('approved', v_approved_count));

  RETURN jsonb_build_object(
    'approved_count', v_approved_count,
    'current_participants', v_plan.current_participants,
    'status', v_plan.status
  );
END;
$$;

-- Host-only Interested People RPC (respects privacy & opt-in professional flags)
CREATE OR REPLACE FUNCTION get_interested_people_for_host(p_plan_id uuid)
RETURNS TABLE (
  request_id uuid,
  user_id uuid,
  status join_request_status,
  note text,
  created_at timestamptz,
  full_name text,
  age integer,
  city text,
  avatar_url text,
  bio text,
  preferred_group_size group_size_pref,
  social_preferences text[],
  new_to_city boolean,
  phone_verified boolean,
  identity_verified boolean,
  distance_from_venue_km double precision,
  occupation text,
  industry text,
  professional_category text,
  interests text[],
  confirmed_attended integer,
  no_shows integer,
  voice_profile_path text,
  voice_profile_duration_ms integer,
  voice_profile_waveform jsonb,
  voice_note_path text,
  voice_note_duration_ms integer,
  voice_note_waveform jsonb
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    r.id,
    r.user_id,
    r.status,
    r.note,
    r.created_at,
    p.full_name,
    CASE WHEN COALESCE(ps.show_age, true) AND p.birth_year IS NOT NULL
         THEN extract(year from now())::int - p.birth_year ELSE NULL END,
    CASE WHEN COALESCE(ps.show_city, true) THEN p.city ELSE NULL END,
    p.avatar_url,
    p.bio,
    p.preferred_group_size,
    p.social_preferences,
    p.new_to_city,
    p.phone_verified,
    p.identity_verified,
    haversine_km(pl.latitude, pl.longitude, p.approx_lat, p.approx_lng),
    CASE WHEN upd.allow_in_discovery AND upd.show_occupation THEN upd.occupation ELSE NULL END,
    CASE WHEN upd.allow_in_discovery THEN upd.industry ELSE NULL END,
    CASE WHEN upd.allow_in_discovery THEN upd.professional_category ELSE NULL END,
    COALESCE((SELECT array_agg(ui.interest) FROM user_interests ui WHERE ui.user_id = p.id), '{}'),
    (SELECT count(*)::int FROM attendance_records ar WHERE ar.user_id = p.id AND ar.status = 'confirmed_attended'),
    (SELECT count(*)::int FROM attendance_records ar WHERE ar.user_id = p.id AND ar.status = 'no_show'),
    vp.storage_path,
    vp.duration_ms,
    vp.waveform,
    vjr.storage_path,
    vjr.duration_ms,
    vjr.waveform
  FROM plan_join_requests r
  JOIN plans pl ON pl.id = r.plan_id
  JOIN profiles p ON p.id = r.user_id
  LEFT JOIN user_privacy_settings ps ON ps.user_id = p.id
  LEFT JOIN user_professional_details upd ON upd.user_id = p.id
  LEFT JOIN voice_profiles vp ON vp.user_id = p.id AND NOT vp.is_hidden
  LEFT JOIN voice_join_requests vjr ON vjr.join_request_id = r.id AND NOT vjr.is_hidden
  WHERE r.plan_id = p_plan_id
    AND (pl.host_id = auth.uid() OR is_admin(auth.uid()))
  ORDER BY r.created_at DESC;
$$;

-- Extended server-side search supporting area, radius, time-of-day, join_mode, opt-in profession
CREATE OR REPLACE FUNCTION search_plans_v2(
  p_query text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_area text DEFAULT NULL,
  p_starts_after timestamptz DEFAULT NULL,
  p_starts_before timestamptz DEFAULT NULL,
  p_time_of_day text DEFAULT NULL, -- morning | afternoon | evening | night
  p_max_budget_minor integer DEFAULT NULL,
  p_min_budget_minor integer DEFAULT NULL,
  p_group_size group_size_pref DEFAULT NULL,
  p_gender_preference text DEFAULT NULL,
  p_join_mode join_mode DEFAULT NULL,
  p_min_age integer DEFAULT NULL,
  p_max_age integer DEFAULT NULL,
  p_has_spots boolean DEFAULT true,
  p_verified_only boolean DEFAULT false,
  p_user_lat double precision DEFAULT NULL,
  p_user_lng double precision DEFAULT NULL,
  p_max_distance_km double precision DEFAULT NULL,
  p_profession_category text DEFAULT NULL,
  p_sort text DEFAULT 'soonest',
  p_limit integer DEFAULT 30,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  host_id uuid,
  host_name text,
  host_avatar_url text,
  host_phone_verified boolean,
  host_identity_verified boolean,
  category_id uuid,
  category_name text,
  category_slug text,
  category_color text,
  category_icon text,
  title text,
  description text,
  cover_image_url text,
  starts_at timestamptz,
  ends_at timestamptz,
  venue_name text,
  address text,
  meeting_point text,
  area text,
  city text,
  latitude double precision,
  longitude double precision,
  estimated_budget_minor integer,
  currency text,
  max_participants integer,
  min_participants integer,
  current_participants integer,
  available_spots integer,
  min_age integer,
  max_age integer,
  gender_preference text,
  preferred_group_size group_size_pref,
  visibility plan_visibility,
  join_mode join_mode,
  verified_only boolean,
  flexible_time boolean,
  activity_metadata jsonb,
  status plan_status,
  distance_km double precision,
  created_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH base AS (
    SELECT
      p.*,
      pr.full_name AS host_name,
      pr.avatar_url AS host_avatar_url,
      pr.phone_verified AS host_phone_verified,
      pr.identity_verified AS host_identity_verified,
      c.name AS category_name,
      c.slug AS category_slug,
      c.color AS category_color,
      c.icon AS category_icon,
      (p.max_participants - p.current_participants) AS available_spots,
      haversine_km(p_user_lat, p_user_lng, p.latitude, p.longitude) AS distance_km,
      extract(hour from p.starts_at)::int AS start_hour
    FROM plans p
    JOIN profiles pr ON pr.id = p.host_id
    JOIN activity_categories c ON c.id = p.category_id
    LEFT JOIN plan_preferences pp ON pp.plan_id = p.id
    WHERE p.status = 'open'
      AND p.visibility = 'public'
      AND pr.account_status = 'active'
      AND p.starts_at >= now() - interval '30 minutes'
      AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), p.host_id))
      AND (p_query IS NULL OR trim(p_query) = '' OR
           p.title ILIKE '%' || trim(p_query) || '%' OR
           p.description ILIKE '%' || trim(p_query) || '%' OR
           p.venue_name ILIKE '%' || trim(p_query) || '%' OR
           COALESCE(p.area, '') ILIKE '%' || trim(p_query) || '%' OR
           c.name ILIKE '%' || trim(p_query) || '%')
      AND (p_category_id IS NULL OR p.category_id = p_category_id)
      AND (p_city IS NULL OR trim(p_city) = '' OR lower(p.city) = lower(trim(p_city)))
      AND (p_area IS NULL OR trim(p_area) = '' OR
           COALESCE(p.area, '') ILIKE '%' || trim(p_area) || '%' OR
           COALESCE(p.address, '') ILIKE '%' || trim(p_area) || '%' OR
           p.venue_name ILIKE '%' || trim(p_area) || '%')
      AND (p_starts_after IS NULL OR p.starts_at >= p_starts_after)
      AND (p_starts_before IS NULL OR p.starts_at <= p_starts_before)
      AND (p_time_of_day IS NULL OR
           (p_time_of_day = 'morning' AND extract(hour from p.starts_at) BETWEEN 5 AND 11) OR
           (p_time_of_day = 'afternoon' AND extract(hour from p.starts_at) BETWEEN 12 AND 16) OR
           (p_time_of_day = 'evening' AND extract(hour from p.starts_at) BETWEEN 17 AND 20) OR
           (p_time_of_day = 'night' AND (extract(hour from p.starts_at) >= 21 OR extract(hour from p.starts_at) < 5)))
      AND (p_max_budget_minor IS NULL OR p.estimated_budget_minor <= p_max_budget_minor)
      AND (p_min_budget_minor IS NULL OR p.estimated_budget_minor >= p_min_budget_minor)
      AND (p_group_size IS NULL OR p.preferred_group_size = p_group_size OR p.preferred_group_size = 'both')
      AND (p_gender_preference IS NULL OR p.gender_preference = p_gender_preference)
      AND (p_join_mode IS NULL OR p.join_mode = p_join_mode)
      AND (p_min_age IS NULL OR p.max_age IS NULL OR p.max_age >= p_min_age)
      AND (p_max_age IS NULL OR p.min_age IS NULL OR p.min_age <= p_max_age)
      AND (NOT COALESCE(p_has_spots, false) OR p.current_participants < p.max_participants)
      AND (NOT COALESCE(p_verified_only, false) OR (pr.phone_verified OR pr.identity_verified))
      AND (p_profession_category IS NULL OR trim(p_profession_category) = '' OR
           p_profession_category = ANY(COALESCE(pp.preferred_professions, '{}')))
  )
  SELECT
    b.id, b.host_id, b.host_name, b.host_avatar_url, b.host_phone_verified, b.host_identity_verified,
    b.category_id, b.category_name, b.category_slug, b.category_color, b.category_icon,
    b.title, b.description, b.cover_image_url, b.starts_at, b.ends_at,
    b.venue_name, b.address, b.meeting_point, b.area, b.city, b.latitude, b.longitude,
    b.estimated_budget_minor, b.currency, b.max_participants, b.min_participants,
    b.current_participants, b.available_spots, b.min_age, b.max_age, b.gender_preference,
    b.preferred_group_size, b.visibility, b.join_mode, b.verified_only, b.flexible_time,
    b.activity_metadata, b.status, b.distance_km, b.created_at
  FROM base b
  WHERE (p_max_distance_km IS NULL OR b.distance_km IS NULL OR b.distance_km <= p_max_distance_km)
  ORDER BY
    CASE WHEN p_sort = 'closest' THEN b.distance_km END ASC NULLS LAST,
    CASE WHEN p_sort = 'newest' THEN extract(epoch from b.created_at) END DESC,
    CASE WHEN p_sort = 'most_spots' THEN b.available_spots END DESC,
    b.starts_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 30), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

-- Realtime additions
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['plan_memories', 'message_attachments'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;
