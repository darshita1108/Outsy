# OUTSY — Project Audit

_Last updated during the production-readiness pass._

## Stack

| Layer | Technology |
| --- | --- |
| App | Expo SDK 52, React Native, Expo Router (file-based), TypeScript (strict) |
| State | Zustand 5 (`src/store`), TanStack Query 5 for server state |
| Validation | Zod (`src/lib/validation.ts`) |
| Backend | Supabase: Postgres + RLS, Auth, Storage, Realtime, Edge Functions |
| Geocoding | OpenStreetMap Photon (keyless) via `src/lib/geocoding.ts` + `src/services/mapsService.ts` |
| Web preview | `expo export --platform web` served by `scripts/preview-server.mjs` on `localhost:8081` |

## Status by area

| Area | Status | Notes |
| --- | --- | --- |
| Email/password, magic link | ✅ Working | Supabase Auth. |
| Google sign-in | ✅ Configured | Provider enabled on Supabase; `/auth/callback` handles PKCE. Real login must be completed by a human. |
| Phone OTP | ⚠️ Needs provider | Supabase phone provider (Twilio/MSG91) not enabled; UI detects this and explains. |
| Apple sign-in | ❌ Not configured | Requires an Apple developer account + Supabase provider. |
| Onboarding | ✅ Rewritten | 4 short steps + finish screen; DOB picker with 18+ check; city picker with coordinates. |
| Explore | ✅ Working | Real `search_plans` RPC, categories, date/area chips, city picker with coordinates. |
| Search & filters | ✅ Working | `search_plans_v2`: text, city/area, radius, category, date presets + custom range, time of day, budget, age, gender, group, join mode, profession, sort. |
| Create plan | ✅ Rewritten | 7 validated steps, date/time pickers, venue search, success screen. |
| Edit plan | ✅ Rewritten | Host-only; start-time future check only when changed; participant floor. |
| Join / approvals | ✅ Working | `join_plan_atomic`, `review_join_request_v2`, interested-people screen. |
| Chat, polls | ✅ Working | Supabase Realtime + `create_poll_atomic` / `cast_poll_vote_atomic`. |
| Expenses & settlements | ✅ Working | Atomic RPCs; expense date picker added. |
| Voice intros / notes | ✅ Working | Storage upload + signed URLs (`voiceService.ts`). |
| Notifications (in-app) | ✅ Working | `notifications` table. |
| Push notifications | ⚠️ Needs EAS project ID | `registerPushDevice` needs `EXPO_PUBLIC_EAS_PROJECT_ID`; `send-notification` edge function not deployed. |
| Venue search | ✅ Fixed | Was broken: `places-autocomplete` edge function returns 404 (not deployed). Replaced by Photon; Google Places remains optional. |
| Account deletion | ⚠️ Needs deploy | `delete-account` edge function is not deployed. |
| Safety (block/report/trusted contacts) | ✅ Working | Tables + RLS + admin moderation RPCs. |
| Admin | ✅ Working | Role-gated via `admin_roles`. |

## Bugs fixed in this pass

- **No date validation / pickers.** Free-text dates accepted impossible values (e.g. 30 Feb) and past starts. Added strict local-date parsing, native/web pickers and future/one-year limits.
- **No location pickers.** Venue text had no coordinates; distance search never worked. Added venue/city search with coordinates and map preview.
- **Distance search silently disabled.** `location.latitude/longitude` in the auth store were never set. Added `selectEffectiveLocation` (session coords → profile approximate coords) and a city picker that sets coordinates.
- **Profile edit overwrote DOB** with a `1999-01-01` fallback. `updateProfileDetails` now updates only edited columns.
- **`Alert.alert` is a no-op on web**, so confirmations (leave plan, delete, block…) silently did nothing. Added `src/lib/alert.ts` shim.
- **Share failed on web.** Added `src/lib/share.ts` (Web Share API → clipboard fallback).
- **Expense dates shifted a day** for users east of UTC (`new Date('YYYY-MM-DD')` is UTC). Now parsed as local dates.

## Not faked (no backend support yet)

Applicant questions, co-hosts and cover-image upload during plan creation are **not** shown in the UI because there are no columns/RPCs for them. See `IMPLEMENTATION_ROADMAP.md`.

## Verification commands

```powershell
npx.cmd tsc --noEmit
npm.cmd test
npx.cmd expo export --platform web --clear
node scripts\preview-server.mjs   # http://localhost:8081
```
