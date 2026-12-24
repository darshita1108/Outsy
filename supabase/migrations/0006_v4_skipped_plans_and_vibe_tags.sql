-- ============================================================================
-- OUTSY Database Schema — Migration 0006: Skipped Plans & Vibe Tags
-- Additive migration supporting Swipe Discovery (skip / undo persistence)
-- and curated vibe tags on plans. ZERO mock data, ZERO destructive changes.
-- ============================================================================

-- Add optional vibe tags & cover image support if not already present
ALTER TABLE plans
  ADD COLUMN IF NOT EXISTS vibe_tags text[] NOT NULL DEFAULT '{}';

-- 53. SKIPPED PLANS (persists left-swipes so skipped plans don't repeat)
CREATE TABLE IF NOT EXISTS skipped_plans (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_id)
);

CREATE INDEX IF NOT EXISTS idx_skipped_plans_user_created
  ON skipped_plans (user_id, created_at DESC);

ALTER TABLE skipped_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "skipped_plans_select_own" ON skipped_plans;
CREATE POLICY "skipped_plans_select_own"
  ON skipped_plans FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "skipped_plans_insert_own" ON skipped_plans;
CREATE POLICY "skipped_plans_insert_own"
  ON skipped_plans FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "skipped_plans_delete_own" ON skipped_plans;
CREATE POLICY "skipped_plans_delete_own"
  ON skipped_plans FOR DELETE
  USING (auth.uid() = user_id);
