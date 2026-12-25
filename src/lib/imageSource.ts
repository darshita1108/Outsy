import type { ImageSourcePropType } from 'react-native';

const LOCAL_ASSETS: Record<string, ImageSourcePropType> = {
  'local://welcome-hero': require('../../assets/welcome-hero.jpg'),
  'local://all-set-hero': require('../../assets/all-set-hero.jpg'),
  'local://mode-social': require('../../assets/mode-social.jpg'),
  'local://mode-date': require('../../assets/mode-date.jpg'),
  'local://plan-rooftop-dinner': require('../../assets/plan-rooftop-dinner.jpg'),
  'local://plan-coffee-games': require('../../assets/plan-coffee-games.jpg'),
  'local://plan-indie-film': require('../../assets/plan-indie-film.jpg'),
  'local://plan-concert': require('../../assets/plan-concert.jpg'),
  'local://plan-hike': require('../../assets/plan-hike.jpg'),
  'local://avatar-ananya': require('../../assets/avatar-ananya.jpg'),
  'local://avatar-rohan': require('../../assets/avatar-rohan.jpg'),
  'local://avatar-kabir': require('../../assets/avatar-kabir.jpg'),
};

export interface PlanImageMeta {
  cover_image_url?: string | null;
  image_url?: string | null;
  category_slug?: string | null;
  category_name?: string | null;
  title?: string | null;
}

const CATEGORY_RULES: Array<{ assetKey: string; keywords: string[] }> = [
  {
    assetKey: 'local://plan-rooftop-dinner',
    keywords: ['dining', 'food', 'dinner', 'lunch', 'brunch', 'rooftop', 'restaurant', 'supper', 'taco', 'pizza', 'biryani', 'crawl'],
  },
  {
    assetKey: 'local://plan-coffee-games',
    keywords: ['cafe', 'coffee', 'chai', 'tea', 'bakery', 'matcha', 'board game', 'board-game', 'catan', 'pottery', 'ceramic', 'study', 'book'],
  },
  {
    assetKey: 'local://plan-indie-film',
    keywords: ['movie', 'film', 'cinema', 'screening', 'imax', 'theatre', 'theater', 'documentary'],
  },
  {
    assetKey: 'local://plan-concert',
    keywords: ['concert', 'music', 'gig', 'jam', 'vinyl', 'party', 'nightlife', 'stand-up', 'standup', 'comedy', 'dj', 'festival', 'acoustic'],
  },
  {
    assetKey: 'local://plan-hike',
    keywords: ['hike', 'hiking', 'trek', 'travel', 'road-trip', 'road trip', 'adventure', 'sunrise', 'run', 'fitness', 'sport', 'badminton', 'cricket', 'football', 'cycling', 'outdoor', 'camp', 'walk', 'photowalk'],
  },
  {
    assetKey: 'local://mode-date',
    keywords: ['date', 'romantic', 'candlelight', 'drinks', 'wine', 'lounge', 'cocktail'],
  },
];

/** General upscale lifestyle image used when a plan type cannot be identified. */
export const GENERAL_PLAN_IMAGE_KEY = 'local://mode-social';

/**
 * Picks a deterministic bundled fallback image key (`local://...`) based on
 * the plan's category slug, category name, or title keywords. Falls back to a
 * warm general social hangout photo when the type isn't recognized.
 */
export function pickPlanFallbackKey(meta?: PlanImageMeta | null): string {
  if (!meta) return GENERAL_PLAN_IMAGE_KEY;
  const haystack = `${meta.category_slug ?? ''} ${meta.category_name ?? ''} ${meta.title ?? ''}`
    .toLowerCase()
    .trim();
  if (!haystack) return GENERAL_PLAN_IMAGE_KEY;

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.assetKey;
    }
  }
  return GENERAL_PLAN_IMAGE_KEY;
}

/**
 * Resolves either a bundled local editorial asset (`local://...`) or a remote
 * HTTPS URL into a React Native ImageSourcePropType.
 */
export function resolveImageSource(uri?: string | null): ImageSourcePropType | undefined {
  if (!uri) return undefined;
  return LOCAL_ASSETS[uri] ?? { uri };
}

/**
 * Returns the explicit plan/event photo when present, otherwise automatically
 * picks the best matching category sample photo (or the general photo).
 */
export function getPlanImageUri(meta?: PlanImageMeta | null): string {
  const explicit = meta?.cover_image_url || meta?.image_url;
  if (explicit && explicit.trim().length > 0) return explicit.trim();
  return pickPlanFallbackKey(meta);
}

/**
 * Ready-to-render React Native Image source for any plan or event — guaranteed
 * never to return undefined so cards always look polished even without uploads.
 */
export function getPlanImageSource(meta?: PlanImageMeta | null): ImageSourcePropType {
  return resolveImageSource(getPlanImageUri(meta)) ?? LOCAL_ASSETS[GENERAL_PLAN_IMAGE_KEY];
}
