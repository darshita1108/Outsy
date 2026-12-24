import { themedStyles } from '../../src/theme/themedStyles';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  VerificationBadges,
} from '../../src/components/ui';
import { fetchProfileDetail } from '../../src/services/profileService';
import {
  blockUser,
  sendFriendRequest,
  submitReport,
} from '../../src/services/socialSafetyService';
import { calculateReliabilitySummary } from '../../src/lib/reliability';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { colors, spacing, typography } from '../../src/theme/tokens';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuthStore();

  const detailQuery = useQuery({
    queryKey: ['profile-detail', id],
    queryFn: () => fetchProfileDetail(id!),
    enabled: Boolean(id),
  });

  if (detailQuery.isLoading) {
    return (
      <Screen>
        <EmptyState icon="person-outline" title="Loading profile..." message="Fetching member details." />
      </Screen>
    );
  }

  const data = detailQuery.data;
  if (!data?.profile) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" title="Profile unavailable" message="This user may have been removed or blocked." />
      </Screen>
    );
  }

  const p = data.profile;
  const age = p.birth_year ? new Date().getFullYear() - p.birth_year : null;
  const reliability = calculateReliabilitySummary(data.attendanceRecords, data.reviews);
  const isSelf = user?.id === p.id;

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={styles.hero}>
        <Avatar uri={p.avatar_url} name={p.full_name} size={82} />
        <Text style={styles.name}>
          {p.full_name || 'OUTSY Member'}
          {age ? `, ${age}` : ''}
        </Text>
        <Text style={styles.meta}>
          {p.city || 'City hidden'} · Prefers {p.preferred_group_size.replace('_', ' ')}
        </Text>
        <VerificationBadges phoneVerified={p.phone_verified} identityVerified={p.identity_verified} />
        {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}

        {!isSelf && user ? (
          <View style={styles.actions}>
            <Button
              title="Add friend"
              size="sm"
              icon="person-add-outline"
              onPress={async () => {
                try {
                  await sendFriendRequest(user.id, p.id);
                  Alert.alert('Request sent', `Friend request sent to ${p.full_name}.`);
                } catch (e) {
                  Alert.alert('Error', normalizeError(e));
                }
              }}
              style={{ flex: 1 }}
            />
            <Button
              title="Block"
              size="sm"
              variant="outline"
              onPress={() =>
                Alert.alert('Block user?', 'You will no longer see each other’s outings or interact.', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Block',
                    style: 'destructive',
                    onPress: async () => {
                      await blockUser(user.id, p.id);
                      Alert.alert('Blocked', `${p.full_name} has been blocked.`);
                      router.back();
                    },
                  },
                ])
              }
            />
            <Button
              title="Report"
              size="sm"
              variant="ghost"
              onPress={async () => {
                try {
                  await submitReport({
                    reporterId: user.id,
                    targetType: 'user',
                    targetId: p.id,
                    reason: 'Profile or behavior concern',
                  });
                  Alert.alert('Reported', 'Thank you. Our team will review this profile.');
                } catch (e) {
                  Alert.alert('Error', normalizeError(e));
                }
              }}
            />
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Reliability & history</Text>
        <Text style={styles.meta}>Completed outings: {data.completedOutingsCount}</Text>
        <Text style={styles.meta}>Confirmed attended: {reliability.confirmedAttended}</Text>
        <Text style={styles.meta}>User-confirmed cancellations: {reliability.userCancelled}</Text>
        <Text style={styles.meta}>No-shows: {reliability.noShows}</Text>
        {reliability.attendanceRateLabel ? (
          <Badge label={reliability.attendanceRateLabel} tone="info" />
        ) : null}
      </Card>

      {data.interests.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Interests</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {data.interests.map((tag) => (
              <Badge key={tag} label={tag} tone="primary" />
            ))}
          </View>
        </Card>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>
          Reviews ({reliability.reviewCount}
          {reliability.averageRating !== null ? ` · ${reliability.averageRating}/5` : ''})
        </Text>
        {data.reviews.length === 0 ? (
          <Text style={styles.meta}>No reviews yet.</Text>
        ) : (
          data.reviews.map((rev: any) => (
            <View key={rev.id} style={styles.reviewItem}>
              <Text style={styles.reviewHead}>
                {rev.reviewer?.full_name || 'Member'} · {rev.rating}/5
              </Text>
              {rev.comment ? <Text style={styles.meta}>{rev.comment}</Text> : null}
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.xs },
  name: { ...typography.h1, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
  bio: { ...typography.body, color: colors.text, textAlign: 'center', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: spacing.sm, width: '100%' },
  sectionTitle: { ...typography.h3, color: colors.text },
  reviewItem: {
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 2,
  },
  reviewHead: { ...typography.captionStrong, color: colors.text },
}));
