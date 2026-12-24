import { themedStyles } from '../../../src/theme/themedStyles';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Badge, Button, Card, EmptyState, Screen } from '../../../src/components/ui';
import {
  cancelPlan,
  completePlan,
  fetchJoinRequests,
  fetchPlanDetail,
  inviteFriendToPlan,
  leaveOrRemoveParticipant,
  reviewJoinRequest,
  updatePlan,
} from '../../../src/services/planService';
import { confirmAttendance, fetchFriendsAndRequests } from '../../../src/services/socialSafetyService';
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { colors, spacing, typography } from '../../../src/theme/tokens';

export default function ManagePlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const detailQuery = useQuery({
    queryKey: ['plan-detail', id, user?.id],
    queryFn: () => fetchPlanDetail(id!, user?.id),
    enabled: Boolean(id && user),
  });
  const requestsQuery = useQuery({
    queryKey: ['plan-requests', id],
    queryFn: () => fetchJoinRequests(id!),
    enabled: Boolean(id && user),
  });
  const friendsQuery = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: () => fetchFriendsAndRequests(user!.id),
    enabled: Boolean(user),
  });

  const plan = detailQuery.data?.plan;
  const participants = detailQuery.data?.participants ?? [];
  const pending = (requestsQuery.data ?? []).filter((r) => r.status === 'pending');

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['plan-requests', id] });
    queryClient.invalidateQueries({ queryKey: ['my-plans'] });
  };

  if (!plan || plan.host_id !== user?.id) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Host access only"
          message="Only the outing host can manage requests and participants."
        />
      </Screen>
    );
  }

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.title}>{plan.title}</Text>
        <Badge label={`Status: ${plan.status}`} tone="primary" />
        <Text style={styles.meta}>
          {plan.current_participants}/{plan.max_participants} participants
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          <Button
            title="Interested & Group Builder"
            size="sm"
            variant="accent"
            icon="people"
            onPress={() => router.push(`/plans/${plan.id}/interested`)}
          />
          <Button
            title="Edit plan"
            size="sm"
            variant="secondary"
            onPress={() => router.push(`/plans/${plan.id}/edit`)}
          />
          {plan.status === 'open' ? (
            <Button
              title="Close joining"
              size="sm"
              variant="outline"
              onPress={async () => {
                await updatePlan(plan.id, { status: 'closed' });
                refresh();
              }}
            />
          ) : plan.status === 'closed' && plan.current_participants < plan.max_participants ? (
            <Button
              title="Reopen spots"
              size="sm"
              variant="secondary"
              onPress={async () => {
                await updatePlan(plan.id, { status: 'open' });
                refresh();
              }}
            />
          ) : null}
          {plan.status !== 'completed' && plan.status !== 'cancelled' ? (
            <>
              <Button
                title="Mark completed"
                size="sm"
                variant="primary"
                onPress={async () => {
                  await completePlan(plan.id);
                  refresh();
                }}
              />
              <Button
                title="Cancel outing"
                size="sm"
                variant="danger"
                onPress={() =>
                  Alert.alert('Cancel outing?', 'Participants will be notified and chat becomes read-only.', [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Cancel outing',
                      style: 'destructive',
                      onPress: async () => {
                        await cancelPlan(plan.id, 'Cancelled by host');
                        refresh();
                      },
                    },
                  ])
                }
              />
            </>
          ) : null}
        </View>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Pending join requests ({pending.length})</Text>
        {pending.length === 0 ? (
          <Text style={styles.meta}>No pending requests.</Text>
        ) : (
          pending.map((req) => (
            <View key={req.id} style={styles.item}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar uri={req.profile?.avatar_url} name={req.profile?.full_name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{req.profile?.full_name || 'Member'}</Text>
                  {req.note ? <Text style={styles.meta}>&quot;{req.note}&quot;</Text> : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title="Approve"
                  size="sm"
                  onPress={async () => {
                    try {
                      await reviewJoinRequest(req.id, 'approved');
                      refresh();
                    } catch (e) {
                      Alert.alert('Cannot approve', normalizeError(e));
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Reject"
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    await reviewJoinRequest(req.id, 'rejected');
                    refresh();
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ))
        )}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Participants ({participants.length})</Text>
        {participants.map((p) => (
          <View key={p.id} style={styles.item}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar uri={p.profile?.avatar_url} name={p.profile?.full_name} size={38} />
              <Text style={[styles.name, { flex: 1 }]}>{p.profile?.full_name || 'Member'}</Text>
              {p.role === 'host' ? <Badge label="Host" tone="primary" /> : null}
            </View>
            {p.role !== 'host' ? (
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {plan.status === 'completed' ? (
                  <>
                    <Button
                      title="Attended"
                      size="sm"
                      variant="secondary"
                      onPress={async () => {
                        await confirmAttendance({
                          planId: plan.id,
                          userId: p.user_id,
                          status: 'confirmed_attended',
                          confirmedBy: user!.id,
                        });
                        Alert.alert('Saved', 'Marked as attended.');
                      }}
                    />
                    <Button
                      title="No-show"
                      size="sm"
                      variant="outline"
                      onPress={async () => {
                        await confirmAttendance({
                          planId: plan.id,
                          userId: p.user_id,
                          status: 'no_show',
                          confirmedBy: user!.id,
                        });
                        Alert.alert('Saved', 'Marked as no-show.');
                      }}
                    />
                  </>
                ) : (
                  <Button
                    title="Remove"
                    size="sm"
                    variant="danger"
                    onPress={async () => {
                      await leaveOrRemoveParticipant(plan.id, p.user_id, true);
                      refresh();
                    }}
                  />
                )}
              </View>
            ) : null}
          </View>
        ))}
      </Card>

      {(friendsQuery.data?.friends ?? []).length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Invite friends</Text>
          {friendsQuery.data!.friends.map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar uri={f.other_profile?.avatar_url} name={f.other_profile?.full_name} size={36} />
              <Text style={[styles.name, { flex: 1 }]}>{f.other_profile?.full_name}</Text>
              <Button
                title="Invite"
                size="sm"
                variant="secondary"
                onPress={async () => {
                  try {
                    await inviteFriendToPlan(plan.id, user!.id, f.other_profile!.id);
                    Alert.alert('Invited', `Invitation sent to ${f.other_profile?.full_name}.`);
                  } catch (e) {
                    Alert.alert('Invite', normalizeError(e));
                  }
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  title: { ...typography.h2, color: colors.text },
  sectionTitle: { ...typography.h3, color: colors.text },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
  item: {
    gap: 8,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
}));
