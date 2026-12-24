// Live End-to-End Integration Test Suite for OUTSY
// Runs the complete 19-step User A / User B journey + RLS authorization checks
// against a REAL Supabase instance.
//
// Required env vars to run:
//   EXPO_PUBLIC_SUPABASE_URL
//   EXPO_PUBLIC_SUPABASE_ANON_KEY
//   SUPABASE_SERVICE_ROLE_KEY   (used ONLY in tests to provision/cleanup temp test users)
//
// Run:
//   npm run test:e2e

import test from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const hasLiveCreds = Boolean(url && anonKey && serviceKey && url.startsWith('https://'));

test(
  'Complete 19-step OUTSY E2E journey + RLS security suite',
  { skip: !hasLiveCreds && 'Set EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY to execute live backend E2E tests.' },
  async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const admin = createClient(url!, serviceKey!);

    const ts = Date.now();
    const emailA = `e2e-a-${ts}@outsy.test`;
    const emailB = `e2e-b-${ts}@outsy.test`;
    const pw = `OutsyTest!${ts}`;

    const { data: uA, error: eA } = await admin.auth.admin.createUser({
      email: emailA,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: 'Test User A' },
    });
    assert.ifError(eA);
    const { data: uB, error: eB } = await admin.auth.admin.createUser({
      email: emailB,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: 'Test User B' },
    });
    assert.ifError(eB);

    const clientA = createClient(url!, anonKey!);
    const clientB = createClient(url!, anonKey!);

    try {
      // 1-2. Both sign in
      assert.ifError((await clientA.auth.signInWithPassword({ email: emailA, password: pw })).error);
      assert.ifError((await clientB.auth.signInWithPassword({ email: emailB, password: pw })).error);

      // 3. Complete onboarding
      assert.ifError(
        (await clientA.from('profiles').update({ city: 'Bengaluru', onboarding_completed: true }).eq('id', uA.user.id)).error
      );
      assert.ifError(
        (await clientB.from('profiles').update({ city: 'Bengaluru', onboarding_completed: true }).eq('id', uB.user.id)).error
      );

      // Verify user B cannot escalate their own identity_verified flag (system column guard!)
      const escAttempt = await clientB.from('profiles').update({ identity_verified: true }).eq('id', uB.user.id);
      assert.ok(escAttempt.error, 'System column guard must block self verification escalation');

      // 4. User A creates a movie outing
      const { data: movieCat } = await clientA.from('activity_categories').select('id').eq('slug', 'movies').single();
      assert.ok(movieCat);
      const startsAt = new Date(Date.now() + 86400 * 1000).toISOString();
      const { data: plan, error: planErr } = await clientA.rpc('create_plan_atomic', {
        p_category_id: movieCat.id,
        p_title: 'E2E Indie Movie Night',
        p_description: 'Testing real backend persistence',
        p_starts_at: startsAt,
        p_venue_name: 'PVR Orion',
        p_city: 'Bengaluru',
        p_max_participants: 2,
        p_join_mode: 'approval',
        p_visibility: 'public',
      });
      assert.ifError(planErr);

      // 5. User B discovers the outing
      const { data: found } = await clientB.rpc('search_plans', { p_query: 'E2E Indie Movie Night', p_city: 'Bengaluru' });
      assert.ok(found?.some((p: any) => p.id === plan.id));

      // Verify User B cannot read chat before approval (RLS!)
      const { data: convBefore } = await clientB.from('conversations').select('id').eq('plan_id', plan.id).maybeSingle();
      assert.equal(convBefore, null, 'Unapproved user must not access plan conversation');

      // 6. User B requests to join
      const { data: joinRes, error: joinErr } = await clientB.rpc('join_plan_atomic', { p_plan_id: plan.id, p_note: 'Count me in!' });
      assert.ifError(joinErr);
      assert.equal(joinRes.outcome, 'requested');

      // 7. User A approves
      const { error: appErr } = await clientA.rpc('review_join_request_atomic', { p_request_id: joinRes.request_id, p_decision: 'approved' });
      assert.ifError(appErr);

      // 8. Both enter chat & send message
      const { data: conv } = await clientB.from('conversations').select('id').eq('plan_id', plan.id).single();
      assert.ok(conv, 'Approved participant must access plan conversation');
      const { error: msgErr } = await clientB.from('messages').insert({ conversation_id: conv.id, sender_id: uB.user.id, body: 'Hey!' });
      assert.ifError(msgErr);

      // 9-10. User A creates poll, User B votes
      const { data: pollId, error: pollErr } = await clientA.rpc('create_poll_atomic', {
        p_plan_id: plan.id,
        p_question: 'Which showtime?',
        p_poll_category: 'showtime',
        p_options: ['6:30 PM', '9:15 PM'],
      });
      assert.ifError(pollErr);
      const { data: opts } = await clientB.from('poll_options').select('id').eq('poll_id', pollId);
      assert.ifError((await clientB.rpc('cast_poll_vote_atomic', { p_poll_id: pollId, p_option_id: opts![0].id })).error);

      // Duplicate vote prevented
      const dupVote = await clientB.rpc('cast_poll_vote_atomic', { p_poll_id: pollId, p_option_id: opts![1].id });
      assert.ok(dupVote.error, 'Duplicate vote must be rejected');

      // 11-16. Expenses + settlement
      const { error: expA } = await clientA.rpc('create_expense_atomic', {
        p_plan_id: plan.id,
        p_title: 'Tickets',
        p_amount_minor: 100000,
        p_paid_by: uA.user.id,
        p_currency: 'INR',
        p_category: 'tickets',
        p_split_method: 'equal',
        p_expense_date: new Date().toISOString().slice(0, 10),
        p_notes: null,
        p_splits: [
          { user_id: uA.user.id, share_minor: 50000 },
          { user_id: uB.user.id, share_minor: 50000 },
        ],
      });
      assert.ifError(expA);

      const { data: settId, error: settErr } = await clientB.rpc('record_settlement_atomic', {
        p_plan_id: plan.id,
        p_from_user_id: uB.user.id,
        p_to_user_id: uA.user.id,
        p_amount_minor: 50000,
        p_currency: 'INR',
        p_method_note: 'Paid cash',
      });
      assert.ifError(settErr);

      // Payer cannot confirm own settlement!
      const badConfirm = await clientB.rpc('confirm_settlement_atomic', { p_settlement_id: settId, p_action: 'confirmed' });
      assert.ok(badConfirm.error, 'Only payee may confirm settlement');

      // Payee confirms
      assert.ifError((await clientA.rpc('confirm_settlement_atomic', { p_settlement_id: settId, p_action: 'confirmed' })).error);

      // 17-19. Complete plan, confirm attendance, submit review
      assert.ifError((await clientA.rpc('complete_plan_atomic', { p_plan_id: plan.id })).error);
      assert.ifError((await clientA.from('attendance_records').upsert({ plan_id: plan.id, user_id: uA.user.id, status: 'confirmed_attended', confirmed_by: uA.user.id })).error);
      assert.ifError((await clientB.from('reviews').insert({ plan_id: plan.id, reviewer_id: uB.user.id, rating: 5, comment: 'Great outing!', review_scope: 'experience' })).error);

      // Admin RPC blocked for non-admins
      const adminBlock = await clientB.rpc('admin_moderate_user', { p_target_user_id: uA.user.id, p_new_status: 'suspended' });
      assert.ok(adminBlock.error, 'Non-admin must be blocked from moderation RPCs');
    } finally {
      await admin.auth.admin.deleteUser(uA.user.id);
      await admin.auth.admin.deleteUser(uB.user.id);
    }
  }
);
