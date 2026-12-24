# OUTSY — Your city. Your people. Your experiences.

A production-oriented dual-mode (**Social + Date**) consumer discovery platform built with **React Native (Expo SDK 52 + TypeScript + Expo Router)** and **Supabase (Auth, PostgreSQL, RLS, Realtime, Storage, Edge Functions)**.

- **SOCIAL** — Discover activities, local events, and places; create plans (*Going together* or *Hosting*); manage join requests and group selection; chat in real time with voice notes and polls; track Splitwise-style shared expenses in integer minor units.
- **DATE (18+)** — Separate romantic discovery experience sharing the same account with independent profiles, preferences, privacy pause control, likes, mutual matches, 1:1 real-time chat, and date invitations.

---

## Core Architecture

- **Frontend:** Expo SDK 52, React Native `0.76.9`, TypeScript (strict), Expo Router `4`, TanStack Query, Zustand, Zod, Plus Jakarta Sans & Inter typography.
- **Design System (Playful Pop + Fresh Editorial):** Midnight Purple `#17132C`, Electric Coral `#FF6B5E`, Lilac `#C5A6FF`, Acid Lime `#D7F36A`, Vanilla `#FFF4E8`, Bubblegum `#FFB8D2`, White `#FFFFFF` (light default, dark supported).
- **Backend:** Supabase PostgreSQL (**52 normalized tables** with RLS enabled on every table), transaction-safe `SECURITY DEFINER` RPCs (`FOR UPDATE` row locking on joins and group builds), Supabase Realtime, Supabase Storage (9 buckets including `date-photos` and voice buckets), and Edge Functions (`delete-account`, `send-notification`, `places-autocomplete`, `events-feed`, `places-feed`).
- **Financial Precision:** All monetary values use **integer minor units** (paise/cents) — zero floating-point arithmetic.
- **Zero Mock Data:** No fake users, fake plans, fake events, fake matches, simulated OTPs, or fabricated balances exist anywhere in production code.

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
```
Fill in:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- Optional: `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (restricted key for static map preview tiles)
- Optional: `EXPO_PUBLIC_EAS_PROJECT_ID` (for Expo Push tokens)
- Optional: `EXPO_PUBLIC_GEOCODER_URL` (self-hosted Photon/OpenStreetMap geocoder)

### 3. Apply Database Migrations
Apply these files in order in the Supabase SQL Editor (or via Supabase CLI):
1. `supabase/migrations/0001_initial_schema.sql` — 35 core tables, enums, constraints, indexes, triggers
2. `supabase/migrations/0002_rls_and_functions.sql` — RLS policies, system column guards, atomic RPCs, Realtime publication
3. `supabase/migrations/0003_storage_and_seed_reference.sql` — 5 storage buckets + reference activity categories & city list
4. `supabase/migrations/0004_v2_voice_professional_waitlist_matching.sql` — 7 v2 tables (voice profiles, voice join requests, professional details, plan preferences, message attachments, memories, search history), waitlist, `build_group_atomic`, `search_plans_v2`, 3 storage buckets
5. `supabase/migrations/0005_v3_dual_mode_date_events_saved.sql` — 10 v3 tables (`event_sources`, `events`, `saved_items`, `message_reactions`, `date_profiles`, `date_preferences`, `date_swipes`, `date_matches`, `date_invitations`, `subscription_entitlements`), `date-photos` bucket, 18+ Date gate trigger, `record_date_swipe_atomic`, `unmatch_date_atomic`, `discover_date_profiles`, and updated `admin_get_analytics()`

### 4. Deploy Edge Functions & Secrets
```bash
supabase secrets set GOOGLE_MAPS_API_KEY=... EXPO_ACCESS_TOKEN=...
supabase functions deploy delete-account
supabase functions deploy send-notification
supabase functions deploy places-autocomplete
supabase functions deploy events-feed
supabase functions deploy places-feed
```
(`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by Supabase for Edge Functions.)

### 5. Run the app
```bash
# Development server
npx expo start

# Production web export + local preview
npx expo export --platform web --output-dir dist
node scripts/preview-server.mjs
```

### 6. Run tests
```bash
# TypeScript strict check
npm run typecheck

# Pure unit + SQL RLS security audit tests (37 tests)
npm test

# Full live backend E2E test (requires real Supabase credentials + SUPABASE_SERVICE_ROLE_KEY)
npm run test:e2e
```

---

## Documentation Index

- [Architecture Overview](docs/ARCHITECTURE.md)
- [API & RPC Reference](docs/API.md)
- [Third-Party Integrations & Missing Credentials](docs/INTEGRATIONS.md)
- [Admin Setup & Moderation Guide](docs/ADMIN_SETUP.md)
- [Testing & Deployment Guide](docs/TESTING_AND_DEPLOYMENT.md)
