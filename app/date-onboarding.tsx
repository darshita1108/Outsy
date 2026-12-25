import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, EmptyState, Input, Screen } from '../src/components/ui';
import { AgeRangeSlider } from '../src/components/AgeRangeSlider';
import { OUTSY_HERO_IMAGES } from '../src/data/demoData';
import { resolveImageSource } from '../src/lib/imageSource';
import {
  upsertDatePreferences,
  upsertDateProfile,
} from '../src/services/dateService';
import { useAuthStore } from '../src/store/authStore';
import { useModeStore } from '../src/store/modeStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useTheme } from '../src/store/themeStore';
import { isSupabaseConfigured, normalizeError, supabase } from '../src/lib/supabase';
import { fontFamilies, radius, spacing, typography } from '../src/theme/tokens';
import { showAlert } from '../src/lib/alert';

const INTENTIONS = [
  { key: 'long_term', label: 'Long-term relationship' },
  { key: 'meaningful_connection', label: 'Meaningful connection' },
  { key: 'short_term_open', label: 'Short-term, open to long' },
  { key: 'figuring_out', label: 'Still figuring it out' },
  { key: 'casual', label: 'Keep it casual' },
] as const;

const INTERESTED_OPTIONS = ['woman', 'man', 'non_binary', 'everyone'] as const;

