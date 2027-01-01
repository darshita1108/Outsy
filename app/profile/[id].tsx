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
import { computeSharedInterests } from '../../src/lib/profileCompletion';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { DEMO_PEOPLE } from '../../src/data/demoData';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { colors, spacing, typography } from '../../src/theme/tokens';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { user } = useAuthStore();
  const outsee = useOutseeStore();
  const openOrCreateDM = outsee.openOrCreateDirectConversation;
  const viewerInterests = Array.from(new Set([...outsee.interests, ...outsee.customInterests]));

  const demoPerson = id?.startsWith('demo-user-')
    ? DEMO_PEOPLE.find((p) => p.id === id) ?? null
    : null;

  const detailQuery = useQuery({
    queryKey: ['profile-detail', id],
    queryFn: () => fetchProfileDetail(id!),
    enabled: Boolean(id) && !demoPerson && isSupabaseConfigured,
  });

  if (demoPerson) {
    const demoAge = demoPerson.birth_year ? new Date().getFullYear() - demoPerson.birth_year : null;
    return (
      <Screen scroll contentContainerStyle={styles.container}>
        <Card style={styles.hero}>
          <Avatar uri={demoPerson.avatar_url} name={demoPerson.full_name} size={86} />
          <Text style={styles.name}>
            {demoPerson.full_name.split(/\s+/)[0]}
            {demoAge ? `, ${demoAge}` : ''}
          </Text>
          <Text style={styles.meta}>{demoPerson.city || 'Pune'}</Text>
          <VerificationBadges
            phoneVerified={demoPerson.phone_verified}
            identityVerified={demoPerson.identity_verified}
          />
          {demoPerson.bio ? <Text style={styles.bio}>{demoPerson.bio}</Text> : null}
        </Card>
        {(demoPerson.interests ?? []).length > 0 ? (
          <>
            {computeSharedInterests(viewerInterests, demoPerson.interests!).length > 0 ? (
              <Card style={{ gap: spacing.sm, backgroundColor: theme.sage }}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>You Both Like</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {computeSharedInterests(viewerInterests, demoPerson.interests!).map((tag) => (
                    <Badge key={`shared-${tag}`} label={tag} tone="success" />
                  ))}
                </View>
              </Card>
            ) : null}
            <Card style={{ gap: spacing.sm }}>
              <Text style={styles.sectionTitle}>Things {demoPerson.full_name.split(/\s+/)[0]} is into</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {demoPerson.interests!.map((tag) => (
                  <Badge key={tag} label={tag} tone="neutral" />
                ))}
              </View>
            </Card>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            title={`Message ${demoPerson.full_name.split(/\s+/)[0]}`}
            icon="chatbubble-outline"
            onPress={() => {
              const res = openOrCreateDM({
                id: demoPerson.id,
                name: demoPerson.full_name,
                avatar: demoPerson.avatar_url,
                city: demoPerson.city,
                verified: demoPerson.identity_verified,
              });
              if (!res.ok) {
                Alert.alert('Cannot message', res.error);
                return;
              }
              router.push(`/messages/${res.conversationId}` as never);
            }}
            style={{ flex: 1.5 }}
          />
          <Button title="Back" variant="outline" onPress={() => router.back()} style={{ flex: 1 }} />
        </View>
      </Screen>
    );
  }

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
          {p.city || 'City hidden'} · Prefers {(p.preferred_group_size || 'small_group').replace('_', ' ')}
        </Text>
        <VerificationBadges phoneVerified={p.phone_verified} identityVerified={p.identity_verified} />
        {(p as any).rating_count > 0 || (p as any).last_minute_cancel_count > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
            <Badge
              label={`★ ${Number((p as any).reliability_rating ?? 5).toFixed(1)} (${(p as any).rating_count ?? 0} ratings)`}
              tone="accent"
            />
            {(p as any).last_minute_cancel_count > 0 ? (
              <Badge
                label={`${(p as any).last_minute_cancel_count} last-min cancel${(p as any).last_minute_cancel_count > 1 ? 's' : ''}`}
                tone="warning"
              />
            ) : null}
          </View>
        ) : null}
        {p.bio ? <Text style={styles.bio}>{p.bio}</Text> : null}

        {!isSelf && user ? (
          <View style={styles.actions}>
            <Button
              title="Message"
              size="sm"
              icon="chatbubble-outline"
              onPress={() => {
                const res = openOrCreateDM({
                  id: p.id,
                  name: p.full_name || 'OUTSY Member',
                  avatar: p.avatar_url,
                  city: p.city,
                  verified: Boolean(p.identity_verified),
                });
                if (!res.ok) {
                  Alert.alert('Cannot message', res.error);
                  return;
                }
                router.push(`/messages/${res.conversationId}` as never);
              }}
              style={{ flex: 1 }}
            />
            <Button
              title="Add friend"
              size="sm"
              variant="secondary"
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
