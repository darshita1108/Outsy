import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Screen,
  VerificationBadges,
} from '../../src/components/ui';
import { VoicePlayer, VoiceRecorder } from '../../src/components/VoiceComponents';
import { fetchProfileDetail } from '../../src/services/profileService';
import { fetchProfessionalDetails } from '../../src/services/groupBuilderService';
import {
  deleteVoiceProfile,
  fetchVoiceProfile,
  uploadVoiceProfile,
} from '../../src/services/voiceService';
import { signOut } from '../../src/services/authService';
import { calculateReliabilitySummary } from '../../src/lib/reliability';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme, useThemeStore } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';

export default function ProfileTabScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { preference, setPreference } = useThemeStore();
  const { user, profile, adminRole, reset } = useAuthStore();

  const detailQuery = useQuery({
    queryKey: ['profile-detail', user?.id],
    queryFn: () => fetchProfileDetail(user!.id),
    enabled: Boolean(user),
  });
  const voiceQuery = useQuery({
    queryKey: ['voice-profile', user?.id],
    queryFn: () => fetchVoiceProfile(user!.id),
    enabled: Boolean(user),
  });
  const profQuery = useQuery({
    queryKey: ['prof-details', user?.id],
    queryFn: () => fetchProfessionalDetails(user!.id),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="person-circle-outline"
          title="Your OUTSY profile"
          message="Sign in to add your optional Voice Vibe, interests, expenses, friends, and verification."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const p = detailQuery.data?.profile ?? profile;
  const age = p?.birth_year ? new Date().getFullYear() - p.birth_year : null;
  const reliability = calculateReliabilitySummary(
    detailQuery.data?.attendanceRecords ?? [],
    detailQuery.data?.reviews ?? []
  );

  const menuItems: Array<{ label: string; icon: keyof typeof Ionicons.glyphMap; route: string }> = [
    { label: 'Saved plans, events & people', icon: 'bookmark-outline', route: '/saved' },
    { label: 'Switch to Date mode (18+)', icon: 'heart-outline', route: '/(date)/discover' },
    { label: 'Expenses & Split Dashboard', icon: 'wallet-outline', route: '/(tabs)/expenses' },
    { label: 'Edit profile & preferences', icon: 'create-outline', route: '/profile/edit' },
    { label: 'Friends & previous companions', icon: 'people-outline', route: '/friends' },
    { label: 'Discover people by activity', icon: 'sparkles-outline', route: '/people' },
    { label: 'Safety Centre & verification', icon: 'shield-checkmark-outline', route: '/safety' },
    { label: 'Settings, privacy & theme', icon: 'settings-outline', route: '/settings' },
    { label: 'Help & support', icon: 'help-circle-outline', route: '/help' },
  ];
  if (adminRole) {
    menuItems.push({ label: 'Admin console', icon: 'lock-closed-outline', route: '/admin' });
  }

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={styles.heroCard}>
        <Avatar uri={p?.avatar_url} name={p?.full_name} size={78} />
        <Text style={[typography.h1, { color: theme.text, marginTop: 4 }]}>
          {p?.full_name || 'OUTSY Member'}
          {age ? `, ${age}` : ''}
        </Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          {p?.city || 'Add your city'}
        </Text>
        {profQuery.data?.occupation && profQuery.data.show_occupation ? (
          <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
            {profQuery.data.occupation}
            {profQuery.data.industry ? ` · ${profQuery.data.industry}` : ''}
          </Text>
        ) : null}
        <VerificationBadges phoneVerified={p?.phone_verified} identityVerified={p?.identity_verified} />
        {p?.bio ? (
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center', marginTop: 4 }]}>
            {p.bio}
          </Text>
        ) : null}

        <View style={[styles.statsRow, { borderTopColor: theme.border }]}>
          <View style={styles.statBox}>
            <Text style={[typography.h2, { color: theme.text }]}>
              {detailQuery.data?.completedOutingsCount ?? 0}
            </Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>Completed</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[typography.h2, { color: theme.text }]}>{reliability.confirmedAttended}</Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>Attended</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[typography.h2, { color: theme.text }]}>
              {reliability.averageRating !== null ? reliability.averageRating.toFixed(1) : '—'}
            </Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>{reliability.reviewCount} reviews</Text>
          </View>
        </View>

        {(detailQuery.data?.interests ?? []).length > 0 ? (
          <View style={styles.tagRow}>
            {detailQuery.data!.interests.map((tag) => (
              <Badge key={tag} label={tag} tone="neutral" />
            ))}
          </View>
        ) : null}
      </Card>

      {/* Voice Vibe Section */}
      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[typography.h3, { color: theme.text }]}>Voice Vibe (optional)</Text>
          <Badge label="15–30s intro" tone="accent" />
        </View>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Let hosts and new companions hear your vibe in your own voice.
        </Text>
        {voiceQuery.data ? (
          <VoicePlayer
            bucket="voice-profiles"
            storagePath={voiceQuery.data.storage_path}
            durationMs={voiceQuery.data.duration_ms}
            waveform={voiceQuery.data.waveform}
            label="Your Voice Vibe"
            onDelete={async () => {
              await deleteVoiceProfile(user.id, voiceQuery.data!.storage_path);
              queryClient.invalidateQueries({ queryKey: ['voice-profile', user.id] });
            }}
          />
        ) : (
          <VoiceRecorder
            label="Record your Voice Vibe intro"
            onRecorded={async (rec) => {
              try {
                await uploadVoiceProfile(user.id, rec.uri, rec.durationMs, rec.waveform);
                queryClient.invalidateQueries({ queryKey: ['voice-profile', user.id] });
                Alert.alert('Saved', 'Your Voice Vibe is live on your profile.');
              } catch (e) {
                Alert.alert('Upload failed', normalizeError(e));
              }
            }}
          />
        )}
      </Card>

      {/* Quick Theme Switcher */}
      <Card style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>Appearance</Text>
        <Button
          title={preference === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
          size="sm"
          variant="secondary"
          icon={preference === 'dark' ? 'sunny-outline' : 'moon-outline'}
          onPress={() => setPreference(preference === 'dark' ? 'light' : 'dark')}
        />
      </Card>

      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {menuItems.map((item, idx) => (
          <Pressable
            key={item.route}
            onPress={() => router.push(item.route as any)}
            style={[
              styles.menuRow,
              idx < menuItems.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
            ]}
          >
            <Ionicons name={item.icon} size={20} color={theme.text} />
            <Text style={[typography.bodyMedium, { color: theme.text, flex: 1 }]}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </Pressable>
        ))}
      </Card>

      <Button
        title="Sign out"
        variant="outline"
        icon="log-out-outline"
        onPress={async () => {
          await signOut();
          reset();
          router.replace('/(auth)/login');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  heroCard: { alignItems: 'center', gap: spacing.xs },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
    borderTopWidth: 1,
  },
  statBox: { alignItems: 'center' },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 15,
  },
});
