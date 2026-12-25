import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, Button, Card, Chip, Input, Screen } from '../../src/components/ui';
import { DatePicker } from '../../src/components/DateTimeField';
import { CityPicker } from '../../src/components/LocationPicker';
import {
  CURATED_INTERESTS,
  LOOKING_FOR_OPTIONS,
  PROFILE_PROMPT_CATEGORIES,
  PROFILE_PROMPTS,
} from '../../src/data/profileCatalog';
import { calculateAgeFromDob, type ProfileSectionKey } from '../../src/lib/profileCompletion';
import { FRONT_FACE_CHECKLIST, validateProfilePhotoQuality } from '../../src/lib/photoCheck';
import { resolveImageSource } from '../../src/lib/imageSource';
import { updateProfileDetails } from '../../src/services/profileService';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { Alert } from '../../src/lib/alert';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

type SectionView = 'hub' | ProfileSectionKey;

export default function EditProfileScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ section?: string }>();
  const { user, profile, setProfile } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const outsee = useOutseeStore();
  const rp = outsee.richProfile;

  const [view, setView] = useState<SectionView>('hub');
  const [savedToast, setSavedToast] = useState<string | null>(null);

  useEffect(() => {
    const s = params.section as SectionView | undefined;
    if (s && ['photos', 'basic', 'bio', 'prompts', 'interests', 'looking_for', 'lifestyle', 'privacy'].includes(s)) {
      setView(s);
    }
  }, [params.section]);

  const flashSaved = (msg = 'Saved') => {
    setSavedToast(msg);
    setTimeout(() => setSavedToast((c) => (c === msg ? null : c)), 2000);
  };

  // Local drafts for editors
  const [displayName, setDisplayName] = useState(outsee.fullName || profile?.full_name || '');
  const [dob, setDob] = useState(rp.dateOfBirth);
  const [gender, setGender] = useState(rp.gender);
  const [city, setCity] = useState(outsee.city || profile?.city || 'Pune');
  const [locality, setLocality] = useState(rp.locality);
  const [hometown, setHometown] = useState(rp.hometown);
  const [occupation, setOccupation] = useState(rp.occupation);
  const [industry, setIndustry] = useState(rp.industry);
  const [education, setEducation] = useState(rp.education);
  const [languages, setLanguages] = useState(rp.languages);
  const [bioDraft, setBioDraft] = useState(rp.bio || profile?.bio || '');

  // Prompts editor
  const [promptCat, setPromptCat] = useState<string>('All');
  const [selectedPromptQ, setSelectedPromptQ] = useState('');
  const [selectedPromptCat, setSelectedPromptCat] = useState('About Me');
  const [promptAnswer, setPromptAnswer] = useState('');

  // Interests editor
  const [interestSearch, setInterestSearch] = useState('');
  const [customInterestInput, setCustomInterestInput] = useState('');
  const allInterests = useMemo(
    () => Array.from(new Set([...outsee.interests, ...outsee.customInterests])),
    [outsee.interests, outsee.customInterests]
  );

  // Lifestyle draft
  const [favMusic, setFavMusic] = useState(rp.lifestyle.favouriteMusic);
  const [favMovies, setFavMovies] = useState(rp.lifestyle.favouriteMovies);
  const [favCuisines, setFavCuisines] = useState(rp.lifestyle.favouriteCuisines);
  const [travelStyle, setTravelStyle] = useState(rp.lifestyle.travelStyle);
  const [weekendVibe, setWeekendVibe] = useState(rp.lifestyle.weekendVibe);

  const handleAddPhoto = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        const asset = res.assets[0];
        const check = validateProfilePhotoQuality({
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
          fileSize: asset.fileSize,
          mimeType: asset.mimeType,
        });
        if (!check.ok) {
          Alert.alert('Choose a clearer photo', check.errors.join('\n'));
          return;
        }
        outsee.addProfilePhoto(asset.uri);
        flashSaved(
          check.warnings.length > 0
            ? 'Photo added · Tip: keep your face centered'
            : 'Photo added · Framing checked'
        );
      }
    } catch {
      Alert.alert('Photo picker', 'Could not open your photo library.');
    }
  };

  const handleSaveBasic = async () => {
    if (!displayName.trim()) {
      Alert.alert('Name required', 'Please enter your display name.');
      return;
    }
    if (dob) {
      const age = calculateAgeFromDob(dob);
      if (age == null || age < 18) {
        Alert.alert('Age requirement', 'You must be at least 18 years old to use OUTSY.');
        return;
      }
    }
    outsee.updateProfileLocal({ fullName: displayName.trim(), city });
    outsee.updateRichProfile({
      dateOfBirth: dob,
      gender,
      locality: locality.trim(),
      hometown: hometown.trim(),
      occupation: occupation.trim(),
      industry: industry.trim(),
      education: education.trim(),
      languages: languages.trim(),
    });
    if (user && profile && isSupabaseConfigured && !demoEnabled) {
      await updateProfileDetails(user.id, {
        full_name: displayName.trim(),
        city,
        bio: bioDraft.trim(),
        preferred_group_size: profile.preferred_group_size,
        budget_min_minor: profile.budget_min_minor,
        budget_max_minor: profile.budget_max_minor,
        interests: allInterests,
        favorite_category_ids: [],
      })
        .then((u) => {
          setProfile(u);
          queryClient.invalidateQueries({ queryKey: ['profile-detail', user.id] });
        })
        .catch(() => {});
    }
    flashSaved('Basic info saved');
    setView('hub');
  };

  const handleSaveBio = async () => {
    outsee.updateRichProfile({ bio: bioDraft.trim() });
    if (user && profile && isSupabaseConfigured && !demoEnabled) {
      await updateProfileDetails(user.id, {
        full_name: displayName.trim() || profile.full_name,
        city,
        bio: bioDraft.trim(),
        preferred_group_size: profile.preferred_group_size,
        budget_min_minor: profile.budget_min_minor,
        budget_max_minor: profile.budget_max_minor,
        interests: allInterests,
        favorite_category_ids: [],
      })
        .then((u) => setProfile(u))
        .catch(() => {});
    }
    flashSaved('Bio saved');
    setView('hub');
  };

  const handleSaveLifestyle = () => {
    outsee.updateRichProfile({
      lifestyle: {
        favouriteMusic: favMusic.trim(),
        favouriteMovies: favMovies.trim(),
        favouriteCuisines: favCuisines.trim(),
        travelStyle: travelStyle.trim(),
        weekendVibe: weekendVibe.trim(),
      },
    });
    flashSaved('Lifestyle saved');
    setView('hub');
  };

  const toggleInterest = (label: string) => {
    const exists = allInterests.includes(label);
    if (CURATED_INTERESTS.includes(label as (typeof CURATED_INTERESTS)[number])) {
      const next = exists
        ? outsee.interests.filter((x) => x !== label)
        : [...outsee.interests, label];
      outsee.updateProfileLocal({ interests: next });
    } else {
      const next = exists
        ? outsee.customInterests.filter((x) => x !== label)
        : [...outsee.customInterests, label];
      outsee.updateProfileLocal({ customInterests: next });
    }
  };

  const addCustomInterest = () => {
    const val = customInterestInput.trim();
    if (!val) return;
    if (!allInterests.some((x) => x.toLowerCase() === val.toLowerCase())) {
      outsee.updateProfileLocal({ customInterests: [...outsee.customInterests, val] });
    }
    setCustomInterestInput('');
    flashSaved('Interest added');
  };

  const sectionRows: Array<{
    key: SectionView;
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    subtitle: string;
    action?: () => void;
  }> = [
    {
      key: 'photos',
      icon: 'images-outline',
      title: 'Photos & Media',
      subtitle: `${rp.photos.length} photo${rp.photos.length === 1 ? '' : 's'} · reorder & set primary`,
    },
    {
      key: 'basic',
      icon: 'person-outline',
      title: 'Basic Information',
      subtitle: `${displayName || 'Name'}${dob ? ` · Age ${calculateAgeFromDob(dob) ?? '—'}` : ''} · ${city}`,
    },
    {
      key: 'bio',
      icon: 'document-text-outline',
      title: 'About Me',
      subtitle: bioDraft ? `${bioDraft.slice(0, 42)}${bioDraft.length > 42 ? '…' : ''}` : 'Write a short intro',
    },
    {
      key: 'prompts',
      icon: 'chatbubble-ellipses-outline',
      title: 'Get to Know Me Prompts',
      subtitle: `${rp.prompts.length} / 4 answered`,
    },
    {
      key: 'interests',
      icon: 'sparkles-outline',
      title: 'Interests',
      subtitle: `${allInterests.length} selected`,
    },
    {
      key: 'looking_for',
      icon: 'compass-outline',
      title: "What I'm Here For",
      subtitle: `${rp.lookingFor.length} selected`,
    },
    {
      key: 'lifestyle',
      icon: 'cafe-outline',
      title: 'Lifestyle Details',
      subtitle: 'Music, movies, cuisines & travel vibe',
    },
    {
      key: 'hub',
      icon: 'heart-outline',
      title: 'Date Profile',
      subtitle: outsee.dateOnboardingCompleted ? 'Edit Date mode preferences' : 'Set up Date mode',
      action: () => router.push('/date-onboarding?step=6' as never),
    },
    {
      key: 'privacy',
      icon: 'lock-closed-outline',
      title: 'Privacy & Visibility',
      subtitle: 'Choose what appears publicly',
    },
  ];

  const handleHeaderBack = () => {
    if (view !== 'hub') setView('hub');
    else router.back();
  };

  return (
    <Screen scroll maxWidth={700} contentContainerStyle={styles.container}>
      <View style={styles.topHeader}>
        <Pressable
          onPress={handleHeaderBack}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.display, { color: theme.text }]}>
            {view === 'hub'
              ? 'Edit Profile'
              : sectionRows.find((r) => r.key === view)?.title || 'Edit'}
          </Text>
        </View>
        <Button
          title="Preview"
          size="sm"
          variant="outline"
          icon="eye-outline"
          onPress={() => router.push('/profile/preview' as never)}
        />
      </View>

      {savedToast ? (
        <View style={[styles.savedPill, { backgroundColor: theme.sage }]}>
          <Ionicons name="checkmark-circle" size={15} color={theme.success} />
          <Text style={[typography.captionStrong, { color: theme.text }]}>{savedToast}</Text>
        </View>
      ) : null}

      {/* ── HUB: 9 Clean Independent Section Rows ────────────────────────────── */}
      {view === 'hub' ? (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {sectionRows.map((row, idx) => (
            <Pressable
              key={row.title}
              onPress={() => (row.action ? row.action() : setView(row.key))}
              style={({ pressed }) => [
                styles.hubRow,
                idx < sectionRows.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                { opacity: pressed ? 0.8 : 1 },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <View style={[styles.hubIcon, { backgroundColor: theme.surfaceMuted }]}>
                <Ionicons name={row.icon} size={19} color={theme.text} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]}>{row.title}</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]} numberOfLines={1}>
                  {row.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {/* ── PHOTOS & MEDIA EDITOR ────────────────────────────────────────────── */}
      {view === 'photos' ? (
        <View style={{ gap: spacing.md }}>
          <Card style={{ gap: 6, backgroundColor: theme.sage }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="scan-outline" size={16} color={theme.success} />
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Front-face photo guidelines
              </Text>
            </View>
            {FRONT_FACE_CHECKLIST.map((tip) => (
              <Text key={tip} style={[typography.micro, { color: theme.textSecondary }]}>
                {`• ${tip}`}
              </Text>
            ))}
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              Automated biometric face verification connects once backend verification is enabled.
            </Text>
          </Card>
          <Button
            title="Add photo from gallery"
            icon="add-circle-outline"
            size="lg"
            onPress={handleAddPhoto}
          />
          {rp.photos.length === 0 ? (
            <Card style={{ alignItems: 'center', gap: 6, padding: spacing.xl }}>
              <Ionicons name="images-outline" size={32} color={theme.textMuted} />
              <Text style={[typography.bodyStrong, { color: theme.text }]}>No photos added yet</Text>
              <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                Add up to 6 photos. Your first photo is your primary profile picture.
              </Text>
            </Card>
          ) : (
            <View style={{ gap: spacing.md }}>
              {rp.photos.map((photo, idx) => (
                <Card key={photo.id} style={styles.photoEditCard}>
                  <Image
                    source={resolveImageSource(photo.uri)}
                    style={styles.photoEditThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1, gap: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {idx === 0 ? <Badge label="Primary Photo" tone="success" /> : <Badge label={`Photo ${idx + 1}`} tone="neutral" />}
                    </View>
                    <TextInput
                      value={photo.caption ?? ''}
                      onChangeText={(txt) => outsee.updateProfilePhotoCaption(photo.id, txt)}
                      placeholder="Add optional caption..."
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.captionInput,
                        { color: theme.text, backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                      ]}
                    />
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {idx > 0 ? (
                        <Button
                          title="Set Primary"
                          size="sm"
                          variant="secondary"
                          onPress={() => outsee.setPrimaryProfilePhoto(photo.id)}
                        />
                      ) : null}
                      {idx > 0 ? (
                        <Button
                          title="↑"
                          size="sm"
                          variant="outline"
                          onPress={() => outsee.moveProfilePhoto(photo.id, 'left')}
                        />
                      ) : null}
                      {idx < rp.photos.length - 1 ? (
                        <Button
                          title="↓"
                          size="sm"
                          variant="outline"
                          onPress={() => outsee.moveProfilePhoto(photo.id, 'right')}
                        />
                      ) : null}
                      <Button
                        title="Remove"
                        size="sm"
                        variant="danger"
                        onPress={() =>
                          Alert.alert('Remove photo?', 'This photo will be removed from your profile.', [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Remove', style: 'destructive', onPress: () => outsee.removeProfilePhoto(photo.id) },
                          ])
                        }
                      />
                    </View>
                  </View>
                </Card>
              ))}
            </View>
          )}
          <Button title="Done" size="lg" onPress={() => setView('hub')} />
        </View>
      ) : null}

      {/* ── BASIC INFORMATION EDITOR ─────────────────────────────────────────── */}
      {view === 'basic' ? (
        <Card style={{ gap: spacing.md }}>
          <Input label="Display name *" value={displayName} onChangeText={setDisplayName} maxLength={60} />
          <DatePicker
            label="Date of birth (age calculated automatically)"
            value={dob}
            onChange={setDob}
            maximumDate={new Date(new Date().getFullYear() - 18, new Date().getMonth(), new Date().getDate())}
            hint="Your date of birth is never shown publicly."
          />
          <View style={{ gap: 6 }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>Gender</Text>
            <View style={styles.wrap}>
              {['Woman', 'Man', 'Non-binary', 'Prefer not to say'].map((g) => (
                <Chip key={g} label={g} selected={gender === g} onPress={() => setGender(g)} />
              ))}
            </View>
          </View>
          <CityPicker label="City" value={city} onChange={(c) => setCity(c)} />
          <Input label="Locality / area" value={locality} onChangeText={setLocality} placeholder="e.g. Koregaon Park" />
          <Input label="Hometown" value={hometown} onChangeText={setHometown} placeholder="e.g. Jaipur" />
          <Input label="Occupation" value={occupation} onChangeText={setOccupation} placeholder="e.g. Product Designer" />
          <Input label="Industry" value={industry} onChangeText={setIndustry} placeholder="e.g. Tech, Hospitality, Arts" />
          <Input label="Education" value={education} onChangeText={setEducation} placeholder="e.g. College or degree" />
          <Input label="Languages spoken" value={languages} onChangeText={setLanguages} placeholder="e.g. English, Hindi, Marathi" />
          <Button title="Save Basic Information" size="lg" onPress={handleSaveBasic} />
        </Card>
      ) : null}

      {/* ── ABOUT ME EDITOR ──────────────────────────────────────────────────── */}
      {view === 'bio' ? (
        <Card style={{ gap: spacing.md }}>
          <Input
            label="About Me"
            placeholder="Tell people a little about yourself..."
            value={bioDraft}
            onChangeText={setBioDraft}
            multiline
            maxLength={500}
            hint={`${bioDraft.length}/500`}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Clear" variant="outline" onPress={() => setBioDraft('')} style={{ flex: 1 }} />
            <Button title="Save Bio" onPress={handleSaveBio} style={{ flex: 1.6 }} />
          </View>
        </Card>
      ) : null}

      {/* ── PROMPTS EDITOR ───────────────────────────────────────────────────── */}
      {view === 'prompts' ? (
        <View style={{ gap: spacing.md }}>
          {rp.prompts.map((pr) => (
            <Card key={pr.id} style={{ gap: 6, backgroundColor: theme.surfaceMuted }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.micro, { color: theme.coral }]}>{pr.question}</Text>
                <Pressable onPress={() => outsee.deleteProfilePrompt(pr.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={theme.error} />
                </Pressable>
              </View>
              <Text style={[styles.promptAnswer, { color: theme.text }]}>{pr.answer}</Text>
            </Card>
          ))}

          {rp.prompts.length < 4 ? (
            <Card style={{ gap: spacing.md }}>
              <Text style={[typography.h3, { color: theme.text }]}>Add a prompt ({rp.prompts.length}/4)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {PROFILE_PROMPT_CATEGORIES.map((c) => (
                  <Chip key={c} label={c} selected={promptCat === c} onPress={() => setPromptCat(c)} />
                ))}
              </ScrollView>
              <View style={{ gap: 6 }}>
                {PROFILE_PROMPTS.filter((p) => promptCat === 'All' || p.category === promptCat).map((p) => (
                  <Pressable
                    key={p.question}
                    onPress={() => {
                      setSelectedPromptQ(p.question);
                      setSelectedPromptCat(p.category);
                    }}
                    style={[
                      styles.promptOption,
                      {
                        borderColor: selectedPromptQ === p.question ? theme.primary : theme.border,
                        backgroundColor: selectedPromptQ === p.question ? theme.surfaceMuted : theme.surface,
                      },
                    ]}
                  >
                    <Text style={[typography.bodyMedium, { color: theme.text }]}>{p.question}</Text>
                  </Pressable>
                ))}
              </View>
              {selectedPromptQ ? (
                <>
                  <Input
                    label={selectedPromptQ}
                    placeholder="Write your answer..."
                    value={promptAnswer}
                    onChangeText={setPromptAnswer}
                    multiline
                    maxLength={220}
                  />
                  <Button
                    title="Save Prompt"
                    disabled={!promptAnswer.trim()}
                    onPress={() => {
                      outsee.upsertProfilePrompt({
                        category: selectedPromptCat,
                        question: selectedPromptQ,
                        answer: promptAnswer,
                      });
                      setSelectedPromptQ('');
                      setPromptAnswer('');
                      flashSaved('Prompt saved');
                    }}
                  />
                </>
              ) : null}
            </Card>
          ) : null}
          <Button title="Done" variant="outline" onPress={() => setView('hub')} />
        </View>
      ) : null}

      {/* ── INTERESTS EDITOR ─────────────────────────────────────────────────── */}
      {view === 'interests' ? (
        <Card style={{ gap: spacing.md }}>
          <Input
            label="Search interests"
            leftIcon="search-outline"
            placeholder="Filter interests..."
            value={interestSearch}
            onChangeText={setInterestSearch}
          />
          <View style={styles.wrap}>
            {CURATED_INTERESTS.filter((x) =>
              x.toLowerCase().includes(interestSearch.trim().toLowerCase())
            ).map((tag) => {
              const selected = allInterests.includes(tag);
              return (
                <Chip
                  key={tag}
                  label={tag}
                  selected={selected}
                  onPress={() => toggleInterest(tag)}
                />
              );
            })}
          </View>

          {allInterests.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                TAP STAR TO MARK FAVOURITES (UP TO 5)
              </Text>
              <View style={styles.wrap}>
                {allInterests.map((tag) => {
                  const isFav = rp.favouriteInterests.includes(tag);
                  return (
                    <Pressable
                      key={`fav-${tag}`}
                      onPress={() => outsee.toggleFavouriteInterest(tag)}
                      style={[
                        styles.favPill,
                        {
                          backgroundColor: isFav ? theme.sage : theme.surfaceMuted,
                          borderColor: isFav ? '#2E6A47' : theme.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={isFav ? 'star' : 'star-outline'}
                        size={13}
                        color={isFav ? '#2E6A47' : theme.textMuted}
                      />
                      <Text style={[typography.micro, { color: theme.text }]}>{tag}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Input
                label="+ Add custom interest"
                placeholder="e.g. Pottery, Vinyl, Chess"
                value={customInterestInput}
                onChangeText={setCustomInterestInput}
              />
            </View>
            <Button title="Add" size="sm" onPress={addCustomInterest} />
          </View>
          <Button title="Done" size="lg" onPress={() => setView('hub')} />
        </Card>
      ) : null}

      {/* ── LOOKING FOR EDITOR ───────────────────────────────────────────────── */}
      {view === 'looking_for' ? (
        <Card style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Choose what kind of social experiences you&apos;re looking for on OUTSY.
          </Text>
          <View style={styles.wrap}>
            {LOOKING_FOR_OPTIONS.map((opt) => {
              const active = rp.lookingFor.includes(opt);
              return (
                <Chip
                  key={opt}
                  label={opt}
                  selected={active}
                  onPress={() => {
                    const next = active
                      ? rp.lookingFor.filter((x) => x !== opt)
                      : [...rp.lookingFor, opt];
                    outsee.updateRichProfile({ lookingFor: next });
                  }}
                />
              );
            })}
          </View>
          <Button title="Done" size="lg" onPress={() => setView('hub')} />
        </Card>
      ) : null}

      {/* ── LIFESTYLE DETAILS EDITOR ─────────────────────────────────────────── */}
      {view === 'lifestyle' ? (
        <Card style={{ gap: spacing.md }}>
          <Input label="Favourite music" value={favMusic} onChangeText={setFavMusic} placeholder="e.g. Indie, Bollywood acoustic, Jazz" />
          <Input label="Favourite movies" value={favMovies} onChangeText={setFavMovies} placeholder="e.g. Sci-fi, indie dramas, Studio Ghibli" />
          <Input label="Favourite cuisines" value={favCuisines} onChangeText={setFavCuisines} placeholder="e.g. South Indian, Italian, Pan-Asian" />
          <Input label="Travel preferences" value={travelStyle} onChangeText={setTravelStyle} placeholder="e.g. Slow weekend trips, mountains" />
          <Input label="Weekend personality" value={weekendVibe} onChangeText={setWeekendVibe} placeholder="e.g. Morning coffee & evening rooftop dinner" />
          <Button title="Save Lifestyle Details" size="lg" onPress={handleSaveLifestyle} />
        </Card>
      ) : null}

      {/* ── PRIVACY & VISIBILITY QUICK EDITOR ────────────────────────────────── */}
      {view === 'privacy' ? (
        <Card style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Changes immediately reflect in your Profile Preview and public view.
          </Text>
          <VisToggle
            label="Show my age"
            desc="Display calculated age next to your name."
            value={outsee.profileVisibility.showAge}
            onChange={(v) => outsee.updateProfileVisibility({ showAge: v })}
          />
          <VisToggle
            label="Show my location"
            desc="Display city / locality on your public profile."
            value={outsee.profileVisibility.showLocation}
            onChange={(v) => outsee.updateProfileVisibility({ showLocation: v })}
          />
          <VisToggle
            label="Show my interests"
            desc="Allow others to see your Things I'm Into section."
            value={outsee.profileVisibility.showInterests}
            onChange={(v) => outsee.updateProfileVisibility({ showInterests: v })}
          />
          <VisToggle
            label="Show OUTSY activity"
            desc="Display counts of plans hosted and joined."
            value={outsee.profileVisibility.showActivity}
            onChange={(v) => outsee.updateProfileVisibility({ showActivity: v })}
          />
          <VisToggle
            label="Show lifestyle details"
            desc="Display occupation, hometown, music & travel prefs."
            value={outsee.profileVisibility.showLifestyle}
            onChange={(v) => outsee.updateProfileVisibility({ showLifestyle: v })}
          />
          <Button title="Done" size="lg" onPress={() => setView('hub')} />
        </Card>
      ) : null}
    </Screen>
  );
}

function VisToggle({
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
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={[typography.bodyStrong, { color: theme.text }]}>{label}</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{desc}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  topHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  hubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
  },
  hubIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoEditCard: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', ...shadows.card },
  photoEditThumb: { width: 92, height: 112, borderRadius: radius.md },
  captionInput: {
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    ...typography.caption,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  promptOption: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  promptAnswer: { fontFamily: fontFamilies.serifSemi, fontSize: 17, lineHeight: 23 },
  favPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
  },
});
