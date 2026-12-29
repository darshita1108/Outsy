import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Input, Screen } from '../../src/components/ui';
import { normalizeError } from '../../src/lib/supabase';
import { updatePasswordWithFirewall } from '../../src/services/authService';
import { passwordSchema } from '../../src/lib/validation';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const theme = useTheme();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleUpdate = async () => {
    setError(null);
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await updatePasswordWithFirewall(password);
      setDone(true);
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll maxWidth={480} contentContainerStyle={styles.outer}>
      <Card style={{ gap: spacing.lg }}>
        <View style={{ gap: 4 }}>
          <Text style={[typography.h1, { color: theme.text }]}>Set a new password</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Choose a strong password (at least 8 characters) for your OUTSY account.
          </Text>
        </View>
        {done ? (
          <View style={{ gap: spacing.md }}>
            <Text style={[typography.bodyStrong, { color: theme.success }]}>
              Your password has been updated.
            </Text>
            <Button title="Continue to OUTSY" onPress={() => router.replace('/(tabs)/explore')} />
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Input
              label="New password"
              placeholder="At least 8 characters"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
            <Input
              label="Confirm password"
              placeholder="Re-enter password"
              secureTextEntry
              value={confirm}
              onChangeText={setConfirm}
            />
            {error ? <Text style={[typography.captionStrong, { color: theme.error }]}>{error}</Text> : null}
            <Button title="Update password" onPress={handleUpdate} loading={saving} size="lg" />
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.xxl },
});
