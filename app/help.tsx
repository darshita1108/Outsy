import { themedStyles } from '../src/theme/themedStyles';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Card, Screen } from '../src/components/ui';
import { colors, spacing, typography } from '../src/theme/tokens';

const FAQS = [
  {
    q: 'Is OUTSY a dating app?',
    a: 'No. OUTSY is a social outing and activity discovery platform focused on shared interests, experiences, friendships, and real-world group plans.',
  },
  {
    q: 'How does the expense tracker work?',
    a: 'Every plan gets its own expense group. Add bills using equal, custom, or percentage splits calculated in exact integer minor units. OUTSY computes minimum-cash-flow settlement suggestions. V1 records confirmations only and does not process bank/UPI transfers.',
  },
  {
    q: 'What is the difference between Phone Verified and ID Verified?',
    a: 'Phone Verified confirms ownership of a phone number via real SMS OTP. ID Verified indicates a moderator reviewed a submitted identity verification selfie.',
  },
  {
    q: 'How do I dispute an attendance or review record?',
    a: 'Submit a dispute from your outing details or contact moderation via the in-app report tool. Moderators review disputes in the Admin Console with an audit trail.',
  },
  {
    q: 'Who can read my group chat?',
    a: 'Only approved active participants of that outing. Removed members lose access immediately via PostgreSQL Row Level Security (RLS).',
  },
];

export default function HelpScreen() {
  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Help & Support</Text>
      {FAQS.map((item) => (
        <Card key={item.q} style={{ gap: 6 }}>
          <Text style={styles.q}>{item.q}</Text>
          <Text style={styles.a}>{item.a}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.md },
  heading: { ...typography.hero, color: colors.text },
  q: { ...typography.h3, color: colors.text },
  a: { ...typography.body, color: colors.textSecondary },
}));
