import { z } from 'zod';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MIN_USER_AGE = 18;
export const MAX_USER_AGE = 105;
export const MAX_PLAN_LEAD_DAYS = 365;
export const MAX_BUDGET_MINOR = 10_000_000;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Strictly parses a calendar date (YYYY-MM-DD) as local midnight; rejects impossible dates like 2026-02-30. */
export function parseLocalDate(value: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value ?? '').trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

/** Strictly parses a 24h time (HH:mm). */
export function parseTime(value: string | null | undefined): { hours: number; minutes: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((value ?? '').trim());
  return m ? { hours: Number(m[1]), minutes: Number(m[2]) } : null;
}

/** Combines a local date + local time into an absolute Date, or null if either part is invalid. */
export function combineLocalDateTime(date: string, time: string): Date | null {
  const d = parseLocalDate(date);
  const t = parseTime(time);
  if (!d || !t) return null;
  d.setHours(t.hours, t.minutes, 0, 0);
  return d;
}

export function toLocalDateString(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function toLocalTimeString(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function addYears(d: Date, years: number): Date {
  const r = new Date(d);
  r.setFullYear(r.getFullYear() + years);
  return r;
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Exact age in completed years (birthday-aware, not a 365.25-day approximation). */
export function ageOn(dob: Date, ref: Date = new Date()): number {
  let age = ref.getFullYear() - dob.getFullYear();
  const m = ref.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < dob.getDate())) age -= 1;
  return age;
}

/** Validates a plan start moment; returns a user-facing error or null. */
export function validatePlanStart(start: Date | null, now: Date = new Date()): string | null {
  if (!start || Number.isNaN(start.getTime())) return 'Pick a valid date and start time.';
  if (start.getTime() <= now.getTime()) return 'The start time must be in the future.';
  if (start.getTime() > now.getTime() + MAX_PLAN_LEAD_DAYS * DAY_MS) {
    return 'Plans can be scheduled at most one year ahead.';
  }
  return null;
}

/**
 * Resolves an optional end time for a plan starting at `start`. An end time
 * earlier than the start rolls to the next day (e.g. 22:00 → 01:00).
 */
export function resolvePlanEnd(start: Date, endTime: string): { end: Date | null; error: string | null } {
  if (!endTime.trim()) return { end: null, error: null };
  const t = parseTime(endTime);
  if (!t) return { end: null, error: 'Pick a valid end time.' };
  const end = new Date(start);
  end.setHours(t.hours, t.minutes, 0, 0);
  if (end.getTime() <= start.getTime()) end.setDate(end.getDate() + 1);
  const minutes = (end.getTime() - start.getTime()) / 60000;
  if (minutes < 15) return { end: null, error: 'End time must be at least 15 minutes after the start.' };
  return { end, error: null };
}

export const dateOfBirthSchema = z
  .string({ required_error: 'Select your date of birth.' })
  .superRefine((val, ctx) => {
    const dob = parseLocalDate(val);
    if (!dob) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Select a valid date of birth.' });
      return;
    }
    if (dob.getTime() > Date.now()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Date of birth cannot be in the future.' });
      return;
    }
    const age = ageOn(dob);
    if (age < MIN_USER_AGE) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `You must be at least ${MIN_USER_AGE} years old to join OUTSY.` });
    } else if (age > MAX_USER_AGE) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Please check your date of birth.' });
    }
  });

