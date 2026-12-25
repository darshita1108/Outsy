// Lightweight Post-Plan Experience & Rating card (AsyncStorage persisted).
// Lets participants reflect on real-world outings & share private/group highlights to build repeat engagement.

import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Badge, Button, Card, Chip } from './ui';
import { useTheme } from '../store/themeStore';
import { radius, spacing, typography } from '../theme/tokens';

const STORAGE_KEY = 'outsy.plan_experiences.v1';

const VIBE_TAGS = [
  'Great crowd',
  'Fun activity',
  'Well hosted',
  'On time',
  'Would join again',
] as const;

interface StoredExperience {
  planId: string;
  rating: number;
  tags: string[];
  note: string;
  createdAt: string;
}

export function PlanExperienceCard({
  planId,
  planTitle,
}: {
  planId: string;
  planTitle: string;
}) {
  const theme = useTheme();
  const [saved, setSaved] = useState<StoredExperience | null>(null);
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw || !active) return;
        const map = JSON.parse(raw) as Record<string, StoredExperience>;
        if (map[planId]) setSaved(map[planId]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [planId]);

  const handleSave = async () => {
    if (rating < 1) return;
    const entry: StoredExperience = {
      planId,
      rating,
      tags,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    setSaved(entry);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, StoredExperience>) : {};
      map[planId] = entry;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    } catch {
      // keep local confirmation
    }
  };

  if (saved) {
    return (
      <Card style={{ gap: spacing.sm, backgroundColor: theme.sage }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[typography.h3, { color: theme.text }]}>Thanks for sharing!</Text>
          <Badge label={`${saved.rating}/5 ★`} tone="success" />
        </View>
        {saved.tags.length > 0 ? (
          <View style={styles.wrap}>
            {saved.tags.map((t) => (
              <Badge key={t} label={t} tone="neutral" />
            ))}
          </View>
        ) : null}
        {saved.note ? (
          <Text style={[typography.caption, { color: theme.textSecondary }]}>
            &ldquo;{saved.note}&rdquo;
          </Text>
        ) : null}
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ gap: 2 }}>
        <Text style={[typography.h3, { color: theme.text }]}>How was {planTitle}?</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          Share your experience — helps your crew remember great plans.
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            onPress={() => setRating(star)}
            accessibilityLabel={`Rate ${star} out of 5`}
            hitSlop={6}
          >
            <Ionicons
              name={star <= rating ? 'star' : 'star-outline'}
              size={28}
              color={star <= rating ? theme.coral : theme.textMuted}
            />
          </Pressable>
        ))}
      </View>

      <View style={styles.wrap}>
        {VIBE_TAGS.map((tag) => {
          const active = tags.includes(tag);
          return (
            <Chip
              key={tag}
              label={tag}
              selected={active}
              onPress={() =>
                setTags((prev) =>
                  active ? prev.filter((x) => x !== tag) : [...prev, tag]
                )
              }
            />
          );
        })}
      </View>

      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Add a favorite moment (optional)..."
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

      <Button
        title="Share Experience"
        size="sm"
        disabled={rating < 1}
        onPress={handleSave}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    minHeight: 60,
    textAlignVertical: 'top',
    ...typography.caption,
  },
});
