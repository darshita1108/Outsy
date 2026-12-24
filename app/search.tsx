import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { addDays, endOfDay, nextSaturday, nextSunday, startOfDay } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import { Button, Card, Chip, EmptyState, Input, Screen, SkeletonCard } from '../src/components/ui';
import { PlanCard } from '../src/components/PlanCard';
import { EventCard, PlaceCard } from '../src/components/DiscoverCards';
import { DatePicker } from '../src/components/DateTimeField';
import { fetchActivityCategories } from '../src/services/profileService';
import { fetchSearchHistory, saveSearchQuery, searchPlansV2 } from '../src/services/groupBuilderService';
import {
  fetchCityEvents,
  filterEventsByWhen,
  matchesEventQuery,
  parseEventDate,
  type CityEvent,
} from '../src/services/eventsService';
import {
  PLACE_CATEGORIES,
  fetchPlacesByCategory,
  getPlaceCategory,
  resolveCityCenter,
  searchNearbyPlaces,
  type NearbyPlace,
} from '../src/services/placesService';
import { parseAmountToMinor } from '../src/lib/expenseEngine';
import { isSupabaseConfigured } from '../src/lib/supabase';
import { MAX_BUDGET_MINOR, MAX_PLAN_LEAD_DAYS, parseLocalDate, toLocalDateString } from '../src/lib/validation';
import { selectEffectiveLocation, useAuthStore } from '../src/store/authStore';
import { useTheme } from '../src/store/themeStore';
import { radius, spacing, typography } from '../src/theme/tokens';
import type { PlanSearchRow } from '../src/types/database';

type Tab = 'all' | 'events' | 'places' | 'plans';
type DatePreset = 'any' | 'today' | 'tomorrow' | 'weekend' | 'week' | 'custom';

const TABS: Array<[Tab, string]> = [
  ['all', 'All'],
  ['events', 'Events'],
  ['places', 'Places'],
  ['plans', 'Plans'],
];
const DATE_CHIPS: Array<[DatePreset, string]> = [
  ['any', 'Anytime'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['weekend', 'This weekend'],
  ['week', 'This week'],
];
const BUDGETS: Array<{ label: string; minor: number | null }> = [
  { label: 'Any', minor: null },
  { label: 'Free', minor: 0 },
  { label: 'Under ₹500', minor: 50000 },
  { label: 'Under ₹1,000', minor: 100000 },
  { label: 'Under ₹2,000', minor: 200000 },
];
const DISTANCES = [null, 2, 5, 10, 25] as const;
const ALL_TAB_PREVIEW = 3;

/** Maps a search like "cafe" or "movies" to a place category so the cached feed can answer it. */
function categoryForQuery(q: string) {
  const s = q.trim().toLowerCase();
  if (s.length < 3) return undefined;
  return PLACE_CATEGORIES.find(
    (c) => c.label.toLowerCase().startsWith(s) || c.key.startsWith(s) || c.words.some((w) => w === s || `${w}s` === s)
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[typography.captionStrong, { color: theme.textMuted, textTransform: 'uppercase' }]}>{title}</Text>
      <View style={styles.wrap}>{children}</View>
    </View>
  );
}

