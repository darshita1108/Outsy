import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { apiFetch, isCustomBackendConfigured } from '../lib/apiClient';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CityEvent } from '../lib/events';

export type { CityEvent, EventWhen } from '../lib/events';
export { filterEventsByWhen, matchesEventQuery, parseEventDate } from '../lib/events';

export type EventsFeed =
  | { available: true; city: string; fetchedAt: string; events: CityEvent[] }
  | { available: false; reason: 'not_configured' | 'not_deployed' };

/**
 * Loads real upcoming events for a city. Returns `available: false` when the
 * server isn't set up yet, so the UI can hide the section instead of faking data.
 */
export async function fetchCityEvents(city: string): Promise<EventsFeed> {
  if (isCustomBackendConfigured) {
    const cleanCity = city.trim();
    if (!cleanCity) return { available: false, reason: 'not_configured' };
    try {
      const data = await apiFetch<{
        configured?: boolean;
        city?: string;
        fetchedAt?: string;
        events?: CityEvent[];
      }>(`/api/social/events/live?city=${encodeURIComponent(cleanCity)}`, { skipAuth: true });
      if (!data || data.configured === false) {
        return { available: false, reason: 'not_configured' };
      }
      return {
        available: true,
        city: data.city ?? cleanCity,
        fetchedAt: data.fetchedAt ?? new Date().toISOString(),
        events: Array.isArray(data.events) ? data.events : [],
      };
    } catch {
      return { available: false, reason: 'not_deployed' };
    }
  }
  if (!isSupabaseConfigured) return { available: false, reason: 'not_configured' };
  const { data, error } = await supabase.functions.invoke('events-feed', { body: { city } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const status = error.context?.status;
      if (status === 404) return { available: false, reason: 'not_deployed' };
      if (status === 503) return { available: false, reason: 'not_configured' };
    }
    // Undeployed functions fail the browser's CORS preflight, which surfaces as a fetch error.
    if (error instanceof FunctionsFetchError) return { available: false, reason: 'not_deployed' };
    throw new Error('Could not load events right now.');
  }
  if (!data || data.configured === false) return { available: false, reason: 'not_configured' };
  return {
    available: true,
    city: data.city ?? city,
    fetchedAt: data.fetchedAt ?? new Date().toISOString(),
    events: Array.isArray(data.events) ? data.events : [],
  };
}
