# OUTSY — Product Requirements

**Tagline:** Don't wait for plans. Make them.

OUTSY helps people create plans and find others who want to do the same thing — movies, cafés, concerts, badminton, treks. It is plan-first, not profile-first, and is never a dating app.

**Audience:** Gen Z and young professionals (≈22–30), launching in Hyderabad and Pune, built to scale across Indian cities.

## Navigation

Explore · My Plans · Create (+) · Inbox · Profile

## Functional requirements

### Accounts
- Sign in with Google, email/password, magic link; phone OTP once an SMS provider is configured.
- Users must be 18+. DOB is private; only age (optional) is shown.
- Onboarding: About you → Location → Interests (skippable) → Work & bio → "You're all set."

### Discover
- Explore feed for the active city, sorted by start time, with personal "Picked for you" ranking.
- Filters: text, city, area, distance radius, category, date preset or custom range, time of day, max budget, age range, gender preference, group style, join mode, profession, open spots, verified hosts, sort.
- Map view for plans with coordinates.

### Create a plan (7 steps)
1. Activity (category)
2. Details: title, description, city, venue from search (coordinates required), meeting point, category-specific fields
3. Date & time: date (today → +365 days), start time in the future, optional end time (overnight allowed, ≥ 15 min), flexible toggle
4. People: max (2–100) / min participants, age range (18–100), group style, gender preference
5. Budget per person (₹0 – ₹1,00,000)
6. Joining: host approval (default), instant, or invite-only
7. Preview → publish or save draft → success screen with share/invite

### Plan lifecycle
- Join instantly or request to join (with optional note/voice note); host approves/rejects.
- Host can edit (not after cancel/complete), cancel, complete, remove participants.
- Group chat, polls, shared expenses with splits and settlements.

### Safety
- Block, report, trusted contacts, public-place flag, verified-only plans, admin moderation.

## Validation rules (enforced client-side and by DB constraints)

| Field | Rule |
| --- | --- |
| Date of birth | Real calendar date, not future, age 18–105 |
| Plan start | Future, ≤ 365 days ahead (only re-checked on edit if changed) |
| Plan end | After start, ≥ 15 minutes |
| Max participants | 2–100, ≥ current participants on edit |
| Min participants | ≥ 2, ≤ max |
| Ages | 18–100, max ≥ min |
| Budget | Integer paise, 0 – 10,000,000 |
| Venue | Name ≥ 2 chars; latitude/longitude both present or both absent |
| Expense date | Within the last 2 years, not in the future |

## Design

Palette: warm background `#F8F6F2`, charcoal `#242424`, lavender accent `#B8A1D9`, sand `#D9B9A8`, sage `#849C8A`. Tokens live in `src/theme/tokens.ts` (light + dark).
