import { themedStyles } from '../../src/theme/themedStyles';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Input, Screen } from '../../src/components/ui';
import { sendPhoneOtp, verifyPhoneOtp } from '../../src/services/authService';
import { otpSchema } from '../../src/lib/validation';
import { normalizeError } from '../../src/lib/supabase';
import { colors, spacing, typography } from '../../src/theme/tokens';

export default function OtpScreen() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    setError(null);
    const parsed = otpSchema.safeParse(code);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!phone) {
      setError('Missing phone number. Go back and request a new code.');
      return;
    }
    setLoading(true);
    try {
      await verifyPhoneOtp(phone, parsed.data);
      router.replace('/');
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!phone) return;
    setError(null);
    setInfo(null);
    try {
      await sendPhoneOtp(phone);
      setInfo('A new verification code was sent.');
    } catch (e) {
      setError(normalizeError(e));
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Text style={styles.title}>Verify your phone</Text>
      <Text style={styles.subtitle}>
        Enter the 6-digit verification code sent to {phone || 'your phone number'}.
      </Text>
      <View style={styles.form}>
        <Input
          label="6-digit OTP"
          placeholder="123456"
          keyboardType="number-pad"
          maxLength={6}
          value={code}
          onChangeText={setCode}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {info ? <Text style={styles.info}>{info}</Text> : null}
        <Button title="Verify & Continue" onPress={handleVerify} loading={loading} size="lg" />
        <Button title="Resend code" variant="ghost" onPress={handleResend} />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { paddingTop: spacing.xxxl, gap: spacing.lg },
  title: { ...typography.hero, color: colors.text },
  subtitle: { ...typography.body, color: colors.textSecondary },
  form: { gap: spacing.md },
  error: { ...typography.captionStrong, color: colors.error },
  info: { ...typography.captionStrong, color: colors.success },
}));
