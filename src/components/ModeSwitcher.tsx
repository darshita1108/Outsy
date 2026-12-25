import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MODE_ACCENTS, useModeStore, type AppMode } from '../store/modeStore';
import { useAuthStore } from '../store/authStore';
import { useOutseeStore } from '../store/outseeStore';
import { useDateStore } from '../store/dateStore';
import { useTheme } from '../store/themeStore';
import { radius, shadows, spacing, typography } from '../theme/tokens';

/**
 * Shared transition helper: updates persistent mode and routes cleanly to the
 * destination hub (Social Discover or Date setup / Discover).
 */
export function useSwitchMode() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setMode = useModeStore((s) => s.setMode);
  const setActiveModeLocal = useModeStore((s) => s.setActiveModeLocal);
  const closeSheet = useModeStore((s) => s.closeSheet);
  const outseeDateDone = useOutseeStore((s) => s.dateOnboardingCompleted);
  const dateStoreDone = useDateStore((s) => s.prefs.onboardingCompleted);
  const setWelcomeOverlayVisible = useDateStore((s) => s.setWelcomeOverlayVisible);

  return (next: AppMode) => {
    closeSheet();
    if (next === 'date' && !(outseeDateDone || dateStoreDone)) {
      router.push('/date-onboarding');
      return;
    }
    setActiveModeLocal(next);
    if (next === 'date') {
      setWelcomeOverlayVisible(true);
      router.replace('/(date)/discover');
    } else {
      router.replace('/(tabs)/explore');
    }
    void setMode(next, user?.id);
  };
}

/**
 * Compact Bumble-style pill for mobile headers. Displays current mode clearly
 * and opens the interactive Mode Switcher sheet on tap.
 */
