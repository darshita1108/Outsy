import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { format } from 'date-fns';
import { Avatar, Badge, Button, EmptyState, Screen } from '../../../src/components/ui';
import { VoicePlayer, VoiceRecorder } from '../../../src/components/VoiceComponents';
import {
  fetchMessages,
  fetchPlanConversation,
  getChatImageSignedUrl,
  markConversationRead,
  sendMessage,
  subscribeToMessages,
  uploadChatImage,
} from '../../../src/services/communicationService';
import { uploadChatVoiceMessage } from '../../../src/services/voiceService';
import { canAccessPlanGroup, groupMessagesWithDateSeparators } from '../../../src/lib/messaging';
import { getPlanImageSource } from '../../../src/lib/imageSource';
import { normalizeError } from '../../../src/lib/supabase';
import { Alert } from '../../../src/lib/alert';
import { useAuthStore } from '../../../src/store/authStore';
import { useOutseeStore } from '../../../src/store/outseeStore';
import { useTheme } from '../../../src/store/themeStore';
import { DEMO_PLANS } from '../../../src/data/demoData';
import { radius, shadows, spacing, typography } from '../../../src/theme/tokens';
import type { Conversation, Message } from '../../../src/types/database';

const QUICK_EMOJIS = ['🙌', '🎉', '☕', '🍽️', '👍', '😊', '📍', '⏰'];

function ChatImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    getChatImageSignedUrl(path).then(setUrl);
  }, [path]);
  if (!url) return null;
  return <Image source={{ uri: url }} style={styles.msgImage} resizeMode="cover" />;
}

