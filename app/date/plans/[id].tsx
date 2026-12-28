import React, { useMemo, useRef, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Avatar, Badge, Button, Card, Chip, EmptyState, Screen } from '../../../src/components/ui';
import { PlanInsightsCard } from '../../../src/components/PlanInsightsCard';
import { useMonetizationStore } from '../../../src/store/monetizationStore';
import {
  VoicePlayer,
  VoiceRecorder,
  type VoiceRecordResult,
  type VoiceRecorderHandle,
} from '../../../src/components/VoiceComponents';
import { DEMO_DATE_PLANS, DEMO_DATE_USERS } from '../../../src/data/dateDemoData';
import {
  computeDateChemistry,
  DATE_CHECKIN_OPTIONS,
  DATE_ICEBREAKERS,
  DATE_VIBE_OPTIONS,
  DATING_INTENTION_LABELS,
  evaluateDateCompatibility,
  getPersonPhotosForPlan,
  makeBlockPairKey,
  type DateCheckInOutcome,
  type DatePrivateFeedback,
} from '../../../src/lib/dateCompatibility';
import { getActiveDateUserProfile } from '../../../src/lib/dateUserHelper';
import { resolveImageSource } from '../../../src/lib/imageSource';
import { computeSharedInterests } from '../../../src/lib/profileCompletion';
import { sharePlan } from '../../../src/lib/share';
import { Alert } from '../../../src/lib/alert';
import { useAuthStore } from '../../../src/store/authStore';
import { useDateStore } from '../../../src/store/dateStore';
import { useOutseeStore } from '../../../src/store/outseeStore';
import { useTheme } from '../../../src/store/themeStore';
import { radius, spacing, typography } from '../../../src/theme/tokens';

const REPORT_REASONS = [
  'Inappropriate behavior',
  'Fake profile',
  'Harassment',
  'Spam',
  'Unsafe activity',
  'Other',
];

