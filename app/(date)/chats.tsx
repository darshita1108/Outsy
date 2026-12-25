import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { Badge, Card, EmptyState, Screen } from '../../src/components/ui';
import { makeBlockPairKey } from '../../src/lib/dateCompatibility';
import { resolveImageSource } from '../../src/lib/imageSource';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

export default function DateInboxScreen() {
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';
  const dateStore = useDateStore();
  const blockedIds = useOutseeStore((s) => s.blockedHostIds);

  const conversations = useMemo(() => {
    const blockedPairs = new Set(blockedIds.map((id) => makeBlockPairKey(userId, id)));
    return Object.values(dateStore.conversations)
      .filter((c) => {
        if (c.mode !== 'date') return false;
        if (c.participantA !== userId && c.participantB !== userId) return false;
        const pairKey = makeBlockPairKey(c.participantA, c.participantB);
        return !blockedPairs.has(pairKey);
      })
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt ?? b.createdAt).getTime() -
          new Date(a.lastMessageAt ?? a.createdAt).getTime()
      );
  }, [dateStore.conversations, blockedIds, userId]);

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <View style={{ gap: 2 }}>
        <Text style={[typography.display, { color: theme.text }]}>Date Inbox</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Private 1:1 chats unlocked only after mutual confirmation — never Social groups.
        </Text>
      </View>

      {conversations.length === 0 ? (
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No confirmed Date chats yet"
          message="Send interest on a Date plan. Once both sides confirm, your private 1:1 conversation appears here."
          actionLabel="Explore Date Plans"
          onAction={() => router.push('/(date)/discover')}
        />
      ) : (
        conversations.map((conv) => {
          const unread = conv.unreadBy[userId] ?? 0;
          return (
            <Card
              key={conv.id}
              style={styles.rowCard}
              onPress={() => router.push(`/date/chat/${conv.id}` as never)}
            >
              <Image source={resolveImageSource(conv.planCoverUrl)} style={styles.thumb} resizeMode="cover" />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                    {conv.planTitle}
                  </Text>
                  {conv.lastMessageAt ? (
                    <Text style={[typography.micro, { color: theme.textMuted }]}>
                      {format(new Date(conv.lastMessageAt), 'h:mm a')}
                    </Text>
                  ) : null}
                </View>
                <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={1}>
                  {conv.lastMessagePreview || 'Date confirmed — say hello!'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  {conv.status !== 'active' ? (
                    <Badge label={conv.status.replace(/_/g, ' ')} tone="error" />
                  ) : null}
                  {unread > 0 ? (
                    <View style={[styles.unreadPill, { backgroundColor: theme.coral }]}>
                      <Text style={styles.unreadText}>{unread > 9 ? '9+' : unread}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 108 },
  rowCard: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: radius.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  unreadPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.full },
  unreadText: { color: '#FAF6F1', fontSize: 10, fontFamily: 'Inter_700Bold' },
});
