import { themedStyles } from '../theme/themedStyles';
import React from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { buildDirectionsUrl, buildOsmEmbedUrl, buildStaticMapPreviewUrl } from '../services/mapsService';
import { colors, radius, spacing, typography } from '../theme/tokens';

export function MapPreview({
  markers,
  fallbackVenueLabel,
  height = 180,
}: {
  markers: Array<{ lat: number; lng: number; label?: string }>;
  fallbackVenueLabel?: string;
  height?: number;
}) {
  const url = buildStaticMapPreviewUrl(markers, 640, Math.round(height * 1.5));
  const first = markers[0];

  const openInMaps = () => {
    if (!first) return;
    Linking.openURL(buildDirectionsUrl(first.lat, first.lng));
  };

  if (!url && markers.length === 1 && Platform.OS === 'web') {
    return (
      <View style={[styles.wrap, { height }]}>
        {React.createElement('iframe', {
          title: fallbackVenueLabel ? `Map of ${fallbackVenueLabel}` : 'Map',
          src: buildOsmEmbedUrl(first.lat, first.lng),
          loading: 'lazy',
          referrerPolicy: 'no-referrer',
          style: { border: 0, width: '100%', height: '100%' },
        })}
        <Pressable onPress={openInMaps} style={styles.openPill}>
          <Ionicons name="navigate" size={14} color={colors.white} />
          <Text style={styles.openPillText}>Directions</Text>
        </Pressable>
      </View>
    );
  }

  if (url) {
    return (
      <Pressable onPress={openInMaps} style={[styles.wrap, { height }]}>
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        <View style={styles.openPill}>
          <Ionicons name="navigate" size={14} color={colors.white} />
          <Text style={styles.openPillText}>Open in Maps</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.placeholder, { minHeight: Math.min(height, 128) }]}>
      <Ionicons name="map-outline" size={26} color={colors.primary} />
      <Text style={styles.placeholderTitle}>
        {markers.length > 0
          ? `${markers.length} published location${markers.length === 1 ? '' : 's'}`
          : 'No map coordinates yet'}
      </Text>
      <Text style={styles.placeholderSub}>
        {first
          ? 'Tap below to open this location with directions.'
          : fallbackVenueLabel
          ? `Venue: ${fallbackVenueLabel}`
          : 'Published plan locations appear here when coordinates are saved.'}
      </Text>
      {first ? (
        <Pressable onPress={openInMaps} style={styles.linkBtn}>
          <Ionicons name="open-outline" size={14} color={colors.primary} />
          <Text style={styles.linkText}>Open coordinates in Google Maps</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  openPill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(26,24,38,0.82)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  openPillText: { ...typography.micro, color: colors.white },
  placeholder: {
    borderRadius: radius.lg,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: colors.secondaryBorder,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  placeholderTitle: { ...typography.captionStrong, color: colors.text },
  placeholderSub: { ...typography.caption, color: colors.textSecondary, textAlign: 'center' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  linkText: { ...typography.captionStrong, color: colors.primary },
}));
