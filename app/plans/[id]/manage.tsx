import React, { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, formatDistanceToNow } from 'date-fns';
import { Avatar, Badge, Button, Card, EmptyState, Screen } from '../../../src/components/ui';
import {
  cancelPlan,
  fetchJoinRequests,
  fetchPlanDetail,
  leaveOrRemoveParticipant,
  reviewJoinRequest,
} from '../../../src/services/planService';
import { DEMO_PEOPLE } from '../../../src/data/demoData';
import { trackEvent } from '../../../src/lib/analytics';
import { getPlanImageSource } from '../../../src/lib/imageSource';
import { calculatePlanSpots } from '../../../src/lib/planMath';
import { sharePlan } from '../../../src/lib/share';
import { isSupabaseConfigured, normalizeError } from '../../../src/lib/supabase';
import { Alert } from '../../../src/lib/alert';
import { useAuthStore } from '../../../src/store/authStore';
import { useOutseeStore } from '../../../src/store/outseeStore';
import { useTheme } from '../../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../../src/theme/tokens';

export default function ManagePlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const outsee = useOutseeStore();

  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const flash = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg((c) => (c === msg ? null : c)), 2800);
  };

  const localPlan = useMemo(
    () => (id ? outsee.createdPlans.find((p) => p.id === id) ?? null : null),
    [id, outsee.createdPlans]
  );

  const detailQuery = useQuery({
    queryKey: ['plan-detail', id, user?.id],
    queryFn: () => fetchPlanDetail(id!, user?.id),
    enabled: Boolean(id && user && !localPlan && isSupabaseConfigured),
  });
  const requestsQuery = useQuery({
    queryKey: ['plan-requests', id],
    queryFn: () => fetchJoinRequests(id!),
    enabled: Boolean(id && user && !localPlan && isSupabaseConfigured),
  });

  const refreshLive = () => {
    queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['plan-requests', id] });
    queryClient.invalidateQueries({ queryKey: ['my-plans'] });
    queryClient.invalidateQueries({ queryKey: ['explore-plans'] });
  };

  // Unified plan model for local canonical created plans & live Supabase plans
  const isLocal = Boolean(localPlan);
  const livePlan = detailQuery.data?.plan;
  const planTitle = localPlan?.title ?? livePlan?.title ?? '';
  const planStartsAt = localPlan?.starts_at ?? livePlan?.starts_at ?? null;
  const planCity = localPlan?.city ?? livePlan?.city ?? '';
  const planArea = localPlan?.area ?? localPlan?.venue_name ?? livePlan?.area ?? livePlan?.venue_name ?? '';
  const planStatus = localPlan?.status ?? livePlan?.status ?? 'open';
  const planMax = localPlan?.max_participants ?? livePlan?.max_participants ?? 4;
  const planCurrent = localPlan?.current_participants ?? livePlan?.current_participants ?? 1;
  const isCancelled = planStatus === 'cancelled' || localPlan?.display_status === 'cancelled';
  const privateAddress = localPlan ? outsee.privateAddresses[localPlan.id] ?? null : null;

  const hasAccess = isLocal || Boolean(livePlan && livePlan.host_id === user?.id);

  if (!hasAccess) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Host access only"
          message="Only the plan creator can manage requests, participants, and settings."
          actionLabel="Back to My Plans"
          onAction={() => router.replace('/(tabs)/my-plans')}
        />
      </Screen>
    );
  }

  const incomingLocalReqs = localPlan ? outsee.hostIncomingRequests[localPlan.id] ?? [] : [];
  const pendingRequests = isLocal
    ? incomingLocalReqs.filter((r) => r.status === 'pending')
    : (requestsQuery.data ?? [])
        .filter((r) => r.status === 'pending')
        .map((r) => ({
          id: r.id,
          planId: r.plan_id,
          requesterId: r.user_id,
          requesterName: r.profile?.full_name || 'Member',
          requesterAge: r.profile?.birth_year ? new Date().getFullYear() - r.profile.birth_year : null,
          requesterAvatar: r.profile?.avatar_url ?? null,
          requesterBio: r.profile?.bio ?? null,
          requesterVerified: Boolean(r.profile?.identity_verified),
          message: r.note ?? undefined,
          status: 'pending' as const,
          createdAt: r.created_at,
          updatedAt: r.created_at,
        }));

  const participants = isLocal
    ? localPlan!.participants_preview.map((p) => ({
        userId: p.id,
        name: p.full_name,
        avatar: p.avatar_url,
        isHost: p.id === localPlan!.host_id,
      }))
    : (detailQuery.data?.participants ?? []).map((p) => ({
        userId: p.user_id,
        name: p.profile?.full_name || 'Member',
        avatar: p.profile?.avatar_url ?? null,
        isHost: p.role === 'host',
      }));

  const spots = calculatePlanSpots({
    maxParticipants: planMax,
    currentParticipants: planCurrent,
    pendingRequests: pendingRequests.length,
  });

  // Strictly separate Interested saves from Join Requests!
  const interestedCount = localPlan
    ? outsee.interestedPlanIds.includes(localPlan.id)
      ? 1
      : 0
    : 0;

  const handleShare = async () => {
    if (!id || !planStartsAt) return;
    trackEvent('plan_shared', { planId: id });
    const res = await sharePlan({
      id,
      title: planTitle,
      starts_at: planStartsAt,
      venue_name: planArea,
      city: planCity,
    });
    if (res === 'copied') flash('Plan link copied to clipboard!');
    else if (res === 'shared') flash('Shared plan!');
  };

  const handleAccept = async (reqId: string, name: string) => {
    if (!spots.canAcceptOneMore) {
      flash('Plan is full — no spots remaining.');
      return;
    }
    if (isLocal && localPlan) {
      const res = outsee.acceptIncomingRequest(localPlan.id, reqId);
      if (!res.ok) {
        Alert.alert('Cannot accept', res.error);
        return;
      }
      trackEvent('plan_join_request_accepted', { planId: localPlan.id });
      flash(`${name.split(/\s+/)[0]} accepted! Group chat updated.`);
      return;
    }
    try {
      await reviewJoinRequest(reqId, 'approved');
      trackEvent('plan_join_request_accepted', { planId: id });
      refreshLive();
      flash(`${name.split(/\s+/)[0]} accepted!`);
    } catch (e) {
      Alert.alert('Cannot accept', normalizeError(e));
    }
  };

  const handleDecline = async (reqId: string, name: string) => {
    if (isLocal && localPlan) {
      outsee.declineIncomingRequest(localPlan.id, reqId);
      trackEvent('plan_join_request_declined', { planId: localPlan.id });
      flash(`Declined ${name.split(/\s+/)[0]}'s request.`);
      return;
    }
    try {
      await reviewJoinRequest(reqId, 'rejected');
      trackEvent('plan_join_request_declined', { planId: id });
      refreshLive();
      flash('Request declined.');
    } catch (e) {
      Alert.alert('Error', normalizeError(e));
    }
  };

  const handleRemoveParticipant = (userId: string, name: string) => {
    Alert.alert(
      `Remove ${name.split(/\s+/)[0]}?`,
      'They will be removed from this plan and their spot will reopen.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (isLocal && localPlan) {
              outsee.removeAcceptedParticipant(localPlan.id, userId);
              trackEvent('plan_participant_removed', { planId: localPlan.id });
              flash(`${name.split(/\s+/)[0]} removed and spot reopened.`);
              return;
            }
            try {
              await leaveOrRemoveParticipant(id!, userId, true);
              trackEvent('plan_participant_removed', { planId: id });
              refreshLive();
              flash('Participant removed.');
            } catch (e) {
              Alert.alert('Error', normalizeError(e));
            }
          },
        },
      ]
    );
  };

  const handleCancelPlan = () => {
    Alert.alert(
      'Are you sure you want to cancel this plan?',
      'Accepted participants and pending requests will be notified. The plan will be removed from Discover.',
      [
        { text: 'Keep plan', style: 'cancel' },
        {
          text: 'Cancel plan',
          style: 'destructive',
          onPress: async () => {
            if (isLocal && localPlan) {
              outsee.cancelCreatedPlan(localPlan.id);
              trackEvent('create_plan_cancelled', { planId: localPlan.id });
              flash('Plan cancelled and removed from Discover.');
              return;
            }
            try {
              await cancelPlan(id!, 'Cancelled by host');
              trackEvent('create_plan_cancelled', { planId: id });
              refreshLive();
              flash('Plan cancelled.');
            } catch (e) {
              Alert.alert('Error', normalizeError(e));
            }
          },
        },
      ]
    );
  };

  // Preview helper so host can exercise Accept / Decline / Full states end-to-end without a second account
  const handleSimulateRequest = () => {
    if (!localPlan) return;
    const usedIds = new Set(incomingLocalReqs.map((r) => r.requesterId));
    const candidate = DEMO_PEOPLE.find((p) => !usedIds.has(p.id)) ?? DEMO_PEOPLE[0];
    outsee.addIncomingJoinRequest(localPlan.id, {
      requesterId: `${candidate.id}-${Date.now().toString().slice(-3)}`,
      requesterName: candidate.full_name,
      requesterAge: candidate.birth_year ? new Date().getFullYear() - candidate.birth_year : 26,
      requesterAvatar: candidate.avatar_url,
      requesterBio: candidate.bio,
      requesterVerified: candidate.identity_verified,
      message: 'Hey! This plan looks awesome — would love to join!',
    });
    flash(`Preview request added from ${candidate.full_name.split(/\s+/)[0]}`);
  };

  return (
    <Screen scroll maxWidth={780} contentContainerStyle={styles.container}>
      <View style={styles.headerBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/my-plans'))}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>Manage Plan</Text>
        </View>
      </View>

      {actionMsg ? (
        <View style={[styles.toastBar, { backgroundColor: theme.sage }]}>
          <Ionicons name="checkmark-circle" size={16} color={theme.success} />
          <Text style={[typography.captionStrong, { color: theme.text }]}>{actionMsg}</Text>
        </View>
      ) : null}

      {/* Plan Summary Card */}
      <Card style={styles.heroCard}>
        <Image
          source={getPlanImageSource({
            cover_image_url: localPlan?.cover_image_url ?? livePlan?.cover_image_url,
            category_slug: localPlan?.category_slug ?? livePlan?.category?.slug,
            category_name: localPlan?.category_name ?? livePlan?.category?.name,
            title: planTitle,
          })}
          style={styles.heroImg}
          resizeMode="cover"
        />
        <View style={{ padding: spacing.lg, gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Badge
              label={
                isCancelled ? 'Cancelled' : spots.isFull ? 'Full' : 'Active'
              }
              tone={
                isCancelled ? 'error' : spots.isFull ? 'warning' : 'success'
              }
            />
            {localPlan?.is_private_venue ? (
              <Badge label="Address private" tone="neutral" icon="lock-closed-outline" />
            ) : null}
          </View>
          <Text style={[typography.h1, { color: theme.text }]}>{planTitle}</Text>
          {planStartsAt ? (
            <Text style={[typography.caption, { color: theme.textSecondary }]}>
              {format(new Date(planStartsAt), 'EEEE, d MMM · h:mm a')}
            </Text>
          ) : null}
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Public locality: {planArea}, {planCity}
          </Text>
          {privateAddress ? (
            <View style={[styles.privateBox, { backgroundColor: theme.blush }]}>
              <Ionicons name="lock-closed" size={14} color={theme.text} />
              <Text style={[typography.micro, { color: theme.text, flex: 1 }]}>
                Private address (only visible to you &amp; accepted participants): {privateAddress}
              </Text>
            </View>
          ) : null}

          <View style={styles.actionRow}>
            {!isCancelled ? (
              <Button
                title="Edit Plan"
                size="sm"
                variant="outline"
                icon="create-outline"
                onPress={() => router.push(`/plans/${id}/edit` as never)}
              />
            ) : null}
            <Button
              title="Share Plan"
              size="sm"
              variant="secondary"
              icon="share-outline"
              onPress={handleShare}
            />
            <Button
              title="Group Chat"
              size="sm"
              icon="chatbubble-ellipses-outline"
              onPress={() => router.push(`/plans/${id}/chat` as never)}
            />
            {!isCancelled ? (
              <Button
                title="Cancel Plan"
                size="sm"
                variant="danger"
                onPress={handleCancelPlan}
              />
            ) : null}
          </View>
        </View>
      </Card>

      {/* Separate Overview Metrics (Interested != Pending != Accepted!) */}
      <View style={styles.metricsGrid}>
        <MetricTile label="Interested" value={interestedCount} sub="Saved only" />
        <MetricTile label="Pending Requests" value={pendingRequests.length} sub="Need review" accent />
        <MetricTile label="Accepted" value={spots.acceptedGuests} sub="Confirmed guests" />
        <MetricTile label="Spots Left" value={spots.spotsRemaining} sub={`of ${spots.additionalCapacity}`} />
      </View>

      {/* Pending Join Requests */}
      <Card style={{ gap: spacing.md }}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h2, { color: theme.text }]}>
              Join Requests ({pendingRequests.length})
            </Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              Only explicit join requests appear here — never Interested saves.
            </Text>
          </View>
          {isLocal && !isCancelled ? (
            <Pressable
              onPress={handleSimulateRequest}
              style={[
                styles.simBtn,
                { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Text style={[typography.micro, { color: theme.textSecondary }]}>+ Test Request</Text>
            </Pressable>
          ) : null}
        </View>

        {spots.isFull && pendingRequests.length > 0 ? (
          <View style={[styles.warnBox, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="alert-circle-outline" size={16} color={theme.warning} />
            <Text style={[typography.caption, { color: theme.text, flex: 1 }]}>
              Your plan is full. Accept is disabled until you increase spots or remove a participant.
            </Text>
          </View>
        ) : null}

        {pendingRequests.length === 0 ? (
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            No pending join requests right now.
          </Text>
        ) : (
          pendingRequests.map((req) => (
            <View key={req.id} style={[styles.personCard, { borderTopColor: theme.border }]}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <Avatar uri={req.requesterAvatar} name={req.requesterName} size={46} />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={[typography.bodyStrong, { color: theme.text }]}>
                      {req.requesterName}
                      {req.requesterAge ? `, ${req.requesterAge}` : ''}
                    </Text>
                    {req.requesterVerified ? (
                      <Ionicons name="checkmark-circle" size={14} color="#2E6A47" />
                    ) : null}
                    <Text style={[typography.micro, { color: theme.textMuted, marginLeft: 'auto' }]}>
                      {formatDistanceToNow(new Date(req.createdAt), { addSuffix: true })}
                    </Text>
                  </View>
                  {req.requesterBio ? (
                    <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={2}>
                      {req.requesterBio}
                    </Text>
                  ) : null}
                  {req.message ? (
                    <Text style={[typography.body, { color: theme.text, marginTop: 4 }]}>
                      &ldquo;{req.message}&rdquo;
                    </Text>
                  ) : null}
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button
                  title="View Profile"
                  size="sm"
                  variant="ghost"
                  onPress={() => router.push(`/profile/${req.requesterId}` as never)}
                />
                <Button
                  title="Decline"
                  size="sm"
                  variant="outline"
                  onPress={() => handleDecline(req.id, req.requesterName)}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Accept"
                  size="sm"
                  disabled={!spots.canAcceptOneMore || isCancelled}
                  onPress={() => handleAccept(req.id, req.requesterName)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ))
        )}
      </Card>

      {/* Accepted Participants */}
      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h2, { color: theme.text }]}>
          Participants ({participants.length})
        </Text>
        {participants.map((p) => (
          <View key={p.userId} style={[styles.participantRow, { borderTopColor: theme.border }]}>
            <Avatar uri={p.avatar} name={p.name} size={40} />
            <Pressable
              onPress={() => router.push(`/profile/${p.userId}` as never)}
              style={{ flex: 1 }}
            >
              <Text style={[typography.bodyStrong, { color: theme.text }]}>{p.name}</Text>
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                {p.isHost ? 'Host' : 'Accepted participant'}
              </Text>
            </Pressable>
            {p.isHost ? (
              <Badge label="Host" tone="primary" />
            ) : (
              <Button
                title="Remove"
                size="sm"
                variant="outline"
                onPress={() => handleRemoveParticipant(p.userId, p.name)}
              />
            )}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

function MetricTile({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: number;
  sub: string;
  accent?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.metricTile, { backgroundColor: theme.surface, borderColor: theme.border }, shadows.card]}>
      <Text style={[typography.hero, { color: accent && value > 0 ? theme.coral : theme.text }]}>
        {value}
      </Text>
      <Text style={[typography.captionStrong, { color: theme.text }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[typography.micro, { color: theme.textMuted }]}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 108 },
  headerBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  heroCard: { padding: 0, overflow: 'hidden', ...shadows.card },
  heroImg: { width: '100%', height: 170 },
  privateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
  },
  actionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricTile: {
    flex: 1,
    minWidth: '45%',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: 2,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  simBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  personCard: {
    gap: 8,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
});
