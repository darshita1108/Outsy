import React, { useMemo, useRef, useState } from 'react';
import {
  Animated,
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
import { format } from 'date-fns';
import { Avatar, Button, Card } from './ui';
import { formatMinorCurrency } from '../lib/expenseEngine';
import { extractPlanVibeTags } from '../services/discoveryService';
import { useTheme } from '../store/themeStore';
import { CATEGORY_STYLE, radius, shadows, spacing, typography } from '../theme/tokens';
import type { PlanSearchRow } from '../types/database';

const SWIPE_THRESHOLD = 110;
const SWIPE_UP_THRESHOLD = -110;

export function PlanSwipeDeck({
  plans,
  savedIds,
  canUndo,
  onSwipeRight,
  onSwipeLeft,
  onUndo,
  onOpenPlan,
  onResetFilters,
  onResetSkipped,
  hasSkipped,
}: {
  plans: PlanSearchRow[];
  savedIds: Set<string>;
  canUndo: boolean;
  onSwipeRight: (plan: PlanSearchRow) => void;
  onSwipeLeft: (plan: PlanSearchRow) => void;
  onUndo: () => void;
  onOpenPlan: (plan: PlanSearchRow) => void;
  onResetFilters?: () => void;
  onResetSkipped?: () => void;
  hasSkipped?: boolean;
}) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const isWide = width >= 760;
  const cardHeight = isWide
    ? Math.min(430, Math.max(370, height - 320))
    : Math.min(370, Math.max(320, height - 415));
  const [animating, setAnimating] = useState(false);

  const position = useRef(new Animated.ValueXY()).current;
  const currentPlan = plans[0] ?? null;
  const nextPlan = plans[1] ?? null;

  // Keep refs fresh for PanResponder callbacks
  const currentRef = useRef(currentPlan);
  currentRef.current = currentPlan;
  const callbacksRef = useRef({ onSwipeRight, onSwipeLeft, onOpenPlan });
  callbacksRef.current = { onSwipeRight, onSwipeLeft, onOpenPlan };

  const forceSwipe = (dir: 'left' | 'right' | 'up') => {
    const target = currentRef.current;
    if (!target || animating) return;
    setAnimating(true);
    const toValue =
      dir === 'right'
        ? { x: Math.max(width, 520) * 1.25, y: 20 }
        : dir === 'left'
        ? { x: -Math.max(width, 520) * 1.25, y: 20 }
        : { x: 0, y: -Math.max(height, 640) * 0.9 };

    Animated.timing(position, {
      toValue,
      duration: 240,
      useNativeDriver: Platform.OS !== 'web',
    }).start(() => {
      position.setValue({ x: 0, y: 0 });
      setAnimating(false);
      if (dir === 'right') callbacksRef.current.onSwipeRight(target);
      else if (dir === 'left') callbacksRef.current.onSwipeLeft(target);
      else callbacksRef.current.onOpenPlan(target);
    });
  };

  const resetPosition = () => {
    Animated.spring(position, {
      toValue: { x: 0, y: 0 },
      friction: 6,
      tension: 65,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 8 || (g.dy < -12 && Math.abs(g.dy) > Math.abs(g.dx)),
        onPanResponderMove: (_, g) => {
          position.setValue({ x: g.dx, y: g.dy * 0.65 });
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx > SWIPE_THRESHOLD) {
            forceSwipe('right');
          } else if (g.dx < -SWIPE_THRESHOLD) {
            forceSwipe('left');
          } else if (g.dy < SWIPE_UP_THRESHOLD) {
            forceSwipe('up');
          } else {
            resetPosition();
          }
        },
        onPanResponderTerminate: resetPosition,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, height]
  );

  if (!currentPlan) {
    return (
      <Card style={[styles.emptyCard, { minHeight: Math.min(cardHeight, 380) }]}>
        <View style={[styles.emptyOrb, { backgroundColor: theme.accentSoft, borderColor: theme.borderStrong }]}>
          <Ionicons name="sparkles-outline" size={30} color={theme.primary} />
        </View>
        <Text style={[typography.h1, { color: theme.text, textAlign: 'center' }]}>
          You&apos;ve seen every plan here
        </Text>
        <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center', maxWidth: 340 }]}>
          {hasSkipped
            ? 'Bring back skipped plans, loosen your filters, or start your own outing.'
            : 'Check back soon, widen your filters, or kick off a new plan for your city.'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 8 }}>
          {hasSkipped && onResetSkipped ? (
            <Button title="Show skipped plans" variant="outline" icon="refresh" onPress={onResetSkipped} />
          ) : null}
          {onResetFilters ? (
            <Button title="Reset filters" variant="secondary" icon="options-outline" onPress={onResetFilters} />
          ) : null}
        </View>
      </Card>
    );
  }

  const rotate = position.x.interpolate({
    inputRange: [-240, 0, 240],
    outputRange: ['-11deg', '0deg', '11deg'],
    extrapolate: 'clamp',
  });

  const likeOpacity = position.x.interpolate({
    inputRange: [20, 100],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  const skipOpacity = position.x.interpolate({
    inputRange: [-100, -20],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const nextScale = position.x.interpolate({
    inputRange: [-180, 0, 180],
    outputRange: [1, 0.94, 1],
    extrapolate: 'clamp',
  });

  const nextTranslateY = position.x.interpolate({
    inputRange: [-180, 0, 180],
    outputRange: [0, 14, 0],
    extrapolate: 'clamp',
  });

  const renderCardBody = (plan: PlanSearchRow, isTop: boolean) => {
    const cat = CATEGORY_STYLE[plan.category_slug] ?? CATEGORY_STYLE.other;
    const spotsLeft = Math.max(0, plan.available_spots ?? plan.max_participants - plan.current_participants);
    const dateLabel = format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a');
    const budgetLabel =
      plan.estimated_budget_minor > 0
        ? `${formatMinorCurrency(plan.estimated_budget_minor, plan.currency)} / person`
        : 'Free';
    const vibeTags = extractPlanVibeTags(plan);
    const isSaved = savedIds.has(plan.id);

    return (
      <View
        style={[
          styles.deckCard,
          {
            height: cardHeight,
            backgroundColor: theme.surface,
            borderColor: theme.borderStrong,
          },
          shadows.elevated,
        ]}
      >
        {/* Full-bleed Photo / Curated Backdrop */}
        <Pressable
          onPress={isTop ? () => onOpenPlan(plan) : undefined}
          style={[styles.heroArea, { backgroundColor: cat.bg }]}
          accessibilityRole="button"
          accessibilityLabel={`Open plan details for ${plan.title}`}
        >
          {plan.cover_image_url ? (
            <Image
              source={{ uri: plan.cover_image_url }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.fallbackHero}>
              {/* Subtle ambient ring matching reference aesthetic */}
              <View style={[styles.ambientOrb, { backgroundColor: cat.fg, opacity: 0.14 }]} />
              <View style={[styles.ambientIconBox, { borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(9,12,11,0.35)' }]}>
                <Ionicons name={cat.icon as keyof typeof Ionicons.glyphMap} size={56} color={cat.fg} />
              </View>
            </View>
          )}

          {/* Dark Scrim only over real photography (prevents hard bands on curated backdrops) */}
          {plan.cover_image_url ? (
            <>
              <View style={styles.topScrim} />
              <View style={styles.bottomScrim} />
            </>
          ) : null}

          {/* Floating Metadata Pills (Image 1 signature style) */}
          <View style={styles.topPillsRow}>
            <View style={styles.glassPill}>
              <Ionicons name="calendar-outline" size={12} color="#F4F7F5" />
              <Text style={styles.glassPillText} numberOfLines={1}>
                {dateLabel}
              </Text>
            </View>
            <View style={styles.glassPill}>
              <Ionicons name="location-outline" size={12} color="#F4F7F5" />
              <Text style={styles.glassPillText} numberOfLines={1}>
                {plan.city}
              </Text>
            </View>
          </View>

          {/* Gesture Feedback Stamps */}
          {isTop ? (
            <>
              <Animated.View style={[styles.stamp, styles.likeStamp, { opacity: likeOpacity }]}>
                <Ionicons name="heart" size={16} color="#090C0B" />
                <Text style={styles.likeStampText}>INTERESTED</Text>
              </Animated.View>
              <Animated.View style={[styles.stamp, styles.skipStamp, { opacity: skipOpacity }]}>
                <Ionicons name="close" size={16} color="#F4F7F5" />
                <Text style={styles.skipStampText}>SKIP</Text>
              </Animated.View>
            </>
          ) : null}

          {/* Editorial Overlay Copy at bottom of Hero */}
          <View style={styles.heroFooter}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <View style={styles.catBadge}>
                <Text style={styles.catBadgeText}>{plan.category_name.toUpperCase()}</Text>
              </View>
              <View style={[styles.catBadge, plan.join_mode === 'instant' ? { backgroundColor: '#D4ECE2' } : null]}>
                <Text style={[styles.catBadgeText, plan.join_mode === 'instant' ? { color: '#090C0B' } : null]}>
                  {plan.join_mode === 'instant' ? 'INSTANT JOIN' : 'APPROVAL'}
                </Text>
              </View>
              {isSaved ? (
                <View style={[styles.catBadge, { backgroundColor: 'rgba(212,236,226,0.22)' }]}>
                  <Ionicons name="bookmark" size={11} color="#D4ECE2" />
                  <Text style={[styles.catBadgeText, { color: '#D4ECE2' }]}>SAVED</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>
              {plan.title}
            </Text>
            <Text style={styles.heroVenue} numberOfLines={1}>
              {plan.venue_name}
              {plan.distance_km != null ? ` · ${plan.distance_km.toFixed(1)} km away` : ''}
            </Text>
          </View>
        </Pressable>

        {/* Bottom Matte Info Strip */}
        <Pressable
          onPress={isTop ? () => onOpenPlan(plan) : undefined}
          style={[styles.cardMeta, { backgroundColor: theme.surface }]}
        >
          <View style={styles.metaTopRow}>
            <View style={styles.hostRow}>
              <Avatar uri={plan.host_avatar_url} name={plan.host_name} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]} numberOfLines={1}>
                  {plan.host_name || 'OUTSY Host'}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {plan.current_participants} going · {spotsLeft} spot{spotsLeft === 1 ? '' : 's'} left
                </Text>
              </View>
            </View>
            <View style={[styles.pricePill, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>{budgetLabel}</Text>
            </View>
          </View>

          <View style={styles.vibeRow}>
            {vibeTags.map((tag) => (
              <View
                key={tag}
                style={[styles.vibeChip, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
              >
                <Text style={[typography.micro, { color: theme.textSecondary }]}>{tag}</Text>
              </View>
            ))}
          </View>
        </Pressable>
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.deckStage, { height: cardHeight + 16 }]}>
        {/* Back Card Preview */}
        {nextPlan ? (
          <Animated.View
            style={[
              styles.cardSlot,
              {
                transform: [{ scale: nextScale }, { translateY: nextTranslateY }],
                opacity: 0.72,
              },
            ]}
          >
            {renderCardBody(nextPlan, false)}
          </Animated.View>
        ) : null}

        {/* Active Top Swipe Card */}
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.cardSlot,
            {
              transform: [
                { translateX: position.x },
                { translateY: position.y },
                { rotate },
              ],
            },
            Platform.OS === 'web' ? ({ cursor: 'grab' } as any) : null,
          ]}
        >
          {renderCardBody(currentPlan, true)}
        </Animated.View>
      </View>

      {/* Accessible Action Dock (for non-gesture, keyboard & one-handed users) */}
      <View style={styles.actionDock} accessibilityLabel="Plan swipe actions">
        <Pressable
          onPress={onUndo}
          disabled={!canUndo}
          accessibilityRole="button"
          accessibilityLabel="Undo last skip"
          style={({ pressed }) => [
            styles.smallAction,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              opacity: !canUndo ? 0.35 : pressed ? 0.8 : 1,
            },
            Platform.OS === 'web' && canUndo ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons name="arrow-undo" size={18} color={theme.text} />
        </Pressable>

        <Pressable
          onPress={() => forceSwipe('left')}
          accessibilityRole="button"
          accessibilityLabel="Skip this plan"
          style={({ pressed }) => [
            styles.mainAction,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              opacity: pressed ? 0.8 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons name="close" size={26} color={theme.textSecondary} />
        </Pressable>

        <Pressable
          onPress={() => onOpenPlan(currentPlan)}
          accessibilityRole="button"
          accessibilityLabel="View full plan details"
          style={({ pressed }) => [
            styles.smallAction,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderStrong,
              opacity: pressed ? 0.8 : 1,
            },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons name="information" size={20} color={theme.accent} />
        </Pressable>

        <Pressable
          onPress={() => forceSwipe('right')}
          accessibilityRole="button"
          accessibilityLabel="Save plan as interested"
          style={({ pressed }) => [
            styles.mainAction,
            {
              backgroundColor: theme.primary,
              borderColor: theme.primary,
              opacity: pressed ? 0.86 : 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons name="heart" size={24} color={theme.primaryText} />
        </Pressable>
      </View>

      <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
        Swipe right to save · Swipe left to skip · Tap card for full details · {plans.length} left
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md, alignItems: 'center', width: '100%' },
  deckStage: { width: '100%', maxWidth: 460, position: 'relative' },
  cardSlot: { position: 'absolute', left: 0, right: 0, top: 0 },
  deckCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroArea: {
    flex: 1,
    position: 'relative',
    justifyContent: 'space-between',
    padding: spacing.lg,
  },
  fallbackHero: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambientOrb: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 105,
    top: -10,
  },
  ambientIconBox: {
    width: 94,
    height: 94,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 42,
  },
  topScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 92,
    backgroundColor: 'rgba(5, 7, 6, 0.34)',
  },
  bottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 170,
    backgroundColor: 'rgba(5, 7, 6, 0.62)',
  },
  topPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    zIndex: 2,
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(9, 12, 11, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  glassPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: '#F4F7F5',
  },
  stamp: {
    position: 'absolute',
    top: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
    zIndex: 5,
  },
  likeStamp: {
    left: 18,
    backgroundColor: '#D4ECE2',
    transform: [{ rotate: '-10deg' }],
  },
  likeStampText: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 13,
    letterSpacing: 0.8,
    color: '#090C0B',
  },
  skipStamp: {
    right: 18,
    backgroundColor: 'rgba(9, 12, 11, 0.82)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    transform: [{ rotate: '10deg' }],
  },
  skipStampText: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 13,
    letterSpacing: 0.8,
    color: '#F4F7F5',
  },
  heroFooter: {
    zIndex: 2,
    gap: 6,
  },
  catBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(9, 12, 11, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  catBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 0.7,
    color: '#F4F7F5',
  },
  heroTitle: {
    fontFamily: 'PlusJakartaSans_800ExtraBold',
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  heroVenue: {
    fontFamily: 'Inter_500Medium',
    fontSize: 14,
    color: 'rgba(244, 247, 245, 0.86)',
  },
  cardMeta: {
    padding: spacing.lg,
    gap: spacing.sm + 2,
  },
  metaTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pricePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  vibeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  vibeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  actionDock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  smallAction: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainAction: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  emptyCard: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xxl,
  },
  emptyOrb: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
