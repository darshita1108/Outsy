import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, EmptyState, Screen, SkeletonCard, VerificationBadges } from '../../src/components/ui';
import { ModeSwitcherPill } from '../../src/components/ModeSwitcher';
import {
  discoverDateCandidates,
  fetchMyDateProfile,
  recordDateSwipe,
} from '../../src/services/dateService';
import { blockUser, submitReport } from '../../src/services/socialSafetyService';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { DEMO_DATE_CANDIDATES } from '../../src/data/demoData';
import { useTheme } from '../../src/store/themeStore';
import { normalizeError } from '../../src/lib/supabase';
import { showAlert, showConfirm } from '../../src/lib/alert';
import { radius, spacing, typography } from '../../src/theme/tokens';

export default function DateDiscoverScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  const myDateQuery = useQuery({
    queryKey: ['my-date-profile', user?.id],
    queryFn: () => fetchMyDateProfile(user!.id),
    enabled: Boolean(user) && !demoEnabled,
  });

  const candidatesQuery = useQuery({
    queryKey: ['date-candidates', user?.id],
    queryFn: () => discoverDateCandidates(25),
    enabled: Boolean(user && !demoEnabled && myDateQuery.data && !myDateQuery.data.is_paused),
  });

  if (!user && !demoEnabled) {
    return (
      <Screen scroll maxWidth={500} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="heart-outline"
          title="OUTSY Date"
          message="Sign in to access 18+ Date mode — completely separate from Social discovery."
          actionLabel="Sign in"
          onAction={() => router.replace('/(auth)/login')}
        />
      </Screen>
    );
  }

  if (!demoEnabled && myDateQuery.isLoading) {
    return (
      <Screen scroll maxWidth={520}>
        <SkeletonCard />
      </Screen>
    );
  }

  if (!demoEnabled && !myDateQuery.data) {
    return (
      <Screen scroll maxWidth={520} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="heart-outline"
          title="Set up your Date profile"
          message="Dating profiles stay completely separate from your Social plans and require 18+ verification."
          actionLabel="Create Date profile"
          onAction={() => router.push('/date-onboarding')}
        />
      </Screen>
    );
  }

  const list = demoEnabled ? DEMO_DATE_CANDIDATES : candidatesQuery.data ?? [];
  const current = list[index];

  const handleAction = async (action: 'like' | 'pass') => {
    if (!current) return;
    if (demoEnabled) {
      showAlert(
        action === 'like' ? 'Liked (Demo Preview)' : 'Passed (Demo Preview)',
        'Toggle Demo preview OFF in the sidebar/settings to interact with real 18+ Date profiles.'
      );
      setIndex((i) => (i + 1) % list.length);
      return;
    }
    setBusy(true);
    try {
      const res = await recordDateSwipe(current.user_id, action);
      if (res.matched && res.match_id) {
        queryClient.invalidateQueries({ queryKey: ['date-matches'] });
        showAlert(
          "It's a match!",
          `You and ${current.display_name} liked each other. Say hi in Date chat!`,
          () => router.push(`/date/chat/${res.match_id}` as any)
        );
      }
      setIndex((i) => i + 1);
    } catch (e) {
      showAlert('Action failed', normalizeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll maxWidth={540} contentContainerStyle={styles.container}>
      {/* Interactive Bumble-style Mode Switcher Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[styles.badgeIcon, { backgroundColor: theme.bubblegum }]}>
            <Ionicons name="heart" size={16} color="#17132C" />
          </View>
          <View>
            <Text style={[typography.h1, { color: theme.text }]}>Date</Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>18+ PRIVATE DISCOVERY</Text>
          </View>
        </View>
        <ModeSwitcherPill />
      </View>

      {!demoEnabled && myDateQuery.data?.is_paused ? (
        <EmptyState
          icon="pause-circle-outline"
          title="Date discovery is paused"
          message="Your Date profile is hidden while paused. Your Social account is unaffected."
          actionLabel="Manage Date profile"
          onAction={() => router.push('/(date)/profile')}
        />
      ) : !current ? (
        <EmptyState
          icon="sparkles-outline"
          title="You're all caught up"
          message="No new Date profiles match your current preferences right now. Check back soon or widen your distance."
          actionLabel="Edit preferences"
          onAction={() => router.push('/date-onboarding')}
        />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {current.photos[0] ? (
            <Image source={{ uri: current.photos[0] }} style={styles.heroPhoto} resizeMode="cover" />
          ) : (
            <View style={[styles.heroPhoto, { backgroundColor: theme.bubblegum, alignItems: 'center', justifyContent: 'center' }]}>
              <Ionicons name="person-outline" size={64} color="#17132C" style={{ opacity: 0.35 }} />
            </View>
          )}
          <View style={{ padding: spacing.xl, gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h1, { color: theme.text }]}>
                {current.display_name}
                {current.age ? `, ${current.age}` : ''}
              </Text>
              <VerificationBadges
                phoneVerified={current.phone_verified}
                identityVerified={current.identity_verified}
              />
            </View>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {[
                current.city,
                current.distance_km != null ? `${current.distance_km.toFixed(1)} km away` : null,
                current.intentions ? current.intentions.replace(/_/g, ' ') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {current.bio ? (
              <Text style={[typography.body, { color: theme.textSecondary }]}>{current.bio}</Text>
            ) : null}
            {(current.prompts ?? []).map((pr, idx) => (
              <View key={idx} style={[styles.promptBox, { backgroundColor: theme.surfaceMuted }]}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>{pr.question}</Text>
                <Text style={[typography.bodyStrong, { color: theme.text, marginTop: 4 }]}>{pr.answer}</Text>
              </View>
            ))}
            {current.interests?.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {current.interests.map((tag) => (
                  <Badge key={tag} label={tag} tone="neutral" />
                ))}
              </View>
            ) : null}

            {/* Actions: Pass / Like */}
            <View style={styles.actionRow}>
              <Pressable
                disabled={busy}
                onPress={() => handleAction('pass')}
                style={[styles.circleBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
              >
                <Ionicons name="close" size={28} color={theme.text} />
              </Pressable>
              <Pressable
                disabled={busy}
                onPress={() => handleAction('like')}
                style={[styles.circleBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              >
                <Ionicons name="heart" size={26} color={theme.primaryText} />
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16 }}>
              {user ? (
                <>
                  <Pressable
                    onPress={() =>
                      showConfirm('Block user?', 'They will be removed from both Date and Social.', async () => {
                        await blockUser(user.id, current.user_id);
                        setIndex((i) => i + 1);
                      }, { confirmLabel: 'Block', destructive: true })
                    }
                  >
                    <Text style={[typography.caption, { color: theme.textMuted }]}>Block</Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      await submitReport({
                        reporterId: user.id,
                        targetType: 'user',
                        targetId: current.user_id,
                        reason: 'Date profile safety concern',
                      });
                      showAlert('Reported', 'Thank you. Our moderation team will review this profile.');
                    }}
                  >
                    <Text style={[typography.caption, { color: theme.error }]}>Report</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badgeIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  heroPhoto: { width: '100%', height: 340 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  promptBox: { padding: spacing.md, borderRadius: radius.md },
  actionRow: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: spacing.md },
  circleBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
