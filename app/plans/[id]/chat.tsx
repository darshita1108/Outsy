import { themedStyles } from '../../../src/theme/themedStyles';
import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { format } from 'date-fns';
import { Avatar, Badge, EmptyState, Screen } from '../../../src/components/ui';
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
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';
import type { Conversation, Message } from '../../../src/types/database';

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
  const { user } = useAuthStore();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sending, setSending] = useState(false);
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const listRef = useRef<FlatList<Message>>(null);

  useEffect(() => {
    if (!planId || !user) return;
    let unsub: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        const conv = await fetchPlanConversation(planId);
        if (cancelled) return;
        if (!conv) {
          setAccessError('Only approved outing participants can access this group chat.');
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
  }, [planId, user]);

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
      const path = await uploadChatImage(conversation.id, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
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
        <EmptyState icon="chatbubbles-outline" title="Connecting to group chat..." message="Loading message history." />
      </Screen>
    );
  }

  if (accessError || !conversation) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title="Chat restricted"
          message={accessError || 'Join this outing to access the group chat.'}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        {conversation.is_read_only ? (
          <View style={styles.readOnlyBar}>
            <Badge label="Read-only — this outing was cancelled" tone="warning" />
          </View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            hasMore && messages.length > 0 ? (
              <Pressable onPress={handleLoadOlder} style={styles.loadMore}>
                <Text style={styles.loadMoreText}>
                  {loadingOlder ? 'Loading...' : 'Load earlier messages'}
                </Text>
              </Pressable>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="chatbubble-ellipses-outline"
              title="Say hello!"
              message="Messages are delivered in real time via Supabase Realtime."
            />
          }
          renderItem={({ item }) => {
            const mine = item.sender_id === user?.id;
            return (
              <View style={[styles.msgRow, mine && styles.msgRowMine]}>
                {!mine ? (
                  <Avatar uri={item.sender?.avatar_url} name={item.sender?.full_name} size={30} />
                ) : undefined}
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                  {!mine ? (
                    <Text style={styles.senderName}>{item.sender?.full_name || 'Member'}</Text>
                  ) : undefined}
                  {item.message_type === 'audio' && item.image_path ? (
                    <VoicePlayer
                      bucket="chat-media"
                      storagePath={item.image_path}
                      durationMs={15000}
                      label="Voice message"
                    />
                  ) : item.image_path ? (
                    <ChatImage path={item.image_path} />
                  ) : undefined}
                  {item.body ? (
                    <Text style={[styles.msgText, mine && { color: colors.white }]}>{item.body}</Text>
                  ) : undefined}
                  <Text style={[styles.msgTime, mine && { color: 'rgba(255,255,255,0.75)' }]}>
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
              <View style={{ padding: spacing.sm, backgroundColor: colors.surface }}>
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
            ) : undefined}
            <View style={styles.composer}>
              <Pressable onPress={handlePickImage} disabled={sending} style={styles.attachBtn}>
                <Ionicons name="image-outline" size={22} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => setShowVoiceRecorder((s) => !s)}
                disabled={sending}
                style={styles.attachBtn}
              >
                <Ionicons
                  name={showVoiceRecorder ? 'close-circle-outline' : 'mic-outline'}
                  size={22}
                  color={colors.text}
                />
              </Pressable>
              <TextInput
                style={styles.input}
                placeholder="Write a message..."
                placeholderTextColor={colors.textMuted}
                value={draft}
                onChangeText={setDraft}
                multiline
              />
              <Pressable
                onPress={() => handleSend()}
                disabled={sending || !draft.trim()}
                style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.45 }]}
              >
                <Ionicons name="send" size={18} color={colors.primaryInkText} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  readOnlyBar: { padding: spacing.sm, alignItems: 'center', backgroundColor: colors.warningSoft },
  listContent: { padding: spacing.md, gap: spacing.sm, flexGrow: 1 },
  loadMore: { alignSelf: 'center', paddingVertical: 8 },
  loadMoreText: { ...typography.captionStrong, color: colors.primary },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '84%' },
  msgRowMine: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  bubble: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    gap: 3,
  },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  senderName: { ...typography.micro, color: colors.primary },
  msgText: { ...typography.body, color: colors.text },
  msgTime: { fontSize: 10, color: colors.textMuted, alignSelf: 'flex-end' },
  msgImage: { width: 200, height: 150, borderRadius: radius.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  attachBtn: { padding: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    maxHeight: 100,
    color: colors.text,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
