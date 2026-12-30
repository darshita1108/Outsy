import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
  signInWithGoogle,
  signUpWithEmail,
} from '../../src/services/authService';
import { useAuthStore } from '../../src/store/authStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { emailSchema, passwordSchema, phoneSchema } from '../../src/lib/validation';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { useTheme } from '../../src/store/themeStore';
import { OutsyBrandLockup } from '../../src/components/BrandMark';
import {
  buildE164Phone,
  getDefaultCountry,
  PhoneInputField,
  type CountryOption,
} from '../../src/components/PhoneInputField';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

const WELCOME_HERO = require('../../assets/welcome-hero.jpg');

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useTheme();
  const updateProfileLocal = useOutseeStore((s) => s.updateProfileLocal);
  const { setSession, setProfile, setAdminRole } = useAuthStore();

  const completeAuthSession = async (session: any) => {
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

  const [method, setMethod] = useState<'email' | 'phone'>('email');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState<CountryOption>(() => getDefaultCountry());
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const providersQuery = useQuery({
    queryKey: ['auth-providers'],
    queryFn: fetchAuthProviderStatus,
    enabled: isSupabaseConfigured,
    staleTime: 60_000,
  });
  const phoneEnabled = providersQuery.data?.phone ?? false;

  const handleGoogleSignup = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!isSupabaseConfigured) {
      setError('Service configuration missing. Please try again.');
      return;
    }
    setLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res && 'completed' in res && res.completed) {
        await completeAuthSession((res as any).session);
      }
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setError(null);
    setSuccessMsg(null);

    if (method === 'phone') {
      const fullPhone = buildE164Phone(country.dialCode, phone);
      const pRes = phoneSchema.safeParse(fullPhone);
      if (!pRes.success) {
        setError(pRes.error.issues[0].message);
        return;
      }
      if (!isSupabaseConfigured) {
        setError('Service configuration missing. Please try again.');
        return;
      }
      setLoading(true);
      try {
        await sendPhoneOtp(pRes.data);
        router.push({ pathname: '/(auth)/otp', params: { phone: pRes.data } });
      } catch (e) {
        setError(normalizeError(e));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (fullName.trim().length < 2) {
      setError('Enter your name.');
      return;
    }
    const eRes = emailSchema.safeParse(email);
    if (!eRes.success) {
      setError(eRes.error.issues[0].message);
      return;
    }
    const pRes = passwordSchema.safeParse(password);
    if (!pRes.success) {
      setError(pRes.error.issues[0].message);
      return;
    }
    if (!isSupabaseConfigured) {
      setError('Service configuration missing. Please try again.');
      return;
    }

    setLoading(true);
    try {
      const data = await signUpWithEmail(eRes.data, password, fullName.trim());
      updateProfileLocal({ fullName: fullName.trim() });
      if (data.session) {
        await completeAuthSession(data.session);
      } else {
        setSuccessMsg(
          'Account created! Open the confirmation link sent to your email inbox, then sign in.'
        );
      }
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Image
        source={WELCOME_HERO}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
        resizeMode="cover"
      />
      <View style={styles.overlay} pointerEvents="none" />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.inner}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Pressable
                  onPress={() => router.replace('/(auth)/welcome')}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Welcome"
                  style={styles.backCircle}
                >
                  <Ionicons name="arrow-back" size={19} color="#FAF6F1" />
                </Pressable>
              </View>

              <View style={styles.brandBlock}>
                <OutsyBrandLockup size="lg" lightText />
                <Text style={styles.tagline}>
                  Discover amazing plans and the people behind them.
                </Text>
              </View>

              <ConfigBanner />

              <Card style={[styles.card, { backgroundColor: theme.glass, borderColor: theme.glassBorder }]}>
                <View style={{ gap: 4 }}>
                  <Text style={[typography.h1, { color: theme.text, textAlign: 'center' }]}>
                    Create your account
                  </Text>
                  <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                    Start discovering real-world plans and great people around you.
                  </Text>
                </View>

                {/* Primary 1-tap Gmail / Google signup (Bumble/Hinge style) */}
                <Button
                  title={
                    providersQuery.data?.google === false
                      ? 'Continue with Google (unavailable)'
                      : 'Continue with Google'
                  }
                  icon="logo-google"
                  variant="outline"
                  size="lg"
                  onPress={handleGoogleSignup}
                  disabled={loading || providersQuery.data?.google === false}
                />

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                  <Text style={[typography.micro, { color: theme.textMuted }]}>OR</Text>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                </View>

                {__DEV__ || process.env.EXPO_PUBLIC_PHONE_OTP_LIVE === 'true' ? (
                  <SegmentedControl<'email' | 'phone'>
                    value={method}
                    onChange={(v) => {
                      setMethod(v);
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    options={[
                      { key: 'email', label: 'Email' },
                      { key: 'phone', label: 'Phone OTP' },
                    ]}
                  />
                ) : null}

                <View style={{ gap: spacing.md }}>
                  {method === 'email' ? (
                    <>
                      <Input
                        label="Your name"
                        placeholder="Ananya Rao"
                        leftIcon="person-outline"
                        value={fullName}
                        onChangeText={setFullName}
                      />
                      <Input
                        label="Email address"
                        placeholder="you@example.com"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        leftIcon="mail-outline"
                        value={email}
                        onChangeText={setEmail}
                      />
                      <Input
                        label="Password"
                        placeholder="At least 8 characters"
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
                    </>
                  ) : (
                    <>
                      <PhoneInputField
                        label="Phone number"
                        country={country}
                        onSelectCountry={setCountry}
                        value={phone}
                        onChangeText={setPhone}
                        hint="We'll text you a 6-digit verification code."
                      />
                      {providersQuery.data && !phoneEnabled ? (
                        <View style={[styles.banner, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}>
                          <Ionicons name="information-circle-outline" size={16} color={theme.textMuted} />
                          <Text style={[typography.micro, { color: theme.textMuted, flex: 1 }]}>
                            Phone SMS OTP requires Twilio credentials in Supabase. Use Continue with Google or Email above for instant signup.
                          </Text>
                        </View>
                      ) : null}
                    </>
                  )}

                  {error ? (
                    <View style={[styles.banner, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}>
                      <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
                      <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
                    </View>
                  ) : null}
                  {successMsg ? (
                    <View style={[styles.banner, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
                      <Ionicons name="checkmark-circle-outline" size={16} color={theme.success} />
                      <Text style={[typography.caption, { color: theme.success, flex: 1 }]}>{successMsg}</Text>
                    </View>
                  ) : null}

                  <Button
                    title={method === 'phone' ? 'Send Verification Code' : 'Get Started'}
                    onPress={handleRegister}
                    loading={loading}
                    size="lg"
                  />
                </View>

                <View style={styles.footerRow}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    Already have an account?{' '}
                  </Text>
                  <Link href="/(auth)/login" style={[typography.captionStrong, { color: theme.text }]}>
                    Log In →
                  </Link>
                </View>

                <View style={styles.legalRow}>
                  <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
                    By continuing, you agree to our{' '}
                    <Link href="/terms" style={{ color: theme.text, textDecorationLine: 'underline' }}>
                      Terms
                    </Link>
                    {' '}and{' '}
                    <Link href="/privacy" style={{ color: theme.text, textDecorationLine: 'underline' }}>
                      Privacy Policy
                    </Link>
                    .
                  </Text>
                </View>
              </Card>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#242120' },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(26, 20, 24, 0.42)',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  inner: { width: '100%', maxWidth: 460, alignSelf: 'center', gap: spacing.md },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(36, 33, 32, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBlock: { alignItems: 'center', gap: 4, marginBottom: spacing.xs },
  tagline: {
    ...typography.caption,
    fontSize: 14,
    color: 'rgba(250, 246, 241, 0.92)',
    textAlign: 'center',
  },
  card: {
    gap: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    ...shadows.elevated,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'center' },
  legalRow: { alignItems: 'center', paddingTop: 2 },
});
