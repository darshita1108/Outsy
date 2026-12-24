import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import {
  ALL_PLACE_TAGS,
  buildPlacesUrl,
  mergePlaces,
  parsePlaces,
  type NearbyPlace,
  type PlaceCategory,
} from '../lib/places';
import type { GeoBias } from '../lib/geocoding';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { GEOCODER_URL, fetchJson, resolveCityCenter as geocodeCity } from './mapsService';
import { KNOWN_CITY_CENTERS } from '../lib/places';

/** City centre from the built-in table, else the geocoder. */
export async function resolveCityCenter(city: string): Promise<GeoBias | null> {
  return KNOWN_CITY_CENTERS[city.trim().toLowerCase()] ?? geocodeCity(city);
}

export type { NearbyPlace, PlaceCategory, PlaceCategoryKey } from '../lib/places';
export { PLACE_CATEGORIES, getPlaceCategory } from '../lib/places';

/** Server-side cached feed (places-feed edge function). Null when not deployed. */
async function fetchFromFeed(city: string, category: PlaceCategory): Promise<unknown | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase.functions.invoke('places-feed', { body: { city, category: category.key } });
  if (error) {
    if (error instanceof FunctionsFetchError) return null;
    if (error instanceof FunctionsHttpError && error.context?.status === 404) return null;
    throw new Error('Could not load places right now.');
  }
  return data;
}

/** Direct Photon fallback: one word at a time to stay gentle on the public server. */
async function fetchFromPhoton(category: PlaceCategory, center: GeoBias, signal?: AbortSignal) {
  const lists: NearbyPlace[][] = [];
  let lastError: unknown = null;
  for (const word of category.words) {
    if (signal?.aborted) break;
    try {
      const json = await fetchJson(buildPlacesUrl(GEOCODER_URL, word, category.tags, center), signal);
      lists.push(parsePlaces(json, category, center));
      if (lists.flat().length >= 15) break;
    } catch (e) {
      lastError = e;
      break;
    }
  }
  if (lists.length === 0 && lastError) throw lastError;
  return mergePlaces(lists);
}

/**
 * Real places for a category in a city (OpenStreetMap). `distanceFrom` is the
 * user's location (or the city centre) used for distance sorting.
 */
export async function fetchPlacesByCategory(
  category: PlaceCategory,
  city: string,
  distanceFrom: GeoBias | null,
  signal?: AbortSignal
): Promise<NearbyPlace[]> {
  const feed = await fetchFromFeed(city, category).catch(() => null);
  if (feed) return mergePlaces([parsePlaces(feed, category, distanceFrom)], 40);
  const center = distanceFrom ?? (await resolveCityCenter(city));
  if (!center) throw new Error(`Could not find ${city} on the map.`);
  return fetchFromPhoton(category, center, signal);
}

/** Free-text search for hangout places (cafés, cinemas, parks...) within the city. */
export async function searchNearbyPlaces(query: string, center: GeoBias, signal?: AbortSignal): Promise<NearbyPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const json = await fetchJson(buildPlacesUrl(GEOCODER_URL, q, ALL_PLACE_TAGS, center, 25), signal);
  return mergePlaces([parsePlaces(json, null, center)], 20);
}
