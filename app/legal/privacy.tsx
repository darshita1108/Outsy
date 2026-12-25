import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Screen } from '../../src/components/ui';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

const SECTIONS = [
  {
    title: '1. What we collect',
    body: 'OUTSY collects only what is needed to run real-world plans safely: your account email/phone, display name, date of birth (used internally for 18+ eligibility — never displayed raw), approximate city/locality, interests, photos/optional voice notes you upload, plan activity, and messages.',
  },
  {
    title: '2. Location & residential privacy',
    body: 'Exact GPS coordinates and private residential addresses (such as house party locations) are never shown publicly in Discover. Only approximate locality and rounded distance are displayed; exact addresses are revealed strictly to the host and accepted participants.',
  },
  {
    title: '3. Date mode privacy',
    body: 'Your dating preferences, gender identity, orientation (optional), and attraction settings are strictly private and used only server-side for mutual compatibility filtering. They are never exposed in public profile responses.',
  },
  {
    title: '4. Payments & subscriptions',
    body: 'On iOS and Android store builds, digital subscriptions and boosts are processed by Apple In-App Purchase or Google Play Billing. On supported web flows, Razorpay (India) or Stripe (International) processes payments. OUTSY never stores your card number, CVV, or UPI PIN.',
  },
  {
    title: '5. Your rights (DPDP Act & GDPR)',
    body: 'You can edit your profile, hide age/location, block/report users, export basic info, or permanently delete your account and associated data at any time from Settings → Delete account.',
  },
  {
    title: '6. Safety & moderation logs',
    body: 'Reports, blocks, and safety incidents may be retained as necessary to prevent repeat abuse, enforce Community Guidelines, and comply with applicable law.',
  },
  {
    title: '7. Contact',
    body: 'For privacy requests or data deletion assistance, email privacy@outsy.app. Last updated: December 2026.',
  },
];

export default function PrivacyPolicyScreen() {
  const theme = useTheme();
  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <Text style={[typography.display, { color: theme.text }]}>Privacy Policy</Text>
      <Text style={[typography.caption, { color: theme.textMuted }]}>
        How OUTSY protects your personal data, location, and conversations.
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
