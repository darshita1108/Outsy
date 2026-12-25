import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Button, Chip, EmptyState } from '../../../src/components/ui';
import {
  VoicePlayer,
  VoiceRecorder,
  type VoiceRecordResult,
  type VoiceRecorderHandle,
} from '../../../src/components/VoiceComponents';
import {
  canAccessDateConversation,
  KIND_CLOSURE_MESSAGES,
  makeBlockPairKey,
} from '../../../src/lib/dateCompatibility';
import { resolveImageSource } from '../../../src/lib/imageSource';
import { Alert } from '../../../src/lib/alert';
import { useAuthStore } from '../../../src/store/authStore';
import { useDateStore } from '../../../src/store/dateStore';
import { useOutseeStore } from '../../../src/store/outseeStore';
import { useTheme } from '../../../src/store/themeStore';
import { radius, spacing, typography } from '../../../src/theme/tokens';

export default function DatePlanChatScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';
  const dateStore = useDateStore();
  const outsee = useOutseeStore();
  const [draft, setDraft] = useState('');
  const [voiceNote, setVoiceNote] = useState<VoiceRecordResult | null>(null);
  const [closureOpen, setClosureOpen] = useState(false);
  const recorderRef = useRef<VoiceRecorderHandle>(null);
  const listRef = useRef<FlatList>(null);

  const conv = matchId ? dateStore.conversations[matchId] ?? null : null;
  const confirmation = conv ? dateStore.confirmations[conv.planId] ?? null : null;

  const blockedPairs = useMemo(
    () => new Set(outsee.blockedHostIds.map((id) => makeBlockPairKey(userId, id))),
    [outsee.blockedHostIds, userId]
  );

  const authorized = conv
    ? canAccessDateConversation({ userId, conv, confirmation, blockedPairs })
    : false;

  const messages = useMemo(
    () => (conv && authorized ? dateStore.messagesByConv[conv.id] ?? [] : []),
    [conv, authorized, dateStore.messagesByConv]
  );

  useEffect(() => {
    if (conv && authorized) {
      dateStore.markDateConvRead(conv.id, userId);
    }
  }, [conv?.id, authorized, messages.length, userId]);

  if (!conv || !authorized) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
        <EmptyState
          icon="lock-closed-outline"
          title="Private conversation unavailable"
          message="This 1:1 Date chat is only accessible to both confirmed participants."
          actionLabel="Back to Date Inbox"
          onAction={() => router.replace('/(date)/chats')}
        />
      </SafeAreaView>
    );
  }

  const otherId = conv.participantA === userId ? conv.participantB : conv.participantA;
  const isMuted = conv.mutedBy.includes(userId);

  const handleSend = async () => {
    let finalVoice = voiceNote;
    if (recorderRef.current?.isRecording()) {
      finalVoice = await recorderRef.current.stopAndCapture();
    }
    const clean = draft.trim();
    if (!clean && !finalVoice) return;
    const res = dateStore.sendDateMessage({
      conversationId: conv.id,
      senderId: userId,
      text: clean,
      voiceUri: finalVoice?.uri ?? null,
      voiceDurationMs: finalVoice?.durationMs ?? null,
      blockedIds: outsee.blockedHostIds,
    });
    if (!res.ok) {
      Alert.alert('Message not sent', res.error);
      return;
    }
    setDraft('');
    setVoiceNote(null);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header linked directly to the Date Plan */}
        <View style={[styles.header, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(date)/chats'))}
            hitSlop={10}
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={21} color={theme.text} />
          </Pressable>
          <Pressable
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
            onPress={() => router.push(`/date/plans/${conv.planId}` as never)}
          >
            <Image source={resolveImageSource(conv.planCoverUrl)} style={styles.headerThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                {conv.planTitle}
              </Text>
              <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
                {`Confirmed Date · Tap for plan details${isMuted ? ' · Muted' : ''}`}
              </Text>
            </View>
          </Pressable>
          <Pressable
            hitSlop={10}
            onPress={() => setClosureOpen(true)}
            accessibilityLabel="Date chat options"
            style={styles.iconBtn}
          >
            <Ionicons name="ellipsis-horizontal" size={21} color={theme.text} />
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            if (item.isSystem) {
              return (
                <View style={[styles.sysPill, { backgroundColor: theme.surfaceMuted }]}>
                  <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
                    {item.text}
                  </Text>
                </View>
              );
            }
            const mine = item.senderId === userId;
            return (
              <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                {item.voiceUri ? (
                  <VoicePlayer localUri={item.voiceUri} durationMs={item.voiceDurationMs ?? 0} label="Voice note" />
                ) : (
                  <View
                    style={[
                      styles.bubble,
                      {
                        backgroundColor: mine ? theme.primary : theme.surfaceMuted,
                      },
                    ]}
                  >
                    <Text style={[typography.body, { color: mine ? theme.primaryText : theme.text }]}>
                      {item.text}
                    </Text>
                  </View>
                )}
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>
                    {format(new Date(item.createdAt), 'h:mm a')}
                  </Text>
                  {item.status === 'failed' ? (
                    <Pressable onPress={() => dateStore.retryDateMessage(conv.id, item.id)}>
                      <Text style={[typography.micro, { color: theme.error }]}>Retry</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          }}
        />

        {conv.status === 'active' ? (
          <View style={{ backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border }}>
            {/* Quick-action coordination starters (never auto-sends!) */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: spacing.md, paddingTop: 8 }}>
              {['Pick a venue?', 'Confirm the time?', 'Suggest another spot'].map((q) => (
                <Chip key={q} label={q} onPress={() => setDraft(q)} />
              ))}
            </View>
            {voiceNote ? (
              <View style={{ paddingHorizontal: spacing.md, paddingTop: 8 }}>
                <VoicePlayer
                  localUri={voiceNote.uri}
                  durationMs={voiceNote.durationMs}
                  waveform={voiceNote.waveform}
                  label="Voice note"
                  onDelete={() => setVoiceNote(null)}
                />
              </View>
            ) : (
              <View style={{ paddingHorizontal: spacing.md, paddingTop: 8 }}>
                <VoiceRecorder ref={recorderRef} label="Record voice note" onRecorded={setVoiceNote} />
              </View>
            )}
            <View style={styles.composer}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Coordinate your date..."
                placeholderTextColor={theme.textMuted}
                multiline
                style={[
                  styles.input,
                  {
                    color: theme.text,
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                  },
                ]}
              />
              <Pressable
                onPress={handleSend}
                disabled={!draft.trim() && !voiceNote}
                style={[
                  styles.sendBtn,
                  {
                    backgroundColor: draft.trim() || voiceNote ? theme.primary : theme.surfaceMuted,
                  },
                ]}
              >
                <Ionicons
                  name="send"
                  size={18}
                  color={draft.trim() || voiceNote ? theme.primaryText : theme.textMuted}
                />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.closedBar, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              This Date conversation is closed ({conv.status.replace(/_/g, ' ')}).
            </Text>
          </View>
        )}

        {/* Graceful Post-Date Closure, Second Date & Delete Chat Sheet */}
        <Modal
          visible={closureOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setClosureOpen(false)}
        >
          <Pressable
            style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
            onPress={() => setClosureOpen(false)}
          >
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[styles.closureSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[typography.h1, { color: theme.text }]}>Manage connection</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Had a great date or ready to move on gently? Pick what feels right.
              </Text>

              <Button
                title="Plan a Second Date"
                icon="sparkles-outline"
                onPress={() => {
                  setClosureOpen(false);
                  router.push('/date/create' as never);
                }}
              />

              <View style={{ gap: 6 }}>
                <Text style={[typography.micro, { color: theme.coral }]}>
                  CLOSE GENTLY WITH A KIND NOTE
                </Text>
                {KIND_CLOSURE_MESSAGES.map((item) => (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      dateStore.closeDateWithKindNote({
                        conversationId: conv.id,
                        senderId: userId,
                        noteText: item.text,
                      });
                      setClosureOpen(false);
                    }}
                    style={[
                      styles.closurePreset,
                      { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[typography.micro, { color: theme.text }]}>{item.label}</Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {item.text}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title={isMuted ? 'Unmute' : 'Mute'}
                  variant="outline"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => {
                    dateStore.toggleMuteDateConv(conv.id, userId);
                    setClosureOpen(false);
                  }}
                />
                <Button
                  title="Delete chat"
                  variant="outline"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => {
                    dateStore.deleteDateConversation(conv.id);
                    setClosureOpen(false);
                    router.replace('/(date)/chats');
                  }}
                />
                <Button
                  title="Block"
                  variant="danger"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => {
                    outsee.blockHostLocal(otherId);
                    setClosureOpen(false);
                    router.replace('/(date)/chats');
                  }}
                />
              </View>

              <Button title="Cancel" variant="ghost" onPress={() => setClosureOpen(false)} />
            </Pressable>
          </Pressable>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerThumb: { width: 38, height: 38, borderRadius: radius.sm },
  listContent: { padding: spacing.lg, gap: 10, flexGrow: 1 },
  sysPill: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.full, maxWidth: '88%' },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 10,
    ...typography.body,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  closedBar: { padding: spacing.md, alignItems: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  closureSheet: { width: '100%', maxWidth: 420, borderRadius: radius.xl, borderWidth: 1, padding: spacing.lg, gap: spacing.sm + 2 },
  closurePreset: { padding: spacing.sm + 2, borderRadius: radius.md, borderWidth: 1, gap: 2 },
});
