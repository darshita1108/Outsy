# OUTSY Architecture Documentation

## Directory Structure

```text
outsy/
├── app/                          # Expo Router file-based screens
│   ├── (auth)/                   # Login, Register, OTP, Forgot Password
│   ├── auth/                     # OAuth Callback (race-free PKCE) & Reset Password
│   ├── (tabs)/                   # Social: Explore, My Plans, Create, Chats (Inbox), Profile (+ hidden Expenses)
│   ├── (date)/                   # Date (18+): Discover, Likes, Matches, Chats, Profile
│   ├── date/chat/[matchId].tsx   # 1:1 real-time Date chat + Date invitations
│   ├── date-onboarding.tsx       # Separate 18+ Date onboarding
│   ├── events/[id].tsx           # Event detail, booking link, calendar & linked OUTSY plans
│   ├── plans/[id]/               # Detail, Chat, Polls, Expenses, Interested & Group Builder, Manage, Edit
│   ├── profile/                  # View profile [id], Edit profile
│   ├── admin/                    # Protected RBAC Admin Console (incl. Events & Social/Date analytics)
│   ├── onboarding.tsx            # Minimal 4-screen onboarding (Welcome -> Mode -> Profile -> Interests)
│   ├── saved.tsx                 # Unified Saved items (Plans / Events / People)
│   ├── search.tsx                # Server-side filtered search + map view
│   ├── people.tsx                # Activity-contextual people discovery
│   ├── notifications.tsx         # Real-time notification feed
│   ├── friends.tsx               # Friends & previous companions
│   ├── safety.tsx                # Safety Centre, verification & trusted contacts
│   ├── settings.tsx              # Privacy, notification prefs & account deletion
│   ├── help.tsx                  # Help & FAQ
│   └── +not-found.tsx            # Fallback 404 route
├── src/
│   ├── components/               # Reusable design system, PlanCard, DiscoverCards, LocationPicker, MapPreview
│   ├── lib/                      # Pure domain engines (expense, groupFit, reliability, matching, calendar, monetisation, validation, supabase)
│   ├── services/                 # Typed Supabase API/RPC/Storage/Realtime services (incl. dateService, savedService, eventsService, placesService)
│   ├── store/                    # Zustand auth/session/location & theme stores
│   ├── theme/                    # Playful Pop + Fresh Editorial tokens & themedStyles helper
│   └── types/                    # Strict TypeScript database contracts
├── supabase/
│   ├── config.toml               # Supabase project configuration
│   ├── migrations/               # 0001..0005 SQL schema, RLS, RPCs & storage (52 tables total)
│   └── functions/                # Edge Functions (delete-account, send-notification, places-autocomplete, events-feed, places-feed)
├── tests/
│   ├── unit/                     # Expense math, Group Fit, Reliability, Location, Matching, Places/Events, SQL security audit (37 tests)
│   └── e2e/                      # Live Supabase E2E journey & RLS tests
└── docs/                         # Technical documentation
```

## Security & Privacy Architecture

1. **Private PII Separation:** `profiles` intentionally excludes `phone_number`, `email`, and `date_of_birth`. Those fields live strictly in `user_private_data` with RLS restricted to `auth.uid() = user_id OR is_admin()`.
2. **System Column Guard:** Trigger `trg_guard_profile_system_columns` blocks non-admin clients from altering `account_status`, `phone_verified`, or `identity_verified`.
3. **18+ Date Mode Gate:** Trigger `trg_enforce_date_adult_age` in migration `0005` enforces adult age (18+) server-side before creating or enabling a `date_profiles` record. Pausing Date hides the profile without affecting Social.
4. **Concurrency Safety:** `join_plan_atomic`, `review_join_request_atomic`, and `build_group_atomic` acquire `SELECT ... FOR UPDATE` row locks on the `plans` row to eliminate race conditions on the final spot.
5. **Financial Integrity:**
   - Stored exclusively as `bigint` minor units (`amount_minor`, `share_minor`).
   - `create_expense_atomic` validates `SUM(share_minor) = amount_minor` inside a transaction.
   - `record_settlement_atomic` keeps payer-logged settlements `pending` until the payee explicitly confirms via `confirm_settlement_atomic`.
6. **Chat Isolation:** Removed/left participants have `conversation_members.is_active = false`, immediately revoking access to both `messages` rows and private `chat-media` / voice Storage objects. Unmatching in Date mode disables the 1:1 conversation atomically.
7. **Location Privacy:** Plans support `hide_exact_address` so sensitive/private venues reveal exact meeting details only to confirmed participants.
8. **Admin RBAC:** Protected by `admin_roles` table + `is_admin()` / `is_super_admin()` helpers. Every moderation action writes an append-only row to `audit_logs`.
9. **Monetisation Readiness:** `subscription_entitlements` + `src/lib/monetisation.ts` prepare future entitlements (`free`, `outsy_plus`, `host_pro`) with zero fake paywalls or simulated payments (`isPaymentsConfigured = false`).
