# Testing & Deployment Guide

## Running Tests

### Unit & SQL Security Tests (no credentials required)
```bash
npm test
```
Latest result: **37 / 37 passed** covering:
- Integer minor-unit currency parsing & formatting (`parseAmountToMinor`, `formatMinorCurrency`)
- Equal split with deterministic remainder distribution
- Custom split validation (sum mismatch, duplicates, negatives)
- Percentage split (basis-points largest-remainder rounding)
- Minimum-cash-flow debt simplification (including the ₹1,200 / ₹800 / ₹400 / ₹0 scenario)
- Pending vs confirmed settlements & partial settlements
- Excluded participants & deleted expense recalculations
- Personal expense aggregations by category & month
- Transparent Group Fit, Matching & Reliability indicator calculations
- Location, Places & Events helper logic
- Static SQL audit verifying **all 52 tables enable RLS**, Date 18+ gate trigger, zero mock data in migrations, `FOR UPDATE` locking, financial checks, and system column guards

### Live Backend E2E Tests
```bash
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_REF.supabase.co \
EXPO_PUBLIC_SUPABASE_ANON_KEY=... \
SUPABASE_SERVICE_ROLE_KEY=... \
npm run test:e2e
```
(Requires a real `SUPABASE_SERVICE_ROLE_KEY` in the shell environment; never commit it or expose it to the client.)

### TypeScript Type Check
```bash
npm run typecheck
```
Latest result: **0 errors**.

## Deployment Checklist

1. Confirm migrations `0001`–`0005` are applied in order in Supabase PostgreSQL.
2. Enable Phone (Twilio/MSG91), Google (published OAuth consent screen + Redirect URLs), and Email/SMTP in Supabase Auth settings.
3. Set Edge Function secrets (`EXPO_ACCESS_TOKEN`, optional `GOOGLE_MAPS_API_KEY`).
4. Deploy Edge Functions (`delete-account`, `send-notification`, optional `events-feed`, `places-feed`, `places-autocomplete`).
5. Grant first `super_admin` role in `admin_roles`.
6. Build native apps via EAS Build (`eas.json`: `eas build --platform all`) or export web (`npx expo export --platform web --output-dir dist`).
