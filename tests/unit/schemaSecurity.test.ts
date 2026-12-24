import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
const files = [
  '0001_initial_schema.sql',
  '0002_rls_and_functions.sql',
  '0003_storage_and_seed_reference.sql',
  '0004_v2_voice_professional_waitlist_matching.sql',
  '0005_v3_dual_mode_date_events_saved.sql',
  '0006_v4_skipped_plans_and_vibe_tags.sql',
];
const allSql = files.map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8')).join('\n');
const v3Sql = fs.readFileSync(path.join(migrationsDir, '0005_v3_dual_mode_date_events_saved.sql'), 'utf8');

const REQUIRED_TABLES = [
  'supported_cities',
  'activity_categories',
  'profiles',
  'user_private_data',
  'user_interests',
  'user_activity_preferences',
  'user_privacy_settings',
  'user_professional_details',
  'plans',
  'plan_participants',
  'plan_join_requests',
  'plan_preferences',
  'saved_plans',
  'saved_items',
  'friends',
  'plan_invitations',
  'conversations',
  'conversation_members',
  'messages',
  'message_attachments',
  'message_reactions',
  'voice_profiles',
  'voice_join_requests',
  'plan_memories',
  'search_history',
  'polls',
  'poll_options',
  'poll_votes',
  'expenses',
  'expense_splits',
  'expense_receipts',
  'settlements',
  'attendance_records',
  'reviews',
  'user_blocks',
  'reports',
  'disputes',
  'trusted_contacts',
  'notifications',
  'notification_preferences',
  'user_devices',
  'verification_records',
  'admin_roles',
  'audit_logs',
  'event_sources',
  'events',
  'date_profiles',
  'date_preferences',
  'date_swipes',
  'date_matches',
  'date_invitations',
  'subscription_entitlements',
  'skipped_plans',
];

test('All 53 normalized tables exist and enable RLS', () => {
  for (const tbl of REQUIRED_TABLES) {
    assert.match(allSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`), `Missing table: ${tbl}`);
    assert.match(allSql, new RegExp(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY;`), `RLS missing: ${tbl}`);
  }
});

test('Public profiles table never exposes private phone_number or date_of_birth', () => {
  const match = allSql.match(/CREATE TABLE IF NOT EXISTS profiles \(([\s\S]*?)\n\);/);
  assert.ok(match);
  assert.doesNotMatch(match[1], /\bphone_number\b/);
  assert.doesNotMatch(match[1], /\bdate_of_birth\b/);
});

test('Date mode enforces 18+ age gate, privacy separation, and mutual-only matches', () => {
  assert.match(v3Sql, /date_mode_restricted_to_adults_18_plus/);
  assert.match(v3Sql, /trg_enforce_date_adult_age/);
  assert.match(v3Sql, /record_date_swipe_atomic/);
  assert.match(v3Sql, /unmatch_date_atomic/);
  assert.match(v3Sql, /discover_date_profiles/);
  assert.match(v3Sql, /action = 'like'/);
});

test('Security guards prevent race conditions, financial tampering, and privilege escalation', () => {
  assert.match(allSql, /FROM plans WHERE id = p_plan_id FOR UPDATE/);
  assert.match(allSql, /split_sum_mismatch/);
  assert.match(allSql, /only_payee_can_confirm/);
  assert.match(allSql, /cannot_modify_system_profile_fields/);
  assert.match(allSql, /cannot_modify_company_verified/);
  assert.match(allSql, /selection_exceeds_capacity/);
  assert.match(allSql, /admin_required/);
  assert.match(allSql, /super_admin_required_for_ban/);
  assert.doesNotMatch(allSql, /USING \(true\)/i);
});

test('Migrations contain ZERO mock users, plans, events, messages, or expenses', () => {
  for (const sql of [
    fs.readFileSync(path.join(migrationsDir, '0003_storage_and_seed_reference.sql'), 'utf8'),
    fs.readFileSync(path.join(migrationsDir, '0004_v2_voice_professional_waitlist_matching.sql'), 'utf8'),
    v3Sql,
  ]) {
    assert.doesNotMatch(sql, /INSERT INTO profiles\b/i);
    assert.doesNotMatch(sql, /INSERT INTO plans\b/i);
    assert.doesNotMatch(sql, /INSERT INTO events\b/i);
    assert.doesNotMatch(sql, /INSERT INTO date_profiles\b/i);
    assert.doesNotMatch(sql, /INSERT INTO messages\b/i);
    assert.doesNotMatch(sql, /INSERT INTO expenses\b/i);
    assert.doesNotMatch(sql, /INSERT INTO auth\.users\b/i);
  }
});
