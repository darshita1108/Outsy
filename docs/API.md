# OUTSY Backend API & RPC Reference

All operations are authenticated via Supabase Auth JWTs and authorized server-side by PostgreSQL Row Level Security (RLS) and `SECURITY DEFINER` RPC functions.

## Atomic PostgreSQL RPC Functions

| RPC | Migration | Purpose | Authorization |
|-----|-----------|---------|---------------|
| `create_plan_atomic(...)` | 0002 | Creates plan + host participant + group conversation + audit log | Authenticated active user |
| `join_plan_atomic(p_plan_id, p_note)` | 0002 | Row-locked (`FOR UPDATE`) instant join or approval request; enforces capacity, gender prefs, age range, verified-only, blocks, duplicates | Authenticated active user |
| `review_join_request_atomic(p_request_id, p_decision)` | 0002 | Approves/rejects request; row-locked capacity check; adds chat member; sends notification | Host or admin |
| `withdraw_join_request_atomic(p_request_id)` | 0002 | Withdraws caller's pending request | Request owner |
| `leave_or_remove_participant_atomic(p_plan_id, p_user_id, p_reopen_if_closed)` | 0002 | Removes participant, revokes chat access, optionally reopens spot & notifies saved users | Self, host, or admin |
| `cancel_plan_atomic(p_plan_id, p_reason)` | 0002 | Cancels plan, sets conversation read-only, notifies participants | Host or admin |
| `complete_plan_atomic(p_plan_id)` | 0002 | Marks plan completed (does NOT auto-confirm attendance) | Host or admin |
| `create_poll_atomic(...)` | 0002 | Creates poll + options + notifies participants | Active participant |
| `cast_poll_vote_atomic(p_poll_id, p_option_id)` | 0002 | Single-choice vote with unique `(poll_id, user_id)` constraint | Active participant |
| `close_poll_atomic(p_poll_id)` | 0002 | Closes poll & notifies participants | Poll creator, host, or admin |
| `create_expense_atomic(...)` | 0002 | Inserts expense + validated integer minor-unit splits (`SUM = amount_minor`) + audit log | Active participant |
| `update_expense_atomic(...)` | 0002 | Replaces expense & splits atomically | Creator or admin |
| `record_settlement_atomic(...)` | 0002 | Logs settlement (`pending` if payer logs, `confirmed` if payee logs) | Payer, payee, or admin |
| `confirm_settlement_atomic(p_settlement_id, p_action)` | 0002 | Confirms, disputes, or voids settlement | Payee required for `confirmed` |
| `search_plans(...)` | 0002 | Server-side filtering & sorting | Public open plans (block-filtered) |
| `build_group_atomic(...)` | 0004 | Atomically approves selected interested users into a plan group | Host or admin |
| `get_interested_people_for_host(...)` | 0004 | Host-facing interested applicants view with privacy filtering | Host or admin |
| `search_plans_v2(...)` | 0004 | Extended radius, age, professional, and preference-aware plan discovery | Public open plans (block-filtered) |
| `record_date_swipe_atomic(...)` | 0005 | Records like/pass, prevents duplicates, creates mutual match + 1:1 Date conversation + notifications | Authenticated 18+ active Date user |
| `unmatch_date_atomic(p_match_id)` | 0005 | Unmatches and disables the associated 1:1 Date conversation | Match participant |
| `discover_date_profiles(...)` | 0005 | Returns eligible 18+ non-paused, non-blocked, unswiped Date profiles matching prefs | Authenticated 18+ active Date user |
| `admin_moderate_user(...)` | 0002 | Suspend, ban, or restore user + audit log | Moderator/Admin (`super_admin`/`admin` for ban) |
| `admin_resolve_report(...)` | 0002 | Resolve/dismiss safety report + audit log | Admin |
| `admin_resolve_dispute(...)` | 0002 | Uphold/reject dispute + notify user + audit log | Admin |
| `admin_review_verification(...)` | 0002 | Approve/reject selfie identity verification + set verified flag | Admin |
| `admin_get_analytics()` | 0005 | Live platform counts including Social users, Date users, active matches & live events | Admin |

## Supabase Edge Functions

| Function | Method | Auth | Purpose |
|----------|--------|------|---------|
| `/functions/v1/delete-account` | `POST` | Bearer JWT | Deletes caller's `auth.users` account & media using server-side `SUPABASE_SERVICE_ROLE_KEY` |
| `/functions/v1/send-notification` | `POST` | Bearer JWT | Dispatches Expo Push Notification for a stored `notifications` record |
| `/functions/v1/places-autocomplete` | `POST` | Bearer JWT | Server-side proxy for Google Places Autocomplete & Place Details |
| `/functions/v1/events-feed` | `POST` | Public/JWT | External city events proxy (optional; gracefully falls back to DB events if undeployed) |
| `/functions/v1/places-feed` | `POST` | Public/JWT | External city places discovery proxy (optional) |
