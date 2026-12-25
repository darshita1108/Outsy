import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { Badge, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { DEMO_DATE_PLANS } from '../../src/data/dateDemoData';
import { resolveImageSource } from '../../src/lib/imageSource';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useTheme } from '../../src/store/themeStore';
import { radius, spacing, typography } from '../../src/theme/tokens';

type FilterTab = 'created' | 'awaiting' | 'confirmed' | 'cancelled';

export default function DateMyPlansScreen() {
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';
  const dateStore = useDateStore();
  const [tab, setTab] = useState<FilterTab>('created');

  const planLookup = useMemo(() => {
    const map = new Map<string, (typeof DEMO_DATE_PLANS)[number]>();
    for (const p of DEMO_DATE_PLANS) map.set(p.id, p);
    for (const p of Object.values(dateStore.createdPlans)) map.set(p.id, p);
    return map;
  }, [dateStore.createdPlans]);

  const created = useMemo(
    () =>
      Object.values(dateStore.createdPlans)
        .filter((p) => p.creatorId === userId && p.status !== 'cancelled')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [dateStore.createdPlans, userId]
  );

  const awaiting = useMemo(
    () =>
      Object.values(dateStore.confirmations).filter(
        (c) =>
          (c.confirmationStatus === 'pending' || c.confirmationStatus === 'reconfirmation_required') &&
          (c.participantA === userId || c.participantB === userId)
      ),
    [dateStore.confirmations, userId]
  );

  const confirmed = useMemo(
    () =>
      Object.values(dateStore.confirmations).filter(
        (c) =>
          c.confirmationStatus === 'confirmed' &&
          (c.participantA === userId || c.participantB === userId)
      ),
    [dateStore.confirmations, userId]
  );

  const cancelled = useMemo(
    () =>
      Object.values(dateStore.createdPlans).filter(
        (p) => p.creatorId === userId && p.status === 'cancelled'
      ),
    [dateStore.createdPlans, userId]
  );

  const tabs: Array<{ key: FilterTab; label: string; count: number }> = [
    { key: 'created', label: 'Created', count: created.length },
    { key: 'awaiting', label: 'Confirming', count: awaiting.length },
    { key: 'confirmed', label: 'Confirmed', count: confirmed.length },
    { key: 'cancelled', label: 'Cancelled', count: cancelled.length },
  ];

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>My Date Plans</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Strictly isolated from your Social plans
          </Text>
        </View>
        <Button
          title="+ New Date"
          size="sm"
          onPress={() => router.push('/date/create' as never)}
        />
      </View>

      <View style={styles.tabRow}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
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

      {tab === 'created' ? (
        created.length === 0 ? (
          <EmptyState
            icon="calendar-outline"
            title="No Date plans created yet"
            message="Share a movie, coffee, or dinner idea and connect with one compatible person."
            actionLabel="Create a Date Plan"
            onAction={() => router.push('/date/create' as never)}
          />
        ) : (
          created.map((plan) => {
            const incomingCount = Object.values(dateStore.interests).filter(
              (i) => i.planId === plan.id && i.status === 'pending'
            ).length;
            return (
              <Card
                key={plan.id}
                style={styles.planCard}
                onPress={() => router.push(`/date/plans/${plan.id}` as never)}
              >
                <Image source={resolveImageSource(plan.coverImageUrl)} style={styles.thumb} resizeMode="cover" />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.badgeLine}>
                    <Badge label={plan.categoryName} tone="accent" />
                    <Badge
                      label={plan.status === 'filled' ? 'Confirmed' : '1 spot open'}
                      tone={plan.status === 'filled' ? 'success' : 'neutral'}
                    />
                  </View>
                  <Text style={[typography.h3, { color: theme.text }]} numberOfLines={1}>
                    {plan.title}
                  </Text>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}`}
                  </Text>
                  {incomingCount > 0 ? (
                    <Text style={[typography.micro, { color: theme.coral }]}>
                      {`${incomingCount} pending interest${incomingCount === 1 ? '' : 's'} to review`}
                    </Text>
                  ) : null}
                </View>
              </Card>
            );
          })
        )
      ) : null}

      {tab === 'awaiting' ? (
        awaiting.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="Nothing awaiting confirmation"
            message="Accepted Date plans appear here until both sides confirm."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          awaiting.map((conf) => {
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
                  Both participants must confirm before private chat unlocks.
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

      {tab === 'confirmed' ? (
        confirmed.length === 0 ? (
          <EmptyState
            icon="sparkles-outline"
            title="No confirmed dates yet"
            message="When both sides confirm, your upcoming dates and private chats appear here."
            actionLabel="Explore Date Plans"
            onAction={() => router.push('/(date)/discover')}
          />
        ) : (
          confirmed.map((conf) => {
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
                      onPress={() => router.push(`/date/chat/${conv.id}` as never)}
                    />
                  ) : null}
                  <Button
                    title="Details"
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

      {tab === 'cancelled' ? (
        cancelled.length === 0 ? (
          <EmptyState
            icon="close-circle-outline"
            title="No cancelled Date plans"
            message="Cancelled Date plans remain here for your history."
          />
        ) : (
          cancelled.map((plan) => (
            <Card key={plan.id} style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>{plan.title}</Text>
                <Badge label="Cancelled" tone="error" />
              </View>
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                {`${format(new Date(plan.startsAt), 'EEE, d MMM · h:mm a')} · ${plan.area}`}
              </Text>
            </Card>
          ))
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 108 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabPill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.full, borderWidth: 1 },
  planCard: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  thumb: { width: 78, height: 86, borderRadius: radius.md },
  badgeLine: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
