import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, Input } from './ui';
import { MapPreview } from './MapPreview';
import { useTheme } from '../store/themeStore';
import { radius, spacing, typography } from '../theme/tokens';
import {
  GeocoderError,
  getCurrentCoordinates,
  resolveCityCenter,
  reverseGeocode,
  searchPlaces,
  type GeoBias,
  type GeoPlace,
} from '../services/mapsService';
import { normalizeCityName, type GeoSearchMode } from '../lib/geocoding';

export const POPULAR_CITIES = ['Hyderabad', 'Pune', 'Bengaluru', 'Mumbai', 'Delhi', 'Chennai'];
const SEARCH_DEBOUNCE_MS = 350;

/** Debounced, cancellable place search against the real geocoder. */
function usePlaceSearch(query: string, mode: GeoSearchMode, enabled: boolean, bias?: GeoBias | null) {
  const [results, setResults] = useState<GeoPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const biasKey = bias ? `${bias.latitude.toFixed(3)},${bias.longitude.toFixed(3)}` : '';

  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < 2) {
      setResults([]);
      setLoading(false);
      setError(null);
      setSearched(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchPlaces(q, { mode, bias, signal: controller.signal });
        if (controller.signal.aborted) return;
        setResults(res);
        setError(null);
        setSearched(true);
      } catch (e) {
        if (controller.signal.aborted) return;
        setResults([]);
        setError(e instanceof GeocoderError ? e.message : 'Location search failed. Please try again.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, mode, enabled, biasKey]);

  return { results, loading, error, searched };
}

function ResultRow({ place, icon, onPress }: { place: GeoPlace; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceMuted : 'transparent' }]}
    >
      <Ionicons name={icon} size={18} color={theme.textMuted} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>{place.name}</Text>
        {place.address ? (
          <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={2}>{place.address}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// ─── Venue picker ─────────────────────────────────────────────────────────

export interface VenueValue {
  venueName: string;
  address: string;
  city: string;
  area: string;
  latitude: number | null;
  longitude: number | null;
}

export function LocationPicker({
  value,
  onChange,
  city,
  error,
  label = 'Venue',
}: {
  value: VenueValue;
  onChange: (next: VenueValue) => void;
  /** City used to bias results towards the right place. */
  city?: string;
  error?: string | null;
  label?: string;
}) {
  const theme = useTheme();
  const hasPoint = value.latitude != null && value.longitude != null;
  const [query, setQuery] = useState('');
  const [bias, setBias] = useState<GeoBias | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const search = usePlaceSearch(query, 'venue', !hasPoint, bias);

  useEffect(() => {
    let active = true;
    if (city) resolveCityCenter(city).then((c) => active && setBias(c));
    return () => {
      active = false;
    };
  }, [city]);

  const select = (p: GeoPlace) => {
    setQuery('');
    onChange({
      venueName: p.name,
      address: p.address,
      city: p.city ? normalizeCityName(p.city) : value.city || city || '',
      area: p.area,
      latitude: p.latitude,
      longitude: p.longitude,
    });
  };

  const useCurrent = async () => {
    setLocateError(null);
    setLocating(true);
    try {
      const pos = await getCurrentCoordinates();
      if (!pos.ok) {
        setLocateError(
          pos.reason === 'denied'
            ? 'Location permission was denied. Search for the venue instead.'
            : 'Could not get your location. Search for the venue instead.'
        );
        return;
      }
      const place = await reverseGeocode(pos.latitude, pos.longitude);
      onChange({
        venueName: value.venueName || (place?.kind === 'venue' ? place.name : ''),
        address: place ? [place.kind === 'venue' ? '' : place.name, place.address].filter(Boolean).join(', ') : '',
        city: place?.city ? normalizeCityName(place.city) : value.city || city || '',
        area: place?.area ?? '',
        latitude: pos.latitude,
        longitude: pos.longitude,
      });
    } finally {
      setLocating(false);
    }
  };

  const clear = () =>
    onChange({ venueName: '', address: '', city: value.city, area: '', latitude: null, longitude: null });

  if (hasPoint) {
    return (
      <View style={styles.group}>
        <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
        <View style={[styles.selected, { borderColor: error ? theme.error : theme.border, backgroundColor: theme.surface }]}>
          <MapPreview
            markers={[{ lat: value.latitude!, lng: value.longitude!, label: 'V' }]}
            fallbackVenueLabel={value.venueName}
            height={160}
          />
          <View style={styles.selectedBody}>
            <Ionicons name="location" size={18} color={theme.text} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                {value.venueName || 'Pinned location'}
              </Text>
              {value.address ? (
                <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={2}>{value.address}</Text>
              ) : null}
            </View>
            <Pressable onPress={clear} accessibilityRole="button" hitSlop={8}>
              <Text style={[typography.captionStrong, { color: theme.text, textDecorationLine: 'underline' }]}>Change</Text>
            </Pressable>
          </View>
        </View>
        <Input
          label="Venue name shown on the plan"
          value={value.venueName}
          onChangeText={(t) => onChange({ ...value, venueName: t })}
          placeholder="e.g. PVR Inorbit, Screen 3"
          maxLength={160}
          error={error ?? undefined}
        />
      </View>
    );
  }

  return (
    <View style={styles.group}>
      <Input
        label={label}
        leftIcon="search"
        placeholder={`Search a place${city ? ` in ${city}` : ''} — café, cinema, landmark…`}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        error={error ?? undefined}
        rightAction={search.loading ? <ActivityIndicator size="small" color={theme.textMuted} /> : null}
      />
      {search.error ? <Text style={[typography.caption, { color: theme.error }]}>{search.error}</Text> : null}
      {search.results.length > 0 ? (
        <View style={[styles.results, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          {search.results.map((p) => (
            <ResultRow key={p.id} place={p} icon={p.kind === 'venue' ? 'business-outline' : 'location-outline'} onPress={() => select(p)} />
          ))}
        </View>
      ) : search.searched && !search.loading && !search.error ? (
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          No places found. Try a nearby landmark or the area name, or use your current location.
        </Text>
      ) : null}
      <Button
        title={locating ? 'Finding you…' : 'Use my current location'}
        icon="locate-outline"
        variant="secondary"
        size="sm"
        onPress={useCurrent}
        loading={locating}
      />
      {locateError ? <Text style={[typography.caption, { color: theme.warning }]}>{locateError}</Text> : null}
    </View>
  );
}

// ─── City picker ──────────────────────────────────────────────────────────

export function CityPicker({
  value,
  onChange,
  error,
  label = 'City',
  allowCurrentLocation = true,
}: {
  value: string;
  onChange: (city: string, coords?: { latitude: number; longitude: number } | null) => void;
  error?: string | null;
  label?: string;
  allowCurrentLocation?: boolean;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(!value);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const search = usePlaceSearch(query, 'city', editing);
  const wasEmpty = useRef(!value);

  useEffect(() => {
    if (wasEmpty.current && value) {
      wasEmpty.current = false;
      setEditing(false);
    }
  }, [value]);

  const choose = (city: string, coords?: { latitude: number; longitude: number } | null) => {
    setQuery('');
    setEditing(false);
    onChange(city, coords ?? null);
  };

  const useCurrent = async () => {
    setLocateError(null);
    setLocating(true);
    try {
      const pos = await getCurrentCoordinates();
      if (!pos.ok) {
        setLocateError(
          pos.reason === 'denied'
            ? 'Location permission was denied — pick your city from the list instead.'
            : 'Could not detect your location — pick your city from the list instead.'
        );
        return;
      }
      const place = await reverseGeocode(pos.latitude, pos.longitude);
      if (!place?.city) {
        setLocateError('Could not work out your city — pick it from the list instead.');
        return;
      }
      choose(normalizeCityName(place.city), { latitude: pos.latitude, longitude: pos.longitude });
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={styles.group}>
      <Text style={[typography.captionStrong, { color: theme.text }]}>{label}</Text>
      <View style={styles.wrap}>
        {POPULAR_CITIES.map((c) => (
          <Chip key={c} label={c} selected={value === c} onPress={() => choose(c)} />
        ))}
      </View>
      {!editing && value && !POPULAR_CITIES.includes(value) ? (
        <View style={[styles.cityPill, { borderColor: theme.text, backgroundColor: theme.surface }]}>
          <Ionicons name="location" size={16} color={theme.text} />
          <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]}>{value}</Text>
        </View>
      ) : null}
      {editing ? (
        <>
          <Input
            leftIcon="search"
            placeholder="Search any city in India"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            error={error ?? undefined}
            rightAction={search.loading ? <ActivityIndicator size="small" color={theme.textMuted} /> : null}
          />
          {search.error ? <Text style={[typography.caption, { color: theme.error }]}>{search.error}</Text> : null}
          {search.results.length > 0 ? (
            <View style={[styles.results, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              {search.results.map((p) => (
                <ResultRow
                  key={p.id}
                  place={{ ...p, address: p.state }}
                  icon="business-outline"
                  onPress={() => choose(p.name, { latitude: p.latitude, longitude: p.longitude })}
                />
              ))}
            </View>
          ) : search.searched && !search.loading && !search.error ? (
            <Text style={[typography.caption, { color: theme.textMuted }]}>No matching city found. Check the spelling.</Text>
          ) : null}
        </>
      ) : (
        <Pressable onPress={() => setEditing(true)} accessibilityRole="button">
          <Text style={[typography.captionStrong, { color: theme.text, textDecorationLine: 'underline' }]}>
            Search another city
          </Text>
        </Pressable>
      )}
      {error && !editing ? <Text style={[typography.caption, { color: theme.error }]}>{error}</Text> : null}
      {allowCurrentLocation ? (
        <Button
          title={locating ? 'Detecting…' : 'Use my approximate location'}
          icon="locate-outline"
          variant="secondary"
          size="sm"
          onPress={useCurrent}
          loading={locating}
        />
      ) : null}
      {locateError ? <Text style={[typography.caption, { color: theme.warning }]}>{locateError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  results: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden', paddingVertical: 4 },
  row: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, paddingVertical: 10 },
  selected: { borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden', gap: spacing.sm, paddingBottom: spacing.md },
  selectedBody: { flexDirection: 'row', gap: 10, paddingHorizontal: spacing.md, alignItems: 'flex-start' },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
});
