import React from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Badge, Button, Card, EmptyState, Screen } from '../../src/components/ui';
import { fetchEventDetail, toggleSavedItem } from '../../src/services/savedService';
import { submitReport } from '../../src/services/socialSafetyService';
import { useAuthStore } from '../../src/store/authStore';
import { DEMO_EVENTS, DEMO_PLANS } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { getPlanImageSource } from '../../src/lib/imageSource';
import { showAlert } from '../../src/lib/alert';
import { addOutingToCalendar } from '../../src/lib/calendar';
import { spacing, typography } from '../../src/theme/tokens';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const isDemoEvent = Boolean(id && id.startsWith('demo-event-'));
  const demoEvent = isDemoEvent ? DEMO_EVENTS.find((e) => e.id === id) ?? null : null;

  const query = useQuery({
    queryKey: ['event-detail', id],
    queryFn: () => fetchEventDetail(id!),
    enabled: Boolean(id) && !isDemoEvent && isSupabaseConfigured,
  });

  if (!isDemoEvent && query.isLoading) {
    return (
      <Screen>
        <EmptyState icon="calendar-outline" title="Loading event..." message="Fetching event details and OUTSY plans." />
      </Screen>
    );
  }

  const event = demoEvent ?? query.data?.event;
  const plans = demoEvent
    ? DEMO_PLANS.filter((p) => p.city.toLowerCase() === demoEvent.city.toLowerCase() && p.status === 'open').slice(0, 2)
    : query.data?.plans ?? [];

  if (!event) {
    return (
      <Screen>
        <EmptyState
          icon="alert-circle-outline"
          title="Event unavailable"
          message="This event may have expired or been removed."
          actionLabel="Back to Explore"
          onAction={() => router.replace('/(tabs)/explore')}
        />
      </Screen>
    );
  }

  const validBookingUrl = event.booking_url && /^https?:\/\//i.test(event.booking_url);

  return (
    <Screen scroll maxWidth={720} contentContainerStyle={styles.container}>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Image
          source={getPlanImageSource({
            image_url: event.image_url,
            title: event.title,
          })}
          style={styles.heroImg}
          resizeMode="cover"
        />
        <View style={{ padding: spacing.xl, gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={event.status} tone={event.status === 'upcoming' ? 'success' : 'error'} />
            {event.price_label ? <Badge label={event.price_label} tone="accent" /> : null}
          </View>
          <Text style={[typography.h1, { color: theme.text }]}>{event.title}</Text>
          <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
            {format(new Date(event.starts_at), 'EEEE, d MMM yyyy · h:mm a')}
          </Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {event.venue_name}
            {event.area ? ` · ${event.area}` : ''}, {event.city}
          </Text>
          {event.description ? (
            <Text style={[typography.body, { color: theme.textSecondary, marginTop: 4 }]}>
              {event.description}
            </Text>
          ) : null}

          <View style={{ gap: 8, marginTop: spacing.sm }}>
            <Button
              title="Create a plan to go together"
              icon="people-outline"
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/create',
                  params: {
                    eventId: event.id,
                    prefillTitle: event.title,
                    prefillVenue: event.venue_name,
                    prefillCity: event.city,
                  },
                } as any)
              }
            />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {validBookingUrl ? (
                <Button
                  title="Official booking"
                  variant="secondary"
                  size="sm"
                  icon="open-outline"
                  onPress={() => Linking.openURL(event.booking_url!)}
                  style={{ flex: 1 }}
                />
              ) : null}
              <Button
                title="Add to calendar"
                variant="outline"
                size="sm"
                icon="calendar-outline"
                onPress={async () => {
                  const res = await addOutingToCalendar({
                    title: event.title,
                    startDate: new Date(event.starts_at),
                    location: `${event.venue_name}, ${event.city}`,
                    notes: event.description,
                  });
                  if (!res.ok) showAlert('Calendar', res.reason ?? 'Could not add event.');
                }}
                style={{ flex: 1 }}
              />
              {user ? (
                <Button
                  title="Save"
                  variant="outline"
                  size="sm"
                  icon="bookmark-outline"
                  onPress={async () => {
                    await toggleSavedItem(user.id, 'event', event.id, false);
                    queryClient.invalidateQueries({ queryKey: ['saved-items', user.id] });
                    showAlert('Saved', 'Event added to your Saved items.');
                  }}
                />
              ) : null}
            </View>
            {user ? (
              <Button
                title="Report event"
                variant="ghost"
                size="sm"
                onPress={async () => {
                  await submitReport({
                    reporterId: user.id,
                    targetType: 'event' as any,
                    targetId: event.id,
                    reason: 'Event listing issue',
                  });
                  showAlert('Reported', 'Moderators will review this event.');
                }}
              />
            ) : null}
          </View>
        </View>
      </Card>

      <View style={{ gap: spacing.md }}>
        <Text style={[typography.h2, { color: theme.text }]}>
          OUTSY plans for this event ({plans.length})
        </Text>
        {plans.length === 0 ? (
          <EmptyState
            icon="people-outline"
            title="Be the first to go together"
            message="No one has started a group plan for this event yet."
            actionLabel="Start a plan"
            onAction={() =>
              router.push({
                pathname: '/(tabs)/create',
                params: {
                  eventId: event.id,
                  prefillTitle: event.title,
                  prefillVenue: event.venue_name,
                  prefillCity: event.city,
                },
              } as any)
            }
          />
        ) : (
          plans.map((p: any) => (
            <Card key={p.id} onPress={() => router.push(`/plans/${p.id}`)} style={{ gap: 4 }}>
              <Text style={[typography.h3, { color: theme.text }]}>{p.title}</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Hosted by {p.host?.full_name || 'Member'} · {p.current_participants}/{p.max_participants} going
              </Text>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  heroImg: { width: '100%', height: 220 },
});
