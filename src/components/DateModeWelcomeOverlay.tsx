import React, { useEffect, useRef } from 'react';
import { Animated, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OUTSY_HERO_IMAGES } from '../data/demoData';
import { resolveImageSource } from '../lib/imageSource';
import { fontFamilies, radius, spacing, typography } from '../theme/tokens';

/**
 * Brief, skippable editorial transition interstitial shown when switching
 * explicitly from Social → Date mode to establish an intentional romantic mood shift.
 */
export function DateModeWelcomeOverlay({
  visible,
  onDone,
}: {
  visible: boolean;
  onDone: () => void;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1.04)).current;

  useEffect(() => {
    if (!visible) return;
    opacity.setValue(0);
    scale.setValue(1.04);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 1500, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => {
      onDone();
    }, 1850);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onDone}>
      <Pressable style={styles.root} onPress={onDone} accessibilityLabel="Enter Date mode">
        <Animated.View style={[styles.bgWrap, { transform: [{ scale }] }]}>
          <Image
            source={resolveImageSource(OUTSY_HERO_IMAGES.dateMode)}
            style={styles.bgImg}
            resizeMode="cover"
          />
        </Animated.View>
        <View style={styles.scrim} />

        <Animated.View style={[styles.content, { opacity }]}>
          <View style={styles.badge}>
            <Ionicons name="heart" size={14} color="#EEDBD7" />
            <Text style={styles.badgeText}>OUTSY DATE · 18+</Text>
          </View>
          <Text style={styles.title}>Welcome to{'\n'}Date mode.</Text>
          <Text style={styles.subtitle}>
            Good dates start with great plans.{'\n'}Meet someone through an experience.
          </Text>
          <Text style={styles.tapHint}>Tap anywhere to continue</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1E1517', justifyContent: 'center', alignItems: 'center' },
  bgWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  bgImg: { width: '100%', height: '100%' },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(28, 16, 19, 0.56)',
  },
  content: {
    paddingHorizontal: spacing.xxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(238, 219, 215, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(238, 219, 215, 0.36)',
  },
  badgeText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: '#FAF6F1',
  },
  title: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -0.9,
    color: '#FAF6F1',
    textAlign: 'center',
  },
  subtitle: {
    ...typography.body,
    fontSize: 16,
    lineHeight: 24,
    color: 'rgba(250, 246, 241, 0.9)',
    textAlign: 'center',
  },
  tapHint: {
    marginTop: spacing.xl,
    fontFamily: fontFamilies.bodyMed,
    fontSize: 12.5,
    color: 'rgba(238, 219, 215, 0.78)',
  },
});
