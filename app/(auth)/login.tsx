import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Card,
  ConfigBanner,
  Input,
  Screen,
  SegmentedControl,
} from '../../src/components/ui';
import {
  fetchAuthProviderStatus,
  sendEmailMagicLink,
  sendPhoneOtp,
  signInWithEmail,
  signInWithGoogle,
} from '../../src/services/authService';
import { emailSchema, phoneSchema } from '../../src/lib/validation';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

const LOOP_ITEMS = [
  { num: '01', title: 'Explore your city', desc: 'User-created plans, activities & local events in one feed.' },
  { num: '02', title: 'Create a plan in seconds', desc: 'Going together or hosting — no bloated forms.' },
  { num: '03', title: 'Choose your people', desc: 'Accept requests, chat in real time & coordinate effortlessly.' },
  { num: '04', title: 'Social or Date mode', desc: 'Switch between friendships & 18+ dating with separate privacy.' },
];

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 880;

  // Default to Email so sign-in works immediately on every Supabase project!
  const [mode, setMode] = useState<'email' | 'magic' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState('');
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
    setLoading(true);
    try {
      await signInWithEmail(parsedEmail.data, password);
      router.replace('/');
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLink = async () => {
    setError(null);
    setSuccessMsg(null);
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) {
      setError(parsedEmail.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      await sendEmailMagicLink(parsedEmail.data);
      setSuccessMsg('Sign-in link sent! Check your email inbox to log in with one tap.');
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    const parsed = phoneSchema.safeParse(phone);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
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
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll maxWidth={isWide ? 1040 : 480} contentContainerStyle={styles.outer}>
      <ConfigBanner />

      <View style={[styles.layout, isWide && styles.layoutWide]}>
        {/* Editorial Left Showcase Panel (visible on wide desktop web) */}
        {isWide ? (
          <View style={styles.heroPanel}>
            <View style={styles.heroBrandRow}>
              <View style={[styles.logoMark, { backgroundColor: '#FF6B5E' }]}>
                <Ionicons name="compass" size={24} color="#FFFFFF" />
              </View>
              <Text style={styles.heroLogoText}>OUTSY</Text>
            </View>

            <View style={{ gap: spacing.md }}>
              <Text style={styles.heroHeadline}>
                Your city.{'\n'}Your people.{'\n'}Your experiences.
              </Text>
              <Text style={styles.heroCopy}>
                Find something interesting to do. Find people who want to do it with you. Make it happen.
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
        ) : (
          <View style={styles.mobileBrand}>
            <View style={[styles.logoMark, { backgroundColor: theme.primary }]}>
              <Ionicons name="compass" size={26} color={theme.primaryText} />
            </View>
            <Text style={[typography.hero, { color: theme.text }]}>OUTSY</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Make plans. Find your people.
            </Text>
          </View>
        )}

        {/* Right Sign-In Card */}
        <Card style={[styles.authCard, isWide && { flex: 1, maxWidth: 440 }]}>
          <View style={{ gap: 4 }}>
            <Text style={[typography.h1, { color: theme.text }]}>Your next favourite memory starts here.</Text>
            <Text style={[typography.body, { color: theme.textMuted }]}>
              Find people who are up for the same things as you.
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Button
              title={providersQuery.data?.google === false ? 'Google Sign-In (not enabled yet)' : 'Continue with Google'}
              icon="logo-google"
              size="lg"
              onPress={handleGoogle}
              disabled={loading || providersQuery.data?.google === false}
            />
            {providersQuery.data?.google === false ? (
              <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
                Enable Google in Supabase Dashboard → Auth → Providers, or use Email below.
              </Text>
            ) : null}
          </View>

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
            <Text style={[typography.micro, { color: theme.textMuted }]}>OR</Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
          </View>

          <SegmentedControl
            options={[
              { key: 'email', label: 'Email' },
              { key: 'magic', label: 'Magic link' },
              { key: 'phone', label: 'Phone' },
            ]}
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
              setSuccessMsg(null);
            }}
          />

          {mode === 'email' ? (
            <View style={styles.form}>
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
                <View style={[styles.banner, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
                  <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
                </View>
              ) : null}
              <Button title="Sign in" onPress={handleEmailLogin} loading={loading} size="lg" />
            </View>
          ) : null}

          {mode === 'magic' ? (
            <View style={styles.form}>
              <Input
                label="Email address"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                leftIcon="mail-outline"
                value={email}
                onChangeText={setEmail}
                hint="We'll email you a one-tap sign-in link (no password needed)."
              />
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
              <Button title="Send magic link" onPress={handleMagicLink} loading={loading} size="lg" />
            </View>
          ) : null}

          {mode === 'phone' ? (
            <View style={styles.form}>
              {!phoneEnabled ? (
                <View style={[styles.banner, { backgroundColor: theme.infoSoft, borderColor: theme.border }]}>
                  <Ionicons name="information-circle-outline" size={16} color={theme.info} />
                  <Text style={[typography.caption, { color: theme.info, flex: 1 }]}>
                    Phone SMS is not enabled on this Supabase project yet. Enable Twilio/MSG91 in Supabase
                    Auth → Providers → Phone, or switch to Email above.
                  </Text>
                </View>
              ) : null}
              <Input
                label="Phone number"
                placeholder="+919876543210"
                keyboardType="phone-pad"
                leftIcon="call-outline"
                value={phone}
                onChangeText={setPhone}
              />
              {error ? (
                <View style={[styles.banner, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}>
                  <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
                  <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
                </View>
              ) : null}
              <Button title="Send SMS OTP" onPress={handlePhoneLogin} loading={loading} size="lg" />
            </View>
          ) : null}

          <Button
            title="Explore public plans first"
            variant="ghost"
            onPress={() => router.push('/(tabs)/explore')}
          />

          <View style={styles.footerRow}>
            <Text style={[typography.caption, { color: theme.textMuted }]}>New to OUTSY? </Text>
            <Link
              href="/(auth)/register"
              style={[typography.captionStrong, { color: theme.text }]}
            >
              Create an account →
            </Link>
          </View>
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  layout: { gap: spacing.xl },
  layoutWide: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.xxl },
  heroPanel: {
    flex: 1.15,
    backgroundColor: '#17132C',
    borderRadius: radius.xl,
    padding: spacing.xxxl,
    justifyContent: 'space-between',
    gap: spacing.xxl,
  },
  heroBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logoMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogoText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: -0.6 },
  heroHeadline: {
    color: '#FFFFFF',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1.3,
    lineHeight: 45,
  },
  heroCopy: { color: '#B4B7BD', fontSize: 15, lineHeight: 23, maxWidth: 420 },
  loopList: { gap: spacing.md },
  loopRow: {
    flexDirection: 'row',
    gap: 14,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  loopNum: { color: '#D7F36A', fontSize: 12, fontWeight: '800', marginTop: 2 },
  loopTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  loopDesc: { color: '#9EA2AA', fontSize: 13, marginTop: 2 },
  mobileBrand: { alignItems: 'center', gap: 4, marginBottom: spacing.xs },
  authCard: { gap: spacing.md, justifyContent: 'center' },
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