export function ModeSwitcherPill() {
  const theme = useTheme();
  const activeMode = useModeStore((s) => s.activeMode);
  const openSheet = useModeStore((s) => s.openSheet);
  const accent = MODE_ACCENTS[activeMode];

  return (
    <Pressable
      onPress={openSheet}
      accessibilityRole="button"
      accessibilityLabel={`Current mode: ${accent.label}. Tap to switch between Social and Date mode`}
      accessibilityHint="Opens the mode switcher dialog"
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: accent.badgeBg,
          borderColor: theme.mode === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(23,19,44,0.08)',
          opacity: pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      <Ionicons
        name={activeMode === 'date' ? 'heart' : 'compass'}
        size={15}
        color={accent.badgeFg}
      />
      <Text style={[typography.captionStrong, { color: accent.badgeFg, fontWeight: '700' }]}>
        {accent.label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={accent.badgeFg} />
    </Pressable>
  );
}

/**
 * Inline tactile segmented control used inside the Desktop Left Navbar.
 */
export function ModeSegmentedToggle() {
  const theme = useTheme();
  const activeMode = useModeStore((s) => s.activeMode);
  const switchMode = useSwitchMode();

  const items: Array<{ key: AppMode; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
    { key: 'social', label: 'Social', icon: 'compass' },
    { key: 'date', label: 'Date', icon: 'heart' },
  ];

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Switch OUTSY experience mode"
      style={[
        styles.segWrap,
        {
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
        },
      ]}
    >
      {items.map((item) => {
        const selected = activeMode === item.key;
        const mood = MODE_ACCENTS[item.key];
        return (
          <Pressable
            key={item.key}
            onPress={() => switchMode(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${item.label} mode — ${mood.tagline}`}
            style={({ pressed }) => [
              styles.segItem,
              selected && {
                backgroundColor: mood.badgeBg,
                ...(theme.mode === 'light' ? shadows.card : {}),
              },
              !selected && { opacity: pressed ? 0.7 : 0.85 },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
            ]}
          >
            <Ionicons
              name={selected ? item.icon : (`${item.icon}-outline` as keyof typeof Ionicons.glyphMap)}
              size={15}
              color={selected ? mood.badgeFg : theme.textSecondary}
            />
            <Text
              style={[
                typography.captionStrong,
                {
                  color: selected ? mood.badgeFg : theme.textSecondary,
                  fontWeight: selected ? '700' : '600',
                },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Interactive Bumble-inspired Mode Switcher modal sheet. Clearly explains the
 * difference between Social and Date (18+) and guarantees strict privacy separation.
 */
export function ModeSwitcherModal() {
  const theme = useTheme();
  const activeMode = useModeStore((s) => s.activeMode);
  const sheetOpen = useModeStore((s) => s.sheetOpen);
  const closeSheet = useModeStore((s) => s.closeSheet);
  const switchMode = useSwitchMode();

  const cards: Array<{
    key: AppMode;
    title: string;
    badge: string;
    description: string;
    highlights: string[];
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    {
      key: 'social',
      title: 'OUTSY Social',
      badge: 'Default',
      description: 'Discover plans around your city, meet new people, and join real-world group experiences.',
      highlights: ['Plans & activities', 'Interested & saved', 'Group chats'],
      icon: 'people',
    },
    {
      key: 'date',
      title: 'OUTSY Date',
      badge: '18+',
      description: 'Discover experiences with a dating-oriented intention. Uses your same account with separate preferences.',
      highlights: ['Quick one-time setup', 'Edit anytime', 'Private separation'],
      icon: 'heart',
    },
  ];

  return (
    <Modal
      visible={sheetOpen}
      transparent
      animationType="none"
      onRequestClose={closeSheet}
      statusBarTranslucent
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.overlay }]}
        onPress={closeSheet}
        accessibilityLabel="Close mode switcher"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          accessibilityRole="alert"
          accessibilityLabel="Choose your OUTSY mode"
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
            shadows.elevated,
          ]}
        >
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.h1, { color: theme.text }]}>Switch your vibe</Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 2 }]}>
                One account, two distinct experiences. Switch anytime.
              </Text>
            </View>
            <Pressable
              onPress={closeSheet}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: theme.surfaceMuted }]}
            >
              <Ionicons name="close" size={18} color={theme.text} />
            </Pressable>
          </View>

          <View style={{ gap: spacing.md }}>
            {cards.map((card) => {
              const selected = activeMode === card.key;
              const mood = MODE_ACCENTS[card.key];
              return (
                <Pressable
                  key={card.key}
                  onPress={() => switchMode(card.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${card.title}: ${card.description}`}
                  style={({ pressed }) => [
                    styles.modeCard,
                    {
                      backgroundColor: selected ? mood.badgeBg : theme.surfaceMuted,
                      borderColor: selected ? '#17132C' : theme.border,
                      borderWidth: selected ? 2 : 1,
                      opacity: pressed ? 0.92 : 1,
                    },
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
                  ]}
                >
                  <View style={styles.modeCardTop}>
                    <View
                      style={[
                        styles.modeIconCircle,
                        { backgroundColor: selected ? '#17132C' : mood.badgeBg },
                      ]}
                    >
                      <Ionicons
                        name={card.icon}
                        size={22}
                        color={selected ? mood.badgeBg : mood.badgeFg}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Text
                          style={[
                            typography.h2,
                            { color: selected ? '#17132C' : theme.text },
                          ]}
                        >
                          {card.title}
                        </Text>
                        <View
                          style={[
                            styles.miniTag,
                            {
                              backgroundColor: selected
                                ? 'rgba(23,19,44,0.12)'
                                : theme.surface,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              typography.micro,
                              { color: selected ? '#17132C' : theme.textSecondary },
                            ]}
                          >
                            {card.badge}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          typography.caption,
                          {
                            color: selected ? 'rgba(23,19,44,0.82)' : theme.textSecondary,
                            marginTop: 4,
                          },
                        ]}
                      >
                        {card.description}
                      </Text>
                    </View>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'chevron-forward'}
                      size={22}
                      color={selected ? '#17132C' : theme.textMuted}
                    />
                  </View>

                  <View style={styles.highlightsRow}>
                    {card.highlights.map((h) => (
                      <View
                        key={h}
                        style={[
                          styles.highlightPill,
                          {
                            backgroundColor: selected
                              ? 'rgba(255,255,255,0.55)'
                              : theme.surface,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            { color: selected ? '#17132C' : theme.textSecondary },
                          ]}
                        >
                          {h}
                        </Text>
                      </View>
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.privacyNote, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons name="shield-checkmark-outline" size={16} color={theme.success} />
            <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]}>
              Date profiles, likes, and private chats are never shown in Social mode.
            </Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  segWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 4,
  },
  segItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 38,
    borderRadius: radius.full,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeCard: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modeCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  modeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  highlightsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  highlightPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
});
