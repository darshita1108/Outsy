import React, { useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Badge, Button, Card, EmptyState, Input, Screen } from '../../../src/components/ui';
import {
  createDateInvitation,
  fetchDateInvitations,
  fetchDateMatches,
  respondDateInvitation,
  unmatchDate,
} from '../../../src/services/dateService';
import {
  fetchMessages,
  sendMessage,
  subscribeToMessages,
} from '../../../src/services/communicationService';
import { useAuthStore } from '../../../src/store/authStore';
import { useTheme } from '../../../src/store/themeStore';
import { showAlert, showConfirm } from '../../../src/lib/alert';
import { normalizeError } from '../../../src/lib/supabase';
import { radius, spacing, typography } from '../../../src/theme/tokens';
import type { Message } from '../../../src/types/database';

export default function DateChatScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [activity, setActivity] = useState('');
  const [venue, setVenue] = useState('');
  const [dateStr, setDateStr] = useState('');

  const matchesQuery = useQuery({
    queryKey: ['date-matches', user?.id],
    queryFn: () => fetchDateMatches(user!.id),
    enabled: Boolean(user),
  });
  const match = matchesQuery.data?.find((m) => m.id === matchId);
  const convId = match?.conversation_id;

  const invitesQuery = useQuery({
    queryKey: ['date-invites', matchId],
    queryFn: () => fetchDateInvitations(matchId!),
    enabled: Boolean(matchId),
  });

  useEffect(() => {
    if (!convId) return;
    fetchMessages(convId, 40).then(setMessages).catch(() => {});
    return subscribeToMessages(convId, (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
  }, [convId]);

  if (!user || !match) {
    return (
      <Screen>
        <EmptyState icon="chatbubble-outline" title="Match unavailable" message="This conversation may have been unmatched." />
      </Screen>
    );
  }

  const otherId = match.user_a === user.id ? match.user_b : match.user_a;

  const handleSend = async () => {
    if (!convId || !draft.trim()) return;
    try {
      const sent = await sendMessage(convId, user.id, draft);
      setDraft('');
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (e) {
      showAlert('Send failed', normalizeError(e));
    }
  };

  const handleInvite = async () => {
    if (!activity.trim() || !venue.trim() || !dateStr.trim()) {
      showAlert('Incomplete invite', 'Enter activity, area/venue, and date (YYYY-MM-DD).');
      return;
    }
    try {
      await createDateInvitation({
        match_id: match.id,
        sender_id: user.id,
        recipient_id: otherId,
        activity: activity.trim(),
        area_or_venue: venue.trim(),
        proposed_starts_at: new Date(`${dateStr.trim()}T19:00:00`).toISOString(),
      });
      setActivity('');
      setVenue('');
      setDateStr('');
      setShowInvite(false);
      queryClient.invalidateQueries({ queryKey: ['date-invites', matchId] });
    } catch (e) {
      showAlert('Invite failed', normalizeError(e));
    }
  };

  return (
    <Screen maxWidth={680}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.topActions, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
          <Text style={[typography.h3, { color: theme.text, flex: 1 }]}>
            {match.other_profile?.display_name || 'Match'}
          </Text>
          <Button
            title="Propose date"
            size="sm"
            variant="secondary"
            icon="calendar-outline"
            onPress={() => setShowInvite((s) => !s)}
          />
          <Button
            title="Unmatch"
            size="sm"
            variant="ghost"
            onPress={() =>
              showConfirm(
                'Unmatch?',
                'This closes the conversation immediately.',
                async () => {
                  await unmatchDate(match.id);
                  queryClient.invalidateQueries({ queryKey: ['date-matches', user.id] });
                  router.back();
                },
                { confirmLabel: 'Unmatch', destructive: true }
              )
            }
          />
        </View>

        {showInvite ? (
          <Card style={{ margin: spacing.md, gap: spacing.sm }}>
            <Text style={[typography.h3, { color: theme.text }]}>Send a date invitation</Text>
            <Input placeholder="Coffee / Movie / Dinner" value={activity} onChangeText={setActivity} />
            <Input placeholder="Preferred cafe or area" value={venue} onChangeText={setVenue} />
            <Input placeholder="Date (YYYY-MM-DD)" value={dateStr} onChangeText={setDateStr} />
            <Button title="Send invitation" onPress={handleInvite} />
          </Card>
        ) : null}

        {(invitesQuery.data ?? []).map((inv) => (
          <Card key={inv.id} style={{ marginHorizontal: spacing.md, marginTop: spacing.sm, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>Date idea: {inv.activity}</Text>
              <Badge label={inv.status} tone={inv.status === 'accepted' ? 'success' : inv.status === 'declined' ? 'error' : 'warning'} />
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>
              {format(new Date(inv.proposed_starts_at), 'EEE, d MMM · h:mm a')} · {inv.area_or_venue}
            </Text>
            {inv.status === 'pending' && inv.recipient_id === user.id ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title="Accept"
                  size="sm"
                  onPress={async () => {
                    await respondDateInvitation(inv.id, 'accepted');
                    queryClient.invalidateQueries({ queryKey: ['date-invites', matchId] });
                  }}
                />
                <Button
                  title="Decline"
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    await respondDateInvitation(inv.id, 'declined');
                    queryClient.invalidateQueries({ queryKey: ['date-invites', matchId] });
                  }}
                />
              </View>
            ) : null}
          </Card>
        ))}

        <FlatList
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: spacing.md, gap: spacing.sm, flexGrow: 1 }}
          renderItem={({ item }) => {
            const mine = item.sender_id === user.id;
            return (
              <View
                style={[
                  styles.bubble,
                  {
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    backgroundColor: mine ? theme.primary : theme.surface,
                    borderColor: mine ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.body, { color: mine ? '#FFFFFF' : theme.text }]}>{item.body}</Text>
              </View>
            );
          }}
        />

        <View style={[styles.composer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surfaceMuted, color: theme.text }]}
            placeholder="Write a message..."
            placeholderTextColor={theme.textMuted}
            value={draft}
            onChangeText={setDraft}
          />
          <Pressable onPress={handleSend} style={[styles.sendBtn, { backgroundColor: theme.primary }]}>
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: spacing.sm, borderTopWidth: 1 },
  input: { flex: 1, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 10 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
