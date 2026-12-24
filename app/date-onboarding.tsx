import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, EmptyState, Input, Screen } from '../src/components/ui';
import {
  uploadDatePhoto,
  upsertDatePreferences,
  upsertDateProfile,
} from '../src/services/dateService';
import { useAuthStore } from '../src/store/authStore';
import { useTheme } from '../src/store/themeStore';
import { normalizeError, supabase } from '../src/lib/supabase';
import { radius, spacing, typography } from '../src/theme/tokens';
import { showAlert } from '../src/lib/alert';

const INTENTIONS = [
  { key: 'long_term', label: 'Long-term relationship' },
  { key: 'meaningful_connection', label: 'Meaningful connection' },
  { key: 'short_term_open', label: 'Short-term, open to long' },
  { key: 'figuring_out', label: 'Still figuring it out' },
  { key: 'casual', label: 'Keep it casual' },
] as const;

const INTERESTED_OPTIONS = ['woman', 'man', 'non_binary', 'everyone'] as const;

const PROMPT_OPTIONS = [
  'My ideal Sunday looks like...',
  'A movie I can watch anytime is...',
  'I get overly competitive about...',
  'The best coffee spot in the city is...',
];

export default function DateOnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile, setProfile } = useAuthStore();

  const age = profile?.birth_year ? new Date().getFullYear() - profile.birth_year : null;

  const [displayName, setDisplayName] = useState(profile?.full_name ?? '');
  const [bio, setBio] = useState('');
  const [intentions, setIntentions] = useState<'long_term' | 'short_term_open' | 'figuring_out' | 'casual' | 'meaningful_connection'>('meaningful_connection');
  const [photoUri, setPhotoUri] = useState<string | null>(profile?.avatar_url ?? null);
  const [promptQ, setPromptQ] = useState(PROMPT_OPTIONS[0]);
  const [promptA, setPromptA] = useState('');
  const [interestedIn, setInterestedIn] = useState<string[]>(['everyone']);
  const [minAge, setMinAge] = useState('18');
  const [maxAge, setMaxAge] = useState('35');
  const [maxDist, setMaxDist] = useState('25');
  const [saving, setSaving] = useState(false);

  if (!user) {
    return (
      <Screen scroll maxWidth={500} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="heart-outline"
          title="Sign in for Date mode"
          message="Create an account to set up your separate 18+ Date profile."
          actionLabel="Sign in"
          onAction={() => router.replace('/(auth)/login')}
        />
      </Screen>
    );
  }

  if (age !== null && age < 18) {
    return (
      <Screen scroll maxWidth={500} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="shield-outline"
          title="18+ only"
          message="Date mode is strictly restricted to adults aged 18 or older. Your Social account remains available."
          actionLabel="Back to Social"
          onAction={() => router.replace('/(tabs)/explore')}
        />
      </Screen>
    );
  }

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.78,
    });
    if (!res.canceled && res.assets[0]) setPhotoUri(res.assets[0].uri);
  };

  const handleSave = async () => {
    if (displayName.trim().length < 2) {
      showAlert('Name required', 'Enter the name you want shown on Date mode.');
      return;
    }
    const min = Math.max(18, Number(minAge) || 18);
    const max = Math.max(min, Math.min(100, Number(maxAge) || 35));
    setSaving(true);
    try {
      let photos: string[] = [];
      if (photoUri) {
        const url = photoUri.startsWith('http')
          ? photoUri
          : await uploadDatePhoto(user.id, photoUri);
        photos = [url];
      }

      await upsertDateProfile(user.id, {
        display_name: displayName.trim(),
        bio: bio.trim(),
        intentions,
        photos,
        prompts: promptA.trim() ? [{ question: promptQ, answer: promptA.trim() }] : [],
        is_active: true,
        is_paused: false,
        is_hidden: false,
      });

      await upsertDatePreferences(user.id, {
        interested_in: interestedIn.length ? interestedIn : ['everyone'],
        min_age: min,
        max_age: max,
        max_distance_km: Math.max(1, Math.min(200, Number(maxDist) || 25)),
      });

      await supabase
        .from('profiles')
        .update({ active_mode: 'date', mode_preference: 'both' })
        .eq('id', user.id);

      if (profile) setProfile({ ...profile, active_mode: 'date', mode_preference: 'both' });
      router.replace('/(date)/discover');
    } catch (e) {
      showAlert('Could not activate Date mode', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll maxWidth={540} contentContainerStyle={styles.container}>
      <View style={{ gap: 4 }}>
        <Text style={[typography.hero, { color: theme.text }]}>Set up Date mode</Text>
        <Text style={[typography.body, { color: theme.textSecondary }]}>
          Separate from your Social feed. You can pause or hide Date anytime without affecting Social.
        </Text>
      </View>

      <Pressable onPress={pickPhoto} style={styles.photoWrap}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={styles.photo} />
        ) : (
          <View style={[styles.photoPlaceholder, { backgroundColor: theme.bubblegum }]}>
            <Ionicons name="camera-outline" size={28} color="#17132C" />
            <Text style={[typography.captionStrong, { color: '#17132C' }]}>Add Date photo</Text>
          </View>
        )}
      </Pressable>

      <Card style={{ gap: spacing.md }}>
        <Input label="Display name" value={displayName} onChangeText={setDisplayName} />
        <Input label="Short bio" placeholder="A couple lines about you..." value={bio} onChangeText={setBio} multiline />
        <Text style={[typography.captionStrong, { color: theme.text }]}>Dating intention</Text>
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
        <Text style={[typography.h3, { color: theme.text }]}>Profile prompt (optional)</Text>
        <View style={styles.wrap}>
          {PROMPT_OPTIONS.map((q) => (
            <Chip key={q} label={q} selected={promptQ === q} onPress={() => setPromptQ(q)} />
          ))}
        </View>
        <Input placeholder="Write your answer..." value={promptA} onChangeText={setPromptA} multiline />
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h3, { color: theme.text }]}>Discovery preferences</Text>
        <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>Interested in</Text>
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
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Input label="Min age (18+)" keyboardType="number-pad" value={minAge} onChangeText={setMinAge} />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Max age" keyboardType="number-pad" value={maxAge} onChangeText={setMaxAge} />
          </View>
          <View style={{ flex: 1 }}>
            <Input label="Max km" keyboardType="number-pad" value={maxDist} onChangeText={setMaxDist} />
          </View>
        </View>
      </Card>

      <Button title="Start discovering in Date" size="lg" loading={saving} onPress={handleSave} />
      <Button title="Stay in Social mode" variant="ghost" onPress={() => router.replace('/(tabs)/explore')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg },
  photoWrap: { alignSelf: 'center' },
  photo: { width: 150, height: 190, borderRadius: radius.lg },
  photoPlaceholder: {
    width: 150,
    height: 190,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
