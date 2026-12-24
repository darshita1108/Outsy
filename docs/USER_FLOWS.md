# OUTSY — User Flows

## 1. First launch → signed in

```
Login (welcome) ──Google──► Google consent ──► /auth/callback ──► Onboarding (if profile incomplete) ──► Explore
              ├─Email/password──► Explore
              ├─Magic link──► email ──► /auth/callback
              └─Phone──► OTP (requires SMS provider)
```

"Explore public plans first" lets signed-out users browse; actions that need an account redirect to Login.

## 2. Onboarding (`app/onboarding.tsx`)

1. **About you** — photo, name, DOB picker (18+), gender, show-age/gender toggles
2. **Location** — city search or current location (stores rounded coordinates), optional areas, new-to-city
3. **Interests** — category cards (skippable)
4. **Work & bio** — life stage, industry, optional company, bio
5. **Finish** — "You're all set." → Start exploring

## 3. Discover and join

```
Explore ──► Plan detail ──► Join (instant) ──► Participant ──► Chat / Polls / Expenses
                       └──► Request to join (+ note / voice) ──► Pending ──► Approved ──► Participant
                                                                         └► Rejected
Explore ──► Filters (/search) ──► Results (list / map)
```

## 4. Create a plan (`app/(tabs)/create.tsx`)

Activity → Details → Date & time → People → Budget → Joining → Preview → **Publish** → "Your plan is live!" → View / Share / Invite friends / My Plans / Create another.

Each step validates before "Continue"; publish re-validates all steps. Saving as draft shows a "Draft saved" variant.

## 5. Host manages a plan

```
Plan detail (host) ──► Interested people ──► Approve / Reject
                  ├──► Edit (pickers + validation)
                  ├──► Manage participants ──► Remove
                  ├──► Cancel (confirm) / Mark complete
                  └──► Share / Invite friends
```

## 6. Expenses

Plan ──► Expenses ──► Add expense (amount, date picker, payer, equal / exact / percentage split) ──► Balances ──► Record & confirm settlements.

## 7. Safety

Profile / plan ──► Report or Block (confirm dialog) · Settings ──► Trusted contacts · Admin ──► reports, disputes, verifications.
