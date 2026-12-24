/**
 * Real places to go, browsed by category from OpenStreetMap via Photon.
 * Photon matches on names, so each category runs a few search words
 * restricted by OSM tags inside the city's bounding box, then merges results.
 */
import type { GeoBias, GeoPlace } from './geocoding';

const COUNTRY = 'IN';

export type PlaceCategoryKey =
  | 'movies'
  | 'cafes'
  | 'food'
  | 'nightlife'
  | 'games'
  | 'sports'
  | 'outdoors'
  | 'culture'
  | 'shopping';

export interface PlaceCategory {
  key: PlaceCategoryKey;
  label: string;
  icon: string;
  /** Activity category slug used to prefill "Make a plan here". */
  planSlug: string;
  words: string[];
  tags: string[];
}

export const PLACE_CATEGORIES: PlaceCategory[] = [
  { key: 'movies', label: 'Movies', icon: 'film-outline', planSlug: 'movies', words: ['cinema', 'pvr', 'inox', 'multiplex'], tags: ['amenity:cinema'] },
  { key: 'cafes', label: 'Cafés', icon: 'cafe-outline', planSlug: 'cafes', words: ['cafe', 'coffee'], tags: ['amenity:cafe'] },
  { key: 'food', label: 'Food', icon: 'restaurant-outline', planSlug: 'dining', words: ['restaurant', 'kitchen', 'dhaba'], tags: ['amenity:restaurant'] },
  { key: 'nightlife', label: 'Nightlife', icon: 'wine-outline', planSlug: 'parties', words: ['bar', 'pub', 'lounge', 'brew'], tags: ['amenity:bar', 'amenity:pub', 'amenity:nightclub'] },
  { key: 'games', label: 'Games & fun', icon: 'game-controller-outline', planSlug: 'gaming', words: ['bowling', 'game', 'fun', 'trampoline', 'escape', 'snow'], tags: ['leisure:bowling_alley', 'leisure:amusement_arcade', 'leisure:escape_game', 'leisure:water_park', 'tourism:theme_park'] },
  { key: 'sports', label: 'Sports', icon: 'tennisball-outline', planSlug: 'sports', words: ['sports', 'stadium', 'badminton', 'turf', 'cricket'], tags: ['leisure:sports_centre', 'leisure:stadium', 'leisure:pitch'] },
  { key: 'outdoors', label: 'Outdoors', icon: 'leaf-outline', planSlug: 'hiking', words: ['lake', 'park', 'garden', 'hill', 'fort'], tags: ['leisure:park', 'leisure:garden', 'tourism:viewpoint', 'historic:fort'] },
  { key: 'culture', label: 'Culture', icon: 'color-palette-outline', planSlug: 'local-events', words: ['museum', 'gallery', 'theatre', 'art'], tags: ['tourism:museum', 'tourism:gallery', 'amenity:theatre', 'amenity:arts_centre'] },
  { key: 'shopping', label: 'Malls', icon: 'bag-handle-outline', planSlug: 'shopping', words: ['mall', 'market'], tags: ['shop:mall'] },
];

export interface NearbyPlace extends GeoPlace {
  category: PlaceCategoryKey;
  /** OSM tag value, e.g. "cinema", "park". */
  type: string;
  distanceKm: number | null;
}

/** Centres of major launch cities, so places load without a geocoder round-trip. */
export const KNOWN_CITY_CENTERS: Record<string, GeoBias> = {
  hyderabad: { latitude: 17.385, longitude: 78.4867 },
  bengaluru: { latitude: 12.9716, longitude: 77.5946 },
  bangalore: { latitude: 12.9716, longitude: 77.5946 },
  mumbai: { latitude: 19.076, longitude: 72.8777 },
  delhi: { latitude: 28.6139, longitude: 77.209 },
  'new delhi': { latitude: 28.6139, longitude: 77.209 },
  gurugram: { latitude: 28.4595, longitude: 77.0266 },
  gurgaon: { latitude: 28.4595, longitude: 77.0266 },
  noida: { latitude: 28.5355, longitude: 77.391 },
  pune: { latitude: 18.5204, longitude: 73.8567 },
  chennai: { latitude: 13.0827, longitude: 80.2707 },
  kolkata: { latitude: 22.5726, longitude: 88.3639 },
  ahmedabad: { latitude: 23.0225, longitude: 72.5714 },
  jaipur: { latitude: 26.9124, longitude: 75.7873 },
  chandigarh: { latitude: 30.7333, longitude: 76.7794 },
  kochi: { latitude: 9.9312, longitude: 76.2673 },
  goa: { latitude: 15.4909, longitude: 73.8278 },
  indore: { latitude: 22.7196, longitude: 75.8577 },
  lucknow: { latitude: 26.8467, longitude: 80.9462 },
};

