import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useDemoStore } from '../../src/store/demoStore';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { ALLOW_TESTING_SHORTCUTS } from '../../src/lib/env';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

const WELCOME_HERO = require('../../assets/welcome-hero.jpg');

const WHY_ITEMS = [
  { icon: 'compass-outline' as const, title: 'Discover curated plans near you' },
  { icon: 'heart-outline' as const, title: 'Save your interest for later' },
  { icon: 'people-outline' as const, title: 'Join plans with ease' },
  { icon: 'sparkles-outline' as const, title: 'Meet amazing people' },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const isWide = width >= 900;
  const setPreviewGuestActive = useOutseeStore((s) => s.setPreviewGuestActive);
  const updateProfileLocal = useOutseeStore((s) => s.updateProfileLocal);
  const onboardingCompleted = useOutseeStore((s) => s.onboardingCompleted);
  const setDemoEnabled = useDemoStore((s) => s.setEnabled);

  const handleGetStarted = () => {
    if (isSupabaseConfigured) {
      router.push('/(auth)/register');
    } else {
      setDemoEnabled(true);
      setPreviewGuestActive(true);
      router.push('/onboarding');
    }
  };

  const handleLogIn = () => {
    router.push('/(auth)/login');
  };

  const handleMockEnter = () => {
    setDemoEnabled(true);
    setPreviewGuestActive(true);
    updateProfileLocal({ fullName: 'Demo Explorer' });
    router.replace(onboardingCompleted ? '/(tabs)/explore' : '/onboarding');
  };

  if (isWide) {
    return (
      <View style={styles.desktopRoot}>
        {/* Left Full-Bleed Rooftop Twilight Hero */}
        <View style={styles.desktopPhotoPane}>
          <Image
            source={WELCOME_HERO}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
            resizeMode="cover"
          />
          <View style={styles.desktopScrim} />

          <View style={styles.desktopTopCopy}>
            <Text style={styles.wordmarkLarge}>outsy</Text>
            <Text style={styles.desktopTagline}>
              Discover amazing plans{'\n'}and the people behind them.
            </Text>
          </View>
        </View>

        {/* Right Warm Ivory Info & Actions Pane */}
        <View style={styles.desktopInfoPane}>
          <View style={styles.desktopInfoInner}>
            <Text style={styles.editorialEyebrow}>GOOD PLANS · GREAT COMPANY</Text>
            <Text style={styles.whyHeading}>Why OUTSY?</Text>
            <Text style={styles.whySub}>
              Because the best plans are even better together — without needing a group ready beforehand.
            </Text>

            <View style={styles.whyGrid}>
              {WHY_ITEMS.map((item) => (
                <View key={item.title} style={styles.whyCard}>
                  <Ionicons name={item.icon} size={22} color="#242120" />
                  <Text style={styles.whyCardText}>{item.title}</Text>
                </View>
              ))}
            </View>

            <View style={styles.desktopActions}>
              <Pressable
                onPress={handleGetStarted}
                accessibilityRole="button"
                accessibilityLabel="Get Started"
                style={({ pressed }) => [
                  styles.primaryBtnDark,
                  { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
                <Text style={styles.primaryBtnDarkText}>Get Started</Text>
              </Pressable>

              <Pressable
                onPress={handleLogIn}
                accessibilityRole="button"
                accessibilityLabel="Log In"
                style={({ pressed }) => [
                  styles.secondaryBtnLight,
                  { opacity: pressed ? 0.85 : 1 },
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                ]}
              >
                <Text style={styles.secondaryBtnLightText}>Log In</Text>
              </Pressable>

              {ALLOW_TESTING_SHORTCUTS ? (
              <Pressable
                onPress={handleMockEnter}
                accessibilityRole="button"
                accessibilityLabel="Mock Login for testing"
                style={{ alignSelf: 'center', paddingVertical: 6 }}
              >
                <Text style={styles.mockLinkText}>Mock Login · Skip Auth (Testing)</Text>
              </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.mobileRoot, { minHeight: height }]}>
      <Image
        source={WELCOME_HERO}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
        resizeMode="cover"
      />
      <View style={styles.mobileScrim} pointerEvents="none" />

      <SafeAreaView style={styles.mobileSafe}>
        <View style={styles.mobileHeader}>
          <Text style={styles.wordmark}>outsy</Text>
          <Text style={styles.mobileTagline}>
            Discover amazing plans{'\n'}and the people behind them.
          </Text>
        </View>

        <View style={styles.mobileFooter}>
          <Pressable
            onPress={handleGetStarted}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            style={({ pressed }) => [
              styles.ivoryCta,
              { opacity: pressed ? 0.92 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
            ]}
          >
            <Text style={styles.ivoryCtaText}>Get Started</Text>
          </Pressable>

          <Pressable
            onPress={handleLogIn}
            accessibilityRole="button"
            accessibilityLabel="Log In"
            style={({ pressed }) => [styles.loginLinkBtn, { opacity: pressed ? 0.72 : 1 }]}
          >
            <Text style={styles.loginLinkText}>Log In</Text>
          </Pressable>

          {ALLOW_TESTING_SHORTCUTS ? (
          <Pressable
            onPress={handleMockEnter}
            accessibilityRole="button"
            accessibilityLabel="Mock Login for testing"
            style={{ paddingVertical: 4 }}
          >
            <Text style={styles.mockMobileText}>Mock Login (Skip Auth for Testing)</Text>
          </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  mobileRoot: { flex: 1, backgroundColor: '#242120', position: 'relative' },
  mobileScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(22, 18, 22, 0.28)',
  },
  mobileSafe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxxl + 16,
    paddingBottom: spacing.xxl,
  },
  mobileHeader: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  wordmark: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 50,
    lineHeight: 56,
    letterSpacing: -1.4,
    color: '#FAF6F1',
    textShadowColor: 'rgba(24, 18, 28, 0.28)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  mobileTagline: {
    ...typography.bodyMedium,
    fontSize: 16,
    lineHeight: 23,
    color: 'rgba(250, 246, 241, 0.94)',
    textAlign: 'center',
    textShadowColor: 'rgba(24, 18, 28, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  mobileFooter: {
    gap: spacing.xs + 2,
    alignItems: 'center',
  },
  ivoryCta: {
    width: '100%',
    height: 54,
    borderRadius: radius.full,
    backgroundColor: '#FAF6F1',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.elevated,
  },
  ivoryCtaText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 16,
    color: '#242120',
  },
  loginLinkBtn: {
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  loginLinkText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 15.5,
    color: '#FAF6F1',
    textDecorationLine: 'underline',
  },
  mockMobileText: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 12.5,
    color: 'rgba(250, 246, 241, 0.78)',
  },
  desktopRoot: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#FAF6F1',
  },
  desktopPhotoPane: {
    flex: 1.1,
    position: 'relative',
    justifyContent: 'flex-start',
    padding: spacing.xxxl + 18,
  },
  desktopScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(24, 20, 26, 0.22)',
  },
  desktopTopCopy: {
    zIndex: 2,
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  wordmarkLarge: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 64,
    lineHeight: 70,
    letterSpacing: -1.8,
    color: '#FAF6F1',
    textShadowColor: 'rgba(24, 18, 28, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 12,
  },
  desktopTagline: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 20,
    lineHeight: 28,
    color: 'rgba(250, 246, 241, 0.94)',
  },
  desktopInfoPane: {
    flex: 1,
    backgroundColor: '#FAF6F1',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxxl + 12,
  },
  desktopInfoInner: {
    width: '100%',
    maxWidth: 460,
    gap: spacing.lg,
  },
  editorialEyebrow: {
    ...typography.micro,
    color: '#E7795D',
    letterSpacing: 1.4,
  },
  whyHeading: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 38,
    lineHeight: 44,
    color: '#242120',
    letterSpacing: -0.8,
  },
  whySub: {
    ...typography.body,
    color: '#817A76',
    fontSize: 15.5,
    lineHeight: 23,
  },
  whyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  whyCard: {
    width: '47.5%',
    backgroundColor: '#F3EAE2',
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  whyCardText: {
    ...typography.captionStrong,
    color: '#242120',
    lineHeight: 19,
  },
  desktopActions: {
    gap: spacing.sm + 2,
    marginTop: spacing.md,
  },
  primaryBtnDark: {
    width: '100%',
    height: 54,
    borderRadius: radius.full,
    backgroundColor: '#242120',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  primaryBtnDarkText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 15.5,
    color: '#FAF6F1',
  },
  secondaryBtnLight: {
    width: '100%',
    height: 50,
    borderRadius: radius.full,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#D9CCC0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnLightText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 15,
    color: '#242120',
  },
  mockLinkText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 13,
    color: '#2E6A47',
    textDecorationLine: 'underline',
  },
});
