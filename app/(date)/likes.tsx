import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { fetchIncomingLikes, recordDateSwipe } from '../../src/services/dateService';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import { showAlert } from '../../src/lib/alert';
import { spacing, typography } from '../../src/theme/tokens';

export default function DateLikesScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const query = useQuery({
    queryKey: ['date-likes', user?.id],
    queryFn: () => fetchIncomingLikes(user!.id),
    enabled: Boolean(user),
  });

  const likes = query.data ?? [];

  return (
    <Screen scroll maxWidth={600} contentContainerStyle={styles.container}>
      <Text style={[typography.hero, { color: theme.text }]}>Likes</Text>
      {likes.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title="No new likes yet"
          message="People who like your Date profile will show up here so you can match or pass."
          actionLabel="Discover profiles"
          onAction={() => router.replace('/(date)/discover')}
        />
      ) : (
        likes.map((item: any) => (
          <Card key={item.id} style={styles.rowCard}>
            <Avatar uri={item.profile?.photos?.[0]} name={item.profile?.display_name} size={52} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>{item.profile?.display_name}</Text>
              {item.note ? (
                <Text style={[typography.caption, { color: theme.textSecondary }]}>&quot;{item.note}&quot;</Text>
              ) : null}
            </View>
            <Button
              title="Pass"
              size="sm"
              variant="outline"
              onPress={async () => {
                await recordDateSwipe(item.from_user_id, 'pass');
                queryClient.invalidateQueries({ queryKey: ['date-likes', user?.id] });
              }}
            />
            <Button
              title="Match"
              size="sm"
              onPress={async () => {
                const res = await recordDateSwipe(item.from_user_id, 'like');
                queryClient.invalidateQueries({ queryKey: ['date-likes', user?.id] });
                queryClient.invalidateQueries({ queryKey: ['date-matches', user?.id] });
                if (res.matched && res.match_id) {
                  showAlert("It's a match!", 'Say hello in Date chat!', () =>
                    router.push(`/date/chat/${res.match_id}` as any)
                  );
                }
              }}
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
