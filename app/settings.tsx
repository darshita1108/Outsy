import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Chip, Screen } from '../src/components/ui';
import { OutsyPlusPromoCard } from '../src/components/OutsyPlusEntry';
import { useTheme, useThemeStore } from '../src/store/themeStore';
import {
  fetchMyPrivacySettings,
  updatePrivacySettings,
} from '../src/services/profileService';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from '../src/services/notificationService';
import { deleteMyAccount, requestPasswordReset, signOut } from '../src/services/authService';
import { isSupabaseConfigured, normalizeError } from '../src/lib/supabase';
import { Alert } from '../src/lib/alert';
import { useAuthStore } from '../src/store/authStore';
import { useDemoStore } from '../src/store/demoStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useDateStore } from '../src/store/dateStore';
import { spacing, typography } from '../src/theme/tokens';

export default function SettingsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user, reset } = useAuthStore();
  const { preference, setPreference } = useThemeStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const toggleDemo = useDemoStore((s) => s.toggle);
  const outsee = useOutseeStore();

  const privacyQuery = useQuery({
    queryKey: ['privacy-settings', user?.id],
    queryFn: () => fetchMyPrivacySettings(user!.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });
  const notifPrefsQuery = useQuery({
    queryKey: ['notif-prefs', user?.id],
    queryFn: () => fetchNotificationPreferences(user!.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });

  const vis = outsee.profileVisibility;
  const np = outsee.localNotifPrefs;

  const setPrivacyFlag = async (key: keyof typeof vis, value: boolean, liveKey?: string) => {
    outsee.updateProfileVisibility({ [key]: value });
    if (user && isSupabaseConfigured && !demoEnabled && liveKey) {
      await updatePrivacySettings(user.id, { [liveKey]: value }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['privacy-settings', user.id] });
    }
  };

  const setNotifFlag = async (key: keyof typeof np, value: boolean, liveKey?: string) => {
    outsee.updateLocalNotifPrefs({ [key]: value });
    if (user && isSupabaseConfigured && !demoEnabled && liveKey) {
      await updateNotificationPreferences(user.id, { [liveKey]: value }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ['notif-prefs', user.id] });
    }
  };

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      {/* OUTSY Plus Pricing & Subscription */}
      <OutsyPlusPromoCard />

      {/* Legal & Policies */}
      <Card style={{ paddingVertical: 4, gap: 0 }}>
        <NavRow
          icon="document-text-outline"
          label="Terms & Community Guidelines"
          sub="Zero-tolerance UGC policy, 18+ rules & 24h moderation SLA"
          onPress={() => router.push('/legal/terms' as never)}
        />
        <NavRow
          icon="shield-outline"
          label="Privacy Policy"
          sub="Location privacy, DPDP/GDPR rights & account deletion"
          onPress={() => router.push('/legal/privacy' as never)}
          last
        />
      </Card>

      {/* Appearance */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.h3, { color: theme.text }]}>Appearance</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {(['light', 'dark', 'system'] as const).map((m) => (
            <Chip
              key={m}
              label={m.charAt(0).toUpperCase() + m.slice(1)}
              selected={preference === m}
              onPress={() => setPreference(m)}
            />
          ))}
        </View>
      </Card>

      {/* Privacy & Visibility */}
      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h3, { color: theme.text }]}>Privacy</Text>
        <ToggleRow
          label="Show my age"
          desc="Display calculated age on your public profile."
          value={privacyQuery.data?.show_age ?? vis.showAge}
          onChange={(v) => setPrivacyFlag('showAge', v, 'show_age')}
        />
        <ToggleRow
          label="Show my location"
          desc="Display city / locality (exact home address is always private)."
          value={privacyQuery.data?.show_city ?? vis.showLocation}
          onChange={(v) => setPrivacyFlag('showLocation', v, 'show_city')}
        />
        <ToggleRow
          label="Show my interests"
          desc="Show your Things I'm Into section and shared matches."
          value={vis.showInterests}
          onChange={(v) => setPrivacyFlag('showInterests', v)}
        />
        <ToggleRow
          label="Show OUTSY activity"
          desc="Display counts of plans hosted and joined."
          value={privacyQuery.data?.show_attendance_history ?? vis.showActivity}
          onChange={(v) => setPrivacyFlag('showActivity', v, 'show_attendance_history')}
        />
        <ToggleRow
          label="Show lifestyle details"
          desc="Display occupation, hometown, music, and travel prefs."
          value={vis.showLifestyle}
          onChange={(v) => setPrivacyFlag('showLifestyle', v)}
        />
        <ToggleRow
          label="Allow direct messages"
          desc="Let people message you from your public profile."
          value={vis.allowDirectMessages}
          onChange={(v) => setPrivacyFlag('allowDirectMessages', v)}
        />
      </Card>

      {/* Notifications */}
      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h3, { color: theme.text }]}>Notifications</Text>
        <ToggleRow
          label="Push notifications"
          desc="Receive alerts when the app is closed."
          value={notifPrefsQuery.data?.push_enabled ?? np.pushEnabled}
          onChange={(v) => setNotifFlag('pushEnabled', v, 'push_enabled')}
        />
        <ToggleRow
          label="Direct messages"
          desc="New 1:1 messages in your Inbox."
          value={np.directMessages}
          onChange={(v) => setNotifFlag('directMessages', v)}
        />
        <ToggleRow
          label="Plan group messages"
          desc="Updates inside your joined plan groups."
          value={notifPrefsQuery.data?.chat_messages ?? np.planGroupMessages}
          onChange={(v) => setNotifFlag('planGroupMessages', v, 'chat_messages')}
        />
        <ToggleRow
          label="Join requests & approvals"
          desc="When a host accepts or declines your request."
          value={notifPrefsQuery.data?.join_updates ?? np.joinRequestUpdates}
          onChange={(v) => setNotifFlag('joinRequestUpdates', v, 'join_updates')}
        />
        <ToggleRow
          label="Plan updates"
          desc="Time, location, or cancellation updates."
          value={notifPrefsQuery.data?.plan_reminders ?? np.planUpdates}
          onChange={(v) => setNotifFlag('planUpdates', v, 'plan_reminders')}
        />
        <ToggleRow
          label="New plan recommendations"
          desc="Curated plans matching your interests."
          value={np.recommendations}
          onChange={(v) => setNotifFlag('recommendations', v)}
        />
        <ToggleRow
          label="Marketing & announcements"
          desc="Occasional product news from OUTSY."
          value={np.marketing}
          onChange={(v) => setNotifFlag('marketing', v)}
        />
      </Card>

      {/* Discovery & Mode Shortcuts */}
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <NavRow
          icon="compass-outline"
          label="Discovery preferences"
          sub={`Active city: ${outsee.city || 'Pune'}`}
          onPress={() => router.push('/(tabs)/explore')}
        />
        <NavRow
          icon="heart-outline"
          label="Date mode preferences"
          sub={outsee.dateOnboardingCompleted ? 'Update dating intentions & range' : 'Not set up yet'}
          onPress={() => router.push('/date-onboarding?step=6' as never)}
        />
        <NavRow
          icon="people-outline"
          label="Friends & companions"
          onPress={() => router.push('/friends' as never)}
        />
        <NavRow
          icon="shield-checkmark-outline"
          label="Safety Centre & guidelines"
          onPress={() => router.push('/safety' as never)}
        />
        <NavRow
          icon="help-circle-outline"
          label="Help & support"
          onPress={() => router.push('/help' as never)}
          last
        />
      </Card>

      {/* Dev Preview Toggle */}
      <Card style={{ gap: spacing.sm }}>
        <ToggleRow
          label="Development preview data"
          desc={demoEnabled ? 'Showing isolated sample plans & people' : 'Connected to live Supabase records'}
          value={demoEnabled}
          onChange={toggleDemo}
        />
      </Card>

      {/* Account & About */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.h3, { color: theme.text }]}>Account &amp; About</Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          {user?.email ? `Signed in as ${user.email}` : 'Preview session (local storage)'}
        </Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>OUTSY · v1.0.0</Text>
        {user?.email ? (
          <Button
            title="Send password reset email"
            variant="secondary"
            onPress={async () => {
              try {
                await requestPasswordReset(user.email!);
                Alert.alert('Email sent', `Check ${user.email} for a reset link.`);
              } catch (e) {
                Alert.alert('Error', normalizeError(e));
              }
            }}
          />
        ) : null}
        <Button
          title="Replay onboarding"
          variant="outline"
          icon="refresh-outline"
          onPress={() => {
            outsee.resetOnboardingForTest();
            useDateStore.getState().resetForTest();
            router.replace('/(auth)/welcome');
          }}
        />
      </Card>

      {/* Destructive Actions (visually separated) */}
      <Card style={{ gap: spacing.sm, borderColor: theme.errorSoft }}>
        <Button
          title="Log out"
          variant="outline"
          icon="log-out-outline"
          onPress={() =>
            Alert.alert('Log out?', 'You can sign back in anytime without losing your data.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Log out',
                style: 'destructive',
                onPress: async () => {
                  if (user && isSupabaseConfigured) await signOut().catch(() => {});
                  reset();
                  router.replace('/(auth)/welcome');
                },
              },
            ])
          }
        />
        {user ? (
          <Button
            title="Delete my account permanently"
            variant="danger"
            onPress={() =>
              Alert.alert(
                'Delete account?',
                'This permanently removes your profile, memberships, and account data. This cannot be undone.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete permanently',
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await deleteMyAccount();
                        reset();
                        router.replace('/(auth)/login');
                      } catch (e) {
                        Alert.alert('Deletion failed', normalizeError(e));
                      }
                    },
                  },
                ]
              )
            }
          />
        ) : null}
      </Card>
    </Screen>
  );
}

function ToggleRow({
  label,
  desc,
  value,
  onChange,
}: {
  label: string;
  desc?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>{label}</Text>
        {desc ? <Text style={[typography.micro, { color: theme.textMuted }]}>{desc}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function NavRow({
  icon,
  label,
  sub,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  onPress: () => void;
  last?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.navRow,
        !last && { borderBottomWidth: 1, borderBottomColor: theme.border },
      ]}
    >
      <Ionicons name={icon} size={20} color={theme.text} />
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyMedium, { color: theme.text }]}>{label}</Text>
        {sub ? <Text style={[typography.micro, { color: theme.textMuted }]}>{sub}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
  },
});
