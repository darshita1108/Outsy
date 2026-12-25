// Pure unit-testable profile helpers: weighted completion score,
// real shared-interests intersection, and birthday-aware age calculation.

export type ProfileSectionKey =
  | 'photos'
  | 'basic'
  | 'bio'
  | 'prompts'
  | 'interests'
  | 'looking_for'
  | 'lifestyle'
  | 'privacy';

export interface ProfileCompletionInput {
  photoCount: number;
  hasBio: boolean;
  interestsCount: number;
  promptsCount: number;
  hasCity: boolean;
  lookingForCount: number;
  hasLifestyleOrWork: boolean;
}

export interface ProfileCompletionResult {
  percent: number;
  incompleteSections: Array<{ key: ProfileSectionKey; label: string; weight: number }>;
  nextSection: ProfileSectionKey | null;
}

export function calculateProfileCompletion(input: ProfileCompletionInput): ProfileCompletionResult {
  const checks: Array<{ key: ProfileSectionKey; label: string; weight: number; done: boolean }> = [
    { key: 'photos', label: 'Primary photo', weight: 20, done: input.photoCount >= 1 },
    { key: 'photos', label: 'More photos', weight: 10, done: input.photoCount >= 2 },
    { key: 'bio', label: 'About Me bio', weight: 15, done: input.hasBio },
    { key: 'interests', label: 'Interests', weight: 15, done: input.interestsCount >= 3 },
    { key: 'prompts', label: 'Profile prompts', weight: 15, done: input.promptsCount >= 1 },
    { key: 'basic', label: 'City / location', weight: 10, done: input.hasCity },
    { key: 'looking_for', label: "What I'm here for", weight: 10, done: input.lookingForCount >= 1 },
    { key: 'lifestyle', label: 'Lifestyle or work', weight: 5, done: input.hasLifestyleOrWork },
  ];

  const earned = checks.filter((c) => c.done).reduce((sum, c) => sum + c.weight, 0);
  const incompleteSections = checks
    .filter((c) => !c.done)
    .map(({ key, label, weight }) => ({ key, label, weight }));

  return {
    percent: Math.min(100, Math.max(0, earned)),
    incompleteSections,
    nextSection: incompleteSections[0]?.key ?? null,
  };
}

export function computeSharedInterests(
  viewerInterests: string[],
  otherInterests: string[]
): string[] {
  const norm = (s: string) => s.trim().toLowerCase();
  const viewerSet = new Set(viewerInterests.map(norm).filter(Boolean));
  const seen = new Set<string>();
  const shared: string[] = [];
  for (const raw of otherInterests) {
    const key = norm(raw);
    if (!key || seen.has(key)) continue;
    if (viewerSet.has(key)) {
      seen.add(key);
      shared.push(raw.trim());
    }
  }
  return shared;
}

export function calculateAgeFromDob(dobIso?: string | null, now: Date = new Date()): number | null {
  if (!dobIso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dobIso.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const birth = new Date(year, month, day);
  if (Number.isNaN(birth.getTime()) || birth.getMonth() !== month) return null;

  let age = now.getFullYear() - year;
  const monthDiff = now.getMonth() - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < day)) {
    age -= 1;
  }
  if (age < 0 || age > 120) return null;
  return age;
}
