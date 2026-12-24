# OUTSY — Implementation Roadmap

## Done (foundation + core)

- [x] Strict date/time helpers and Zod schemas (`src/lib/validation.ts`) with unit tests
- [x] Native + web date/time pickers (`DateTimeField`)
- [x] Venue and city search with coordinates (Photon) + map preview
- [x] 7-step create-plan flow with per-step validation and success screen
- [x] Plan edit and profile edit rewritten with validation (DOB overwrite bug fixed)
- [x] Short onboarding (4 steps + finish)
- [x] Web-safe `Alert` and `Share`
- [x] Expense date picker and timezone fix
- [x] Search: custom date range, budget validation, working distance radius
- [x] Brand palette applied to light/dark tokens
- [x] Welcome/login screen leads with Google

## Needs credentials or deployment (owner action)

- [ ] Deploy edge functions `delete-account`, `send-notification` (Supabase CLI login)
- [ ] Enable a phone SMS provider in Supabase Auth
- [ ] Apple sign-in (Apple developer account)
- [ ] `EXPO_PUBLIC_EAS_PROJECT_ID` for push notifications
- [ ] Optional: self-hosted Photon (`EXPO_PUBLIC_GEOCODER_URL`) or Google Places key for higher volume

## Next (social + hardening)

- [ ] Explore bottom-sheet filter UI (today filters live on `/search`)
- [ ] My Plans: hosting / joined / requested / saved / past tabs polish
- [ ] Applicant question, co-host, cover-image upload — need DB columns + RPC changes first
- [ ] Global guard so deep links (not just `/` and `/auth/callback`) send incomplete profiles to onboarding
- [ ] E2E tests (Playwright on web export) for create → join → approve
- [ ] Accessibility pass (labels, contrast with the new palette, dynamic type)
