import { themedStyles } from '../src/theme/themedStyles';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Alert } from '../src/lib/alert';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Button, Card, EmptyState, Screen, SectionHeader } from '../src/components/ui';
import {
  fetchFriendsAndRequests,
  fetchPreviousCompanions,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
} from '../src/services/socialSafetyService';
import { normalizeError } from '../src/lib/supabase';
import { useAuthStore } from '../src/store/authStore';
import { colors, spacing, typography } from '../src/theme/tokens';

export default function FriendsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const friendsQuery = useQuery({
    queryKey: ['friends', user?.id],
    queryFn: () => fetchFriendsAndRequests(user!.id),
    enabled: Boolean(user),
  });
  const companionsQuery = useQuery({
    queryKey: ['companions', user?.id],
    queryFn: () => fetchPreviousCompanions(user!.id),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState icon="people-outline" title="Sign in to view friends" message="Manage your connections and previous outing companions." />
      </Screen>
    );
  }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['friends', user.id] });
    queryClient.invalidateQueries({ queryKey: ['companions', user.id] });
  };

  const incoming = friendsQuery.data?.incoming ?? [];
  const friends = friendsQuery.data?.friends ?? [];
  const companions = companionsQuery.data ?? [];

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      {incoming.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={`Incoming requests (${incoming.length})`} />
          {incoming.map((req) => (
            <Card key={req.id} style={styles.rowCard}>
              <Avatar uri={req.other_profile?.avatar_url} name={req.other_profile?.full_name} size={42} />
              <Text style={[styles.name, { flex: 1 }]}>{req.other_profile?.full_name}</Text>
              <Button
                title="Accept"
                size="sm"
                onPress={async () => {
                  await respondFriendRequest(req.id, 'accepted');
                  refresh();
                }}
              />
              <Button
                title="Decline"
                size="sm"
                variant="outline"
                onPress={async () => {
                  await respondFriendRequest(req.id, 'rejected');
                  refresh();
                }}
              />
            </Card>
          ))}
        </View>
      ) : null}

      <SectionHeader
        title={`Friends (${friends.length})`}
        actionLabel="Discover people"
        onAction={() => router.push('/people')}
      />
      {friends.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No friends added yet"
          message="Join outings or discover people who share your favorite activities."
          actionLabel="Discover people"
          onAction={() => router.push('/people')}
        />
      ) : (
        friends.map((f) => (
          <Card key={f.id} style={styles.rowCard} onPress={() => router.push(`/profile/${f.other_profile?.id}`)}>
            <Avatar uri={f.other_profile?.avatar_url} name={f.other_profile?.full_name} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{f.other_profile?.full_name}</Text>
              <Text style={styles.meta}>{f.other_profile?.city || ''}</Text>
            </View>
            <Button
              title="Remove"
              size="sm"
              variant="ghost"
              onPress={async () => {
                await removeFriend(f.id);
                refresh();
              }}
            />
          </Card>
        ))
      )}

      {companions.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Previous outing companions" />
          {companions.map((c: any) => (
            <Card key={c.id} style={styles.rowCard}>
              <Avatar uri={c.avatar_url} name={c.full_name} size={40} />
              <Text style={[styles.name, { flex: 1 }]}>{c.full_name}</Text>
              <Button
                title="Add friend"
                size="sm"
                variant="secondary"
                onPress={async () => {
                  try {
                    await sendFriendRequest(user.id, c.id);
                    Alert.alert('Sent', 'Friend request sent.');
                  } catch (e) {
                    Alert.alert('Error', normalizeError(e));
                  }
                }}
              />
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.md },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
}));
