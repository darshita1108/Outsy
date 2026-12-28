import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Screen } from '../src/components/ui';
import { useTheme } from '../src/store/themeStore';
import { spacing, typography } from '../src/theme/tokens';

const SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'OUTSY collects only the information you provide to set up your account and discover plans: your name, email address or phone number, profile photos, city/approximate locality, interests, and optional Date mode preferences (18+ only).',
  },
  {
    title: '2. Location & Address Privacy',
    body: 'Your approximate city and distance are used to surface nearby plans. Exact private residential addresses (such as house parties) are never shown publicly and are revealed only after a host accepts your join request.',
  },
  {
    title: '3. Social & Date Mode Separation',
    body: 'Your Social and Date experiences share your core account but keep Date intentions, attraction preferences, and Date conversations strictly isolated from Social mode. Date of birth and attraction preferences are never exposed publicly.',
  },
  {
    title: '4. Messages, Media & Safety',
    body: 'Messages, voice notes, and plan photos are stored securely in Supabase Storage and PostgreSQL with Row-Level Security. You can report or block any user at any time from their profile, plan, or chat.',
  },
  {
    title: '5. Account Deletion & Your Rights',
    body: 'You can permanently delete your account and associated profile data at any time from Settings → Delete my account permanently. For privacy requests, contact support@outsy.app.',
  },
];

export default function PrivacyPolicyScreen() {
  const theme = useTheme();
  return (
    <Screen scroll maxWidth={720} contentContainerStyle={styles.container}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.display, { color: theme.text }]}>Privacy Policy</Text>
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
