// Dedicated Romantic Editorial Date Plan Deck — visually distinct from Social mode's group cards.
// Highlights Date Vibe, real Chemistry snippet, 1-to-1 intimacy, and separates Save vs Send Interest.

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { format } from 'date-fns';
import { Avatar, Button, Card } from './ui';
import {
  DATE_VIBE_OPTIONS,
  DATING_INTENTION_LABELS,
  type DatePlanRecord,
} from '../lib/dateCompatibility';
import { resolveImageSource } from '../lib/imageSource';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export interface DateDeckEntry {
  plan: DatePlanRecord;
  distanceKm: number | null;
  chemistry: string[];
}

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
  const animatingRef = useRef(false);
  const current = items[0] ?? null;
  const next = items[1] ?? null;
  const currentRef = useRef(current);
  currentRef.current = current;
  const cbRef = useRef({ onSave, onPass, onDragStateChange });
  cbRef.current = { onSave, onPass, onDragStateChange };

  const [photoIdx, setPhotoIdx] = useState(0);

  useLayoutEffect(() => {
    setPhotoIdx(0);
    translateX.stopAnimation();
    translateY.stopAnimation();
    translateX.setValue(0);
    translateY.setValue(0);
    animatingRef.current = false;
  }, [current?.plan.id, translateX, translateY]);

  const flyOut = (dir: 'left' | 'right') => {
    const target = currentRef.current;
    if (!target || animatingRef.current) return;
    animatingRef.current = true;
    cbRef.current.onDragStateChange?.(false);
    Animated.timing(translateX, {
      toValue: (dir === 'right' ? 1 : -1) * (Math.max(width, 400) + 120),
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      if (dir === 'right') cbRef.current.onSave(target.plan);
      else cbRef.current.onPass(target.plan);
    });
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, g) =>
          !animatingRef.current && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderGrant: () => cbRef.current.onDragStateChange?.(true),
        onPanResponderMove: (_, g) => {
          if (animatingRef.current) return;
          translateX.setValue(g.dx);
          translateY.setValue(g.dy * 0.14);
        },
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderRelease: (_, g) => {
          if (g.dx > threshold || g.vx > 0.45) flyOut('right');
          else if (g.dx < -threshold || g.vx < -0.45) flyOut('left');
          else {
            cbRef.current.onDragStateChange?.(false);
            Animated.spring(translateX, { toValue: 0, speed: 20, bounciness: 6, useNativeDriver: USE_NATIVE_DRIVER }).start();
            Animated.spring(translateY, { toValue: 0, speed: 20, bounciness: 6, useNativeDriver: USE_NATIVE_DRIVER }).start();
          }
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translateX, translateY, threshold]
  );

  const rotate = translateX.interpolate({
    inputRange: [-260, 0, 260],
    outputRange: ['-9deg', '0deg', '9deg'],
    extrapolate: 'clamp',
  });
  const saveStamp = translateX.interpolate({
    inputRange: [18, 90],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const passStamp = translateX.interpolate({
    inputRange: [-90, -18],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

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

  const { plan, distanceKm, chemistry } = current;
  const vibe = plan.vibe ? DATE_VIBE_OPTIONS.find((v) => v.key === plan.vibe) : null;
  const gallery = plan.galleryUrls.length > 0 ? plan.galleryUrls : [plan.coverImageUrl];
  const isSaved = savedIds.has(plan.id);

  return (
    <View style={styles.wrap}>
      <View style={[styles.stage, { height: cardHeight + 10 }]}>
        {/* Clean flat peek behind — zero bleeding strings! */}
        {next ? (
          <View
            key={`next-${next.plan.id}`}
            pointerEvents="none"
            style={[
              styles.slot,
              {
                zIndex: 1,
                transform: [{ scale: 0.96 }, { translateY: 10 }],
              },
            ]}
          >
            <View style={[styles.card, { height: cardHeight, backgroundColor: '#2B1D20' }]}>
              <Image source={resolveImageSource(next.plan.coverImageUrl)} style={styles.photo} resizeMode="cover" />
              <View style={styles.dimOverlay} />
            </View>
          </View>
        ) : null}

        <Animated.View
          key={`top-${plan.id}`}
          {...panResponder.panHandlers}
          style={[
            styles.slot,
            { zIndex: 3, transform: [{ translateX }, { translateY }, { rotate }] },
            Platform.OS === 'web' ? ({ cursor: 'grab', userSelect: 'none' } as any) : null,
          ]}
        >
          <View style={[styles.card, { height: cardHeight }, shadows.elevated]}>
            {/* Photo top section */}
            <View style={styles.photoWrap}>
              <Image
                source={resolveImageSource(gallery[Math.min(photoIdx, gallery.length - 1)])}
                style={styles.photo}
                resizeMode="cover"
              />
              {gallery.length > 1 ? (
                <View style={styles.tapZones}>
                  <Pressable style={{ flex: 1 }} onPress={() => setPhotoIdx((i) => (i > 0 ? i - 1 : gallery.length - 1))} />
                  <Pressable style={{ flex: 1 }} onPress={() => setPhotoIdx((i) => (i + 1) % gallery.length)} />
                </View>
              ) : null}
              <View style={styles.topScrim} pointerEvents="none" />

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
              <Animated.View style={[styles.stamp, styles.saveStamp, { opacity: saveStamp }]} pointerEvents="none">
                <Ionicons name="bookmark" size={14} color="#242120" />
                <Text style={styles.saveStampText}>SAVED</Text>
              </Animated.View>
              <Animated.View style={[styles.stamp, styles.passStamp, { opacity: passStamp }]} pointerEvents="none">
                <Ionicons name="close" size={14} color="#FAF6F1" />
                <Text style={styles.passStampText}>PASS</Text>
              </Animated.View>
            </View>

            {/* Warm Espresso-Rose Info Panel */}
            <View style={styles.panel}>
              <View style={{ gap: 2 }}>
                <Text style={styles.title} numberOfLines={2}>
                  {plan.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}${distanceKm != null ? ` (${Math.round(distanceKm)} km)` : ''}`}
                </Text>
              </View>

              {/* Chemistry highlight pill right on the card! */}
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

              {/* Host Strip */}
              <View style={styles.hostRow}>
                <Avatar uri={plan.creatorAvatarUrl} name={plan.creatorName} size={30} />
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.hostName} numberOfLines={1}>
                    {plan.creatorName}
                    {plan.creatorAge ? `, ${plan.creatorAge}` : ''}
                  </Text>
                  {plan.creatorVerified ? (
                    <Ionicons name="checkmark-circle" size={14} color="#EEDBD7" />
                  ) : null}
                </View>
                <Text style={styles.budgetText}>{plan.budgetLabel}</Text>
              </View>

              {/* Dual Clear Actions: View Date vs Send Interest */}
              <View style={styles.ctaRow}>
                <Pressable
                  onPress={() => onOpenPlan(plan)}
                  style={[styles.viewBtn, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}
                >
                  <Text style={styles.viewBtnText}>{isSaved ? 'View · Saved' : 'View Date'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => onSendInterest(plan)}
                  style={[styles.interestBtn, Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null]}
                >
                  <Ionicons name="heart" size={15} color="#242120" />
                  <Text style={styles.interestBtnText}>Send Interest</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Dock: Pass · Undo · Save */}
      <View style={styles.dock}>
        <Pressable onPress={() => flyOut('left')} style={styles.dockBtn} accessibilityLabel="Pass">
          <View style={[styles.circle, { backgroundColor: theme.surface, borderColor: theme.border }, shadows.card]}>
            <Ionicons name="close" size={24} color="#C95248" />
          </View>
          <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>Pass</Text>
        </Pressable>

        <Pressable
          onPress={onUndo}
          disabled={!canUndo}
          style={[styles.dockBtn, { opacity: canUndo ? 1 : 0.38 }]}
          accessibilityLabel="Undo"
        >
          <View style={[styles.circleSm, { backgroundColor: theme.surface, borderColor: theme.border }, shadows.card]}>
            <Ionicons name="arrow-undo" size={18} color="#9C6A6B" />
          </View>
          <Text style={[typography.captionStrong, { color: theme.textMuted }]}>Undo</Text>
        </Pressable>

        <Pressable onPress={() => flyOut('right')} style={styles.dockBtn} accessibilityLabel="Save Date plan">
          <View style={[styles.circle, { backgroundColor: '#EEDBD7', borderColor: '#D8A9A7' }, shadows.card]}>
            <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={22} color="#6E3336" />
          </View>
          <Text style={[typography.captionStrong, { color: theme.text }]}>Save</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm + 2, alignItems: 'center', width: '100%' },
  stage: { width: '100%', maxWidth: 440, position: 'relative' },
  slot: { position: 'absolute', left: 0, right: 0, top: 0 },
  card: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: '#2B1D20',
    borderWidth: 1,
    borderColor: 'rgba(216, 169, 167, 0.28)',
  },
  photoWrap: { flex: 1.08, position: 'relative' },
  photo: { width: '100%', height: '100%' },
  dimOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(28, 16, 19, 0.35)' },
  tapZones: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row', zIndex: 2 },
  topScrim: { position: 'absolute', left: 0, right: 0, top: 0, height: 68, backgroundColor: 'rgba(28, 16, 19, 0.36)' },
  topBadges: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', zIndex: 3 },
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
