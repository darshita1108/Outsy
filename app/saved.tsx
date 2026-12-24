import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  SegmentedControl,
} from '../src/components/ui';
import { fetchMySavedItems, toggleSavedItem } from '../src/services/savedService';
import { useAuthStore } from '../src/store/authStore';
import { useTheme } from '../src/store/themeStore';
import { spacing, typography } from '../src/theme/tokens';

export default function SavedScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [tab, setTab] = useState<'plans' | 'events' | 'people'>('plans');

  const query = useQuery({
    queryKey: ['saved-items', user?.id],
    queryFn: () => fetchMySavedItems(user!.id),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <Screen scroll maxWidth={540} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="bookmark-outline"
          title="Save your favourites"
          message="Sign in to bookmark plans, events, and people you want to connect with."
          actionLabel="Sign in"
          onAction={() => router.replace('/(auth)/login')}
        />
      </Screen>
    );
  }

  const plans = query.data?.plans ?? [];
  const events = query.data?.events ?? [];
  const people = query.data?.people ?? [];

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <Text style={[typography.hero, { color: theme.text }]}>Saved</Text>
      <SegmentedControl
        options={[
          { key: 'plans', label: `Plans (${plans.length})` },
          { key: 'events', label: `Events (${events.length})` },
          { key: 'people', label: `People (${people.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'plans' ? (
        plans.length === 0 ? (
          <EmptyState icon="bookmark-outline" title="No saved plans" message="Tap the bookmark icon on any plan to find it quickly here." />
        ) : (
          plans.map((p: any) => (
            <Card key={p.id} onPress={() => router.push(`/plans/${p.id}`)} style={{ gap: 4 }}>
              <View style={styles.rowBetween}>
                <Badge label={p.category?.name ?? 'Plan'} tone="neutral" />
                <Badge label={p.status} tone={p.status === 'open' ? 'success' : 'neutral'} />
              </View>
              <Text style={[typography.h3, { color: theme.text }]}>{p.title}</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {format(new Date(p.starts_at), 'EEE, d MMM · h:mm a')} · {p.venue_name}
              </Text>
            </Card>
          ))
        )
      ) : null}

      {tab === 'events' ? (
        events.length === 0 ? (
          <EmptyState icon="calendar-outline" title="No saved events" message="Save concerts, workshops, and shows from Explore." />
        ) : (
          events.map((ev) => (
            <Card key={ev.id} onPress={() => router.push(`/events/${ev.id}` as any)} style={{ gap: 6 }}>
              <Text style={[typography.h3, { color: theme.text }]}>{ev.title}</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {format(new Date(ev.starts_at), 'EEE, d MMM · h:mm a')} · {ev.venue_name}, {ev.city}
              </Text>
              <Button
                title="Remove"
                size="sm"
                variant="ghost"
                onPress={async () => {
                  await toggleSavedItem(user.id, 'event', ev.id, true);
                  queryClient.invalidateQueries({ queryKey: ['saved-items', user.id] });
                }}
              />
            </Card>
          ))
        )
      ) : null}

      {tab === 'people' ? (
        people.length === 0 ? (
          <EmptyState icon="people-outline" title="No saved people" message="Bookmark companions you'd like to plan something with." />
        ) : (
          people.map((person: any) => (
            <Card key={person.id} onPress={() => router.push(`/profile/${person.id}`)} style={styles.personRow}>
              <Avatar uri={person.avatar_url} name={person.full_name} size={46} />
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]}>{person.full_name}</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>{person.city || ''}</Text>
              </View>
            </Card>
          ))
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