const optionalAge = (label: string) =>
  z
    .number({ invalid_type_error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(MIN_USER_AGE, `${label} must be at least ${MIN_USER_AGE}.`)
    .max(100, `${label} must be 100 or less.`)
    .nullable()
    .optional();

const budgetMinor = z
  .number({ invalid_type_error: 'Enter a valid budget amount.' })
  .int()
  .min(0, 'Budget cannot be negative.')
  .max(MAX_BUDGET_MINOR, 'Budget looks too high — please double-check it.');

const budgetRangeValid = (d: { budget_min_minor: number | null; budget_max_minor: number | null }) =>
  d.budget_min_minor == null || d.budget_max_minor == null || d.budget_max_minor >= d.budget_min_minor;

const coordsPaired = (d: { latitude?: number | null; longitude?: number | null }) =>
  (d.latitude == null) === (d.longitude == null);

export const emailSchema = z.string().trim().email('Enter a valid email address.');

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Use international format, e.g. +919876543210.');

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit verification code.');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password is too long.');

export const onboardingSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
  date_of_birth: dateOfBirthSchema,
  gender: z.enum(['woman', 'man', 'non_binary', 'prefer_not_to_say']),
  city: z.string().trim().min(2, 'Select your city.').max(80),
  bio: z.string().trim().max(500, 'Bio must be 500 characters or less.').optional().default(''),
  preferred_group_size: z.enum(['individual', 'small_group', 'both']),
  // Interests are optional at onboarding (progressive profiling).
  interests: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  favorite_category_ids: z.array(z.string().uuid()).default([]),
  budget_min_minor: budgetMinor.nullable(),
  budget_max_minor: budgetMinor.nullable(),
}).refine(budgetRangeValid, {
  message: 'Max budget must be greater than or equal to min budget.',
  path: ['budget_max_minor'],
});

export const profileEditSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name.').max(80, 'Name is too long.'),
  city: z.string().trim().min(2, 'Select your city.').max(80),
  bio: z.string().trim().max(500, 'Bio must be 500 characters or less.'),
  interests: z
    .array(z.string().trim().min(1).max(60, 'Each interest must be 60 characters or less.'))
    .max(30, 'Add at most 30 interests.'),
  favorite_category_ids: z.array(z.string().uuid()),
  budget_min_minor: budgetMinor.nullable(),
  budget_max_minor: budgetMinor.nullable(),
}).refine(budgetRangeValid, {
  message: 'Max budget must be greater than or equal to min budget.',
  path: ['budget_max_minor'],
});

const planStartsAt = z.string().superRefine((s, ctx) => {
  const err = validatePlanStart(new Date(s));
  if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
});

const planLocationFields = {
  venue_name: z.string().trim().min(2, 'Enter the venue name.').max(160, 'Venue name is too long.'),
  address: z.string().trim().max(300, 'Address is too long.').optional().nullable(),
  meeting_point: z.string().trim().max(200, 'Meeting point is too long.').optional().nullable(),
  city: z.string().trim().min(2, 'Select the city.').max(80),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
};

const maxParticipantsSchema = z
  .number({ invalid_type_error: 'Max participants must be a number.' })
  .int('Max participants must be a whole number.')
  .min(2, 'At least 2 people required.')
  .max(100, 'Maximum 100 participants.');

