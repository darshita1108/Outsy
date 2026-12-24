import * as Location from 'expo-location';
import { Platform } from 'react-native';
import {
  buildReverseUrl,
  buildSearchUrl,
  normalizeCityName,
  parsePhotonResults,
  type GeoBias,
  type GeoPlace,
  type GeoSearchMode,
} from '../lib/geocoding';

export type { GeoPlace, GeoBias } from '../lib/geocoding';

export const GEOCODER_URL = (process.env.EXPO_PUBLIC_GEOCODER_URL || 'https://photon.komoot.io').trim();
const REQUEST_TIMEOUT_MS = 8000;

export const isMapsKeyConfigured = Boolean(
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY &&
    !process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY.includes('YOUR_')
);

export class GeocoderError extends Error {}

export async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (res.status === 429) throw new GeocoderError('Location search is busy. Please try again in a moment.');
    if (!res.ok) throw new GeocoderError('Location search is unavailable right now. Please try again.');
    return await res.json();
  } catch (e) {
    if (signal?.aborted) throw e;
    if (e instanceof GeocoderError) throw e;
    if ((e as Error)?.name === 'AbortError') throw new GeocoderError('Location search timed out. Check your connection.');
    throw new GeocoderError('Could not reach location search. Check your internet connection.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

/** Searches real venues/addresses or cities (OpenStreetMap via Photon). */
export async function searchPlaces(
  query: string,
  options: { mode?: GeoSearchMode; bias?: GeoBias | null; signal?: AbortSignal } = {}
): Promise<GeoPlace[]> {
  const mode = options.mode ?? 'venue';
  if (query.trim().length < 2) return [];
  const json = await fetchJson(buildSearchUrl(GEOCODER_URL, query, mode, options.bias), options.signal);
  const results = parsePhotonResults(json, mode);
  return mode === 'city' ? results.map((r) => ({ ...r, name: normalizeCityName(r.name) })) : results;
}

const cityCenterCache = new Map<string, GeoBias | null>();

/** Resolves a city name to its centre point (cached) to bias venue search. */
export async function resolveCityCenter(city: string): Promise<GeoBias | null> {
  const key = city.trim().toLowerCase();
  if (!key) return null;
  if (cityCenterCache.has(key)) return cityCenterCache.get(key)!;
  try {
    const [first] = await searchPlaces(city, { mode: 'city' });
    const center = first ? { latitude: first.latitude, longitude: first.longitude } : null;
    cityCenterCache.set(key, center);
    return center;
  } catch {
    return null;
  }
}

export async function reverseGeocode(latitude: number, longitude: number): Promise<GeoPlace | null> {
  try {
    const json = await fetchJson(buildReverseUrl(GEOCODER_URL, latitude, longitude));
    const [place] = parsePhotonResults(json, 'venue');
    if (place) return { ...place, latitude, longitude };
  } catch {
    // fall through to the native geocoder
  }
  if (Platform.OS !== 'web') {
    try {
      const [rev] = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (rev) {
        const city = rev.city ?? rev.subregion ?? rev.region ?? '';
        return {
          id: `${latitude},${longitude}`,
          name: rev.name ?? rev.street ?? city,
          address: [rev.street, rev.district, city, rev.region, rev.postalCode].filter(Boolean).join(', '),
          city,
          area: rev.district ?? '',
          state: rev.region ?? '',
          countryCode: (rev.isoCountryCode ?? '').toUpperCase(),
          latitude,
          longitude,
          kind: 'other',
        };
      }
    } catch {
      // no geocoder available
    }
  }
  return null;
}

export type LocationFailure = 'denied' | 'unavailable';

/** Gets the device position after asking for permission; never throws. */
export async function getCurrentCoordinates(): Promise<
  { ok: true; latitude: number; longitude: number } | { ok: false; reason: LocationFailure }
> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return { ok: false, reason: 'denied' };
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { ok: true, latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

export async function requestApproxLocation(): Promise<{
  granted: boolean;
  latitude: number | null;
  longitude: number | null;
  city: string | null;
  area: string | null;
}> {
  const pos = await getCurrentCoordinates();
  if (!pos.ok) return { granted: false, latitude: null, longitude: null, city: null, area: null };
  const place = await reverseGeocode(pos.latitude, pos.longitude);
  return {
    granted: true,
    latitude: pos.latitude,
    longitude: pos.longitude,
    city: place?.city ? normalizeCityName(place.city) : null,
    area: place?.area || null,
  };
}

export function buildStaticMapPreviewUrl(
  markers: Array<{ lat: number; lng: number; label?: string }>,
  width = 640,
  height = 280
): string | null {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key || markers.length === 0) return null;
  const base = 'https://maps.googleapis.com/maps/api/staticmap';
  const params = new URLSearchParams({
    size: `${width}x${height}`,
    scale: '2',
    key,
  });
  for (const m of markers.slice(0, 15)) {
    params.append('markers', `color:0x5B3DF5|label:${m.label ?? 'O'}|${m.lat},${m.lng}`);
  }
  return `${base}?${params.toString()}`;
}

/** Keyless interactive OpenStreetMap embed (web) centred on a point. */
export function buildOsmEmbedUrl(lat: number, lng: number, delta = 0.006): string {
  const bbox = [lng - delta, lat - delta, lng + delta, lat + delta].map((n) => n.toFixed(5)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}
