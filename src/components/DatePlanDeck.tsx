// Dedicated Romantic Editorial Date Plan Deck — visually distinct from Social mode's group cards.
// Pre-renders FULL card content for both top and next cards with stable keys so swiping left/right
// is instant with zero blank delay, zero image reload, and zero remount flicker.

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { Button, Card } from './ui';
import {
  buildDateCardGallery,
  DATE_VIBE_OPTIONS,
  DATING_INTENTION_LABELS,
  type DatePlanRecord,
} from '../lib/dateCompatibility';
import { DEMO_DATE_USERS } from '../data/dateDemoData';
import { resolveImageSource } from '../lib/imageSource';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';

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

export interface DateDeckEntry {
  plan: DatePlanRecord;
  distanceKm: number | null;
  chemistry: string[];
}

const DateCardFace = memo(function DateCardFace({
  entry,
  cardHeight,
  isSaved,
  isTop,
  photoIdx,
  onPrevPhoto,
  onNextPhoto,
  onOpenPlan,
  onSendInterest,
  saveStamp,
  passStamp,
  dimOpacity,
}: {
  entry: DateDeckEntry;
  cardHeight: number;
  isSaved: boolean;
  isTop: boolean;
  photoIdx: number;
  onPrevPhoto: () => void;
  onNextPhoto: () => void;
  onOpenPlan: (plan: DatePlanRecord) => void;
  onSendInterest: (plan: DatePlanRecord) => void;
  saveStamp?: Animated.AnimatedInterpolation<number>;
  passStamp?: Animated.AnimatedInterpolation<number>;
  dimOpacity?: Animated.AnimatedInterpolation<number>;
}) {
  const { plan, distanceKm, chemistry } = entry;
  const vibe = plan.vibe ? DATE_VIBE_OPTIONS.find((v) => v.key === plan.vibe) : null;
  const gallery = buildDateCardGallery(plan, DEMO_DATE_USERS[plan.creatorId]?.photos);
  const activeIdx = isTop ? Math.min(photoIdx, Math.max(0, gallery.length - 1)) : 0;

  return (
    <View style={[styles.card, { height: cardHeight }, isTop ? shadows.elevated : styles.backgroundCardFlat]}>
      {/* Photo top section */}
      <View style={styles.photoWrap}>
        {isTop && gallery.length > 1 ? (
          gallery.map((uri, idx) => (
            <Image
              key={`${uri}-${idx}`}
              source={resolveImageSource(uri)}
              fadeDuration={0}
              style={[
                styles.photo,
                { opacity: idx === activeIdx ? 1 : 0, zIndex: idx === activeIdx ? 1 : 0 },
              ]}
              resizeMode="cover"
            />
          ))
        ) : (
          <Image
            source={resolveImageSource(gallery[activeIdx])}
            fadeDuration={0}
            style={styles.photo}
            resizeMode="cover"
          />
        )}
        {isTop && gallery.length > 1 ? (
          <View style={styles.tapZones} pointerEvents="box-none">
            <Pressable style={{ flex: 1 }} onPress={onPrevPhoto} accessibilityLabel="Previous photo" />
            <Pressable style={{ flex: 1 }} onPress={onNextPhoto} accessibilityLabel="Next photo" />
          </View>
        ) : null}
        <View style={styles.topScrim} pointerEvents="none" />

        {/* Gallery Indicators */}
        {gallery.length > 1 ? (
          <View style={styles.indicatorRow} pointerEvents="none">
            {gallery.map((_, idx) => (
              <View
                key={idx}
                style={[
                  styles.indicatorBar,
                  { backgroundColor: idx === activeIdx ? '#FAF6F1' : 'rgba(250,246,241,0.38)' },
                ]}
              />
            ))}
          </View>
        ) : null}

        {/* Romantic Top Pills */}
        <View style={styles.topBadges} pointerEvents="none">
          <View style={styles.vibePill}>
            <Text style={styles.vibeText}>
              {vibe ? `${vibe.emoji} ${vibe.label}` : `♡ ${plan.categoryName}`}
            </Text>
          </View>
          <View style={styles.pairPill}>
            <Text style={styles.pairText}>1-to-1</Text>
          </View>
        </View>

        {/* Save / Pass stamps */}
        {isTop && saveStamp && passStamp ? (
          <>
            <Animated.View style={[styles.stamp, styles.saveStamp, { opacity: saveStamp }]} pointerEvents="none">
              <Ionicons name="bookmark" size={14} color="#242120" />
              <Text style={styles.saveStampText}>SAVED</Text>
            </Animated.View>
            <Animated.View style={[styles.stamp, styles.passStamp, { opacity: passStamp }]} pointerEvents="none">
              <Ionicons name="close" size={14} color="#FAF6F1" />
              <Text style={styles.passStampText}>PASS</Text>
            </Animated.View>
          </>
        ) : null}

        {/* Person identity + compact activity preview thumbnail over bottom scrim */}
        <View style={styles.photoBottomScrim} pointerEvents="none" />
        <View style={styles.hostPortraitOverlay} pointerEvents="none">
          <View style={styles.activityThumbFrame}>
            <Image
              source={resolveImageSource(plan.coverImageUrl)}
              fadeDuration={0}
              style={styles.activityThumbImg}
              resizeMode="cover"
            />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Text style={styles.portraitName} numberOfLines={1}>
                {plan.creatorName}
                {plan.creatorAge ? `, ${plan.creatorAge}` : ''}
              </Text>
              {plan.creatorVerified ? (
                <Ionicons name="checkmark-circle" size={15} color="#EEDBD7" />
              ) : null}
            </View>
            <Text style={styles.portraitSub} numberOfLines={1}>
              {gallery.length > 1
                ? `Photo ${activeIdx + 1}/${gallery.length} · Tap photo · ${plan.budgetLabel}`
                : plan.budgetLabel}
            </Text>
          </View>
        </View>
      </View>

      {/* Warm Espresso-Rose Info Panel — pre-rendered for both top and next cards */}
      <View style={styles.panel}>
        <View style={{ gap: 2 }}>
          <Text style={styles.title} numberOfLines={2}>
            {plan.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}${distanceKm != null ? ` (${Math.round(distanceKm)} km)` : ''}`}
          </Text>
        </View>

        {chemistry.length > 0 ? (
          <View style={styles.chemRow}>
            <Ionicons name="sparkles" size={13} color="#EEDBD7" />
            <Text style={styles.chemText} numberOfLines={1}>
              {chemistry[0]}
            </Text>
          </View>
        ) : plan.discloseIntention && plan.intentionOverride ? (
          <View style={styles.chemRow}>
            <Ionicons name="heart" size={12} color="#E7795D" />
            <Text style={styles.chemText} numberOfLines={1}>
              {DATING_INTENTION_LABELS[plan.intentionOverride]}
            </Text>
          </View>
        ) : null}

        <View style={styles.ctaRow}>
          <Pressable
            onPress={() => onOpenPlan(plan)}
            disabled={!isTop}
            style={[styles.viewBtn, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}
          >
            <Text style={styles.viewBtnText}>{isSaved ? 'View · Saved' : 'View Date'}</Text>
          </Pressable>
          <Pressable
            onPress={() => onSendInterest(plan)}
            disabled={!isTop}
            style={[styles.interestBtn, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}
          >
            <Ionicons name="heart" size={15} color="#242120" />
            <Text style={styles.interestBtnText}>Send Interest</Text>
          </Pressable>
        </View>
      </View>

      {/* Subtle depth veil on background card — smoothly lifts as top card moves away */}
      {!isTop && dimOpacity ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.cardDimVeil, { opacity: dimOpacity }]}
        />
      ) : null}
    </View>
  );
});

export function DatePlanDeck({
  items,
  savedIds,
  canUndo,
  onSave,
  onPass,
  onUndo,
  onOpenPlan,
  onSendInterest,
  onCreatePlan,
  onDragStateChange,
}: {
  items: DateDeckEntry[];
  savedIds: Set<string>;
  canUndo: boolean;
  onSave: (plan: DatePlanRecord) => void;
  onPass: (plan: DatePlanRecord) => void;
  onUndo: () => void;
  onOpenPlan: (plan: DatePlanRecord) => void;
  onSendInterest: (plan: DatePlanRecord) => void;
  onCreatePlan: () => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const cardHeight = Math.min(478, Math.max(408, height - 320));
  const threshold = Math.min(88, width * 0.22);

  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const passScale = useRef(new Animated.Value(1)).current;
  const undoScale = useRef(new Animated.Value(1)).current;
  const saveScale = useRef(new Animated.Value(1)).current;

  const animatingRef = useRef(false);
  const undoEntranceRef = useRef(false);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const current = items[0] ?? null;
  const visibleItems = useMemo(() => items.slice(0, 2).reverse(), [items]);

  const currentRef = useRef(current);
  currentRef.current = current;
  const cbRef = useRef({ onSave, onPass, onDragStateChange });
  cbRef.current = { onSave, onPass, onDragStateChange };
  const thresholdRef = useRef(threshold);
  thresholdRef.current = threshold;
  const widthRef = useRef(width);
  widthRef.current = width;

  const [photoIdx, setPhotoIdx] = useState(0);

  useLayoutEffect(() => {
    setPhotoIdx(0);
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    translateX.stopAnimation();
    translateY.stopAnimation();
    animatingRef.current = false;

    if (undoEntranceRef.current && current) {
      undoEntranceRef.current = false;
      translateX.setValue(-Math.min(widthRef.current * 0.85, 360));
      translateY.setValue(10);
      Animated.parallel([
        Animated.spring(translateX, { toValue: 0, speed: 20, bounciness: 5, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 5, useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start();
    } else {
      translateX.setValue(0);
      translateY.setValue(0);
    }
  }, [current?.plan.id, translateX, translateY]);

  useEffect(() => {
    return () => {
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    };
  }, []);

  const bounceIcon = (val: Animated.Value) => {
    val.stopAnimation();
    val.setValue(0.86);
    Animated.spring(val, { toValue: 1, friction: 4, tension: 210, useNativeDriver: USE_NATIVE_DRIVER }).start();
  };

  const snapBack = () => {
    cbRef.current.onDragStateChange?.(false);
    Animated.parallel([
      Animated.spring(translateX, { toValue: 0, speed: 22, bounciness: 6, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.spring(translateY, { toValue: 0, speed: 22, bounciness: 6, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  };

  const flyOut = (dir: 'left' | 'right', fromButton = false) => {
    const target = currentRef.current;
    if (!target || animatingRef.current) return;
    animatingRef.current = true;
    cbRef.current.onDragStateChange?.(false);
    triggerHaptic(dir === 'right' ? 'success' : 'light');

    if (fromButton) {
      bounceIcon(dir === 'right' ? saveScale : passScale);
    }

    let done = false;
    const finishOnce = () => {
      if (done) return;
      done = true;
      if (safetyTimerRef.current) {
        clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
      if (dir === 'right') cbRef.current.onSave(target.plan);
      else cbRef.current.onPass(target.plan);
    };
    safetyTimerRef.current = setTimeout(finishOnce, 300);

    Animated.parallel([
      Animated.timing(translateX, {
        toValue: (dir === 'right' ? 1 : -1) * (Math.max(widthRef.current, 420) + 150),
        duration: fromButton ? 230 : 185,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: -14,
        duration: fromButton ? 230 : 185,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => finishOnce());
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, g) =>
          !animatingRef.current && Math.abs(g.dx) > 9 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
        onMoveShouldSetPanResponder: (_, g) =>
          !animatingRef.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: () => cbRef.current.onDragStateChange?.(true),
        onPanResponderMove: (_, g) => {
          if (animatingRef.current) return;
          translateX.setValue(g.dx);
          translateY.setValue(g.dy * 0.14);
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

  const rotate = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-260, 0, 260],
        outputRange: ['-9deg', '0deg', '9deg'],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const saveStamp = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [18, 90],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const passStamp = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-90, -18],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const nextTranslateY = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-220, 0, 220],
        outputRange: [0, 8, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );
  const nextDimOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-220, 0, 220],
        outputRange: [0, 0.22, 0],
        extrapolate: 'clamp',
      }),
    [translateX]
  );

  const getGalleryLen = useCallback(
    (cur: DatePlanRecord | undefined) =>
      cur ? buildDateCardGallery(cur, DEMO_DATE_USERS[cur.creatorId]?.photos).length : 1,
    []
  );
  const handlePrevPhoto = useCallback(() => {
    const len = getGalleryLen(currentRef.current?.plan);
    if (len > 1) setPhotoIdx((i) => (i > 0 ? i - 1 : len - 1));
  }, [getGalleryLen]);
  const handleNextPhoto = useCallback(() => {
    const len = getGalleryLen(currentRef.current?.plan);
    if (len > 1) setPhotoIdx((i) => (i + 1) % len);
  }, [getGalleryLen]);
  const handleUndo = () => {
    if (!canUndo || animatingRef.current) return;
    triggerHaptic('light');
    bounceIcon(undoScale);
    undoEntranceRef.current = true;
    onUndo();
  };

  if (!current) {
    return (
      <Card style={[styles.emptyCard, { backgroundColor: theme.surface }]}>
        <View style={[styles.emptyOrb, { backgroundColor: theme.blush }]}>
          <Ionicons name="heart-outline" size={30} color={theme.coral} />
        </View>
        <Text style={[typography.h1, { color: theme.text, textAlign: 'center' }]}>
          No date plans nearby yet
        </Text>
        <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center', maxWidth: 300 }]}>
          Be the first to invite someone to coffee, a movie, or a quiet sunset walk.
        </Text>
        <Button title="Create a Date Plan" icon="add" onPress={onCreatePlan} />
      </Card>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.stage, { height: cardHeight + 12 }]}>
        {visibleItems.map((entry) => {
          const isTop = entry.plan.id === current.plan.id;
          return (
            <Animated.View
              key={entry.plan.id}
              {...(isTop ? panResponder.panHandlers : {})}
              pointerEvents={isTop ? 'auto' : 'none'}
              style={[
                styles.slot,
                isTop
                  ? {
                      zIndex: 3,
                      transform: [{ translateX }, { translateY }, { rotate }],
                    }
                  : {
                      zIndex: 2,
                      transform: [{ translateY: nextTranslateY }],
                    },
                Platform.OS === 'web'
                  ? ({
                      cursor: isTop ? 'grab' : 'default',
                      userSelect: 'none',
                      willChange: 'transform',
                    } as any)
                  : null,
              ]}
            >
              <DateCardFace
                entry={entry}
                cardHeight={cardHeight}
                isSaved={savedIds.has(entry.plan.id)}
                isTop={isTop}
                photoIdx={isTop ? photoIdx : 0}
                onPrevPhoto={handlePrevPhoto}
                onNextPhoto={handleNextPhoto}
                onOpenPlan={onOpenPlan}
                onSendInterest={onSendInterest}
                saveStamp={isTop ? saveStamp : undefined}
                passStamp={isTop ? passStamp : undefined}
                dimOpacity={isTop ? undefined : nextDimOpacity}
              />
            </Animated.View>
          );
        })}
      </View>

      {/* Bottom Dock: Pass · Undo · Save */}
      <View style={styles.dock}>
        <Pressable onPress={() => flyOut('left', true)} style={styles.dockBtn} accessibilityLabel="Pass">
          <Animated.View
            style={[
              styles.circle,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                transform: [{ scale: passScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name="close" size={24} color="#C95248" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>Pass</Text>
        </Pressable>

        <Pressable
          onPress={handleUndo}
          disabled={!canUndo}
          style={[styles.dockBtn, { opacity: canUndo ? 1 : 0.38 }]}
          accessibilityLabel="Undo"
        >
          <Animated.View
            style={[
              styles.circleSm,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                transform: [{ scale: undoScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name="arrow-undo" size={18} color="#9C6A6B" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.textMuted }]}>Undo</Text>
        </Pressable>

        <Pressable onPress={() => flyOut('right', true)} style={styles.dockBtn} accessibilityLabel="Save Date plan">
          <Animated.View
            style={[
              styles.circle,
              {
                backgroundColor: '#EEDBD7',
                borderColor: '#D8A9A7',
                transform: [{ scale: saveScale }],
              },
              shadows.card,
            ]}
          >
            <Ionicons name={savedIds.has(current.plan.id) ? 'bookmark' : 'bookmark-outline'} size={22} color="#6E3336" />
          </Animated.View>
          <Text style={[typography.captionStrong, { color: theme.text }]}>Save</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm + 2, alignItems: 'center', width: '100%', overflow: 'hidden' },
  stage: { width: '100%', maxWidth: 440, position: 'relative' },
  slot: { position: 'absolute', left: 0, right: 0, top: 0 },
  card: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: '#2B1D20',
    borderWidth: 1,
    borderColor: 'rgba(216, 169, 167, 0.28)',
    position: 'relative',
  },
  backgroundCardFlat: { shadowOpacity: 0, elevation: 0 },
  cardDimVeil: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#1C1013',
    zIndex: 10,
  },
  photoWrap: { flex: 1.08, position: 'relative', overflow: 'hidden', backgroundColor: '#3A282B' },
  photo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' },
  tapZones: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', zIndex: 2 },
  topScrim: { position: 'absolute', left: 0, right: 0, top: 0, height: 68, backgroundColor: 'rgba(28, 16, 19, 0.36)' },
  photoBottomScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 84, backgroundColor: 'rgba(28, 16, 19, 0.62)', zIndex: 2 },
  hostPortraitOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    zIndex: 4,
  },
  activityThumbFrame: {
    width: 46,
    height: 46,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FAF6F1',
    backgroundColor: '#2B1D20',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  activityThumbImg: { width: '100%', height: '100%' },
  portraitName: { fontFamily: fontFamilies.serifBold, fontSize: 18, color: '#FAF6F1', letterSpacing: -0.2 },
  portraitSub: { fontFamily: fontFamilies.bodyMed, fontSize: 12, color: 'rgba(238, 219, 215, 0.9)' },
  indicatorRow: { position: 'absolute', top: 10, left: 16, right: 16, flexDirection: 'row', gap: 5, zIndex: 3 },
  indicatorBar: { flex: 1, height: 3, borderRadius: 2 },
  topBadges: { position: 'absolute', top: 20, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', zIndex: 3 },
  vibePill: { backgroundColor: 'rgba(43, 29, 32, 0.84)', paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(238,219,215,0.28)' },
  vibeText: { fontFamily: fontFamilies.bodySemi, fontSize: 11.5, color: '#FAF6F1' },
  pairPill: { backgroundColor: '#EEDBD7', paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.full },
  pairText: { fontFamily: fontFamilies.bodyBold, fontSize: 11.5, color: '#242120' },
  stamp: { position: 'absolute', top: 68, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.full, zIndex: 5 },
  saveStamp: { left: 16, backgroundColor: '#EEDBD7', borderWidth: 1.5, borderColor: '#242120', transform: [{ rotate: '-9deg' }] },
  saveStampText: { fontFamily: fontFamilies.bodyBold, fontSize: 12, color: '#242120' },
  passStamp: { right: 16, backgroundColor: 'rgba(43,29,32,0.9)', borderWidth: 1.5, borderColor: '#FAF6F1', transform: [{ rotate: '9deg' }] },
  passStampText: { fontFamily: fontFamilies.bodyBold, fontSize: 12, color: '#FAF6F1' },
  panel: { backgroundColor: '#2B1D20', padding: spacing.lg, gap: 10 },
  title: { fontFamily: fontFamilies.serifBold, fontSize: 22, lineHeight: 27, letterSpacing: -0.35, color: '#FAF6F1' },
  meta: { fontFamily: fontFamilies.bodyMed, fontSize: 12.5, color: 'rgba(238, 219, 215, 0.82)' },
  chemRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: 'rgba(238, 219, 215, 0.14)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full },
  chemText: { fontFamily: fontFamilies.bodySemi, fontSize: 11.5, color: '#F5E8E5' },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(238, 219, 215, 0.14)' },
  hostName: { fontFamily: fontFamilies.bodySemi, fontSize: 13.5, color: '#FAF6F1' },
  budgetText: { fontFamily: fontFamilies.bodyMed, fontSize: 12, color: 'rgba(238, 219, 215, 0.78)' },
  ctaRow: { flexDirection: 'row', gap: 8 },
  viewBtn: { flex: 1, height: 40, borderRadius: radius.full, borderWidth: 1, borderColor: 'rgba(238,219,215,0.34)', alignItems: 'center', justifyContent: 'center' },
  viewBtnText: { fontFamily: fontFamilies.bodySemi, fontSize: 13, color: '#FAF6F1' },
  interestBtn: { flex: 1.35, height: 40, borderRadius: radius.full, backgroundColor: '#EEDBD7', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  interestBtnText: { fontFamily: fontFamilies.bodyBold, fontSize: 13, color: '#242120' },
  dock: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 30 },
  dockBtn: { alignItems: 'center', gap: 3 },
  circle: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  circleSm: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  emptyCard: { width: '100%', maxWidth: 440, alignItems: 'center', gap: spacing.md, padding: spacing.xxl },
  emptyOrb: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
});
