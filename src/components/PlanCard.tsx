import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Avatar, Badge, Card } from './ui';
import { formatMinorCurrency } from '../lib/expenseEngine';
import { useTheme } from '../store/themeStore';
import { CATEGORY_STYLE, radius, spacing, typography } from '../theme/tokens';
import type { PlanSearchRow } from '../types/database';

export function PlanCard({
  plan,
  variant = 'default',
  onPress,
  isSaved,
  onToggleSave,
  matchReason,
}: {
  plan: PlanSearchRow;
  variant?: 'default' | 'featured' | 'compact';
  onPress: () => void;
  isSaved?: boolean;
  onToggleSave?: () => void;
  matchReason?: string;
}) {
  const theme = useTheme();
  const catVisual = CATEGORY_STYLE[plan.category_slug] ?? CATEGORY_STYLE.other;
  const dateObj = new Date(plan.starts_at);
  const dayNum = format(dateObj, 'd');
  const monthShort = format(dateObj, 'MMM').toUpperCase();
  const timeLabel = format(dateObj, 'EEE · h:mm a');
  const spotsLeft = Math.max(
    0,
    plan.available_spots ?? plan.max_participants - plan.current_participants
  );

  return (
    <Card onPress={onPress} style={[styles.card, { padding: 0, overflow: 'hidden' }]}>
      {/* Visual Activity Header */}
      {variant !== 'compact' ? (
        <View
          style={[
            styles.banner,
            {
              height: variant === 'featured' ? 172 : 124,
              backgroundColor: theme.mode === 'dark' ? theme.surfaceMuted : catVisual.bg,
            },
          ]}
        >
          {plan.cover_image_url ? (
            <Image
              source={{ uri: plan.cover_image_url }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.bannerPlaceholder}>
              <Ionicons
                name={catVisual.icon as any}
                size={variant === 'featured' ? 54 : 42}
                color={theme.mode === 'dark' ? theme.primary : catVisual.fg}
                style={{ opacity: 0.24 }}
              />
            </View>
          )}

          {/* Floating Date Stamp */}
          <View style={[styles.dateBadge, { backgroundColor: 'rgba(9,12,11,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }]}>
            <Text style={[styles.dateMonth, { color: '#BAC4BF' }]}>{monthShort}</Text>
            <Text style={[styles.dateDay, { color: '#F4F7F5' }]}>{dayNum}</Text>
          </View>

          {/* Save Button */}
          {onToggleSave ? (
            <Pressable
              onPress={onToggleSave}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={isSaved ? 'Remove from saved plans' : 'Save plan'}
              style={[
                styles.saveBtn,
                {
                  backgroundColor: isSaved ? '#D4ECE2' : 'rgba(9,12,11,0.72)',
                  borderWidth: 1,
                  borderColor: isSaved ? '#D4ECE2' : 'rgba(255,255,255,0.14)',
                },
              ]}
            >
              <Ionicons
                name={isSaved ? 'heart' : 'heart-outline'}
                size={17}
                color={isSaved ? '#090C0B' : '#F4F7F5'}
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Card Content */}
      <View style={styles.body}>
        <View style={styles.topRow}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 }}>
            <Badge label={plan.category_name} tone="neutral" />
            {plan.join_mode === 'instant' ? (
              <Badge label="Instant" tone="accent" icon="flash" />
            ) : (
              <Badge label="Curated group" tone="neutral" />
            )}
            {plan.gender_preference === 'women_only' ? (
              <Badge label="Women only" tone="info" />
            ) : null}
          </View>
          <Text style={[typography.captionStrong, { color: theme.text }]}>
            {plan.estimated_budget_minor > 0
              ? `~${formatMinorCurrency(plan.estimated_budget_minor, plan.currency)}`
              : 'Free'}
          </Text>
        </View>

        <Text
          style={[
            variant === 'featured' ? typography.h2 : typography.h3,
            { color: theme.text },
          ]}
          numberOfLines={2}
        >
          {plan.title}
        </Text>

        {matchReason ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name="sparkles-outline" size={13} color={theme.textSecondary} />
            <Text style={[typography.micro, { color: theme.textSecondary }]}>{matchReason}</Text>
          </View>
        ) : null}

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={theme.textMuted} />
            <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]}>
              {timeLabel}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={theme.textMuted} />
            <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]} numberOfLines={1}>
              {plan.venue_name}, {plan.city}
              {plan.distance_km != null ? ` · ${plan.distance_km.toFixed(1)} km` : ''}
            </Text>
          </View>
        </View>

        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <View style={styles.hostRow}>
            <Avatar uri={plan.host_avatar_url} name={plan.host_name} size={26} />
            <Text style={[typography.captionStrong, { color: theme.text, flexShrink: 1 }]} numberOfLines={1}>
              {plan.host_name || 'Host'}
            </Text>
            {plan.host_identity_verified ? (
              <Ionicons name="shield-checkmark" size={14} color={theme.success} />
            ) : plan.host_phone_verified ? (
              <Ionicons name="checkmark-circle" size={14} color={theme.info} />
            ) : null}
          </View>

          <View style={[styles.spotsPill, { backgroundColor: spotsLeft <= 2 ? theme.accentSoft : theme.surfaceMuted }]}>
            <Text style={[typography.micro, { color: theme.text }]}>
              {spotsLeft} spot{spotsLeft === 1 ? '' : 's'} left
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {},
  banner: {
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerPlaceholder: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 44,
  },
  dateMonth: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  dateDay: { fontSize: 16, fontWeight: '800', lineHeight: 18 },
  saveBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: spacing.lg, gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metaList: { gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    gap: 8,
  },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  spotsPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.xs },
});
