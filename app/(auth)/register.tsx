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
import { Button, Card, ConfigBanner, Input } from '../../src/components/ui';
import { signUpWithEmail } from '../../src/services/authService';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { emailSchema, passwordSchema } from '../../src/lib/validation';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { useTheme } from '../../src/store/themeStore';
import { OutsyBrandLockup } from '../../src/components/BrandMark';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

const WELCOME_HERO = require('../../assets/welcome-hero.jpg');

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useTheme();
  const setDemoEnabled = useDemoStore((s) => s.setEnabled);
  const setPreviewGuestActive = useOutseeStore((s) => s.setPreviewGuestActive);
  const updateProfileLocal = useOutseeStore((s) => s.updateProfileLocal);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setError(null);
    setSuccessMsg(null);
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
      updateProfileLocal({ fullName: fullName.trim() });
      setDemoEnabled(true);
      setPreviewGuestActive(true);
      router.replace('/onboarding');
      return;
    }

    setLoading(true);
    try {
      const data = await signUpWithEmail(eRes.data, password, fullName.trim());
      updateProfileLocal({ fullName: fullName.trim() });
      if (data.session) {
        router.replace('/onboarding');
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

                <View style={{ gap: spacing.md }}>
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

                  <Button title="Get Started" onPress={handleRegister} loading={loading} size="lg" />
                  <Button
                    title="Mock Sign Up · Skip Auth (Testing)"
                    variant="secondary"
                    icon="flask-outline"
                    onPress={() => {
                      setDemoEnabled(true);
                      setPreviewGuestActive(true);
                      updateProfileLocal({ fullName: fullName.trim() || 'Demo Explorer' });
                      router.replace('/onboarding');
                    }}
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
  wordmark: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 44,
    lineHeight: 50,
    letterSpacing: -1.2,
    color: '#FAF6F1',
    textShadowColor: 'rgba(24, 18, 28, 0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  tagline: {
    ...typography.caption,
    fontSize: 14,
    color: 'rgba(250, 246, 241, 0.92)',
    textAlign: 'center',
  },
  card: {
    gap: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    ...shadows.elevated,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  footerRow: { flexDirection: 'row', justifyContent: 'center' },
});
