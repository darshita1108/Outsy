import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../src/lib/alert';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Avatar, Button, Chip, EmptyState, Input, Screen, SegmentedControl } from '../../src/components/ui';
import { CityPicker } from '../../src/components/LocationPicker';
import {
  fetchActivityCategories,
  fetchProfileDetail,
  updateProfileDetails,
  uploadAvatarImage,
} from '../../src/services/profileService';
import { parseAmountToMinor } from '../../src/lib/expenseEngine';
import { profileEditSchema } from '../../src/lib/validation';
import { normalizeError } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import { spacing, typography } from '../../src/theme/tokens';
import type { GroupSizePref } from '../../src/types/database';

type Errors = Partial<Record<'full_name' | 'city' | 'bio' | 'interests' | 'favorite_category_ids' | 'budget_min_minor' | 'budget_max_minor', string>>;

function parseOptionalAmount(v: string): { value: number | null; error: string | null } {
  if (!v.trim()) return { value: null, error: null };
  try {
    return { value: parseAmountToMinor(v), error: null };
  } catch {
    return { value: null, error: 'Enter a valid amount, e.g. 500.' };
  }
}

export default function EditProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { user, setProfile } = useAuthStore();

  const detailQuery = useQuery({
    queryKey: ['profile-detail', user?.id],
    queryFn: () => fetchProfileDetail(user!.id),
    enabled: Boolean(user),
  });
  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: fetchActivityCategories });

  const [loaded, setLoaded] = useState(false);
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [cityCoords, setCityCoords] = useState<{ latitude: number; longitude: number } | null | undefined>(undefined);
  const [bio, setBio] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [groupSize, setGroupSize] = useState<GroupSizePref>('both');
  const [interestsText, setInterestsText] = useState('');
  const [favCats, setFavCats] = useState<string[]>([]);
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = detailQuery.data;
    if (!d || loaded) return;
    const p = d.profile;
    setFullName(p.full_name ?? '');
    setCity(p.city ?? '');
    setBio(p.bio ?? '');
    setAvatarUri(p.avatar_url);
    setGroupSize(p.preferred_group_size);
    setInterestsText((d.interests ?? []).join(', '));
    setFavCats(d.favoriteCategoryIds ?? []);
    setBudgetMin(p.budget_min_minor != null ? String(p.budget_min_minor / 100) : '');
    setBudgetMax(p.budget_max_minor != null ? String(p.budget_max_minor / 100) : '');
    setLoaded(true);
  }, [detailQuery.data, loaded]);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (!res.canceled && res.assets[0]) setAvatarUri(res.assets[0].uri);
  };

  const handleSave = async () => {
    if (!user || !loaded) return;
    const min = parseOptionalAmount(budgetMin);
    const max = parseOptionalAmount(budgetMax);
    const interests = Array.from(new Set(interestsText.split(',').map((s) => s.trim()).filter(Boolean)));
    const parsed = profileEditSchema.safeParse({
      full_name: fullName,
      city,
      bio,
      interests,
      favorite_category_ids: favCats,
      budget_min_minor: min.value,
      budget_max_minor: max.value,
    });
    const next: Errors = {};
    if (min.error) next.budget_min_minor = min.error;
    if (max.error) next.budget_max_minor = max.error;
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors;
        if (key && !next[key]) next[key] = issue.message;
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || !parsed.success) return;

    setSaving(true);
    try {
      let avatarUrl: string | null | undefined;
      if (avatarUri && !avatarUri.startsWith('http')) {
        avatarUrl = await uploadAvatarImage(user.id, avatarUri);
      }
      const updated = await updateProfileDetails(user.id, {
        ...parsed.data,
        preferred_group_size: groupSize,
        avatar_url: avatarUrl,
        ...(cityCoords !== undefined
          ? { approx_lat: cityCoords?.latitude ?? null, approx_lng: cityCoords?.longitude ?? null }
          : {}),
      });
      setProfile(updated);
      queryClient.invalidateQueries({ queryKey: ['profile-detail', user.id] });
      router.back();
    } catch (e) {
      Alert.alert('Couldn’t save profile', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  if (detailQuery.isError) {
    return (
      <Screen scroll>
        <EmptyState
          icon="alert-circle-outline"
          title="Couldn’t load your profile"
          message={normalizeError(detailQuery.error)}
          actionLabel="Try again"
          onAction={() => detailQuery.refetch()}
        />
      </Screen>
    );
  }

  const label = (t: string) => <Text style={[typography.captionStrong, { color: theme.text }]}>{t}</Text>;
  const err = (t?: string) => (t ? <Text style={[typography.caption, { color: theme.error }]}>{t}</Text> : null);

  return (
    <Screen scroll maxWidth={640} contentContainerStyle={styles.container}>
      <Pressable onPress={pickPhoto} style={{ alignItems: 'center', gap: 6 }} accessibilityRole="button" accessibilityLabel="Change photo">
        <Avatar uri={avatarUri} name={fullName} size={84} />
        <Text style={[typography.captionStrong, { color: theme.text, textDecorationLine: 'underline' }]}>Change photo</Text>
      </Pressable>
      <Input label="Full name" value={fullName} onChangeText={setFullName} error={errors.full_name} maxLength={80} />
      <CityPicker
        value={city}
        onChange={(c, coords) => {
          setCity(c);
          setCityCoords(coords ?? null);
        }}
        error={errors.city}
      />
      <Input label="Bio" value={bio} onChangeText={setBio} multiline error={errors.bio} maxLength={500} hint={`${bio.length}/500`} />
      <Input
        label="Interests (comma-separated)"
        value={interestsText}
        onChangeText={setInterestsText}
        placeholder="Coffee, Trekking, Indie films"
        error={errors.interests}
      />
      {label('Preferred group size')}
      <SegmentedControl<GroupSizePref>
        options={[
          { key: 'individual', label: '1:1' },
          { key: 'small_group', label: 'Small group' },
          { key: 'both', label: 'Either' },
        ]}
        value={groupSize}
        onChange={setGroupSize}
      />
      {label('Favourite activities')}
      <View style={styles.wrap}>
        {(categoriesQuery.data ?? []).map((cat) => (
          <Chip
            key={cat.id}
            label={cat.name}
            selected={favCats.includes(cat.id)}
            onPress={() => setFavCats((prev) => (prev.includes(cat.id) ? prev.filter((i) => i !== cat.id) : [...prev, cat.id]))}
          />
        ))}
      </View>
      {err(errors.favorite_category_ids)}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Input
            label="Min budget (₹)"
            keyboardType="decimal-pad"
            value={budgetMin}
            onChangeText={(v) => setBudgetMin(v.replace(/[^0-9.]/g, ''))}
            error={errors.budget_min_minor}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Input
            label="Max budget (₹)"
            keyboardType="decimal-pad"
            value={budgetMax}
            onChangeText={(v) => setBudgetMax(v.replace(/[^0-9.]/g, ''))}
            error={errors.budget_max_minor}
          />
        </View>
      </View>
      <Button title="Save profile" onPress={handleSave} loading={saving} disabled={!loaded} size="lg" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