export default function SearchScreen() {
  const router = useRouter();
  const theme = useTheme();
  const params = useLocalSearchParams<{ tab?: string; q?: string }>();
  const { user } = useAuthStore();
  const location = useAuthStore(useShallow(selectEffectiveLocation));
  const city = location.city ?? 'Hyderabad';
  const userPoint =
    location.latitude != null && location.longitude != null
      ? { latitude: location.latitude, longitude: location.longitude }
      : null;

  const [tab, setTab] = useState<Tab>(TABS.some(([k]) => k === params.tab) ? (params.tab as Tab) : 'all');
  const [queryText, setQueryText] = useState(params.q ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(params.q ?? '');
  const [datePreset, setDatePreset] = useState<DatePreset>('any');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [budgetMinor, setBudgetMinor] = useState<number | null>(null);
  const [customBudget, setCustomBudget] = useState('');
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    if (params.q !== undefined) {
      setQueryText(params.q);
      setDebouncedQuery(params.q.trim());
    }
    if (params.tab && TABS.some(([k]) => k === params.tab)) {
      setTab(params.tab as Tab);
    }
  }, [params.q, params.tab]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(queryText.trim());
      if (user && queryText.trim().length >= 3) saveSearchQuery(user.id, queryText.trim(), city).catch(() => {});
    }, 350);
    return () => clearTimeout(t);
  }, [queryText, user, city]);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: fetchActivityCategories,
    enabled: isSupabaseConfigured,
  });
  const historyQuery = useQuery({
    queryKey: ['search-history', user?.id],
    queryFn: () => fetchSearchHistory(user!.id),
    enabled: isSupabaseConfigured && Boolean(user),
  });

  // ── Filters → validated values ─────────────────────────
  let budgetError: string | null = null;
  let effectiveBudget = budgetMinor;
  if (customBudget.trim()) {
    try {
      effectiveBudget = parseAmountToMinor(customBudget);
      if (effectiveBudget > MAX_BUDGET_MINOR) {
        budgetError = 'Budget looks too high — max ₹1,00,000 per person.';
        effectiveBudget = null;
      }
    } catch {
      budgetError = 'Enter a valid amount, e.g. 750.';
      effectiveBudget = null;
    }
  }

  const now = new Date();
  let startsAfter: string | null = null;
  let startsBefore: string | null = null;
  let rangeError: string | null = null;
  if (datePreset === 'today') {
    startsAfter = startOfDay(now).toISOString();
    startsBefore = endOfDay(now).toISOString();
  } else if (datePreset === 'tomorrow') {
    const t = addDays(now, 1);
    startsAfter = startOfDay(t).toISOString();
    startsBefore = endOfDay(t).toISOString();
  } else if (datePreset === 'weekend') {
    const day = now.getDay();
    startsAfter = startOfDay(day === 0 || day === 6 ? now : nextSaturday(now)).toISOString();
    startsBefore = endOfDay(day === 0 ? now : nextSunday(now)).toISOString();
  } else if (datePreset === 'week') {
    startsAfter = startOfDay(now).toISOString();
    startsBefore = endOfDay(addDays(now, 7)).toISOString();
  } else if (datePreset === 'custom') {
    const from = parseLocalDate(customFrom);
    const to = parseLocalDate(customTo);
    if (from && to && to < from) rangeError = 'The end date must be on or after the start date.';
    else {
      startsAfter = startOfDay(from ?? now).toISOString();
      startsBefore = to ? endOfDay(to).toISOString() : null;
    }
  }
  const radiusNeedsLocation = radiusKm != null && !userPoint;
  const activeFilterCount =
    (datePreset === 'custom' ? 1 : 0) +
    (effectiveBudget != null ? 1 : 0) +
    (radiusKm != null ? 1 : 0) +
    (categoryId ? 1 : 0) +
    (verifiedOnly ? 1 : 0);

  const clearFilters = () => {
    setDatePreset('any');
    setCustomFrom('');
    setCustomTo('');
    setBudgetMinor(null);
    setCustomBudget('');
    setRadiusKm(null);
    setCategoryId(null);
    setVerifiedOnly(false);
  };

  // ── Plans ──────────────────────────────────────────────
  const plansQuery = useQuery({
    queryKey: ['search-plans-v2', debouncedQuery, city, categoryId, startsAfter, startsBefore, effectiveBudget, radiusKm, verifiedOnly, location.latitude, location.longitude],
    queryFn: () =>
      searchPlansV2({
        query: debouncedQuery || null,
        categoryId,
        city,
        startsAfter,
        startsBefore,
        maxBudgetMinor: effectiveBudget,
        hasSpots: true,
        verifiedOnly,
        userLat: location.latitude,
        userLng: location.longitude,
        maxDistanceKm: userPoint ? radiusKm : null,
        sort: userPoint && radiusKm ? 'closest' : 'soonest',
      }),
    enabled: isSupabaseConfigured && !rangeError && !budgetError && (tab === 'all' || tab === 'plans'),
  });
  const plans = (plansQuery.data ?? []) as PlanSearchRow[];

  // ── Events (city feed, filtered locally) ───────────────
  const eventsQuery = useQuery({
    queryKey: ['city-events', city],
    queryFn: () => fetchCityEvents(city),
    staleTime: 30 * 60_000,
    retry: 0,
  });
  const eventsAvailable = eventsQuery.data?.available === true;
  const events = useMemo(() => {
    const feed = eventsQuery.data;
    if (!feed?.available) return [];
    let list = feed.events.filter((e) => matchesEventQuery(e, debouncedQuery));
    if (datePreset === 'custom') {
      const from = startsAfter ? new Date(startsAfter) : null;
      const to = startsBefore ? new Date(startsBefore) : null;
      list = list.filter((e) => {
        const d = parseEventDate(e.startDateLabel);
        return d != null && (!from || d >= startOfDay(from)) && (!to || d <= to);
      });
    } else {
      list = filterEventsByWhen(list, datePreset);
    }
    return list;
  }, [eventsQuery.data, debouncedQuery, datePreset, startsAfter, startsBefore]);

  // ── Places ─────────────────────────────────────────────
  const placeCategory = categoryForQuery(debouncedQuery);
  const placesQuery = useQuery({
    queryKey: ['search-places', city, debouncedQuery, placeCategory?.key, userPoint?.latitude, userPoint?.longitude],
    queryFn: async ({ signal }) => {
      if (placeCategory) return fetchPlacesByCategory(placeCategory, city, userPoint, signal);
      const center = userPoint ?? (await resolveCityCenter(city));
      if (!center) throw new Error(`Could not find ${city} on the map.`);
      return searchNearbyPlaces(debouncedQuery, center, signal);
    },
    enabled: debouncedQuery.length >= 2 && (tab === 'all' || tab === 'places'),
    staleTime: 6 * 60 * 60_000,
    retry: 0,
  });
  const places = useMemo(() => {
    const list = placesQuery.data ?? [];
    return radiusKm != null && userPoint ? list.filter((p) => p.distanceKm != null && p.distanceKm <= radiusKm) : list;
  }, [placesQuery.data, radiusKm, userPoint]);

  // ── Actions ────────────────────────────────────────────
  const requireAuth = (go: () => void) => (user ? go() : router.push('/(auth)/login'));
  const planFromPlace = (p: NearbyPlace) =>
    requireAuth(() =>
      router.push({
        pathname: '/(tabs)/create',
        params: {
          prefill: String(Date.now()),
          category: getPlaceCategory(p.category)?.planSlug ?? 'other',
          title: `${getPlaceCategory(p.category)?.label ?? 'Hangout'} at ${p.name}`,
          venueName: p.name,
          address: p.address,
          city: p.city || city,
          area: p.area,
          lat: String(p.latitude),
          lng: String(p.longitude),
        },
      })
    );
  const planFromEvent = (e: CityEvent) =>
    requireAuth(() => {
      const d = parseEventDate(e.startDateLabel);
      router.push({
        pathname: '/(tabs)/create',
        params: {
          prefill: String(Date.now()),
          category: 'local-events',
          title: e.title,
          venueName: e.venueName,
          address: e.address,
          city,
          ...(d ? { date: toLocalDateString(d) } : {}),
        },
      });
    });

  const show = (t: Tab) => tab === 'all' || tab === t;
  const limit = <T,>(list: T[]) => (tab === 'all' ? list.slice(0, ALL_TAB_PREVIEW) : list);

  const sectionHeader = (title: string, count: number, t: Tab) => (
    <View style={styles.sectionHead}>
      <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>
        {title} <Text style={{ color: theme.textMuted }}>({count})</Text>
      </Text>
      {tab === 'all' && count > ALL_TAB_PREVIEW ? (
        <Pressable onPress={() => setTab(t)} hitSlop={8}>
          <Text style={[typography.captionStrong, { color: theme.text, textDecorationLine: 'underline' }]}>See all</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const nothingTyped = debouncedQuery.length < 2;

  return (
    <Screen scroll maxWidth={860} contentContainerStyle={styles.container}>
      <Input
        placeholder={`Search cafes, movies, concerts, plans in ${city}`}
        value={queryText}
        onChangeText={setQueryText}
        autoFocus
        leftIcon="search"
        rightAction={
          queryText.length > 0 ? (
            <Pressable
              onPress={() => {
                setQueryText('');
                setDebouncedQuery('');
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null
        }
        returnKeyType="search"
        accessibilityLabel="Search cafes, movies, events and plans"
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map(([k, label]) => (
          <Chip key={k} label={label} selected={tab === k} onPress={() => setTab(k)} />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flex: 1 }}>
          {DATE_CHIPS.map(([k, label]) => (
            <Chip key={k} label={label} selected={datePreset === k} onPress={() => setDatePreset(k)} />
          ))}
        </ScrollView>
        <Pressable
          onPress={() => setFiltersOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open filters"
          style={[
            styles.filterBtn,
            {
              backgroundColor: activeFilterCount ? theme.primaryInk : theme.surface,
              borderColor: activeFilterCount ? theme.primaryInk : theme.border,
            },
          ]}
        >
          <Ionicons name="options-outline" size={16} color={activeFilterCount ? theme.primaryInkText : theme.text} />
          <Text style={[typography.captionStrong, { color: activeFilterCount ? theme.primaryInkText : theme.text }]}>
            Filters{activeFilterCount ? ` · ${activeFilterCount}` : ''}
          </Text>
        </Pressable>
      </View>

      {rangeError || budgetError ? (
        <Text style={[typography.caption, { color: theme.error }]}>{rangeError ?? budgetError} Open Filters to fix it.</Text>
      ) : null}

      {/* Suggestions when nothing is typed */}
      {nothingTyped && (tab === 'all' || tab === 'places') ? (
        <View style={{ gap: spacing.sm }}>
          {(historyQuery.data ?? []).length > 0 ? (
            <FilterGroup title="Recent searches">
              {historyQuery.data!.slice(0, 6).map((q) => (
                <Chip key={q} label={q} onPress={() => setQueryText(q)} />
              ))}
            </FilterGroup>
          ) : null}
          <FilterGroup title={`Popular in ${city}`}>
            {PLACE_CATEGORIES.map((c) => (
              <Chip
                key={c.key}
                label={c.label}
                icon={c.icon as keyof typeof Ionicons.glyphMap}
                onPress={() => setQueryText(c.label)}
              />
            ))}
          </FilterGroup>
        </View>
      ) : null}

      {/* Events */}
      {show('events') && eventsAvailable && (events.length > 0 || tab === 'events') ? (
        <View style={{ gap: spacing.sm }}>
          {sectionHeader('Events', events.length, 'events')}
          {events.length === 0 ? (
            <Text style={[typography.body, { color: theme.textMuted }]}>No events match. Try another date or word.</Text>
          ) : (
            <View style={styles.grid}>
              {limit(events).map((e) => (
                <View key={e.id} style={styles.gridItem}>
                  <EventCard event={e} width="100%" onMakePlan={planFromEvent} />
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}
      {tab === 'events' && eventsQuery.isLoading ? <SkeletonCard /> : null}
      {tab === 'events' && !eventsQuery.isLoading && !eventsAvailable ? (
        <EmptyState
          icon="calendar-outline"
          title="Events are coming soon"
          message={`Live event listings for ${city} aren't switched on yet. Browse places and plans meanwhile.`}
        />
      ) : null}

      {/* Places */}
      {show('places') && !nothingTyped ? (
        <View style={{ gap: spacing.sm }}>
          {placesQuery.isLoading ? (
            <SkeletonCard />
          ) : placesQuery.isError ? (
            tab === 'places' ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Couldn't search places"
                message="The map service is busy. Try again in a moment."
                actionLabel="Retry"
                onAction={() => placesQuery.refetch()}
              />
            ) : null
          ) : places.length > 0 || tab === 'places' ? (
            <>
              {sectionHeader('Places', places.length, 'places')}
              {places.length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No places found for "{debouncedQuery}" in {city}.
                </Text>
              ) : (
                <View style={styles.grid}>
                  {limit(places).map((p) => (
                    <View key={p.id} style={styles.gridItem}>
                      <PlaceCard place={p} onMakePlan={planFromPlace} />
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : null}
        </View>
      ) : null}
      {tab === 'places' && nothingTyped ? (
        <Text style={[typography.caption, { color: theme.textMuted }]}>Type a place or pick a popular category above.</Text>
      ) : null}

      {/* Plans */}
      {show('plans') && isSupabaseConfigured ? (
        <View style={{ gap: spacing.sm }}>
          {plansQuery.isLoading ? (
            <SkeletonCard />
          ) : plansQuery.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Couldn't load plans"
              message="Check your connection and try again."
              actionLabel="Retry"
              onAction={() => plansQuery.refetch()}
            />
          ) : (
            <>
              {sectionHeader('Plans by people', plans.length, 'plans')}
              {plans.length === 0 ? (
                <Card style={{ padding: spacing.lg, gap: spacing.sm }}>
                  <Text style={[typography.body, { color: theme.textMuted }]}>
                    No open plans match{debouncedQuery ? ` "${debouncedQuery}"` : ''}. Start one and others can join you.
                  </Text>
                  <Button
                    title={user ? 'Create a plan' : 'Sign in to create a plan'}
                    variant="outline"
                    size="sm"
                    onPress={() => router.push(user ? '/(tabs)/create' : '/(auth)/login')}
                  />
                </Card>
              ) : (
                <View style={styles.grid}>
                  {limit(plans).map((p) => (
                    <View key={p.id} style={styles.gridItem}>
                      <PlanCard plan={p} onPress={() => router.push(`/plans/${p.id}`)} />
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      ) : null}

      {/* Filter sheet */}
      <Modal visible={filtersOpen} transparent animationType="slide" onRequestClose={() => setFiltersOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setFiltersOpen(false)} accessibilityLabel="Close filters" />
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={styles.sheetHead}>
            <Text style={[typography.h2, { color: theme.text, flex: 1 }]}>Filters</Text>
            <Pressable onPress={() => setFiltersOpen(false)} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={theme.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg }}>
            <FilterGroup title="Date">
              {DATE_CHIPS.map(([k, label]) => (
                <Chip key={k} label={label} selected={datePreset === k} onPress={() => setDatePreset(k)} />
              ))}
              <Chip label="Pick dates" selected={datePreset === 'custom'} onPress={() => setDatePreset('custom')} />
            </FilterGroup>
            {datePreset === 'custom' ? (
              <View style={{ gap: 10 }}>
                <DatePicker
                  label="From"
                  value={customFrom}
                  onChange={setCustomFrom}
                  minimumDate={startOfDay(now)}
                  maximumDate={addDays(now, MAX_PLAN_LEAD_DAYS)}
                  hint="Leave empty to start from today."
                />
                <DatePicker
                  label="To"
                  value={customTo}
                  onChange={setCustomTo}
                  minimumDate={parseLocalDate(customFrom) ?? startOfDay(now)}
                  maximumDate={addDays(now, MAX_PLAN_LEAD_DAYS)}
                  error={rangeError ?? undefined}
                />
              </View>
            ) : null}

            <FilterGroup title="Budget per person (plans)">
              {BUDGETS.map((b) => (
                <Chip
                  key={b.label}
                  label={b.label}
                  selected={!customBudget.trim() && budgetMinor === b.minor}
                  onPress={() => {
                    setCustomBudget('');
                    setBudgetMinor(b.minor);
                  }}
                />
              ))}
            </FilterGroup>
            <Input
              label="Or enter a max amount (₹)"
              keyboardType="decimal-pad"
              value={customBudget}
              onChangeText={setCustomBudget}
              error={budgetError ?? undefined}
              placeholder="e.g. 750"
            />

            <FilterGroup title="Distance">
              {DISTANCES.map((d) => (
                <Chip key={String(d)} label={d == null ? 'Anywhere' : `Within ${d} km`} selected={radiusKm === d} onPress={() => setRadiusKm(d)} />
              ))}
            </FilterGroup>
            {radiusNeedsLocation ? (
              <Text style={[typography.caption, { color: theme.warning }]}>
                Distance needs your location. Set it in your profile or pick your city on Explore.
              </Text>
            ) : null}

            <FilterGroup title="Activity (plans)">
              <Chip label="Any" selected={categoryId === null} onPress={() => setCategoryId(null)} />
              {(categoriesQuery.data ?? []).map((c) => (
                <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
              ))}
            </FilterGroup>

            <View style={styles.switchRow}>
              <Text style={[typography.body, { color: theme.text, flex: 1 }]}>Verified hosts only</Text>
              <Switch value={verifiedOnly} onValueChange={setVerifiedOnly} />
            </View>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Button title="Clear all" variant="outline" onPress={clearFilters} style={{ flex: 1 }} />
            <Button
              title="Show results"
              onPress={() => setFiltersOpen(false)}
              disabled={Boolean(rangeError || budgetError)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  gridItem: { flexGrow: 1, flexBasis: 300, maxWidth: '100%' },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    maxHeight: '85%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.md,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center' },
});
