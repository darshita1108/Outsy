// OUTSY UGC Safety & Content Moderation Engine (App Store Guideline 1.2 & Google Play UGC Policy)
// Runs on client BEFORE submission for instant feedback AND mirrors server-side checks.

export type ModerationContext = 'plan_public' | 'date_public' | 'message' | 'profile_bio' | 'report';
export type ModerationSeverity = 'ok' | 'warn' | 'block';

export interface ModerationResult {
  allowed: boolean;
  severity: ModerationSeverity;
  reasons: string[];
  message: string | null;
}

const HARASSMENT_AND_HATE_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(kill yourself|kys|i will kill you|rape|molest|acid attack)\b/i, reason: 'Threat or violent content detected' },
  { re: /\b(escort service|paid sex|sugar daddy|sugar baby|hookup for money|nudes for money|send nudes)\b/i, reason: 'Sexual solicitation is not permitted on OUTSY' },
  { re: /\b(chutiya|madarchod|bhenchod|randi|harami|bitch|whore|slut|faggot|nigger|retard)\b/i, reason: 'Abusive or hateful language is not allowed' },
];

const SCAM_AND_FRAUD_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  { re: /\b(share (your )?otp|send (me )?(your )?otp|upi pin|cvv|bank password)\b/i, reason: 'Never ask for or share OTPs, PINs, or banking passwords' },
  { re: /\b(pay advance|send advance|advance deposit|booking fee to my upi|crypto guaranteed|double your money|investment scheme|telegram signal)\b/i, reason: 'Off-platform payment requests or financial scams are blocked' },
  { re: /\b(bit\.ly|tinyurl\.com|t\.me\/|wa\.me\/)\b/i, reason: 'Shortened or suspicious external redirect links are blocked in public listings' },
];

const PUBLIC_PII_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  // 10-digit Indian / international phone numbers
  { re: /(?:\+?\d[\s\-]?){10,13}/, reason: 'Avoid sharing phone numbers publicly — chat in OUTSY after acceptance' },
  // Email addresses in public listings
  { re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/, reason: 'Avoid sharing personal emails in public listings' },
];

/**
 * Checks user-generated text before publishing a plan, bio, or message.
 * - `block`: Hard reject (violence, threats, hate/harassment, sexual solicitation, scams, OTP phishing).
 * - `warn`: Soft warning (phone numbers / emails in public listings) — allowed only if user understands.
 */
export function moderateUserText(
  input: string | null | undefined,
  context: ModerationContext = 'plan_public'
): ModerationResult {
  const text = (input ?? '').trim();
  if (!text) return { allowed: true, severity: 'ok', reasons: [], message: null };

  const blockReasons: string[] = [];
  for (const rule of HARASSMENT_AND_HATE_PATTERNS) {
    if (rule.re.test(text)) blockReasons.push(rule.reason);
  }
  for (const rule of SCAM_AND_FRAUD_PATTERNS) {
    if (rule.re.test(text)) {
      // Allow shortened links only in private messages? Still safer to block scam phrases everywhere.
      if (context === 'message' && rule.reason.includes('Shortened')) continue;
      blockReasons.push(rule.reason);
    }
  }

  if (blockReasons.length > 0) {
    const unique = Array.from(new Set(blockReasons));
    return {
      allowed: false,
      severity: 'block',
      reasons: unique,
      message: `${unique[0]}. Please edit your text to follow OUTSY Community Guidelines.`,
    };
  }

  // Warn on personal contact details in public-facing listings / bios
  if (context === 'plan_public' || context === 'date_public' || context === 'profile_bio') {
    const warnReasons: string[] = [];
    for (const rule of PUBLIC_PII_PATTERNS) {
      if (rule.re.test(text)) warnReasons.push(rule.reason);
    }
    if (warnReasons.length > 0) {
      const unique = Array.from(new Set(warnReasons));
      return {
        allowed: true,
        severity: 'warn',
        reasons: unique,
        message: unique[0],
      };
    }
  }

  return { allowed: true, severity: 'ok', reasons: [], message: null };
}

/** Convenience helper combining multiple fields (e.g. title + description) */
export function moderateFields(
  fields: Array<string | null | undefined>,
  context: ModerationContext = 'plan_public'
): ModerationResult {
  const combined = fields.filter(Boolean).join('\n');
  return moderateUserText(combined, context);
}

/** Standardized UGC report categories compliant with Apple App Store & Google Play policies */
export const UGC_REPORT_REASONS = [
  { key: 'harassment', label: 'Harassment or bullying' },
  { key: 'hate_speech', label: 'Hate speech or abusive content' },
  { key: 'scam_fraud', label: 'Scam, spam or money request' },
  { key: 'inappropriate', label: 'Inappropriate or sexual content' },
  { key: 'fake_profile', label: 'Impersonation or fake profile' },
  { key: 'underage', label: 'Appears to be under 18 (Date mode)' },
  { key: 'safety_concern', label: 'In-person safety concern' },
] as const;

export const MODERATION_SLA_HOURS = 24;
