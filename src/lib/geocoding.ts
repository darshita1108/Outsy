/**
 * Pure helpers for the OpenStreetMap Photon geocoder (https://photon.komoot.io).
 * Photon is keyless, CORS-enabled and designed for search-as-you-type; set
 * EXPO_PUBLIC_GEOCODER_URL to a self-hosted Photon instance for production scale.
 */

export interface GeoPlace {
  id: string;
  name: string;
  /** Human-readable address line (without the venue name). */
  address: string;
  city: string;
  /** Neighbourhood / locality, e.g. "Madhapur". */
  area: string;
  state: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  kind: 'venue' | 'street' | 'city' | 'area' | 'other';
}

export interface GeoBias {
  latitude: number;
  longitude: number;
}

export type GeoSearchMode = 'venue' | 'city';

/** Launch market: results outside this country are dropped. */
export const GEOCODER_COUNTRY = 'IN';
const COUNTRY_BBOX: Record<string, string> = { IN: '68.1,6.5,97.5,35.7' };

const CITY_VALUES = new Set(['city', 'town', 'municipality', 'administrative']);
const AREA_TYPES = new Set(['district', 'locality']);

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, string | number | undefined>;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function buildSearchUrl(
  baseUrl: string,
  query: string,
  mode: GeoSearchMode,
  bias?: GeoBias | null,
  country = GEOCODER_COUNTRY
): string {
  const params = new URLSearchParams({ q: query.trim(), lang: 'en', limit: mode === 'city' ? '12' : '15' });
  const bbox = COUNTRY_BBOX[country];
  if (bbox) params.set('bbox', bbox);
  if (mode === 'city') {
    params.set('layer', 'city');
  } else if (bias) {
    params.set('lat', String(bias.latitude));
    params.set('lon', String(bias.longitude));
    params.set('zoom', '12');
    params.set('location_bias_scale', '0.1');
  }
  return `${baseUrl.replace(/\/+$/, '')}/api/?${params.toString()}`;
}

export function buildReverseUrl(baseUrl: string, latitude: number, longitude: number): string {
  const params = new URLSearchParams({ lat: String(latitude), lon: String(longitude), lang: 'en', limit: '1' });
  return `${baseUrl.replace(/\/+$/, '')}/reverse?${params.toString()}`;
}

export function parsePhotonFeature(f: PhotonFeature): GeoPlace | null {
  const p = f.properties ?? {};
  const coords = f.geometry?.coordinates;
  if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) return null;
  const name = str(p.name);
  const type = str(p.type);
  const osmKey = str(p.osm_key);
  const osmValue = str(p.osm_value);

  let kind: GeoPlace['kind'] = 'other';
  if (type === 'city') kind = 'city';
  else if (AREA_TYPES.has(type)) kind = 'area';
  else if (type === 'street' || osmKey === 'highway') kind = 'street';
  else if (type === 'house' || osmKey === 'amenity' || osmKey === 'shop' || osmKey === 'leisure' || osmKey === 'tourism') kind = 'venue';

  const city = str(p.city) || (kind === 'city' ? name : '');
  const area = str(p.locality) || str(p.district) || (kind === 'area' ? name : '');
  const streetLine = [str(p.housenumber), str(p.street)].filter(Boolean).join(' ');
  const addressParts = [streetLine, area, city, str(p.state), str(p.postcode)]
    .filter((part) => part && part !== name);
  const display = name || streetLine || area || city;
  if (!display) return null;

  return {
    id: `${str(p.osm_type) || 'X'}${p.osm_id ?? `${coords[1]},${coords[0]}`}`,
    name: display,
    address: Array.from(new Set(addressParts)).join(', '),
    city,
    area,
    state: str(p.state),
    countryCode: str(p.countrycode).toUpperCase(),
    latitude: coords[1],
    longitude: coords[0],
    kind: osmValue === 'village' || osmValue === 'hamlet' ? 'other' : kind,
  };
}

/** Parses, country-filters and de-duplicates a Photon FeatureCollection. */
export function parsePhotonResults(
  json: unknown,
  mode: GeoSearchMode,
  country = GEOCODER_COUNTRY
): GeoPlace[] {
  const features = (json as { features?: PhotonFeature[] } | null)?.features ?? [];
  const seen = new Set<string>();
  const out: GeoPlace[] = [];
  for (const f of features) {
    const place = parsePhotonFeature(f);
    if (!place) continue;
    if (country && place.countryCode && place.countryCode !== country) continue;
    if (mode === 'city') {
      const osmValue = str(f.properties?.osm_value);
      if (place.kind !== 'city' || !CITY_VALUES.has(osmValue)) continue;
    }
    const key = mode === 'city'
      ? `${place.name.toLowerCase()}|${place.state.toLowerCase()}`
      : `${place.name.toLowerCase()}|${place.address.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
  }
  return out.slice(0, mode === 'city' ? 6 : 8);
}

/** Simplifies metro names so "Chennai Metropolitan Area" is stored as "Chennai". */
export function normalizeCityName(name: string): string {
  return name.replace(/\s+(Metropolitan Area|Metropolitan Region|District|Municipal Corporation)$/i, '').trim();
}
