import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, EmptyState, Screen } from '../../src/components/ui';
import { ModeSwitcherPill } from '../../src/components/ModeSwitcher';
import { OutsyPlusHeaderPill } from '../../src/components/OutsyPlusEntry';
import { OutsyBrandLockup } from '../../src/components/BrandMark';
import { DatePlanDeck } from '../../src/components/DatePlanDeck';
import { AgeRangeSlider } from '../../src/components/AgeRangeSlider';
import { DatePicker } from '../../src/components/DateTimeField';
import { DEMO_DATE_PLANS, DEMO_DATE_USERS } from '../../src/data/dateDemoData';
import {
  computeDateChemistry,
  DATE_DISTANCE_OPTIONS,
  DATE_PLAN_CATEGORIES,
  DATING_INTENTION_LABELS,
  DEFAULT_DATE_FILTERS,
  evaluateDateCompatibility,
  makeBlockPairKey,
  matchesDateDiscoverFilters,
  type DateDiscoverFilters,
  type DatingIntention,
} from '../../src/lib/dateCompatibility';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { getActiveDateUserProfile } from '../../src/lib/dateUserHelper';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

const BUDGET_FILTERS: Array<{ key: DateDiscoverFilters['budget']; label: string }> = [
  { key: 'any', label: 'Any' },
  { key: 'free', label: 'Free' },
  { key: 'under_500', label: 'Under ₹500' },
  { key: '500_1000', label: '₹500–₹1,000' },
  { key: '1000_2000', label: '₹1,000–₹2,000' },
  { key: '2000_plus', label: '₹2,000+' },
  { key: 'flexible', label: 'Flexible' },
];

const WHEN_FILTERS: Array<{ key: DateDiscoverFilters['when']; label: string }> = [
  { key: 'any', label: 'Any time' },
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'weekend', label: 'This weekend' },
  { key: 'custom', label: 'Custom date' },
];

const INTENTION_FILTER_KEYS: DatingIntention[] = [
  'serious',
  'long_term',
  'casual',
  'exploring',
  'open',
];

