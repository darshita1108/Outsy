import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { useSwitchMode } from '../../src/components/ModeSwitcher';
import { fetchMyDateProfile, upsertDateProfile } from '../../src/services/dateService';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

export default function DateProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const switchMode = useSwitchMode();

  const query = useQuery({
    queryKey: ['my-date-profile', user?.id],
    queryFn: () => fetchMyDateProfile(user!.id),
    enabled: Boolean(user),
  });

  if (!user || !query.data) {
    return (
      <Screen scroll maxWidth={520} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1, gap: spacing.md }}>
        <EmptyState
          icon="heart-outline"
          title="No Date profile yet"
          message="Create your separate Date profile to meet romantic connections."
          actionLabel="Set up Date mode"
          onAction={() => router.push('/date-onboarding')}
        />
        <Button
          title="Switch back to Social mode"
          variant="outline"
          icon="compass-outline"
          onPress={() => switchMode('social')}
        />
      </Screen>
    );
  }

  const dp = query.data;

  return (
    <Screen scroll maxWidth={540} contentContainerStyle={styles.container}>
      <Card style={{ alignItems: 'center', gap: spacing.xs }}>
        <Avatar uri={dp.photos[0]} name={dp.display_name} size={82} />
        <Text style={[typography.h1, { color: theme.text }]}>{dp.display_name}</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          {dp.intentions ? dp.intentions.replace(/_/g, ' ') : 'Date mode'}
        </Text>
        {dp.bio ? <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center' }]}>{dp.bio}</Text> : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.bodyStrong, { color: theme.text }]}>Pause Date discovery</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Hides you from new likes without affecting Social.
            </Text>
          </View>
          <Switch
            value={dp.is_paused}
            onValueChange={async (val) => {
              await upsertDateProfile(user.id, { display_name: dp.display_name, is_paused: val });
              queryClient.invalidateQueries({ queryKey: ['my-date-profile', user.id] });
            }}
          />
        </View>
        <Button
          title="Edit Date profile & preferences"
          variant="secondary"
          onPress={() => router.push('/date-onboarding')}
        />
        <Button
          title="Switch to Social mode"
          variant="outline"
          icon="compass-outline"
          onPress={() => switchMode('social')}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
