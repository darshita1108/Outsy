import { themedStyles } from '../src/theme/themedStyles';
import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Button, Card, EmptyState, Screen } from '../src/components/ui';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../src/services/notificationService';
import { useAuthStore } from '../src/store/authStore';
import { colors, spacing, typography } from '../src/theme/tokens';

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const query = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => fetchNotifications(user!.id),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!user) return;
    return subscribeToNotifications(user.id, () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
    });
  }, [user, queryClient]);

  if (!user) {
    return (
      <Screen>
        <EmptyState
          icon="notifications-outline"
          title="Sign in to view notifications"
          message="Stay updated on join requests, chat messages, polls, and expenses."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const items = query.data ?? [];

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      {items.some((i) => !i.is_read) ? (
        <Button
          title="Mark all as read"
          variant="secondary"
          size="sm"
          onPress={async () => {
            await markAllNotificationsRead(user.id);
            queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
          }}
        />
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon="notifications-off-outline"
          title="All caught up"
          message="No notifications yet. Activity updates from your outings will appear here."
        />
      ) : (
        items.map((item) => (
          <Card
            key={item.id}
            style={[styles.card, !item.is_read && { borderColor: colors.primary, backgroundColor: colors.secondary }]}
            onPress={async () => {
              if (!item.is_read) {
                await markNotificationRead(item.id);
                queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
              }
              if (item.entity_type === 'plan' && item.entity_id) {
                router.push(`/plans/${item.entity_id}`);
              }
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.time}>
                {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
              </Text>
            </View>
            <Text style={styles.body}>{item.body}</Text>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.sm },
  card: { gap: 4 },
  title: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  time: { ...typography.micro, color: colors.textMuted },
  body: { ...typography.caption, color: colors.textSecondary },
}));