export default function DateDiscoverScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const { user, profile } = useAuthStore();
  const outsee = useOutseeStore();
  const dateStore = useDateStore();

  const [activeTab, setActiveTab] = useState<'for_you' | 'nearby' | 'upcoming'>('for_you');
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<DateDiscoverFilters>(dateStore.filters);
  const [toast, setToast] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [filterSliderDragging, setFilterSliderDragging] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2200);
  };

  const viewer = useMemo(
    () =>
      getActiveDateUserProfile({
        authUserId: user?.id,
        profile,
        outsee,
        datePrefs: dateStore.prefs,
      }),
    [user?.id, profile, outsee, dateStore.prefs]
  );

  // Combine canonical created Date Plans + isolated preview Date Plans (never Social plans!)
  const eligiblePlans = useMemo(() => {
    const blockedPairs = new Set(
      outsee.blockedHostIds.map((id) => makeBlockPairKey(viewer.userId, id))
    );
    const createdList = Object.values(dateStore.createdPlans);
    const seen = new Set(createdList.map((p) => p.id));
    const includePreview = __DEV__ || !isSupabaseConfigured;
    const allDatePlans = includePreview
      ? [...createdList, ...DEMO_DATE_PLANS.filter((p) => !seen.has(p.id))]
      : createdList;

    const scored: Array<{
      plan: typeof allDatePlans[number];
      distanceKm: number | null;
      chemistry: string[];
      score: number;
    }> = [];

    for (const plan of allDatePlans) {
      const creator = DEMO_DATE_USERS[plan.creatorId] ?? {
        ...viewer,
        userId: plan.creatorId,
        displayName: plan.creatorName,
        age: plan.creatorAge,
        genderIdentity: 'prefer_not_to_say' as const,
        datingIntentions: plan.intentionOverride ? [plan.intentionOverride] : ['exploring'],
        interestedIn: plan.eligibleGenders,
        preferredMinAge: plan.planMinAge,
        preferredMaxAge: plan.planMaxAge,
        preferredDistanceKm: 50,
        verified: plan.creatorVerified,
        dateModeStatus: 'active' as const,
        accountActive: true,
        coords: plan.coords ?? null,
        city: plan.city,
        interests: plan.creatorInterests,
      };

      const compat = evaluateDateCompatibility({ plan, creator, viewer, blockedPairs });
      if (!compat.compatible) continue;

      if (
        !matchesDateDiscoverFilters(
          plan,
          dateStore.filters,
          compat.distanceKm,
          creator.datingIntentions
        )
      ) {
        continue;
      }

      const sharedCount = plan.creatorInterests.filter((i) =>
        viewer.interests.some((vi) => vi.toLowerCase() === i.toLowerCase())
      ).length;
      const activityMatch = viewer.preferredActivities.includes(plan.categorySlug) ? 3 : 0;
      const chemistry = computeDateChemistry(viewer, creator, plan);
      scored.push({
        plan,
        distanceKm: compat.distanceKm,
        chemistry,
        score: sharedCount * 2 + activityMatch + (plan.creatorVerified ? 1 : 0),
      });
    }

    if (activeTab === 'nearby') {
      scored.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
    } else if (activeTab === 'upcoming') {
      scored.sort(
        (a, b) => new Date(a.plan.startsAt).getTime() - new Date(b.plan.startsAt).getTime()
      );
    } else {
      scored.sort((a, b) => b.score - a.score);
    }

    return scored;
  }, [
    activeTab,
    dateStore.createdPlans,
    dateStore.filters,
    outsee.blockedHostIds,
    viewer,
  ]);

  const deckItems = useMemo(() => {
    const skippedSet = new Set(dateStore.skippedPlanIds);
    return eligiblePlans
      .filter((e) => !skippedSet.has(e.plan.id))
      .map((e) => ({
        plan: e.plan,
        distanceKm: e.distanceKm,
        chemistry: e.chemistry,
      }));
  }, [eligiblePlans, dateStore.skippedPlanIds]);

  const savedSet = useMemo(() => new Set(dateStore.savedPlanIds), [dateStore.savedPlanIds]);

  const activeFilterCount = useMemo(() => {
    const f = dateStore.filters;
    return (
      (f.categories.length ? 1 : 0) +
      (f.when !== 'any' ? 1 : 0) +
      (f.maxDistanceKm != null ? 1 : 0) +
      (f.budget !== 'any' ? 1 : 0) +
      (f.minAge != null || f.maxAge != null ? 1 : 0) +
      (f.intentions.length ? 1 : 0) +
      (f.verifiedOnly ? 1 : 0)
    );
  }, [dateStore.filters]);

  // If user paused Date mode, politely surface Resume banner instead of hidden feed
  if (dateStore.prefs.dateModeStatus === 'paused') {
    return (
      <Screen scroll maxWidth={520} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <EmptyState
          icon="pause-circle-outline"
          title="Date mode is paused"
          message="Your Date plans are hidden from discovery while paused. Existing confirmed dates and chats remain safe."
          actionLabel="Resume Date mode"
          onAction={() => dateStore.setDateModeStatus('active')}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      scrollEnabled={!isDragging}
      maxWidth={680}
      contentContainerStyle={[styles.container, isWide && { paddingBottom: 48 }]}
    >
      {/* Responsive 2-row Mobile Header (zero city/mode overlap on 320px–430px!) */}
      <View style={styles.headerBlock}>
        <View style={styles.topRow}>
          <OutsyBrandLockup size="sm" />
          <View style={styles.topIcons}>
            <OutsyPlusHeaderPill />
            <Pressable
              onPress={() => {
                setDraftFilters(dateStore.filters);
                setFilterOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Open Date filters"
              style={[styles.iconCircle, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="options-outline" size={18} color={theme.text} />
              {activeFilterCount > 0 ? (
                <View style={[styles.filterDot, { backgroundColor: theme.coral }]} />
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => router.push('/(date)/likes' as never)}
              accessibilityRole="button"
              accessibilityLabel="View Date interests"
              style={[styles.iconCircle, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="heart-outline" size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>

        <View style={styles.subHeaderRow}>
          <View style={[styles.cityPill, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons name="location-outline" size={14} color={theme.text} />
            <Text style={[typography.captionStrong, { color: theme.text }]}>{viewer.city}</Text>
          </View>
          <ModeSwitcherPill />
        </View>
      </View>

      {/* Title + Create Date Plan CTA */}
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>Date Plans</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            1-to-1 experiences with compatible people
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/date/create' as never)}
          accessibilityRole="button"
          accessibilityLabel="Create a Date Plan"
          style={({ pressed }) => [
            styles.createPill,
            { backgroundColor: theme.primary, opacity: pressed ? 0.9 : 1 },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <View style={[styles.createPlus, { backgroundColor: theme.coral }]}>
            <Ionicons name="add" size={14} color="#FAF6F1" />
          </View>
          <Text style={[typography.captionStrong, { color: theme.primaryText }]}>Create Date</Text>
        </Pressable>
      </View>

      {/* Section Tabs: For You / Nearby / Upcoming */}
      <View style={styles.tabsRow}>
        {([
          { key: 'for_you', label: 'For You' },
          { key: 'nearby', label: 'Nearby' },
          { key: 'upcoming', label: 'Upcoming' },
        ] as const).map((t) => {
          const active = activeTab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setActiveTab(t.key)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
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

      {toast ? (
        <View style={styles.toastOverlay} pointerEvents="none">
          <View style={[styles.toastPill, { backgroundColor: theme.sage }, shadows.card]}>
            <Ionicons name="checkmark-circle" size={15} color={theme.success} />
            <Text style={[typography.captionStrong, { color: theme.text }]}>{toast}</Text>
          </View>
        </View>
      ) : null}

      {/* Dedicated Romantic Editorial Date Plan Deck (Save ≠ Send Interest!) */}
      {deckItems.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title="No date plans nearby yet"
          message={
            dateStore.skippedPlanIds.length > 0
              ? 'You’ve explored all compatible Date plans for now. Bring back skipped plans or create your own Date plan.'
              : 'Create a 1-to-1 Date plan or widen your filters to discover more experiences.'
          }
          actionLabel={
            dateStore.skippedPlanIds.length > 0 ? 'Show skipped plans' : 'Create a Date Plan'
          }
          onAction={() => {
            if (dateStore.skippedPlanIds.length > 0) {
              dateStore.resetSkippedPlans();
              flash('Skipped Date plans restored!');
            } else {
              router.push('/date/create' as never);
            }
          }}
        />
      ) : (
        <DatePlanDeck
          items={deckItems}
          savedIds={savedSet}
          canUndo={dateStore.skippedPlanIds.length > 0}
          onDragStateChange={setIsDragging}
          onSave={(plan) => {
            if (!savedSet.has(plan.id)) {
              dateStore.toggleSavePlan(plan.id);
            }
            dateStore.skipPlan(plan.id);
            flash('Saved · No interest sent yet');
          }}
          onPass={(plan) => {
            dateStore.skipPlan(plan.id);
            flash('Passed');
          }}
          onUndo={() => {
            const restored = dateStore.undoLastSkip();
            if (restored) flash('Restored last Date plan');
          }}
          onCreatePlan={() => router.push('/date/create' as never)}
          onOpenPlan={(plan) => router.push(`/date/plans/${plan.id}` as never)}
          onSendInterest={(plan) => router.push(`/date/plans/${plan.id}` as never)}
        />
      )}

      {/* Subtle safety note */}
      <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
        Swipe right saves only — tap View Plan to deliberately send Date interest · 18+ private discovery
      </Text>

      {/* Date-Specific Filters Modal */}
      <Modal
        visible={filterOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h1, { color: theme.text }]}>Date Filters</Text>
              <Pressable
                onPress={() => setFilterOpen(false)}
                hitSlop={10}
                style={[styles.iconCircle, { backgroundColor: theme.surfaceMuted, borderColor: 'transparent' }]}
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </Pressable>
            </View>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              Filters narrow results inside your mutually compatible matches.
            </Text>

            <ScrollView
              scrollEnabled={!filterSliderDragging}
              directionalLockEnabled
              alwaysBounceHorizontal={false}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.lg }}
            >
              <View style={{ gap: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>ACTIVITY</Text>
                <View style={styles.wrap}>
                  {DATE_PLAN_CATEGORIES.map((cat) => {
                    const selected = draftFilters.categories.includes(cat.slug);
                    return (
                      <Chip
                        key={cat.slug}
                        label={cat.name}
                        selected={selected}
                        onPress={() =>
                          setDraftFilters((prev) => ({
                            ...prev,
                            categories: selected
                              ? prev.categories.filter((c) => c !== cat.slug)
                              : [...prev.categories, cat.slug],
                          }))
                        }
                      />
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>DATE</Text>
                <View style={styles.wrap}>
                  {WHEN_FILTERS.map((w) => (
                    <Chip
                      key={w.key}
                      label={w.label}
                      selected={draftFilters.when === w.key}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, when: w.key }))}
                    />
                  ))}
                </View>
                {draftFilters.when === 'custom' ? (
                  <DatePicker
                    label="Choose date"
                    value={draftFilters.customDate ?? ''}
                    minimumDate={new Date()}
                    onChange={(v) => setDraftFilters((prev) => ({ ...prev, customDate: v }))}
                  />
                ) : null}
              </View>

              <View style={{ gap: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>DISTANCE</Text>
                <View style={styles.wrap}>
                  <Chip
                    label="My pref"
                    selected={draftFilters.maxDistanceKm == null}
                    onPress={() => setDraftFilters((prev) => ({ ...prev, maxDistanceKm: null }))}
                  />
                  {DATE_DISTANCE_OPTIONS.filter((k) => k <= dateStore.prefs.preferredDistanceKm).map((km) => (
                    <Chip
                      key={km}
                      label={`${km} km`}
                      selected={draftFilters.maxDistanceKm === km}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, maxDistanceKm: km }))}
                    />
                  ))}
                </View>
              </View>

              <View style={{ gap: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>BUDGET</Text>
                <View style={styles.wrap}>
                  {BUDGET_FILTERS.map((b) => (
                    <Chip
                      key={b.key}
                      label={b.label}
                      selected={draftFilters.budget === b.key}
                      onPress={() => setDraftFilters((prev) => ({ ...prev, budget: b.key }))}
                    />
                  ))}
                </View>
              </View>

              <AgeRangeSlider
                label="AGE (within your saved range)"
                minBound={Math.max(18, dateStore.prefs.preferredMinAge)}
                maxBound={Math.min(65, dateStore.prefs.preferredMaxAge)}
                minValue={draftFilters.minAge ?? dateStore.prefs.preferredMinAge}
                maxValue={draftFilters.maxAge ?? dateStore.prefs.preferredMaxAge}
                onDragStateChange={setFilterSliderDragging}
                onChange={(lo, hi) =>
                  setDraftFilters((prev) => ({ ...prev, minAge: lo, maxAge: hi }))
                }
              />

              <View style={{ gap: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>DATING INTENTION</Text>
                <View style={styles.wrap}>
                  {INTENTION_FILTER_KEYS.map((key) => {
                    const selected = draftFilters.intentions.includes(key);
                    return (
                      <Chip
                        key={key}
                        label={DATING_INTENTION_LABELS[key]}
                        selected={selected}
                        onPress={() =>
                          setDraftFilters((prev) => ({
                            ...prev,
                            intentions: selected
                              ? prev.intentions.filter((x) => x !== key)
                              : [...prev.intentions, key],
                          }))
                        }
                      />
                    );
                  })}
                </View>
              </View>

              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodyStrong, { color: theme.text }]}>
                    Verified profiles only
                  </Text>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    Only show plans from verified hosts.
                  </Text>
                </View>
                <Switch
                  value={draftFilters.verifiedOnly}
                  onValueChange={(v) => setDraftFilters((prev) => ({ ...prev, verifiedOnly: v }))}
                />
              </View>
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Clear All"
                variant="outline"
                onPress={() => {
                  setDraftFilters(DEFAULT_DATE_FILTERS);
                  dateStore.setFilters(DEFAULT_DATE_FILTERS);
                  setFilterOpen(false);
                }}
                style={{ flex: 1 }}
              />
              <Button
                title="Apply"
                onPress={() => {
                  dateStore.setFilters(draftFilters);
                  setFilterOpen(false);
                }}
                style={{ flex: 1.6 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm + 2, paddingBottom: 152 },
  headerBlock: { gap: 8 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wordmark: { fontFamily: fontFamilies.serifBold, fontSize: 30, letterSpacing: -0.9 },
  topIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  createPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 6,
    paddingRight: 13,
    height: 40,
    borderRadius: radius.full,
    ...shadows.card,
  },
  createPlus: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: { flexDirection: 'row', gap: 8 },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  toastOverlay: {
    position: 'absolute',
    top: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '86%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    padding: spacing.xl,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
