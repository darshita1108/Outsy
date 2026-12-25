-- OUTSY v7 Migration: OUTSY Plus Monetization, Regional Pricing, Rolling Quotas, Boosts, Analytics & Webhook Idempotency
-- Non-destructive migration. Contains ZERO mock users, transactions, or fake subscriptions.

-- 1. Regional Pricing Configuration (remotely updatable without app release)
CREATE TABLE IF NOT EXISTS regional_pricing_config (
  region_code text PRIMARY KEY CHECK (region_code IN ('IN', 'US', 'CA', 'GB', 'EU', 'DEFAULT')),
  display_name text NOT NULL,
  currency text NOT NULL,
  tax_note text NOT NULL DEFAULT '',
  free_social_requests_7d integer NOT NULL DEFAULT 4,
  free_date_interests_7d integer NOT NULL DEFAULT 4,
  free_active_joined integer NOT NULL DEFAULT 3,
  free_active_created integer NOT NULL DEFAULT 2,
  free_saved_plans integer NOT NULL DEFAULT 10,
  free_rewind_7d integer NOT NULL DEFAULT 1,
  plus_social_requests_7d integer NOT NULL DEFAULT 20,
  plus_date_interests_7d integer NOT NULL DEFAULT 20,
  plus_active_joined integer NOT NULL DEFAULT 10,
  plus_active_created integer NOT NULL DEFAULT 8,
  plus_rewind_7d integer NOT NULL DEFAULT 10,
  plus_included_monthly_boosts integer NOT NULL DEFAULT 1,
  intro_offer_enabled boolean NOT NULL DEFAULT false,
  intro_offer_amount_minor integer,
  intro_offer_cohort_tag text,
  intro_offer_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Subscription Products & Plans
CREATE TABLE IF NOT EXISTS subscription_products (
  id text PRIMARY KEY,
  tier text NOT NULL CHECK (tier IN ('outsy_plus', 'boost_pack')),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES subscription_products(id) ON DELETE CASCADE,
  region_code text NOT NULL REFERENCES regional_pricing_config(region_code),
  billing_interval text NOT NULL CHECK (billing_interval IN ('monthly', 'quarterly', 'annual', 'one_time')),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL,
  apple_product_id text,
  google_product_id text,
  razorpay_plan_id text,
  stripe_price_id text,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. User Subscriptions (authoritative provider state)
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  plan_id text REFERENCES subscription_plans(id),
  region_code text NOT NULL DEFAULT 'IN',
  provider text NOT NULL CHECK (provider IN ('apple_iap', 'google_play', 'razorpay_web', 'stripe_web')),
  provider_subscription_id text UNIQUE,
  status text NOT NULL DEFAULT 'free'
    CHECK (status IN ('free', 'pending_purchase', 'active', 'grace_period', 'payment_failed', 'cancelled_active', 'expired', 'refunded', 'revoked')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  intro_offer_used boolean NOT NULL DEFAULT false,
  last_provider_event_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_status ON user_subscriptions (user_id, status);

-- 4. User Entitlements (read-fast materialized state; server-write only!)
CREATE TABLE IF NOT EXISTS user_entitlements (
  user_id uuid PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  tier text NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'outsy_plus')),
  region_code text NOT NULL DEFAULT 'IN',
  boost_credits integer NOT NULL DEFAULT 0 CHECK (boost_credits >= 0),
  travel_mode_city text,
  expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Payment Transactions (NO raw card details ever!)
CREATE TABLE IF NOT EXISTS payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES user_subscriptions(id) ON DELETE SET NULL,
  provider text NOT NULL,
  provider_payment_id text UNIQUE,
  amount_minor integer NOT NULL,
  currency text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'succeeded', 'failed', 'refunded', 'disputed')),
  receipt_url text,
  idempotency_key text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Idempotent Webhook Event Log (dedupe + out-of-order safety)
CREATE TABLE IF NOT EXISTS payment_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  payload_redacted jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_event_id)
);

-- 7. Usage Quotas & Rolling 7-Day Usage Events
CREATE TABLE IF NOT EXISTS usage_quotas (
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  metric text NOT NULL CHECK (metric IN ('social_join_requests', 'date_interests', 'rewind_skips', 'saved_plans', 'active_joined_plans', 'active_created_plans')),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  window_reset_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, metric)
);

