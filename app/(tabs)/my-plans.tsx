import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Screen,
} from '../../src/components/ui';
import { fetchMyPlansBuckets, withdrawJoinRequest } from '../../src/services/planService';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { DEMO_PLANS } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { normalizeError } from '../../src/lib/supabase';
import { showAlert } from '../../src/lib/alert';
import { spacing, typography } from '../../src/theme/tokens';

type PlanTab = 'upcoming' | 'created' | 'joined' | 'pending' | 'past' | 'saved';

export default function MyPlansScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const [tab, setTab] = useState<PlanTab>('upcoming');

  const query = useQuery({
    queryKey: ['my-plans', user?.id],
    queryFn: () => fetchMyPlansBuckets(user!.id),
    enabled: Boolean(user) && !demoEnabled,
  });

  const b = query.data;
  const created = demoEnabled
    ? DEMO_PLANS.slice(0, 1).map((p) => ({ ...p, category: { name: p.category_name } }))
    : b?.createdByMe ?? [];
  const joined = demoEnabled
    ? DEMO_PLANS.slice(1, 3).map((p) => ({ ...p, category: { name: p.category_name } }))
    : b?.joinedByMe ?? [];
  const pending = demoEnabled
    ? [
        {
          id: 'demo-req-1',
          plan: DEMO_PLANS[3],
        },
      ]
    : b?.pendingRequests ?? [];
  const saved = demoEnabled
    ? DEMO_PLANS.slice(2, 5).map((p) => ({ ...p, category: { name: p.category_name } }))
    : b?.saved ?? [];
  const past = demoEnabled
    ? DEMO_PLANS.slice(5, 6).map((p) => ({ ...p, status: 'completed', category: { name: p.category_name } }))
    : [...(b?.completed ?? []), ...(b?.cancelled ?? [])];
  const upcoming = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of [...created, ...joined]) {
      if (p?.id && p.status !== 'completed' && p.status !== 'cancelled') map.set(p.id, p);
    }
    return Array.from(map.values()).sort(
      (a, c) => new Date(a.starts_at).getTime() - new Date(c.starts_at).getTime()
    );
  }, [created, joined]);

  if (!user && !demoEnabled) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="calendar-outline"
          title="Your outing hub"
          message="Track upcoming, created, joined, pending, saved, and past plans in one place."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const tabs: Array<{ key: PlanTab; label: string; count: number }> = [
    { key: 'upcoming', label: 'Upcoming', count: upcoming.length },
    { key: 'created', label: 'Created', count: created.length },
    { key: 'joined', label: 'Joined', count: joined.length },
    { key: 'pending', label: 'Pending', count: pending.length },
    { key: 'saved', label: 'Saved', count: saved.length },
    { key: 'past', label: 'Past', count: past.length },
  ];

  const renderPlanCard = (plan: any, isHost: boolean) => (
    <Card key={plan.id} style={styles.card} onPress={() => router.push(`/plans/${plan.id}` as never)}>
      <View style={styles.rowBetween}>
        <Badge label={plan.category?.name ?? 'Activity'} tone="neutral" />
        <Badge
          label={plan.status}
          tone={plan.status === 'open' ? 'success' : plan.status === 'cancelled' ? 'error' : 'neutral'}
        />
      </View>
      <Text style={[typography.h2, { color: theme.text }]}>{plan.title}</Text>
      <Text style={[typography.caption, { color: theme.textSecondary }]}>
        {format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a')} · {plan.venue_name}
      </Text>
      <Text style={[typography.caption, { color: theme.textMuted }]}>
        {plan.current_participants}/{plan.max_participants} confirmed
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
        {isHost ? (
          <Button
            title="Requests & Group"
            size="sm"
            icon="people-outline"
            onPress={() => router.push(`/plans/${plan.id}/interested` as never)}
          />
        ) : null}
        <Button
          title="Chat"
          size="sm"
          variant={isHost ? 'secondary' : 'primary'}
          icon="chatbubbles-outline"
          onPress={() => router.push(`/plans/${plan.id}/chat` as never)}
        />
        <Button
          title="Expenses"
          size="sm"
          variant="outline"
          icon="wallet-outline"
          onPress={() => router.push(`/plans/${plan.id}/expenses` as never)}
        />
      </View>
    </Card>
  );

  return (
    <Screen scroll maxWidth={780} contentContainerStyle={styles.container}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.hero, { color: theme.text }]}>My Plans</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Everything you&apos;re hosting, joining, saving, or waiting on
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {tabs.map((t) => (
          <Chip
            key={t.key}
            label={`${t.label} (${t.count})`}
            selected={tab === t.key}
            onPress={() => setTab(t.key)}
          />
        ))}
      </ScrollView>

      {tab === 'upcoming' ? (
        upcoming.length === 0 ? (
          <EmptyState
            icon="sparkles-outline"
            title="No upcoming plans yet"
            message="Swipe through plans on Explore or start your own outing in under a minute."
            actionLabel="Explore plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          upcoming.map((p: any) => renderPlanCard(p, demoEnabled ? p.id === DEMO_PLANS[0].id : p.host_id === user?.id))
        )
      ) : null}

      {tab === 'created' ? (
        created.length === 0 ? (
          <EmptyState
            icon="add-circle-outline"
            title="You haven't created a plan yet"
            message="Start a bowling night, coffee run, or house hangout and pick your group."
            actionLabel="Create a plan"
            onAction={() => router.push('/(tabs)/create')}
          />
        ) : (
          created.map((p: any) => renderPlanCard(p, true))
        )
      ) : null}

      {tab === 'joined' ? (
        joined.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="No joined plans yet"
            message="Join an open plan on Explore to unlock group chat and polls."
            actionLabel="Explore plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          joined.map((p: any) => renderPlanCard(p, false))
        )
      ) : null}

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <EmptyState
            icon="hourglass-outline"
            title="No pending requests"
            message="Requests awaiting host approval appear here."
          />
        ) : (
          pending.map((req: any) => (
            <Card key={req.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <Badge label="Pending approval" tone="warning" />
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {req.plan?.starts_at ? format(new Date(req.plan.starts_at), 'd MMM · h:mm a') : ''}
                </Text>
              </View>
              <Text style={[typography.h3, { color: theme.text }]}>{req.plan?.title ?? 'Outing'}</Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {req.plan?.venue_name ?? ''}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button
                  title="View plan"
                  size="sm"
                  variant="secondary"
                  onPress={() => req.plan?.id && router.push(`/plans/${req.plan.id}` as never)}
                />
                <Button
                  title="Withdraw"
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    if (demoEnabled || !user) {
                      showAlert('Demo Preview', 'Toggle Demo preview OFF in the sidebar to manage real requests.');
                      return;
                    }
                    try {
                      await withdrawJoinRequest(req.id);
                      queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
                    } catch (e) {
                      showAlert('Error', normalizeError(e));
                    }
                  }}
                />
              </View>
            </Card>
          ))
        )
      ) : null}

      {tab === 'saved' ? (
        saved.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title="No saved plans yet"
            message="Swipe right on any plan in Explore to bookmark it here before joining."
            actionLabel="Swipe plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          saved.map((p: any) => renderPlanCard(p, demoEnabled ? p.id === DEMO_PLANS[0].id : p.host_id === user?.id))
        )
      ) : null}

      {tab === 'past' ? (
        past.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="No past plans yet"
            message="Completed and cancelled outings appear here."
          />
        ) : (
          past.map((p: any) => renderPlanCard(p, demoEnabled ? p.id === DEMO_PLANS[0].id : p.host_id === user?.id))
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 112 },
  card: { gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