/** Half-size of the city search box in degrees (~33 km). */
export const CITY_BOX_DEG = 0.3;

export function cityBbox(center: GeoBias, deg = CITY_BOX_DEG): string {
  return [center.longitude - deg, center.latitude - deg, center.longitude + deg, center.latitude + deg]
    .map((n) => n.toFixed(4))
    .join(',');
}

export function buildPlacesUrl(baseUrl: string, word: string, tags: string[], center: GeoBias, limit = 20): string {
  const params = new URLSearchParams({
    q: word,
    bbox: cityBbox(center),
    lat: String(center.latitude),
    lon: String(center.longitude),
    limit: String(limit),
    lang: 'en',
  });
  for (const t of tags) params.append('osm_tag', t);
  return `${baseUrl.replace(/\/+$/, '')}/api/?${params.toString()}`;
}

export function distanceKm(a: GeoBias, b: GeoBias): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const GENERIC_NAME = /^(park|garden|cafe|café|restaurant|bar|pub|cinema|turf|ground|playground|mall|market|museum|gallery|lake|stadium|sports|court|garden area|open space|fort)$/i;

/** True for unnamed / placeholder OSM names like "Park" or "Garden 2". */
export function isGenericPlaceName(name: string): boolean {
  const n = name.trim().toLowerCase().replace(/\s+\d+$/, '');
  return n.length < 3 || GENERIC_NAME.test(n);
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | number | undefined>;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function parseFeature(f: PhotonFeature): GeoPlace | null {
  const p = f.properties ?? {};
  const c = f.geometry?.coordinates;
  const name = str(p.name);
  if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || !name) return null;
  const city = str(p.city) || str(p.county);
  const area = str(p.locality) || str(p.district);
  const street = [str(p.housenumber), str(p.street)].filter(Boolean).join(' ');
  const address = Array.from(new Set([street, area, city, str(p.postcode)].filter((x) => x && x !== name))).join(', ');
  return {
    id: `${str(p.osm_type) || 'X'}${p.osm_id ?? `${c[1]},${c[0]}`}`,
    name,
    address,
    city,
    area,
    state: str(p.state),
    countryCode: str(p.countrycode).toUpperCase(),
    latitude: c[1],
    longitude: c[0],
    kind: 'venue',
  };
}

/** All OSM tags across categories (used for free-text "places" search). */
export const ALL_PLACE_TAGS = PLACE_CATEGORIES.flatMap((c) => c.tags);

export function categoryForTag(key: string, value: string): PlaceCategory | undefined {
  const tag = `${key}:${value}`;
  return PLACE_CATEGORIES.find((c) => c.tags.includes(tag));
}

/**
 * Parses Photon results, dropping generic names and other countries.
 * With no category, each result's category is derived from its OSM tag.
 */
export function parsePlaces(json: unknown, category: PlaceCategory | null, center: GeoBias | null): NearbyPlace[] {
  const out: NearbyPlace[] = [];
  for (const f of (json as { features?: PhotonFeature[] } | null)?.features ?? []) {
    const place = parseFeature(f);
    if (!place) continue;
    if (place.countryCode && place.countryCode !== COUNTRY) continue;
    const cat = category ?? categoryForTag(str(f.properties?.osm_key), str(f.properties?.osm_value));
    if (!cat) continue;
    if (isGenericPlaceName(place.name)) continue;
    out.push({
      ...place,
      category: cat.key,
      type: String(f.properties?.osm_value ?? ''),
      distanceKm: center ? Math.round(distanceKm(center, place) * 10) / 10 : null,
    });
  }
  return out;
}

/** Merges result lists, removing duplicates (same OSM id, or same name within ~150 m). */
export function mergePlaces(lists: NearbyPlace[][], max = 30): NearbyPlace[] {
  const byId = new Set<string>();
  const merged: NearbyPlace[] = [];
  for (const list of lists) {
    for (const p of list) {
      if (byId.has(p.id)) continue;
      const dupe = merged.some(
        (m) => m.name.toLowerCase() === p.name.toLowerCase() && distanceKm(m, p) < 0.15
      );
      if (dupe) continue;
      byId.add(p.id);
      merged.push(p);
    }
  }
  merged.sort((a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
  return merged.slice(0, max);
}

export function getPlaceCategory(key: string | null | undefined): PlaceCategory | undefined {
  return PLACE_CATEGORIES.find((c) => c.key === key);
}
