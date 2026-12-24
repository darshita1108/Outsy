import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Input, Screen } from '../../src/components/ui';
import { requestPasswordReset } from '../../src/services/authService';
import { emailSchema } from '../../src/lib/validation';
import { normalizeError } from '../../src/lib/supabase';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    const res = emailSchema.safeParse(email);
    if (!res.success) {
      setError(res.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      await requestPasswordReset(res.data);
      setSent(true);
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll maxWidth={480} contentContainerStyle={styles.outer}>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: 4 }}>
          <Text style={[typography.h1, { color: theme.text }]}>Reset password</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Enter your account email and we&apos;ll send you a secure recovery link.
          </Text>
        </View>
        <View style={{ gap: spacing.md }}>
          <Input
            label="Email address"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            leftIcon="mail-outline"
            value={email}
            onChangeText={setEmail}
          />
          {error ? (
            <View style={[styles.banner, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}>
              <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
              <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{error}</Text>
            </View>
          ) : null}
          {sent ? (
            <View style={[styles.banner, { backgroundColor: theme.successSoft, borderColor: theme.success }]}>
              <Ionicons name="checkmark-circle-outline" size={16} color={theme.success} />
              <Text style={[typography.caption, { color: theme.success, flex: 1 }]}>
                Recovery link sent if an account exists for that email.
              </Text>
            </View>
          ) : null}
          <Button title="Send recovery link" onPress={handleSubmit} loading={loading} size="lg" />
          <Button title="Back to sign in" variant="ghost" onPress={() => router.back()} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxl },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
});