export const createPlanSchema = z.object({
  category_id: z.string().uuid('Choose an activity category.'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title must be 120 characters or less.'),
  description: z.string().trim().max(2000, 'Description must be 2000 characters or less.').optional().default(''),
  starts_at: planStartsAt,
  ends_at: z.string().nullable().optional(),
  ...planLocationFields,
  estimated_budget_minor: budgetMinor,
  currency: z.string().length(3).default('INR'),
  max_participants: maxParticipantsSchema,
  min_age: optionalAge('Min age'),
  max_age: optionalAge('Max age'),
  gender_preference: z.enum(['any', 'women_only', 'men_only', 'non_binary_friendly']).default('any'),
  preferred_group_size: z.enum(['individual', 'small_group', 'both']).default('small_group'),
  visibility: z.enum(['public', 'private', 'invite_only']).default('public'),
  join_mode: z.enum(['instant', 'approval']).default('approval'),
  joining_rules: z.string().trim().max(600, 'Rules must be 600 characters or less.').optional().nullable(),
  verified_only: z.boolean().default(false),
  is_public_place: z.boolean().default(true),
  status: z.enum(['draft', 'open']).default('open'),
}).refine(
  (d) => d.min_age == null || d.max_age == null || d.max_age >= d.min_age,
  { message: 'Maximum age must be greater than or equal to minimum age.', path: ['max_age'] }
).refine(coordsPaired, { message: 'Select the venue location again.', path: ['latitude'] })
  .refine((d) => !d.ends_at || new Date(d.ends_at).getTime() > new Date(d.starts_at).getTime(), {
    message: 'End time must be after the start time.',
    path: ['ends_at'],
  });

/**
 * Edit-plan schema. The "must be in the future" rule only applies when the
 * host actually changes the start time, so an ongoing plan stays editable.
 */
export const makeEditPlanSchema = (opts: { startChanged: boolean; currentParticipants?: number }) =>
  z.object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title must be 120 characters or less.'),
    description: z.string().trim().max(2000, 'Description must be 2000 characters or less.'),
    starts_at: opts.startChanged ? planStartsAt : z.string().refine((s) => !Number.isNaN(new Date(s).getTime()), 'Invalid start time.'),
    ends_at: z.string().nullable(),
    ...planLocationFields,
    area: z.string().trim().max(80).nullable(),
    estimated_budget_minor: budgetMinor,
    max_participants: maxParticipantsSchema.refine((n) => n >= (opts.currentParticipants ?? 0), {
      message: `${opts.currentParticipants ?? 0} people have already joined — max can’t be lower than that.`,
    }),
    min_participants: z.number().int().min(2, 'At least 2 people.'),
    joining_rules: z.string().trim().max(600, 'Rules must be 600 characters or less.').nullable(),
  })
    .refine(coordsPaired, { message: 'Select the venue location again.', path: ['latitude'] })
    .refine((d) => d.min_participants <= d.max_participants, {
      message: 'Minimum can’t be more than the maximum group size.',
      path: ['min_participants'],
    })
    .refine((d) => !d.ends_at || new Date(d.ends_at).getTime() > new Date(d.starts_at).getTime(), {
      message: 'End time must be after the start time.',
      path: ['ends_at'],
    });

export const editPlanSchema = makeEditPlanSchema({ startChanged: true });

export const createPollSchema = z.object({
  question: z.string().trim().min(3, 'Enter a clear poll question.').max(240),
  poll_category: z.enum(['restaurant', 'movie', 'showtime', 'location', 'date', 'activity', 'other']),
  options: z
    .array(z.string().trim().min(1).max(120))
    .min(2, 'Add at least 2 poll options.')
    .max(10, 'Maximum 10 options per poll.'),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(2, 'Enter an expense title.').max(140),
  amount_minor: z.number().int().positive('Amount must be greater than zero.'),
  paid_by: z.string().uuid('Select who paid.'),
  category: z.enum(['food', 'tickets', 'transport', 'accommodation', 'shopping', 'activities', 'other']),
  split_method: z.enum(['equal', 'custom', 'percentage']),
  expense_date: z.string().superRefine((val, ctx) => {
    const d = parseLocalDate(val);
    if (!d) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Select a valid expense date.' });
    } else if (d.getTime() > startOfToday().getTime()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expense date cannot be in the future.' });
    } else if (d.getTime() < addYears(startOfToday(), -2).getTime()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expense date is too far in the past.' });
    }
  }),
  notes: z.string().trim().max(600).optional().nullable(),
});

export const reportSchema = z.object({
  target_type: z.enum(['user', 'plan', 'message', 'review']),
  target_id: z.string().uuid(),
  reason: z.string().trim().min(3, 'Choose or enter a reason.').max(100),
  details: z.string().trim().max(1000).optional(),
});

export const trustedContactSchema = z.object({
  name: z.string().trim().min(2, 'Enter contact name.').max(100),
  phone_number: z.string().trim().min(6, 'Enter a valid phone number.').max(24),
  relationship: z.string().trim().max(60).optional(),
});

export const disputeSchema = z.object({
  target_type: z.enum(['attendance', 'review', 'settlement']),
  target_id: z.string().uuid(),
  reason: z.string().trim().min(5, 'Describe why you are disputing this record.').max(1000),
});
