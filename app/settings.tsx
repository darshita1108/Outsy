import { themedStyles } from '../src/theme/themedStyles';
import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Alert } from '../src/lib/alert';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Chip, Screen } from '../src/components/ui';
import { useThemeStore } from '../src/store/themeStore';
import {
  fetchMyPrivacySettings,
  updatePrivacySettings,
} from '../src/services/profileService';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from '../src/services/notificationService';
import { deleteMyAccount, requestPasswordReset } from '../src/services/authService';
import { normalizeError } from '../src/lib/supabase';
import { useAuthStore } from '../src/store/authStore';
import { colors, spacing, typography } from '../src/theme/tokens';

export default function SettingsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, reset } = useAuthStore();
  const { preference, setPreference } = useThemeStore();

  const privacyQuery = useQuery({
    queryKey: ['privacy-settings', user?.id],
    queryFn: () => fetchMyPrivacySettings(user!.id),
    enabled: Boolean(user),
  });
  const notifPrefsQuery = useQuery({
    queryKey: ['notif-prefs', user?.id],
    queryFn: () => fetchNotificationPreferences(user!.id),
    enabled: Boolean(user),
  });

  if (!user) return null;

  const priv = privacyQuery.data;
  const np = notifPrefsQuery.data;

  const togglePrivacy = async (key: string, value: boolean) => {
    await updatePrivacySettings(user.id, { [key]: value });
    queryClient.invalidateQueries({ queryKey: ['privacy-settings', user.id] });
  };
  const toggleNotif = async (key: string, value: boolean) => {
    await updateNotificationPreferences(user.id, { [key]: value });
    queryClient.invalidateQueries({ queryKey: ['notif-prefs', user.id] });
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Appearance</Text>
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

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Privacy controls</Text>
        <ToggleRow label="Show my age" value={priv?.show_age ?? true} onChange={(v) => togglePrivacy('show_age', v)} />
        <ToggleRow label="Show my gender" value={priv?.show_gender ?? true} onChange={(v) => togglePrivacy('show_gender', v)} />
        <ToggleRow label="Show my city" value={priv?.show_city ?? true} onChange={(v) => togglePrivacy('show_city', v)} />
        <ToggleRow
          label="Show attendance history"
          value={priv?.show_attendance_history ?? true}
          onChange={(v) => togglePrivacy('show_attendance_history', v)}
        />
        <ToggleRow
          label="Allow friend requests"
          value={priv?.allow_friend_requests ?? true}
          onChange={(v) => togglePrivacy('allow_friend_requests', v)}
        />
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Notifications</Text>
        <ToggleRow label="Push notifications" value={np?.push_enabled ?? true} onChange={(v) => toggleNotif('push_enabled', v)} />
        <ToggleRow label="Join requests & approvals" value={np?.join_updates ?? true} onChange={(v) => toggleNotif('join_updates', v)} />
        <ToggleRow label="Group chat messages" value={np?.chat_messages ?? true} onChange={(v) => toggleNotif('chat_messages', v)} />
        <ToggleRow label="Polls" value={np?.polls ?? true} onChange={(v) => toggleNotif('polls', v)} />
        <ToggleRow label="Expenses & settlements" value={np?.expenses ?? true} onChange={(v) => toggleNotif('expenses', v)} />
        <ToggleRow label="Plan reminders" value={np?.plan_reminders ?? true} onChange={(v) => toggleNotif('plan_reminders', v)} />
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Account</Text>
        {user.email ? (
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
      </Card>
    </Screen>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={{ ...typography.body, color: colors.text, flex: 1 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary }} />
    </View>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  sectionTitle: { ...typography.h3, color: colors.text },
}));
