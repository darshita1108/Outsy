import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Screen,
  VerificationBadges,
} from '../../../src/components/ui';
import { VoicePlayer } from '../../../src/components/VoiceComponents';
import { fetchPlanDetail } from '../../../src/services/planService';
import {
  buildGroupAtomic,
  fetchInterestedPeople,
  reviewJoinRequestV2,
} from '../../../src/services/groupBuilderService';
import {
  explainInterestedCandidate,
  suggestBalancedGroup,
} from '../../../src/lib/matchingEngine';
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { useTheme } from '../../../src/store/themeStore';
import { radius, spacing, typography } from '../../../src/theme/tokens';
import type { JoinRequestStatus } from '../../../src/types/database';

type SortKey = 'best_match' | 'nearest' | 'interests' | 'reliable' | 'recent';

export default function InterestedPeopleScreen() {
  const { id: planId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();

  const [statusFilter, setStatusFilter] = useState<JoinRequestStatus>('pending');
  const [sortBy, setSortBy] = useState<SortKey>('best_match');
  const [builderMode, setBuilderMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [committing, setCommitting] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['plan-detail', planId, user?.id],
    queryFn: () => fetchPlanDetail(planId!, user?.id),
    enabled: Boolean(planId && user),
  });

  const interestedQuery = useQuery({
    queryKey: ['interested-people', planId],
    queryFn: () => fetchInterestedPeople(planId!),
    enabled: Boolean(planId && user),
  });

  const plan = detailQuery.data?.plan;
  const remainingSpots = plan ? Math.max(0, plan.max_participants - plan.current_participants) : 0;

  const hostPrefs = useMemo(
    () => ({
      hostInterests: [],
      preferredGroupSize: plan?.preferred_group_size ?? 'small_group',
    }),
    [plan?.preferred_group_size]
  );

  const enriched = useMemo(() => {
    const all = interestedQuery.data ?? [];
    const filtered = all.filter((p) => p.status === statusFilter);
    return filtered
      .map((person) => ({
        person,
        fit: explainInterestedCandidate(
          {
            user_id: person.user_id,
            interests: person.interests,
            distance_from_venue_km: person.distance_from_venue_km,
            preferred_group_size: person.preferred_group_size,
            social_preferences: person.social_preferences,
            professional_category: person.professional_category,
            new_to_city: person.new_to_city,
            phone_verified: person.phone_verified,
            identity_verified: person.identity_verified,
            confirmed_attended: person.confirmed_attended,
            no_shows: person.no_shows,
          },
          hostPrefs
        ),
      }))
      .sort((a, b) => {
        if (sortBy === 'nearest') {
          return (a.person.distance_from_venue_km ?? 999) - (b.person.distance_from_venue_km ?? 999);
        }
        if (sortBy === 'interests') {
          return b.person.interests.length - a.person.interests.length;
        }
        if (sortBy === 'reliable') {
          return b.person.confirmed_attended - a.person.confirmed_attended;
        }
        if (sortBy === 'recent') {
          return new Date(b.person.created_at).getTime() - new Date(a.person.created_at).getTime();
        }
        return b.fit.rankScore - a.fit.rankScore;
      });
  }, [interestedQuery.data, statusFilter, sortBy, hostPrefs]);

  if (!plan || plan.host_id !== user?.id) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Host access only"
          message="Only the plan host can review interested people and build the group."
        />
      </Screen>
    );
  }

  const all = interestedQuery.data ?? [];
  const counts = {
    pending: all.filter((r) => r.status === 'pending').length,
    waitlisted: all.filter((r) => r.status === 'waitlisted').length,
    approved: all.filter((r) => r.status === 'approved').length,
    rejected: all.filter((r) => r.status === 'rejected').length,
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['interested-people', planId] });
    queryClient.invalidateQueries({ queryKey: ['plan-detail', planId] });
    queryClient.invalidateQueries({ queryKey: ['my-plans'] });
  };

  const toggleSelect = (uid: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= remainingSpots) {
        Alert.alert('Capacity reached', `Only ${remainingSpots} spot${remainingSpots === 1 ? '' : 's'} remaining.`);
        return prev;
      }
      return [...prev, uid];
    });
  };

  const handleSuggest = () => {
    const candidates = all.filter((r) => r.status === 'pending' || r.status === 'waitlisted');
    const suggested = suggestBalancedGroup(
      candidates.map((p) => ({
        user_id: p.user_id,
        interests: p.interests,
        distance_from_venue_km: p.distance_from_venue_km,
        preferred_group_size: p.preferred_group_size,
        social_preferences: p.social_preferences,
        professional_category: p.professional_category,
        new_to_city: p.new_to_city,
        phone_verified: p.phone_verified,
        identity_verified: p.identity_verified,
        confirmed_attended: p.confirmed_attended,
        no_shows: p.no_shows,
      })),
      hostPrefs,
      remainingSpots
    );
    setBuilderMode(true);
    setSelectedIds(suggested);
  };

  const handleConfirmGroup = async () => {
    if (selectedIds.length === 0) return;
    setCommitting(true);
    try {
      const remainingPending = all
        .filter((r) => r.status === 'pending' && !selectedIds.includes(r.user_id))
        .map((r) => r.user_id);

      const res = await buildGroupAtomic({
        planId: plan.id,
        approveUserIds: selectedIds,
        waitlistUserIds: remainingPending,
      });
      setSelectedIds([]);
      setBuilderMode(false);
      refresh();
      Alert.alert(
        'Group confirmed!',
        `${res.approved_count} member${res.approved_count === 1 ? '' : 's'} added to your group chat.`
      );
    } catch (e) {
      Alert.alert('Could not confirm group', normalizeError(e));
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={[typography.h3, { color: theme.text }]}>{plan.title}</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {plan.current_participants}/{plan.max_participants} confirmed · {remainingSpots} spot
              {remainingSpots === 1 ? '' : 's'} open
            </Text>
          </View>
          <Badge label={`${all.length} interested`} tone="accent" />
        </View>

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button
            title={builderMode ? 'Exit Group Builder' : 'Group Builder'}
            size="sm"
            variant={builderMode ? 'outline' : 'primary'}
            icon="people-outline"
            onPress={() => {
              setBuilderMode((b) => !b);
              setSelectedIds([]);
            }}
          />
          {remainingSpots > 0 && (counts.pending > 0 || counts.waitlisted > 0) ? (
            <Button
              title="Suggest balanced group"
              size="sm"
              variant="secondary"
              icon="sparkles-outline"
              onPress={handleSuggest}
            />
          ) : null}
        </View>

        {builderMode ? (
          <View style={[styles.builderBar, { backgroundColor: theme.accentSoft, borderColor: theme.primary }]}>
            <Text style={[typography.captionStrong, { color: theme.text, flex: 1 }]}>
              Selected {selectedIds.length} / {remainingSpots} — You always make the final call.
            </Text>
            <Button
              title="Confirm group"
              size="sm"
              variant="accent"
              loading={committing}
              disabled={selectedIds.length === 0}
              onPress={handleConfirmGroup}
            />
          </View>
        ) : null}
      </Card>

      {/* Status Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['pending', 'waitlisted', 'approved', 'rejected'] as const).map((st) => (
          <Chip
            key={st}
            label={`${st.charAt(0).toUpperCase() + st.slice(1)} (${counts[st]})`}
            selected={statusFilter === st}
            onPress={() => setStatusFilter(st)}
          />
        ))}
      </ScrollView>

      {/* Smart Sorting */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(
          [
            ['best_match', 'Best match'],
            ['nearest', 'Nearest'],
            ['interests', 'Common interests'],
            ['reliable', 'Most reliable'],
            ['recent', 'Recently interested'],
          ] as const
        ).map(([k, lbl]) => (
          <Chip key={k} label={lbl} selected={sortBy === k} onPress={() => setSortBy(k)} />
        ))}
      </ScrollView>

      {enriched.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={`No ${statusFilter} requests`}
          message="Interested members appear here with profiles, optional voice notes, and factual fit reasons."
        />
      ) : (
        enriched.map(({ person, fit }) => {
          const isSelected = selectedIds.includes(person.user_id);
          return (
            <Card
              key={person.request_id}
              style={[
                styles.card,
                isSelected && { borderColor: theme.text, borderWidth: 2 },
              ]}
            >
              <View style={styles.rowTop}>
                <Avatar uri={person.avatar_url} name={person.full_name} size={50} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Pressable onPress={() => router.push(`/profile/${person.user_id}`)}>
                    <Text style={[typography.h3, { color: theme.text }]}>
                      {person.full_name}
                      {person.age ? `, ${person.age}` : ''}
                    </Text>
                  </Pressable>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {person.city || 'City hidden'}
                    {person.distance_from_venue_km != null
                      ? ` · ${person.distance_from_venue_km.toFixed(1)} km from venue`
                      : ''}
                  </Text>
                  <VerificationBadges
                    phoneVerified={person.phone_verified}
                    identityVerified={person.identity_verified}
                  />
                </View>
                {builderMode && (statusFilter === 'pending' || statusFilter === 'waitlisted') ? (
                  <Pressable
                    onPress={() => toggleSelect(person.user_id)}
                    style={[
                      styles.selectCircle,
                      {
                        borderColor: theme.text,
                        backgroundColor: isSelected ? theme.primary : 'transparent',
                      },
                    ]}
                  >
                    {isSelected ? <Ionicons name="checkmark" size={16} color={theme.primaryText} /> : null}
                  </Pressable>
                ) : null}
              </View>

              {person.occupation || person.industry ? (
                <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
                  {[person.occupation, person.industry].filter(Boolean).join(' · ')}
                </Text>
              ) : null}

              {person.note ? (
                <Text style={[typography.body, { color: theme.text }]}>&quot;{person.note}&quot;</Text>
              ) : null}

              {fit.reasons.length > 0 ? (
                <View style={[styles.reasonBox, { backgroundColor: theme.surfaceMuted }]}>
                  <Text style={[typography.micro, { color: theme.textSecondary }]}>
                    Group Fit: {fit.reasons.slice(0, 3).join(' · ')}
                  </Text>
                </View>
              ) : null}

              <View style={styles.tagWrap}>
                <Badge
                  label={`${person.confirmed_attended} attended`}
                  tone={person.confirmed_attended > 0 ? 'success' : 'neutral'}
                />
                {person.no_shows > 0 ? (
                  <Badge label={`${person.no_shows} no-show`} tone="warning" />
                ) : null}
                {person.interests.slice(0, 4).map((tag) => (
                  <Badge key={tag} label={tag} tone="neutral" />
                ))}
              </View>

              {person.voice_note_path && person.voice_note_duration_ms ? (
                <VoicePlayer
                  bucket="voice-notes"
                  storagePath={person.voice_note_path}
                  durationMs={person.voice_note_duration_ms}
                  waveform={person.voice_note_waveform ?? []}
                  label="Join request voice note"
                />
              ) : null}

              {person.voice_profile_path && person.voice_profile_duration_ms ? (
                <VoicePlayer
                  bucket="voice-profiles"
                  storagePath={person.voice_profile_path}
                  durationMs={person.voice_profile_duration_ms}
                  waveform={person.voice_profile_waveform ?? []}
                  label="Voice Vibe intro"
                />
              ) : null}

              {!builderMode && (statusFilter === 'pending' || statusFilter === 'waitlisted') ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button
                    title="Accept"
                    size="sm"
                    variant="accent"
                    onPress={async () => {
                      try {
                        await reviewJoinRequestV2(person.request_id, 'approved');
                        refresh();
                      } catch (e) {
                        Alert.alert('Cannot accept', normalizeError(e));
                      }
                    }}
                    style={{ flex: 1 }}
                  />
                  {statusFilter === 'pending' ? (
                    <Button
                      title="Waitlist"
                      size="sm"
                      variant="secondary"
                      onPress={async () => {
                        await reviewJoinRequestV2(person.request_id, 'waitlisted');
                        refresh();
                      }}
                      style={{ flex: 1 }}
                    />
                  ) : null}
                  <Button
                    title="Reject"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await reviewJoinRequestV2(person.request_id, 'rejected');
                      refresh();
                    }}
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  builderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  card: { gap: spacing.sm },
  selectCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonBox: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
