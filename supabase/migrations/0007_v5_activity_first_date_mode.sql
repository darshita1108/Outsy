-- OUTSY v5 Migration: Activity-First Date Mode (1-to-1 Date Plans, Interests, Mutual Confirmation, Private Conversations)
-- Non-destructive migration. Preserves 100% of existing Social mode tables, policies, and data.
-- Contains ZERO mock users, plans, events, messages, or expenses.

-- 1. Add explicit mode discriminator to canonical plans table (defaults to 'social')
ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'social'
    CHECK (mode IN ('social', 'date'));

CREATE INDEX IF NOT EXISTS idx_plans_mode_status_starts
  ON plans (mode, status, starts_at)
  WHERE status = 'open';

-- 2. Extend date_preferences with activity-first onboarding & privacy settings
ALTER TABLE date_preferences
  ADD COLUMN IF NOT EXISTS gender_identity text
    CHECK (gender_identity IS NULL OR gender_identity IN ('man', 'woman', 'non_binary', 'prefer_not_to_say')),
  ADD COLUMN IF NOT EXISTS dating_intentions text[] NOT NULL DEFAULT ARRAY['exploring']::text[],
  ADD COLUMN IF NOT EXISTS open_to_intentions text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS preferred_activities text[] NOT NULL DEFAULT ARRAY[]::text[],
  ADD COLUMN IF NOT EXISTS ideal_first_date text,
  ADD COLUMN IF NOT EXISTS optional_orientation_label text,
  ADD COLUMN IF NOT EXISTS disclose_intention boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS date_mode_status text NOT NULL DEFAULT 'active'
    CHECK (date_mode_status IN ('active', 'paused')),
  ADD COLUMN IF NOT EXISTS onboarding_completed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS visibility_settings jsonb NOT NULL DEFAULT '{"show_age": true, "show_location": true}'::jsonb;

-- 3. Date plan metadata (1:1 extension of plans where mode = 'date')
CREATE TABLE IF NOT EXISTS date_plan_details (
  plan_id uuid PRIMARY KEY REFERENCES plans(id) ON DELETE CASCADE,
  preferred_min_age integer NOT NULL DEFAULT 18 CHECK (preferred_min_age >= 18),
  preferred_max_age integer NOT NULL DEFAULT 65 CHECK (preferred_max_age <= 100 AND preferred_max_age >= preferred_min_age),
  eligible_genders text[] NOT NULL DEFAULT ARRAY['everyone']::text[],
  dating_intention_override text
    CHECK (dating_intention_override IS NULL OR dating_intention_override IN ('serious', 'long_term', 'casual', 'exploring', 'open', 'not_sure')),
  disclose_intention boolean NOT NULL DEFAULT false,
  verified_only boolean NOT NULL DEFAULT false,
  location_tbd boolean NOT NULL DEFAULT false,
  private_address text,
  accepted_participant_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE date_plan_details ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_plan_details_read_public_or_owner" ON date_plan_details;
CREATE POLICY "date_plan_details_read_public_or_owner" ON date_plan_details
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM plans p
      WHERE p.id = date_plan_details.plan_id
        AND p.mode = 'date'
        AND (p.host_id = auth.uid() OR accepted_participant_id = auth.uid() OR p.status = 'open')
    )
  );

DROP POLICY IF EXISTS "date_plan_details_owner_write" ON date_plan_details;
CREATE POLICY "date_plan_details_owner_write" ON date_plan_details
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM plans p
      WHERE p.id = date_plan_details.plan_id AND p.host_id = auth.uid() AND p.mode = 'date'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM plans p
      WHERE p.id = date_plan_details.plan_id AND p.host_id = auth.uid() AND p.mode = 'date'
    )
  );

-- 4. Saved Date Plans (isolated from Social saved_plans — saving NEVER sends interest)
CREATE TABLE IF NOT EXISTS date_saved_plans (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id)
);

ALTER TABLE date_saved_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_saved_plans_own" ON date_saved_plans;
CREATE POLICY "date_saved_plans_own" ON date_saved_plans
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Date Interests (separate from Social plan_join_requests)
CREATE TABLE IF NOT EXISTS date_interests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  introduction_message text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn', 'confirmation_pending', 'confirmed', 'expired', 'cancelled')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '72 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, sender_id),
  CHECK (sender_id <> creator_id)
);

CREATE INDEX IF NOT EXISTS idx_date_interests_creator_status ON date_interests (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_date_interests_sender_status ON date_interests (sender_id, status);

ALTER TABLE date_interests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_interests_participants_read" ON date_interests;
CREATE POLICY "date_interests_participants_read" ON date_interests
  FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = creator_id);

