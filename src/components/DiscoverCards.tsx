import React from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../store/themeStore';
import { radius, spacing, typography } from '../theme/tokens';
import { parseEventDate, type CityEvent } from '../lib/events';
import { getPlaceCategory, type NearbyPlace } from '../lib/places';
import { buildDirectionsUrl } from '../services/mapsService';

const openExternal = (url: string | null | undefined) => {
  if (url) Linking.openURL(url).catch(() => {});
};

function SmallButton({
  label,
  icon,
  onPress,
  primary,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  primary?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.smallBtn,
        {
          backgroundColor: primary ? theme.primaryInk : theme.surfaceMuted,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={14} color={primary ? theme.primaryInkText : theme.text} />
      <Text style={[typography.captionStrong, { color: primary ? theme.primaryInkText : theme.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function EventCard({
  event,
  width = 260,
  onMakePlan,
}: {
  event: CityEvent;
  width?: number | `${number}%`;
  onMakePlan: (e: CityEvent) => void;
}) {
  const theme = useTheme();
  const date = parseEventDate(event.startDateLabel);
  const ticket = event.tickets[0];
  return (
    <View style={[styles.eventCard, { width, backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable onPress={() => openExternal(event.link ?? ticket?.link)} accessibilityLabel={`Open ${event.title}`}>
        {event.thumbnail ? (
          <Image source={{ uri: event.thumbnail }} style={styles.eventImage} resizeMode="cover" />
        ) : (
          <View style={[styles.eventImage, { backgroundColor: theme.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}>
            <Ionicons name="calendar-outline" size={32} color={theme.textMuted} />
          </View>
        )}
        {date ? (
          <View style={[styles.dateBadge, { backgroundColor: theme.surface }]}>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {date.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
            </Text>
            <Text style={[typography.h3, { color: theme.text, lineHeight: 22 }]}>{date.getDate()}</Text>
          </View>
        ) : null}
      </Pressable>
      <View style={{ padding: spacing.md, gap: 4, flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={2}>
          {event.title}
        </Text>
        {event.when ? (
          <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
            {event.when}
          </Text>
        ) : null}
        {event.venueName ? (
          <View style={styles.row}>
            <Ionicons name="location-outline" size={12} color={theme.textMuted} />
            <Text style={[typography.caption, { color: theme.textMuted, flex: 1 }]} numberOfLines={1}>
              {event.venueName}
            </Text>
          </View>
        ) : null}
        <View style={[styles.row, { marginTop: 'auto', paddingTop: spacing.sm, gap: 6 }]}>
          {ticket ? (
            <SmallButton label="Tickets" icon="ticket-outline" onPress={() => openExternal(ticket.link)} />
          ) : event.link ? (
            <SmallButton label="Details" icon="open-outline" onPress={() => openExternal(event.link)} />
          ) : null}
          <SmallButton label="Make a plan" icon="people-outline" primary onPress={() => onMakePlan(event)} />
        </View>
      </View>
    </View>
  );
}

export function PlaceCard({ place, onMakePlan }: { place: NearbyPlace; onMakePlan: (p: NearbyPlace) => void }) {
  const theme = useTheme();
  const cat = getPlaceCategory(place.category);
  const rawTypeLabel = place.type ? place.type.replace(/_/g, ' ') : cat?.label ?? '';
  const typeLabel = rawTypeLabel ? rawTypeLabel.charAt(0).toUpperCase() + rawTypeLabel.slice(1) : '';
  return (
    <View style={[styles.placeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={[styles.placeIcon, { backgroundColor: theme.surfaceMuted }]}>
        <Ionicons name={(cat?.icon ?? 'location-outline') as keyof typeof Ionicons.glyphMap} size={20} color={theme.text} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
          {place.name}
        </Text>
        <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
          {[typeLabel, place.area || place.city, place.distanceKm != null ? `${place.distanceKm} km` : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <View style={[styles.row, { gap: 6, marginTop: 6 }]}>
          <SmallButton label="Plan here" icon="add-circle-outline" primary onPress={() => onMakePlan(place)} />
          <SmallButton
            label="Map"
            icon="navigate-outline"
            onPress={() => openExternal(buildDirectionsUrl(place.latitude, place.longitude))}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  eventCard: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  eventImage: { width: '100%', height: 140 },
  dateBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
  },
  placeCard: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  placeIcon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
