import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
} from '../../src/components/ui';
import { PlanExperienceCard } from '../../src/components/PlanExperienceCard';
import { PlanInsightsCard } from '../../src/components/PlanInsightsCard';
import { useMonetizationStore } from '../../src/store/monetizationStore';
import { VoicePlayer, VoiceRecorder, type VoiceRecorderHandle } from '../../src/components/VoiceComponents';
import {
  fetchPlanDetail,
  joinOrRequestPlan,
  toggleSavePlan,
  withdrawJoinRequest,
} from '../../src/services/planService';
import { uploadVoiceJoinNote } from '../../src/services/voiceService';
import { submitReport } from '../../src/services/socialSafetyService';
import { formatMinorCurrency } from '../../src/lib/expenseEngine';
import { sharePlan } from '../../src/lib/share';
import { getPlanImageUri, resolveImageSource } from '../../src/lib/imageSource';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { Alert } from '../../src/lib/alert';
import { useAuthStore } from '../../src/store/authStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { DEMO_PLANS, getDemoPlanDisplayStatus, type DemoPlan } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function PlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const { user } = useAuthStore();
  const outsee = useOutseeStore();

  const localCreatedPlan = id ? outsee.createdPlans.find((p) => p.id === id) ?? null : null;
  const isLocalUserPlan = Boolean(localCreatedPlan || (id && id.startsWith('user-plan-')));
  const isDemoId = Boolean(id && (id.startsWith('demo-plan-') || isLocalUserPlan));
  const demoPlan = localCreatedPlan ?? (isDemoId ? DEMO_PLANS.find((p) => p.id === id) ?? null : null);

  const query = useQuery({
    queryKey: ['plan-detail', id, user?.id],
    queryFn: () => fetchPlanDetail(id!, user?.id),
    enabled: Boolean(id) && !isDemoId && isSupabaseConfigured,
  });

  const [galleryIdx, setGalleryIdx] = useState(0);
  const [requestSheetOpen, setRequestSheetOpen] = useState(false);
  const [requestStep, setRequestStep] = useState<'form' | 'success'>('form');
  const [joinNote, setJoinNote] = useState('');
  const [voiceNote, setVoiceNote] = useState<{ uri: string; durationMs: number; waveform: number[] } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  // Organizer Contact modal state (strictly separate from Request to Join!)
  const [contactOpen, setContactOpen] = useState(false);
  const [contactDraft, setContactDraft] = useState('');
  const [contactVoice, setContactVoice] = useState<{ uri: string; durationMs: number; waveform: number[] } | null>(null);
  const [isRecordingContact, setIsRecordingContact] = useState(false);
  const [isRecordingJoin, setIsRecordingJoin] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const joinRecorderRef = useRef<VoiceRecorderHandle>(null);
  const contactRecorderRef = useRef<VoiceRecorderHandle>(null);

  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);
  const flash = (msg: string) => {
    setInlineFeedback(msg);
    setTimeout(() => setInlineFeedback((cur) => (cur === msg ? null : cur)), 2500);
  };

  // Unified normalized view model for both Demo & Live plans
  const model = useMemo(() => {
    if (demoPlan) {
      const displayStatus = getDemoPlanDisplayStatus(demoPlan);
      const localReq = outsee.joinRequests[demoPlan.id];
      const spotsLeft = Math.max(0, demoPlan.available_spots ?? demoPlan.max_participants - demoPlan.current_participants);
      const isHost = Boolean(
        demoPlan.is_user_created ||
          (user && demoPlan.host_id === user.id) ||
          demoPlan.host_id === 'me'
      );
      const isJoined = isHost || localReq?.status === 'accepted';
      const privateAddr = outsee.privateAddresses[demoPlan.id] ?? null;
      const resolvedAddr = isJoined
        ? privateAddr || demoPlan.address || demoPlan.meeting_point
        : demoPlan.is_private_venue
        ? null
        : demoPlan.address;
      return {
        id: demoPlan.id,
        isDemo: true,
        title: demoPlan.title,
        description: demoPlan.description,
        categoryName: demoPlan.category_name,
        gallery: demoPlan.gallery_urls?.length ? demoPlan.gallery_urls : demoPlan.cover_image_url ? [demoPlan.cover_image_url] : [],
        startsAt: demoPlan.starts_at,
        expectedDuration: demoPlan.expected_duration,
        area: demoPlan.area ?? demoPlan.venue_name,
        venueName: demoPlan.is_private_venue ? demoPlan.area ?? 'Private locality' : demoPlan.venue_name,
        address: resolvedAddr,
        meetingPoint: demoPlan.meeting_point,
        city: demoPlan.city,
        distanceKm: demoPlan.distance_km,
        budgetLabel:
          demoPlan.budget_range_label ??
          (demoPlan.estimated_budget_minor > 0
            ? `${formatMinorCurrency(demoPlan.estimated_budget_minor, demoPlan.currency)} per person`
            : 'Not specified'),
        maxParticipants: demoPlan.max_participants,
        currentParticipants: demoPlan.current_participants + (localReq?.status === 'accepted' && !isHost ? 1 : 0),
        spotsLeft: Math.max(0, spotsLeft - (localReq?.status === 'accepted' && !isHost ? 1 : 0)),
        displayStatus,
        hostId: demoPlan.host_id,
        hostName: demoPlan.host_name,
        hostFirstName: demoPlan.host_name.split(/\s+/)[0],
        hostAge: demoPlan.host_age ?? null,
        hostBio: demoPlan.host_bio ?? null,
        hostAvatar: demoPlan.host_avatar_url,
        hostVerified: Boolean(demoPlan.host_identity_verified),
        hostPlansCount: demoPlan.host_plans_count ?? 5,
        participants: demoPlan.participants_preview,
        additionalNotes: demoPlan.additional_notes ?? null,
        isHost,
        isJoined: !isHost && localReq?.status === 'accepted',
        isPrivateVenue: Boolean(demoPlan.is_private_venue),
        locationTbd: Boolean(demoPlan.location_tbd),
        manualEventUnverified: Boolean(demoPlan.manual_event_unverified),
        ticketArrangement: demoPlan.ticket_arrangement ?? null,
        categoryDetails: demoPlan.category_details ?? null,
        myRequestStatus: localReq?.status ?? null,
        myRequestId: localReq?.id ?? null,
        isSaved: outsee.interestedPlanIds.includes(demoPlan.id),
        rawPlan: demoPlan as unknown as DemoPlan,
      };
    }

    const d = query.data;
    if (!d?.plan) return null;
    const p = d.plan;
    const isHost = Boolean(user && p.host_id === user.id);
    const isJoined = Boolean(user && d.participants.some((m) => m.user_id === user.id));
    const spotsLeft = Math.max(0, p.max_participants - p.current_participants);
    const displayStatus: 'active' | 'almost_full' | 'full' | 'expired' | 'cancelled' =
      p.status === 'cancelled'
        ? 'cancelled'
        : p.status === 'completed' || new Date(p.starts_at).getTime() < Date.now()
        ? 'expired'
        : spotsLeft <= 0 || p.status === 'closed'
        ? 'full'
        : spotsLeft <= 2
        ? 'almost_full'
        : 'active';

    const hostFullName = p.host?.full_name || 'OUTSY Host';
    const hostAge = p.host?.birth_year ? new Date().getFullYear() - p.host.birth_year : null;
    return {
      id: p.id,
      isDemo: false,
      title: p.title,
      description: p.description || '',
      categoryName: p.category?.name ?? 'Experience',
      gallery: [getPlanImageUri({
        cover_image_url: p.cover_image_url,
        category_slug: p.category?.slug,
        category_name: p.category?.name,
        title: p.title,
      })],
      startsAt: p.starts_at,
      expectedDuration: null as string | null,
      area: p.area || p.venue_name,
      venueName: p.venue_name,
      address: p.address,
      meetingPoint: p.meeting_point,
      city: p.city,
      distanceKm: null as number | null,
      budgetLabel:
        p.estimated_budget_minor > 0
          ? `${formatMinorCurrency(p.estimated_budget_minor, p.currency)} per person`
          : 'Not specified',
      maxParticipants: p.max_participants,
      currentParticipants: p.current_participants,
      spotsLeft,
      displayStatus,
      hostId: p.host_id,
      hostName: hostFullName,
      hostFirstName: hostFullName.split(/\s+/)[0],
      hostAge,
      hostBio: p.host?.bio ?? null,
      hostAvatar: p.host?.avatar_url ?? null,
      hostVerified: Boolean(p.host?.identity_verified),
      hostPlansCount: null as number | null,
      participants: d.participants.map((m) => ({
        id: m.user_id,
        full_name: m.profile?.full_name || 'Member',
        first_name: (m.profile?.full_name || 'Member').split(/\s+/)[0],
        avatar_url: m.profile?.avatar_url || '',
      })),
      additionalNotes: (p.joining_rules
        ? { requirements: p.joining_rules }
        : null) as {
        dress_code?: string;
        meeting_instructions?: string;
        things_to_bring?: string;
        requirements?: string;
      } | null,
      isHost,
      isJoined,
      isPrivateVenue: false,
      locationTbd: false,
      manualEventUnverified: false,
      ticketArrangement: null as 'self' | 'host' | 'coordinate' | null,
      categoryDetails: null as Record<string, string> | null,
      myRequestStatus:
        d.myRequest?.status === 'approved'
          ? 'accepted'
          : d.myRequest?.status === 'rejected'
          ? 'declined'
          : d.myRequest?.status === 'pending'
          ? 'pending'
          : d.myRequest?.status === 'withdrawn'
          ? 'withdrawn'
          : null,
      myRequestId: d.myRequest?.id ?? null,
      isSaved: d.isSaved || outsee.interestedPlanIds.includes(p.id),
      rawPlan: p,
    };
  }, [demoPlan, query.data, user, outsee.joinRequests, outsee.interestedPlanIds, outsee.privateAddresses]);

  const threadMessages = model ? outsee.organizerMessages[model.id] ?? [] : [];

  if (!isDemoId && query.isLoading) {
    return (
      <Screen>
        <EmptyState icon="hourglass-outline" title="Loading plan..." message="Fetching details." />
      </Screen>
    );
  }

  if (!model) {
    return (
      <Screen>
        <EmptyState
          icon="alert-circle-outline"
          title="Plan unavailable"
          message="This plan may have been removed or expired."
          actionLabel="Back to Discover"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/explore'))}
        />
      </Screen>
    );
  }

  const handleToggleInterested = async () => {
    const nowSaved = outsee.toggleInterested(model.id);
    if (user && isSupabaseConfigured && !model.isDemo) {
      await toggleSavePlan(user.id, model.id, !nowSaved).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['saved-ids', user.id] });
      queryClient.invalidateQueries({ queryKey: ['saved-plans-full', user.id] });
    }
    flash(nowSaved ? 'Saved to Interested' : 'Removed from Interested');
  };

  const handleShare = async () => {
    const res = await sharePlan({
      id: model.id,
      title: model.title,
      city: model.city,
      venue_name: model.venueName,
      starts_at: model.startsAt,
    } as any);
    if (res === 'copied') flash('Plan link copied');
  };

  const openRequestSheet = () => {
    if (model.myRequestStatus === 'pending') return;
    if (model.isJoined) {
      router.push('/(tabs)/my-plans');
      return;
    }
    if (model.displayStatus === 'full' || model.displayStatus === 'expired' || model.displayStatus === 'cancelled') {
      return;
    }
    if (!model.isDemo && !user) {
      router.push('/(auth)/login');
      return;
    }
    setRequestError(null);
    setRequestStep('form');
    setRequestSheetOpen(true);
  };

  const handleSendRequest = async () => {
    if (submitting) return;
    if (model.myRequestStatus === 'pending' || model.isJoined) {
      setRequestError('You have already sent a request for this plan.');
      return;
    }
    if (model.spotsLeft <= 0 || model.displayStatus !== 'active' && model.displayStatus !== 'almost_full') {
      setRequestError('Sorry, this plan is no longer accepting new requests.');
      return;
    }

    setRequestError(null);
    setSubmitting(true);
    try {
      // One-tap UX: if user is still recording when they tap Send Request, auto-stop & attach!
      let finalVoice = voiceNote;
      if (joinRecorderRef.current?.isRecording()) {
        finalVoice = await joinRecorderRef.current.stopAndCapture();
      }
      if (model.isDemo) {
        const quotaRes = useMonetizationStore.getState().consumeQuota(
          'social_join_requests',
          `social-req-${user?.id ?? 'me'}-${model.id}`,
          model.id
        );
        if (!quotaRes.ok) {
          setRequestSheetOpen(false);
          useMonetizationStore.getState().openPaywall('social_join_requests', 'social');
          return;
        }
        await new Promise((r) => setTimeout(r, 300));
        outsee.createJoinRequestLocal(
          model.id,
          joinNote,
          finalVoice?.uri ?? null,
          finalVoice?.durationMs ?? null
        );
        useMonetizationStore.getState().recordPlanEvent(model.id, 'requests');
        setRequestStep('success');
      } else {
        const quotaRes = useMonetizationStore.getState().consumeQuota(
          'social_join_requests',
          `social-req-${user?.id ?? 'me'}-${model.id}`,
          model.id
        );
        if (!quotaRes.ok) {
          setRequestSheetOpen(false);
          useMonetizationStore.getState().openPaywall('social_join_requests', 'social');
          return;
        }
        const res = await joinOrRequestPlan(model.id, joinNote.trim());
        if (res.outcome === 'requested' && res.request_id && finalVoice && user) {
          await uploadVoiceJoinNote(
            model.id,
            res.request_id,
            user.id,
            finalVoice.uri,
            finalVoice.durationMs,
            finalVoice.waveform
          ).catch(() => {});
        }
        outsee.createJoinRequestLocal(
          model.id,
          joinNote,
          finalVoice?.uri ?? null,
          finalVoice?.durationMs ?? null
        );
        queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
        queryClient.invalidateQueries({ queryKey: ['my-plans'] });
        setRequestStep('success');
      }
      setJoinNote('');
      setVoiceNote(null);
    } catch (e) {
      setRequestError(normalizeError(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (model.isDemo) {
      outsee.withdrawJoinRequestLocal(model.id);
      flash('Request withdrawn');
      return;
    }
    if (!model.myRequestId) return;
    try {
      await withdrawJoinRequest(model.myRequestId);
      outsee.withdrawJoinRequestLocal(model.id);
      queryClient.invalidateQueries({ queryKey: ['plan-detail', id] });
      flash('Request withdrawn');
    } catch (e) {
      Alert.alert('Error', normalizeError(e));
    }
  };

  const handleSendContactMessage = async () => {
    if (sendingMsg) return;
    setSendingMsg(true);
    try {
      // One-tap UX: auto-finish & send voice note if user taps Send while recording
      let finalVoice = contactVoice;
      if (contactRecorderRef.current?.isRecording()) {
        finalVoice = await contactRecorderRef.current.stopAndCapture();
      }
      const text = contactDraft.trim();
      if (!text && !finalVoice) return;
      outsee.sendOrganizerMessageLocal({
        planId: model.id,
        hostId: model.hostId,
        hostName: model.hostName,
        hostAvatar: model.hostAvatar,
        text: text || undefined,
        voiceUri: finalVoice?.uri ?? null,
        voiceDurationMs: finalVoice?.durationMs ?? null,
      });
      setContactDraft('');
      setContactVoice(null);
      flash('Message sent to organizer (does not send a join request)');
    } finally {
      setSendingMsg(false);
    }
  };

  const statusPill =
    model.displayStatus === 'cancelled'
      ? { label: 'Cancelled', bg: '#F6E1DF', fg: '#B5423E' }
      : model.displayStatus === 'expired'
      ? { label: 'Expired', bg: '#EAE3DC', fg: '#817A76' }
      : model.displayStatus === 'full'
      ? { label: 'Plan Full', bg: '#F8ECD7', fg: '#9A631A' }
      : { label: `${model.spotsLeft} spot${model.spotsLeft === 1 ? '' : 's'} left`, bg: '#FAF6F1', fg: '#242120' };

  const progressPct = Math.min(100, Math.round((model.currentParticipants / Math.max(1, model.maxParticipants)) * 100));

  const primaryBtnLabel = model.isHost
    ? 'Manage Plan'
    : model.isJoined
    ? 'View My Plan'
    : model.myRequestStatus === 'pending'
    ? 'Request Pending'
    : model.displayStatus === 'full'
    ? 'Plan Full'
    : model.displayStatus === 'cancelled'
    ? 'Plan Cancelled'
    : model.displayStatus === 'expired'
    ? 'Plan Expired'
    : 'Request to Join';

  const primaryBtnDisabled =
    model.myRequestStatus === 'pending' ||
    (!model.isHost &&
      !model.isJoined &&
      (model.displayStatus === 'full' ||
        model.displayStatus === 'cancelled' ||
        model.displayStatus === 'expired'));

  const hasNotes = Boolean(
    model.ticketArrangement ||
      (model.categoryDetails && Object.keys(model.categoryDetails).length > 0) ||
      (model.additionalNotes &&
        (model.additionalNotes.dress_code ||
          model.additionalNotes.meeting_instructions ||
          model.additionalNotes.things_to_bring ||
          model.additionalNotes.requirements))
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 118 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Image Gallery */}
        <View style={styles.galleryWrap}>
          {model.gallery.length > 0 ? (
            <Image
              source={resolveImageSource(model.gallery[Math.min(galleryIdx, model.gallery.length - 1)])}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.galleryFallback, { backgroundColor: theme.surfaceMuted }]}>
              <Ionicons name="image-outline" size={44} color={theme.textMuted} />
            </View>
          )}
          <View style={styles.galleryScrim} pointerEvents="none" />

          {/* Floating Back / Share / Save buttons */}
          <SafeAreaView edges={['top']} style={styles.galleryTopBar}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/explore'))}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={styles.glassCircle}
            >
              <Ionicons name="arrow-back" size={20} color="#FAF6F1" />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel="Share plan"
                style={styles.glassCircle}
              >
                <Ionicons name="share-outline" size={19} color="#FAF6F1" />
              </Pressable>
              <Pressable
                onPress={handleToggleInterested}
                accessibilityRole="button"
                accessibilityLabel={model.isSaved ? 'Remove from Interested' : 'Save to Interested'}
                style={styles.glassCircle}
              >
                <Ionicons
                  name={model.isSaved ? 'heart' : 'heart-outline'}
                  size={20}
                  color={model.isSaved ? '#E7795D' : '#FAF6F1'}
                />
              </Pressable>
            </View>
          </SafeAreaView>

          {model.gallery.length > 1 ? (
            <>
              <View style={styles.galleryTapZones}>
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => setGalleryIdx((i) => (i > 0 ? i - 1 : model.gallery.length - 1))}
                />
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => setGalleryIdx((i) => (i + 1) % model.gallery.length)}
                />
              </View>
              <View style={styles.dotsRow}>
                {model.gallery.map((_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      { backgroundColor: i === galleryIdx ? '#FAF6F1' : 'rgba(250,246,241,0.45)' },
                    ]}
                  />
                ))}
              </View>
            </>
          ) : null}
        </View>

        {/* Main Editorial Sheet Body */}
        <View style={[styles.bodySheet, { backgroundColor: theme.background }]}>
          {inlineFeedback ? (
            <View style={[styles.feedbackPill, { backgroundColor: theme.sage }]}>
              <Ionicons name="checkmark-circle" size={15} color={theme.success} />
              <Text style={[typography.captionStrong, { color: theme.text }]}>{inlineFeedback}</Text>
            </View>
          ) : null}

          <View style={styles.badgeRow}>
            <View style={[styles.catBadge, { backgroundColor: '#3F6B48' }]}>
              <Text style={styles.catBadgeText}>{model.categoryName}</Text>
            </View>
            <View style={[styles.statusBadge, { backgroundColor: statusPill.bg }]}>
              <Text style={[styles.statusBadgeText, { color: statusPill.fg }]}>
                {statusPill.label}
              </Text>
            </View>
            {model.isPrivateVenue ? (
              <Badge label="Address private" tone="neutral" icon="lock-closed-outline" />
            ) : null}
            {model.manualEventUnverified ? (
              <Badge label="Manually entered · unverified" tone="warning" />
            ) : null}
          </View>

          <Text style={[typography.display, { color: theme.text }]}>{model.title}</Text>

          {/* Key Plan Metadata */}
          <Card style={{ gap: spacing.sm + 2 }}>
            <InfoLine
              icon="calendar-outline"
              label={format(new Date(model.startsAt), 'EEEE, d MMM · h:mm a')}
              sub={model.expectedDuration ? `Duration: ${model.expectedDuration}` : undefined}
            />
            <InfoLine
              icon="location-outline"
              label={`${model.area}, ${model.city}${model.distanceKm != null ? ` · ${Math.round(model.distanceKm)} km away` : ''}`}
              sub={
                model.isJoined || model.isHost
                  ? model.address || model.meetingPoint || undefined
                  : model.isPrivateVenue
                  ? 'Exact residential address is private and revealed only after your request is accepted.'
                  : model.locationTbd
                  ? 'Exact venue to be decided — shared in group chat once confirmed.'
                  : 'Exact venue / meeting spot shared once your request is accepted.'
              }
            />
            <InfoLine icon="wallet-outline" label={model.budgetLabel} />
          </Card>

          {/* Pending / Declined / Joined Status Callout */}
          {model.myRequestStatus === 'pending' ? (
            <Card
              style={[
                styles.statusCard,
                {
                  backgroundColor: theme.warningSoft,
                  borderColor: theme.mode === 'dark' ? 'rgba(229, 190, 122, 0.35)' : '#E5CFA2',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="time-outline" size={20} color={theme.warning} />
                <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>Request Pending</Text>
              </View>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                Waiting for {model.hostFirstName} to review your request. You&apos;ll be notified as soon as there&apos;s an update.
              </Text>
              <Button title="Withdraw request" variant="outline" size="sm" onPress={handleWithdraw} />
            </Card>
          ) : model.myRequestStatus === 'declined' ? (
            <Card style={[styles.statusCard, { backgroundColor: theme.surfaceMuted }]}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>
                Not selected this time
              </Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                No worries — plenty of other great plans are happening around {model.city}.
              </Text>
            </Card>
          ) : null}

          {/* Private / Unverified Venue Safety Notice */}
          {(model.isPrivateVenue || model.manualEventUnverified) && !model.isHost ? (
            <Card
              style={{
                gap: 6,
                backgroundColor: theme.warningSoft,
                borderColor: theme.warning,
                borderWidth: 1,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="shield-checkmark-outline" size={16} color={theme.warning} />
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  {model.isPrivateVenue ? 'Private Venue Safety Notice' : 'Unverified Location Notice'}
                </Text>
              </View>
              <Text style={[typography.caption, { color: theme.textSecondary, lineHeight: 18 }]}>
                Exact private addresses stay hidden until accepted. Meet in public first when meeting new people, and share your plan with a Trusted Contact.
              </Text>
              <Pressable onPress={() => router.push('/safety')} hitSlop={6}>
                <Text style={[typography.captionStrong, { color: theme.coral }]}>
                  Open Safety Centre →
                </Text>
              </Pressable>
            </Card>
          ) : null}

          {/* Host Plan Insights & Boost */}
          {model.isHost ? <PlanInsightsCard planId={model.id} mode="social" /> : null}

          {/* Post-Plan Experience & Rating (for joined participants or host) */}
          {(model.isJoined || model.isHost) ? (
            <PlanExperienceCard planId={model.id} planTitle={model.title} />
          ) : null}

          {/* About This Plan */}
          {model.description ? (
            <Card style={{ gap: 6 }}>
              <Text style={[typography.h2, { color: theme.text }]}>About this plan</Text>
              <Text style={[typography.body, { color: theme.textSecondary, lineHeight: 22 }]}>
                {model.description}
              </Text>
            </Card>
          ) : null}

          {/* Availability & Group Size */}
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[typography.h2, { color: theme.text }]}>Availability</Text>
              <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
                {model.currentParticipants} of {model.maxParticipants} spots filled
              </Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: theme.surfaceMuted }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progressPct}%`,
                    backgroundColor: model.displayStatus === 'full' ? '#9A631A' : '#2E6A47',
                  },
                ]}
              />
            </View>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {model.spotsLeft > 0
                ? `${model.spotsLeft} spot${model.spotsLeft === 1 ? '' : 's'} remaining`
                : 'This plan is currently full'}
            </Text>
          </Card>

          {/* Who's Going */}
          <Card style={{ gap: spacing.md }}>
            <Text style={[typography.h2, { color: theme.text }]}>
              Who&apos;s going? ({model.participants.length})
            </Text>
            <View style={styles.goingRow}>
              {model.participants.map((person) => (
                <Pressable
                  key={person.id}
                  onPress={() => router.push(`/profile/${person.id}` as never)}
                  style={styles.goingPerson}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${person.first_name}'s profile`}
                >
                  <Avatar uri={person.avatar_url} name={person.full_name} size={46} />
                  <Text style={[typography.micro, { color: theme.text }]} numberOfLines={1}>
                    {person.first_name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Card>

          {/* Host Information */}
          <Card style={{ gap: spacing.md }}>
            <Text style={[typography.h2, { color: theme.text }]}>Your host</Text>
            <View style={styles.hostHeader}>
              <Avatar uri={model.hostAvatar} name={model.hostName} size={52} />
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[typography.h3, { color: theme.text }]}>
                    {model.hostFirstName}
                    {model.hostAge ? `, ${model.hostAge}` : ''}
                  </Text>
                  {model.hostVerified ? (
                    <Badge label="Verified" tone="success" icon="checkmark-circle" />
                  ) : null}
                </View>
                {model.hostPlansCount != null ? (
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    {model.hostPlansCount} plans hosted
                  </Text>
                ) : null}
                {model.hostBio ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={2}>
                    {model.hostBio}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                title="View Profile"
                variant="outline"
                size="sm"
                onPress={() => router.push(`/profile/${model.hostId}` as never)}
                style={{ flex: 1 }}
              />
              {!model.isHost ? (
                <Button
                  title={`Message ${model.hostFirstName}`}
                  variant="secondary"
                  size="sm"
                  icon="chatbubble-outline"
                  onPress={() => setContactOpen(true)}
                  style={{ flex: 1.4 }}
                />
              ) : null}
            </View>
            {!model.isHost ? (
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                Messaging {model.hostFirstName} asks a question — it does not send a join request.
              </Text>
            ) : null}
          </Card>

          {/* Additional Notes (only shown when present) */}
          {hasNotes ? (
            <Card style={{ gap: spacing.sm }}>
              <Text style={[typography.h2, { color: theme.text }]}>Additional notes</Text>
              {model.additionalNotes?.dress_code ? (
                <NoteItem label="Dress code" value={model.additionalNotes.dress_code} />
              ) : null}
              {model.additionalNotes?.meeting_instructions ? (
                <NoteItem label="Meeting instructions" value={model.additionalNotes.meeting_instructions} />
              ) : null}
              {model.additionalNotes?.things_to_bring ? (
                <NoteItem label="Things to bring" value={model.additionalNotes.things_to_bring} />
              ) : null}
              {model.additionalNotes?.requirements ? (
                <NoteItem label="Details" value={model.additionalNotes.requirements} />
              ) : null}
              {model.ticketArrangement ? (
                <NoteItem
                  label="Tickets"
                  value={
                    model.ticketArrangement === 'self'
                      ? 'Everyone books their own ticket'
                      : model.ticketArrangement === 'host'
                      ? 'Host arranges tickets for everyone'
                      : 'Group coordinates tickets together'
                  }
                />
              ) : null}
              {model.categoryDetails
                ? Object.entries(model.categoryDetails).map(([k, v]) => (
                    <NoteItem
                      key={k}
                      label={k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
                      value={v}
                    />
                  ))
                : null}
            </Card>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky Bottom Action Area */}
      <View
        style={[
          styles.stickyBar,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 14),
          },
          shadows.elevated,
        ]}
      >
        <Button
          title={primaryBtnLabel}
          size="lg"
          disabled={primaryBtnDisabled}
          onPress={() => {
            if (model.isHost) router.push(`/plans/${model.id}/manage` as never);
            else openRequestSheet();
          }}
          style={{ flex: 1 }}
        />
        <Pressable
          onPress={handleToggleInterested}
          accessibilityRole="button"
          accessibilityLabel={model.isSaved ? 'Saved in Interested. Tap to remove.' : 'Save to Interested'}
          style={({ pressed }) => [
            styles.heartSquareBtn,
            {
              backgroundColor: model.isSaved ? theme.blush : theme.surfaceMuted,
              borderColor: model.isSaved ? theme.mutedRose : theme.border,
              opacity: pressed ? 0.8 : 1,
            },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
          ]}
        >
          <Ionicons
            name={model.isSaved ? 'heart' : 'heart-outline'}
            size={24}
            color={model.isSaved ? '#C44A47' : theme.text}
          />
        </Pressable>
      </View>

      {/* REQUEST TO JOIN BOTTOM SHEET */}
      <Modal
        visible={requestSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRequestSheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay, justifyContent: 'center', padding: spacing.lg }]}
          onPress={() => !submitting && setRequestSheetOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: theme.surface, borderRadius: radius.xl, maxHeight: '90%' }]}
          >
            <ScrollView contentContainerStyle={{ gap: spacing.md }} showsVerticalScrollIndicator={false}>
            {requestStep === 'form' ? (
              <>
                <View style={{ alignItems: 'center', gap: 4 }}>
                  <View style={[styles.dragHandle, { backgroundColor: theme.borderStrong }]} />
                  <Text style={[typography.h1, { color: theme.text }]}>Request to Join</Text>
                  <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                    Let {model.hostFirstName} know you&apos;d like to be part of this plan.
                  </Text>
                </View>

                <View style={[styles.sheetPlanPreview, { backgroundColor: theme.surfaceMuted }]}>
                  {model.gallery[0] ? (
                    <Image source={resolveImageSource(model.gallery[0])} style={styles.previewThumb} />
                  ) : null}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                      {model.title}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {format(new Date(model.startsAt), 'EEE, d MMM · h:mm a')}
                    </Text>
                    <Text style={[typography.micro, { color: theme.textSecondary }]}>
                      Hosted by {model.hostFirstName}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 6 }}>
                  <Text style={[typography.captionStrong, { color: theme.text }]}>
                    Add a message (optional)
                  </Text>
                  <TextInput
                    value={joinNote}
                    onChangeText={setJoinNote}
                    maxLength={300}
                    multiline
                    placeholder="Hey! This sounds fun. I'd love to join!"
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.sheetInput,
                      { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                    ]}
                  />
                </View>

                {voiceNote ? (
                  <VoicePlayer
                    localUri={voiceNote.uri}
                    durationMs={voiceNote.durationMs}
                    waveform={voiceNote.waveform}
                    label="Voice note"
                    onDelete={() => setVoiceNote(null)}
                  />
                ) : (
                  <VoiceRecorder
                    ref={joinRecorderRef}
                    label="Add a voice note"
                    onRecorded={setVoiceNote}
                    onRecordingChange={setIsRecordingJoin}
                  />
                )}

                {requestError ? (
                  <Text style={[typography.captionStrong, { color: theme.error }]}>{requestError}</Text>
                ) : null}

                <View style={{ gap: 8 }}>
                  <Button
                    title="Send Request"
                    size="lg"
                    loading={submitting}
                    onPress={handleSendRequest}
                  />
                  <Button
                    title="Cancel"
                    variant="ghost"
                    onPress={() => setRequestSheetOpen(false)}
                  />
                </View>
              </>
            ) : (
              <View style={styles.successWrap}>
                <View style={styles.successCircle}>
                  <Ionicons name="checkmark" size={34} color="#FFFFFF" />
                </View>
                <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
                  Request Sent!
                </Text>
                <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center' }]}>
                  Your request has been sent to {model.hostFirstName}. You&apos;ll be notified when there&apos;s an update.
                </Text>
                <View style={[styles.pendingPill, { backgroundColor: theme.warningSoft }]}>
                  <Ionicons name="time-outline" size={14} color={theme.warning} />
                  <Text style={[typography.captionStrong, { color: theme.warning }]}>Pending</Text>
                </View>
                <View style={{ width: '100%', gap: 8, marginTop: 6 }}>
                  <Button
                    title="View My Plans"
                    size="lg"
                    onPress={() => {
                      setRequestSheetOpen(false);
                      router.push('/(tabs)/my-plans');
                    }}
                  />
                  <Button
                    title="Keep Exploring"
                    variant="ghost"
                    onPress={() => setRequestSheetOpen(false)}
                  />
                </View>
              </View>
            )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* CONTACT ORGANIZER MODAL (Text + Voice, strictly separate from Join Request!) */}
      <Modal
        visible={contactOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setContactOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay, justifyContent: 'center', padding: spacing.lg }]}
          onPress={() => setContactOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: theme.surface, borderRadius: radius.xl, maxHeight: '90%' }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar uri={model.hostAvatar} name={model.hostName} size={38} />
                <View>
                  <Text style={[typography.h3, { color: theme.text }]}>Message {model.hostFirstName}</Text>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    Ask a question · Does not request to join
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setContactOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 240 }} contentContainerStyle={{ gap: 8, paddingVertical: 6 }}>
              {threadMessages.length === 0 ? (
                <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center', paddingVertical: 16 }]}>
                  Start a conversation with {model.hostFirstName} about timing, venue, or vibe.
                </Text>
              ) : (
                threadMessages.map((m) => (
                  <View
                    key={m.id}
                    style={[
                      styles.msgBubble,
                      {
                        alignSelf: m.sender === 'me' ? 'flex-end' : 'flex-start',
                        backgroundColor: m.sender === 'me' ? theme.primary : theme.surfaceMuted,
                      },
                    ]}
                  >
                    {m.text ? (
                      <Text style={[typography.body, { color: m.sender === 'me' ? theme.primaryText : theme.text }]}>
                        {m.text}
                      </Text>
                    ) : null}
                    {m.voiceUri ? (
                      <Text style={[typography.captionStrong, { color: m.sender === 'me' ? theme.primaryText : theme.text }]}>
                        Voice message ({Math.round((m.voiceDurationMs ?? 1000) / 1000)}s)
                      </Text>
                    ) : null}
                    <Text
                      style={[
                        typography.micro,
                        {
                          color: m.sender === 'me' ? 'rgba(250,246,241,0.72)' : theme.textMuted,
                          marginTop: 2,
                          textAlign: 'right',
                        },
                      ]}
                    >
                      {format(new Date(m.createdAt), 'h:mm a')} · Sent
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>

            {contactVoice ? (
              <VoicePlayer
                localUri={contactVoice.uri}
                durationMs={contactVoice.durationMs}
                waveform={contactVoice.waveform}
                label="Voice note"
                onDelete={() => setContactVoice(null)}
              />
            ) : (
              <VoiceRecorder
                ref={contactRecorderRef}
                label="Add a voice note"
                onRecorded={setContactVoice}
                onRecordingChange={setIsRecordingContact}
              />
            )}

            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={contactDraft}
                onChangeText={setContactDraft}
                maxLength={500}
                placeholder={`Message ${model.hostFirstName}...`}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.contactInput,
                  { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                ]}
              />
              <Button
                title="Send"
                size="sm"
                icon="arrow-up"
                loading={sendingMsg}
                disabled={!contactDraft.trim() && !contactVoice && !isRecordingContact}
                onPress={handleSendContactMessage}
              />
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 }}>
              <Pressable
                onPress={() => {
                  outsee.blockHostLocal(model.hostId);
                  setContactOpen(false);
                  flash(`${model.hostFirstName} blocked from your Discover feed`);
                }}
              >
                <Text style={[typography.micro, { color: theme.textMuted }]}>Block organizer</Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (user && isSupabaseConfigured && !model.isDemo) {
                    await submitReport({
                      reporterId: user.id,
                      targetType: 'plan',
                      targetId: model.id,
                      reason: 'Safety or guideline concern',
                    }).catch(() => {});
                  }
                  flash('Reported for moderation review');
                }}
              >
                <Text style={[typography.micro, { color: theme.error }]}>Report</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function InfoLine({
  icon,
  label,
  sub,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <Ionicons name={icon} size={18} color={theme.text} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>{label}</Text>
        {sub ? <Text style={[typography.caption, { color: theme.textMuted }]}>{sub}</Text> : null}
      </View>
    </View>
  );
}