export default function PlanChatScreen() {
  const { id: planId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { user, profile } = useAuthStore();
  const outsee = useOutseeStore();

  const localPlan = useMemo(
    () =>
      planId
        ? outsee.createdPlans.find((p) => p.id === planId) ??
          DEMO_PLANS.find((p) => p.id === planId) ??
          null
        : null,
    [planId, outsee.createdPlans]
  );

  const isLocalChat = Boolean(
    localPlan && (planId?.startsWith('user-plan-') || planId?.startsWith('demo-plan-'))
  );

  const [localDraft, setLocalDraft] = useState('');
  const [showContextCard, setShowContextCard] = useState(true);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const localListRef = useRef<FlatList<any>>(null);

  // Live Supabase state (preserved when configured & not local preview plan)
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(!isLocalChat);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sending, setSending] = useState(false);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const listRef = useRef<FlatList<Message>>(null);

  useEffect(() => {
    if (isLocalChat && planId) {
      outsee.markGroupRead(planId);
      setLoading(false);
      return;
    }
    if (!planId || !user) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const conv = await fetchPlanConversation(planId);
        if (cancelled) return;
        if (!conv) {
          setAccessError('Only accepted plan participants can access this group chat.');
          setLoading(false);
          return;
        }
        setConversation(conv);
        const initial = await fetchMessages(conv.id, 40);
        if (cancelled) return;
        setMessages(initial);
        setHasMore(initial.length === 40);
        markConversationRead(conv.id, user.id).catch(() => {});

        unsub = subscribeToMessages(conv.id, (msg) => {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          markConversationRead(conv.id, user.id).catch(() => {});
        });
      } catch (e) {
        if (!cancelled) setAccessError(normalizeError(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, user, isLocalChat]);

  const rawLocalMsgs = useMemo(
    () => (planId ? outsee.groupChatsByPlan[planId] ?? [] : []),
    [planId, outsee.groupChatsByPlan]
  );

  const localTimeline = useMemo(
    () => groupMessagesWithDateSeparators(rawLocalMsgs),
    [rawLocalMsgs]
  );

  // ── LOCAL / PREVIEW PLAN GROUP CHAT (1 canonical group per plan!) ──────────
  if (isLocalChat && localPlan) {
    const meId = user?.id ?? 'me';
    const meta = outsee.planGroupMetaByPlan[localPlan.id];
    const isHost = Boolean(
      localPlan.is_user_created ||
        localPlan.host_id === 'me' ||
        (user && localPlan.host_id === user.id)
    );
    const isAccepted = outsee.joinRequests[localPlan.id]?.status === 'accepted';
    const isRemoved = Boolean(meta?.revokedUserIds?.includes(meId));
    const allowed = canAccessPlanGroup({ isHost, isAcceptedParticipant: isAccepted, isRemoved });

    if (!allowed) {
      return (
        <Screen>
          <EmptyState
            icon="lock-closed-outline"
            title={isRemoved ? 'Access removed' : 'Group chat locked'}
            message={
              isRemoved
                ? 'You no longer have access to this plan group conversation.'
                : 'Group chat automatically unlocks once the host accepts your request to join.'
            }
            actionLabel="Back to Inbox"
            onAction={() => router.replace('/(tabs)/inbox')}
          />
        </Screen>
      );
    }

    const isCancelled = localPlan.status === 'cancelled' || localPlan.display_status === 'cancelled';
    const isEnded =
      !isCancelled &&
      (localPlan.status === 'completed' ||
        new Date(localPlan.starts_at).getTime() < Date.now() - 4 * 3600 * 1000);
    const isMuted = Boolean(meta?.muted);
    const privateAddress = outsee.privateAddresses[localPlan.id] ?? null;
    const memberCount = Math.max(1, localPlan.current_participants);
    const spotsText = `${localPlan.current_participants}/${localPlan.max_participants} going`;

    const sendLocal = () => {
      if (!localDraft.trim() || isCancelled) return;
      outsee.addGroupChatMessage(
        localPlan.id,
        profile?.full_name || outsee.fullName || 'You',
        localDraft.trim(),
        meId,
        profile?.avatar_url ?? null
      );
      setLocalDraft('');
      setShowEmoji(false);
      setTimeout(() => localListRef.current?.scrollToEnd({ animated: true }), 80);
    };

    const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
      const dist = contentSize.height - (layoutMeasurement.height + contentOffset.y);
      setShowScrollBottom(dist > 90 && rawLocalMsgs.length > 6);
    };

    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Dedicated Plan Group Header */}
          <View style={[styles.groupHeader, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/inbox'))}
              hitSlop={10}
              style={styles.headerIcon}
            >
              <Ionicons name="arrow-back" size={22} color={theme.text} />
            </Pressable>

            <Pressable
              onPress={() => router.push(`/plans/${localPlan.id}` as never)}
              style={styles.groupHeaderMid}
            >
              <Image
                source={getPlanImageSource({
                  cover_image_url: localPlan.cover_image_url,
                  category_slug: localPlan.category_slug,
                  category_name: localPlan.category_name,
                  title: localPlan.title,
                })}
                style={styles.headerCover}
                resizeMode="cover"
              />
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                  {localPlan.title}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {memberCount} member{memberCount === 1 ? '' : 's'}
                  {isMuted ? ' · Muted' : ''}
                  {isCancelled ? ' · Cancelled' : isEnded ? ' · Ended' : ''}
                </Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => setShowInfoModal(true)}
              hitSlop={10}
              style={styles.headerIcon}
              accessibilityLabel="Group info"
            >
              <Ionicons name="information-circle-outline" size={24} color={theme.text} />
            </Pressable>
          </View>

          {/* Compact Dismissible Plan Context Card */}
          {showContextCard ? (
            <View style={[styles.contextCard, { backgroundColor: theme.surfaceMuted, borderBottomColor: theme.border }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]} numberOfLines={1}>
                  {format(new Date(localPlan.starts_at), 'EEE, d MMM · h:mm a')}
                </Text>
                <Text style={[typography.micro, { color: theme.textSecondary }]} numberOfLines={1}>
                  {localPlan.area ?? localPlan.venue_name}, {localPlan.city} · {spotsText}
                </Text>
              </View>
              <Button
                title="View Plan"
                size="sm"
                variant="outline"
                onPress={() => router.push(`/plans/${localPlan.id}` as never)}
              />
              <Pressable onPress={() => setShowContextCard(false)} hitSlop={8}>
                <Ionicons name="close" size={16} color={theme.textMuted} />
              </Pressable>
            </View>
          ) : null}

          {isCancelled ? (
            <View style={[styles.statusStrip, { backgroundColor: theme.errorSoft }]}>
              <Ionicons name="close-circle-outline" size={16} color={theme.error} />
              <Text style={[typography.micro, { color: theme.error }]}>
                This plan was cancelled. Chat history is preserved as read-only.
              </Text>
            </View>
          ) : isEnded ? (
            <View style={[styles.statusStrip, { backgroundColor: theme.surfaceMuted }]}>
              <Text style={[typography.micro, { color: theme.textSecondary }]}>
                This plan has ended — history is preserved here.
              </Text>
            </View>
          ) : null}

          {/* Group Timeline */}
          <FlatList
            ref={localListRef}
            data={localTimeline}
            keyExtractor={(item) => item.key}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              if (item.kind === 'date') {
                return (
                  <View style={styles.datePillWrap}>
                    <View style={[styles.datePill, { backgroundColor: theme.surfaceMuted }]}>
                      <Text style={[typography.micro, { color: theme.textSecondary }]}>
                        {item.dateLabel}
                      </Text>
                    </View>
                  </View>
                );
              }
              const msg = item.message!;
              if (msg.isSystem) {
                return (
                  <View style={styles.systemWrap}>
                    <View style={[styles.systemPill, { backgroundColor: theme.surfaceMuted }]}>
                      <Text style={[typography.micro, { color: theme.textSecondary, textAlign: 'center' }]}>
                        {msg.text}
                      </Text>
                    </View>
                  </View>
                );
              }
              const mine = msg.senderId === 'me' || (user && msg.senderId === user.id);
              return (
                <View style={[styles.msgRow, mine ? styles.msgRowMine : null]}>
                  {!mine && item.showAvatar ? (
                    <Avatar uri={msg.senderAvatar} name={msg.senderName} size={30} />
                  ) : !mine ? (
                    <View style={{ width: 30 }} />
                  ) : null}
                  <View
                    style={[
                      styles.bubble,
                      mine
                        ? { backgroundColor: theme.primary, borderBottomRightRadius: 5 }
                        : { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border, borderBottomLeftRadius: 5 },
                    ]}
                  >
                    {!mine && item.showSenderHeader ? (
                      <Text style={[typography.micro, { color: theme.coral }]}>{msg.senderName}</Text>
                    ) : null}
                    <Text style={[typography.body, { color: mine ? theme.primaryText : theme.text }]}>
                      {msg.text}
                    </Text>
                    {item.isLastInGroup ? (
                      <Text
                        style={[
                          styles.msgTime,
                          { color: mine ? 'rgba(250,246,241,0.72)' : theme.textMuted },
                        ]}
                      >
                        {format(new Date(msg.createdAt), 'h:mm a')}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            }}
          />

          {showScrollBottom ? (
            <Pressable
              onPress={() => localListRef.current?.scrollToEnd({ animated: true })}
              style={[styles.scrollBottomBtn, { backgroundColor: theme.primary }, shadows.card]}
            >
              <Ionicons name="arrow-down" size={16} color={theme.primaryText} />
              <Text style={[typography.micro, { color: theme.primaryText }]}>Latest</Text>
            </Pressable>
          ) : null}

          {showEmoji && !isCancelled ? (
            <View style={[styles.emojiBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
              {QUICK_EMOJIS.map((em) => (
                <Pressable key={em} onPress={() => setLocalDraft((d) => d + em)} style={styles.emojiBtn}>
                  <Text style={{ fontSize: 22 }}>{em}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {!isCancelled ? (
            <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
              <Pressable onPress={() => setShowEmoji((s) => !s)} style={styles.attachBtn}>
                <Ionicons
                  name={showEmoji ? 'close-circle-outline' : 'happy-outline'}
                  size={23}
                  color={theme.textSecondary}
                />
              </Pressable>
              <TextInput
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
                placeholder="Write a message to the group..."
                placeholderTextColor={theme.textMuted}
                value={localDraft}
                onChangeText={setLocalDraft}
                multiline
                onSubmitEditing={Platform.OS === 'web' ? sendLocal : undefined}
              />
              <Pressable
                onPress={sendLocal}
                disabled={!localDraft.trim()}
                accessibilityRole="button"
                accessibilityLabel="Send message"
                style={[
                  styles.sendBtn,
                  { backgroundColor: theme.primary, opacity: localDraft.trim() ? 1 : 0.35 },
                ]}
              >
                <Ionicons name="send" size={17} color={theme.primaryText} />
              </Pressable>
            </View>
          ) : null}
        </KeyboardAvoidingView>

        {/* Group Info Modal */}
        <Modal
          visible={showInfoModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowInfoModal(false)}
        >
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
            onPress={() => setShowInfoModal(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[styles.infoSheet, { backgroundColor: theme.surface }]}
            >
              <ScrollView contentContainerStyle={{ gap: spacing.md }} showsVerticalScrollIndicator={false}>
                <Image
                  source={getPlanImageSource({
                    cover_image_url: localPlan.cover_image_url,
                    category_slug: localPlan.category_slug,
                    category_name: localPlan.category_name,
                    title: localPlan.title,
                  })}
                  style={styles.infoCover}
                  resizeMode="cover"
                />
                <View style={{ gap: 4 }}>
                  <Text style={[typography.h1, { color: theme.text }]}>{localPlan.title}</Text>
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    {format(new Date(localPlan.starts_at), 'EEEE, d MMM · h:mm a')}
                  </Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {localPlan.area ?? localPlan.venue_name}, {localPlan.city}
                  </Text>
                  {privateAddress ? (
                    <View style={[styles.privatePill, { backgroundColor: theme.blush }]}>
                      <Ionicons name="lock-closed" size={13} color={theme.text} />
                      <Text style={[typography.micro, { color: theme.text, flex: 1 }]}>
                        {privateAddress}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={{ gap: spacing.sm }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    MEMBERS ({localPlan.participants_preview.length})
                  </Text>
                  {localPlan.participants_preview.map((m) => (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        setShowInfoModal(false);
                        router.push(`/profile/${m.id}` as never);
                      }}
                      style={[styles.memberRow, { borderTopColor: theme.border }]}
                    >
                      <Avatar uri={m.avatar_url} name={m.full_name} size={38} />
                      <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]}>
                        {m.full_name}
                      </Text>
                      {m.id === localPlan.host_id ? <Badge label="Host" tone="primary" /> : null}
                    </Pressable>
                  ))}
                </View>

                <View style={{ gap: 8 }}>
                  <Button
                    title="View Plan Details"
                    onPress={() => {
                      setShowInfoModal(false);
                      router.push(`/plans/${localPlan.id}` as never);
                    }}
                  />
                  <Button
                    title={isMuted ? 'Unmute Group' : 'Mute Group'}
                    variant="outline"
                    icon={isMuted ? 'notifications-outline' : 'notifications-off-outline'}
                    onPress={() => outsee.toggleGroupMute(localPlan.id)}
                  />
                  {!isHost ? (
                    <Button
                      title="Leave Group"
                      variant="danger"
                      onPress={() => {
                        Alert.alert(
                          'Leave group?',
                          'Leaving removes you from this plan group chat and withdraws your spot.',
                          [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Leave',
                              style: 'destructive',
                              onPress: () => {
                                outsee.leavePlanGroup(
                                  localPlan.id,
                                  meId,
                                  profile?.full_name || outsee.fullName || 'Member'
                                );
                                setShowInfoModal(false);
                                router.replace('/(tabs)/inbox');
                              },
                            },
                          ]
                        );
                      }}
                    />
                  ) : null}
                </View>
              </ScrollView>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    );
  }

  // ── LIVE SUPABASE GROUP CHAT (unchanged secure backend path) ──────────────
  const handleLoadOlder = async () => {
    if (!conversation || !messages.length || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const older = await fetchMessages(conversation.id, 40, messages[0].created_at);
      setHasMore(older.length === 40);
      setMessages((prev) => [...older, ...prev]);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSend = async (imagePath?: string) => {
    if (!conversation || !user) return;
    const text = draft.trim();
    if (!text && !imagePath) return;
    setSending(true);
    try {
      const sent = await sendMessage(conversation.id, user.id, text, imagePath);
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e) {
      Alert.alert('Message failed', normalizeError(e));
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async () => {
    if (!conversation) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    });
    if (res.canceled || !res.assets[0]) return;
    setSending(true);
    try {
      const path = await uploadChatImage(
        conversation.id,
        res.assets[0].uri,
        res.assets[0].mimeType ?? 'image/jpeg'
      );
      await handleSend(path);
    } catch (e) {
      Alert.alert('Image upload failed', normalizeError(e));
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <Screen>
        <EmptyState icon="chatbubbles-outline" title="Opening group chat..." message="Syncing messages." />
      </Screen>
    );
  }

  if (accessError || !conversation) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Group chat locked"
          message={accessError || 'Only accepted plan members can view this chat.'}
          actionLabel="Back to Inbox"
          onAction={() => router.replace('/(tabs)/inbox')}
        />
      </Screen>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.groupHeader, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable onPress={() => router.back()} style={styles.headerIcon}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </Pressable>
          <Text style={[typography.bodyStrong, { color: theme.text, flex: 1 }]} numberOfLines={1}>
            Plan Group Chat
          </Text>
        </View>

        {conversation.is_read_only ? (
          <View style={[styles.statusStrip, { backgroundColor: theme.warningSoft }]}>
            <Text style={[typography.micro, { color: theme.text }]}>
              This chat is read-only.
            </Text>
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            hasMore && messages.length >= 40 ? (
              <Pressable onPress={handleLoadOlder} style={{ alignSelf: 'center', paddingVertical: 8 }}>
                <Text style={[typography.captionStrong, { color: theme.primary }]}>
                  {loadingOlder ? 'Loading...' : 'Load earlier messages'}
                </Text>
              </Pressable>
            ) : undefined
          }
          renderItem={({ item }) => {
            if (item.message_type === 'system') {
              return (
                <View style={styles.systemWrap}>
                  <View style={[styles.systemPill, { backgroundColor: theme.surfaceMuted }]}>
                    <Text style={[typography.micro, { color: theme.textSecondary }]}>{item.body}</Text>
                  </View>
                </View>
              );
            }
            const mine = item.sender_id === user?.id;
            return (
              <View style={[styles.msgRow, mine && styles.msgRowMine]}>
                {!mine ? <Avatar uri={item.sender?.avatar_url} name={item.sender?.full_name} size={30} /> : null}
                <View
                  style={[
                    styles.bubble,
                    mine
                      ? { backgroundColor: theme.primary, borderBottomRightRadius: 5 }
                      : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderBottomLeftRadius: 5 },
                  ]}
                >
                  {!mine ? (
                    <Text style={[typography.micro, { color: theme.coral }]}>
                      {item.sender?.full_name || 'Member'}
                    </Text>
                  ) : null}
                  {item.image_path ? <ChatImage path={item.image_path} /> : null}
                  {item.message_type === 'audio' && (item as any).audio_path ? (
                    <VoicePlayer
                      bucket="chat-media"
                      storagePath={(item as any).audio_path}
                      durationMs={(item as any).audio_duration_ms ?? 1000}
                      waveform={(item as any).audio_waveform ?? []}
                      label="Voice message"
                    />
                  ) : null}
                  {item.body ? (
                    <Text style={[typography.body, { color: mine ? theme.primaryText : theme.text }]}>
                      {item.body}
                    </Text>
                  ) : null}
                  <Text
                    style={[
                      styles.msgTime,
                      { color: mine ? 'rgba(250,246,241,0.72)' : theme.textMuted },
                    ]}
                  >
                    {format(new Date(item.created_at), 'h:mm a')}
                  </Text>
                </View>
              </View>
            );
          }}
        />

        {!conversation.is_read_only ? (
          <View>
            {showVoiceRecorder ? (
              <View style={{ padding: spacing.sm, backgroundColor: theme.surface }}>
                <VoiceRecorder
                  maxDurationMs={60000}
                  label="Record voice message (up to 60s)"
                  onRecorded={async (rec) => {
                    setShowVoiceRecorder(false);
                    if (!user) return;
                    setSending(true);
                    try {
                      const sent = await uploadChatVoiceMessage(
                        conversation.id,
                        user.id,
                        rec.uri,
                        rec.durationMs,
                        rec.waveform
                      );
                      setMessages((prev) =>
                        prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
                      );
                    } catch (e) {
                      Alert.alert('Voice upload failed', normalizeError(e));
                    } finally {
                      setSending(false);
                    }
                  }}
                />
              </View>
            ) : null}
            <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
              <Pressable onPress={handlePickImage} disabled={sending} style={styles.attachBtn}>
                <Ionicons name="image-outline" size={22} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={() => setShowVoiceRecorder((s) => !s)}
                disabled={sending}
                style={styles.attachBtn}
              >
                <Ionicons
                  name={showVoiceRecorder ? 'close-circle-outline' : 'mic-outline'}
                  size={22}
                  color={theme.text}
                />
              </Pressable>
              <TextInput
                style={[styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
                placeholder="Write a message..."
                placeholderTextColor={theme.textMuted}
                value={draft}
                onChangeText={setDraft}
                multiline
              />
              <Pressable
                onPress={() => handleSend()}
                disabled={sending || !draft.trim()}
                accessibilityRole="button"
                accessibilityLabel="Send message"
                style={[
                  styles.sendBtn,
                  { backgroundColor: theme.primary, opacity: draft.trim() && !sending ? 1 : 0.4 },
                ]}
              >
                <Ionicons name="send" size={17} color={theme.primaryText} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
  },
  groupHeaderMid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerCover: { width: 40, height: 40, borderRadius: 10 },
  headerIcon: { padding: 6 },
  contextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: spacing.md,
  },
  listContent: { padding: spacing.md, gap: 6, flexGrow: 1 },
  datePillWrap: { alignItems: 'center', marginVertical: 8 },
  datePill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.full },
  systemWrap: { alignItems: 'center', marginVertical: 6 },
  systemPill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full, maxWidth: '88%' },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '84%' },
  msgRowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    gap: 3,
  },
  msgTime: { fontSize: 10.5, alignSelf: 'flex-end', marginTop: 1 },
  msgImage: { width: 200, height: 150, borderRadius: radius.sm },
  scrollBottomBtn: {
    position: 'absolute',
    right: 16,
    bottom: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  emojiBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  emojiBtn: { padding: 4 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: spacing.sm + 2,
    borderTopWidth: 1,
  },
  attachBtn: { padding: 6 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    maxHeight: 110,
    ...typography.body,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  infoSheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '86%',
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadows.elevated,
  },
  infoCover: { width: '100%', height: 150, borderRadius: radius.lg },
  privatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm,
    borderRadius: radius.md,
    marginTop: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
});