-- 6. Mutual Date Confirmations (strictly 1-to-1 per Date Plan)
CREATE TABLE IF NOT EXISTS date_confirmations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL UNIQUE REFERENCES plans(id) ON DELETE CASCADE,
  interest_id uuid NOT NULL UNIQUE REFERENCES date_interests(id) ON DELETE CASCADE,
  participant_a uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant_b uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant_a_confirmed boolean NOT NULL DEFAULT false,
  participant_b_confirmed boolean NOT NULL DEFAULT false,
  confirmation_status text NOT NULL DEFAULT 'pending'
    CHECK (confirmation_status IN ('pending', 'confirmed', 'reconfirmation_required', 'cancelled')),
  plan_revision integer NOT NULL DEFAULT 1,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (participant_a <> participant_b)
);

ALTER TABLE date_confirmations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_confirmations_participants_read" ON date_confirmations;
CREATE POLICY "date_confirmations_participants_read" ON date_confirmations
  FOR SELECT
  USING (auth.uid() = participant_a OR auth.uid() = participant_b);

-- 7. Private 1-to-1 Date Conversations (unlocked ONLY after mutual confirmation)
CREATE TABLE IF NOT EXISTS date_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL UNIQUE REFERENCES plans(id) ON DELETE CASCADE,
  participant_a uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  participant_b uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'read_only', 'cancelled', 'unmatched')),
  muted_by uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  last_message_preview text,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (participant_a <> participant_b)
);

CREATE TABLE IF NOT EXISTS date_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES date_conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  is_system boolean NOT NULL DEFAULT false,
  client_temp_id text,
  read_by uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_date_messages_temp_dedupe
  ON date_messages (conversation_id, sender_id, client_temp_id)
  WHERE client_temp_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_date_messages_conv_created
  ON date_messages (conversation_id, created_at);

ALTER TABLE date_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE date_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_conversations_participants_only" ON date_conversations;
CREATE POLICY "date_conversations_participants_only" ON date_conversations
  FOR SELECT
  USING (
    (auth.uid() = participant_a OR auth.uid() = participant_b)
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks b
      WHERE (b.blocker_id = participant_a AND b.blocked_id = participant_b)
         OR (b.blocker_id = participant_b AND b.blocked_id = participant_a)
    )
  );

DROP POLICY IF EXISTS "date_messages_participants_only_read" ON date_messages;
CREATE POLICY "date_messages_participants_only_read" ON date_messages
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM date_conversations c
      WHERE c.id = date_messages.conversation_id
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = c.participant_a AND b.blocked_id = c.participant_b)
             OR (b.blocker_id = c.participant_b AND b.blocked_id = c.participant_a)
        )
    )
  );

DROP POLICY IF EXISTS "date_messages_participants_only_insert" ON date_messages;
CREATE POLICY "date_messages_participants_only_insert" ON date_messages
  FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM date_conversations c
      WHERE c.id = date_messages.conversation_id
        AND c.status = 'active'
        AND (c.participant_a = auth.uid() OR c.participant_b = auth.uid())
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = c.participant_a AND b.blocked_id = c.participant_b)
             OR (b.blocker_id = c.participant_b AND b.blocked_id = c.participant_a)
        )
    )
  );

-- 8. Atomic RPCs (concurrency-safe FOR UPDATE locking prevents 1-to-1 overbooking!)

