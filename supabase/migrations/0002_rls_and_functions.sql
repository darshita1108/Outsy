-- ============================================================================
-- OUTSY Database Schema — Migration 0002: RLS Policies, Helpers & Atomic RPCs
-- Strict server-side authorization. Transaction-safe concurrency handling.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- HELPER FUNCTIONS (SECURITY DEFINER with pinned search_path)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION is_admin(uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_roles
    WHERE user_id = uid AND role IN ('moderator', 'admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION is_super_admin(uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM admin_roles
    WHERE user_id = uid AND role IN ('admin', 'super_admin')
  );
$$;

CREATE OR REPLACE FUNCTION is_account_active(uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = uid AND account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION is_plan_host(p_plan_id uuid, uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM plans
    WHERE id = p_plan_id AND host_id = uid
  );
$$;

CREATE OR REPLACE FUNCTION is_plan_participant(p_plan_id uuid, uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM plan_participants
    WHERE plan_id = p_plan_id AND user_id = uid AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION is_conversation_member(p_conv_id uuid, uid uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM conversation_members
    WHERE conversation_id = p_conv_id AND user_id = uid AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION is_blocked_between(u1 uuid, u2 uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_blocks
    WHERE (blocker_id = u1 AND blocked_id = u2)
       OR (blocker_id = u2 AND blocked_id = u1)
  );
$$;

CREATE OR REPLACE FUNCTION haversine_km(
  lat1 double precision,
  lon1 double precision,
  lat2 double precision,
  lon2 double precision
)
RETURNS double precision
LANGUAGE sql IMMUTABLE
AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN NULL
    ELSE 6371.0 * acos(
      LEAST(1.0, GREATEST(-1.0,
        cos(radians(lat1)) * cos(radians(lat2)) * cos(radians(lon2) - radians(lon1))
        + sin(radians(lat1)) * sin(radians(lat2))
      ))
    )
  END;
$$;

CREATE OR REPLACE FUNCTION create_notification_internal(
  p_user_id uuid,
  p_type notification_type,
  p_title text,
  p_body text,
  p_entity_type text DEFAULT NULL,
  p_entity_id uuid DEFAULT NULL,
  p_dedupe_key text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN RETURN; END IF;
  INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
  VALUES (p_user_id, p_type, p_title, p_body, p_entity_type, p_entity_id, p_dedupe_key)
  ON CONFLICT (user_id, type, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING;
END;
$$;

-- ----------------------------------------------------------------------------
-- AUTH USER BOOTSTRAP TRIGGER
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_phone_verified boolean := (NEW.phone_confirmed_at IS NOT NULL);
  v_name text := COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), '');
  v_avatar text := NULLIF(trim(NEW.raw_user_meta_data->>'avatar_url'), '');
BEGIN
  INSERT INTO profiles (id, full_name, avatar_url, phone_verified)
  VALUES (NEW.id, v_name, v_avatar, v_phone_verified)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO user_private_data (user_id, phone_number, email)
  VALUES (NEW.id, NEW.phone, NEW.email)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO user_privacy_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  IF v_phone_verified THEN
    INSERT INTO verification_records (user_id, verification_type, status, provider, verified_at)
    VALUES (NEW.id, 'phone', 'verified', 'supabase_auth', NEW.phone_confirmed_at);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Keep phone verification synced from auth.users
CREATE OR REPLACE FUNCTION handle_user_phone_updated()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.phone_confirmed_at IS NOT NULL AND OLD.phone_confirmed_at IS NULL THEN
    UPDATE profiles SET phone_verified = true WHERE id = NEW.id;
    UPDATE user_private_data SET phone_number = NEW.phone WHERE user_id = NEW.id;
    INSERT INTO verification_records (user_id, verification_type, status, provider, verified_at)
    VALUES (NEW.id, 'phone', 'verified', 'supabase_auth', NEW.phone_confirmed_at);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_user_phone_updated();

-- ----------------------------------------------------------------------------
-- TRANSACTION-SAFE RPCs
-- ----------------------------------------------------------------------------

-- 1. Create plan + host participant + group conversation atomically
CREATE OR REPLACE FUNCTION create_plan_atomic(
  p_category_id uuid,
  p_title text,
  p_description text,
  p_starts_at timestamptz,
  p_venue_name text,
  p_city text,
  p_max_participants integer,
  p_ends_at timestamptz DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_meeting_point text DEFAULT NULL,
  p_latitude double precision DEFAULT NULL,
  p_longitude double precision DEFAULT NULL,
  p_estimated_budget_minor integer DEFAULT 0,
  p_currency text DEFAULT 'INR',
  p_min_age integer DEFAULT NULL,
  p_max_age integer DEFAULT NULL,
  p_gender_preference text DEFAULT 'any',
  p_preferred_group_size group_size_pref DEFAULT 'small_group',
  p_visibility plan_visibility DEFAULT 'public',
  p_join_mode join_mode DEFAULT 'approval',
  p_joining_rules text DEFAULT NULL,
  p_verified_only boolean DEFAULT false,
  p_is_public_place boolean DEFAULT true,
  p_cover_image_url text DEFAULT NULL,
  p_status plan_status DEFAULT 'open'
)
RETURNS plans
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
  v_conv_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT is_account_active(v_uid) THEN
    RAISE EXCEPTION 'account_inactive';
  END IF;
  IF p_status NOT IN ('draft', 'open') THEN
    RAISE EXCEPTION 'invalid_initial_status';
  END IF;
  IF p_starts_at < now() - interval '5 minutes' AND p_status = 'open' THEN
    RAISE EXCEPTION 'plan_must_be_in_future';
  END IF;

  INSERT INTO plans (
    host_id, category_id, title, description, cover_image_url, starts_at, ends_at,
    venue_name, address, meeting_point, city, latitude, longitude,
    estimated_budget_minor, currency, max_participants, current_participants,
    min_age, max_age, gender_preference, preferred_group_size, visibility,
    join_mode, joining_rules, verified_only, status, is_public_place
  )
  VALUES (
    v_uid, p_category_id, trim(p_title), COALESCE(p_description, ''), p_cover_image_url,
    p_starts_at, p_ends_at, trim(p_venue_name), p_address, p_meeting_point, trim(p_city),
    p_latitude, p_longitude, GREATEST(0, COALESCE(p_estimated_budget_minor, 0)),
    upper(COALESCE(p_currency, 'INR')), p_max_participants, 1, p_min_age, p_max_age,
    COALESCE(p_gender_preference, 'any'), COALESCE(p_preferred_group_size, 'small_group'),
    COALESCE(p_visibility, 'public'), COALESCE(p_join_mode, 'approval'),
    p_joining_rules, COALESCE(p_verified_only, false), p_status, COALESCE(p_is_public_place, true)
  )
  RETURNING * INTO v_plan;

  INSERT INTO plan_participants (plan_id, user_id, role, status)
  VALUES (v_plan.id, v_uid, 'host', 'active');

  INSERT INTO conversations (plan_id, title)
  VALUES (v_plan.id, v_plan.title)
  RETURNING id INTO v_conv_id;

  INSERT INTO conversation_members (conversation_id, user_id, is_active)
  VALUES (v_conv_id, v_uid, true);

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'plan.created', 'plan', v_plan.id, jsonb_build_object('status', v_plan.status));

  RETURN v_plan;
END;
$$;

-- 2. Join plan / request to join (FOR UPDATE lock prevents final-spot race condition)
CREATE OR REPLACE FUNCTION join_plan_atomic(p_plan_id uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
  v_profile profiles;
  v_existing_part plan_participants;
  v_existing_req plan_join_requests;
  v_conv_id uuid;
  v_invited boolean;
  v_age integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT is_account_active(v_uid) THEN RAISE EXCEPTION 'account_inactive'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan_not_found'; END IF;

  IF v_plan.status <> 'open' THEN
    RAISE EXCEPTION 'plan_not_open:%', v_plan.status;
  END IF;
  IF v_plan.host_id = v_uid THEN
    RAISE EXCEPTION 'host_already_in_plan';
  END IF;
  IF is_blocked_between(v_uid, v_plan.host_id) THEN
    RAISE EXCEPTION 'user_blocked';
  END IF;
  IF v_plan.current_participants >= v_plan.max_participants THEN
    RAISE EXCEPTION 'plan_full';
  END IF;

  -- Check visibility
  IF v_plan.visibility = 'invite_only' THEN
    SELECT EXISTS (
      SELECT 1 FROM plan_invitations
      WHERE plan_id = p_plan_id AND invitee_id = v_uid AND status IN ('pending', 'accepted')
    ) INTO v_invited;
    IF NOT v_invited THEN
      RAISE EXCEPTION 'invitation_required';
    END IF;
  END IF;

  -- Check profile eligibility (gender preference / verification / age)
  SELECT * INTO v_profile FROM profiles WHERE id = v_uid;
  IF v_plan.verified_only AND NOT (v_profile.phone_verified OR v_profile.identity_verified) THEN
    RAISE EXCEPTION 'verification_required';
  END IF;
  IF v_plan.gender_preference = 'women_only' AND v_profile.gender IS DISTINCT FROM 'woman' THEN
    RAISE EXCEPTION 'gender_preference_mismatch';
  END IF;
  IF v_plan.gender_preference = 'men_only' AND v_profile.gender IS DISTINCT FROM 'man' THEN
    RAISE EXCEPTION 'gender_preference_mismatch';
  END IF;
  IF v_profile.birth_year IS NOT NULL THEN
    v_age := extract(year from now())::int - v_profile.birth_year;
    IF v_plan.min_age IS NOT NULL AND v_age < v_plan.min_age THEN
      RAISE EXCEPTION 'age_below_minimum';
    END IF;
    IF v_plan.max_age IS NOT NULL AND v_age > v_plan.max_age THEN
      RAISE EXCEPTION 'age_above_maximum';
    END IF;
  END IF;

  -- Prevent duplicate membership
  SELECT * INTO v_existing_part FROM plan_participants WHERE plan_id = p_plan_id AND user_id = v_uid;
  IF FOUND AND v_existing_part.status = 'active' THEN
    RAISE EXCEPTION 'already_participant';
  END IF;
  IF FOUND AND v_existing_part.status = 'removed' THEN
    RAISE EXCEPTION 'previously_removed';
  END IF;

  IF v_plan.join_mode = 'instant' THEN
    INSERT INTO plan_participants (plan_id, user_id, role, status, joined_at, left_at)
    VALUES (p_plan_id, v_uid, 'member', 'active', now(), NULL)
    ON CONFLICT (plan_id, user_id)
    DO UPDATE SET status = 'active', joined_at = now(), left_at = NULL;

    UPDATE plans
    SET current_participants = current_participants + 1,
        status = CASE WHEN current_participants + 1 >= max_participants THEN 'closed'::plan_status ELSE status END
    WHERE id = p_plan_id
    RETURNING * INTO v_plan;

    UPDATE plan_invitations SET status = 'accepted' WHERE plan_id = p_plan_id AND invitee_id = v_uid;

    SELECT id INTO v_conv_id FROM conversations WHERE plan_id = p_plan_id;
    IF v_conv_id IS NOT NULL THEN
      INSERT INTO conversation_members (conversation_id, user_id, is_active, removed_at)
      VALUES (v_conv_id, v_uid, true, NULL)
      ON CONFLICT (conversation_id, user_id)
      DO UPDATE SET is_active = true, removed_at = NULL;
    END IF;

    PERFORM create_notification_internal(
      v_plan.host_id,
      'new_participant',
      'New participant joined',
      COALESCE(NULLIF(v_profile.full_name, ''), 'Someone') || ' joined ' || v_plan.title,
      'plan',
      p_plan_id,
      p_plan_id::text || ':' || v_uid::text || ':joined'
    );

    RETURN jsonb_build_object('outcome', 'joined', 'current_participants', v_plan.current_participants, 'status', v_plan.status);
  ELSE
    -- Approval required mode: prevent duplicate pending requests
    SELECT * INTO v_existing_req FROM plan_join_requests WHERE plan_id = p_plan_id AND user_id = v_uid;
    IF FOUND AND v_existing_req.status = 'pending' THEN
      RAISE EXCEPTION 'duplicate_pending_request';
    END IF;
    IF FOUND AND v_existing_req.status = 'approved' THEN
      RAISE EXCEPTION 'already_approved';
    END IF;

    INSERT INTO plan_join_requests (plan_id, user_id, note, status, reviewed_by, reviewed_at)
    VALUES (p_plan_id, v_uid, NULLIF(trim(p_note), ''), 'pending', NULL, NULL)
    ON CONFLICT (plan_id, user_id)
    DO UPDATE SET note = EXCLUDED.note, status = 'pending', reviewed_by = NULL, reviewed_at = NULL
    RETURNING * INTO v_existing_req;

    PERFORM create_notification_internal(
      v_plan.host_id,
      'join_request_received',
      'New join request',
      COALESCE(NULLIF(v_profile.full_name, ''), 'Someone') || ' requested to join ' || v_plan.title,
      'plan',
      p_plan_id,
      v_existing_req.id::text || ':pending'
    );

    RETURN jsonb_build_object('outcome', 'requested', 'request_id', v_existing_req.id);
  END IF;
END;
$$;

-- 3. Host approves or rejects a join request (locks plan row FOR UPDATE)
CREATE OR REPLACE FUNCTION review_join_request_atomic(p_request_id uuid, p_decision text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req plan_join_requests;
  v_plan plans;
  v_conv_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF p_decision NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'invalid_decision'; END IF;

  SELECT * INTO v_req FROM plan_join_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'request_not_found'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = v_req.plan_id FOR UPDATE;
  IF v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'request_already_reviewed';
  END IF;

  IF p_decision = 'approved' THEN
    IF v_plan.status <> 'open' THEN RAISE EXCEPTION 'plan_not_open'; END IF;
    IF v_plan.current_participants >= v_plan.max_participants THEN RAISE EXCEPTION 'plan_full'; END IF;

    UPDATE plan_join_requests
    SET status = 'approved', reviewed_by = v_uid, reviewed_at = now()
    WHERE id = p_request_id;

    INSERT INTO plan_participants (plan_id, user_id, role, status, joined_at, left_at)
    VALUES (v_req.plan_id, v_req.user_id, 'member', 'active', now(), NULL)
    ON CONFLICT (plan_id, user_id)
    DO UPDATE SET status = 'active', joined_at = now(), left_at = NULL;

    UPDATE plans
    SET current_participants = current_participants + 1,
        status = CASE WHEN current_participants + 1 >= max_participants THEN 'closed'::plan_status ELSE status END
    WHERE id = v_plan.id
    RETURNING * INTO v_plan;

    UPDATE plan_invitations SET status = 'accepted' WHERE plan_id = v_plan.id AND invitee_id = v_req.user_id;

    SELECT id INTO v_conv_id FROM conversations WHERE plan_id = v_plan.id;
    IF v_conv_id IS NOT NULL THEN
      INSERT INTO conversation_members (conversation_id, user_id, is_active, removed_at)
      VALUES (v_conv_id, v_req.user_id, true, NULL)
      ON CONFLICT (conversation_id, user_id)
      DO UPDATE SET is_active = true, removed_at = NULL;
    END IF;

    PERFORM create_notification_internal(
      v_req.user_id,
      'request_approved',
      'Request approved!',
      'You are in for ' || v_plan.title || '. Say hi in the group chat!',
      'plan',
      v_plan.id,
      v_req.id::text || ':approved'
    );
  ELSE
    UPDATE plan_join_requests
    SET status = 'rejected', reviewed_by = v_uid, reviewed_at = now()
    WHERE id = p_request_id;

    PERFORM create_notification_internal(
      v_req.user_id,
      'request_rejected',
      'Request update',
      'Your request to join ' || v_plan.title || ' was not approved.',
      'plan',
      v_plan.id,
      v_req.id::text || ':rejected'
    );
  END IF;

  RETURN jsonb_build_object('decision', p_decision, 'plan_id', v_plan.id, 'current_participants', v_plan.current_participants);
END;
$$;

-- 4. Withdraw pending request
CREATE OR REPLACE FUNCTION withdraw_join_request_atomic(p_request_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_req plan_join_requests;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_req FROM plan_join_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'request_not_found'; END IF;
  IF v_req.user_id <> v_uid THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'request_not_pending'; END IF;

  UPDATE plan_join_requests SET status = 'withdrawn', updated_at = now() WHERE id = p_request_id;
END;
$$;

-- 5. Leave or remove participant (revokes chat access immediately!)
CREATE OR REPLACE FUNCTION leave_or_remove_participant_atomic(
  p_plan_id uuid,
  p_user_id uuid,
  p_reopen_if_closed boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
  v_part plan_participants;
  v_conv_id uuid;
  v_new_status participant_status;
  v_was_closed boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan_not_found'; END IF;
  IF v_plan.host_id = p_user_id THEN RAISE EXCEPTION 'host_cannot_leave_use_cancel'; END IF;

  IF v_uid <> p_user_id AND v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  SELECT * INTO v_part FROM plan_participants WHERE plan_id = p_plan_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND OR v_part.status <> 'active' THEN
    RAISE EXCEPTION 'participant_not_active';
  END IF;

  v_new_status := CASE WHEN v_uid = p_user_id THEN 'left'::participant_status ELSE 'removed'::participant_status END;
  v_was_closed := (v_plan.status = 'closed');

  UPDATE plan_participants SET status = v_new_status, left_at = now() WHERE id = v_part.id;

  UPDATE plans
  SET current_participants = GREATEST(1, current_participants - 1),
      status = CASE
        WHEN p_reopen_if_closed AND status = 'closed' AND starts_at > now() THEN 'open'::plan_status
        ELSE status
      END
  WHERE id = p_plan_id
  RETURNING * INTO v_plan;

  SELECT id INTO v_conv_id FROM conversations WHERE plan_id = p_plan_id;
  IF v_conv_id IS NOT NULL THEN
    UPDATE conversation_members
    SET is_active = false, removed_at = now()
    WHERE conversation_id = v_conv_id AND user_id = p_user_id;
  END IF;

  -- Notify saved users if spot reopened
  IF v_was_closed AND v_plan.status = 'open' THEN
    INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
    SELECT sp.user_id, 'spot_reopened', 'Spot reopened!',
           'A spot just opened up for ' || v_plan.title,
           'plan', p_plan_id,
           p_plan_id::text || ':' || extract(epoch from now())::bigint::text
    FROM saved_plans sp
    WHERE sp.plan_id = p_plan_id AND sp.user_id <> p_user_id
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object('status', v_new_status, 'plan_status', v_plan.status, 'current_participants', v_plan.current_participants);
END;
$$;

-- 6. Cancel plan (chat becomes read-only, notifies participants)
CREATE OR REPLACE FUNCTION cancel_plan_atomic(p_plan_id uuid, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan_not_found'; END IF;
  IF v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_plan.status = 'cancelled' THEN RETURN; END IF;

  UPDATE plans SET status = 'cancelled', cancellation_reason = NULLIF(trim(p_reason), '') WHERE id = p_plan_id;
  UPDATE conversations SET is_read_only = true WHERE plan_id = p_plan_id;

  INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
  SELECT pp.user_id, 'plan_cancelled', 'Outing cancelled',
         v_plan.title || ' was cancelled' || COALESCE(': ' || NULLIF(trim(p_reason), ''), '.'),
         'plan', p_plan_id,
         p_plan_id::text || ':cancelled'
  FROM plan_participants pp
  WHERE pp.plan_id = p_plan_id AND pp.status = 'active' AND pp.user_id <> v_uid
  ON CONFLICT DO NOTHING;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'plan.cancelled', 'plan', p_plan_id, jsonb_build_object('reason', p_reason));
END;
$$;

-- 7. Complete plan (does NOT auto-mark attendance)
CREATE OR REPLACE FUNCTION complete_plan_atomic(p_plan_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'plan_not_found'; END IF;
  IF v_plan.host_id <> v_uid AND NOT is_admin(v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF v_plan.status IN ('cancelled', 'completed') THEN RAISE EXCEPTION 'invalid_status_transition'; END IF;

  UPDATE plans SET status = 'completed', completed_at = now() WHERE id = p_plan_id;
END;
$$;

-- 8. Create poll with options atomically
CREATE OR REPLACE FUNCTION create_poll_atomic(
  p_plan_id uuid,
  p_question text,
  p_poll_category text,
  p_options text[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_poll_id uuid;
  v_plan_title text;
  v_opt text;
  v_idx integer := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT is_plan_participant(p_plan_id, v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF array_length(p_options, 1) IS NULL OR array_length(p_options, 1) < 2 THEN
    RAISE EXCEPTION 'at_least_two_options_required';
  END IF;

  SELECT title INTO v_plan_title FROM plans WHERE id = p_plan_id;

  INSERT INTO polls (plan_id, created_by, question, poll_category)
  VALUES (p_plan_id, v_uid, trim(p_question), COALESCE(p_poll_category, 'other'))
  RETURNING id INTO v_poll_id;

  FOREACH v_opt IN ARRAY p_options LOOP
    IF char_length(trim(v_opt)) > 0 THEN
      INSERT INTO poll_options (poll_id, label, sort_order)
      VALUES (v_poll_id, trim(v_opt), v_idx);
      v_idx := v_idx + 1;
    END IF;
  END LOOP;

  IF v_idx < 2 THEN RAISE EXCEPTION 'at_least_two_valid_options_required'; END IF;

  INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
  SELECT pp.user_id, 'new_poll', 'New poll in ' || v_plan_title,
         trim(p_question), 'poll', v_poll_id, v_poll_id::text || ':new'
  FROM plan_participants pp
  WHERE pp.plan_id = p_plan_id AND pp.status = 'active' AND pp.user_id <> v_uid
  ON CONFLICT DO NOTHING;

  RETURN v_poll_id;
END;
$$;

-- 9. Cast single-choice poll vote (prevents duplicate votes)
CREATE OR REPLACE FUNCTION cast_poll_vote_atomic(p_poll_id uuid, p_option_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_poll polls;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_poll FROM polls WHERE id = p_poll_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'poll_not_found'; END IF;
  IF v_poll.is_closed THEN RAISE EXCEPTION 'poll_closed'; END IF;
  IF NOT is_plan_participant(v_poll.plan_id, v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM poll_options WHERE id = p_option_id AND poll_id = p_poll_id) THEN
    RAISE EXCEPTION 'invalid_option';
  END IF;

  INSERT INTO poll_votes (poll_id, option_id, user_id)
  VALUES (p_poll_id, p_option_id, v_uid);
END;
$$;

-- 10. Close poll (creator or host or admin)
CREATE OR REPLACE FUNCTION close_poll_atomic(p_poll_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_poll polls;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_poll FROM polls WHERE id = p_poll_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'poll_not_found'; END IF;
  IF v_poll.created_by <> v_uid AND NOT is_plan_host(v_poll.plan_id, v_uid) AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF v_poll.is_closed THEN RETURN; END IF;

  UPDATE polls SET is_closed = true, closed_at = now() WHERE id = p_poll_id;

  INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
  SELECT pp.user_id, 'poll_closed', 'Poll closed',
         v_poll.question, 'poll', p_poll_id, p_poll_id::text || ':closed'
  FROM plan_participants pp
  WHERE pp.plan_id = v_poll.plan_id AND pp.status = 'active' AND pp.user_id <> v_uid
  ON CONFLICT DO NOTHING;
END;
$$;

-- 11. Create expense + validated splits atomically (integer minor units!)
CREATE OR REPLACE FUNCTION create_expense_atomic(
  p_plan_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_paid_by uuid,
  p_currency text,
  p_category text,
  p_split_method expense_split_method,
  p_expense_date date,
  p_notes text,
  p_splits jsonb -- array of {user_id, share_minor, percentage_bps?}
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_expense_id uuid;
  v_sum bigint := 0;
  v_elem jsonb;
  v_split_user uuid;
  v_share bigint;
  v_pct integer;
  v_plan_title text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF NOT is_plan_participant(p_plan_id, v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  IF NOT is_plan_participant(p_plan_id, p_paid_by) THEN RAISE EXCEPTION 'payer_not_participant'; END IF;
  IF jsonb_typeof(p_splits) <> 'array' OR jsonb_array_length(p_splits) = 0 THEN
    RAISE EXCEPTION 'splits_required';
  END IF;

  -- Validate total equals expense amount
  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_splits) LOOP
    v_split_user := (v_elem->>'user_id')::uuid;
    v_share := (v_elem->>'share_minor')::bigint;
    IF v_share < 0 THEN RAISE EXCEPTION 'negative_split_not_allowed'; END IF;
    IF NOT EXISTS (SELECT 1 FROM plan_participants WHERE plan_id = p_plan_id AND user_id = v_split_user) THEN
      RAISE EXCEPTION 'split_user_not_in_plan';
    END IF;
    v_sum := v_sum + v_share;
  END LOOP;

  IF v_sum <> p_amount_minor THEN
    RAISE EXCEPTION 'split_sum_mismatch:%!=%', v_sum, p_amount_minor;
  END IF;

  SELECT title INTO v_plan_title FROM plans WHERE id = p_plan_id;

  INSERT INTO expenses (
    plan_id, created_by, paid_by, title, amount_minor, currency,
    category, split_method, expense_date, notes
  )
  VALUES (
    p_plan_id, v_uid, p_paid_by, trim(p_title), p_amount_minor, upper(COALESCE(p_currency, 'INR')),
    COALESCE(p_category, 'food'), p_split_method, COALESCE(p_expense_date, current_date), p_notes
  )
  RETURNING id INTO v_expense_id;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_splits) LOOP
    v_split_user := (v_elem->>'user_id')::uuid;
    v_share := (v_elem->>'share_minor')::bigint;
    v_pct := NULLIF(v_elem->>'percentage_bps', '')::integer;
    INSERT INTO expense_splits (expense_id, user_id, share_minor, percentage_bps)
    VALUES (v_expense_id, v_split_user, v_share, v_pct);
  END LOOP;

  INSERT INTO notifications (user_id, type, title, body, entity_type, entity_id, dedupe_key)
  SELECT pp.user_id, 'new_expense', 'New expense in ' || v_plan_title,
         trim(p_title), 'expense', v_expense_id, v_expense_id::text || ':new'
  FROM plan_participants pp
  WHERE pp.plan_id = p_plan_id AND pp.status = 'active' AND pp.user_id <> v_uid
  ON CONFLICT DO NOTHING;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'expense.created', 'expense', v_expense_id, jsonb_build_object('plan_id', p_plan_id, 'amount_minor', p_amount_minor));

  RETURN v_expense_id;
END;
$$;

-- 12. Update expense + splits atomically (creator or admin only)
CREATE OR REPLACE FUNCTION update_expense_atomic(
  p_expense_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_paid_by uuid,
  p_category text,
  p_split_method expense_split_method,
  p_expense_date date,
  p_notes text,
  p_splits jsonb
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_exp expenses;
  v_sum bigint := 0;
  v_elem jsonb;
  v_split_user uuid;
  v_share bigint;
  v_pct integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_exp FROM expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT FOUND OR v_exp.is_deleted THEN RAISE EXCEPTION 'expense_not_found'; END IF;
  IF v_exp.created_by <> v_uid AND NOT is_admin(v_uid) THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN RAISE EXCEPTION 'invalid_amount'; END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_splits) LOOP
    v_share := (v_elem->>'share_minor')::bigint;
    IF v_share < 0 THEN RAISE EXCEPTION 'negative_split_not_allowed'; END IF;
    v_sum := v_sum + v_share;
  END LOOP;
  IF v_sum <> p_amount_minor THEN RAISE EXCEPTION 'split_sum_mismatch'; END IF;

  UPDATE expenses
  SET title = trim(p_title), amount_minor = p_amount_minor, paid_by = p_paid_by,
      category = p_category, split_method = p_split_method, expense_date = p_expense_date,
      notes = p_notes
  WHERE id = p_expense_id;

  DELETE FROM expense_splits WHERE expense_id = p_expense_id;
  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_splits) LOOP
    v_split_user := (v_elem->>'user_id')::uuid;
    v_share := (v_elem->>'share_minor')::bigint;
    v_pct := NULLIF(v_elem->>'percentage_bps', '')::integer;
    INSERT INTO expense_splits (expense_id, user_id, share_minor, percentage_bps)
    VALUES (p_expense_id, v_split_user, v_share, v_pct);
  END LOOP;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'expense.updated', 'expense', p_expense_id, jsonb_build_object('amount_minor', p_amount_minor));
END;
$$;

-- 13. Record settlement (pending until payee confirms!)
CREATE OR REPLACE FUNCTION record_settlement_atomic(
  p_plan_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_amount_minor bigint,
  p_currency text DEFAULT 'INR',
  p_method_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
  v_status settlement_status;
  v_confirmed_by uuid := NULL;
  v_confirmed_at timestamptz := NULL;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF v_uid <> p_from_user_id AND v_uid <> p_to_user_id AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF p_from_user_id = p_to_user_id THEN RAISE EXCEPTION 'settlement_self_not_allowed'; END IF;
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  IF NOT EXISTS (SELECT 1 FROM plan_participants WHERE plan_id = p_plan_id AND user_id = p_from_user_id)
     OR NOT EXISTS (SELECT 1 FROM plan_participants WHERE plan_id = p_plan_id AND user_id = p_to_user_id) THEN
    RAISE EXCEPTION 'users_must_be_plan_participants';
  END IF;

  -- Only the payee (to_user_id) can immediately mark a recorded settlement confirmed.
  -- If payer records it, status stays 'pending' until payee confirms.
  IF v_uid = p_to_user_id THEN
    v_status := 'confirmed';
    v_confirmed_by := v_uid;
    v_confirmed_at := now();
  ELSE
    v_status := 'pending';
  END IF;

  INSERT INTO settlements (
    plan_id, from_user_id, to_user_id, amount_minor, currency,
    status, method_note, recorded_by, confirmed_by, confirmed_at
  )
  VALUES (
    p_plan_id, p_from_user_id, p_to_user_id, p_amount_minor, upper(COALESCE(p_currency, 'INR')),
    v_status, NULLIF(trim(p_method_note), ''), v_uid, v_confirmed_by, v_confirmed_at
  )
  RETURNING id INTO v_id;

  PERFORM create_notification_internal(
    CASE WHEN v_uid = p_from_user_id THEN p_to_user_id ELSE p_from_user_id END,
    'settlement_recorded',
    CASE WHEN v_status = 'confirmed' THEN 'Settlement confirmed' ELSE 'Settlement awaiting confirmation' END,
    'A settlement record was logged. Review it in Expenses.',
    'settlement',
    v_id,
    v_id::text || ':recorded'
  );

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'settlement.recorded', 'settlement', v_id, jsonb_build_object('status', v_status, 'amount_minor', p_amount_minor));

  RETURN v_id;
END;
$$;

-- 14. Confirm or dispute settlement (ONLY payee or admin can confirm!)
CREATE OR REPLACE FUNCTION confirm_settlement_atomic(p_settlement_id uuid, p_action text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_s settlements;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF p_action NOT IN ('confirmed', 'disputed', 'voided') THEN RAISE EXCEPTION 'invalid_action'; END IF;

  SELECT * INTO v_s FROM settlements WHERE id = p_settlement_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'settlement_not_found'; END IF;

  IF p_action = 'confirmed' AND v_s.to_user_id <> v_uid AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'only_payee_can_confirm';
  END IF;
  IF p_action = 'voided' AND v_s.recorded_by <> v_uid AND NOT is_admin(v_uid) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF p_action = 'disputed' AND v_s.to_user_id <> v_uid AND v_s.from_user_id <> v_uid THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE settlements
  SET status = p_action::settlement_status,
      confirmed_by = CASE WHEN p_action = 'confirmed' THEN v_uid ELSE confirmed_by END,
      confirmed_at = CASE WHEN p_action = 'confirmed' THEN now() ELSE confirmed_at END
  WHERE id = p_settlement_id;

  IF p_action = 'confirmed' THEN
    PERFORM create_notification_internal(
      v_s.from_user_id, 'settlement_confirmed', 'Settlement confirmed',
      'Your recorded settlement was confirmed.', 'settlement', v_s.id, v_s.id::text || ':confirmed'
    );
  END IF;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'settlement.' || p_action, 'settlement', v_s.id, '{}'::jsonb);
END;
$$;

-- 15. Server-side search & filter RPC for Explore
CREATE OR REPLACE FUNCTION search_plans(
  p_query text DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_starts_after timestamptz DEFAULT NULL,
  p_starts_before timestamptz DEFAULT NULL,
  p_max_budget_minor integer DEFAULT NULL,
  p_min_budget_minor integer DEFAULT NULL,
  p_group_size group_size_pref DEFAULT NULL,
  p_gender_preference text DEFAULT NULL,
  p_has_spots boolean DEFAULT true,
  p_verified_only boolean DEFAULT false,
  p_user_lat double precision DEFAULT NULL,
  p_user_lng double precision DEFAULT NULL,
  p_max_distance_km double precision DEFAULT NULL,
  p_sort text DEFAULT 'soonest',
  p_limit integer DEFAULT 20,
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
  city text,
  latitude double precision,
  longitude double precision,
  estimated_budget_minor integer,
  currency text,
  max_participants integer,
  current_participants integer,
  available_spots integer,
  min_age integer,
  max_age integer,
  gender_preference text,
  preferred_group_size group_size_pref,
  visibility plan_visibility,
  join_mode join_mode,
  verified_only boolean,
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
      haversine_km(p_user_lat, p_user_lng, p.latitude, p.longitude) AS distance_km
    FROM plans p
    JOIN profiles pr ON pr.id = p.host_id
    JOIN activity_categories c ON c.id = p.category_id
    WHERE p.status = 'open'
      AND p.visibility = 'public'
      AND pr.account_status = 'active'
      AND p.starts_at >= now() - interval '30 minutes'
      AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), p.host_id))
      AND (p_query IS NULL OR trim(p_query) = '' OR
           p.title ILIKE '%' || trim(p_query) || '%' OR
           p.description ILIKE '%' || trim(p_query) || '%' OR
           p.venue_name ILIKE '%' || trim(p_query) || '%' OR
           c.name ILIKE '%' || trim(p_query) || '%')
      AND (p_category_id IS NULL OR p.category_id = p_category_id)
      AND (p_city IS NULL OR trim(p_city) = '' OR lower(p.city) = lower(trim(p_city)))
      AND (p_starts_after IS NULL OR p.starts_at >= p_starts_after)
      AND (p_starts_before IS NULL OR p.starts_at <= p_starts_before)
      AND (p_max_budget_minor IS NULL OR p.estimated_budget_minor <= p_max_budget_minor)
      AND (p_min_budget_minor IS NULL OR p.estimated_budget_minor >= p_min_budget_minor)
      AND (p_group_size IS NULL OR p.preferred_group_size = p_group_size OR p.preferred_group_size = 'both')
      AND (p_gender_preference IS NULL OR p.gender_preference = p_gender_preference)
      AND (NOT COALESCE(p_has_spots, false) OR p.current_participants < p.max_participants)
      AND (NOT COALESCE(p_verified_only, false) OR (pr.phone_verified OR pr.identity_verified))
  )
  SELECT
    b.id, b.host_id, b.host_name, b.host_avatar_url, b.host_phone_verified, b.host_identity_verified,
    b.category_id, b.category_name, b.category_slug, b.category_color, b.category_icon,
    b.title, b.description, b.cover_image_url, b.starts_at, b.ends_at,
    b.venue_name, b.address, b.meeting_point, b.city, b.latitude, b.longitude,
    b.estimated_budget_minor, b.currency, b.max_participants, b.current_participants,
    b.available_spots, b.min_age, b.max_age, b.gender_preference, b.preferred_group_size,
    b.visibility, b.join_mode, b.verified_only, b.status, b.distance_km, b.created_at
  FROM base b
  WHERE (p_max_distance_km IS NULL OR b.distance_km IS NULL OR b.distance_km <= p_max_distance_km)
  ORDER BY
    CASE WHEN p_sort = 'closest' THEN b.distance_km END ASC NULLS LAST,
    CASE WHEN p_sort = 'newest' THEN extract(epoch from b.created_at) END DESC,
    CASE WHEN p_sort = 'most_spots' THEN b.available_spots END DESC,
    b.starts_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

-- 16. Admin RPCs (strictly guarded by is_admin())
CREATE OR REPLACE FUNCTION admin_moderate_user(
  p_target_user_id uuid,
  p_new_status account_status,
  p_reason text DEFAULT NULL,
  p_suspended_until timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT is_admin(v_uid) THEN RAISE EXCEPTION 'admin_required'; END IF;
  IF p_new_status = 'banned' AND NOT is_super_admin(v_uid) THEN RAISE EXCEPTION 'super_admin_required_for_ban'; END IF;

  UPDATE profiles SET account_status = p_new_status WHERE id = p_target_user_id;
  UPDATE user_private_data
  SET moderation_reason = p_reason, suspended_until = p_suspended_until
  WHERE user_id = p_target_user_id;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'admin.user_status_' || p_new_status::text, 'profile', p_target_user_id,
          jsonb_build_object('reason', p_reason, 'suspended_until', p_suspended_until));
END;
$$;

CREATE OR REPLACE FUNCTION admin_resolve_report(
  p_report_id uuid,
  p_status report_status,
  p_resolution_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT is_admin(v_uid) THEN RAISE EXCEPTION 'admin_required'; END IF;
  UPDATE reports
  SET status = p_status, reviewed_by = v_uid, resolution_note = p_resolution_note, reviewed_at = now()
  WHERE id = p_report_id;
  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'admin.report_' || p_status::text, 'report', p_report_id, jsonb_build_object('note', p_resolution_note));
END;
$$;

CREATE OR REPLACE FUNCTION admin_resolve_dispute(
  p_dispute_id uuid,
  p_status dispute_status,
  p_resolution_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_d disputes;
BEGIN
  IF NOT is_admin(v_uid) THEN RAISE EXCEPTION 'admin_required'; END IF;
  SELECT * INTO v_d FROM disputes WHERE id = p_dispute_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'dispute_not_found'; END IF;
  UPDATE disputes
  SET status = p_status, reviewed_by = v_uid, resolution_note = p_resolution_note, reviewed_at = now()
  WHERE id = p_dispute_id;

  PERFORM create_notification_internal(
    v_d.user_id, 'moderation_update', 'Dispute updated',
    'Your dispute status is now: ' || p_status::text,
    'dispute', p_dispute_id, p_dispute_id::text || ':' || p_status::text
  );

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'admin.dispute_' || p_status::text, 'dispute', p_dispute_id, jsonb_build_object('note', p_resolution_note));
END;
$$;

CREATE OR REPLACE FUNCTION admin_review_verification(
  p_record_id uuid,
  p_decision verification_status,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rec verification_records;
BEGIN
  IF NOT is_admin(v_uid) THEN RAISE EXCEPTION 'admin_required'; END IF;
  IF p_decision NOT IN ('verified', 'rejected') THEN RAISE EXCEPTION 'invalid_decision'; END IF;
  SELECT * INTO v_rec FROM verification_records WHERE id = p_record_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'verification_not_found'; END IF;

  UPDATE verification_records
  SET status = p_decision, reviewed_by = v_uid, review_note = p_note,
      verified_at = CASE WHEN p_decision = 'verified' THEN now() ELSE NULL END
  WHERE id = p_record_id;

  IF p_decision = 'verified' AND v_rec.verification_type = 'selfie_identity' THEN
    UPDATE profiles SET identity_verified = true WHERE id = v_rec.user_id;
  ELSIF p_decision = 'verified' AND v_rec.verification_type = 'phone' THEN
    UPDATE profiles SET phone_verified = true WHERE id = v_rec.user_id;
  END IF;

  INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (v_uid, 'admin.verification_' || p_decision::text, 'verification', p_record_id, jsonb_build_object('note', p_note));
END;
$$;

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

-- ----------------------------------------------------------------------------
-- ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ----------------------------------------------------------------------------

ALTER TABLE supported_cities ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_private_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_activity_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE friends ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE trusted_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- RLS POLICIES
-- ----------------------------------------------------------------------------

-- supported_cities
CREATE POLICY "cities_select_all" ON supported_cities FOR SELECT USING (is_active OR is_admin());
CREATE POLICY "cities_admin_write" ON supported_cities FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- activity_categories
CREATE POLICY "categories_select_all" ON activity_categories FOR SELECT USING (is_active OR is_admin());
CREATE POLICY "categories_admin_write" ON activity_categories FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- profiles (non-PII table)
CREATE POLICY "profiles_select_visible" ON profiles FOR SELECT USING (
  auth.uid() = id
  OR is_admin()
  OR (account_status = 'active' AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), id)))
);
CREATE POLICY "profiles_insert_self" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE OR REPLACE FUNCTION guard_profile_system_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  -- Allow server/service_role (auth.uid() IS NULL) and admins to update system fields
  IF auth.uid() IS NOT NULL AND NOT is_admin(auth.uid()) THEN
    IF NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.phone_verified IS DISTINCT FROM OLD.phone_verified
       OR NEW.identity_verified IS DISTINCT FROM OLD.identity_verified THEN
      RAISE EXCEPTION 'cannot_modify_system_profile_fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_system_columns ON profiles;
CREATE TRIGGER trg_guard_profile_system_columns
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION guard_profile_system_columns();

CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE
  USING (auth.uid() = id OR is_admin())
  WITH CHECK (auth.uid() = id OR is_admin());

-- user_private_data (strictly self or admin)
CREATE POLICY "private_data_select" ON user_private_data FOR SELECT USING (auth.uid() = user_id OR is_admin());
CREATE POLICY "private_data_update_self" ON user_private_data FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "private_data_insert_self" ON user_private_data FOR INSERT WITH CHECK (auth.uid() = user_id);

-- user_interests
CREATE POLICY "interests_select" ON user_interests FOR SELECT USING (auth.uid() = user_id OR is_admin() OR (auth.uid() IS NOT NULL AND NOT is_blocked_between(auth.uid(), user_id)));
CREATE POLICY "interests_write_self" ON user_interests FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- user_activity_preferences
CREATE POLICY "activity_prefs_select" ON user_activity_preferences FOR SELECT USING (auth.uid() = user_id OR is_admin() OR (auth.uid() IS NOT NULL AND NOT is_blocked_between(auth.uid(), user_id)));
CREATE POLICY "activity_prefs_write_self" ON user_activity_preferences FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- user_privacy_settings
CREATE POLICY "privacy_select_self_or_admin" ON user_privacy_settings FOR SELECT USING (auth.uid() = user_id OR is_admin());
CREATE POLICY "privacy_write_self" ON user_privacy_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- plans
CREATE POLICY "plans_select" ON plans FOR SELECT USING (
  is_admin()
  OR host_id = auth.uid()
  OR is_plan_participant(id)
  OR (visibility = 'public' AND status IN ('open', 'closed', 'completed') AND (auth.uid() IS NULL OR NOT is_blocked_between(auth.uid(), host_id)))
  OR EXISTS (SELECT 1 FROM plan_invitations i WHERE i.plan_id = plans.id AND i.invitee_id = auth.uid())
);
CREATE POLICY "plans_insert_host" ON plans FOR INSERT WITH CHECK (auth.uid() = host_id AND is_account_active());
CREATE POLICY "plans_update_host_or_admin" ON plans FOR UPDATE USING (auth.uid() = host_id OR is_admin()) WITH CHECK (auth.uid() = host_id OR is_admin());
CREATE POLICY "plans_delete_host_draft_or_admin" ON plans FOR DELETE USING ((auth.uid() = host_id AND status = 'draft') OR is_admin());

-- plan_participants
CREATE POLICY "participants_select" ON plan_participants FOR SELECT USING (
  is_admin()
  OR user_id = auth.uid()
  OR is_plan_host(plan_id)
  OR is_plan_participant(plan_id)
  OR (
    plan_participants.status = 'active'
    AND EXISTS (SELECT 1 FROM plans p WHERE p.id = plan_participants.plan_id AND p.visibility = 'public')
  )
);
-- Mutations happen via atomic RPCs (SECURITY DEFINER), deny direct client writes except admin
CREATE POLICY "participants_admin_write" ON plan_participants FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- plan_join_requests
CREATE POLICY "join_req_select" ON plan_join_requests FOR SELECT USING (
  auth.uid() = user_id OR is_plan_host(plan_id) OR is_admin()
);
CREATE POLICY "join_req_admin_write" ON plan_join_requests FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- saved_plans
CREATE POLICY "saved_plans_self" ON saved_plans FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- friends
CREATE POLICY "friends_select_own" ON friends FOR SELECT USING (auth.uid() = requester_id OR auth.uid() = addressee_id OR is_admin());
CREATE POLICY "friends_insert_requester" ON friends FOR INSERT WITH CHECK (
  auth.uid() = requester_id AND status = 'pending' AND NOT is_blocked_between(requester_id, addressee_id)
);
CREATE POLICY "friends_update_addressee" ON friends FOR UPDATE USING (auth.uid() = addressee_id) WITH CHECK (auth.uid() = addressee_id);
CREATE POLICY "friends_delete_either" ON friends FOR DELETE USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- plan_invitations
CREATE POLICY "invitations_select" ON plan_invitations FOR SELECT USING (
  auth.uid() = inviter_id OR auth.uid() = invitee_id OR is_plan_host(plan_id) OR is_admin()
);
CREATE POLICY "invitations_insert" ON plan_invitations FOR INSERT WITH CHECK (
  auth.uid() = inviter_id AND is_plan_participant(plan_id) AND NOT is_blocked_between(inviter_id, invitee_id)
);
CREATE POLICY "invitations_update_invitee" ON plan_invitations FOR UPDATE USING (auth.uid() = invitee_id) WITH CHECK (auth.uid() = invitee_id);

-- conversations
CREATE POLICY "conversations_select_members" ON conversations FOR SELECT USING (
  is_conversation_member(id) OR is_admin()
);

-- conversation_members
CREATE POLICY "conv_members_select" ON conversation_members FOR SELECT USING (
  is_conversation_member(conversation_id) OR user_id = auth.uid() OR is_admin()
);
CREATE POLICY "conv_members_update_read_self" ON conversation_members FOR UPDATE
  USING (user_id = auth.uid() AND is_active = true)
  WITH CHECK (user_id = auth.uid() AND is_active = true);

-- messages
CREATE POLICY "messages_select_members" ON messages FOR SELECT USING (
  is_conversation_member(conversation_id) OR is_admin()
);
CREATE POLICY "messages_insert_member" ON messages FOR INSERT WITH CHECK (
  auth.uid() = sender_id
  AND is_conversation_member(conversation_id)
  AND is_account_active()
  AND EXISTS (SELECT 1 FROM conversations c WHERE c.id = conversation_id AND NOT c.is_read_only)
);
CREATE POLICY "messages_update_sender_or_admin" ON messages FOR UPDATE
  USING (auth.uid() = sender_id OR is_admin())
  WITH CHECK (auth.uid() = sender_id OR is_admin());

-- polls
CREATE POLICY "polls_select_participants" ON polls FOR SELECT USING (is_plan_participant(plan_id) OR is_admin());

-- poll_options
CREATE POLICY "poll_options_select" ON poll_options FOR SELECT USING (
  EXISTS (SELECT 1 FROM polls p WHERE p.id = poll_options.poll_id AND (is_plan_participant(p.plan_id) OR is_admin()))
);

-- poll_votes
CREATE POLICY "poll_votes_select" ON poll_votes FOR SELECT USING (
  EXISTS (SELECT 1 FROM polls p WHERE p.id = poll_votes.poll_id AND (is_plan_participant(p.plan_id) OR is_admin()))
);

-- expenses
CREATE POLICY "expenses_select_participants" ON expenses FOR SELECT USING (is_plan_participant(plan_id) OR is_admin());
CREATE POLICY "expenses_soft_delete" ON expenses FOR UPDATE
  USING (auth.uid() = created_by OR is_admin())
  WITH CHECK (auth.uid() = created_by OR is_admin());

-- expense_splits
CREATE POLICY "expense_splits_select" ON expense_splits FOR SELECT USING (
  EXISTS (SELECT 1 FROM expenses e WHERE e.id = expense_splits.expense_id AND (is_plan_participant(e.plan_id) OR is_admin()))
);

-- expense_receipts
CREATE POLICY "receipts_select" ON expense_receipts FOR SELECT USING (is_plan_participant(plan_id) OR is_admin());
CREATE POLICY "receipts_insert" ON expense_receipts FOR INSERT WITH CHECK (
  auth.uid() = uploaded_by AND is_plan_participant(plan_id)
);

-- settlements
CREATE POLICY "settlements_select" ON settlements FOR SELECT USING (is_plan_participant(plan_id) OR is_admin());

-- attendance_records
CREATE POLICY "attendance_select" ON attendance_records FOR SELECT USING (
  user_id = auth.uid() OR is_plan_participant(plan_id) OR is_admin()
);
CREATE POLICY "attendance_write_host_or_self" ON attendance_records FOR INSERT WITH CHECK (
  (auth.uid() = user_id AND status IN ('confirmed_attended', 'user_cancelled'))
  OR is_plan_host(plan_id)
  OR is_admin()
);
CREATE POLICY "attendance_update_host_or_self" ON attendance_records FOR UPDATE
  USING (auth.uid() = user_id OR is_plan_host(plan_id) OR is_admin())
  WITH CHECK (auth.uid() = user_id OR is_plan_host(plan_id) OR is_admin());

-- reviews
CREATE POLICY "reviews_select" ON reviews FOR SELECT USING (
  (NOT is_hidden) OR reviewer_id = auth.uid() OR is_admin()
);
CREATE POLICY "reviews_insert_participant" ON reviews FOR INSERT WITH CHECK (
  auth.uid() = reviewer_id
  AND is_plan_participant(plan_id)
  AND EXISTS (SELECT 1 FROM plans p WHERE p.id = plan_id AND p.status = 'completed')
);
CREATE POLICY "reviews_update_admin" ON reviews FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- user_blocks
CREATE POLICY "blocks_self" ON user_blocks FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

-- reports
CREATE POLICY "reports_insert_self" ON reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "reports_select_self_or_admin" ON reports FOR SELECT USING (auth.uid() = reporter_id OR is_admin());
CREATE POLICY "reports_update_admin" ON reports FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- disputes
CREATE POLICY "disputes_insert_self" ON disputes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "disputes_select_self_or_admin" ON disputes FOR SELECT USING (auth.uid() = user_id OR is_admin());
CREATE POLICY "disputes_update_admin" ON disputes FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- trusted_contacts (strictly self only)
CREATE POLICY "trusted_contacts_self" ON trusted_contacts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- notifications
CREATE POLICY "notifications_select_self" ON notifications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "notifications_update_read_self" ON notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- notification_preferences
CREATE POLICY "notif_prefs_self" ON notification_preferences FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- user_devices
CREATE POLICY "devices_self" ON user_devices FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- verification_records
CREATE POLICY "verification_select_self_or_admin" ON verification_records FOR SELECT USING (auth.uid() = user_id OR is_admin());
CREATE POLICY "verification_insert_self" ON verification_records FOR INSERT WITH CHECK (
  auth.uid() = user_id AND status = 'pending'
);
CREATE POLICY "verification_update_admin" ON verification_records FOR UPDATE USING (is_admin()) WITH CHECK (is_admin());

-- admin_roles (read self or admin; only super_admin writes)
CREATE POLICY "admin_roles_select" ON admin_roles FOR SELECT USING (auth.uid() = user_id OR is_admin());
CREATE POLICY "admin_roles_super_write" ON admin_roles FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());

-- audit_logs (admin read only; writes via SECURITY DEFINER triggers/RPCs)
CREATE POLICY "audit_logs_select_admin" ON audit_logs FOR SELECT USING (is_admin());

-- ----------------------------------------------------------------------------
-- REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'messages', 'polls', 'poll_options', 'poll_votes', 'notifications',
    'plan_participants', 'plan_join_requests', 'expenses', 'settlements'
  ] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;
