import { themedStyles } from '../../../src/theme/themedStyles';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Chip, EmptyState, Input, Screen } from '../../../src/components/ui';
import {
  castPollVote,
  closePoll,
  createPoll,
  fetchPlanPolls,
  subscribeToPolls,
} from '../../../src/services/communicationService';
import { createPollSchema } from '../../../src/lib/validation';
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';
import type { PollCategory } from '../../../src/types/database';

const POLL_CATS: PollCategory[] = [
  'restaurant', 'movie', 'showtime', 'location', 'date', 'activity', 'other',
];

export default function PlanPollsScreen() {
  const { id: planId } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [showCreate, setShowCreate] = useState(false);
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState<PollCategory>('restaurant');
  const [optionTexts, setOptionTexts] = useState(['', '']);
  const [saving, setSaving] = useState(false);

  const pollsQuery = useQuery({
    queryKey: ['plan-polls', planId],
    queryFn: () => fetchPlanPolls(planId!),
    enabled: Boolean(planId),
  });

  useEffect(() => {
    if (!planId) return;
    return subscribeToPolls(planId, () => {
      queryClient.invalidateQueries({ queryKey: ['plan-polls', planId] });
    });
  }, [planId, queryClient]);

  const handleCreate = async () => {
    const cleanedOptions = optionTexts.map((o) => o.trim()).filter(Boolean);
    const parsed = createPollSchema.safeParse({
      question,
      poll_category: category,
      options: cleanedOptions,
    });
    if (!parsed.success) {
      Alert.alert('Check poll details', parsed.error.issues[0].message);
      return;
    }
    setSaving(true);
    try {
      await createPoll(planId!, parsed.data.question, parsed.data.poll_category, parsed.data.options);
      setQuestion('');
      setOptionTexts(['', '']);
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['plan-polls', planId] });
    } catch (e) {
      Alert.alert('Could not create poll', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  const polls = pollsQuery.data ?? [];

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Button
        title={showCreate ? 'Cancel' : 'Create new poll'}
        icon={showCreate ? 'close' : 'add'}
        variant={showCreate ? 'outline' : 'primary'}
        onPress={() => setShowCreate((s) => !s)}
      />

      {showCreate ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>New group poll</Text>
          <Input
            label="Question"
            placeholder="Which restaurant should we pick?"
            value={question}
            onChangeText={setQuestion}
          />
          <Text style={styles.label}>Decision type</Text>
          <View style={styles.wrap}>
            {POLL_CATS.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
          {optionTexts.map((val, idx) => (
            <Input
              key={idx}
              label={`Option ${idx + 1}`}
              placeholder={`Option ${idx + 1}`}
              value={val}
              onChangeText={(t) =>
                setOptionTexts((prev) => prev.map((v, i) => (i === idx ? t : v)))
              }
            />
          ))}
          {optionTexts.length < 10 ? (
            <Button
              title="+ Add another option"
              variant="ghost"
              size="sm"
              onPress={() => setOptionTexts((prev) => [...prev, ''])}
            />
          ) : null}
          <Button title="Publish poll" onPress={handleCreate} loading={saving} />
        </Card>
      ) : null}

      {polls.length === 0 ? (
        <EmptyState
          icon="stats-chart-outline"
          title="No polls yet"
          message="Vote on restaurants, movie showtimes, meeting points, or timings together."
        />
      ) : (
        polls.map((poll) => {
          const totalVotes = poll.votes.length;
          const myVote = poll.votes.find((v) => v.user_id === user?.id);
          const isCreator = poll.created_by === user?.id;

          return (
            <Card key={poll.id} style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Badge label={poll.poll_category} tone="primary" />
                <Badge label={poll.is_closed ? 'Closed' : 'Open'} tone={poll.is_closed ? 'neutral' : 'success'} />
              </View>
              <Text style={styles.question}>{poll.question}</Text>
              <Text style={styles.meta}>
                {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                {myVote ? ' · You voted' : ''}
              </Text>

              {poll.options.map((opt) => {
                const count = poll.votes.filter((v) => v.option_id === opt.id).length;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const picked = myVote?.option_id === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    disabled={poll.is_closed || Boolean(myVote)}
                    onPress={async () => {
                      try {
                        await castPollVote(poll.id, opt.id);
                        queryClient.invalidateQueries({ queryKey: ['plan-polls', planId] });
                      } catch (e) {
                        Alert.alert('Vote error', normalizeError(e));
                      }
                    }}
                    style={[styles.optionBox, picked && styles.optionPicked]}
                  >
                    <View style={[styles.progressFill, { width: `${pct}%` }]} />
                    <View style={styles.optionContent}>
                      <Text style={styles.optionLabel}>{opt.label}</Text>
                      <Text style={styles.optionPct}>
                        {count} ({pct}%)
                      </Text>
                    </View>
                  </Pressable>
                );
              })}

              {isCreator && !poll.is_closed ? (
                <Button
                  title="Close poll"
                  size="sm"
                  variant="outline"
                  onPress={async () => {
                    await closePoll(poll.id);
                    queryClient.invalidateQueries({ queryKey: ['plan-polls', planId] });
                  }}
                />
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  sectionTitle: { ...typography.h3, color: colors.text },
  label: { ...typography.captionStrong, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  question: { ...typography.h3, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary },
  optionBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.background,
    minHeight: 44,
    justifyContent: 'center',
  },
  optionPicked: { borderColor: colors.primary, borderWidth: 2 },
  progressFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.secondary,
  },
  optionContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  optionLabel: { ...typography.bodyMedium, color: colors.text, flex: 1 },
  optionPct: { ...typography.captionStrong, color: colors.primary },
}));
