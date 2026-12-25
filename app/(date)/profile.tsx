import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Badge, Button, Card, Screen } from '../../src/components/ui';
import { useSwitchMode } from '../../src/components/ModeSwitcher';
import { OutsyPlusPromoCard } from '../../src/components/OutsyPlusEntry';
import {
  ATTRACTION_LABELS,
  DATING_INTENTION_LABELS,
  GENDER_IDENTITY_LABELS,
} from '../../src/lib/dateCompatibility';
import { calculateAgeFromDob } from '../../src/lib/profileCompletion';
import { setDateModeStatusLive } from '../../src/services/datePlanService';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { spacing, typography } from '../../src/theme/tokens';

export default function DateProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile } = useAuthStore();
  const outsee = useOutseeStore();
  const dateStore = useDateStore();
  const switchMode = useSwitchMode();

  const prefs = dateStore.prefs;
  const dobAge = calculateAgeFromDob(outsee.richProfile.dateOfBirth);
  const age = dobAge ?? (profile?.birth_year ? new Date().getFullYear() - profile.birth_year : null);
  const displayName = outsee.fullName || profile?.full_name || 'OUTSY Member';
  const avatar = outsee.richProfile.photos[0]?.uri || profile?.avatar_url || null;
  const city = outsee.city || profile?.city || 'Pune';
  const isPaused = prefs.dateModeStatus === 'paused';

  const handleTogglePause = (val: boolean) => {
    const next = val ? 'paused' : 'active';
    dateStore.setDateModeStatus(next);
    if (user && isSupabaseConfigured) {
      setDateModeStatusLive(user.id, next).catch(() => {});
    }
  };

  return (
    <Screen scroll maxWidth={600} contentContainerStyle={styles.container}>
      <Text style={[typography.display, { color: theme.text }]}>Date Profile</Text>

      {/* Shared Identity Hero */}
      <Card style={{ alignItems: 'center', gap: spacing.xs }}>
        <Avatar uri={avatar} name={displayName} size={86} />
        <Text style={[typography.h1, { color: theme.text }]}>
          {displayName}
          {prefs.showAge && age ? `, ${age}` : ''}
        </Text>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          {prefs.showLocation ? city : 'Location hidden'}
        </Text>
        <View style={styles.wrap}>
          <Badge label={isPaused ? 'Paused' : 'Active in Date mode'} tone={isPaused ? 'warning' : 'success'} />
        </View>
        {prefs.idealFirstDate ? (
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center', marginTop: 4 }]}>
            &ldquo;{prefs.idealFirstDate}&rdquo;
          </Text>
        ) : null}
      </Card>

      {/* OUTSY Plus Pricing & Subscription Card (immediately visible without scrolling) */}
      <OutsyPlusPromoCard />

      {/* Private Date Preferences Summary */}
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[typography.h2, { color: theme.text }]}>Date Preferences</Text>
          <Ionicons name="lock-closed-outline" size={16} color={theme.textMuted} />
        </View>
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          Private compatibility settings are never exposed in public profiles or APIs.
        </Text>
        <PrefRow
          label="Looking for"
          value={prefs.datingIntentions.map((k) => DATING_INTENTION_LABELS[k]).join(', ')}
          onEdit={() => router.push('/date-onboarding?step=1' as never)}
        />
        <PrefRow
          label="Gender identity"
          value={GENDER_IDENTITY_LABELS[prefs.genderIdentity]}
          onEdit={() => router.push('/date-onboarding?step=2' as never)}
        />
        <PrefRow
          label="Open to meeting (Private)"
          value={prefs.interestedIn.map((k) => ATTRACTION_LABELS[k]).join(', ')}
          onEdit={() => router.push('/date-onboarding?step=2' as never)}
        />
        <PrefRow
          label="Age range"
          value={`${prefs.preferredMinAge}–${prefs.preferredMaxAge} yrs`}
          onEdit={() => router.push('/date-onboarding?step=3' as never)}
        />
        <PrefRow
          label="Distance"
          value={
            prefs.preferredDistanceKm === 100
              ? 'Anywhere in my city'
              : `Within ${prefs.preferredDistanceKm} km`
          }
          onEdit={() => router.push('/date-onboarding?step=4' as never)}
        />
        <PrefRow
          label="Vibe & prompts"
          value={
            prefs.prompts?.length
              ? `${prefs.prompts.length} prompt${prefs.prompts.length === 1 ? '' : 's'} selected`
              : 'Add ready-made prompts (optional)'
          }
          onEdit={() => router.push('/date-onboarding?step=5' as never)}
        />
        <Button
          title="Edit all Date preferences"
          variant="secondary"
          icon="create-outline"
          onPress={() => router.push('/date-onboarding?step=6' as never)}
        />
      </Card>

      {/* Visibility & Pause Controls */}
      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h2, { color: theme.text }]}>Privacy &amp; Safety</Text>
        <ToggleRow
          label="Pause Date mode"
          desc="Hides your Date plans from discovery without affecting Social or existing confirmed dates."
          value={isPaused}
          onChange={handleTogglePause}
        />
        <ToggleRow
          label="Show my age"
          desc="Display calculated age (full DOB is always private)."
          value={prefs.showAge}
          onChange={(v) => dateStore.updatePrefs({ showAge: v })}
        />
        <ToggleRow
          label="Show my city / locality"
          desc="Exact coordinates are always private."
          value={prefs.showLocation}
          onChange={(v) => dateStore.updatePrefs({ showLocation: v })}
        />
        <ToggleRow
          label="Disclose intention on Date plans"
          desc="When off, intention stays private while still used for compatibility."
          value={prefs.discloseIntention}
          onChange={(v) => dateStore.updatePrefs({ discloseIntention: v })}
        />
        <Button
          title="OUTSY Plus & Subscription"
          variant="outline"
          icon="sparkles-outline"
          onPress={() => router.push('/plus' as never)}
        />
        <Button
          title="Safety Centre & Guidelines"
          variant="outline"
          icon="shield-checkmark-outline"
          onPress={() => router.push('/safety' as never)}
        />
      </Card>

      {/* Mode Switch */}
      <Card style={{ gap: spacing.sm }}>
        <Button
          title="Switch back to Social mode"
          icon="compass-outline"
          onPress={() => switchMode('social')}
        />
        <Button
          title="Shared Profile & Settings"
          variant="ghost"
          onPress={() => router.push('/(tabs)/profile')}
        />
      </Card>
    </Screen>
  );
}

function PrefRow({
  label,
  value,
  onEdit,
}: {
  label: string;
  value: string;
  onEdit: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onEdit}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${label}`}
      style={[styles.prefRow, { borderBottomColor: theme.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{label.toUpperCase()}</Text>
        <Text style={[typography.bodyMedium, { color: theme.text }]}>{value}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
    </Pressable>
  );
}

function ToggleRow({
  label,
  desc,
  value,
  onChange,
}: {
  label: string;
  desc: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>{label}</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{desc}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 108 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  prefRow: { gap: 2, paddingVertical: 6, borderBottomWidth: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
