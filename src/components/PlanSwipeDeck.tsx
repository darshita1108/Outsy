import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { format } from 'date-fns';
import { Avatar, Button, Card } from './ui';
import { formatMinorCurrency } from '../lib/expenseEngine';
import { getPlanImageUri, resolveImageSource } from '../lib/imageSource';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';
import type { PlanSearchRow } from '../types/database';
import type { DemoPlan } from '../data/demoData';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function triggerHaptic(type: 'light' | 'success') {
  if (Platform.OS === 'web') return;
  try {
    if (type === 'success') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  } catch {
    // Non-fatal
  }
}

type PlanItem = PlanSearchRow & Partial<DemoPlan>;

/**
 * Memoized card body so background deck cards NEVER re-render while the user
 * drags, taps Heart, or views toasts.
 */
const SwipeCardFace = memo(function SwipeCardFace({
  plan,
  cardHeight,
  isSaved,
  isTop,
  imageIdx,
  onPrevPhoto,
  onNextPhoto,
  onOpenPlan,
  likeOpacity,
  skipOpacity,
}: {
  plan: PlanItem;
  cardHeight: number;
  isSaved: boolean;
  isTop: boolean;
  imageIdx: number;
  onPrevPhoto: () => void;
  onNextPhoto: () => void;
  onOpenPlan: (plan: PlanSearchRow) => void;
  likeOpacity?: Animated.AnimatedInterpolation<number>;
  skipOpacity?: Animated.AnimatedInterpolation<number>;
}) {
  const gallery =
    Array.isArray(plan.gallery_urls) && plan.gallery_urls.length > 0
      ? plan.gallery_urls
      : [getPlanImageUri(plan)];
  const activeUri =
    gallery[isTop ? Math.min(imageIdx, Math.max(0, gallery.length - 1)) : 0] ??
    getPlanImageUri(plan);

  const spotsLeft = Math.max(
    0,
    plan.available_spots ?? plan.max_participants - plan.current_participants
  );
  const isFull = spotsLeft === 0 || plan.status === 'closed';
  const isExpired =
    plan.status === 'completed' || new Date(plan.starts_at).getTime() < Date.now();
  const isCancelled = plan.status === 'cancelled';

  const availabilityLabel = isCancelled
    ? 'Cancelled'
    : isExpired
    ? 'Expired'
    : isFull
    ? 'Plan full'
    : spotsLeft <= 2
    ? `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`
    : `${spotsLeft} spots left`;

  const dateLabel = format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a');
  const areaText = plan.area ?? plan.venue_name;
  const distanceLabel =
    plan.distance_km != null ? ` · ${Math.round(plan.distance_km)} km away` : '';
  const budgetLabel =
    plan.budget_range_label ??
    (plan.estimated_budget_minor > 0
      ? `${formatMinorCurrency(plan.estimated_budget_minor, plan.currency)} per person`
      : 'Not specified');
  const hostFirst = (plan.host_name || 'Host').trim().split(/\s+/)[0];
  const shortDesc =
    plan.short_description ||
    plan.description?.split(/\.\s+/)[0] ||
    'Join great people for a real-world experience.';

  return (
    <View
      style={[
        styles.deckCard,
        {
          height: cardHeight,
          backgroundColor: '#242120',
          borderColor: 'rgba(36, 33, 32, 0.14)',
        },
        shadows.elevated,
      ]}
    >
      <View style={styles.photoArea}>
        <Image
          source={resolveImageSource(activeUri)}
          fadeDuration={0}
          style={styles.fullImg}
          resizeMode="cover"
        />

        {isTop && gallery.length > 1 ? (
          <View style={styles.galleryTapRow} pointerEvents="box-none">
            <Pressable style={{ flex: 1 }} onPress={onPrevPhoto} accessibilityLabel="Previous photo" />
            <Pressable style={{ flex: 1 }} onPress={onNextPhoto} accessibilityLabel="Next photo" />
          </View>
        ) : null}

        <View style={styles.photoTopScrim} pointerEvents="none" />
        <View style={styles.photoBottomScrim} pointerEvents="none" />

        {gallery.length > 1 ? (
          <View style={styles.indicatorRow} pointerEvents="none">
            {gallery.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.indicatorBar,
                  {
                    backgroundColor:
                      isTop && idx === imageIdx ? '#FAF6F1' : 'rgba(250, 246, 241, 0.4)',
                  },
                ]}
              />
            ))}
          </View>
        ) : null}

        <View style={styles.topBadgesRow} pointerEvents="none">
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>
              {plan.is_user_created ? 'Your Plan' : plan.category_name}
            </Text>
          </View>
          <View
            style={[
              styles.availabilityBadge,
              (isFull || isCancelled || isExpired) && { backgroundColor: '#242120' },
            ]}
          >
            <Text
              style={[
                styles.availabilityBadgeText,
                (isFull || isCancelled || isExpired) && { color: '#FAF6F1' },
              ]}
            >
              {availabilityLabel}
            </Text>
          </View>
        </View>

        {isTop && likeOpacity && skipOpacity ? (
          <>
            <Animated.View
              style={[styles.stamp, styles.interestedStamp, { opacity: likeOpacity }]}
              pointerEvents="none"
            >
              <Ionicons name="heart" size={16} color="#2E6A47" />
              <Text style={styles.interestedStampText}>INTERESTED</Text>
            </Animated.View>
            <Animated.View
              style={[styles.stamp, styles.skipStamp, { opacity: skipOpacity }]}
              pointerEvents="none"
            >
              <Ionicons name="close" size={16} color="#FAF6F1" />
              <Text style={styles.skipStampText}>SKIP</Text>
            </Animated.View>
          </>
        ) : null}
      </View>

      <View style={styles.infoPanel}>
        <View style={{ gap: 3 }}>
          <Text style={styles.planTitle} numberOfLines={2}>
            {plan.title}
          </Text>
          <Text style={styles.planShortDesc} numberOfLines={1}>
            {shortDesc}
          </Text>
        </View>

        <View style={styles.metaList}>
          <View style={styles.metaLine}>
            <Ionicons name="calendar-outline" size={14} color="rgba(250,246,241,0.78)" />
            <Text style={styles.metaText}>{dateLabel}</Text>
          </View>
          <View style={styles.metaLine}>
            <Ionicons name="location-outline" size={14} color="rgba(250,246,241,0.78)" />
            <Text style={styles.metaText} numberOfLines={1}>
              {areaText}, {plan.city}
              {distanceLabel}
            </Text>
          </View>
          <View style={styles.metaLine}>
            <Ionicons name="wallet-outline" size={14} color="rgba(250,246,241,0.78)" />
            <Text style={styles.metaText}>{budgetLabel}</Text>
          </View>
        </View>

        <View style={styles.hostRow}>
          <Avatar uri={plan.host_avatar_url} name={plan.host_name} size={28} />
          <View style={styles.hostNameWrap}>
            <Text style={styles.hostText} numberOfLines={1}>
              {hostFirst}
              {plan.host_age ? `, ${plan.host_age}` : ''}
            </Text>
            {plan.host_identity_verified ? (
              <Ionicons name="checkmark-circle" size={14} color="#DCE6D9" />
            ) : null}
          </View>
          <View style={styles.joiningPill}>
            <Ionicons name="people-outline" size={12} color="rgba(250,246,241,0.82)" />
            <Text style={styles.joiningText}>{plan.current_participants} joining</Text>
          </View>
        </View>

        <Pressable
          onPress={isTop ? () => onOpenPlan(plan) : undefined}
          accessibilityRole="button"
          accessibilityLabel={`View plan details for ${plan.title}`}
          style={({ pressed }) => [
            styles.viewPlanBtn,
            { opacity: pressed ? 0.86 : 1 },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons name="eye-outline" size={16} color="#FAF6F1" />
          <Text style={styles.viewPlanText}>{isSaved ? 'View Plan · Saved' : 'View Plan'}</Text>
        </Pressable>
      </View>
    </View>
  );
});

