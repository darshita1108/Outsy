# Third-Party Integrations & Required Credentials

OUTSY never simulates unconfigured integrations or embeds secret keys in the frontend.

| Integration | Status | Required Variables / Setup | Behavior When Unconfigured |
|-------------|--------|----------------------------|----------------------------|
| **Supabase Auth, Postgres, Realtime, Storage** | Live project configured (`apkvefzubzqfpvhexxdd`) | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`; migrations `0001`–`0004` applied live, **`0005` ready to run in SQL Editor** | App renders explicit amber setup banner & empty states; no fake data |
| **Google OAuth** | Enabled in Google Cloud & Supabase; race-free callback handler in `app/auth/callback.tsx` | Ensure Google Cloud OAuth Consent Screen/Audience is **In production** (or test user added) and Supabase **Redirect URLs** include `http://localhost:8081/auth/callback` & `outsy://auth/callback` | Pre-checked via `/auth/v1/settings`; displays clear status if disabled |
| **SMS OTP Auth (Phone)** | Wired via `supabase.auth.signInWithOtp` / `verifyOtp` | Configure Twilio / MSG91 / MessageBird / Vonage in **Supabase Dashboard → Auth → Providers → Phone** | Pre-checked via `/auth/v1/settings`; shows inline provider-not-configured notice; no fake OTP bypass |
| **Email Auth & Recovery** | Wired via Supabase Auth (Password + Magic Link) | Configure SMTP / Resend in **Supabase Dashboard → Auth → SMTP** for production rate limits | Uses Supabase default sender (rate-limited) |
| **Venue & city search (Photon / OpenStreetMap)** | Wired in `src/services/placesService.ts` + `src/lib/geocoding.ts` | Keyless. Optional `EXPO_PUBLIC_GEOCODER_URL` to point at a self-hosted Photon instance | Shows retryable search error |
| **Google Maps Static Preview** | Wired in `src/components/MapPreview.tsx` | Optional `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (restricted key) | Falls back to OpenStreetMap embed (web) + "Open in Maps" link |
| **Events Feed** | Admin-managed DB `events` table (`0005`) + optional `events-feed` Edge Function | Apply migration `0005`; optional external event API credentials in Edge Function secrets | Shows clean empty state when no curated events exist |
| **Google Places Autocomplete** | Edge Function `places-autocomplete` (not deployed) | Server-side secret `GOOGLE_MAPS_API_KEY` + deploy | Not required — Photon handles search |
| **Expo Push Notifications** | Wired via `registerPushDevice` + Edge Function `send-notification` | `EXPO_PUBLIC_EAS_PROJECT_ID` (client) and `EXPO_ACCESS_TOKEN` (server secret) | In-app Realtime notifications still work |
| **Device Calendar** | Wired via `src/lib/calendar.ts` (`expo-calendar` native / Google Calendar link web) | Native OS calendar permission prompt on demand | Opens Google Calendar template on web |
| **Identity / Selfie Verification** | Wired via private `verification` bucket + Admin review queue | Optional third-party KYC provider webhook can replace `provider: 'manual_review'` | Badge only set after real admin review |
| **Payments / Subscriptions** | Architecture ready (`src/lib/monetisation.ts` + `subscription_entitlements` table) | Payment gateway (Razorpay/Stripe/RevenueCat) intentionally unconfigured for V1 | Zero fake paywalls; expenses record settlements only |