function NoteItem({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[typography.micro, { color: theme.textMuted }]}>{label.toUpperCase()}</Text>
      <Text style={[typography.body, { color: theme.textSecondary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  galleryWrap: { height: 320, width: '100%', position: 'relative', backgroundColor: '#242120' },
  galleryFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  galleryScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 110,
    backgroundColor: 'rgba(20,18,17,0.36)',
  },
  galleryTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    zIndex: 5,
  },
  glassCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(36, 33, 32, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryTapZones: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: 'row',
    zIndex: 2,
  },
  dotsRow: {
    position: 'absolute',
    bottom: 26,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
    zIndex: 4,
  },
  dot: { width: 22, height: 3, borderRadius: 2 },
  bodySheet: {
    marginTop: -20,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: spacing.xl,
    gap: spacing.md,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  badgeRow: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  catBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full },
  catBadgeText: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: '#FAF6F1' },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full },
  statusBadgeText: { fontFamily: 'Inter_700Bold', fontSize: 12 },
  statusCard: { gap: spacing.sm, borderWidth: 1 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  goingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  goingPerson: { alignItems: 'center', gap: 5, width: 58 },
  hostHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  heartSquareBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 500,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
    ...shadows.elevated,
  },
  dragHandle: { width: 42, height: 4, borderRadius: 2, marginBottom: 6 },
  sheetPlanPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  previewThumb: { width: 56, height: 56, borderRadius: radius.md },
  sheetInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 84,
    textAlignVertical: 'top',
    ...typography.body,
  },
  successWrap: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#2E6A47',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  msgBubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  contactInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...typography.body,
  },
});
