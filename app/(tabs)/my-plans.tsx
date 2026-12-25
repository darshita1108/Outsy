import React, { useMemo, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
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
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { getPlanImageSource } from '../../src/lib/imageSource';
import { showAlert } from '../../src/lib/alert';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { DEMO_PLANS } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

type PlanSectionTab = 'joined' | 'pending' | 'created';

export default function MyPlansScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const joinRequests = useOutseeStore((s) => s.joinRequests);
  const createdPlansLocal = useOutseeStore((s) => s.createdPlans);
  const hostIncomingRequests = useOutseeStore((s) => s.hostIncomingRequests);
  const interestedPlanIds = useOutseeStore((s) => s.interestedPlanIds);
  const withdrawLocal = useOutseeStore((s) => s.withdrawJoinRequestLocal);

  const [tab, setTab] = useState<PlanSectionTab>('created');

  const query = useQuery({
    queryKey: ['my-plans', user?.id],
    queryFn: () => fetchMyPlansBuckets(user!.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });

  const b = query.data;

  // Strictly separate: Created by Me, Joined Plans, Pending Requests.
  // NEVER include Interested-only plans in My Plans!
  const created = useMemo(() => {
    const liveCreated = b?.createdByMe ?? [];
    if (demoEnabled) return createdPlansLocal;
    const seen = new Set(liveCreated.map((p: any) => p.id));
    return [...createdPlansLocal.filter((p) => !seen.has(p.id)), ...liveCreated];
  }, [demoEnabled, createdPlansLocal, b?.createdByMe]);

  const joined = useMemo(() => {
    const allLocal = [...createdPlansLocal, ...DEMO_PLANS];
    if (demoEnabled) {
      return Object.values(joinRequests)
        .filter((r) => r.status === 'accepted')
        .map((r) => allLocal.find((p) => p.id === r.planId))
        .filter(Boolean);
    }
    return b?.joinedByMe ?? [];
  }, [demoEnabled, joinRequests, createdPlansLocal, b?.joinedByMe]);

  const pending = useMemo(() => {
    const allLocal = [...createdPlansLocal, ...DEMO_PLANS];
    if (demoEnabled) {
      return Object.values(joinRequests)
        .filter((r) => r.status === 'pending' || r.status === 'declined' || r.status === 'withdrawn')
        .sort((a, c) => new Date(c.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .map((r) => ({
          id: r.id,
          planId: r.planId,
          status: r.status,
          message: r.message,
          plan: allLocal.find((p) => p.id === r.planId) ?? null,
        }))
        .filter((r) => r.plan);
    }
    return (b?.pendingRequests ?? []).map((r: any) => ({
      id: r.id,
      planId: r.plan?.id ?? r.plan_id,
      status: r.status ?? 'pending',
      message: r.note,
      plan: r.plan,
    }));
  }, [demoEnabled, joinRequests, createdPlansLocal, b?.pendingRequests]);

  if (!user && !demoEnabled) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="calendar-outline"
          title="Your plans live here"
          message="Sign in to track plans you’ve created, joined, or requested to join."
          actionLabel="Log In"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const tabs: Array<{ key: PlanSectionTab; label: string; count: number }> = [
    { key: 'created', label: 'Created by Me', count: created.length },
    { key: 'joined', label: 'Joined', count: joined.length },
    { key: 'pending', label: 'Pending Requests', count: pending.filter((r) => r.status === 'pending').length },
  ];

  const renderPlanCard = (plan: any, isHost: boolean) => {
    const incomingReqs = hostIncomingRequests[plan.id] ?? [];
    const pendingCount = incomingReqs.filter((r) => r.status === 'pending').length;
    const acceptedCount = Math.max(0, (plan.current_participants ?? 1) - 1);
    const savedCount = interestedPlanIds.includes(plan.id) ? 1 : 0;
    const isCancelled = plan.status === 'cancelled' || plan.display_status === 'cancelled';
    const isFull = !isCancelled && (plan.available_spots ?? plan.max_participants - plan.current_participants) <= 0;

    return (
      <Card
        key={plan.id}
        style={styles.card}
        onPress={() => router.push((isHost ? `/plans/${plan.id}/manage` : `/plans/${plan.id}`) as never)}
      >
        <View style={styles.cardTopRow}>
          <Image
            source={getPlanImageSource({
              cover_image_url: plan.cover_image_url,
              category_slug: plan.category_slug ?? plan.category?.slug,
              category_name: plan.category_name ?? plan.category?.name,
              title: plan.title,
            })}
            style={styles.thumb}
            resizeMode="cover"
          />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={styles.rowBetween}>
              <Badge
                label={
                  isCancelled
                    ? 'Cancelled'
                    : isFull
                    ? 'Full'
                    : isHost
                    ? 'Active'
                    : 'Joined'
                }
                tone={
                  isCancelled
                    ? 'error'
                    : isFull
                    ? 'warning'
                    : isHost
                    ? 'primary'
                    : 'success'
                }
              />
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                {acceptedCount} accepted
              </Text>
            </View>
            <Text style={[typography.h2, { color: theme.text }]} numberOfLines={1}>
              {plan.title}
            </Text>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>
              {format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a')}
            </Text>
            <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
              {plan.area ?? plan.venue_name}, {plan.city}
            </Text>
          </View>
        </View>

        {isHost ? (
          <View style={[styles.metricsStrip, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[typography.micro, { color: theme.textSecondary }]}>
              {savedCount} Interested
            </Text>
            <Text style={[typography.micro, { color: pendingCount > 0 ? theme.coral : theme.textSecondary }]}>
              {pendingCount} Pending
            </Text>
            <Text style={[typography.micro, { color: theme.textSecondary }]}>
              {acceptedCount} Accepted
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
          {isHost ? (
            <>
              <Button
                title="Manage Plan"
                size="sm"
                icon="settings-outline"
                onPress={() => router.push(`/plans/${plan.id}/manage` as never)}
              />
              <Button
                title="View Details"
                size="sm"
                variant="outline"
                onPress={() => router.push(`/plans/${plan.id}` as never)}
              />
            </>
          ) : (
            <>
              <Button
                title="View Plan"
                size="sm"
                variant="outline"
                onPress={() => router.push(`/plans/${plan.id}` as never)}
              />
              <Button
                title="Group Chat"
                size="sm"
                icon="chatbubble-ellipses-outline"
                onPress={() => router.push(`/plans/${plan.id}/chat` as never)}
              />
            </>
          )}
        </View>
      </Card>
    );
  };

  return (
    <Screen scroll maxWidth={780} contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[typography.display, { color: theme.text }]}>My Plans</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Plans you created, joined, or requested to join — saved plans live in Interested.
          </Text>
        </View>
        <Pressable
          onPress={() => router.push('/(tabs)/create')}
          accessibilityRole="button"
          accessibilityLabel="Create Plan"
          style={({ pressed }) => [
            styles.createHeroBtn,
            {
              backgroundColor: theme.primary,
              opacity: pressed ? 0.88 : 1,
            },
            shadows.card,
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <View style={styles.createPlusDot}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
          </View>
          <Text style={[styles.createHeroLabel, { color: theme.primaryText }]}>Create Plan</Text>
        </Pressable>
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

      {tab === 'joined' ? (
        joined.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="No joined plans yet"
            message="Once an organizer accepts your request, the plan and its group chat appear right here."
            actionLabel="Discover plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          joined.map((p: any) => renderPlanCard(p, false))
        )
      ) : null}

      {tab === 'pending' ? (
        pending.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="No join requests yet"
            message="Open Plan Details on any plan and tap Request to Join when you’re ready."
            actionLabel="Discover plans"
            onAction={() => router.push('/(tabs)/explore')}
          />
        ) : (
          pending.map((req) => (
            <Card key={req.id} style={styles.card}>
              <View style={styles.cardTopRow}>
                <Image
                  source={getPlanImageSource({
                    cover_image_url: req.plan?.cover_image_url,
                    category_slug: req.plan?.category_slug ?? req.plan?.category?.slug,
                    category_name: req.plan?.category_name ?? req.plan?.category?.name,
                    title: req.plan?.title,
                  })}
                  style={styles.thumb}
                  resizeMode="cover"
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.rowBetween}>
                    <Badge
                      label={
                        req.status === 'pending'
                          ? 'Pending'
                          : req.status === 'declined'
                          ? 'Not selected'
                          : 'Withdrawn'
                      }
                      tone={
                        req.status === 'pending'
                          ? 'warning'
                          : 'neutral'
                      }
                    />
                    <Text style={[typography.micro, { color: theme.textMuted }]}>
                      {req.plan?.starts_at
                        ? format(new Date(req.plan.starts_at), 'd MMM · h:mm a')
                        : ''}
                    </Text>
                  </View>
                  <Text style={[typography.h3, { color: theme.text }]}>
                    {req.plan?.title ?? 'Plan'}
                  </Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {req.plan?.area ?? req.plan?.venue_name ?? ''}
                  </Text>
                  {req.message ? (
                    <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={2}>
                      &ldquo;{req.message}&rdquo;
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button
                  title="View Plan"
                  size="sm"
                  variant="secondary"
                  onPress={() => req.planId && router.push(`/plans/${req.planId}` as never)}
                />
                {req.status === 'pending' ? (
                  <Button
                    title="Withdraw"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      if (demoEnabled || !user || !isSupabaseConfigured) {
                        withdrawLocal(req.planId);
                        return;
                      }
                      try {
                        await withdrawJoinRequest(req.id);
                        withdrawLocal(req.planId);
                        queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
                      } catch (e) {
                        showAlert('Error', normalizeError(e));
                      }
                    }}
                  />
                ) : null}
              </View>
            </Card>
          ))
        )
      ) : null}

      {tab === 'created' ? (
        created.length === 0 ? (
          <EmptyState
            icon="add-circle-outline"
            title="You haven’t created a plan yet"
            message="Host a dinner, cafe hangout, movie night, or weekend trip and choose your group."
            actionLabel="Create a Plan"
            onAction={() => router.push('/(tabs)/create')}
          />
        ) : (
          created.map((p: any) => renderPlanCard(p, true))
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 108 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  card: { gap: 8 },
  cardTopRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  thumb: { width: 72, height: 72, borderRadius: radius.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  metricsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.md,
  },
  createHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  createPlusDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#E7795D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createHeroLabel: {
    fontFamily: fontFamilies.headingSemi,
    fontSize: 13.5,
  },
});