export default function DateOnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile, setProfile } = useAuthStore();
  const setModeLocal = useModeStore((s) => s.setActiveModeLocal);
  const saveDateSetup = useOutseeStore((s) => s.saveDateSetup);
  const existing = useOutseeStore((s) => s.datePreferences);

  const age = profile?.birth_year ? new Date().getFullYear() - profile.birth_year : null;

  // Short progressive 3-step Date setup:
  // 0: Intro ("Welcome to Date mode.")
  // 1: Intention & Preferences
  // 2: Bio (optional) & Finish
  const [step, setStep] = useState(0);
  const [intentions, setIntentions] = useState<
    'long_term' | 'short_term_open' | 'figuring_out' | 'casual' | 'meaningful_connection'
  >(existing?.intention ?? 'meaningful_connection');
  const [interestedIn, setInterestedIn] = useState<string[]>(existing?.interestedIn ?? ['everyone']);
  const [minAge, setMinAge] = useState(String(existing?.minAge ?? 21));
  const [maxAge, setMaxAge] = useState(String(existing?.maxAge ?? 34));
  const [maxDist, setMaxDist] = useState(String(existing?.maxDistanceKm ?? 25));
  const [bio, setBio] = useState(existing?.bio ?? '');
  const [saving, setSaving] = useState(false);

  if (age !== null && age < 18) {
    return (
      <Screen scroll maxWidth={500} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="shield-outline"
          title="18+ only"
          message="Date mode is restricted to adults aged 18 or older. Your Social account remains available."
          actionLabel="Back to Social"
          onAction={() => {
            setModeLocal('social');
            router.replace('/(tabs)/explore');
          }}
        />
      </Screen>
    );
  }

  const handleSave = async () => {
    const min = Math.max(18, Number(minAge) || 18);
    const max = Math.max(min, Math.min(100, Number(maxAge) || 34));
    const dist = Math.max(1, Math.min(200, Number(maxDist) || 25));
    setSaving(true);
    try {
      saveDateSetup({
        displayName: profile?.full_name || 'You',
        bio: bio.trim(),
        intention: intentions,
        interestedIn: interestedIn.length ? interestedIn : ['everyone'],
        minAge: min,
        maxAge: max,
        maxDistanceKm: dist,
      });

      if (user && isSupabaseConfigured) {
        await upsertDateProfile(user.id, {
          display_name: profile?.full_name || 'Member',
          bio: bio.trim(),
          intentions,
          photos: profile?.avatar_url ? [profile.avatar_url] : [],
          prompts: [],
          is_active: true,
          is_paused: false,
          is_hidden: false,
        });
        await upsertDatePreferences(user.id, {
          interested_in: interestedIn.length ? interestedIn : ['everyone'],
          min_age: min,
          max_age: max,
          max_distance_km: dist,
        });
        await supabase
          .from('profiles')
          .update({ active_mode: 'date', mode_preference: 'both' })
          .eq('id', user.id);
        if (profile) setProfile({ ...profile, active_mode: 'date', mode_preference: 'both' });
      }

      setModeLocal('date');
      router.replace('/(date)/discover');
    } catch (e) {
      showAlert('Could not activate Date mode', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll maxWidth={500} contentContainerStyle={styles.container}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => (step > 0 ? setStep(step - 1) : router.back())}
          hitSlop={10}
          style={[styles.backBtn, { backgroundColor: theme.surfaceMuted }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <Text style={[styles.wordmark, { color: theme.text }]}>outsy.</Text>
        <View style={{ width: 38 }} />
      </View>

      <View style={styles.progressRow}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.progressBar,
              { backgroundColor: i <= step ? '#D8A9A7' : theme.border, flex: i === step ? 2 : 1 },
            ]}
          />
        ))}
      </View>

      {step === 0 ? (
        <View style={styles.section}>
          <Image
            source={resolveImageSource(OUTSY_HERO_IMAGES.dateMode)}
            style={styles.heroImg}
            resizeMode="cover"
          />
          <View style={styles.iconPill}>
            <Ionicons name="heart" size={16} color="#9E4A4B" />
            <Text style={[typography.micro, { color: '#9E4A4B' }]}>DATE MODE · 18+</Text>
          </View>
          <Text style={[typography.display, { color: theme.text }]}>Welcome to Date mode.</Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>
            Discover experiences and connect with people who are looking for a similar kind of connection. Your Social profile and saved plans stay completely separate.
          </Text>
          <Button title="Continue" size="lg" onPress={() => setStep(1)} />
          <Button
            title="Stay in Social mode"
            variant="ghost"
            onPress={() => {
              setModeLocal('social');
              router.replace('/(tabs)/explore');
            }}
          />
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Your preferences</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            You can edit these anytime from your Profile.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>What are you looking for?</Text>
            <View style={styles.wrap}>
              {INTENTIONS.map((item) => (
                <Chip
                  key={item.key}
                  label={item.label}
                  selected={intentions === item.key}
                  onPress={() => setIntentions(item.key)}
                />
              ))}
            </View>
          </Card>

          <Card style={{ gap: spacing.md }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>Interested in</Text>
            <View style={styles.wrap}>
              {INTERESTED_OPTIONS.map((opt) => (
                <Chip
                  key={opt}
                  label={opt.replace('_', ' ')}
                  selected={interestedIn.includes(opt)}
                  onPress={() =>
                    setInterestedIn((prev) =>
                      opt === 'everyone'
                        ? ['everyone']
                        : prev.includes(opt)
                        ? prev.filter((x) => x !== opt)
                        : [...prev.filter((x) => x !== 'everyone'), opt]
                    )
                  }
                />
              ))}
            </View>
            <AgeRangeSlider
              label="Age range"
              minValue={Math.max(18, Number(minAge) || 21)}
              maxValue={Math.max(20, Math.min(65, Number(maxAge) || 34))}
              onChange={(lo, hi) => {
                setMinAge(String(lo));
                setMaxAge(String(hi));
              }}
            />
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Max distance ({maxDist || '25'} km)
              </Text>
              <View style={styles.wrap}>
                {['5', '10', '25', '50', '100'].map((km) => (
                  <Chip
                    key={km}
                    label={`${km} km`}
                    selected={maxDist === km}
                    onPress={() => setMaxDist(km)}
                  />
                ))}
              </View>
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <Button title="Continue" size="lg" onPress={() => setStep(2)} style={{ flex: 1.5 }} />
          </View>
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Almost ready</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Add a short intro line if you like — totally optional.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <Input
              label="Short intro (optional)"
              placeholder="A favourite Sunday plan, or something you’re excited to try..."
              value={bio}
              onChangeText={setBio}
              multiline
            />
          </Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStep(1)} style={{ flex: 1 }} />
            <Button
              title="Open Date mode"
              size="lg"
              loading={saving}
              onPress={handleSave}
              style={{ flex: 1.6 }}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.xxl },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  wordmark: { fontFamily: fontFamilies.serifBold, fontSize: 28, letterSpacing: -0.8 },
  progressRow: { flexDirection: 'row', gap: 6, alignSelf: 'center', width: 160 },
  progressBar: { height: 4, borderRadius: 2 },
  section: { gap: spacing.md },
  heroImg: { width: '100%', height: 210, borderRadius: radius.xl },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#EEDBD7',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
