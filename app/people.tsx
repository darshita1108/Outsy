import { themedStyles } from '../src/theme/themedStyles';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../src/lib/alert';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Screen,
  VerificationBadges,
} from '../src/components/ui';
import {
  discoverPeople,
  fetchActivityCategories,
  fetchProfileDetail,
} from '../src/services/profileService';
import { sendFriendRequest } from '../src/services/socialSafetyService';
import { calculateGroupFit } from '../src/lib/groupFit';
import { normalizeError } from '../src/lib/supabase';
import { useAuthStore } from '../src/store/authStore';
import { colors, spacing, typography } from '../src/theme/tokens';
import type { GroupSizePref } from '../src/types/database';

export default function PeopleDiscoveryScreen() {
  const router = useRouter();
  const { user, profile } = useAuthStore();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [groupSize, setGroupSize] = useState<GroupSizePref | null>(null);

  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: fetchActivityCategories });
  const myDetailQuery = useQuery({
    queryKey: ['profile-detail', user?.id],
    queryFn: () => fetchProfileDetail(user!.id),
    enabled: Boolean(user),
  });
  const peopleQuery = useQuery({
    queryKey: ['discover-people', user?.id, profile?.city, categoryId, groupSize],
    queryFn: () =>
      discoverPeople({
        myUserId: user!.id,
        city: profile?.city ?? null,
        categoryId,
        groupSize,
      }),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          icon="people-outline"
          title="Sign in to discover companions"
          message="Find people who share your favorite activities, budget style, and outing vibe."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const meInput = {
    interests: myDetailQuery.data?.interests ?? [],
    favoriteCategoryIds: myDetailQuery.data?.favoriteCategoryIds ?? [],
    budgetMinMinor: profile?.budget_min_minor ?? null,
    budgetMaxMinor: profile?.budget_max_minor ?? null,
    preferredGroupSize: profile?.preferred_group_size ?? 'both',
    city: profile?.city ?? null,
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Text style={styles.sub}>
        Discover people through shared activities — Group Fit highlights factual overlap, never dating scores.
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All activities" selected={categoryId === null} onPress={() => setCategoryId(null)} />
        {(categoriesQuery.data ?? []).map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            selected={categoryId === c.id}
            onPress={() => setCategoryId(c.id === categoryId ? null : c.id)}
          />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="Any group size" selected={groupSize === null} onPress={() => setGroupSize(null)} />
        <Chip label="Individual" selected={groupSize === 'individual'} onPress={() => setGroupSize('individual')} />
        <Chip label="Small groups" selected={groupSize === 'small_group'} onPress={() => setGroupSize('small_group')} />
      </View>

      {(peopleQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon="people-outline"
          title="No profiles match right now"
          message="Try clearing a filter to see more members interested in outings."
        />
      ) : (
        (peopleQuery.data ?? []).map((person: any) => {
          const fit = calculateGroupFit(meInput, {
            interests: (person.user_interests ?? []).map((i: { interest: string }) => i.interest),
            favoriteCategoryIds: (person.user_activity_preferences ?? []).map(
              (c: { category_id: string }) => c.category_id
            ),
            budgetMinMinor: person.budget_min_minor,
            budgetMaxMinor: person.budget_max_minor,
            preferredGroupSize: person.preferred_group_size,
            city: person.city,
          });
          const age = person.birth_year ? new Date().getFullYear() - person.birth_year : null;

          return (
            <Card key={person.id} style={styles.card}>
              <View style={styles.topRow}>
                <Avatar uri={person.avatar_url} name={person.full_name} size={52} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>
                    {person.full_name}
                    {age ? `, ${age}` : ''}
                  </Text>
                  <Text style={styles.meta}>
                    {person.city || 'City not shared'} · Prefers {person.preferred_group_size.replace('_', ' ')}
                  </Text>
                  <VerificationBadges
                    phoneVerified={person.phone_verified}
                    identityVerified={person.identity_verified}
                  />
                </View>
              </View>
              {person.bio ? <Text style={styles.bio}>{person.bio}</Text> : null}
              {fit.matchedFactors.length > 0 ? (
                <View style={styles.factorWrap}>
                  <Badge
                    label={`Group Fit: ${fit.level}`}
                    tone={fit.level === 'strong' ? 'success' : fit.level === 'good' ? 'primary' : 'neutral'}
                  />
                  {fit.matchedFactors.map((f) => (
                    <Badge key={f} label={f} tone="neutral" />
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                <Button
                  title="View profile"
                  size="sm"
                  variant="secondary"
                  onPress={() => router.push(`/profile/${person.id}`)}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Add friend"
                  size="sm"
                  icon="person-add-outline"
                  onPress={async () => {
                    try {
                      await sendFriendRequest(user.id, person.id);
                      Alert.alert('Request sent', `Friend request sent to ${person.full_name}.`);
                    } catch (e) {
                      Alert.alert('Could not send request', normalizeError(e));
                    }
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.md },
  sub: { ...typography.caption, color: colors.textSecondary },
  card: { gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { ...typography.h3, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
  bio: { ...typography.body, color: colors.textSecondary },
  factorWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
}));
