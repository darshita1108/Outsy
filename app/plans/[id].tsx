import { themedStyles } from '../../src/theme/themedStyles';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { sharePlan } from '../../src/lib/share';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Screen,
  VerificationBadges,
} from '../../src/components/ui';
import { MapPreview } from '../../src/components/MapPreview';
import { VoicePlayer, VoiceRecorder } from '../../src/components/VoiceComponents';
import {
  fetchPlanDetail,
  joinOrRequestPlan,
  leaveOrRemoveParticipant,
  toggleSavePlan,
  withdrawJoinRequest,
} from '../../src/services/planService';
import { uploadVoiceJoinNote } from '../../src/services/voiceService';
import {
  fetchPlanMemories,
  getMemorySignedUrl,
  uploadPlanMemory,
} from '../../src/services/groupBuilderService';
import {
  confirmAttendance,
  submitDispute,
  submitReport,
  submitReview,
} from '../../src/services/socialSafetyService';
import { formatMinorCurrency } from '../../src/lib/expenseEngine';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { DEMO_PLANS } from '../../src/data/demoData';
import { colors, spacing, typography } from '../../src/theme/tokens';

export default function PlanDetailScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [joinNote, setJoinNote] = useState('');
  const [voiceNote, setVoiceNote] = useState<{ uri: string; durationMs: number; waveform: number[] } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [busy, setBusy] = useState(false);

  const isDemoId = Boolean(id && id.startsWith('demo-plan-'));
  const demoPlan = isDemoId ? DEMO_PLANS.find((p) => p.id === id) ?? null : null;

  const query = useQuery({
    queryKey: ['plan-detail', id, user?.id],
    queryFn: () => fetchPlanDetail(id!, user?.id),
    enabled: Boolean(id) && !isDemoId,
  });
  const memoriesQuery = useQuery({
    queryKey: ['plan-memories', id],
    queryFn: () => fetchPlanMemories(id!),
    enabled: Boolean(id && user && !isDemoId),
  });

  if (demoPlan) {
    const spotsLeft = Math.max(0, demoPlan.max_participants - demoPlan.current_participants);
    return (
      <Screen scroll contentContainerStyle={styles.container}>
        <Card style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          {demoPlan.cover_image_url ? (
            <Image
              source={{ uri: demoPlan.cover_image_url }}
              style={{ width: '100%', height: 260 }}
              resizeMode="cover"
            />
          ) : null}
          <View style={{ padding: spacing.xl, gap: spacing.sm }}>
            <View style={styles.badgeRow}>
              <Badge label="DEMO PREVIEW" tone="accent" icon="sparkles" />
              <Badge label={demoPlan.category_name} tone="neutral" />
              <Badge
                label={demoPlan.join_mode === 'instant' ? 'Instant Join' : 'Approval'}
                tone="info"
              />
            </View>
            <Text style={styles.title}>{demoPlan.title}</Text>
            <Text style={styles.desc}>{demoPlan.description}</Text>
            <View style={styles.infoList}>
              <InfoRow icon="calendar-outline" label={format(new Date(demoPlan.starts_at), 'EEEE, d MMM yyyy · h:mm a')} />
              <InfoRow icon="location-outline" label={`${demoPlan.venue_name} — ${demoPlan.address}, ${demoPlan.city}`} />
              <InfoRow
                icon="wallet-outline"
                label={
                  demoPlan.estimated_budget_minor > 0
                    ? `Est. ${formatMinorCurrency(demoPlan.estimated_budget_minor, demoPlan.currency)} / person`
                    : 'Free outing'
                }
              />
              <InfoRow
                icon="people-outline"
                label={`${demoPlan.current_participants} / ${demoPlan.max_participants} going · ${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {demoPlan.vibe_tags.map((v) => (
                <Badge key={v} label={v} tone="neutral" />
              ))}
            </View>
          </View>
        </Card>

        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Who&apos;s in ({demoPlan.participants_preview.length})</Text>
          {demoPlan.participants_preview.map((person) => (
            <View key={person.id} style={styles.personRow}>
              <Avatar uri={person.avatar_url} name={person.full_name} size={40} />
              <Text style={[styles.personName, { flex: 1 }]}>{person.full_name}</Text>
              <Badge label={person.full_name === demoPlan.host_name ? 'Host' : 'Going'} tone="success" />
            </View>
          ))}
        </Card>

        {demoPlan.latitude != null && demoPlan.longitude != null ? (
          <MapPreview
            markers={[{ lat: demoPlan.latitude, lng: demoPlan.longitude, label: 'M' }]}
            fallbackVenueLabel={demoPlan.venue_name}
          />
        ) : null}

        <Button
          title={demoPlan.join_mode === 'instant' ? 'Join Plan (Demo)' : 'Request to Join (Demo)'}
          size="lg"
          onPress={() =>
            Alert.alert(
              'Demo Preview',
              'This is sample preview data. Toggle "Demo preview" OFF in the sidebar to interact with real Supabase plans.'
            )
          }
        />
      </Screen>
    );
  }

  if (query.isLoading) {
    return (
      <Screen>
        <EmptyState icon="hourglass-outline" title="Loading outing..." message="Fetching live details." />
      </Screen>
    );
  }

  if (query.isError || !query.data?.plan) {
    return (
      <Screen>
        <EmptyState
          icon="alert-circle-outline"
          title="Outing unavailable"
          message="This plan may have been removed or you may not have access."
          actionLabel="Back to Explore"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/explore'))}
        />
      </Screen>
    );
  }

  const { plan, participants, isSaved, myRequest } = query.data;
  const isHost = Boolean(user && plan.host_id === user.id);
  const isParticipant = Boolean(user && participants.some((p) => p.user_id === user.id));
  const spotsLeft = Math.max(0, plan.max_participants - plan.current_participants);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
    queryClient.invalidateQueries({ queryKey: ['my-plans'] });
    queryClient.invalidateQueries({ queryKey: ['explore-plans'] });
  };

  const handleJoin = async () => {
    if (!user) {
      router.push('/(auth)/login');
      return;
    }
    setBusy(true);
    try {
      const res = await joinOrRequestPlan(plan.id, joinNote);
      if (res.outcome === 'requested' && res.request_id && voiceNote) {
        await uploadVoiceJoinNote(
          plan.id,
          res.request_id,
          user.id,
          voiceNote.uri,
          voiceNote.durationMs,
          voiceNote.waveform
        ).catch(() => {});
      }
      Alert.alert(
        res.outcome === 'joined' ? 'You are in!' : 'Request sent',
        res.outcome === 'joined'
          ? 'You joined this plan. Open group chat to say hello!'
          : 'The host will review your profile and optional voice note.'
      );
      setJoinNote('');
      setVoiceNote(null);
      refresh();
    } catch (e) {
      Alert.alert('Cannot join', normalizeError(e));
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    const res = await sharePlan(plan);
    if (res === 'copied') Alert.alert('Link copied', 'The plan link is on your clipboard.');
    else if (res === 'unavailable') Alert.alert('Can’t share', 'Sharing isn’t available on this device.');
  };

  const handleReport = () => {
    if (!user) return;
    Alert.alert('Report outing', 'Report this plan to OUTSY moderators?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          try {
            await submitReport({
              reporterId: user.id,
              targetType: 'plan',
              targetId: plan.id,
              reason: 'Safety or guideline concern',
            });
            Alert.alert('Reported', 'Thank you. Our moderation team will review this plan.');
          } catch (e) {
            Alert.alert('Error', normalizeError(e));
          }
        },
      },
    ]);
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      {from === 'created' ? (
        <Card
          style={{
            backgroundColor: '#D4ECE2',
            borderColor: '#090C0B',
            borderWidth: 1.5,
            gap: spacing.sm,
            padding: spacing.lg,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="checkmark-circle" size={22} color="#090C0B" />
            <Text style={[typography.h2, { color: '#090C0B', flex: 1 }]}>Your plan is live!</Text>
          </View>
          <Text style={[typography.caption, { color: '#090C0B' }]}>
            Share it with friends or head back anytime — your outing is saved under My Plans.
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            <Button
              title="My Plans"
              size="sm"
              variant="outline"
              icon="calendar-outline"
              textColor="#090C0B"
              style={{ backgroundColor: '#FFFFFF', borderColor: '#090C0B' }}
              onPress={() => router.push('/(tabs)/my-plans')}
            />
            <Button
              title="Explore"
              size="sm"
              variant="outline"
              icon="compass-outline"
              textColor="#090C0B"
              style={{ backgroundColor: 'rgba(255,255,255,0.65)', borderColor: '#090C0B' }}
              onPress={() => router.push('/(tabs)/explore')}
            />
            <Button
              title="Share link"
              size="sm"
              icon="share-outline"
              textColor="#F4F7F5"
              style={{ backgroundColor: '#090C0B' }}
              onPress={handleShare}
            />
          </View>
        </Card>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <View style={styles.badgeRow}>
          <Badge label={plan.category?.name ?? 'Activity'} tone="primary" />
          <Badge
            label={plan.status}
            tone={
              plan.status === 'open'
                ? 'success'
                : plan.status === 'cancelled'
                ? 'error'
                : plan.status === 'closed'
                ? 'warning'
                : 'info'
            }
          />
          {plan.is_public_place ? <Badge label="Public venue" tone="info" icon="shield-outline" /> : null}
          {plan.verified_only ? <Badge label="Verified only" tone="accent" /> : null}
        </View>
        <Text style={styles.title}>{plan.title}</Text>
        {plan.description ? <Text style={styles.desc}>{plan.description}</Text> : null}

        <View style={styles.infoList}>
          <InfoRow icon="calendar-outline" label={format(new Date(plan.starts_at), 'EEEE, d MMM yyyy · h:mm a')} />
          <InfoRow icon="location-outline" label={`${plan.venue_name}${plan.address ? ` — ${plan.address}` : ''}, ${plan.city}`} />
          {plan.meeting_point ? <InfoRow icon="flag-outline" label={`Meeting point: ${plan.meeting_point}`} /> : null}
          <InfoRow
            icon="wallet-outline"
            label={
              plan.estimated_budget_minor > 0
                ? `Est. ${formatMinorCurrency(plan.estimated_budget_minor, plan.currency)} / person`
                : 'Free outing'
            }
          />
          <InfoRow
            icon="people-outline"
            label={`${plan.current_participants} / ${plan.max_participants} joined · ${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`}
          />
          <InfoRow
            icon="options-outline"
            label={`${plan.preferred_group_size.replace('_', ' ')} · ${plan.gender_preference.replace('_', ' ')}${
              plan.min_age || plan.max_age ? ` · Ages ${plan.min_age ?? 18}–${plan.max_age ?? 'any'}` : ''
            }`}
          />
        </View>

        {plan.joining_rules ? (
          <View style={styles.rulesBox}>
            <Text style={styles.rulesLabel}>Joining rules</Text>
            <Text style={styles.rulesText}>{plan.joining_rules}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          <Button
            title={isSaved ? 'Saved' : 'Save'}
            variant={isSaved ? 'secondary' : 'outline'}
            size="sm"
            icon={isSaved ? 'bookmark' : 'bookmark-outline'}
            onPress={async () => {
              if (!user) return router.push('/(auth)/login');
              await toggleSavePlan(user.id, plan.id, isSaved);
              refresh();
            }}
            style={{ flex: 1 }}
          />
          <Button title="Share" variant="outline" size="sm" icon="share-outline" onPress={handleShare} style={{ flex: 1 }} />
          {user && !isHost ? (
            <Button title="Report" variant="ghost" size="sm" icon="flag-outline" onPress={handleReport} />
          ) : null}
        </View>
      </Card>

      {plan.latitude != null && plan.longitude != null ? (
        <MapPreview
          markers={[{ lat: plan.latitude, lng: plan.longitude, label: 'M' }]}
          fallbackVenueLabel={plan.venue_name}
        />
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Host</Text>
        <Pressable
          style={styles.personRow}
          onPress={() => router.push(`/profile/${plan.host_id}`)}
        >
          <Avatar uri={plan.host?.avatar_url} name={plan.host?.full_name} size={46} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.personName}>{plan.host?.full_name || 'Host'}</Text>
            <VerificationBadges
              phoneVerified={plan.host?.phone_verified}
              identityVerified={plan.host?.identity_verified}
            />
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
      </Card>

      {isParticipant ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Outing Workspace</Text>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button
              title="Group Chat"
              icon="chatbubbles"
              onPress={() => router.push(`/plans/${plan.id}/chat`)}
              style={{ flex: 1 }}
            />
            <Button
              title="Polls"
              variant="secondary"
              icon="stats-chart"
              onPress={() => router.push(`/plans/${plan.id}/polls`)}
              style={{ flex: 1 }}
            />
          </View>
          <Button
            title="Expenses & Split"
            variant="accent"
            icon="wallet"
            onPress={() => router.push(`/plans/${plan.id}/expenses`)}
          />
          {isHost ? (
            <>
              <Button
                title="Interested People & Group Builder"
                variant="primary"
                icon="people"
                onPress={() => router.push(`/plans/${plan.id}/interested`)}
              />
              <Button
                title="Manage Plan Settings"
                variant="outline"
                icon="settings-outline"
                onPress={() => router.push(`/plans/${plan.id}/manage`)}
              />
            </>
          ) : plan.status !== 'completed' && plan.status !== 'cancelled' ? (
            <Button
              title="Cancel participation"
              variant="outline"
              onPress={() =>
                Alert.alert('Leave outing?', 'You will lose access to the group chat.', [
                  { text: 'Stay', style: 'cancel' },
                  {
                    text: 'Leave',
                    style: 'destructive',
                    onPress: async () => {
                      await leaveOrRemoveParticipant(plan.id, user!.id, true);
                      refresh();
                    },
                  },
                ])
              }
            />
          ) : null}
        </Card>
      ) : myRequest?.status === 'pending' || myRequest?.status === 'waitlisted' ? (
        <Card style={{ gap: spacing.sm }}>
          <Badge
            label={
              myRequest.status === 'waitlisted'
                ? 'On waitlist — host will notify if a spot opens'
                : 'Request pending host review'
            }
            tone="warning"
          />
          <Button
            title="Withdraw request"
            variant="outline"
            onPress={async () => {
              await withdrawJoinRequest(myRequest.id);
              refresh();
            }}
          />
        </Card>
      ) : plan.status === 'open' && spotsLeft > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          {plan.join_mode === 'approval' ? (
            <>
              <Input
                label="Why would you like to join? (optional)"
                placeholder="Say hi and share what excites you about this plan!"
                value={joinNote}
                onChangeText={setJoinNote}
              />
              {voiceNote ? (
                <VoicePlayer
                  localUri={voiceNote.uri}
                  durationMs={voiceNote.durationMs}
                  waveform={voiceNote.waveform}
                  label="Your voice join note"
                  onDelete={() => setVoiceNote(null)}
                />
              ) : (
                <VoiceRecorder
                  label="Attach optional voice note (up to 30s)"
                  onRecorded={setVoiceNote}
                />
              )}
            </>
          ) : null}
          <Button
            title={plan.join_mode === 'instant' ? 'Join plan now' : 'Request to join'}
            variant="accent"
            onPress={handleJoin}
            loading={busy}
            size="lg"
          />
        </Card>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Participants ({participants.length})</Text>
        {participants.map((p) => (
          <Pressable
            key={p.id}
            style={styles.personRow}
            onPress={() => router.push(`/profile/${p.user_id}`)}
          >
            <Avatar uri={p.profile?.avatar_url} name={p.profile?.full_name} size={38} />
            <Text style={[styles.personName, { flex: 1 }]}>{p.profile?.full_name || 'Member'}</Text>
            {p.role === 'host' ? <Badge label="Host" tone="primary" /> : null}
          </Pressable>
        ))}
      </Card>

      {isParticipant && plan.status === 'completed' ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Outing memories</Text>
          <Text style={styles.desc}>Save photos from this outing privately with your group.</Text>
          <Button
            title="Add a memory photo"
            variant="secondary"
            icon="camera-outline"
            onPress={async () => {
              const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.75,
              });
              if (res.canceled || !res.assets[0]) return;
              try {
                await uploadPlanMemory(
                  plan.id,
                  user!.id,
                  res.assets[0].uri,
                  '',
                  res.assets[0].mimeType ?? 'image/jpeg'
                );
                queryClient.invalidateQueries({ queryKey: ['plan-memories', id] });
                Alert.alert('Saved', 'Memory added to this outing.');
              } catch (e) {
                Alert.alert('Upload failed', normalizeError(e));
              }
            }}
          />
          {(memoriesQuery.data ?? []).length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {memoriesQuery.data!.map((m) => (
                <MemoryThumb key={m.id} path={m.storage_path} />
              ))}
            </View>
          ) : null}
        </Card>
      ) : null}

      {isParticipant && plan.status === 'completed' ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Post-outing check-in</Text>
          <Text style={styles.desc}>Confirm your attendance and share honest feedback about this outing.</Text>
          <Button
            title="Confirm I attended"
            variant="secondary"
            icon="checkmark-circle-outline"
            onPress={async () => {
              try {
                await confirmAttendance({
                  planId: plan.id,
                  userId: user!.id,
                  status: 'confirmed_attended',
                  confirmedBy: user!.id,
                });
                Alert.alert('Recorded', 'Your attendance is confirmed.');
              } catch (e) {
                Alert.alert('Error', normalizeError(e));
              }
            }}
          />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((r) => (
              <Pressable key={r} onPress={() => setReviewRating(r)}>
                <Ionicons
                  name={r <= reviewRating ? 'star' : 'star-outline'}
                  size={28}
                  color={colors.warning}
                />
              </Pressable>
            ))}
          </View>
          <Input
            label="Feedback (optional)"
            placeholder="How was the experience?"
            value={reviewComment}
            onChangeText={setReviewComment}
            multiline
          />
          <Button
            title="Dispute an attendance record"
            variant="ghost"
            size="sm"
            onPress={() =>
              Alert.alert(
                'Dispute attendance',
                'Send this outing attendance record to moderators for review?',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Submit dispute',
                    onPress: async () => {
                      try {
                        await submitDispute({
                          userId: user!.id,
                          targetType: 'attendance',
                          targetId: plan.id,
                          reason: 'Requesting moderator review of attendance record for this outing.',
                        });
                        Alert.alert('Submitted', 'Moderators will review your dispute.');
                      } catch (e) {
                        Alert.alert('Dispute error', normalizeError(e));
                      }
                    },
                  },
                ]
              )
            }
          />
          <Button
            title="Submit review"
            onPress={async () => {
              try {
                await submitReview({
                  planId: plan.id,
                  reviewerId: user!.id,
                  rating: reviewRating,
                  comment: reviewComment,
                  scope: 'experience',
                });
                setReviewComment('');
                Alert.alert('Thank you', 'Your outing review has been saved.');
              } catch (e) {
                Alert.alert('Review error', normalizeError(e));
              }
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

function MemoryThumb({ path }: { path: string }) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    getMemorySignedUrl(path).then(setUrl);
  }, [path]);
  if (!url) return null;
  return <Image source={{ uri: url }} style={{ width: 96, height: 96, borderRadius: 12 }} resizeMode="cover" />;
}

function InfoRow({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
      <Ionicons name={icon} size={17} color={colors.primary} style={{ marginTop: 2 }} />
      <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>{label}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  title: { ...typography.h1, color: colors.text },
  desc: { ...typography.body, color: colors.textSecondary },
  infoList: { gap: 8, marginTop: 4 },
  rulesBox: {
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: 12,
    gap: 2,
  },
  rulesLabel: { ...typography.captionStrong, color: colors.text },
  rulesText: { ...typography.caption, color: colors.textSecondary },
  sectionTitle: { ...typography.h3, color: colors.text },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 4 },
  personName: { ...typography.bodyStrong, color: colors.text },
}));
