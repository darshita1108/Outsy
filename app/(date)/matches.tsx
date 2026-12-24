import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Avatar, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { fetchDateMatches } from '../../src/services/dateService';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

export default function DateMatchesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuthStore();

  const query = useQuery({
    queryKey: ['date-matches', user?.id],
    queryFn: () => fetchDateMatches(user!.id),
    enabled: Boolean(user),
  });

  const matches = query.data ?? [];

  return (
    <Screen scroll maxWidth={600} contentContainerStyle={styles.container}>
      <Text style={[typography.hero, { color: theme.text }]}>Matches</Text>
      {matches.length === 0 ? (
        <EmptyState
          icon="sparkles-outline"
          title="No matches yet"
          message="Mutual likes appear here instantly with a private 1:1 Date chat and date invitations."
          actionLabel="Discover profiles"
          onAction={() => router.replace('/(date)/discover')}
        />
      ) : (
        matches.map((m) => (
          <Card
            key={m.id}
            style={styles.rowCard}
            onPress={() => router.push(`/date/chat/${m.id}` as any)}
          >
            <Avatar uri={m.other_profile?.photos?.[0]} name={m.other_profile?.display_name} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>
                {m.other_profile?.display_name || 'Match'}
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                {m.other_profile?.bio || 'Tap to chat or propose a date'}
              </Text>
            </View>
            <Button
              title="Chat"
              size="sm"
              onPress={() => router.push(`/date/chat/${m.id}` as any)}
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
