import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Screen } from '../../src/components/ui';
import { MODERATION_SLA_HOURS } from '../../src/lib/contentModeration';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

const SECTIONS = [
  {
    title: '1. Zero-tolerance policy for objectionable content (UGC)',
    body: 'OUTSY has zero tolerance for harassment, hate speech, threats, violent or sexually explicit content, impersonation, scams, or abusive users. Offending content is removed and violating accounts may be suspended or permanently banned.',
  },
  {
    title: '2. Reporting, blocking & 24-hour moderation',
    body: `Users can immediately block or report any profile, plan, or message in-app. Blocked users cannot message you or interact with your plans. Our moderation team reviews submitted safety reports within ${MODERATION_SLA_HOURS} hours and removes violating content promptly.`,
  },
  {
    title: '3. Age requirement (18+ for Date mode)',
    body: 'Date mode is strictly for adults aged 18 and above. Misrepresenting your age or impersonating another person results in immediate account removal.',
  },
  {
    title: '4. No scams or advance payment coercion',
    body: 'Do not request OTPs, bank passwords, UPI PINs, or advance transfers to personal accounts through OUTSY listings. Meet in well-lit public places for first-time outings and arrange your own transport.',
  },
  {
    title: '5. Subscriptions, renewals & refunds',
    body: 'OUTSY Plus subscriptions auto-renew until cancelled through your Apple App Store, Google Play Store, or web payment provider settings. Cancelling stops future charges while keeping access until the paid-through date. Refunds follow the respective store or provider policy.',
  },
  {
    title: '6. Account termination',
    body: 'You may delete your account anytime in Settings. OUTSY may suspend or terminate accounts that violate these Terms or endanger community safety.',
  },
  {
    title: '7. Support & grievance contact',
    body: 'For moderation appeals, safety escalations, or legal notices, email support@outsy.app. Last updated: December 2026.',
  },
];

export default function TermsOfServiceScreen() {
  const theme = useTheme();
  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <Text style={[typography.display, { color: theme.text }]}>Terms &amp; Guidelines</Text>
      <Text style={[typography.caption, { color: theme.textMuted }]}>
        OUTSY Terms of Service, EULA, and Community Safety Rules.
      </Text>
      {SECTIONS.map((s) => (
        <Card key={s.title} style={{ gap: 6 }}>
          <Text style={[typography.h3, { color: theme.text }]}>{s.title}</Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>{s.body}</Text>
        </Card>
      ))}
      <View style={{ height: 12 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 48 },
});
