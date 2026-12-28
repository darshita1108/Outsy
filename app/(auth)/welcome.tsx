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
import { OutsyBrandLockup } from '../../src/components/BrandMark';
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
            <OutsyBrandLockup size="lg" lightText />
            <Text style={styles.desktopHeroTitle}>
              Never skip a plan{'\n'}for lack of company.
            </Text>
            <Text style={styles.desktopTagline}>
              Join rooftop dinners, concerts, coffee dates{'\n'}&amp; weekend escapes around you.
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
      <View style={styles.mobileBottomScrim} pointerEvents="none" />

      <SafeAreaView style={styles.mobileSafe}>
        <View style={styles.mobileHeader}>
          <OutsyBrandLockup size="lg" lightText />
          <View style={styles.eyebrowPill}>
            <Ionicons name="sparkles" size={11} color="#EEDBD7" />
            <Text style={styles.eyebrowPillText}>REAL PLANS · REAL PEOPLE</Text>
          </View>
        </View>

        <View style={styles.mobileFooter}>
          <View style={styles.heroCopyBlock}>
            <Text style={styles.heroHeadline}>
              Never skip a plan{'\n'}for lack of company.
            </Text>
            <Text style={styles.heroSubcopy}>
              Join rooftop dinners, live gigs, coffee dates &amp; weekend escapes around you — no group chat required.
            </Text>
            <View style={styles.useCaseRow}>
              <View style={styles.useCasePill}>
                <Ionicons name="wine-outline" size={13} color="#FAF6F1" />
                <Text style={styles.useCaseText}>Dinners &amp; Cafes</Text>
              </View>
              <View style={styles.useCasePill}>
                <Ionicons name="musical-notes-outline" size={13} color="#FAF6F1" />
                <Text style={styles.useCaseText}>Gigs &amp; Movies</Text>
              </View>
              <View style={styles.useCasePill}>
                <Ionicons name="heart-outline" size={13} color="#EEDBD7" />
                <Text style={styles.useCaseText}>1-to-1 Dates</Text>
              </View>
            </View>
          </View>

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
            <Text style={styles.loginLinkText}>Already have an account? Log In</Text>
          </Pressable>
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
    height: 220,
    backgroundColor: 'rgba(18, 14, 18, 0.42)',
  },
  mobileBottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 410,
    backgroundColor: 'rgba(18, 14, 18, 0.72)',
  },
  mobileSafe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
  },
  mobileHeader: {
    alignItems: 'center',
    gap: 10,
  },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(250, 246, 241, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(250, 246, 241, 0.22)',
  },
  eyebrowPillText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 10.5,
    letterSpacing: 1.1,
    color: '#FAF6F1',
  },
  mobileFooter: {
    gap: spacing.sm + 2,
    alignItems: 'center',
    width: '100%',
  },
  heroCopyBlock: {
    width: '100%',
    gap: 10,
    marginBottom: 6,
  },
  heroHeadline: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 33,
    lineHeight: 38,
    letterSpacing: -0.9,
    color: '#FAF6F1',
    textAlign: 'left',
  },
  heroSubcopy: {
    fontFamily: fontFamilies.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: 'rgba(250, 246, 241, 0.88)',
    textAlign: 'left',
  },
  useCaseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 2,
  },
  useCasePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: 'rgba(250, 246, 241, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(250, 246, 241, 0.2)',
  },
  useCaseText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 12,
    color: '#FAF6F1',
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
    fontSize: 16.5,
    color: '#242120',
  },
  loginLinkBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  loginLinkText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 14.5,
    color: '#FAF6F1',
  },
  desktopHeroTitle: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 40,
    lineHeight: 45,
    letterSpacing: -1,
    color: '#FAF6F1',
    marginTop: 8,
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
