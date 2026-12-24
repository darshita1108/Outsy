# OUTSY — API & Backend

Backend is Supabase (project ref `apkvefzubzqfpvhexxdd`). All tables have RLS enabled. Client calls go through `src/services/*`. See also `API.md` and `INTEGRATIONS.md`.

## Migrations (`supabase/migrations`)

| File | Contents |
| --- | --- |
| `0001_initial_schema.sql` | Core tables: profiles, plans, participants, join requests, chat, polls, expenses, safety, notifications, admin |
| `0002_rls_and_functions.sql` | RLS policies, atomic RPCs, guards |
| `0003_storage_and_seed_reference.sql` | Storage buckets, reference data (cities, categories) — no mock users/plans |
| `0004_v2_voice_professional_waitlist_matching.sql` | Voice, professional details, plan preferences, `min_participants`, `flexible_time`, `activity_metadata`, `search_plans_v2` |

## RPCs used by the app

| Domain | RPC | Service |
| --- | --- | --- |
| Plans | `create_plan_atomic`, `cancel_plan_atomic`, `complete_plan_atomic` | `planService` |
| Discover | `search_plans`, `search_plans_v2` | `planService`, `groupBuilderService` |
| Joining | `join_plan_atomic`, `review_join_request_atomic`, `review_join_request_v2`, `withdraw_join_request_atomic`, `leave_or_remove_participant_atomic`, `get_interested_people_for_host`, `build_group_atomic` | `planService`, `groupBuilderService` |
| Polls | `create_poll_atomic`, `cast_poll_vote_atomic`, `close_poll_atomic` | `communicationService` |
| Expenses | `create_expense_atomic`, `update_expense_atomic`, `record_settlement_atomic`, `confirm_settlement_atomic` | `expenseService` |
| Admin | `admin_get_analytics`, `admin_moderate_user`, `admin_resolve_report`, `admin_resolve_dispute`, `admin_review_verification` | `adminService` |

`create_plan_atomic` does not accept `area`, `min_participants`, `flexible_time` or `activity_metadata`; the create flow writes them with a follow-up `updatePlan` and surfaces a warning if that fails.

## Edge functions (`supabase/functions`)

| Function | Purpose | Status |
| --- | --- | --- |
| `delete-account` | Deletes auth user + data | **Not deployed** (returns 404) |
| `send-notification` | Expo push fan-out | **Not deployed** |
| `places-autocomplete` | Google Places proxy | **Not deployed**; not required — Photon is used |

Deploy with the Supabase CLI:

```powershell
npx supabase login
npx supabase functions deploy delete-account --project-ref apkvefzubzqfpvhexxdd
npx supabase functions deploy send-notification --project-ref apkvefzubzqfpvhexxdd
```

## External services

| Service | Used for | Config |
| --- | --- | --- |
| Photon (OpenStreetMap) | Venue + city search, reverse geocoding | Keyless. Optional `EXPO_PUBLIC_GEOCODER_URL` for a self-hosted instance (recommended at scale). Results limited to India. |
| OpenStreetMap tiles | Map preview fallback | Keyless; attribution shown |
| Google OAuth | Sign-in | Supabase Auth provider; redirect `…/auth/callback` must be allow-listed |
| SMS (Twilio/MSG91) | Phone OTP | **Not configured** |
| Expo push | Push notifications | Needs `EXPO_PUBLIC_EAS_PROJECT_ID` + deployed `send-notification` |

## REST notes

The publishable key must be sent as the `apikey` header only; it is not a valid `Authorization: Bearer` JWT for REST.
