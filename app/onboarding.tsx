import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Avatar, Badge, Button, Card, Input, Screen } from '../src/components/ui';
import { saveOnboarding, uploadAvatarImage } from '../src/services/profileService';
import { useAuthStore } from '../src/store/authStore';
import { useModeStore } from '../src/store/modeStore';
import { useTheme } from '../src/store/themeStore';
import { ageOn, parseLocalDate } from '../src/lib/validation';
import { normalizeError, supabase } from '../src/lib/supabase';
import { radius, spacing, typography } from '../src/theme/tokens';
import type { UserModePref } from '../src/types/database';

const MODE_CARDS: Array<{
  key: UserModePref;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
}> = [
  {
    key: 'social',
    title: 'Social',
    subtitle: 'Swipe plans, discover events, meet people for real-world activities.',
    icon: 'compass-outline',
    tint: '#D4ECE2',
  },
  {
    key: 'date',
    title: 'Date · 18+',
    subtitle: 'Separate romantic discovery, likes, and private 1:1 date plans.',
    icon: 'heart-outline',
    tint: '#F2A8BE',
  },
  {
    key: 'both',
    title: 'Both',
    subtitle: 'One account, two separate spaces. Switch anytime cleanly.',
    icon: 'sparkles-outline',
    tint: '#A9B0F5',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile, setProfile } = useAuthStore();
  const setModeLocal = useModeStore((s) => s.setActiveModeLocal);

  // Ultra-frictionless 3–4 screen flow:
  // 0: Intro ("Life's better when shared.")
  // 1: Choose mode (Social / Date / Both)
  // 2: Profile basics (Name + optional photo; DOB asked only if needed for Date or backend)
  const [step, setStep] = useState(0);
  const [modePref, setModePref] = useState<UserModePref>('social');
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [dob, setDob] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatar_url ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.78,
    });
    if (!res.canceled && res.assets[0]) setAvatarUri(res.assets[0].uri);
  };

  const handleFinish = async () => {
    if (!user) {
      router.replace('/(auth)/login');
      return;
    }
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Enter your name to continue.');
      return;
    }
    if (modePref === 'date' || dob.trim().length > 0) {
      const parsedDob = parseLocalDate(dob);
      if (!parsedDob) {
        setError('Enter your date of birth as YYYY-MM-DD (e.g. 2000-05-14).');
        return;
      }
      if (ageOn(parsedDob) < 18) {
        setError('You must be at least 18 years old to use Date mode or OUTSY.');
        return;
      }
    }

    setSaving(true);
    try {
      let finalAvatarUrl = profile?.avatar_url ?? null;
      if (avatarUri && !avatarUri.startsWith('http')) {
        finalAvatarUrl = await uploadAvatarImage(user.id, avatarUri);
      }

      const dobToSave = dob.trim() || '2000-01-01';
      const updated = await saveOnboarding(user.id, {
        full_name: fullName.trim(),
        date_of_birth: dobToSave,
        gender: profile?.gender ?? 'prefer_not_to_say',
        avatar_url: finalAvatarUrl,
        city: profile?.city ?? 'Hyderabad',
        bio: profile?.bio ?? '',
        preferred_group_size: 'both',
        social_preferences: [],
        budget_min_minor: null,
        budget_max_minor: null,
        women_only_preference: false,
        interests: [],
        favorite_category_ids: [],
        privacy: {},
      });

      const activeMode = modePref === 'date' ? 'date' : 'social';
      try {
        await supabase
          .from('profiles')
          .update({ mode_preference: modePref, active_mode: activeMode })
          .eq('id', user.id);
      } catch {
        // Non-fatal if migration 0005 isn't applied yet
      }

      setModeLocal(activeMode);
      setProfile({ ...updated, mode_preference: modePref, active_mode: activeMode });
      router.replace(modePref === 'date' ? '/date-onboarding' : '/(tabs)/explore');
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll maxWidth={480} contentContainerStyle={styles.container}>
      {/* Progress Pills */}
      <View style={styles.progressRow}>
        {[0, 1, 2].map((idx) => (
          <View
            key={idx}
            style={[
              styles.progressBar,
              {
                backgroundColor: idx <= step ? theme.primary : theme.borderStrong,
                flex: idx === step ? 2 : 1,
              },
            ]}
          />
        ))}
      </View>

      {step === 0 ? (
        <View style={styles.heroWrap}>
          <View style={[styles.orbGlow, { backgroundColor: theme.accent, opacity: 0.14 }]} />
          <View style={[styles.brandBadge, { backgroundColor: theme.primary }]}>
            <Ionicons name="compass" size={32} color={theme.primaryText} />
          </View>
          <View style={{ alignSelf: 'center' }}>
            <Badge label="OUTSY" tone="accent" />
          </View>
          <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
            Life&apos;s better{'\n'}when shared.
          </Text>
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center', maxWidth: 330 }]}>
            Discover plans, meet people and make more out of your free time.
          </Text>
          <View style={{ width: '100%', gap: 10, marginTop: spacing.lg }}>
            <Button
              title="Get started"
              size="lg"
              onPress={() => (user ? setStep(1) : router.push('/(auth)/login'))}
            />
            {!user ? (
              <Button
                title="Preview Social experience"
                variant="outline"
                onPress={() => router.replace('/(tabs)/explore')}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Choose your experience</Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>
            You can switch or change this anytime.
          </Text>
          <View style={{ gap: spacing.md }}>
            {MODE_CARDS.map((card) => {
              const selected = modePref === card.key;
              return (
                <Card
                  key={card.key}
                  onPress={() => setModePref(card.key)}
                  style={[
                    styles.modeCard,
                    selected && { borderColor: theme.primary, borderWidth: 2 },
                  ]}
                >
                  <View style={[styles.modeIcon, { backgroundColor: card.tint }]}>
                    <Ionicons name={card.icon} size={22} color="#090C0B" />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={[typography.h3, { color: theme.text }]}>{card.title}</Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {card.subtitle}
                    </Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={selected ? theme.primary : theme.textMuted}
                  />
                </Card>
              );
            })}
          </View>
          <View style={styles.navRow}>
            <Button title="Back" variant="outline" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <Button title="Continue" onPress={() => setStep(2)} style={{ flex: 1.5 }} />
          </View>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Profile basics</Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>
            Just the essentials — you can add interests, bio, and city anytime later.
          </Text>
          <Card style={{ alignItems: 'center', gap: spacing.md }}>
            <Avatar uri={avatarUri} name={fullName || 'O'} size={86} />
            <Button
              title={avatarUri ? 'Change photo' : 'Add photo (optional)'}
              variant="secondary"
              size="sm"
              icon="camera-outline"
              onPress={pickPhoto}
            />
          </Card>
          <Input
            label="Your name"
            placeholder="How people will see you"
            value={fullName}
            onChangeText={setFullName}
          />
          {modePref === 'date' || modePref === 'both' ? (
            <Input
              label={modePref === 'date' ? 'Date of birth (YYYY-MM-DD, 18+)' : 'Date of birth (optional, YYYY-MM-DD)'}
              placeholder="2000-05-14"
              value={dob}
              onChangeText={setDob}
            />
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={[typography.captionStrong, { color: theme.error }]}>
              {error}
            </Text>
          ) : null}
          <View style={styles.navRow}>
            <Button title="Back" variant="outline" onPress={() => setStep(1)} style={{ flex: 1 }} />
            <Button
              title="Enter OUTSY"
              loading={saving}
              onPress={handleFinish}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.xxl },
  progressRow: { flexDirection: 'row', gap: 6 },
  progressBar: { height: 4, borderRadius: 2 },
  heroWrap: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg, position: 'relative' },
  orbGlow: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    top: -10,
  },
  brandBadge: {
    width: 68,
    height: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: spacing.lg },
  modeCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  modeIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  navRow: { flexDirection: 'row', gap: 10, marginTop: spacing.xs },
});
