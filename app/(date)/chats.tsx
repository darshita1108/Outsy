import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { Avatar, Badge, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { VoicePlayer } from '../../src/components/VoiceComponents';
import { DEMO_DATE_PLANS } from '../../src/data/dateDemoData';
import { makeBlockPairKey } from '../../src/lib/dateCompatibility';
import { resolveImageSource } from '../../src/lib/imageSource';
import { Alert } from '../../src/lib/alert';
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

  const incomingRequests = useMemo(
    () =>
      Object.values(dateStore.interests)
        .filter((i) => i.creatorId === userId && i.status === 'pending')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [dateStore.interests, userId]
  );

  const sentRequests = useMemo(
    () =>
      Object.values(dateStore.interests)
        .filter((i) => i.senderId === userId && (i.status === 'pending' || i.status === 'confirmation_pending'))
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [dateStore.interests, userId]
  );

  const planLookup = useMemo(() => {
    const map = new Map<string, (typeof DEMO_DATE_PLANS)[number]>();
    for (const p of DEMO_DATE_PLANS) map.set(p.id, p);
    for (const p of Object.values(dateStore.createdPlans)) map.set(p.id, p);
    return map;
  }, [dateStore.createdPlans]);

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <View style={{ gap: 2 }}>
        <Text style={[typography.display, { color: theme.text }]}>Date Inbox</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Incoming Date requests &amp; private 1:1 chats — never Social groups.
        </Text>
      </View>

      {/* Incoming Date Requests requiring action */}
      {incomingRequests.length > 0 ? (
        <View style={{ gap: spacing.xs + 2 }}>
          <Text style={[typography.micro, { color: theme.coral }]}>
            {`RECEIVED REQUESTS (${incomingRequests.length})`}
          </Text>
          {incomingRequests.map((req) => {
            const plan = planLookup.get(req.planId);
            return (
              <Card key={req.id} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar uri={req.senderAvatarUrl} name={req.senderName} size={46} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.bodyStrong, { color: theme.text }]}>
                      {req.senderName}{req.senderAge ? `, ${req.senderAge}` : ''}
                    </Text>
                    <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
                      {`Interested in "${plan?.title ?? 'your Date plan'}"`}
                    </Text>
                  </View>
                  <Badge label="Pending" tone="warning" />
                </View>
                {req.introductionMessage ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    &ldquo;{req.introductionMessage}&rdquo;
                  </Text>
                ) : null}
                {req.voiceUri ? (
                  <VoicePlayer localUri={req.voiceUri} durationMs={req.voiceDurationMs ?? 0} label="Voice intro" />
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    title="Accept"
                    size="sm"
                    onPress={() => {
                      const res = dateStore.respondDateInterest({ interestId: req.id, actorId: userId, action: 'accept' });
                      if (!res.ok) Alert.alert('Cannot accept', res.error);
                    }}
                  />
                  <Button
                    title="Decline"
                    size="sm"
                    variant="outline"
                    onPress={() => dateStore.respondDateInterest({ interestId: req.id, actorId: userId, action: 'decline' })}
                  />
                  <Button
                    title="View Plan"
                    size="sm"
                    variant="ghost"
                    onPress={() => router.push(`/date/plans/${req.planId}` as never)}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      ) : null}

      {/* Sent pending requests (keeps sender's request visible inside Inbox!) */}
      {sentRequests.length > 0 ? (
        <View style={{ gap: spacing.xs + 2 }}>
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            {`PENDING SENT INTERESTS (${sentRequests.length})`}
          </Text>
          {sentRequests.map((req) => {
            const plan = planLookup.get(req.planId);
            return (
              <Card
                key={req.id}
                style={{ gap: 6 }}
                onPress={() => router.push(`/date/plans/${req.planId}` as never)}
              >
                <View style={styles.rowBetween}>
                  <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                    {plan?.title ?? 'Date plan'}
                  </Text>
                  <Badge
                    label={req.status === 'confirmation_pending' ? 'Confirm now' : 'Pending'}
                    tone="warning"
                  />
                </View>
                {req.introductionMessage ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={2}>
                    &ldquo;{req.introductionMessage}&rdquo;
                  </Text>
                ) : null}
                {req.voiceUri ? (
                  <VoicePlayer localUri={req.voiceUri} durationMs={req.voiceDurationMs ?? 0} label="Your voice intro" />
                ) : null}
              </Card>
            );
          })}
        </View>
      ) : null}

      {conversations.length === 0 && incomingRequests.length === 0 && sentRequests.length === 0 ? (
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title="No confirmed Date chats yet"
          message="Send interest on a Date plan. Once both sides confirm, your private 1:1 conversation appears here."
          actionLabel="Explore Date Plans"
          onAction={() => router.push('/(date)/discover')}
        />
      ) : (
        conversations.length > 0 ? (
          <View style={{ gap: spacing.xs + 2 }}>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {`CONFIRMED CHATS (${conversations.length})`}
            </Text>
            {conversations.map((conv) => {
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
            })}
          </View>
        ) : null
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
