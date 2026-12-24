import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, endOfDay, isSameDay, isWeekend, startOfDay } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  ConfigBanner,
  EmptyState,
  Screen,
  SkeletonCard,
  VerificationBadges,
} from '../../src/components/ui';
import { PlanCard } from '../../src/components/PlanCard';
import { PlanSwipeDeck } from '../../src/components/PlanSwipeDeck';
import { EventCard, PlaceCard } from '../../src/components/DiscoverCards';
import { CityPicker } from '../../src/components/LocationPicker';
import { ModeSwitcherPill } from '../../src/components/ModeSwitcher';
import { isSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { toLocalDateString } from '../../src/lib/validation';
import { searchPlans, toggleSavePlan } from '../../src/services/planService';
import {
  fetchCityEvents,
  filterEventsByWhen,
  matchesEventQuery,
  parseEventDate,
  type CityEvent,
  type EventWhen,
} from '../../src/services/eventsService';
import { fetchDbEvents } from '../../src/services/savedService';
import {
  fetchDiscoveryPeople,
  fetchSkippedPlanIds,
  resetAllSkippedPlans,
  skipPlan,
  unskipPlan,
} from '../../src/services/discoveryService';
import {
  PLACE_CATEGORIES,
  fetchPlacesByCategory,
  getPlaceCategory,
  type NearbyPlace,
  type PlaceCategoryKey,
} from '../../src/services/placesService';
import { selectEffectiveLocation, useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { DEMO_EVENTS, DEMO_PEOPLE, DEMO_PLANS } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../src/theme/tokens';
import type { PlanSearchRow } from '../../src/types/database';

type DiscoverTab = 'plans' | 'events' | 'people';
type PlanViewMode = 'swipe' | 'list';

const DISCOVER_TABS: Array<{ key: DiscoverTab; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { key: 'plans', label: 'Plans', icon: 'layers-outline' },
  { key: 'events', label: 'Events', icon: 'sparkles-outline' },
  { key: 'people', label: 'People', icon: 'people-outline' },
];

const WHEN_CHIPS: Array<[EventWhen, string]> = [
  ['any', 'Anytime'],
  ['today', 'Today'],
  ['tomorrow', 'Tomorrow'],
  ['weekend', 'This weekend'],
  ['week', 'This week'],
];

const VIBE_FILTERS = ['All', 'Instant', 'Curated', 'Free', 'Social'];
const BUDGET_FILTERS: Array<{ label: string; maxMinor: number | null }> = [
  { label: 'Any', maxMinor: null },
  { label: 'Free', maxMinor: 0 },
  { label: '≤ ₹500', maxMinor: 50000 },
  { label: '≤ ₹1,000', maxMinor: 100000 },
  { label: '≤ ₹2,000', maxMinor: 200000 },
];

function matchesWhen(d: Date, when: EventWhen, now: Date): boolean {
  const today = startOfDay(now);
  if (when === 'today') return isSameDay(d, today);
  if (when === 'tomorrow') return isSameDay(d, addDays(today, 1));
  if (when === 'week') return d >= today && d <= endOfDay(addDays(today, 7));
  if (when === 'weekend') return d >= today && d <= endOfDay(addDays(today, 7)) && isWeekend(d);
  return true;
}

export default function ExploreScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const { user, profile, setLocation } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const toggleDemo = useDemoStore((s) => s.toggle);
  const location = useAuthStore(useShallow(selectEffectiveLocation));
  const activeCity = location.city ?? 'Hyderabad';
  const userPoint =
    location.latitude != null && location.longitude != null
      ? { latitude: location.latitude, longitude: location.longitude }
      : null;

  const [discoverTab, setDiscoverTab] = useState<DiscoverTab>('plans');
  const [viewMode, setViewMode] = useState<PlanViewMode>('swipe');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  // Shared Plan Discovery Filters
  const [when, setWhen] = useState<EventWhen>('any');
  const [maxBudgetMinor, setMaxBudgetMinor] = useState<number | null>(null);
  const [onlyOpenSpots, setOnlyOpenSpots] = useState(true);
  const [vibeFilter, setVibeFilter] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Swipe / Undo state synced with persistence
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Events tab places category
  const [placeCat, setPlaceCat] = useState<PlaceCategoryKey>('cafes');
  const [showAllPlaces, setShowAllPlaces] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2200);
  };

  // Load persisted skipped plan IDs
  const skippedQuery = useQuery({
    queryKey: ['skipped-plans', user?.id],
    queryFn: () => fetchSkippedPlanIds(user?.id),
  });
  React.useEffect(() => {
    if (skippedQuery.data) setSkippedIds(new Set(skippedQuery.data));
  }, [skippedQuery.data]);

  // ── Live Plans ───────────────────────────────────────────
  const plansQuery = useQuery({
    queryKey: ['explore-plans', activeCity, location.latitude, location.longitude],
    queryFn: () =>
      searchPlans({
        categoryId: null,
        city: activeCity || null,
        userLat: location.latitude,
        userLng: location.longitude,
        hasSpots: false,
        sort: 'soonest',
        limit: 60,
      }),
    enabled: isSupabaseConfigured,
  });

  const savedIdsQuery = useQuery({
    queryKey: ['saved-ids', user?.id],
    queryFn: async () => {
      if (!user) return new Set<string>();
      const { data } = await supabase.from('saved_plans').select('plan_id').eq('user_id', user.id);
      return new Set<string>((data ?? []).map((r: { plan_id: string }) => r.plan_id));
    },
    enabled: isSupabaseConfigured && Boolean(user),
  });
  const savedIds = savedIdsQuery.data ?? new Set<string>();

  // ── Live Events (Google Events/SerpApi + Curated DB) ─────
  const eventsQuery = useQuery({
    queryKey: ['city-events', activeCity],
    queryFn: () => fetchCityEvents(activeCity),
    staleTime: 30 * 60_000,
    retry: 0,
  });
  const dbEventsQuery = useQuery({
    queryKey: ['db-events', activeCity],
    queryFn: () => fetchDbEvents(activeCity),
    enabled: isSupabaseConfigured,
  });

  // ── Live OpenStreetMap Venues (inside Events tab) ────────
  const category = getPlaceCategory(placeCat)!;
  const placesQuery = useQuery({
    queryKey: ['city-places', activeCity, placeCat, userPoint?.latitude, userPoint?.longitude],
    queryFn: ({ signal }) => fetchPlacesByCategory(category, activeCity, userPoint, signal),
    enabled: discoverTab === 'events',
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });

  // ── Live Public People (never dating profiles) ───────────
  const peopleQuery = useQuery({
    queryKey: ['discovery-people', user?.id, activeCity],
    queryFn: () => fetchDiscoveryPeople({ currentUserId: user?.id, city: activeCity, limit: 30 }),
    enabled: isSupabaseConfigured && discoverTab === 'people',
  });

  const allCityPlans = useMemo(() => {
    if (demoEnabled) return DEMO_PLANS;
    return plansQuery.data ?? [];
  }, [demoEnabled, plansQuery.data]);
  const categoriesInPlans = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of allCityPlans) {
      map.set(p.category_slug, p.category_name);
    }
    return Array.from(map.entries());
  }, [allCityPlans]);

  const filteredPlans = useMemo(() => {
    const now = new Date();
    const q = searchText.trim().toLowerCase();
    return allCityPlans.filter((p) => {
      if (skippedIds.has(p.id)) return false;
      if (!matchesWhen(new Date(p.starts_at), when, now)) return false;
      if (onlyOpenSpots && (p.available_spots ?? p.max_participants - p.current_participants) <= 0) return false;
      if (maxBudgetMinor != null && (p.estimated_budget_minor ?? 0) > maxBudgetMinor) return false;
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      if (vibeFilter === 'Instant' && p.join_mode !== 'instant') return false;
      if (vibeFilter === 'Curated' && p.join_mode !== 'approval') return false;
      if (vibeFilter === 'Free' && (p.estimated_budget_minor ?? 0) > 0) return false;
      if (q && !`${p.title} ${p.venue_name} ${p.category_name} ${p.description ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allCityPlans, skippedIds, when, onlyOpenSpots, maxBudgetMinor, selectedCategory, vibeFilter, searchText]);

  const activeFilterCount =
    (when !== 'any' ? 1 : 0) +
    (maxBudgetMinor != null ? 1 : 0) +
    (!onlyOpenSpots ? 1 : 0) +
    (vibeFilter !== 'All' ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0);

  const resetFilters = () => {
    setWhen('any');
    setMaxBudgetMinor(null);
    setOnlyOpenSpots(true);
    setVibeFilter('All');
    setSelectedCategory('all');
    setSearchText('');
  };

  const handleToggleSave = async (plan: PlanSearchRow) => {
    if (!user) {
      router.push('/(auth)/login');
      return;
    }
    const currentlySaved = savedIds.has(plan.id);
    await toggleSavePlan(user.id, plan.id, currentlySaved);
    queryClient.invalidateQueries({ queryKey: ['saved-ids', user.id] });
    queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
    showToast(currentlySaved ? 'Removed from saved' : 'Saved to Interested');
  };

  const handleSwipeRight = async (plan: PlanSearchRow) => {
    if (user && !savedIds.has(plan.id)) {
      await toggleSavePlan(user.id, plan.id, false).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['saved-ids', user.id] });
      queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
    }
    // Move past card cleanly in this session so deck advances immediately
    const next = new Set(skippedIds);
    next.add(plan.id);
    setSkippedIds(next);
    setUndoStack((s) => [...s, plan.id]);
    showToast(user ? 'Saved to Interested — tap My Plans anytime' : 'Sign in to save plans permanently');
  };

  const handleSwipeLeft = async (plan: PlanSearchRow) => {
    const next = new Set(skippedIds);
    next.add(plan.id);
    setSkippedIds(next);
    setUndoStack((s) => [...s, plan.id]);
    await skipPlan(plan.id, user?.id);
    showToast('Skipped plan');
  };

  const handleUndo = async () => {
    const lastId = undoStack[undoStack.length - 1];
    if (!lastId) return;
    setUndoStack((s) => s.slice(0, -1));
    const next = new Set(skippedIds);
    next.delete(lastId);
    setSkippedIds(next);
    await unskipPlan(lastId, user?.id);
    showToast('Restored plan');
  };

  const handleResetSkipped = async () => {
    setSkippedIds(new Set());
    setUndoStack([]);
    await resetAllSkippedPlans(user?.id);
    showToast('All skipped plans restored');
  };

  const events = useMemo(() => {
    const feed = eventsQuery.data;
    if (!feed?.available) return [];
    const byWhen = filterEventsByWhen(feed.events, when);
    const q = searchText.trim();
    return q ? byWhen.filter((e) => matchesEventQuery(e, q)) : byWhen;
  }, [eventsQuery.data, when, searchText]);

  const places = placesQuery.data ?? [];
  const visiblePlaces = showAllPlaces ? places : places.slice(0, 6);

  const planFromPlace = (p: NearbyPlace) => {
    if (!user) return router.push('/(auth)/login');
    router.push({
      pathname: '/(tabs)/create',
      params: {
        prefill: String(Date.now()),
        category: getPlaceCategory(p.category)?.planSlug ?? 'other',
        title: `${getPlaceCategory(p.category)?.label ?? 'Hangout'} at ${p.name}`,
        venueName: p.name,
        address: p.address,
        city: p.city || activeCity,
        area: p.area,
        lat: String(p.latitude),
        lng: String(p.longitude),
      },
    } as never);
  };

  const planFromEvent = (e: CityEvent) => {
    if (!user) return router.push('/(auth)/login');
    const d = parseEventDate(e.startDateLabel);
    router.push({
      pathname: '/(tabs)/create',
      params: {
        prefill: String(Date.now()),
        category: 'local-events',
        title: e.title,
        venueName: e.venueName,
        address: e.address,
        city: activeCity,
        ...(d ? { date: toLocalDateString(d) } : {}),
      },
    } as never);
  };

  const firstName = profile?.full_name?.trim().split(/\s+/)[0];

  return (
    <Screen maxWidth={1040}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          isWide && { paddingHorizontal: spacing.xxl, paddingBottom: 60 },
        ]}
        refreshControl={
          <RefreshControl
            tintColor={theme.primary}
            refreshing={plansQuery.isRefetching}
            onRefresh={() => {
              plansQuery.refetch();
              eventsQuery.refetch();
              if (discoverTab === 'events') placesQuery.refetch();
              if (discoverTab === 'people') peopleQuery.refetch();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <ConfigBanner />

        {demoEnabled ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              backgroundColor: theme.accentSoft,
              borderColor: theme.borderStrong,
              borderWidth: 1,
              borderRadius: radius.full,
              paddingHorizontal: 14,
              paddingVertical: 7,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="sparkles" size={14} color={theme.primary} />
              <Text style={[typography.micro, { color: theme.primary }]} numberOfLines={1}>
                DEMO PREVIEW · Sample plans, photos & people
              </Text>
            </View>
            <Pressable onPress={toggleDemo} hitSlop={8} accessibilityRole="button">
              <Text style={[typography.micro, { color: theme.text, textDecorationLine: 'underline' }]}>
                Live data
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Editorial Top Header (Image 1 & 2 aesthetic) */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => setCityPickerOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityLabel={`City: ${activeCity}. Tap to change city`}
            style={styles.greetingBtn}
          >
            <Avatar uri={profile?.avatar_url} name={profile?.full_name || 'O'} size={40} />
            <View>
              <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                {firstName ? `Hi, ${firstName}` : 'OUTSY'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="location-outline" size={12} color={theme.primary} />
                <Text style={[typography.caption, { color: theme.textMuted }]}>{activeCity}</Text>
                <Ionicons
                  name={cityPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={12}
                  color={theme.textMuted}
                />
              </View>
            </View>
          </Pressable>

          <View style={styles.headerActions}>
            <ModeSwitcherPill />
            <Pressable
              onPress={() => router.push('/search' as never)}
              accessibilityRole="button"
              accessibilityLabel="Global search"
              style={[styles.roundBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="search" size={18} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/notifications' as never)}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              style={[styles.roundBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="notifications-outline" size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>

        {cityPickerOpen ? (
          <Card style={{ padding: spacing.md, gap: spacing.sm }}>
            <CityPicker
              label="Explore city"
              value={activeCity}
              onChange={(c, coords) => {
                setLocation({
                  city: c,
                  latitude: coords?.latitude ?? null,
                  longitude: coords?.longitude ?? null,
                });
                setCityPickerOpen(false);
              }}
            />
          </Card>
        ) : null}

        {/* Top Search Pill (cafes, movies, concerts, plans) */}
        <View
          style={[
            styles.searchPill,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => {
              const q = searchText.trim();
              if (q && discoverTab === 'plans' && filteredPlans.length === 0) {
                router.push({ pathname: '/search', params: { q } } as never);
              }
            }}
            placeholder={
              isWide
                ? `Search cafes, movies, events & plans in ${activeCity}...`
                : 'Search cafes, movies, events...'
            }
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            accessibilityLabel="Search cafes, movies, events and plans"
            style={[
              typography.body,
              { flex: 1, minWidth: 0, color: theme.text, paddingVertical: 10 },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
            ]}
          />
          {searchText ? (
            <Pressable onPress={() => setSearchText('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push({ pathname: '/search', params: searchText.trim() ? { q: searchText.trim() } : {} } as never)}
            accessibilityRole="button"
            accessibilityLabel="Open full place and event search"
            style={[styles.searchArrow, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="arrow-forward" size={16} color={theme.primaryText} />
          </Pressable>
        </View>

        {/* Primary Discovery Switcher: PLANS | EVENTS | PEOPLE */}
        <View style={styles.tabControlRow}>
          <View
            accessibilityRole="tablist"
            style={[
              styles.segmentShell,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {DISCOVER_TABS.map((t) => {
              const active = discoverTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setDiscoverTab(t.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: theme.primary },
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                  ]}
                >
                  <Ionicons
                    name={t.icon}
                    size={15}
                    color={active ? theme.primaryText : theme.textMuted}
                  />
                  <Text
                    style={[
                      typography.captionStrong,
                      { color: active ? theme.primaryText : theme.textSecondary },
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {discoverTab === 'plans' ? (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View
                style={[
                  styles.viewToggle,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Pressable
                  onPress={() => setViewMode('swipe')}
                  accessibilityRole="button"
                  accessibilityLabel="Swipe view"
                  accessibilityState={{ selected: viewMode === 'swipe' }}
                  style={[
                    styles.viewToggleBtn,
                    viewMode === 'swipe' && { backgroundColor: theme.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="albums-outline"
                    size={17}
                    color={viewMode === 'swipe' ? theme.primary : theme.textMuted}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setViewMode('list')}
                  accessibilityRole="button"
                  accessibilityLabel="List view"
                  accessibilityState={{ selected: viewMode === 'list' }}
                  style={[
                    styles.viewToggleBtn,
                    viewMode === 'list' && { backgroundColor: theme.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="list-outline"
                    size={18}
                    color={viewMode === 'list' ? theme.primary : theme.textMuted}
                  />
                </Pressable>
              </View>

              <Pressable
                onPress={() => setFiltersOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Open plan filters"
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: activeFilterCount > 0 ? theme.primary : theme.surface,
                    borderColor: activeFilterCount > 0 ? theme.primary : theme.border,
                  },
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={16}
                  color={activeFilterCount > 0 ? theme.primaryText : theme.text}
                />
                {activeFilterCount > 0 ? (
                  <Text style={[typography.micro, { color: theme.primaryText }]}>
                    {activeFilterCount}
                  </Text>
                ) : null}
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* Inline Toast Feedback */}
        {toast ? (
          <View
            style={[
              styles.toast,
              { backgroundColor: theme.surfaceMuted, borderColor: theme.borderStrong },
            ]}
          >
            <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
            <Text style={[typography.captionStrong, { color: theme.text }]}>{toast}</Text>
          </View>
        ) : null}

        {/* ── TAB 1: PLANS (SWIPE / LIST) ─────────────────────── */}
        {discoverTab === 'plans' ? (
          !demoEnabled && plansQuery.isLoading ? (
            <SkeletonCard />
          ) : !demoEnabled && plansQuery.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Couldn't load plans"
              message="Check your connection and try again."
              actionLabel="Retry"
              onAction={() => plansQuery.refetch()}
            />
          ) : viewMode === 'swipe' ? (
            <View style={{ alignItems: 'center', gap: spacing.lg }}>
              <PlanSwipeDeck
                plans={filteredPlans}
                savedIds={savedIds}
                canUndo={undoStack.length > 0}
                onSwipeRight={handleSwipeRight}
                onSwipeLeft={handleSwipeLeft}
                onUndo={handleUndo}
                onOpenPlan={(p) => router.push(`/plans/${p.id}` as never)}
                onResetFilters={activeFilterCount > 0 || searchText ? resetFilters : undefined}
                onResetSkipped={skippedIds.size > 0 ? handleResetSkipped : undefined}
                hasSkipped={skippedIds.size > 0}
              />
            </View>
          ) : filteredPlans.length === 0 ? (
            <EmptyState
              icon="compass-outline"
              title="No matching plans"
              message="Try clearing filters, bringing back skipped plans, or create your own."
              actionLabel={skippedIds.size > 0 ? 'Show skipped plans' : 'Create a plan'}
              onAction={
                skippedIds.size > 0
                  ? handleResetSkipped
                  : () => router.push(user ? '/(tabs)/create' : '/(auth)/login')
              }
            />
          ) : (
            <View style={[styles.grid, isWide && styles.gridWide]}>
              {filteredPlans.map((p) => (
                <View key={p.id} style={isWide ? { width: '48.8%' } : { width: '100%' }}>
                  <PlanCard
                    plan={p}
                    variant="featured"
                    isSaved={savedIds.has(p.id)}
                    onPress={() => router.push(`/plans/${p.id}` as never)}
                    onToggleSave={() => handleToggleSave(p)}
                  />
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* ── TAB 2: EVENTS + REAL PLACES ────────────────────── */}
        {discoverTab === 'events' ? (
          <View style={{ gap: spacing.xl }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {WHEN_CHIPS.map(([k, label]) => (
                <Chip key={k} label={label} selected={when === k} onPress={() => setWhen(k)} />
              ))}
            </ScrollView>

            {/* Curated DB Events / Demo Events */}
            {(demoEnabled ? DEMO_EVENTS : dbEventsQuery.data ?? []).length > 0 ? (
              <View style={{ gap: spacing.md }}>
                <Text style={[typography.h2, { color: theme.text }]}>
                  {demoEnabled ? `Curated in ${activeCity} (Demo)` : `Curated in ${activeCity}`}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
                  {(demoEnabled ? DEMO_EVENTS : dbEventsQuery.data ?? []).map((ev) => (
                    <Card
                      key={ev.id}
                      onPress={() => router.push(`/events/${ev.id}` as never)}
                      style={{ width: 260, padding: spacing.md, gap: 6 }}
                    >
                      <Badge label={ev.price_label || 'EVENT'} tone="accent" />
                      <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={2}>
                        {ev.title}
                      </Text>
                      <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                        {ev.venue_name}
                      </Text>
                    </Card>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {/* Live Events Feed */}
            <View style={{ gap: spacing.md }}>
              <View style={styles.sectionHead}>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.h2, { color: theme.text }]}>Happening in {activeCity}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    Live city events · tap &quot;Make a plan&quot; to go together
                  </Text>
                </View>
              </View>

              {eventsQuery.isLoading ? (
                <SkeletonCard />
              ) : events.length === 0 ? (
                <Card style={{ gap: spacing.sm }}>
                  <Text style={[typography.bodyStrong, { color: theme.text }]}>
                    No events matched your filter right now.
                  </Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    Browse real local cafés, cinemas, and hangouts below — or search anything in {activeCity}.
                  </Text>
                </Card>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.lg }}>
                  {events.map((e) => (
                    <EventCard key={e.id} event={e} width={isWide ? 280 : 258} onMakePlan={planFromEvent} />
                  ))}
                </ScrollView>
              )}
            </View>

            {/* Real Places (OpenStreetMap — Cafés, Movies, Dining...) */}
            <View style={{ gap: spacing.md }}>
              <View>
                <Text style={[typography.h2, { color: theme.text }]}>Places to go</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  Real cafés, cinemas & hangouts in {activeCity} from OpenStreetMap
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {PLACE_CATEGORIES.map((c) => (
                  <Chip
                    key={c.key}
                    label={c.label}
                    icon={c.icon as keyof typeof Ionicons.glyphMap}
                    selected={placeCat === c.key}
                    onPress={() => {
                      setPlaceCat(c.key);
                      setShowAllPlaces(false);
                    }}
                  />
                ))}
              </ScrollView>
              {placesQuery.isLoading ? (
                <SkeletonCard />
              ) : places.length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No {category.label.toLowerCase()} listed here yet. Try another category or Search.
                </Text>
              ) : (
                <>
                  <View style={[styles.grid, isWide && styles.gridWide]}>
                    {visiblePlaces.map((p) => (
                      <View key={p.id} style={isWide ? { width: '48.8%' } : { width: '100%' }}>
                        <PlaceCard place={p} onMakePlan={planFromPlace} />
                      </View>
                    ))}
                  </View>
                  {places.length > 6 ? (
                    <Button
                      title={showAllPlaces ? 'Show less' : `Show all ${places.length}`}
                      variant="outline"
                      onPress={() => setShowAllPlaces((s) => !s)}
                    />
                  ) : null}
                </>
              )}
            </View>
          </View>
        ) : null}

        {/* ── TAB 3: PEOPLE (ACTIVITY-BASED, NOT DATING) ─────── */}
        {discoverTab === 'people' ? (
          <View style={{ gap: spacing.md }}>
            <View>
              <Text style={[typography.h2, { color: theme.text }]}>People exploring {activeCity}</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Connect through shared activities and outings — never swiping for dates.
              </Text>
            </View>

            {!demoEnabled && peopleQuery.isLoading ? (
              <SkeletonCard />
            ) : (demoEnabled ? DEMO_PEOPLE : peopleQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon="people-outline"
                title="No profiles to show yet"
                message="Invite friends or join an open outing to meet people around your city."
                actionLabel="Open People Finder"
                onAction={() => router.push('/people' as never)}
              />
            ) : (
              <View style={[styles.grid, isWide && styles.gridWide]}>
                {(demoEnabled ? DEMO_PEOPLE : peopleQuery.data ?? [])
                  .filter((p) => {
                    const q = searchText.trim().toLowerCase();
                    if (!q) return true;
                    return `${p.full_name} ${p.city ?? ''} ${p.bio ?? ''} ${(p.interests ?? []).join(' ')}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .map((person) => (
                    <View key={person.id} style={isWide ? { width: '48.8%' } : { width: '100%' }}>
                      <Card
                        onPress={() => router.push(`/profile/${person.id}` as never)}
                        style={{ gap: spacing.sm }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <Avatar uri={person.avatar_url} name={person.full_name} size={50} />
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                              {person.full_name || 'OUTSY Member'}
                            </Text>
                            <Text style={[typography.caption, { color: theme.textMuted }]}>
                              {person.city || 'Nearby'}
                            </Text>
                            <VerificationBadges
                              phoneVerified={person.phone_verified}
                              identityVerified={person.identity_verified}
                            />
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                        </View>
                        {person.bio ? (
                          <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={2}>
                            {person.bio}
                          </Text>
                        ) : null}
                        {(person.interests ?? []).length > 0 ? (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {person.interests!.slice(0, 4).map((tag) => (
                              <Badge key={tag} label={tag} tone="neutral" />
                            ))}
                          </View>
                        ) : null}
                      </Card>
                    </View>
                  ))}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* Expandable Plan Filters Modal */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setFiltersOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.filterSheet,
              { backgroundColor: theme.surface, borderColor: theme.borderStrong },
              shadows.elevated,
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[typography.h1, { color: theme.text }]}>Filter plans</Text>
              <Pressable onPress={() => setFiltersOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: spacing.lg }}>
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>WHEN</Text>
                <View style={styles.wrap}>
                  {WHEN_CHIPS.map(([k, label]) => (
                    <Chip key={k} label={label} selected={when === k} onPress={() => setWhen(k)} />
                  ))}
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>BUDGET PER PERSON</Text>
                <View style={styles.wrap}>
                  {BUDGET_FILTERS.map((b) => (
                    <Chip
                      key={b.label}
                      label={b.label}
                      selected={maxBudgetMinor === b.maxMinor}
                      onPress={() => setMaxBudgetMinor(b.maxMinor)}
                    />
                  ))}
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>VIBE</Text>
                <View style={styles.wrap}>
                  {VIBE_FILTERS.map((v) => (
                    <Chip key={v} label={v} selected={vibeFilter === v} onPress={() => setVibeFilter(v)} />
                  ))}
                </View>
              </View>

              {categoriesInPlans.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>CATEGORY</Text>
                  <View style={styles.wrap}>
                    <Chip
                      label="All"
                      selected={selectedCategory === 'all'}
                      onPress={() => setSelectedCategory('all')}
                    />
                    {categoriesInPlans.map(([slug, name]) => (
                      <Chip
                        key={slug}
                        label={name}
                        selected={selectedCategory === slug}
                        onPress={() => setSelectedCategory(slug)}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Chip
                  label="Only open spots"
                  selected={onlyOpenSpots}
                  onPress={() => setOnlyOpenSpots((o) => !o)}
                />
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Reset" variant="outline" onPress={resetFilters} style={{ flex: 1 }} />
              <Button
                title={`Apply (${filteredPlans.length})`}
                onPress={() => setFiltersOpen(false)}
                style={{ flex: 1.5 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: 116, gap: spacing.md + 2 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  greetingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingLeft: 16,
    paddingRight: 7,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  searchArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  segmentShell: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 4,
  },
  segmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  viewToggle: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 2,
  },
  viewToggleBtn: {
    width: 34,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grid: { gap: spacing.md },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  filterSheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.lg,
  },
});