export function PlanSwipeDeck({
  plans,
  interestedIds,
  canUndo,
  onSwipeRight,
  onSwipeLeft,
  onUndo,
  onOpenPlan,
  onDragStateChange,
  onResetFilters,
  onExpandDistance,
  onSwitchUpcoming,
  onResetSkipped,
  onCreatePlan,
  hasSkipped,
}: {
  plans: PlanItem[];
  interestedIds: Set<string>;
  canUndo: boolean;
  onSwipeRight: (plan: PlanSearchRow) => void;
  onSwipeLeft: (plan: PlanSearchRow) => void;
  onUndo: () => void;
  onOpenPlan: (plan: PlanSearchRow) => void;
  onDragStateChange?: (dragging: boolean) => void;
  onResetFilters?: () => void;
  onExpandDistance?: () => void;
  onSwitchUpcoming?: () => void;
  onResetSkipped?: () => void;
  onCreatePlan?: () => void;
  hasSkipped?: boolean;
}) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const isWide = width >= 760;
  const swipeThreshold = Math.min(88, width * 0.21);
  const cardHeight = isWide
    ? Math.min(430, Math.max(365, height - 365))
    : Math.min(440, Math.max(375, height - 340));

  const [imageIdx, setImageIdx] = useState(0);

  // Separate scalar Animated.Values so 100% of drag/exit/promote runs on the GPU UI thread
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const heartScale = useRef(new Animated.Value(1)).current;
  const skipScale = useRef(new Animated.Value(1)).current;
  const undoScale = useRef(new Animated.Value(1)).current;

  const animatingRef = useRef(false);
  const undoEntranceRef = useRef(false);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentPlan = plans[0] ?? null;
  const nextPlan = plans[1] ?? null;
  const thirdPlan = plans[2] ?? null;

  const currentRef = useRef(currentPlan);
  currentRef.current = currentPlan;
  const callbacksRef = useRef({ onSwipeRight, onSwipeLeft, onOpenPlan, onDragStateChange });
  callbacksRef.current = { onSwipeRight, onSwipeLeft, onOpenPlan, onDragStateChange };
  const thresholdRef = useRef(swipeThreshold);
  thresholdRef.current = swipeThreshold;
  const widthRef = useRef(width);
  widthRef.current = width;

  // Reset GPU transform values synchronously when React swaps in the next card
  // so there is ZERO 1-frame snap-back or flash!
  useLayoutEffect(() => {
    setImageIdx(0);
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    translateX.stopAnimation();
    translateY.stopAnimation();
    animatingRef.current = false;

    if (undoEntranceRef.current && currentPlan) {
      undoEntranceRef.current = false;
      translateX.setValue(-Math.min(widthRef.current * 0.85, 360));
      translateY.setValue(14);
      Animated.parallel([
        Animated.spring(translateX, {
          toValue: 0,
          speed: 18,
          bounciness: 6,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(translateY, {
          toValue: 0,
          speed: 18,
          bounciness: 6,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    } else {
      translateX.setValue(0);
      translateY.setValue(0);
    }
  }, [currentPlan?.id, translateX, translateY]);

  useEffect(() => {
    return () => {
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    };
  }, []);

  // Subtle GPU spring bounce on Heart / Skip / Undo tap
  const bounceIcon = (val: Animated.Value) => {
    val.stopAnimation();
    val.setValue(0.86);
    Animated.spring(val, {
      toValue: 1,
      friction: 4,
      tension: 210,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const commit = (dir: 'left' | 'right', target: PlanSearchRow) => {
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    callbacksRef.current.onDragStateChange?.(false);
    // Callback removes target from plans[]; useLayoutEffect then resets values in the exact same paint frame
    if (dir === 'right') callbacksRef.current.onSwipeRight(target);
    else callbacksRef.current.onSwipeLeft(target);
  };

  const flyOut = (dir: 'left' | 'right', fromButton = false) => {
    const target = currentRef.current;
    if (!target || animatingRef.current) return;
    animatingRef.current = true;
    callbacksRef.current.onDragStateChange?.(false);
    triggerHaptic(dir === 'right' ? 'success' : 'light');

    if (fromButton) {
      bounceIcon(dir === 'right' ? heartScale : skipScale);
    }

    const exitX = (dir === 'right' ? 1 : -1) * (Math.max(widthRef.current, 420) + 160);
    let done = false;
    const finishOnce = () => {
      if (done) return;
      done = true;
      commit(dir, target);
    };
    safetyTimerRef.current = setTimeout(finishOnce, 320);

    Animated.parallel([
      Animated.timing(translateX, {
        toValue: exitX,
        duration: fromButton ? 250 : 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: -18,
        duration: fromButton ? 250 : 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => finishOnce());
  };

  const snapBack = () => {
    callbacksRef.current.onDragStateChange?.(false);
    Animated.parallel([
      Animated.spring(translateX, {
        toValue: 0,
        speed: 22,
        bounciness: 7,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 22,
        bounciness: 7,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, g) =>
          !animatingRef.current && Math.abs(g.dx) > 9 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
        onMoveShouldSetPanResponder: (_, g) =>
          !animatingRef.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: () => {
          callbacksRef.current.onDragStateChange?.(true);
        },
        onPanResponderMove: (_, g) => {
          if (animatingRef.current) return;
          translateX.setValue(g.dx);
          translateY.setValue(g.dy * 0.2);
        },
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderRelease: (_, g) => {
          const thr = thresholdRef.current;
          if (g.dx > thr || g.vx > 0.45) flyOut('right', false);
          else if (g.dx < -thr || g.vx < -0.45) flyOut('left', false);
          else snapBack();
        },
        onPanResponderTerminate: () => {
          if (!animatingRef.current) snapBack();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translateX, translateY]
  );

  // GPU interpolations computed ONCE — zero JS re-renders during drag or fly-out!
  const rotate = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-280, 0, 280],
        outputRange: ['-11deg', '0deg', '11deg'],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const likeOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [18, 95],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const skipOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-95, -18],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const nextScale = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-220, 0, 220],
        outputRange: [1, 0.95, 1],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const nextTranslateY = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-220, 0, 220],
        outputRange: [0, 12, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const nextOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-220, 0, 220],
        outputRange: [1, 0.88, 1],
        extrapolate: 'clamp',
      }),
    [translateX]
  );

  const handlePrevPhoto = () => {
    const len = currentRef.current?.gallery_urls?.length ?? 1;
    if (len > 1) setImageIdx((i) => (i > 0 ? i - 1 : len - 1));
  };
  const handleNextPhoto = () => {
    const len = currentRef.current?.gallery_urls?.length ?? 1;
    if (len > 1) setImageIdx((i) => (i + 1) % len);
  };
  const handleUndo = () => {
    if (!canUndo || animatingRef.current) return;
    triggerHaptic('light');
    bounceIcon(undoScale);
    undoEntranceRef.current = true;
    onUndo();
  };

  if (!currentPlan) {
    return (
      <Card style={[styles.emptyCard, { minHeight: 340, backgroundColor: theme.surface }]}>
        <View style={[styles.emptyOrb, { backgroundColor: theme.sage }]}>
          <Ionicons name="compass-outline" size={32} color="#242120" />
        </View>
        <Text style={[typography.h1, { color: theme.text, textAlign: 'center' }]}>
          No plans around you just yet.
        </Text>
        <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center', maxWidth: 340 }]}>
          {hasSkipped
            ? 'You’ve gone through the current deck. Bring back skipped plans, widen your distance, or explore Upcoming.'
            : 'Try expanding your distance, changing filters, or starting your own plan.'}
        </Text>
        <View style={styles.emptyActions}>
          {hasSkipped && onResetSkipped ? (
            <Button title="Show skipped" variant="primary" size="sm" icon="refresh" onPress={onResetSkipped} />
          ) : null}
          {onExpandDistance ? (
            <Button title="Expand distance" variant="outline" size="sm" icon="resize-outline" onPress={onExpandDistance} />
          ) : null}
          {onResetFilters ? (
            <Button title="Change filters" variant="outline" size="sm" icon="options-outline" onPress={onResetFilters} />
          ) : null}
          {onSwitchUpcoming ? (
            <Button title="Explore Upcoming" variant="secondary" size="sm" icon="calendar-outline" onPress={onSwitchUpcoming} />
          ) : null}
          {onCreatePlan ? (
            <Button title="Create a Plan" variant="secondary" size="sm" icon="add" onPress={onCreatePlan} />
          ) : null}
        </View>
      </Card>
    );
  }

  const stackItems = [thirdPlan, nextPlan, currentPlan].filter(Boolean) as PlanItem[];

  return (
    <View style={styles.wrap}>
      <View style={[styles.deckStage, { height: cardHeight + 14 }]}>
        {stackItems.map((plan) => {
          const isTop = plan.id === currentPlan.id;
          const isSecond = nextPlan && plan.id === nextPlan.id;
          const isSaved = interestedIds.has(plan.id);

          if (isTop) {
            return (
              <Animated.View
                key={plan.id}
                {...panResponder.panHandlers}
                renderToHardwareTextureAndroid
                shouldRasterizeIOS
                style={[
                  styles.cardSlot,
                  {
                    zIndex: 3,
                    transform: [{ translateX }, { translateY }, { rotate }],
                  },
                  Platform.OS === 'web'
                    ? ({ cursor: 'grab', userSelect: 'none', willChange: 'transform' } as any)
                    : null,
                ]}
              >
                <SwipeCardFace
                  plan={plan}
                  cardHeight={cardHeight}
                  isSaved={isSaved}
                  isTop
                  imageIdx={imageIdx}
                  onPrevPhoto={handlePrevPhoto}
                  onNextPhoto={handleNextPhoto}
                  onOpenPlan={onOpenPlan}
                  likeOpacity={likeOpacity}
                  skipOpacity={skipOpacity}
                />
              </Animated.View>
            );
          }

          if (isSecond) {
            return (
              <Animated.View
                key={plan.id}
                pointerEvents="none"
                renderToHardwareTextureAndroid
                shouldRasterizeIOS
                style={[
                  styles.cardSlot,
                  {
                    zIndex: 2,
                    opacity: nextOpacity,
                    transform: [{ scale: nextScale }, { translateY: nextTranslateY }],
                  },
                ]}
              >
                <SwipeCardFace
                  plan={plan}
                  cardHeight={cardHeight}
                  isSaved={isSaved}
                  isTop={false}
                  imageIdx={0}
                  onPrevPhoto={handlePrevPhoto}
                  onNextPhoto={handleNextPhoto}
                  onOpenPlan={onOpenPlan}
                />
              </Animated.View>
            );
          }

          return (
            <View
              key={plan.id}
              pointerEvents="none"
              style={[
                styles.cardSlot,
                {
                  zIndex: 1,
                  opacity: 0.45,
                  transform: [{ scale: 0.9 }, { translateY: 22 }],
                },
              ]}
            >
              <SwipeCardFace
                plan={plan}
                cardHeight={cardHeight}
                isSaved={isSaved}
                isTop={false}
                imageIdx={0}
                onPrevPhoto={handlePrevPhoto}
                onNextPhoto={handleNextPhoto}
                onOpenPlan={onOpenPlan}
              />
            </View>
          );
        })}
      </View>

      {/* Bottom 3-Action Dock — GPU spring bounces, zero React re-render delay */}
      <View style={styles.actionDock}>
        <Pressable
          onPress={() => flyOut('left', true)}
          accessibilityRole="button"
          accessibilityLabel="Skip this plan"
          style={styles.dockItem}
        >
          <Animated.View
            style={[
              styles.actionCircle,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                transform: [{ scale: skipScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name="close" size={26} color="#C95248" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>Skip</Text>
        </Pressable>

        <Pressable
          onPress={handleUndo}
          disabled={!canUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo last skipped plan"
          style={[styles.dockItem, { opacity: canUndo ? 1 : 0.4 }]}
        >
          <Animated.View
            style={[
              styles.actionCircleSm,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                transform: [{ scale: undoScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name="arrow-undo" size={20} color="#6E5BA3" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.textMuted }]}>Undo</Text>
        </Pressable>

        <Pressable
          onPress={() => flyOut('right', true)}
          accessibilityRole="button"
          accessibilityLabel="Save plan to Interested"
          style={styles.dockItem}
        >
          <Animated.View
            style={[
              styles.actionCircle,
              {
                backgroundColor: '#DCE6D9',
                borderColor: '#C5D5C0',
                transform: [{ scale: heartScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name="heart" size={25} color="#2E6A47" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.text }]}>Interested</Text>
        </Pressable>
      </View>

      <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
        Swipe right for Interested · Swipe left to skip · Never sends a join request
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, alignItems: 'center', width: '100%' },
  deckStage: { width: '100%', maxWidth: 440, position: 'relative' },
  cardSlot: { position: 'absolute', left: 0, right: 0, top: 0 },
  deckCard: { borderRadius: radius.xl, borderWidth: 1, overflow: 'hidden' },
  photoArea: { flex: 1.05, position: 'relative', backgroundColor: '#3A3431' },
  fullImg: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  galleryTapRow: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', zIndex: 2 },
  photoTopScrim: { position: 'absolute', left: 0, right: 0, top: 0, height: 76, backgroundColor: 'rgba(20, 18, 17, 0.34)' },
  photoBottomScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 44, backgroundColor: 'rgba(36, 33, 32, 0.55)' },
  indicatorRow: { position: 'absolute', top: 10, left: 16, right: 16, flexDirection: 'row', gap: 5, zIndex: 3 },
  indicatorBar: { flex: 1, height: 3, borderRadius: 2 },
  topBadgesRow: {
    position: 'absolute',
    top: 22,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 3,
  },
  categoryBadge: { backgroundColor: '#3F6B48', paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.full },
  categoryBadgeText: { fontFamily: 'Inter_600SemiBold', fontSize: 11.5, color: '#FAF6F1' },
  availabilityBadge: { backgroundColor: '#FAF6F1', paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.full },
  availabilityBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 11.5, color: '#242120' },
  stamp: {
    position: 'absolute',
    top: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    zIndex: 6,
  },
  interestedStamp: {
    left: 18,
    backgroundColor: '#DCE6D9',
    borderWidth: 1.5,
    borderColor: '#2E6A47',
    transform: [{ rotate: '-10deg' }],
  },
  interestedStampText: { fontFamily: 'Inter_700Bold', fontSize: 12.5, letterSpacing: 0.8, color: '#242120' },
  skipStamp: {
    right: 18,
    backgroundColor: 'rgba(36, 33, 32, 0.88)',
    borderWidth: 1.5,
    borderColor: '#FAF6F1',
    transform: [{ rotate: '10deg' }],
  },
  skipStampText: { fontFamily: 'Inter_700Bold', fontSize: 12.5, letterSpacing: 0.8, color: '#FAF6F1' },
  infoPanel: {
    backgroundColor: '#242120',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md + 2,
    gap: 9,
  },
  planTitle: { fontFamily: fontFamilies.serifBold, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: '#FAF6F1' },
  planShortDesc: { fontFamily: fontFamilies.body, fontSize: 13.5, color: 'rgba(250, 246, 241, 0.82)' },
  metaList: { gap: 4 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  metaText: { fontFamily: fontFamilies.bodyMed, fontSize: 12.5, color: 'rgba(250, 246, 241, 0.88)', flex: 1 },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(250, 246, 241, 0.12)',
  },
  hostNameWrap: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  hostText: { fontFamily: fontFamilies.bodySemi, fontSize: 13, color: '#FAF6F1' },
  joiningPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  joiningText: { fontFamily: fontFamilies.bodyMed, fontSize: 11.5, color: 'rgba(250, 246, 241, 0.8)' },
  viewPlanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: 'rgba(250, 246, 241, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(250, 246, 241, 0.2)',
  },
  viewPlanText: { fontFamily: fontFamilies.bodySemi, fontSize: 13.5, color: '#FAF6F1' },
  actionDock: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: 28, marginTop: 0 },
  dockItem: { alignItems: 'center', gap: 3 },
  actionCircle: { width: 54, height: 54, borderRadius: 27, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionCircleSm: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  emptyCard: { width: '100%', maxWidth: 440, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xxl },
  emptyOrb: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
});
