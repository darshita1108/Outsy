import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Screen } from '../src/components/ui';
import { useTheme } from '../src/store/themeStore';
import { spacing, typography } from '../src/theme/tokens';

const SECTIONS = [
  {
    title: '1. Eligibility & 18+ Date Mode',
    body: 'You must be at least 18 years old to create an OUTSY account, host plans, or use Date mode. You are responsible for keeping your account credentials secure and providing accurate profile information.',
  },
  {
    title: '2. Real-World Plans & Conduct',
    body: 'OUTSY helps people discover and coordinate real-world plans. Always meet in public places for first-time meetups, respect host capacity limits, and treat every member with courtesy. Harassment, hate speech, spam, or impersonation will result in immediate account removal.',
  },
  {
    title: '3. User-Generated Content & Moderation',
    body: 'You retain ownership of photos, plans, and messages you post, and grant OUTSY a license to display them to eligible users within the app. OUTSY reserves the right to remove content or suspend accounts that violate community safety guidelines.',
  },
  {
    title: '4. Requests, Hosts & Cancellations',
    body: 'Saving a plan as Interested does not reserve a spot. Participation is confirmed only when a host accepts your join request or Date interest. Hosts should update or cancel plans promptly if details change.',
  },
  {
    title: '5. Contact & Updates',
    body: 'We may update these Terms as OUTSY evolves. Continued use of the app after updates constitutes acceptance. Questions? Reach us at support@outsy.app.',
  },
];

export default function TermsOfServiceScreen() {
  const theme = useTheme();
  return (
    <Screen scroll maxWidth={720} contentContainerStyle={styles.container}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.display, { color: theme.text }]}>Terms of Service</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Effective December 2026 · OUTSY
        </Text>
      </View>

      {SECTIONS.map((s) => (
        <Card key={s.title} style={{ gap: 6 }}>
          <Text style={[typography.h3, { color: theme.text }]}>{s.title}</Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>{s.body}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 48 },
});