CREATE OR REPLACE FUNCTION send_date_interest_atomic(
  p_plan_id uuid,
  p_intro text DEFAULT ''
) RETURNS date_interests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_plan plans%ROWTYPE;
  v_detail date_plan_details%ROWTYPE;
  v_existing date_interests%ROWTYPE;
  v_row date_interests%ROWTYPE;
  v_dob date;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT date_of_birth INTO v_dob FROM user_private_data WHERE user_id = v_uid;
  IF v_dob IS NULL OR age(current_date, v_dob) < interval '18 years' THEN
    RAISE EXCEPTION 'date_mode_restricted_to_adults_18_plus';
  END IF;

  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND OR v_plan.mode <> 'date' THEN RAISE EXCEPTION 'date_plan_not_found'; END IF;
  IF v_plan.host_id = v_uid THEN RAISE EXCEPTION 'cannot_request_own_plan'; END IF;
  IF v_plan.status <> 'open' OR v_plan.starts_at <= now() THEN RAISE EXCEPTION 'plan_not_active'; END IF;

  SELECT * INTO v_detail FROM date_plan_details WHERE plan_id = p_plan_id;
  IF v_detail.accepted_participant_id IS NOT NULL THEN RAISE EXCEPTION 'plan_full'; END IF;

  IF EXISTS (
    SELECT 1 FROM user_blocks b
    WHERE (b.blocker_id = v_uid AND b.blocked_id = v_plan.host_id)
       OR (b.blocker_id = v_plan.host_id AND b.blocked_id = v_uid)
  ) THEN RAISE EXCEPTION 'user_blocked'; END IF;

  SELECT * INTO v_existing FROM date_interests WHERE plan_id = p_plan_id AND sender_id = v_uid;
  IF FOUND AND v_existing.status IN ('pending', 'accepted', 'confirmation_pending', 'confirmed') THEN
    RAISE EXCEPTION 'duplicate_date_interest';
  END IF;

  INSERT INTO date_interests (plan_id, sender_id, creator_id, introduction_message, status)
  VALUES (p_plan_id, v_uid, v_plan.host_id, left(coalesce(p_intro, ''), 500), 'pending')
  ON CONFLICT (plan_id, sender_id) DO UPDATE
    SET introduction_message = excluded.introduction_message,
        status = 'pending',
        expires_at = now() + interval '72 hours',
        updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION respond_date_interest_atomic(
  p_interest_id uuid,
  p_action text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_interest date_interests%ROWTYPE;
  v_plan plans%ROWTYPE;
  v_detail date_plan_details%ROWTYPE;
  v_conf date_confirmations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_interest FROM date_interests WHERE id = p_interest_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'interest_not_found'; END IF;
  IF v_interest.creator_id <> v_uid THEN RAISE EXCEPTION 'not_plan_host'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = v_interest.plan_id FOR UPDATE;
  IF v_plan.status <> 'open' THEN RAISE EXCEPTION 'plan_not_active'; END IF;

  IF p_action = 'decline' THEN
    UPDATE date_interests SET status = 'declined', updated_at = now() WHERE id = p_interest_id;
    RETURN jsonb_build_object('status', 'declined');
  END IF;

  IF p_action <> 'accept' THEN RAISE EXCEPTION 'invalid_action'; END IF;

  SELECT * INTO v_detail FROM date_plan_details WHERE plan_id = v_interest.plan_id FOR UPDATE;
  IF v_detail.accepted_participant_id IS NOT NULL AND v_detail.accepted_participant_id <> v_interest.sender_id THEN
    RAISE EXCEPTION 'plan_full';
  END IF;

  -- Move to two-sided confirmation pending (host acceptance alone never unlocks chat!)
  UPDATE date_interests SET status = 'confirmation_pending', updated_at = now() WHERE id = p_interest_id;
  UPDATE date_plan_details SET accepted_participant_id = v_interest.sender_id, updated_at = now() WHERE plan_id = v_interest.plan_id;

  INSERT INTO date_confirmations (
    plan_id, interest_id, participant_a, participant_b,
    participant_a_confirmed, participant_b_confirmed, confirmation_status, plan_revision
  )
  VALUES (
    v_interest.plan_id, v_interest.id, v_interest.creator_id, v_interest.sender_id,
    true, false, 'pending', coalesce(v_detail.revision, 1)
  )
  ON CONFLICT (plan_id) DO UPDATE
    SET participant_a_confirmed = true,
        updated_at = now()
  RETURNING * INTO v_conf;

  RETURN jsonb_build_object('status', 'confirmation_pending', 'confirmation_id', v_conf.id);
END;
$$;

CREATE OR REPLACE FUNCTION confirm_date_atomic(
  p_plan_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_conf date_confirmations%ROWTYPE;
  v_plan plans%ROWTYPE;
  v_conv date_conversations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND OR v_plan.mode <> 'date' THEN RAISE EXCEPTION 'date_plan_not_found'; END IF;
  IF v_plan.status = 'cancelled' THEN RAISE EXCEPTION 'plan_cancelled'; END IF;

  SELECT * INTO v_conf FROM date_confirmations WHERE plan_id = p_plan_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'confirmation_not_found'; END IF;

  IF v_uid = v_conf.participant_a THEN
    v_conf.participant_a_confirmed := true;
  ELSIF v_uid = v_conf.participant_b THEN
    v_conf.participant_b_confirmed := true;
  ELSE
    RAISE EXCEPTION 'not_confirmation_participant';
  END IF;

  IF v_conf.participant_a_confirmed AND v_conf.participant_b_confirmed THEN
    UPDATE date_confirmations
      SET participant_a_confirmed = true,
          participant_b_confirmed = true,
          confirmation_status = 'confirmed',
          confirmed_at = coalesce(confirmed_at, now()),
          updated_at = now()
      WHERE id = v_conf.id
      RETURNING * INTO v_conf;

    UPDATE date_interests SET status = 'confirmed', updated_at = now() WHERE id = v_conf.interest_id;
    UPDATE plans SET status = 'closed', current_participants = 2, updated_at = now() WHERE id = p_plan_id;

    INSERT INTO date_conversations (plan_id, participant_a, participant_b, status)
    VALUES (p_plan_id, v_conf.participant_a, v_conf.participant_b, 'active')
    ON CONFLICT (plan_id) DO UPDATE SET status = 'active', updated_at = now()
    RETURNING * INTO v_conv;

    RETURN jsonb_build_object(
      'confirmation_status', 'confirmed',
      'conversation_id', v_conv.id
    );
  ELSE
    UPDATE date_confirmations
      SET participant_a_confirmed = v_conf.participant_a_confirmed,
          participant_b_confirmed = v_conf.participant_b_confirmed,
          updated_at = now()
      WHERE id = v_conf.id;

    RETURN jsonb_build_object('confirmation_status', 'pending');
  END IF;
END;
$$;
