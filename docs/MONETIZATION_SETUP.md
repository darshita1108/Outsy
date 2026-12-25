# OUTSY Plus — Production Payment & Monetization Setup Guide

## 1. Environment Variables

### Client (`EXPO_PUBLIC_*` — safe to bundle)
- `EXPO_PUBLIC_SUPABASE_URL` — Live Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Live Supabase anon/public key
- `EXPO_PUBLIC_RAZORPAY_KEY_ID` — **Web (India) only** Razorpay public Key ID
- `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` — **Web (US/CA/GB/EU/Global) only** Stripe publishable key
- `EXPO_PUBLIC_APPLE_IAP_ENABLED` — Set to `true` after App Store Connect products & StoreKit build are configured
- `EXPO_PUBLIC_GOOGLE_PLAY_ENABLED` — Set to `true` after Play Console subscriptions & Billing build are configured

### Server Secrets (Supabase Edge Functions — NEVER commit or put in client!)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

## 2. Database Migrations
Run in order on your Supabase Postgres database:
1. `supabase/migrations/0007_v5_activity_first_date_mode.sql`
2. `supabase/migrations/0008_v6_date_vibe_checkin_social_requests.sql`
3. `supabase/migrations/0009_v7_outsy_plus_monetization.sql`

## 3. Webhook Deployment
Deploy the idempotent HMAC-verified webhook handler:
```bash
supabase functions deploy payment-webhook
supabase secrets set RAZORPAY_WEBHOOK_SECRET=... STRIPE_WEBHOOK_SECRET=...
```
Endpoint URL: `https://<project-ref>.supabase.co/functions/v1/payment-webhook`

## 4. Platform Compliance Rules
- **iOS (App Store):** Digital subscriptions & Boosts **must** use Apple In-App Purchase / StoreKit. External Razorpay UPI links must never appear inside iOS store builds.
- **Android (Google Play):** Digital subscriptions & Boosts **must** use Google Play Billing unless enrolled in an eligible alternative billing program.
- **Web (India):** Razorpay handles UPI, UPI AutoPay recurring mandates, and Indian cards.
- **Web (US/CA/GB/EU/Global):** Stripe handles Visa/Mastercard/Amex with 3DS authentication and localized currency.

## 5. Product IDs
| Region | Monthly | 3 Months | Annual | Boost Packs |
|---|---|---|---|---|
| **IN** | `outsy_plus_in_monthly` (₹219; intro ₹179) | `outsy_plus_in_quarterly` (₹549) | `outsy_plus_in_annual` (₹1,499) | `boost_in_1` (₹49), `boost_in_3` (₹119), `boost_in_5` (₹179) |
| **US** | `outsy_plus_us_monthly` ($4.99) | `outsy_plus_us_quarterly` ($12.99) | `outsy_plus_us_annual` ($39.99) | `boost_us_1/3/5` |
| **CA** | `outsy_plus_ca_monthly` (CA$6.99) | `outsy_plus_ca_quarterly` (CA$17.99) | `outsy_plus_ca_annual` (CA$54.99) | `boost_ca_1/3/5` |
| **GB** | `outsy_plus_gb_monthly` (£4.49) | `outsy_plus_gb_quarterly` (£11.99) | `outsy_plus_gb_annual` (£34.99) | `boost_gb_1/3/5` |
| **EU** | `outsy_plus_eu_monthly` (€4.99) | `outsy_plus_eu_quarterly` (€12.99) | `outsy_plus_eu_annual` (€39.99) | `boost_eu_1/3/5` |
