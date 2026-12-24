import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, ConfigBanner, Input, Screen } from '../../src/components/ui';
import { signUpWithEmail } from '../../src/services/authService';
import { emailSchema, passwordSchema } from '../../src/lib/validation';
import { normalizeError } from '../../src/lib/supabase';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const theme = useTheme();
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
      setError('Enter your full name.');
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

    setLoading(true);
    try {
      const data = await signUpWithEmail(eRes.data, password, fullName);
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
    <Screen scroll maxWidth={480} contentContainerStyle={styles.outer}>
      <ConfigBanner />
      <Card style={{ gap: spacing.lg }}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <View style={[styles.logoMark, { backgroundColor: theme.primary }]}>
            <Ionicons name="compass" size={24} color={theme.primaryText} />
          </View>
          <Text style={[typography.h1, { color: theme.text }]}>Create your account</Text>
          <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
            Make plans, meet verified people with shared interests, and split expenses effortlessly.
          </Text>
        </View>

        <View style={{ gap: spacing.md }}>
          <Input
            label="Full name"
            placeholder="Aarav Mehta"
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

          <Button title="Create account" onPress={handleRegister} loading={loading} size="lg" />
        </View>

        <View style={styles.footerRow}>
          <Text style={[typography.caption, { color: theme.textMuted }]}>Already have an account? </Text>
          <Link href="/(auth)/login" style={[typography.captionStrong, { color: theme.text }]}>
            Sign in →
          </Link>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxl },
  logoMark: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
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
