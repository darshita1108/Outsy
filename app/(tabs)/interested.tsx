import React, { useMemo } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Avatar, Badge, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { toggleSavePlan } from '../../src/services/planService';
import { isSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { formatMinorCurrency } from '../../src/lib/expenseEngine';
import { getPlanImageSource } from '../../src/lib/imageSource';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { DEMO_PLANS, getDemoPlanDisplayStatus, type DemoPlan } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function InterestedScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const interestedIds = useOutseeStore((s) => s.interestedPlanIds);
  const removeInterested = useOutseeStore((s) => s.removeInterested);
  const joinRequests = useOutseeStore((s) => s.joinRequests);
  const createdPlans = useOutseeStore((s) => s.createdPlans);

  const liveQuery = useQuery({
    queryKey: ['saved-plans-full', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data } = await supabase
        .from('saved_plans')
        .select('plan:plans(*, category:activity_categories(*), host:profiles!plans_host_id_fkey(*))')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      return (data ?? []).map((r: any) => r.plan).filter(Boolean);
    },
    enabled: isSupabaseConfigured && Boolean(user) && !demoEnabled,
  });

  const savedPlans = useMemo(() => {
    const allLocal = [...createdPlans, ...DEMO_PLANS];
    if (demoEnabled) {
      const unique = Array.from(new Set(interestedIds));
      return unique
        .map((id) => allLocal.find((p) => p.id === id))
        .filter((p): p is DemoPlan => Boolean(p));
    }
    const live = liveQuery.data ?? [];
    const seen = new Set(live.map((p: any) => p.id));
    const localSaved = interestedIds
      .filter((id) => !seen.has(id))
      .map((id) => createdPlans.find((p) => p.id === id))
      .filter((p): p is DemoPlan => Boolean(p));
    return [...localSaved, ...live];
  }, [demoEnabled, interestedIds, createdPlans, liveQuery.data]);

  const handleRemove = async (planId: string) => {
    removeInterested(planId);
    if (user && isSupabaseConfigured && !planId.startsWith('demo-')) {
      try {
        await toggleSavePlan(user.id, planId, true);
        queryClient.invalidateQueries({ queryKey: ['saved-plans-full', user.id] });
        queryClient.invalidateQueries({ queryKey: ['saved-ids', user.id] });
      } catch {
        // Already removed optimistically
      }
    }
  };

  return (
    <Screen scroll maxWidth={960} contentContainerStyle={[styles.container, isWide && { paddingBottom: 64 }]}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[typography.display, { color: theme.text }]}>Interested</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Plans you&apos;ve saved for later. Saving a plan never sends a join request.
          </Text>
        </View>
        {savedPlans.length > 0 ? (
          <View style={[styles.countPill, { backgroundColor: theme.sage }]}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              {savedPlans.length} saved
            </Text>
          </View>
        ) : null}
      </View>

      {savedPlans.length === 0 ? (
        <EmptyState
          icon="heart-outline"
          title="No saved plans yet"
          message="Swipe right or tap Interested on any plan in Discover to save it here for later. It won’t notify the host or send a join request."
          actionLabel="Explore Discover"
          onAction={() => router.push('/(tabs)/explore')}
        />
      ) : (
        <View style={[styles.grid, isWide && styles.gridWide]}>
          {savedPlans.map((plan: any) => {
            const isDemo = Boolean(plan.id?.startsWith?.('demo-') || plan.id?.startsWith?.('user-plan-'));
            const status = isDemo
              ? getDemoPlanDisplayStatus(plan as DemoPlan)
              : plan.status === 'cancelled'
              ? 'cancelled'
              : plan.status === 'completed' || new Date(plan.starts_at).getTime() < Date.now()
              ? 'expired'
              : (plan.available_spots ?? plan.max_participants - plan.current_participants) <= 0
              ? 'full'
              : (plan.available_spots ?? plan.max_participants - plan.current_participants) <= 2
              ? 'almost_full'
              : 'active';

            const spotsLeft = Math.max(
              0,
              plan.available_spots ?? plan.max_participants - plan.current_participants
            );
            const categoryLabel = plan.category_name ?? plan.category?.name ?? 'Experience';
            const hostName = plan.host_name ?? plan.host?.full_name ?? 'OUTSY Host';
            const hostFirst = hostName.split(/\s+/)[0];
            const hostAvatar = plan.host_avatar_url ?? plan.host?.avatar_url;
            const hostVerified = Boolean(plan.host_identity_verified ?? plan.host?.identity_verified);
            const budgetLabel =
              plan.budget_range_label ??
              (plan.estimated_budget_minor > 0
                ? `${formatMinorCurrency(plan.estimated_budget_minor, plan.currency || 'INR')} per person`
                : 'Not specified');
            const reqStatus = joinRequests[plan.id]?.status;

            const statusBadge =
              status === 'cancelled'
                ? { label: 'Cancelled', tone: 'error' as const }
                : status === 'expired'
                ? { label: 'Expired', tone: 'neutral' as const }
                : status === 'full'
                ? { label: 'Full', tone: 'warning' as const }
                : status === 'almost_full'
                ? { label: `${spotsLeft} spots left`, tone: 'accent' as const }
                : { label: `${spotsLeft} spots left`, tone: 'success' as const };

            return (
              <Card
                key={plan.id}
                style={[styles.card, isWide && { width: '48.8%' }]}
              >
                <Pressable
                  onPress={() => router.push(`/plans/${plan.id}` as never)}
                  style={styles.coverWrap}
                >
                  <Image
                    source={getPlanImageSource({
                      cover_image_url: plan.cover_image_url,
                      category_slug: plan.category_slug ?? plan.category?.slug,
                      category_name: categoryLabel,
                      title: plan.title,
                    })}
                    style={styles.coverImg}
                    resizeMode="cover"
                  />
                  <View style={styles.coverTopRow}>
                    <View style={styles.catOverlay}>
                      <Text style={styles.catOverlayText}>{categoryLabel}</Text>
                    </View>
                    <Badge label={statusBadge.label} tone={statusBadge.tone} />
                  </View>
                </Pressable>

                <View style={styles.body}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={[typography.h2, { color: theme.text, flex: 1 }]} numberOfLines={1}>
                      {plan.title}
                    </Text>
                    {reqStatus === 'pending' ? (
                      <Badge label="Pending" tone="warning" />
                    ) : reqStatus === 'accepted' ? (
                      <Badge label="Joined" tone="success" />
                    ) : null}
                  </View>

                  <View style={styles.metaRow}>
                    <Ionicons name="calendar-outline" size={14} color={theme.textMuted} />
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {format(new Date(plan.starts_at), 'EEE, d MMM · h:mm a')}
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <Ionicons name="location-outline" size={14} color={theme.textMuted} />
                    <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={1}>
                      {plan.area ?? plan.venue_name}, {plan.city}
                      {plan.distance_km != null ? ` · ${plan.distance_km.toFixed(0)} km away` : ''}
                    </Text>
                  </View>

                  <View style={styles.metaRow}>
                    <Ionicons name="wallet-outline" size={14} color={theme.textMuted} />
                    <Text style={[typography.captionStrong, { color: theme.text }]}>
                      {budgetLabel}
                    </Text>
                  </View>

                  <View style={[styles.hostBar, { borderTopColor: theme.border }]}>
                    <Avatar uri={hostAvatar} name={hostName} size={28} />
                    <Text style={[typography.captionStrong, { color: theme.text }]}>
                      {hostFirst}
                      {plan.host_age ? `, ${plan.host_age}` : ''}
                    </Text>
                    {hostVerified ? (
                      <Ionicons name="checkmark-circle" size={14} color="#2E6A47" />
                    ) : null}
                    <Text style={[typography.micro, { color: theme.textMuted, marginLeft: 'auto' }]}>
                      {plan.current_participants} joining
                    </Text>
                  </View>

                  <View style={styles.actionsRow}>
                    <Button
                      title="View Details"
                      size="sm"
                      onPress={() => router.push(`/plans/${plan.id}` as never)}
                      style={{ flex: 1.4 }}
                    />
                    <Pressable
                      onPress={() => handleRemove(plan.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${plan.title} from Interested`}
                      style={({ pressed }) => [
                        styles.removeBtn,
                        {
                          borderColor: theme.borderStrong,
                          backgroundColor: theme.surfaceMuted,
                          opacity: pressed ? 0.75 : 1,
                        },
                        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                      ]}
                    >
                      <Ionicons name="heart-dislike-outline" size={16} color={theme.textSecondary} />
                      <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
                        Remove
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 108 },
  header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  countPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full },
  grid: { gap: spacing.md },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { padding: 0, overflow: 'hidden', ...shadows.card },
  coverWrap: { height: 170, width: '100%', position: 'relative' },
  coverImg: { width: '100%', height: '100%' },
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  coverTopRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catOverlay: {
    backgroundColor: 'rgba(36, 33, 32, 0.76)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  catOverlayText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    color: '#FAF6F1',
  },
  body: { padding: spacing.lg, gap: 7 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  hostBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
  },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  removeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 36,
  },
});