export default function DatePlanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { user, profile } = useAuthStore();
  const outsee = useOutseeStore();
  const dateStore = useDateStore();

  const [introSheetOpen, setIntroSheetOpen] = useState(false);
  const [selectedIcebreaker, setSelectedIcebreaker] = useState<string | null>(null);
  const [introText, setIntroText] = useState('');
  const [voiceNote, setVoiceNote] = useState<VoiceRecordResult | null>(null);
  const recorderRef = useRef<VoiceRecorderHandle>(null);
  const [checkInOutcome, setCheckInOutcome] = useState<DateCheckInOutcome | null>(null);
  const [feedback, setFeedback] = useState<DatePrivateFeedback>({});
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [heroIdx, setHeroIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2500);
  };

  const me = useMemo(
    () =>
      getActiveDateUserProfile({
        authUserId: user?.id,
        profile,
        outsee,
        datePrefs: dateStore.prefs,
      }),
    [user?.id, profile, outsee, dateStore.prefs]
  );

  const plan = useMemo(
    () =>
      (id ? dateStore.createdPlans[id] : undefined) ??
      DEMO_DATE_PLANS.find((p) => p.id === id) ??
      null,
    [id, dateStore.createdPlans]
  );

  if (!plan) {
    return (
      <Screen scroll maxWidth={520} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <EmptyState
          icon="heart-dislike-outline"
          title="Date plan not found"
          message="This Date plan may have expired or been removed."
          actionLabel="Back to Date Discover"
          onAction={() => router.replace('/(date)/discover')}
        />
      </Screen>
    );
  }

  const creator = DEMO_DATE_USERS[plan.creatorId] ?? {
    ...me,
    userId: plan.creatorId,
    displayName: plan.creatorName,
    age: plan.creatorAge,
    bio: '',
    interests: plan.creatorInterests,
    verified: plan.creatorVerified,
  };

  const isHost = plan.creatorId === me.userId;
  const isSaved = dateStore.savedPlanIds.includes(plan.id);
  const blockedPairs = new Set(outsee.blockedHostIds.map((bid) => makeBlockPairKey(me.userId, bid)));
  const isBlocked = blockedPairs.has(makeBlockPairKey(me.userId, plan.creatorId));

  const myInterest = Object.values(dateStore.interests).find(
    (i) => i.planId === plan.id && i.senderId === me.userId && i.status !== 'withdrawn'
  );
  const incomingInterests = Object.values(dateStore.interests).filter(
    (i) => i.planId === plan.id && i.creatorId === me.userId
  );
  const confirmation = dateStore.confirmations[plan.id] ?? null;
  const linkedConv = Object.values(dateStore.conversations).find((c) => c.planId === plan.id) ?? null;

  const shared = computeSharedInterests(me.interests, plan.creatorInterests);
  const chemistry = computeDateChemistry(me, creator, plan);
  const vibeDef = plan.vibe ? DATE_VIBE_OPTIONS.find((v) => v.key === plan.vibe) : null;
  const checkIn = dateStore.checkIns[plan.id] ?? null;
  const compat = isHost
    ? { compatible: true, reasons: [], distanceKm: null }
    : evaluateDateCompatibility({ plan, creator, viewer: me, blockedPairs });

  const handleSendInterest = async () => {
    const quotaCheck = useMonetizationStore.getState().checkQuota('date_interests');
    if (!quotaCheck.allowed) {
      setIntroSheetOpen(false);
      useMonetizationStore.getState().openPaywall('date_interests', 'date');
      return;
    }
    let finalVoice = voiceNote;
    if (recorderRef.current?.isRecording()) {
      finalVoice = await recorderRef.current.stopAndCapture();
    }
    const res = dateStore.sendDateInterest({
      plan,
      creator,
      sender: me,
      icebreaker: selectedIcebreaker,
      introductionMessage: introText.trim() || selectedIcebreaker || '',
      voiceUri: finalVoice?.uri ?? null,
      voiceDurationMs: finalVoice?.durationMs ?? null,
      blockedIds: outsee.blockedHostIds,
    });
    if (!res.ok) {
      Alert.alert('Cannot send interest', res.error);
      return;
    }
    useMonetizationStore.getState().consumeQuota(
      'date_interests',
      `date-int-${me.userId}-${plan.id}`,
      plan.id
    );
    useMonetizationStore.getState().recordPlanEvent(plan.id, 'interests');
    setIntroSheetOpen(false);
    setSelectedIcebreaker(null);
    setIntroText('');
    setVoiceNote(null);
    flash('Date interest sent!');
  };

  const handleConfirm = () => {
    const res = dateStore.confirmDate({ planId: plan.id, actorId: me.userId });
    if (!res.ok) {
      Alert.alert('Could not confirm', res.error);
      return;
    }
    if (res.status === 'confirmed' && res.conversationId) {
      flash('Date confirmed! Private chat unlocked.');
      router.push(`/date/chat/${res.conversationId}` as never);
    } else {
      flash('Confirmed! Waiting for the other person.');
    }
  };

  const personPhotos = getPersonPhotosForPlan(plan, creator.photos);
  const heroPhotos = personPhotos.length > 0 ? personPhotos : [plan.coverImageUrl];
  const activeHeroUri = heroPhotos[Math.min(heroIdx, heroPhotos.length - 1)] ?? plan.coverImageUrl;

  return (
    <Screen scroll maxWidth={680} contentContainerStyle={styles.container}>
      {/* 1. PERSON-FIRST HERO: Main portrait photo(s) of the person + Floating Header */}
      <View style={styles.heroWrap}>
        <Image
          source={resolveImageSource(activeHeroUri)}
          fadeDuration={0}
          style={styles.heroImg}
          resizeMode="cover"
        />
        {heroPhotos.length > 1 ? (
          <>
            <View style={styles.heroIndicators} pointerEvents="none">
              {heroPhotos.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.heroIndicatorBar,
                    { backgroundColor: idx === heroIdx ? '#FAF6F1' : 'rgba(250,246,241,0.4)' },
                  ]}
                />
              ))}
            </View>
            <View style={styles.heroTapRow} pointerEvents="box-none">
              <Pressable
                style={{ flex: 1 }}
                onPress={() => setHeroIdx((i) => (i > 0 ? i - 1 : heroPhotos.length - 1))}
                accessibilityLabel="Previous person photo"
              />
              <Pressable
                style={{ flex: 1 }}
                onPress={() => setHeroIdx((i) => (i + 1) % heroPhotos.length)}
                accessibilityLabel="Next person photo"
              />
            </View>
          </>
        ) : null}
        <View style={styles.heroTopBar}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(date)/discover'))}
            style={styles.heroIconBtn}
          >
            <Ionicons name="arrow-back" size={20} color="#FAF6F1" />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={async () => {
                const r = await sharePlan({
                  id: plan.id,
                  title: plan.title,
                  city: plan.city,
                  venue_name: plan.area,
                  starts_at: plan.startsAt,
                });
                if (r === 'copied') flash('Plan link copied!');
              }}
              style={styles.heroIconBtn}
            >
              <Ionicons name="share-outline" size={18} color="#FAF6F1" />
            </Pressable>
            {!isHost ? (
              <Pressable
                onPress={() => {
                  const saved = dateStore.toggleSavePlan(plan.id);
                  flash(saved ? 'Saved to Interested (no request sent)' : 'Removed from Saved');
                }}
                style={styles.heroIconBtn}
              >
                <Ionicons name={isSaved ? 'heart' : 'heart-outline'} size={18} color={isSaved ? '#E7795D' : '#FAF6F1'} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      {toast ? (
        <View style={[styles.toastPill, { backgroundColor: theme.sage }]}>
          <Ionicons name="checkmark-circle" size={15} color={theme.success} />
          <Text style={[typography.captionStrong, { color: theme.text }]}>{toast}</Text>
        </View>
      ) : null}

      {/* Person Identity, Bio, Interests, Chemistry & Vibe Prompts FIRST */}
      <Card style={{ gap: spacing.sm }}>
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={[typography.display, { color: theme.text }]}>
              {plan.creatorName}
              {plan.creatorAge ? `, ${plan.creatorAge}` : ''}
            </Text>
            {plan.creatorVerified ? (
              <Ionicons name="checkmark-circle" size={20} color={theme.success} />
            ) : null}
          </View>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {`${creator.locality ? `${creator.locality}, ` : ''}${plan.city}${compat.distanceKm != null ? ` · ${compat.distanceKm} km away` : ''}`}
            {creator.occupation ? ` · ${creator.occupation}` : ''}
          </Text>
          {plan.discloseIntention && plan.intentionOverride ? (
            <View style={{ alignSelf: 'flex-start', marginTop: 2 }}>
              <Badge label={DATING_INTENTION_LABELS[plan.intentionOverride]} tone="accent" />
            </View>
          ) : null}
        </View>

        {creator.bio ? (
          <Text style={[typography.body, { color: theme.textSecondary, lineHeight: 22 }]}>
            {creator.bio}
          </Text>
        ) : null}

        {creator.languages?.length ? (
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            {`Speaks ${creator.languages.join(' · ')}`}
          </Text>
        ) : null}

        {chemistry.length > 0 && !isHost ? (
          <View style={[styles.chemistryBox, { backgroundColor: theme.sage }]}>
            <Text style={[typography.micro, { color: theme.success }]}>CHEMISTRY PREVIEW</Text>
            {chemistry.map((line) => (
              <View key={line} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="sparkles-outline" size={14} color={theme.success} />
                <Text style={[typography.captionStrong, { color: theme.text }]}>{line}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {(shared.length > 0 || creator.interests?.length) ? (
          <View style={{ gap: 6, paddingTop: 2 }}>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {shared.length > 0 ? 'SHARED & PERSONAL INTERESTS' : 'INTERESTS'}
            </Text>
            <View style={styles.wrap}>
              {(creator.interests?.length ? creator.interests : shared).map((item) => (
                <Badge
                  key={item}
                  label={item}
                  tone={shared.includes(item) ? 'success' : 'neutral'}
                />
              ))}
            </View>
          </View>
        ) : null}

        {creator.prompts?.length ? (
          <View style={{ gap: 8, paddingTop: 4 }}>
            <Text style={[typography.micro, { color: theme.textMuted }]}>A LITTLE ABOUT THEIR VIBE</Text>
            {creator.prompts.map((pr) => (
              <View
                key={pr.question}
                style={[styles.promptBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
              >
                <Text style={[typography.micro, { color: theme.textMuted }]}>{pr.question}</Text>
                <Text style={[typography.bodyMedium, { color: theme.text }]}>{pr.answer}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      {/* 2. DATE PLAN DETAILS SECOND */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.micro, { color: theme.coral }]}>THE DATE PLAN</Text>
        {plan.coverImageUrl && plan.coverImageUrl !== plan.creatorAvatarUrl ? (
          <Image
            source={resolveImageSource(plan.coverImageUrl)}
            style={styles.planBannerImg}
            resizeMode="cover"
          />
        ) : null}
        <View style={styles.wrap}>
          <Badge label={`${plan.categoryName} · 1-to-1`} tone="accent" />
          <Badge
            label={plan.status === 'cancelled' ? 'Cancelled' : plan.status === 'filled' ? 'Confirmed' : '1 spot open'}
            tone={plan.status === 'cancelled' ? 'error' : plan.status === 'filled' ? 'success' : 'neutral'}
          />
          {vibeDef ? <Badge label={`${vibeDef.emoji} ${vibeDef.label}`} tone="neutral" /> : null}
        </View>

        <Text style={[typography.h1, { color: theme.text }]}>{plan.title}</Text>

        {plan.description ? (
          <Text style={[typography.body, { color: theme.textSecondary, lineHeight: 22 }]}>
            {plan.description}
          </Text>
        ) : null}

        <View style={{ gap: spacing.sm, paddingTop: 4 }}>
          <InfoRow icon="calendar-outline" text={format(new Date(plan.startsAt), 'EEEE, d MMM · h:mm a')} />
          <InfoRow
            icon="location-outline"
            text={`${plan.area}, ${plan.city}${compat.distanceKm != null ? ` · ${compat.distanceKm} km away` : ''}`}
          />
          <InfoRow icon="wallet-outline" text={`${plan.budgetLabel} per person`} />
        </View>
      </Card>

      {/* Two-Sided Confirmation / Chat Callout */}
      {confirmation && confirmation.confirmationStatus !== 'cancelled' && (isHost || confirmation.participantB === me.userId) ? (
        <Card style={[styles.statusCard, { backgroundColor: theme.blush, borderColor: theme.mutedRose }]}>
          <Text style={[typography.h3, { color: theme.text }]}>
            {confirmation.confirmationStatus === 'confirmed'
              ? 'Date confirmed!'
              : confirmation.confirmationStatus === 'reconfirmation_required'
              ? 'Please confirm updated details'
              : 'Mutual confirmation pending'}
          </Text>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>
            {confirmation.confirmationStatus === 'confirmed'
              ? 'Both of you confirmed. Your private 1:1 Date chat is open.'
              : 'Both people must confirm before the private Date chat opens.'}
          </Text>
          {confirmation.confirmationStatus === 'confirmed' && linkedConv ? (
            <View style={{ gap: 8 }}>
              <Button
                title="Open private Date chat"
                icon="chatbubble-outline"
                onPress={() => router.push(`/date/chat/${linkedConv.id}` as never)}
              />
              <Button
                title="Share date details with a friend"
                variant="outline"
                size="sm"
                icon="shield-checkmark-outline"
                onPress={async () => {
                  const res = await sharePlan({
                    id: plan.id,
                    title: `[Date Safety] ${plan.title} with ${plan.creatorName}`,
                    city: plan.city,
                    venue_name: plan.area,
                    starts_at: plan.startsAt,
                  });
                  if (res === 'copied') flash('Safety details copied to share!');
                }}
              />
            </View>
          ) : (
            <Button title="Confirm Date" onPress={handleConfirm} />
          )}
        </Card>
      ) : null}

      {/* Post-Date Check-In ("How did it go?") — strictly private */}
      {confirmation?.confirmationStatus === 'confirmed' && (isHost || confirmation.participantB === me.userId) ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.h3, { color: theme.text }]}>How did it go?</Text>
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            Optional &amp; completely private — never a public rating.
          </Text>
          {checkIn?.responses[me.userId] ? (
            <View style={{ gap: 4 }}>
              <Badge
                label={
                  checkIn.resolvedStatus === 'completed'
                    ? 'Completed (mutually confirmed!)'
                    : 'Your check-in saved privately'
                }
                tone={checkIn.resolvedStatus === 'completed' ? 'success' : 'neutral'}
              />
            </View>
          ) : (
            <>
              <View style={styles.wrap}>
                {DATE_CHECKIN_OPTIONS.map((opt) => (
                  <Chip
                    key={opt.key}
                    label={opt.label}
                    selected={checkInOutcome === opt.key}
                    onPress={() => setCheckInOutcome(opt.key)}
                  />
                ))}
              </View>
              {checkInOutcome === 'met' ? (
                <View style={{ gap: 6 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    Would you meet again? (private)
                  </Text>
                  <View style={styles.wrap}>
                    {(['yes', 'maybe', 'no'] as const).map((ans) => (
                      <Chip
                        key={ans}
                        label={ans.charAt(0).toUpperCase() + ans.slice(1)}
                        selected={feedback.wouldMeetAgain === ans}
                        onPress={() => setFeedback((f) => ({ ...f, wouldMeetAgain: ans }))}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {checkInOutcome ? (
                <Button
                  title="Save check-in"
                  size="sm"
                  onPress={() => {
                    dateStore.submitDateCheckIn({
                      planId: plan.id,
                      userId: me.userId,
                      outcome: checkInOutcome,
                      feedback,
                    });
                    flash('Check-in saved privately');
                  }}
                />
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      {/* Guest Actions */}
      {!isHost && !isBlocked ? (
        <Card style={{ gap: spacing.sm }}>
          {myInterest?.status === 'pending' ? (
            <>
              <Badge label="Interest Sent · Pending" tone="warning" />
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Waiting for {plan.creatorName} to review your interest. Private chat opens only after mutual confirmation.
              </Text>
              <Button
                title="Withdraw interest"
                variant="outline"
                onPress={() => {
                  dateStore.withdrawDateInterest(myInterest.id, me.userId);
                  flash('Interest withdrawn');
                }}
              />
            </>
          ) : myInterest?.status === 'confirmed' && linkedConv ? (
            <Button
              title="Open private Date chat"
              size="lg"
              icon="chatbubble-outline"
              onPress={() => router.push(`/date/chat/${linkedConv.id}` as never)}
            />
          ) : plan.status === 'active' && !myInterest ? (
            <>
              <Button
                title="Send Date Interest"
                size="lg"
                icon="heart"
                onPress={() => setIntroSheetOpen(true)}
              />
              <Button
                title={isSaved ? 'Saved to Interested' : 'Save for later (no request)'}
                variant="outline"
                icon={isSaved ? 'bookmark' : 'bookmark-outline'}
                onPress={() => {
                  const s = dateStore.toggleSavePlan(plan.id);
                  flash(s ? 'Saved to Interested' : 'Removed from Saved');
                }}
              />
            </>
          ) : null}
        </Card>
      ) : null}

      {/* Host Plan Insights & Boost + Incoming Requests */}
      {isHost ? <PlanInsightsCard planId={plan.id} mode="date" /> : null}
      {isHost ? (
        <Card style={{ gap: spacing.md }}>
          <Text style={[typography.h2, { color: theme.text }]}>
            Received Interests ({incomingInterests.length})
          </Text>
          {incomingInterests.length === 0 ? (
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              No one has sent interest yet. Saving a plan doesn&apos;t appear here.
            </Text>
          ) : (
            incomingInterests.map((req) => (
              <View key={req.id} style={[styles.reqRow, { borderTopColor: theme.border }]}>
                <Avatar uri={req.senderAvatarUrl} name={req.senderName} size={42} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[typography.bodyStrong, { color: theme.text }]}>
                    {req.senderName}
                    {req.senderAge ? `, ${req.senderAge}` : ''}
                  </Text>
                  {req.introductionMessage ? (
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      &ldquo;{req.introductionMessage}&rdquo;
                    </Text>
                  ) : null}
                  {req.voiceUri ? (
                    <VoicePlayer
                      localUri={req.voiceUri}
                      durationMs={req.voiceDurationMs ?? 0}
                      label="Voice intro"
                    />
                  ) : null}
                  <Badge label={req.status.replace(/_/g, ' ')} tone="neutral" />
                </View>
                {req.status === 'pending' ? (
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Button
                      title="Decline"
                      variant="outline"
                      size="sm"
                      onPress={() =>
                        dateStore.respondDateInterest({
                          interestId: req.id,
                          actorId: me.userId,
                          action: 'decline',
                        })
                      }
                    />
                    <Button
                      title="Accept"
                      size="sm"
                      onPress={() => {
                        const r = dateStore.respondDateInterest({
                          interestId: req.id,
                          actorId: me.userId,
                          action: 'accept',
                        });
                        if (!r.ok) Alert.alert('Cannot accept', r.error);
                        else flash('Accepted! Awaiting their confirmation.');
                      }}
                    />
                  </View>
                ) : null}
              </View>
            ))
          )}
          {plan.status !== 'cancelled' ? (
            <Button
              title="Cancel Date Plan"
              variant="danger"
              onPress={() =>
                Alert.alert('Cancel this Date plan?', 'Any pending or confirmed connection will be notified.', [
                  { text: 'Keep plan', style: 'cancel' },
                  {
                    text: 'Cancel plan',
                    style: 'destructive',
                    onPress: () => {
                      dateStore.cancelDatePlan(plan.id, me.userId);
                      flash('Date plan cancelled');
                    },
                  },
                ])
              }
            />
          ) : null}
        </Card>
      ) : null}

      {/* Safety Row */}
      {!isHost ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, paddingVertical: 8 }}>
          <Pressable onPress={() => setReportOpen(true)}>
            <Text style={[typography.caption, { color: theme.textMuted }]}>Report Plan</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              Alert.alert('Block user?', 'They will be removed from both Date and Social modes.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Block',
                  style: 'destructive',
                  onPress: () => {
                    outsee.blockHostLocal(plan.creatorId);
                    router.replace('/(date)/discover');
                  },
                },
              ])
            }
          >
            <Text style={[typography.caption, { color: theme.error }]}>Block User</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Send Interest Sheet — Icebreakers + Optional Text + Voice Note! */}
      <Modal visible={introSheetOpen} transparent animationType="fade" onRequestClose={() => setIntroSheetOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: theme.overlay }]} onPress={() => setIntroSheetOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '88%' }]}>
            <ScrollView contentContainerStyle={{ gap: spacing.md }} showsVerticalScrollIndicator={false}>
              <Text style={[typography.h1, { color: theme.text }]}>Start with something!</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Pick an icebreaker, add a note or voice intro — all optional.
              </Text>
              <View style={styles.wrap}>
                {DATE_ICEBREAKERS.map((ice) => (
                  <Chip
                    key={ice}
                    label={ice}
                    selected={selectedIcebreaker === ice}
                    onPress={() => setSelectedIcebreaker(selectedIcebreaker === ice ? null : ice)}
                  />
                ))}
              </View>
              <TextInput
                value={introText}
                onChangeText={setIntroText}
                placeholder="Or write a short personal note (optional)..."
                placeholderTextColor={theme.textMuted}
                multiline
                style={[styles.inputBox, { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.borderStrong }]}
              />
              {voiceNote ? (
                <VoicePlayer
                  localUri={voiceNote.uri}
                  durationMs={voiceNote.durationMs}
                  waveform={voiceNote.waveform}
                  label="Voice intro"
                  onDelete={() => setVoiceNote(null)}
                />
              ) : (
                <VoiceRecorder
                  ref={recorderRef}
                  label="Add a voice intro (optional)"
                  onRecorded={setVoiceNote}
                />
              )}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Cancel" variant="outline" onPress={() => setIntroSheetOpen(false)} style={{ flex: 1 }} />
                <Button title="Send Interest" onPress={handleSendInterest} style={{ flex: 1.5 }} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Report Modal */}
      <Modal visible={reportOpen} transparent animationType="fade" onRequestClose={() => setReportOpen(false)}>
        <Pressable style={[styles.backdrop, { backgroundColor: theme.overlay }]} onPress={() => setReportOpen(false)}>
          <Pressable onPress={(e) => e.stopPropagation()} style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[typography.h2, { color: theme.text }]}>Report this Date plan</Text>
            <View style={styles.wrap}>
              {REPORT_REASONS.map((r) => (
                <Chip key={r} label={r} selected={reportReason === r} onPress={() => setReportReason(r)} />
              ))}
            </View>
            <TextInput
              value={reportNote}
              onChangeText={setReportNote}
              placeholder="Optional details for our safety team..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.inputBox, { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.borderStrong }]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Cancel" variant="outline" onPress={() => setReportOpen(false)} style={{ flex: 1 }} />
              <Button
                title="Submit Report"
                variant="danger"
                onPress={() => {
                  dateStore.submitDateReport({
                    reporterId: me.userId,
                    targetType: 'plan',
                    targetId: plan.id,
                    reason: reportReason,
                    description: reportNote.trim(),
                  });
                  setReportOpen(false);
                  setReportNote('');
                  flash('Report submitted. Thank you for keeping OUTSY safe.');
                }}
                style={{ flex: 1.5 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function InfoRow({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Ionicons name={icon} size={17} color={theme.textMuted} />
      <Text style={[typography.body, { color: theme.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  heroWrap: { position: 'relative', borderRadius: radius.xl, overflow: 'hidden' },
  heroImg: { width: '100%', height: 290 },
  heroIndicators: {
    position: 'absolute',
    top: 8,
    left: 14,
    right: 14,
    flexDirection: 'row',
    gap: 4,
    zIndex: 3,
  },
  heroIndicatorBar: { flex: 1, height: 3, borderRadius: 2 },
  heroTapRow: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    zIndex: 2,
  },
  heroTopBar: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  heroIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(20, 18, 17, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chemistryBox: { gap: 6, padding: spacing.md, borderRadius: radius.md, marginTop: 4 },
  promptBox: { gap: 3, padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  planBannerImg: { width: '100%', height: 170, borderRadius: radius.lg },
  statusCard: { gap: spacing.sm, borderWidth: 1 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: spacing.sm, borderTopWidth: 1 },
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 420, borderRadius: radius.xl, borderWidth: 1, padding: spacing.xl, gap: spacing.md },
  inputBox: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, minHeight: 84, textAlignVertical: 'top', ...typography.body },
});
