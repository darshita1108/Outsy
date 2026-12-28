import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Avatar, Badge, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { DEMO_DATE_PLANS } from '../../src/data/dateDemoData';
import { resolveImageSource } from '../../src/lib/imageSource';
import { VoicePlayer } from '../../src/components/VoiceComponents';
import { Alert } from '../../src/lib/alert';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

type SectionKey = 'saved' | 'sent' | 'received' | 'confirming' | 'confirmed';

export default function DateInterestedScreen() {
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';
  const dateStore = useDateStore();
  const outsee = useOutseeStore();
  const [section, setSection] = useState<SectionKey>('saved');

  const planLookup = useMemo(() => {
    const map = new Map<string, (typeof DEMO_DATE_PLANS)[number]>();
    for (const p of DEMO_DATE_PLANS) map.set(p.id, p);
    for (const p of Object.values(dateStore.createdPlans)) map.set(p.id, p);
    return map;
  }, [dateStore.createdPlans]);

  const savedPlans = useMemo(
    () => dateStore.savedPlanIds.map((id) => planLookup.get(id)).filter(Boolean) as typeof DEMO_DATE_PLANS,
    [dateStore.savedPlanIds, planLookup]
  );

  const sentInterests = useMemo(
    () =>
      Object.values(dateStore.interests)
        .filter((i) => i.senderId === userId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [dateStore.interests, userId]
  );

  const receivedInterests = useMemo(
    () =>
      Object.values(dateStore.interests)
        .filter((i) => i.creatorId === userId && i.status === 'pending')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [dateStore.interests, userId]
  );

  const confirmingConfs = useMemo(
    () =>
      Object.values(dateStore.confirmations).filter(
        (c) =>
          (c.confirmationStatus === 'pending' || c.confirmationStatus === 'reconfirmation_required') &&
          (c.participantA === userId || c.participantB === userId)
      ),
    [dateStore.confirmations, userId]
  );

  const confirmedConfs = useMemo(
    () =>
      Object.values(dateStore.confirmations).filter(
        (c) =>
          c.confirmationStatus === 'confirmed' &&
          (c.participantA === userId || c.participantB === userId)
      ),
    [dateStore.confirmations, userId]
  );

  const tabs: Array<{ key: SectionKey; label: string; count: number }> = [
    { key: 'saved', label: 'Saved', count: savedPlans.length },
    { key: 'sent', label: 'Sent', count: sentInterests.length },
    { key: 'received', label: 'Received', count: receivedInterests.length },
    { key: 'confirming', label: 'Confirming', count: confirmingConfs.length },
    { key: 'confirmed', label: 'Confirmed', count: confirmedConfs.length },
  ];

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <View style={{ gap: 2 }}>
        <Text style={[typography.display, { color: theme.text }]}>Interested</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Saved plans never send a request. Interests &amp; confirmed dates stay strictly separate.
        </Text>
      </View>

      <View style={styles.tabRow}>
        {tabs.map((t) => {
          const active = section === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setSection(t.key)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  typography.captionStrong,
                  { color: active ? theme.primaryText : theme.textSecondary },
                ]}
              >
                {`${t.label}${t.count > 0 ? ` (${t.count})` : ''}`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* A. Saved Date Plans */}
      {section === 'saved' ? (
        savedPlans.length === 0 ? (
          <EmptyState
            icon="bookmark-outline"
            title="No saved Date plans"
            message="Swipe right on Date Discover to bookmark plans for later without notifying the host."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          savedPlans.map((plan) => (
            <Card key={plan.id} style={styles.planCard}>
              <Image
                source={resolveImageSource(plan.creatorAvatarUrl ?? plan.coverImageUrl)}
                style={styles.thumb}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: 4 }}>
                <Badge label={plan.categoryName} tone="accent" />
                <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                  {plan.title}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Avatar uri={plan.creatorAvatarUrl} name={plan.creatorName} size={20} />
                  <Text style={[typography.captionStrong, { color: theme.textSecondary }]} numberOfLines={1}>
                    {plan.creatorName}
                    {plan.creatorAge ? `, ${plan.creatorAge}` : ''}
                  </Text>
                </View>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}`}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  <Button
                    title="Send Interest"
                    size="sm"
                    onPress={() => router.push(`/date/plans/${plan.id}` as never)}
                  />
                  <Button
                    title="Remove"
                    size="sm"
                    variant="outline"
                    onPress={() => dateStore.removeSavedPlan(plan.id)}
                  />
                </View>
              </View>
            </Card>
          ))
        )
      ) : null}

      {/* B. Sent Interests */}
      {section === 'sent' ? (
        sentInterests.length === 0 ? (
          <EmptyState
            icon="paper-plane-outline"
            title="No sent interests"
            message="Open a Date plan and tap Send Date Interest to express genuine interest."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          sentInterests.map((item) => {
            const plan = planLookup.get(item.planId);
            return (
              <Card key={item.id} style={{ gap: 8 }} onPress={() => router.push(`/date/plans/${item.planId}` as never)}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.h3, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                    {plan?.title ?? 'Date plan'}
                  </Text>
                  <Badge
                    label={item.status.replace(/_/g, ' ')}
                    tone={
                      item.status === 'confirmed'
                        ? 'success'
                        : item.status === 'declined' || item.status === 'cancelled'
                        ? 'error'
                        : 'warning'
                    }
                  />
                </View>
                {item.introductionMessage ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    &ldquo;{item.introductionMessage}&rdquo;
                  </Text>
                ) : null}
                {item.voiceUri ? (
                  <VoicePlayer
                    localUri={item.voiceUri}
                    durationMs={item.voiceDurationMs ?? 0}
                    label="Your voice intro"
                  />
                ) : null}
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {`Sent ${format(new Date(item.createdAt), 'd MMM · h:mm a')}`}
                </Text>
              </Card>
            );
          })
        )
      ) : null}

      {/* C. Received Interests (Host) */}
      {section === 'received' ? (
        receivedInterests.length === 0 ? (
          <EmptyState
            icon="mail-open-outline"
            title="No incoming Date interests"
            message="When someone sends interest to one of your Date plans, you can review and accept or decline here."
            actionLabel="Create a Date Plan"
            onAction={() => router.push('/date/create' as never)}
          />
        ) : (
          receivedInterests.map((item) => {
            const plan = planLookup.get(item.planId);
            return (
              <Card key={item.id} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <Avatar uri={item.senderAvatarUrl} name={item.senderName} size={46} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.bodyStrong, { color: theme.text }]}>
                      {item.senderName}
                      {item.senderAge ? `, ${item.senderAge}` : ''}
                    </Text>
                    <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
                      {`Interested in "${plan?.title ?? 'your Date plan'}"`}
                    </Text>
                  </View>
                </View>
                {item.introductionMessage ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    &ldquo;{item.introductionMessage}&rdquo;
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Button
                    title="Accept"
                    size="sm"
                    onPress={() => {
                      const res = dateStore.respondDateInterest({
                        interestId: item.id,
                        actorId: userId,
                        action: 'accept',
                      });
                      if (!res.ok) Alert.alert('Cannot accept', res.error);
                    }}
                  />
                  <Button
                    title="Decline"
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      dateStore.respondDateInterest({
                        interestId: item.id,
                        actorId: userId,
                        action: 'decline',
                      })
                    }
                  />
                  <Button
                    title="Block"
                    size="sm"
                    variant="ghost"
                    onPress={() => {
                      outsee.blockHostLocal(item.senderId);
                      dateStore.respondDateInterest({
                        interestId: item.id,
                        actorId: userId,
                        action: 'decline',
                      });
                    }}
                  />
                </View>
              </Card>
            );
          })
        )
      ) : null}

      {/* D. Awaiting Mutual Confirmation */}
      {section === 'confirming' ? (
        confirmingConfs.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="Nothing awaiting confirmation"
            message="When a host accepts a Date interest, both people confirm here before chat opens."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          confirmingConfs.map((conf) => {
            const plan = planLookup.get(conf.planId);
            return (
              <Card key={conf.id} style={{ gap: 8 }}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>
                    {plan?.title ?? 'Date plan'}
                  </Text>
                  <Badge label="Awaiting confirm" tone="warning" />
                </View>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>
                  Confirm to unlock your private 1:1 Date chat.
                </Text>
                <Button
                  title="Open & Confirm"
                  size="sm"
                  onPress={() => router.push(`/date/plans/${conf.planId}` as never)}
                />
              </Card>
            );
          })
        )
      ) : null}

      {/* E. Confirmed Dates */}
      {section === 'confirmed' ? (
        confirmedConfs.length === 0 ? (
          <EmptyState
            icon="sparkles-outline"
            title="No confirmed dates yet"
            message="Once both sides confirm a Date plan, it appears here with your private 1:1 chat."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          confirmedConfs.map((conf) => {
            const plan = planLookup.get(conf.planId);
            const conv = Object.values(dateStore.conversations).find((c) => c.planId === conf.planId);
            return (
              <Card key={conf.id} style={{ gap: 8 }}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>
                    {plan?.title ?? 'Confirmed Date'}
                  </Text>
                  <Badge label="Confirmed" tone="success" />
                </View>
                {plan ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}`}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {conv ? (
                    <Button
                      title="Open Chat"
                      size="sm"
                      icon="chatbubble-outline"
                      onPress={() => router.push(`/date/chat/${conv.id}` as never)}
                    />
                  ) : null}
                  <Button
                    title="Plan Details"
                    size="sm"
                    variant="outline"
                    onPress={() => router.push(`/date/plans/${conf.planId}` as never)}
                  />
                </View>
              </Card>
            );
          })
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 108 },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  planCard: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 84, height: 96, borderRadius: radius.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
