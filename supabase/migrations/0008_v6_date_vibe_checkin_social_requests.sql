-- OUTSY v6 Migration: Date Vibes, Icebreakers, Voice Notes on Requests/Messages & Private Post-Date Check-Ins
-- Non-destructive migration. Contains ZERO mock data.

-- 1. Date vibe on date_plan_details
ALTER TABLE date_plan_details
  ADD COLUMN IF NOT EXISTS vibe text
    CHECK (vibe IS NULL OR vibe IN ('chill', 'fun', 'romantic', 'adventure', 'deep', 'casual'));

-- 2. Icebreaker + optional voice note on date_interests
ALTER TABLE date_interests
  ADD COLUMN IF NOT EXISTS icebreaker text,
  ADD COLUMN IF NOT EXISTS voice_uri text,
  ADD COLUMN IF NOT EXISTS voice_duration_ms integer;

-- 3. Optional voice note on date_messages & Social plan_join_requests
ALTER TABLE date_messages
  ADD COLUMN IF NOT EXISTS voice_uri text,
  ADD COLUMN IF NOT EXISTS voice_duration_ms integer;

ALTER TABLE plan_join_requests
  ADD COLUMN IF NOT EXISTS voice_uri text,
  ADD COLUMN IF NOT EXISTS voice_duration_ms integer;

-- 4. Private Post-Date Check-Ins (never publicly exposed; prevents single-user penalty!)
CREATE TABLE IF NOT EXISTS date_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  outcome text NOT NULL
    CHECK (outcome IN ('met', 'rescheduled', 'could_not_make_it', 'no_show', 'prefer_not_to_say')),
  would_meet_again text CHECK (would_meet_again IS NULL OR would_meet_again IN ('yes', 'maybe', 'no')),
  experience text CHECK (experience IS NULL OR experience IN ('great', 'good', 'okay')),
  showed_up text CHECK (showed_up IS NULL OR showed_up IN ('yes', 'no')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, user_id)
);

ALTER TABLE date_checkins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "date_checkins_owner_only" ON date_checkins;
CREATE POLICY "date_checkins_owner_only" ON date_checkins
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
