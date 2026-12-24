import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SegmentedControl,
} from '../../src/components/ui';
import { fetchMyConversations } from '../../src/services/groupBuilderService';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../../src/services/notificationService';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { DEMO_CONVERSATIONS, DEMO_NOTIFICATIONS } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

export default function InboxScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const [tab, setTab] = useState<'chats' | 'notifications'>('chats');

  const convsQuery = useQuery({
    queryKey: ['my-conversations', user?.id],
    queryFn: () => fetchMyConversations(user!.id),
    enabled: Boolean(user) && !demoEnabled,
  });

  const notifQuery = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => fetchNotifications(user!.id),
    enabled: Boolean(user) && !demoEnabled,
  });

  useEffect(() => {
    if (!user) return;
    return subscribeToNotifications(user.id, () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
    });
  }, [user, queryClient]);

  if (!user && !demoEnabled) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="chatbubbles-outline"
          title="Your OUTSY Inbox"
          message="Coordinate plans with real-time group chats, voice notes, join request updates, and poll alerts."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const conversations = demoEnabled
    ? DEMO_CONVERSATIONS.map((c) => ({
        id: c.id,
        plan_id: c.plan_id,
        title: c.title,
        hasUnread: c.unread_count > 0,
        lastMessage: { body: c.last_message, message_type: 'text', sender: { full_name: '' } },
      }))
    : convsQuery.data ?? [];
  const notifications = demoEnabled ? (DEMO_NOTIFICATIONS as any[]) : notifQuery.data ?? [];
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;

  return (
    <Screen scroll maxWidth={720} contentContainerStyle={styles.container}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.hero, { color: theme.text }]}>Inbox</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Real-time group chats and outing alerts
        </Text>
      </View>

      <SegmentedControl
        options={[
          { key: 'chats', label: `Group Chats (${conversations.length})` },
          { key: 'notifications', label: `Alerts${unreadNotifs > 0 ? ` (${unreadNotifs})` : ''}` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'chats' ? (
        conversations.length === 0 ? (
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title="No group chats yet"
            message="When you host or get approved for a plan, its private group chat opens here automatically."
            actionLabel="Discover plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          conversations.map((c: any) => (
            <Card
              key={c.id}
              onPress={() => router.push(`/plans/${c.plan_id}/chat`)}
              style={[styles.rowCard, c.hasUnread && { borderColor: theme.text }]}
            >
              <View style={[styles.chatIcon, { backgroundColor: c.hasUnread ? theme.primary : theme.surfaceMuted }]}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={20}
                  color={c.hasUnread ? theme.primaryText : theme.text}
                />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                    {c.title}
                  </Text>
                  {c.hasUnread ? <Badge label="New" tone="accent" /> : null}
                </View>
                <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                  {c.lastMessage
                    ? c.lastMessage.message_type === 'audio'
                      ? `${c.lastMessage.sender?.full_name || 'Member'}: Voice message`
                      : c.lastMessage.message_type === 'image'
                      ? `${c.lastMessage.sender?.full_name || 'Member'}: Sent a photo`
                      : `${c.lastMessage.sender?.full_name || 'Member'}: ${c.lastMessage.body}`
                    : `${c.plan?.venue_name || ''} · ${c.plan?.city || ''}`}
                </Text>
              </View>
            </Card>
          ))
        )
      ) : (
        <View style={{ gap: spacing.sm }}>
          {unreadNotifs > 0 && user && !demoEnabled ? (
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
          {notifications.length === 0 ? (
            <EmptyState
              icon="notifications-off-outline"
              title="All caught up"
              message="Join requests, approvals, waitlists, polls, and expense updates appear here."
            />
          ) : (
            notifications.map((n) => (
              <Card
                key={n.id}
                style={[{ gap: 4 }, !n.is_read && { borderColor: theme.text }]}
                onPress={async () => {
                  if (demoEnabled || !user) return;
                  if (!n.is_read) {
                    await markNotificationRead(n.id);
                    queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
                  }
                  if (n.entity_type === 'plan' && n.entity_id) {
                    router.push(`/plans/${n.entity_id}`);
                  }
                }}
              >
                <View style={styles.rowBetween}>
                  <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]}>{n.title}</Text>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                  </Text>
                </View>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>{n.body}</Text>
              </Card>
            ))
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chatIcon: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
