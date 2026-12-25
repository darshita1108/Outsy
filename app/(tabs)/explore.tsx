import React, { useMemo, useState } from 'react';
import {
  Image,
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
import { addDays, endOfDay, format, isSameDay, isWeekend, startOfDay } from 'date-fns';
import { useShallow } from 'zustand/react/shallow';
import {
  Avatar,
  Button,
  Card,
  Chip,
  ConfigBanner,
  EmptyState,
  Screen,
  SkeletonCard,
} from '../../src/components/ui';
import { PlanSwipeDeck } from '../../src/components/PlanSwipeDeck';
import { CityPicker } from '../../src/components/LocationPicker';
import { AgeRangeSlider } from '../../src/components/AgeRangeSlider';
import { ModeSwitcherPill } from '../../src/components/ModeSwitcher';
import { isSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { resolveImageSource } from '../../src/lib/imageSource';
import { parseLocalDate } from '../../src/lib/validation';
import { searchPlans, toggleSavePlan } from '../../src/services/planService';
import {
  fetchSkippedPlanIds,
  resetAllSkippedPlans,
  skipPlan,
  unskipPlan,
} from '../../src/services/discoveryService';
import { selectEffectiveLocation, useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import {
  DEFAULT_DISCOVER_FILTERS,
  useOutseeStore,
  type DiscoverFilters,
  type DiscoverSortOption,
  type DiscoverWhenFilter,
} from '../../src/store/outseeStore';
import { DEMO_EVENTS, DEMO_PLANS, type DemoPlan } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';
import type { PlanSearchRow } from '../../src/types/database';

type FeedTab = 'for_you' | 'nearby' | 'upcoming';

const FEED_TABS: Array<{ key: FeedTab; label: string }> = [
  { key: 'for_you', label: 'For You' },
  { key: 'nearby', label: 'Nearby' },
  { key: 'upcoming', label: 'Upcoming' },
];

const FILTER_CATEGORIES = [
  'Food & Dining',
  'Cafes',
  'Movies',
  'Music',
  'Concerts',
  'Travel',
  'Adventure',
  'Art & Culture',
  'Sports',
  'Board Games',
  'Photography',
];

const WHEN_OPTIONS: Array<{ key: DiscoverWhenFilter; label: string }> = [
  { key: 'any', label: 'Anytime' },
  { key: 'today', label: 'Today' },
  { key: 'weekend', label: 'This Weekend' },
  { key: 'next7', label: 'Next 7 Days' },
  { key: 'custom', label: 'Custom Date' },
];

const DISTANCE_OPTIONS = [5, 10, 20, 50];
const SORT_OPTIONS: Array<{ key: DiscoverSortOption; label: string }> = [
  { key: 'recommended', label: 'Recommended' },
  { key: 'soonest', label: 'Soonest' },
  { key: 'nearest', label: 'Nearest' },
];

function matchesWhenFilter(
  startsAtIso: string,
  when: DiscoverWhenFilter,
  customDate: string
): boolean {
  if (when === 'any') return true;
  const d = new Date(startsAtIso);
  const now = new Date();
  const today = startOfDay(now);
  if (when === 'today') return isSameDay(d, today);
  if (when === 'weekend') return d >= today && d <= endOfDay(addDays(today, 7)) && isWeekend(d);
  if (when === 'next7') return d >= today && d <= endOfDay(addDays(today, 7));
  if (when === 'custom' && customDate.trim()) {
    const parsed = parseLocalDate(customDate.trim());
    if (parsed) return isSameDay(d, parsed);
  }
  return true;
}

export default function DiscoverScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const { user, profile, setLocation } = useAuthStore();
  const location = useAuthStore(useShallow(selectEffectiveLocation));
  const demoEnabled = useDemoStore((s) => s.enabled);
  const toggleDemo = useDemoStore((s) => s.toggle);

  const outsee = useOutseeStore();
  const activeCity = outsee.city || location.city || profile?.city || 'Pune';
  const userInterests = useMemo(
    () => new Set([...outsee.interests, ...outsee.customInterests].map((x) => x.toLowerCase())),
    [outsee.interests, outsee.customInterests]
  );

  const [feedTab, setFeedTab] = useState<FeedTab>('for_you');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const [isDraggingAge, setIsDraggingAge] = useState(false);
  const [draftFilters, setDraftFilters] = useState<DiscoverFilters>(outsee.discoverFilters);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  // Sync live skipped IDs if signed in
  const skippedQuery = useQuery({
    queryKey: ['skipped-plans', user?.id],
    queryFn: () => fetchSkippedPlanIds(user?.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });

  // Live plans from Supabase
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
    enabled: isSupabaseConfigured && !demoEnabled,
  });

  // Live saved IDs if signed in
  const savedIdsQuery = useQuery({
    queryKey: ['saved-ids', user?.id],
    queryFn: async () => {
      if (!user) return new Set<string>();
      const { data } = await supabase.from('saved_plans').select('plan_id').eq('user_id', user.id);
      return new Set<string>((data ?? []).map((r: { plan_id: string }) => r.plan_id));
    },
    enabled: isSupabaseConfigured && Boolean(user) && !demoEnabled,
  });

  const interestedSet = useMemo(() => {
    if (demoEnabled) return new Set(outsee.interestedPlanIds);
    const merged = new Set(outsee.interestedPlanIds);
    if (savedIdsQuery.data) savedIdsQuery.data.forEach((id) => merged.add(id));
    return merged;
  }, [demoEnabled, outsee.interestedPlanIds, savedIdsQuery.data]);

  const skippedSet = useMemo(() => {
    const merged = new Set(outsee.skippedPlanIds);
    if (skippedQuery.data) skippedQuery.data.forEach((id) => merged.add(id));
    return merged;
  }, [outsee.skippedPlanIds, skippedQuery.data]);

  // All plans (canonical user-created plans + active preview dataset or live Supabase)
  const rawPlans = useMemo(() => {
    const activeCreated = outsee.createdPlans.filter(
      (p) => p.status !== 'cancelled' && p.display_status !== 'cancelled' && p.display_status !== 'expired' && p.status !== 'completed'
    );
    if (demoEnabled) {
      // Filter out expired/cancelled plans from Discover deck (still visible in Interested / My Plans!)
      const activeDemo = DEMO_PLANS.filter((p) => p.display_status !== 'expired' && p.status !== 'completed' && p.status !== 'cancelled');
      const seen = new Set<string>();
      const combined = [...activeCreated, ...activeDemo].filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
      const cityMatched = combined.filter((p) => p.city.toLowerCase() === activeCity.toLowerCase());
      // Always keep user-created plans matching the selected city at the top; fallback if empty
      return cityMatched.length > 0 ? cityMatched : combined;
    }
    const live = plansQuery.data ?? [];
    const seen = new Set<string>(live.map((p) => p.id));
    return [...activeCreated.filter((p) => !seen.has(p.id)), ...live];
  }, [demoEnabled, activeCity, plansQuery.data, outsee.createdPlans]);

  const filters = outsee.discoverFilters;

  const filteredAndSortedPlans = useMemo(() => {
    const minB = filters.minBudget.trim() ? Number(filters.minBudget) * 100 : null;
    const maxB = filters.maxBudget.trim() ? Number(filters.maxBudget) * 100 : null;

    const list = rawPlans.filter((p: PlanSearchRow & Partial<DemoPlan>) => {
      if (skippedSet.has(p.id)) return false;
      if (outsee.blockedHostIds.includes(p.host_id)) return false;
      if (p.status === 'cancelled' || p.status === 'completed') return false;
      if (filters.onlyOpenSpots) {
        const left = p.available_spots ?? p.max_participants - p.current_participants;
        if (left <= 0 || p.status === 'closed') return false;
      }
      if (filters.categories.length > 0) {
        const cat = (p.category_name || '').toLowerCase();
        const matched = filters.categories.some(
          (c) => cat.includes(c.toLowerCase()) || c.toLowerCase().includes(cat)
        );
        if (!matched) return false;
      }
      if (!matchesWhenFilter(p.starts_at, filters.when, filters.customDate)) return false;
      if (filters.maxDistanceKm != null && p.distance_km != null && p.distance_km > filters.maxDistanceKm) {
        return false;
      }
      if (filters.minAge != null || filters.maxAge != null) {
        const hostAge = p.host_age ?? null;
        if (hostAge != null) {
          if (filters.minAge != null && hostAge < filters.minAge) return false;
          if (filters.maxAge != null && filters.maxAge < 65 && hostAge > filters.maxAge) return false;
        }
      }
      if (minB != null && !Number.isNaN(minB) && (p.estimated_budget_minor ?? 0) < minB) return false;
      if (maxB != null && !Number.isNaN(maxB) && (p.estimated_budget_minor ?? 0) > maxB) return false;
      return true;
    });

    const scored = [...list];
    const effectiveSort: DiscoverSortOption =
      feedTab === 'nearby'
        ? 'nearest'
        : feedTab === 'upcoming'
        ? 'soonest'
        : filters.sort;

    scored.sort((a: PlanSearchRow & Partial<DemoPlan>, b: PlanSearchRow & Partial<DemoPlan>) => {
      if (effectiveSort === 'nearest') {
        return (a.distance_km ?? 999) - (b.distance_km ?? 999);
      }
      if (effectiveSort === 'soonest') {
        return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
      }
      // Recommended (For You): boost matching user interests + closer proximity + open spots
      const aMatch = userInterests.has((a.category_name || '').toLowerCase()) ? 3 : 0;
      const bMatch = userInterests.has((b.category_name || '').toLowerCase()) ? 3 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
      return new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime();
    });

    return scored;
  }, [rawPlans, skippedSet, outsee.blockedHostIds, filters, feedTab, userInterests]);

  const activeFilterCount =
    filters.categories.length +
    (filters.when !== 'any' ? 1 : 0) +
    (filters.maxDistanceKm != null ? 1 : 0) +
    (filters.minAge != null || filters.maxAge != null ? 1 : 0) +
    (filters.minBudget.trim() ? 1 : 0) +
    (filters.maxBudget.trim() ? 1 : 0) +
    (!filters.onlyOpenSpots ? 1 : 0) +
    (filters.sort !== 'recommended' ? 1 : 0);

  const openFilters = () => {
    setDraftFilters(filters);
    setFiltersOpen(true);
  };

  const applyDraftFilters = () => {
    outsee.setDiscoverFilters(draftFilters);
    setFiltersOpen(false);
  };

  const resetDraftFilters = () => {
    setDraftFilters(DEFAULT_DISCOVER_FILTERS);
    outsee.resetDiscoverFilters();
  };

  const handleSwipeRight = async (plan: PlanSearchRow) => {
    // Atomic single state update + deferred AsyncStorage write for silky 60fps transitions.
    // Strictly saves to Interested ONLY — NEVER sends a join request or notifies host!
    outsee.markInterestedAndSkip(plan.id);
    showToast('Saved to Interested');
    if (user && isSupabaseConfigured && !plan.id.startsWith('demo-')) {
      try {
        await toggleSavePlan(user.id, plan.id, false);
        queryClient.invalidateQueries({ queryKey: ['saved-ids', user.id] });
        queryClient.invalidateQueries({ queryKey: ['saved-plans-full', user.id] });
      } catch {
        // Already saved locally
      }
    }
  };

  const handleSwipeLeft = async (plan: PlanSearchRow) => {
    outsee.skipPlanLocal(plan.id);
    if (user && isSupabaseConfigured && !plan.id.startsWith('demo-')) {
      await skipPlan(plan.id, user.id).catch(() => {});
    }
    showToast('Skipped plan');
  };

  const handleUndo = async () => {
    const restoredId = outsee.undoLastSkip();
    if (!restoredId) return;
    if (user && isSupabaseConfigured && !restoredId.startsWith('demo-')) {
      await unskipPlan(restoredId, user.id).catch(() => {});
    }
    showToast('Restored plan');
  };

  const handleResetSkipped = async () => {
    outsee.resetSkippedLocal();
    if (user && isSupabaseConfigured && !demoEnabled) {
      await resetAllSkippedPlans(user.id).catch(() => {});
    }
    showToast('Deck refreshed');
  };

  return (
    <Screen maxWidth={960}>
      <ScrollView
        scrollEnabled={!isDraggingCard}
        contentContainerStyle={[
          styles.scroll,
          isWide && { paddingHorizontal: spacing.xxl, paddingTop: spacing.sm, paddingBottom: 32, gap: spacing.sm + 2 },
        ]}
        refreshControl={
          <RefreshControl
            tintColor={theme.primary}
            refreshing={plansQuery.isRefetching}
            onRefresh={() => {
              if (!demoEnabled && isSupabaseConfigured) plansQuery.refetch();
              else handleResetSkipped();
            }}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {!demoEnabled ? <ConfigBanner /> : null}

        {/* Responsive Top Header: mathematically collision-proof on 320px–desktop */}
        {isWide ? (
          <View style={styles.topHeader}>
            <View style={styles.leftBrand}>
              <Text style={[styles.wordmark, { color: theme.text }]}>outsy.</Text>
              <Pressable
                onPress={() => setCityPickerOpen((o) => !o)}
                accessibilityRole="button"
                accessibilityLabel={`Change city, currently ${activeCity}`}
                style={[styles.cityPill, { backgroundColor: theme.surfaceMuted }]}
              >
                <Ionicons name="location-outline" size={14} color={theme.text} />
                <Text style={[typography.captionStrong, { color: theme.text }]} numberOfLines={1}>
                  {activeCity}
                </Text>
                <Ionicons
                  name={cityPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={13}
                  color={theme.textMuted}
                />
              </Pressable>
            </View>

            <View style={styles.rightActions}>
              <ModeSwitcherPill />
              <Pressable
                onPress={openFilters}
                accessibilityRole="button"
                accessibilityLabel="Open filters"
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: activeFilterCount > 0 ? theme.primary : theme.surface,
                    borderColor: activeFilterCount > 0 ? theme.primary : theme.border,
                  },
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={activeFilterCount > 0 ? theme.primaryText : theme.text}
                />
                {activeFilterCount > 0 ? (
                  <View style={styles.filterDot}>
                    <Text style={styles.filterDotText}>{activeFilterCount}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => router.push('/notifications' as never)}
                accessibilityRole="button"
                accessibilityLabel="Notifications"
                style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <Ionicons name="notifications-outline" size={18} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={() => router.push('/(tabs)/profile')}
                accessibilityRole="button"
                accessibilityLabel="Open Profile"
              >
                <Avatar uri={profile?.avatar_url} name={profile?.full_name || outsee.fullName || 'O'} size={36} />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {/* Row 1: Brand + Utility Icons */}
            <View style={styles.topHeader}>
              <Text style={[styles.wordmark, { color: theme.text, flexShrink: 0 }]}>outsy.</Text>
              <View style={styles.rightActions}>
                <Pressable
                  onPress={openFilters}
                  accessibilityRole="button"
                  accessibilityLabel="Open filters"
                  style={[
                    styles.iconBtn,
                    {
                      backgroundColor: activeFilterCount > 0 ? theme.primary : theme.surface,
                      borderColor: activeFilterCount > 0 ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="options-outline"
                    size={18}
                    color={activeFilterCount > 0 ? theme.primaryText : theme.text}
                  />
                  {activeFilterCount > 0 ? (
                    <View style={styles.filterDot}>
                      <Text style={styles.filterDotText}>{activeFilterCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
                <Pressable
                  onPress={() => router.push('/notifications' as never)}
                  accessibilityRole="button"
                  accessibilityLabel="Notifications"
                  style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <Ionicons name="notifications-outline" size={18} color={theme.text} />
                </Pressable>
              </View>
            </View>

            {/* Row 2: City Selector & Social/Date Mode Switch (never collide!) */}
            <View style={styles.controlsRow}>
              <Pressable
                onPress={() => setCityPickerOpen((o) => !o)}
                accessibilityRole="button"
                accessibilityLabel={`Change city, currently ${activeCity}`}
                style={[styles.cityPillMobile, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
              >
                <Ionicons name="location-outline" size={15} color={theme.text} />
                <Text
                  style={[typography.captionStrong, { color: theme.text, flexShrink: 1 }]}
                  numberOfLines={1}
                >
                  {activeCity}
                </Text>
                <Ionicons
                  name={cityPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={theme.textMuted}
                />
              </Pressable>
              <View style={{ flexShrink: 0 }}>
                <ModeSwitcherPill />
              </View>
            </View>
          </View>
        )}

        {cityPickerOpen ? (
          <Card style={{ padding: spacing.md }}>
            <CityPicker
              label="Explore city"
              value={activeCity}
              onChange={(nextCity, coords) => {
                outsee.updateProfileLocal({ city: nextCity, coords: coords ?? null });
                setLocation({
                  city: nextCity,
                  latitude: coords?.latitude ?? null,
                  longitude: coords?.longitude ?? null,
                });
                setCityPickerOpen(false);
              }}
            />
          </Card>
        ) : null}

        {/* Heading + Prominent Primary Create Plan CTA */}
        <View style={styles.headingRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.display, { color: theme.text }]}>Discover</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Find your next experience
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/(tabs)/create')}
            accessibilityRole="button"
            accessibilityLabel="Create a new plan"
            style={({ pressed }) => [
              styles.createHeroBtn,
              {
                backgroundColor: theme.primary,
                opacity: pressed ? 0.88 : 1,
                transform: [{ scale: pressed ? 0.97 : 1 }],
              },
              shadows.card,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
            ]}
          >
            <View style={styles.createPlusDot}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
            </View>
            <Text style={[styles.createHeroLabel, { color: theme.primaryText }]}>
              Create Plan
            </Text>
          </Pressable>
        </View>

        {/* Subtle Development Preview indicator (clearly separated from live data) */}
        {demoEnabled ? (
          <View style={[styles.previewPill, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons name="sparkles-outline" size={13} color={theme.textSecondary} />
            <Text style={[typography.micro, { color: theme.textSecondary, flex: 1 }]}>
              Preview data · Toggle off in Profile for live Supabase plans
            </Text>
            <Pressable onPress={toggleDemo} hitSlop={8}>
              <Text style={[typography.micro, { color: theme.coral }]}>Use Live</Text>
            </Pressable>
          </View>
        ) : null}

        {/* 3 Discovery Category Tabs: For You · Nearby · Upcoming */}
        <View style={styles.feedTabsRow} accessibilityRole="tablist">
          {FEED_TABS.map((t) => {
            const active = feedTab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setFeedTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[
                  styles.feedTabPill,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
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

        {/* Inline Floating Toast Feedback (no layout shift) */}
        {toast ? (
          <View style={[styles.toastOverlay]} pointerEvents="none">
            <View style={[styles.toast, { backgroundColor: theme.sage }, shadows.card]}>
              <Ionicons name="checkmark-circle" size={16} color="#2E6A47" />
              <Text style={[typography.captionStrong, { color: '#242120' }]}>{toast}</Text>
            </View>
          </View>
        ) : null}

        {/* Swipe Deck */}
        {!demoEnabled && plansQuery.isLoading ? (
          <SkeletonCard />
        ) : !demoEnabled && plansQuery.isError ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Couldn't load plans"
            message="Check your connection and try again. Your filters and saved plans are preserved."
            actionLabel="Retry"
            onAction={() => plansQuery.refetch()}
          />
        ) : (
          <View style={{ alignItems: 'center' }}>
            <PlanSwipeDeck
              plans={filteredAndSortedPlans}
              interestedIds={interestedSet}
              canUndo={outsee.undoStack.length > 0}
              onSwipeRight={handleSwipeRight}
              onSwipeLeft={handleSwipeLeft}
              onUndo={handleUndo}
              onOpenPlan={(p) => router.push(`/plans/${p.id}` as never)}
              onDragStateChange={setIsDraggingCard}
              onResetFilters={activeFilterCount > 0 ? resetDraftFilters : undefined}
              onExpandDistance={() =>
                outsee.setDiscoverFilters({ ...filters, maxDistanceKm: 50 })
              }
              onSwitchUpcoming={feedTab !== 'upcoming' ? () => setFeedTab('upcoming') : undefined}
              onResetSkipped={skippedSet.size > 0 ? handleResetSkipped : undefined}
              onCreatePlan={() => router.push('/(tabs)/create')}
              hasSkipped={skippedSet.size > 0}
            />
          </View>
        )}

        {/* Featured Events Strip (5 preview events with full details pages) */}
        {demoEnabled ? (
          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <View>
                <Text style={[typography.h1, { color: theme.text }]}>Featured Events</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  {DEMO_EVENTS.length} curated events to test — tap any for full details
                </Text>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingRight: spacing.lg, paddingBottom: 4 }}
            >
              {DEMO_EVENTS.map((ev) => (
                <Pressable
                  key={ev.id}
                  onPress={() => router.push(`/events/${ev.id}` as never)}
                  accessibilityRole="button"
                  accessibilityLabel={`View event ${ev.title}`}
                  style={({ pressed }) => [
                    styles.eventCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.92 : 1,
                    },
                    shadows.card,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                  ]}
                >
                  {ev.image_url ? (
                    <Image
                      source={resolveImageSource(ev.image_url)}
                      style={styles.eventImg}
                      resizeMode="cover"
                    />
                  ) : null}
                  <View style={{ padding: spacing.md, gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={[typography.micro, { color: theme.coral }]}>
                        {format(new Date(ev.starts_at), 'EEE, d MMM · h:mm a')}
                      </Text>
                    </View>
                    <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                      {ev.title}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                      {ev.venue_name} · {ev.area}
                    </Text>
                    <Text style={[typography.captionStrong, { color: theme.text, marginTop: 2 }]}>
                      {ev.price_label || 'Free'}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Complete Filters Bottom Sheet */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <Pressable
          style={[
            styles.modalBackdrop,
            { backgroundColor: theme.overlay, justifyContent: isWide ? 'center' : 'flex-end', padding: isWide ? spacing.lg : 0 },
          ]}
          onPress={() => setFiltersOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.filterSheet,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderRadius: isWide ? radius.xl : 0,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                maxHeight: '88%',
              },
              shadows.elevated,
            ]}
          >
            <View style={styles.sheetHeader}>
              <Text style={[typography.h1, { color: theme.text }]}>Filters</Text>
              <Pressable
                onPress={() => setFiltersOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close filters"
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: theme.surfaceMuted }]}
              >
                <Ionicons name="close" size={20} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView scrollEnabled={!isDraggingAge} style={{ maxHeight: 480 }} contentContainerStyle={{ gap: spacing.lg, paddingRight: 10 }}>
              {/* Category multi-select */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>CATEGORY</Text>
                <View style={styles.wrap}>
                  {FILTER_CATEGORIES.map((cat) => {
                    const selected = draftFilters.categories.includes(cat);
                    return (
                      <Chip
                        key={cat}
                        label={cat}
                        selected={selected}
                        onPress={() =>
                          setDraftFilters((prev) => ({
                            ...prev,
                            categories: selected
                              ? prev.categories.filter((c) => c !== cat)
                              : [...prev.categories, cat],
                          }))
                        }
                      />
                    );
                  })}
                </View>
              </View>

              {/* When */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>WHEN</Text>
                <View style={styles.wrap}>
                  {WHEN_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.key}
                      label={opt.label}
                      selected={draftFilters.when === opt.key}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, when: opt.key }))}
                    />
                  ))}
                </View>
                {draftFilters.when === 'custom' ? (
                  <TextInput
                    value={draftFilters.customDate}
                    onChangeText={(txt) => setDraftFilters((prev) => ({ ...prev, customDate: txt }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.filterInput,
                      { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                    ]}
                  />
                ) : null}
              </View>

              {/* Distance */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>DISTANCE</Text>
                <View style={styles.wrap}>
                  <Chip
                    label="Any"
                    selected={draftFilters.maxDistanceKm == null}
                    onPress={() => setDraftFilters((prev) => ({ ...prev, maxDistanceKm: null }))}
                  />
                  {DISTANCE_OPTIONS.map((km) => (
                    <Chip
                      key={km}
                      label={`${km} km`}
                      selected={draftFilters.maxDistanceKm === km}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, maxDistanceKm: km }))}
                    />
                  ))}
                </View>
              </View>

              {/* Age Range (Dual-Thumb Interactive Slider) */}
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>AGE GROUP</Text>
                  {draftFilters.minAge != null || draftFilters.maxAge != null ? (
                    <Pressable
                      onPress={() =>
                        setDraftFilters((prev) => ({ ...prev, minAge: null, maxAge: null }))
                      }
                      hitSlop={8}
                    >
                      <Text style={[typography.micro, { color: theme.coral }]}>Reset age</Text>
                    </Pressable>
                  ) : null}
                </View>
                <AgeRangeSlider
                  label="Host & group age"
                  minValue={draftFilters.minAge ?? 18}
                  maxValue={draftFilters.maxAge ?? 65}
                  onDragStateChange={setIsDraggingAge}
                  onChange={(lo, hi) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      minAge: lo === 18 && hi === 65 ? null : lo,
                      maxAge: lo === 18 && hi === 65 ? null : hi,
                    }))
                  }
                />
              </View>

              {/* Budget Range */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>BUDGET PER PERSON (₹)</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TextInput
                    value={draftFilters.minBudget}
                    onChangeText={(txt) => setDraftFilters((prev) => ({ ...prev, minBudget: txt.replace(/[^0-9]/g, '') }))}
                    placeholder="Min (e.g. 0)"
                    keyboardType="number-pad"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.filterInput,
                      { flex: 1, color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                    ]}
                  />
                  <TextInput
                    value={draftFilters.maxBudget}
                    onChangeText={(txt) => setDraftFilters((prev) => ({ ...prev, maxBudget: txt.replace(/[^0-9]/g, '') }))}
                    placeholder="Max (e.g. 1500)"
                    keyboardType="number-pad"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.filterInput,
                      { flex: 1, color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                    ]}
                  />
                </View>
              </View>

              {/* Availability */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>AVAILABILITY</Text>
                <View style={styles.wrap}>
                  <Chip
                    label="Available spots only"
                    selected={draftFilters.onlyOpenSpots}
                    onPress={() =>
                      setDraftFilters((prev) => ({ ...prev, onlyOpenSpots: !prev.onlyOpenSpots }))
                    }
                  />
                </View>
              </View>

              {/* Sorting */}
              <View style={{ gap: 8 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>SORT BY</Text>
                <View style={styles.wrap}>
                  {SORT_OPTIONS.map((opt) => (
                    <Chip
                      key={opt.key}
                      label={opt.label}
                      selected={draftFilters.sort === opt.key}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, sort: opt.key }))}
                    />
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Reset" variant="outline" onPress={resetDraftFilters} style={{ flex: 1 }} />
              <Button title="Show Plans" onPress={applyDraftFilters} style={{ flex: 1.6 }} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: 108, gap: spacing.md },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftBrand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  wordmark: { fontFamily: fontFamilies.serifBold, fontSize: 26, letterSpacing: -0.7 },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    maxWidth: 160,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cityPillMobile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
    minHeight: 38,
    flexShrink: 1,
    maxWidth: '58%',
  },
  rightActions: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#E7795D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  filterDotText: { color: '#FFFFFF', fontSize: 10, fontFamily: 'Inter_700Bold' },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  createHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  createPlusDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E7795D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createHeroLabel: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 13.5,
  },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  feedTabsRow: { flexDirection: 'row', gap: 8 },
  feedTabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  toastOverlay: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 50,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  eventCard: {
    width: 248,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  eventImg: {
    width: '100%',
    height: 128,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  filterSheet: {
    width: '100%',
    maxWidth: 540,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...typography.body,
  },
});
