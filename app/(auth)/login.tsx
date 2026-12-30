import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  ConfigBanner,
  Input,
  SegmentedControl,
} from '../../src/components/ui';
import {
  fetchAuthProviderStatus,
  fetchMyProfileAndRole,
  sendPhoneOtp,
  signInWithEmail,
  signInWithGoogle,
} from '../../src/services/authService';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { emailSchema, phoneSchema } from '../../src/lib/validation';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { OutsyBrandLockup } from '../../src/components/BrandMark';
import {
  buildE164Phone,
  getDefaultCountry,
  PhoneInputField,
  type CountryOption,
} from '../../src/components/PhoneInputField';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

const WELCOME_HERO = require('../../assets/welcome-hero.jpg');

const LOOP_ITEMS = [
  { num: '01', title: 'Discover curated plans', desc: 'Dinners, cafes, concerts, movies & weekend trips in one calm feed.' },
  { num: '02', title: 'Swipe to save interest', desc: 'Heart what looks fun — never accidentally send a join request.' },
  { num: '03', title: 'Request when ready', desc: 'Read full details, message the host, and join with intention.' },
  { num: '04', title: 'Social or Date mode', desc: 'One account, two experiences — switch anytime without losing data.' },
];

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 880;
  const setDemoEnabled = useDemoStore((s) => s.setEnabled);
  const setPreviewGuestActive = useOutseeStore((s) => s.setPreviewGuestActive);
  const updateProfileLocal = useOutseeStore((s) => s.updateProfileLocal);
  const onboardingCompleted = useOutseeStore((s) => s.onboardingCompleted);

  const [mode, setMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [country, setCountry] = useState<CountryOption>(() => getDefaultCountry());
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Smooth entrance, ambient hero motion, mode switch, and error shake animations
  const heroScale = useRef(new Animated.Value(1)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandY = useRef(new Animated.Value(16)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardY = useRef(new Animated.Value(28)).current;
  const cardScale = useRef(new Animated.Value(0.97)).current;
  const modeAnim = useRef(new Animated.Value(1)).current;
  const errorShake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(brandOpacity, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(brandY, {
        toValue: 0,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(110),
        Animated.parallel([
          Animated.timing(cardOpacity, {
            toValue: 1,
            duration: 440,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(cardY, {
            toValue: 0,
            damping: 18,
            stiffness: 150,
            useNativeDriver: true,
          }),
          Animated.spring(cardScale, {
            toValue: 1,
            damping: 18,
            stiffness: 160,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();

    const kenBurns = Animated.loop(
      Animated.sequence([
        Animated.timing(heroScale, {
          toValue: 1.07,
          duration: 11000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(heroScale, {
          toValue: 1,
          duration: 11000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    kenBurns.start();
    return () => kenBurns.stop();
  }, [brandOpacity, brandY, cardOpacity, cardScale, cardY, heroScale]);

  useEffect(() => {
    if (!error) return;
    errorShake.setValue(0);
    Animated.sequence([
      Animated.timing(errorShake, { toValue: -7, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 7, duration: 55, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: -5, duration: 50, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 5, duration: 50, useNativeDriver: true }),
      Animated.timing(errorShake, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }, [error, errorShake]);

  const handleModeChange = (nextMode: 'email' | 'phone') => {
    setMode(nextMode);
    setError(null);
    setSuccessMsg(null);
    modeAnim.setValue(0);
    Animated.timing(modeAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const providersQuery = useQuery({
    queryKey: ['auth-providers'],
    queryFn: fetchAuthProviderStatus,
    enabled: isSupabaseConfigured,
    staleTime: 60_000,
  });
  const phoneEnabled = providersQuery.data?.phone ?? false;

  const { setSession, setProfile, setAdminRole } = useAuthStore();

  const completeLoginSession = async (session: any) => {
    if (!session?.user?.id) {
      router.replace('/');
      return;
    }
    setSession(session);
    try {
      const { profile, adminRole } = await fetchMyProfileAndRole(session.user.id);
      setProfile(profile);
      setAdminRole(adminRole);
      if (profile && !profile.onboarding_completed) {
        router.replace('/onboarding');
      } else {
        router.replace('/(tabs)/explore');
      }
    } catch {
      router.replace('/(tabs)/explore');
    }
  };

  const handleEmailLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setError(parsedEmail.error.issues[0].message);
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Service configuration missing. Please check your connection and try again.');
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithEmail(parsedEmail.data, password);
      await completeLoginSession(res?.session);
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    const fullPhone = buildE164Phone(country.dialCode, phone);
    const parsed = phoneSchema.safeParse(fullPhone);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Backend credentials are not configured in .env yet.');
      return;
    }
    setLoading(true);
    try {
      await sendPhoneOtp(parsed.data);
      router.push({ pathname: '/(auth)/otp', params: { phone: parsed.data } });
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!isSupabaseConfigured) {
      setError('Service configuration missing. Please check your connection and try again.');
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res && 'completed' in res && res.completed) {
        await completeLoginSession((res as any).session);
      }
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const formCard = (
    <Animated.View
      style={[
        isWide && { flex: 1, maxWidth: 440 },
        {
          opacity: cardOpacity,
          transform: [{ translateY: cardY }, { scale: cardScale }],
        },
      ]}
    >
      <Card style={[styles.authCard, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.h1, { color: theme.text }]}>Welcome back</Text>
        <Text style={[typography.body, { color: theme.textMuted }]}>
          Sign in to pick up where you left off.
        </Text>
      </View>

      <Button
        title={
          providersQuery.data?.google === false
            ? 'Google Sign-In (not enabled yet)'
            : 'Continue with Google'
        }
        icon="logo-google"
        variant="outline"
        size="lg"
        onPress={handleGoogle}
        disabled={loading || providersQuery.data?.google === false}
      />

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
        <Text style={[typography.micro, { color: theme.textMuted }]}>OR</Text>
        <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
      </View>

      {__DEV__ || process.env.EXPO_PUBLIC_PHONE_OTP_LIVE === 'true' ? (
        <SegmentedControl<'email' | 'phone'>
          options={[
            { key: 'email', label: 'Email' },
            { key: 'phone', label: 'Phone' },
          ]}
          value={mode}
          onChange={handleModeChange}
        />
      ) : null}

      {mode === 'email' ? (
        <Animated.View
          style={[
            styles.form,
            {
              opacity: modeAnim,
              transform: [
                {
                  translateY: modeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [8, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Input
            label="Email address"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            leftIcon="mail-outline"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            label="Password"
            placeholder="Enter your password"
            secureTextEntry={!showPassword}
            leftIcon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            rightAction={
              <Pressable onPress={() => setShowPassword((s) => !s)} hitSlop={8}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={theme.textMuted}
                />
              </Pressable>
            }
          />
          <Link
            href="/(auth)/forgot-password"
            style={[typography.captionStrong, { color: theme.textSecondary, alignSelf: 'flex-end' }]}
          >
            Forgot password?
          </Link>
          {error ? (
            <Animated.View
              style={[
                styles.banner,
                { backgroundColor: theme.errorSoft, borderColor: theme.error },
                { transform: [{ translateX: errorShake }] },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
              <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
            </Animated.View>
          ) : null}
          <Button title="Log in" onPress={handleEmailLogin} loading={loading} size="lg" />
        </Animated.View>
      ) : null}

      {mode === 'phone' ? (
        <Animated.View
          style={[
            styles.form,
            {
              opacity: modeAnim,
              transform: [
                {
                  translateY: modeAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [8, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {!phoneEnabled ? (
            <View style={[styles.banner, { backgroundColor: theme.infoSoft, borderColor: theme.border }]}>
              <Ionicons name="information-circle-outline" size={16} color={theme.info} />
              <Text style={[typography.caption, { color: theme.info, flex: 1 }]}>
                Live SMS OTP requires Twilio Verify on the server, or sign in with Email / Google above.
              </Text>
            </View>
          ) : null}
          <PhoneInputField
            label="Phone number"
            country={country}
            onSelectCountry={setCountry}
            value={phone}
            onChangeText={setPhone}
            hint="We'll text you a 6-digit verification code."
          />
          {error ? (
            <Animated.View
              style={[
                styles.banner,
                { backgroundColor: theme.errorSoft, borderColor: theme.error },
                { transform: [{ translateX: errorShake }] },
              ]}
            >
              <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
              <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
            </Animated.View>
          ) : null}
          <Button title="Send SMS OTP" onPress={handlePhoneLogin} loading={loading} size="lg" />
        </Animated.View>
      ) : null}

      <View style={styles.footerRow}>
        <Text style={[typography.caption, { color: theme.textMuted }]}>New to OUTSY? </Text>
        <Link href="/(auth)/register" style={[typography.captionStrong, { color: theme.text }]}>
          Get Started →
        </Link>
      </View>
      </Card>
    </Animated.View>
  );

  // Mobile: full-bleed rooftop background image with wordmark over twilight sky & floating ivory form card
  if (!isWide) {
    return (
      <View style={styles.mobileBgRoot}>
        <Animated.Image
          source={WELCOME_HERO}
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
            { transform: [{ scale: heroScale }] },
          ]}
          resizeMode="cover"
        />
        <View style={styles.mobileOverlay} pointerEvents="none" />
        <SafeAreaView style={{ flex: 1 }}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.mobileScroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.mobileTopBar}>
                <Pressable
                  onPress={() => router.replace('/(auth)/welcome')}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Welcome"
                  style={styles.backCircle}
                >
                  <Ionicons name="arrow-back" size={19} color="#FAF6F1" />
                </Pressable>
              </View>

              <Animated.View
                style={[
                  styles.mobileBrand,
                  { opacity: brandOpacity, transform: [{ translateY: brandY }] },
                ]}
              >
                <OutsyBrandLockup size="lg" lightText />
                <Text style={styles.mobileTagline}>
                  Discover amazing plans and the people behind them.
                </Text>
              </Animated.View>

              <ConfigBanner />
              {formCard}
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={[styles.desktopRoot, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.desktopScroll} showsVerticalScrollIndicator={false}>
        <ConfigBanner />
        <View style={styles.layoutWide}>
          <View style={styles.heroPanel}>
            <Animated.Image
          source={WELCOME_HERO}
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
            { transform: [{ scale: heroScale }] },
          ]}
          resizeMode="cover"
        />
            <View style={styles.heroScrim} />
            <View style={styles.heroInner}>
              <OutsyBrandLockup size="lg" lightText />

              <View style={{ gap: spacing.sm }}>
                <Text style={styles.heroHeadline}>
                  Discover plans.{'\n'}Meet people.{'\n'}Make it happen.
                </Text>
                <Text style={styles.heroCopy}>
                  Good plans are even better together. Find welcoming social experiences happening around you.
                </Text>
              </View>

              <View style={styles.loopList}>
                {LOOP_ITEMS.map((item) => (
                  <View key={item.num} style={styles.loopRow}>
                    <Text style={styles.loopNum}>{item.num}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.loopTitle}>{item.title}</Text>
                      <Text style={styles.loopDesc}>{item.desc}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
          {formCard}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  mobileBgRoot: { flex: 1, backgroundColor: '#242120' },
  mobileOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(26, 20, 24, 0.42)',
  },
  mobileScroll: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  mobileTopBar: {
    paddingTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(36, 33, 32, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileBrand: { alignItems: 'center', gap: 4, marginVertical: spacing.sm },
  mobileWordmark: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1.2,
    color: '#FAF6F1',
    textShadowColor: 'rgba(24, 18, 28, 0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  mobileTagline: {
    ...typography.caption,
    fontSize: 14,
    color: 'rgba(250, 246, 241, 0.92)',
    textAlign: 'center',
  },
  desktopRoot: { flex: 1 },
  desktopScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.md,
  },
  layoutWide: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.xxl },
  heroPanel: {
    flex: 1.15,
    backgroundColor: '#242120',
    borderRadius: radius.xl,
    overflow: 'hidden',
    position: 'relative',
  },
  heroScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(26, 20, 24, 0.52)',
  },
  heroInner: {
    flex: 1,
    padding: spacing.xxxl,
    justifyContent: 'space-between',
    gap: spacing.xxl,
  },
  heroWordmark: {
    fontFamily: fontFamilies.serifBold,
    color: '#FAF6F1',
    fontSize: 44,
    letterSpacing: -1.1,
  },
  heroHeadline: {
    fontFamily: fontFamilies.serifBold,
    color: '#FAF6F1',
    fontSize: 38,
    letterSpacing: -0.9,
    lineHeight: 44,
  },
  heroCopy: { color: 'rgba(250,246,241,0.88)', fontSize: 15, lineHeight: 23, maxWidth: 420 },
  loopList: { gap: spacing.md },
  loopRow: {
    flexDirection: 'row',
    gap: 14,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(250,246,241,0.2)',
  },
  loopNum: { color: '#E7795D', fontSize: 12, fontWeight: '700', marginTop: 2 },
  loopTitle: { color: '#FAF6F1', fontSize: 15, fontWeight: '600' },
  loopDesc: { color: 'rgba(250,246,241,0.8)', fontSize: 13, marginTop: 2 },
  authCard: {
    gap: spacing.md,
    justifyContent: 'center',
    borderRadius: radius.xl,
    borderWidth: 1,
    ...shadows.elevated,
  },
  mockLoginBox: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  form: { gap: spacing.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dividerLine: { flex: 1, height: 1 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 4 },
});
