import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
import { format } from 'date-fns';
import { Avatar, EmptyState, Screen } from '../../src/components/ui';
import { groupMessagesWithDateSeparators } from '../../src/lib/messaging';
import { Alert } from '../../src/lib/alert';
import { useOutseeStore, type DirectChatMessage } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { radius, shadows, spacing, typography } from '../../src/theme/tokens';

const QUICK_EMOJIS = ['😊', '👋', '🙌', '☕', '🍽️', '🎉', '❤️', '👍'];

export default function DirectChatScreen() {
  const { id: conversationId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const outsee = useOutseeStore();

  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [msgMenuTarget, setMsgMenuTarget] = useState<DirectChatMessage | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [offlineNote, setOfflineNote] = useState(false);
  const listRef = useRef<FlatList<any>>(null);
  const atBottomRef = useRef(true);

  const conv = conversationId ? outsee.directConversations[conversationId] ?? null : null;
  const isBlocked = conv ? outsee.blockedHostIds.includes(conv.otherUserId) : false;

  useEffect(() => {
    if (conversationId && conv && conv.unreadCount > 0) {
      outsee.markDirectRead(conversationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, conv?.unreadCount]);

  const rawMsgs = useMemo(
    () =>
      conversationId
        ? (outsee.directMessages[conversationId] ?? []).filter((m) => !m.deletedForMe)
        : [],
    [conversationId, outsee.directMessages]
  );

  const timeline = useMemo(
    () => groupMessagesWithDateSeparators(rawMsgs),
    [rawMsgs]
  );

  if (!conv) {
    return (
      <Screen>
        <EmptyState
          icon="chatbubble-outline"
          title="Conversation unavailable"
          message="This conversation may have been cleared or does not exist."
          actionLabel="Back to Inbox"
          onAction={() => router.replace('/(tabs)/inbox')}
        />
      </Screen>
    );
  }

  const handleSend = () => {
    const text = draft.trim();
    if (!text || isBlocked) return;
    outsee.sendDirectMessage(conv.id, text, { simulateOffline: offlineNote });
    setDraft('');
    setShowEmoji(false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distFromBottom = contentSize.height - (layoutMeasurement.height + contentOffset.y);
    const isNearBottom = distFromBottom < 80;
    atBottomRef.current = isNearBottom;
    setShowScrollBottom(!isNearBottom && rawMsgs.length > 6);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/inbox'))}
            hitSlop={10}
            style={styles.iconBtn}
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </Pressable>

          <Pressable
            onPress={() => router.push(`/profile/${conv.otherUserId}` as never)}
            style={styles.headerProfile}
          >
            <Avatar uri={conv.otherUserAvatar} name={conv.otherUserName} size={38} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                  {conv.otherUserName}
                </Text>
                {conv.otherUserVerified ? (
                  <Ionicons name="checkmark-circle" size={14} color="#2E6A47" />
                ) : null}
              </View>
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                {conv.muted ? 'Muted · Tap for profile' : 'Direct message · Tap for profile'}
              </Text>
            </View>
          </Pressable>

          <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.iconBtn}>
            <Ionicons name="ellipsis-horizontal" size={22} color={theme.text} />
          </Pressable>
        </View>

        {offlineNote ? (
          <View style={[styles.offlineBanner, { backgroundColor: theme.warningSoft }]}>
            <Ionicons name="cloud-offline-outline" size={15} color={theme.warning} />
            <Text style={[typography.micro, { color: theme.text, flex: 1 }]}>
              You&apos;re offline. Messages will sync when you&apos;re back.
            </Text>
            <Pressable onPress={() => setOfflineNote(false)}>
              <Text style={[typography.micro, { color: theme.warning }]}>Reconnect</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Timeline */}
        <FlatList
          ref={listRef}
          data={timeline}
          keyExtractor={(item) => item.key}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Avatar uri={conv.otherUserAvatar} name={conv.otherUserName} size={64} />
              <Text style={[typography.h2, { color: theme.text }]}>
                Say hello to {conv.otherUserName.split(/\s+/)[0]}
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                Private 1:1 conversation. Messaging never sends a join request.
              </Text>
            </View>
          }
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
            const mine = msg.senderId === 'me';
            const isFailed = msg.deliveryStatus === 'failed';
            return (
              <Pressable
                onLongPress={() => setMsgMenuTarget(msg)}
                style={[styles.msgRow, mine ? styles.msgMineRow : styles.msgOtherRow]}
              >
                {!mine && item.showAvatar ? (
                  <Avatar uri={conv.otherUserAvatar} name={conv.otherUserName} size={28} />
                ) : !mine ? (
                  <View style={{ width: 28 }} />
                ) : null}

                <View style={{ maxWidth: '78%', alignItems: mine ? 'flex-end' : 'flex-start', gap: 2 }}>
                  <View
                    style={[
                      styles.bubble,
                      mine
                        ? { backgroundColor: isFailed ? '#9E4A4B' : theme.primary, borderBottomRightRadius: 6 }
                        : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderBottomLeftRadius: 6 },
                    ]}
                  >
                    <Text style={[typography.body, { color: mine ? theme.primaryText : theme.text }]}>
                      {msg.text}
                    </Text>
                  </View>

                  {item.isLastInGroup || isFailed ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[typography.micro, { color: theme.textMuted, fontSize: 10.5 }]}>
                        {format(new Date(msg.createdAt), 'h:mm a')}
                      </Text>
                      {mine && isFailed ? (
                        <Pressable
                          onPress={() => outsee.retryDirectMessage(conv.id, msg.id)}
                          hitSlop={6}
                        >
                          <Text style={[typography.micro, { color: theme.error, fontSize: 10.5 }]}>
                            Failed · Retry
                          </Text>
                        </Pressable>
                      ) : mine ? (
                        <Text style={[typography.micro, { color: theme.textMuted, fontSize: 10.5 }]}>
                          {msg.deliveryStatus === 'delivered' ? 'Delivered' : 'Sent'}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />

        {showScrollBottom ? (
          <Pressable
            onPress={() => listRef.current?.scrollToEnd({ animated: true })}
            style={[styles.scrollBottomBtn, { backgroundColor: theme.primary }, shadows.card]}
          >
            <Ionicons name="arrow-down" size={16} color={theme.primaryText} />
            <Text style={[typography.micro, { color: theme.primaryText }]}>Latest</Text>
          </Pressable>
        ) : null}

        {showEmoji ? (
          <View style={[styles.emojiBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
            {QUICK_EMOJIS.map((em) => (
              <Pressable key={em} onPress={() => setDraft((d) => d + em)} style={styles.emojiBtn}>
                <Text style={{ fontSize: 22 }}>{em}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Composer */}
        {isBlocked ? (
          <View style={[styles.blockedBar, { backgroundColor: theme.surfaceMuted }]}>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              You blocked this user. Messages are disabled.
            </Text>
          </View>
        ) : (
          <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
            <Pressable onPress={() => setShowEmoji((s) => !s)} style={styles.iconBtn}>
              <Ionicons
                name={showEmoji ? 'close-circle-outline' : 'happy-outline'}
                size={23}
                color={theme.textSecondary}
              />
            </Pressable>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`Message ${conv.otherUserName.split(/\s+/)[0]}...`}
              placeholderTextColor={theme.textMuted}
              multiline
              onSubmitEditing={Platform.OS === 'web' ? handleSend : undefined}
              style={[
                styles.input,
                { color: theme.text, backgroundColor: theme.background, borderColor: theme.border },
              ]}
            />
            <Pressable
              onPress={handleSend}
              disabled={!draft.trim()}
              style={[
                styles.sendBtn,
                { backgroundColor: theme.primary, opacity: draft.trim() ? 1 : 0.35 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Send message"
            >
              <Ionicons name="send" size={17} color={theme.primaryText} />
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Header More Menu */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setMenuOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: theme.surface }]}
          >
            <Text style={[typography.h2, { color: theme.text }]}>{conv.otherUserName}</Text>
            <MenuRow
              icon="person-outline"
              label="View Profile"
              onPress={() => {
                setMenuOpen(false);
                router.push(`/profile/${conv.otherUserId}` as never);
              }}
            />
            <MenuRow
              icon={conv.muted ? 'notifications-outline' : 'notifications-off-outline'}
              label={conv.muted ? 'Unmute conversation' : 'Mute conversation'}
              onPress={() => {
                outsee.toggleDirectMute(conv.id);
                setMenuOpen(false);
              }}
            />
            <MenuRow
              icon="trash-outline"
              label="Clear chat"
              destructive
              onPress={() => {
                setMenuOpen(false);
                Alert.alert('Clear chat?', 'Removes messages from your device only.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Clear', style: 'destructive', onPress: () => outsee.clearDirectChat(conv.id) },
                ]);
              }}
            />
            <MenuRow
              icon="ban-outline"
              label="Block user"
              destructive
              onPress={() => {
                setMenuOpen(false);
                Alert.alert('Block user?', 'They will no longer be able to message you.', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Block',
                    style: 'destructive',
                    onPress: () => {
                      outsee.blockHostLocal(conv.otherUserId);
                      router.replace('/(tabs)/inbox');
                    },
                  },
                ]);
              }}
            />
            <MenuRow
              icon="flag-outline"
              label="Report user"
              destructive
              onPress={() => {
                setMenuOpen(false);
                Alert.alert('Reported', 'Our safety team will review this conversation.');
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Message Long-Press Menu */}
      <Modal
        visible={Boolean(msgMenuTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setMsgMenuTarget(null)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}
          onPress={() => setMsgMenuTarget(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.sheet, { backgroundColor: theme.surface }]}
          >
            <MenuRow
              icon="copy-outline"
              label="Copy text"
              onPress={() => {
                if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard && msgMenuTarget) {
                  navigator.clipboard.writeText(msgMenuTarget.text).catch(() => {});
                }
                setMsgMenuTarget(null);
              }}
            />
            <MenuRow
              icon="trash-outline"
              label="Delete for me"
              destructive
              onPress={() => {
                if (msgMenuTarget) outsee.deleteDirectMessageForMe(conv.id, msgMenuTarget.id);
                setMsgMenuTarget(null);
              }}
            />
            <MenuRow
              icon="flag-outline"
              label="Report message"
              destructive
              onPress={() => {
                setMsgMenuTarget(null);
                Alert.alert('Reported', 'Thank you for letting our safety team know.');
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function MenuRow({
  icon,
  label,
  destructive,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.menuRow, { borderTopColor: theme.border }]}>
      <Ionicons name={icon} size={19} color={destructive ? theme.error : theme.text} />
      <Text style={[typography.bodyStrong, { color: destructive ? theme.error : theme.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
  },
  headerProfile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { padding: 6 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  listContent: { padding: spacing.md, gap: 6, flexGrow: 1 },
  emptyWrap: { alignItems: 'center', gap: 8, paddingTop: 72, paddingHorizontal: spacing.xl },
  datePillWrap: { alignItems: 'center', marginVertical: 8 },
  datePill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: radius.full },
  msgRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginBottom: 2 },
  msgMineRow: { justifyContent: 'flex-end' },
  msgOtherRow: { justifyContent: 'flex-start' },
  bubble: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
  },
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
  blockedBar: {
    padding: spacing.md,
    alignItems: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: spacing.sm + 2,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 14,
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
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.xs,
    ...shadows.elevated,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
});