CREATE TABLE IF NOT EXISTS usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  metric text NOT NULL,
  plan_id uuid REFERENCES plans(id) ON DELETE SET NULL,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_events_user_metric_created
  ON usage_events (user_id, metric, created_at DESC);

-- 8. Plan Boost Purchases & Activations
CREATE TABLE IF NOT EXISTS plan_boost_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  pack_id text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  transaction_id uuid REFERENCES payment_transactions(id),
  source text NOT NULL CHECK (source IN ('purchase', 'plus_monthly_grant')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plan_boost_activations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'refunded')),
  UNIQUE (plan_id, starts_at)
);

CREATE INDEX IF NOT EXISTS idx_boost_activations_active ON plan_boost_activations (status, expires_at);

-- 9. Measured Plan Engagement Analytics (no private viewer identities!)
CREATE TABLE IF NOT EXISTS plan_engagement_analytics (
  plan_id uuid PRIMARY KEY REFERENCES plans(id) ON DELETE CASCADE,
  views_count integer NOT NULL DEFAULT 0,
  saves_count integer NOT NULL DEFAULT 0,
  interests_count integer NOT NULL DEFAULT 0,
  requests_count integer NOT NULL DEFAULT 0,
  accepted_count integer NOT NULL DEFAULT 0,
  confirmed_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS on all 12 new tables
ALTER TABLE regional_pricing_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_provider_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_quotas ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_boost_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_boost_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_engagement_analytics ENABLE ROW LEVEL SECURITY;

-- Public read on pricing catalog (non-sensitive)
DROP POLICY IF EXISTS "pricing_public_read" ON regional_pricing_config;
CREATE POLICY "pricing_public_read" ON regional_pricing_config FOR SELECT USING (auth.role() IN ('anon', 'authenticated'));

DROP POLICY IF EXISTS "sub_products_public_read" ON subscription_products;
CREATE POLICY "sub_products_public_read" ON subscription_products FOR SELECT USING (active = true);

DROP POLICY IF EXISTS "sub_plans_public_read" ON subscription_plans;
CREATE POLICY "sub_plans_public_read" ON subscription_plans FOR SELECT USING (active = true);

-- Owner-read ONLY (clients NEVER write subscriptions, entitlements, transactions, or webhooks!)
DROP POLICY IF EXISTS "user_subs_owner_read" ON user_subscriptions;
CREATE POLICY "user_subs_owner_read" ON user_subscriptions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user_entitlements_owner_read" ON user_entitlements;
CREATE POLICY "user_entitlements_owner_read" ON user_entitlements FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "payment_tx_owner_read" ON payment_transactions;
CREATE POLICY "payment_tx_owner_read" ON payment_transactions FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "usage_quotas_owner_read" ON usage_quotas;
CREATE POLICY "usage_quotas_owner_read" ON usage_quotas FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "usage_events_owner_read" ON usage_events;
CREATE POLICY "usage_events_owner_read" ON usage_events FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "boost_purchases_owner_read" ON plan_boost_purchases;
CREATE POLICY "boost_purchases_owner_read" ON plan_boost_purchases FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "boost_activations_read" ON plan_boost_activations;
CREATE POLICY "boost_activations_read" ON plan_boost_activations FOR SELECT USING (auth.uid() = user_id OR status = 'active');

DROP POLICY IF EXISTS "plan_analytics_host_read" ON plan_engagement_analytics;
CREATE POLICY "plan_analytics_host_read" ON plan_engagement_analytics FOR SELECT USING (
  EXISTS (SELECT 1 FROM plans p WHERE p.id = plan_engagement_analytics.plan_id AND p.host_id = auth.uid())
);

-- Atomic Rolling 7-Day Quota Enforcement RPC (FOR UPDATE prevents race-condition bypass!)
CREATE OR REPLACE FUNCTION consume_quota_atomic(
  p_metric text,
  p_idempotency_key text,
  p_plan_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ent user_entitlements%ROWTYPE;
  v_cfg regional_pricing_config%ROWTYPE;
  v_used integer;
  v_limit integer;
  v_oldest timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  -- Idempotency check first (safe on retries)
  IF EXISTS (SELECT 1 FROM usage_events WHERE idempotency_key = p_idempotency_key) THEN
    RETURN jsonb_build_object('allowed', true, 'deduplicated', true);
  END IF;

  -- Lock user entitlement row to serialize concurrent calls
  INSERT INTO user_entitlements (user_id) VALUES (v_uid) ON CONFLICT DO NOTHING;
  SELECT * INTO v_ent FROM user_entitlements WHERE user_id = v_uid FOR UPDATE;

  SELECT * INTO v_cfg FROM regional_pricing_config WHERE region_code = coalesce(v_ent.region_code, 'IN');
  IF NOT FOUND THEN
    SELECT * INTO v_cfg FROM regional_pricing_config WHERE region_code = 'DEFAULT';
  END IF;

  IF p_metric = 'social_join_requests' THEN
    v_limit := CASE WHEN v_ent.tier = 'outsy_plus' AND (v_ent.expires_at IS NULL OR v_ent.expires_at > now())
                    THEN coalesce(v_cfg.plus_social_requests_7d, 20)
                    ELSE coalesce(v_cfg.free_social_requests_7d, 4) END;
  ELSIF p_metric = 'date_interests' THEN
    v_limit := CASE WHEN v_ent.tier = 'outsy_plus' AND (v_ent.expires_at IS NULL OR v_ent.expires_at > now())
                    THEN coalesce(v_cfg.plus_date_interests_7d, 20)
                    ELSE coalesce(v_cfg.free_date_interests_7d, 4) END;
  ELSIF p_metric = 'rewind_skips' THEN
    v_limit := CASE WHEN v_ent.tier = 'outsy_plus' AND (v_ent.expires_at IS NULL OR v_ent.expires_at > now())
                    THEN coalesce(v_cfg.plus_rewind_7d, 10)
                    ELSE coalesce(v_cfg.free_rewind_7d, 1) END;
  ELSE
    RAISE EXCEPTION 'unsupported_quota_metric';
  END IF;

  SELECT count(*), min(created_at)
    INTO v_used, v_oldest
    FROM usage_events
   WHERE user_id = v_uid
     AND metric = p_metric
     AND created_at > now() - interval '7 days';

  IF v_used >= v_limit THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'reason', 'quota_exceeded',
      'used', v_used,
      'limit', v_limit,
      'next_reset_at', v_oldest + interval '7 days'
    );
  END IF;

  INSERT INTO usage_events (user_id, metric, plan_id, idempotency_key)
  VALUES (v_uid, p_metric, p_plan_id, p_idempotency_key);

  RETURN jsonb_build_object(
    'allowed', true,
    'used', v_used + 1,
    'limit', v_limit,
    'remaining', v_limit - (v_used + 1)
  );
END;
$$;

-- Atomic Plan Boost Activation RPC
CREATE OR REPLACE FUNCTION activate_plan_boost_atomic(
  p_plan_id uuid,
  p_duration_hours integer DEFAULT 24
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ent user_entitlements%ROWTYPE;
  v_plan plans%ROWTYPE;
  v_expires timestamptz := now() + make_interval(hours => p_duration_hours);
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  SELECT * INTO v_plan FROM plans WHERE id = p_plan_id FOR UPDATE;
  IF NOT FOUND OR v_plan.host_id <> v_uid THEN RAISE EXCEPTION 'not_plan_host'; END IF;
  IF v_plan.status <> 'open' THEN RAISE EXCEPTION 'plan_not_active'; END IF;

  IF EXISTS (
    SELECT 1 FROM plan_boost_activations
     WHERE plan_id = p_plan_id AND status = 'active' AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'plan_already_boosted';
  END IF;

  SELECT * INTO v_ent FROM user_entitlements WHERE user_id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_ent.boost_credits < 1 THEN
    RAISE EXCEPTION 'insufficient_boost_credits';
  END IF;

  UPDATE user_entitlements SET boost_credits = boost_credits - 1, updated_at = now() WHERE user_id = v_uid;

  INSERT INTO plan_boost_activations (plan_id, user_id, starts_at, expires_at, status)
  VALUES (p_plan_id, v_uid, now(), v_expires, 'active');

  RETURN jsonb_build_object('activated', true, 'expires_at', v_expires, 'remaining_credits', v_ent.boost_credits - 1);
END;
$$;
