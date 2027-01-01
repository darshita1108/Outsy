import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Button, Card, Chip, EmptyState, Input, Screen } from '../src/components/ui';
import { AgeRangeSlider } from '../src/components/AgeRangeSlider';
import { OUTSY_HERO_IMAGES } from '../src/data/demoData';
import { resolveImageSource } from '../src/lib/imageSource';
import { validateProfilePhotoQuality } from '../src/lib/photoCheck';
import { apiFetch, isCustomBackendConfigured } from '../src/lib/apiClient';
import { uploadDatePhoto } from '../src/services/dateService';
import {
  ATTRACTION_LABELS,
  DATE_DISTANCE_OPTIONS,
  DATE_PERSONALITY_PROMPTS,
  DATE_PLAN_CATEGORIES,
  DATING_INTENTION_LABELS,
  GENDER_IDENTITY_LABELS,
  validateDateAgeRange,
  type AttractionOption,
  type DatingIntention,
  type GenderIdentity,
} from '../src/lib/dateCompatibility';
import { calculateAgeFromDob } from '../src/lib/profileCompletion';
import { saveDatePreferencesLive } from '../src/services/datePlanService';
import { useAuthStore } from '../src/store/authStore';
import { useDateStore } from '../src/store/dateStore';
import { useModeStore } from '../src/store/modeStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useTheme } from '../src/store/themeStore';
import { OutsyBrandLockup } from '../src/components/BrandMark';
import { isSupabaseConfigured, normalizeError, supabase } from '../src/lib/supabase';
import { fontFamilies, radius, spacing, typography } from '../src/theme/tokens';
import { showAlert } from '../src/lib/alert';

const INTENTION_KEYS: DatingIntention[] = [
  'serious',
  'long_term',
  'casual',
  'exploring',
  'open',
  'not_sure',
];

const GENDER_KEYS: GenderIdentity[] = ['woman', 'man', 'non_binary', 'prefer_not_to_say'];
const ATTRACTION_KEYS: AttractionOption[] = ['woman', 'man', 'non_binary', 'everyone'];

export default function DateOnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ step?: string; edit?: string }>();
  const theme = useTheme();
  const { user, profile, setProfile } = useAuthStore();
  const outsee = useOutseeStore();
  const setModeLocal = useModeStore((s) => s.setActiveModeLocal);
  const existing = useDateStore((s) => s.prefs);
  const updatePrefs = useDateStore((s) => s.updatePrefs);

  const dobAge = calculateAgeFromDob(outsee.richProfile.dateOfBirth);
  const age =
    dobAge ?? (profile?.birth_year ? new Date().getFullYear() - profile.birth_year : null);

const MAX_DATE_PHOTOS = 3;

  const requestedStep = params.step ? Math.max(0, Math.min(7, Number(params.step) || 0)) : null;
  // 7-step progressive setup; jumps directly to requested section when editing from Date Profile!
  const [step, setStep] = useState(
    requestedStep !== null ? requestedStep : existing.onboardingCompleted ? 7 : 0
  );
  const [datePhotos, setDatePhotos] = useState<string[]>(() => {
    const existingPhotos = (outsee.richProfile.photos ?? []).map((p) => p.uri).filter(Boolean);
    if (existingPhotos.length) return existingPhotos.slice(0, MAX_DATE_PHOTOS);
    return profile?.avatar_url ? [profile.avatar_url] : [];
  });
  const [frontConfirmed, setFrontConfirmed] = useState<boolean>(
    () => (outsee.richProfile.photos ?? []).length > 0 || Boolean(profile?.avatar_url)
  );
  const [photoWarning, setPhotoWarning] = useState<string | null>(null);
  const [datingIntentions, setDatingIntentions] = useState<DatingIntention[]>(
    existing.datingIntentions.length ? existing.datingIntentions : ['long_term', 'exploring']
  );
  const [openToIntentions, setOpenToIntentions] = useState<DatingIntention[]>(
    existing.openToIntentions ?? []
  );
  const [discloseIntention, setDiscloseIntention] = useState(existing.discloseIntention);
  const [genderIdentity, setGenderIdentity] = useState<GenderIdentity>(existing.genderIdentity);
  const [interestedIn, setInterestedIn] = useState<AttractionOption[]>(
    existing.interestedIn.length ? existing.interestedIn : ['everyone']
  );
  const [optionalOrientation, setOptionalOrientation] = useState(existing.optionalOrientationLabel);
  const [minAge, setMinAge] = useState(existing.preferredMinAge || 21);
  const [maxAge, setMaxAge] = useState(existing.preferredMaxAge || 35);
  const [maxDistanceKm, setMaxDistanceKm] = useState(existing.preferredDistanceKm || 25);
  const [activities, setActivities] = useState<string[]>(existing.preferredActivities ?? []);
  const [idealFirstDate, setIdealFirstDate] = useState(existing.idealFirstDate ?? '');
  const [selectedPrompts, setSelectedPrompts] = useState<Array<{ question: string; answer: string }>>(
    existing.prompts?.length ? existing.prompts : []
  );
  const [saving, setSaving] = useState(false);
  const [sliderDragging, setSliderDragging] = useState(false);

  // Strict 18+ gate
  if (age !== null && age < 18) {
    return (
      <Screen scroll maxWidth={500} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="shield-outline"
          title="18+ only"
          message="Date mode is strictly restricted to adults aged 18 or older. Your Social account remains fully available."
          actionLabel="Back to Social"
          onAction={() => {
            setModeLocal('social');
            router.replace('/(tabs)/explore');
          }}
        />
      </Screen>
    );
  }

  const toggleIntention = (key: DatingIntention) => {
    setDatingIntentions((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((x) => x !== key) : prev) : [...prev, key]
    );
  };

  const toggleAttraction = (key: AttractionOption) => {
    setInterestedIn((prev) => {
      if (key === 'everyone') return ['everyone'];
      const withoutEveryone = prev.filter((x) => x !== 'everyone');
      if (withoutEveryone.includes(key)) {
        const next = withoutEveryone.filter((x) => x !== key);
        return next.length ? next : ['everyone'];
      }
      return [...withoutEveryone, key];
    });
  };

  const pickDatePhoto = async () => {
    if (datePhotos.length >= MAX_DATE_PHOTOS) {
      showAlert('Photo limit reached', `You can upload up to ${MAX_DATE_PHOTOS} Date photos.`);
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('Permission needed', 'Allow photo library access to upload your Date photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const check = validateProfilePhotoQuality({
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
      fileSize: asset.fileSize,
    });
    if (!check.ok) {
      showAlert('Photo needs adjustment', check.errors[0]);
      return;
    }
    setPhotoWarning(check.warnings[0] ?? null);
    setDatePhotos((prev) => [...prev, asset.uri].slice(0, MAX_DATE_PHOTOS));
  };

  const removeDatePhoto = (idx: number) => {
    setDatePhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    const validAge = validateDateAgeRange(minAge, maxAge);
    if (!validAge.ok) {
      showAlert('Invalid age range', validAge.error);
      setStep(3);
      return;
    }
    if (datePhotos.length === 0 || !frontConfirmed) {
      showAlert(
        'Front-face photo required',
        'Upload at least 1 clear front-facing photo (up to 3) and confirm it shows your face clearly to use Date Mode.'
      );
      setStep(6);
      return;
    }

    const prompts = selectedPrompts.filter((p) => p.answer.trim().length > 0).slice(0, 3);
    setSaving(true);
    try {
      let finalPhotos = [...datePhotos];
      if (user && isSupabaseConfigured) {
        finalPhotos = await Promise.all(
          datePhotos.map(async (uri) => {
            if (uri.startsWith('http://') || uri.startsWith('https://')) return uri;
            return uploadDatePhoto(user.id, uri);
          })
        );
      }

      outsee.updateRichProfile({
        photos: finalPhotos.map((uri, i) => ({
          id: `date-photo-${i}-${Date.now()}`,
          uri,
          isPrimary: i === 0,
        })),
      });
      updatePrefs({
        onboardingCompleted: true,
        dateModeStatus: 'active',
        datingIntentions,
        openToIntentions,
        discloseIntention,
        genderIdentity,
        interestedIn,
        optionalOrientationLabel: optionalOrientation.trim(),
        preferredMinAge: validAge.min,
        preferredMaxAge: validAge.max,
        preferredDistanceKm: maxDistanceKm,
        preferredActivities: activities,
        idealFirstDate: idealFirstDate.trim(),
        prompts,
      });

      // Mirror basic setup in outseeStore so existing mode checks stay in sync
      outsee.saveDateSetup({
        displayName: outsee.fullName || profile?.full_name || 'You',
        bio: idealFirstDate.trim(),
        intention: 'meaningful_connection',
        interestedIn,
        minAge: validAge.min,
        maxAge: validAge.max,
        maxDistanceKm,
      });

      if (user && isSupabaseConfigured) {
        await saveDatePreferencesLive({
          userId: user.id,
          genderIdentity,
          datingIntentions,
          openToIntentions,
          interestedIn,
          minAge: validAge.min,
          maxAge: validAge.max,
          maxDistanceKm,
          preferredActivities: activities,
          idealFirstDate: idealFirstDate.trim(),
          discloseIntention,
          optionalOrientationLabel: optionalOrientation.trim() || null,
          dateModeStatus: 'active',
          showAge: existing.showAge,
          showLocation: existing.showLocation,
          onboardingCompleted: true,
        });
        if (isCustomBackendConfigured) {
          await apiFetch('/api/profiles/me', {
            method: 'PUT',
            body: JSON.stringify({
              photos: finalPhotos,
              ...(finalPhotos[0] ? { avatarUrl: finalPhotos[0] } : {}),
            }),
          });
        } else {
          await supabase
            .from('profiles')
            .update({ active_mode: 'date', mode_preference: 'both' })
            .eq('id', user.id);
        }
        if (profile) {
          setProfile({
            ...profile,
            active_mode: 'date',
            mode_preference: 'both',
            ...(finalPhotos[0] ? { avatar_url: finalPhotos[0] } : {}),
          });
        }
      }

      setModeLocal('date');
      router.replace('/(date)/discover');
    } catch (e) {
      showAlert('Could not save Date preferences', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll scrollEnabled={!sliderDragging} maxWidth={520} contentContainerStyle={styles.container}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => (step > 0 ? setStep(step - 1) : router.back())}
          hitSlop={10}
          style={[styles.backBtn, { backgroundColor: theme.surfaceMuted }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <OutsyBrandLockup size="md" />
        <View style={{ width: 38 }} />
      </View>

      {step > 0 ? (
        <View style={{ gap: 6, alignItems: 'center' }}>
          <Text style={[typography.micro, { color: theme.coral }]}>
            {`0${step} / 07  ·  DATE PREFERENCES`}
          </Text>
          <View style={styles.progressRow}>
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <View
                key={i}
                style={[
                  styles.progressBar,
                  {
                    backgroundColor: i <= step ? theme.mutedRose : theme.border,
                    flex: i === step ? 2 : 1,
                  },
                ]}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* 0. Welcome Intro */}
      {step === 0 ? (
        <View style={styles.section}>
          <Image
            source={resolveImageSource(OUTSY_HERO_IMAGES.dateMode)}
            style={styles.heroImg}
            resizeMode="cover"
          />
          <View style={[styles.iconPill, { backgroundColor: theme.blush }]}>
            <Ionicons name="heart" size={15} color={theme.coral} />
            <Text style={[typography.micro, { color: theme.text }]}>DATE MODE · 18+ ACTIVITY-FIRST</Text>
          </View>
          <Text style={[typography.display, { color: theme.text }]}>
            Meet through real date experiences.
          </Text>
          <Text style={[typography.body, { color: theme.textSecondary }]}>
            No endless profile swiping. Discover 1-to-1 date plans — movies, coffee, dinners, sunset walks — with people who are mutually compatible with you. Your Social profile and plans stay completely separate.
          </Text>
          <Card style={{ gap: 6, backgroundColor: theme.surfaceMuted }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              Reusing from your OUTSY profile
            </Text>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              {`${outsee.fullName || profile?.full_name || 'Your name'} · ${outsee.city || profile?.city || 'Pune'}${age ? ` · ${age}` : ''} · ${outsee.interests.length} interests`}
            </Text>
          </Card>
          <Button title="Set up Date preferences" size="lg" onPress={() => setStep(1)} />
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

      {/* 1. Dating Intentions */}
      {step === 1 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>
            What kind of connection are you looking for?
          </Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Select one or more. We only show Date plans from mutually compatible users.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <View style={styles.wrap}>
              {INTENTION_KEYS.map((key) => (
                <Chip
                  key={key}
                  label={DATING_INTENTION_LABELS[key]}
                  selected={datingIntentions.includes(key)}
                  onPress={() => toggleIntention(key)}
                />
              ))}
            </View>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  Show intention on my Date plans
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  Off keeps your intention private (still used for compatibility).
                </Text>
              </View>
              <Switch value={discloseIntention} onValueChange={setDiscloseIntention} />
            </View>
          </Card>

          <Card style={{ gap: spacing.sm }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              Also open to considering (optional)
            </Text>
            <View style={styles.wrap}>
              {INTENTION_KEYS.filter((k) => !datingIntentions.includes(k)).map((key) => (
                <Chip
                  key={`open-${key}`}
                  label={DATING_INTENTION_LABELS[key]}
                  selected={openToIntentions.includes(key)}
                  onPress={() =>
                    setOpenToIntentions((prev) =>
                      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                    )
                  }
                />
              ))}
            </View>
          </Card>

          <NavPair onBack={() => setStep(0)} onNext={() => setStep(2)} />
        </View>
      ) : null}

      {/* 2. Gender Identity (separate!) & Attraction Preferences */}
      {step === 2 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Who would you like to meet?</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Your gender identity and who you&apos;d like to meet are kept strictly separate and private.
          </Text>
          <Card style={{ gap: spacing.sm }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>Your gender identity</Text>
            <View style={styles.wrap}>
              {GENDER_KEYS.map((key) => (
                <Chip
                  key={key}
                  label={GENDER_IDENTITY_LABELS[key]}
                  selected={genderIdentity === key}
                  onPress={() => setGenderIdentity(key)}
                />
              ))}
            </View>
          </Card>

          <Card style={{ gap: spacing.sm }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              I would like to meet (select one or more)
            </Text>
            <View style={styles.wrap}>
              {ATTRACTION_KEYS.map((key) => (
                <Chip
                  key={key}
                  label={ATTRACTION_LABELS[key]}
                  selected={interestedIn.includes(key)}
                  onPress={() => toggleAttraction(key)}
                />
              ))}
            </View>
            <Text style={[typography.micro, { color: theme.textMuted }]}>
              Strictly private — never shown on your public profile or APIs.
            </Text>
          </Card>

          <Card style={{ gap: spacing.sm }}>
            <Input
              label="Optional self-description (strictly private)"
              placeholder="Only if you'd like to share"
              value={optionalOrientation}
              onChangeText={setOptionalOrientation}
              hint="Never required and never inferred."
            />
          </Card>

          <NavPair onBack={() => setStep(1)} onNext={() => setStep(3)} />
        </View>
      ) : null}

      {/* 3. Preferred Age Range (18+) */}
      {step === 3 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>
            What age range would you prefer?
          </Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Date mode is strictly 18+. Both people must fall within each other&apos;s range.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <AgeRangeSlider
              label="Preferred age range"
              minValue={minAge}
              maxValue={maxAge}
              onDragStateChange={setSliderDragging}
              onChange={(lo, hi) => {
                setMinAge(lo);
                setMaxAge(hi);
              }}
            />
          </Card>
          <NavPair onBack={() => setStep(2)} onNext={() => setStep(4)} />
        </View>
      ) : null}

      {/* 4. Distance Preference */}
      {step === 4 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>
            How far are you comfortable travelling?
          </Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            We only use approximate distances — never exact home coordinates.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <View style={styles.wrap}>
              {DATE_DISTANCE_OPTIONS.map((km) => (
                <Chip
                  key={km}
                  label={km === 100 ? 'Anywhere in my city' : `Within ${km} km`}
                  selected={maxDistanceKm === km}
                  onPress={() => setMaxDistanceKm(km)}
                />
              ))}
            </View>
          </Card>
          <NavPair onBack={() => setStep(3)} onNext={() => setStep(5)} />
        </View>
      ) : null}

      {/* 5. Tap-First Personality Prompts ("A little about my vibe") */}
      {step === 5 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>A little about my vibe</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Tap ready-made answers (up to 3) — no typing required. Skip anytime.
          </Text>

          {DATE_PERSONALITY_PROMPTS.map((item) => {
            const current = selectedPrompts.find((p) => p.question === item.question);
            return (
              <Card key={item.question} style={{ gap: spacing.sm }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  {item.question}
                </Text>
                <View style={styles.wrap}>
                  {item.presets.map((preset) => {
                    const isSelected = current?.answer === preset;
                    return (
                      <Chip
                        key={preset}
                        label={preset}
                        selected={isSelected}
                        onPress={() => {
                          setSelectedPrompts((prev) => {
                            if (isSelected) {
                              return prev.filter((p) => p.question !== item.question);
                            }
                            const without = prev.filter((p) => p.question !== item.question);
                            if (without.length >= 3) return [...without.slice(1), { question: item.question, answer: preset }];
                            return [...without, { question: item.question, answer: preset }];
                          });
                        }}
                      />
                    );
                  })}
                </View>
              </Card>
            );
          })}

          <Card style={{ gap: spacing.sm }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>
              Favorite date activities (optional)
            </Text>
            <View style={styles.wrap}>
              {DATE_PLAN_CATEGORIES.slice(0, 8).map((cat) => (
                <Chip
                  key={cat.slug}
                  label={cat.name}
                  selected={activities.includes(cat.slug)}
                  onPress={() =>
                    setActivities((prev) =>
                      prev.includes(cat.slug) ? prev.filter((x) => x !== cat.slug) : [...prev, cat.slug]
                    )
                  }
                />
              ))}
            </View>
            <Input
              label="Anything else in your own words? (optional)"
              placeholder="e.g. Cozy cafe corner & easy walk"
              value={idealFirstDate}
              onChangeText={setIdealFirstDate}
            />
          </Card>

          <NavPair
            onBack={() => setStep(4)}
            onNext={() => setStep(6)}
            nextLabel="Continue"
          />
        </View>
      ) : null}

      {/* 6. Date Photos (Required: 1 front-face min, 3 max) */}
      {step === 6 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Add your Date photos</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            At least 1 clear front-facing photo is required for privacy &amp; authenticity (max 3 photos).
          </Text>
          <Card style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {datePhotos.map((uri, idx) => (
                <View key={`${uri}-${idx}`} style={{ position: 'relative' }}>
                  <Image
                    source={{ uri }}
                    style={{ width: 96, height: 120, borderRadius: radius.md, backgroundColor: theme.surfaceMuted }}
                  />
                  {idx === 0 ? (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: 6,
                        left: 6,
                        right: 6,
                        backgroundColor: 'rgba(36,33,32,0.78)',
                        borderRadius: 6,
                        paddingVertical: 2,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#FAF6F1', fontSize: 10, fontWeight: '700' }}>FRONT FACE</Text>
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => removeDatePhoto(idx)}
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -6,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: theme.error,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                </View>
              ))}
              {datePhotos.length < MAX_DATE_PHOTOS ? (
                <Pressable
                  onPress={pickDatePhoto}
                  style={{
                    width: 96,
                    height: 120,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: theme.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    backgroundColor: theme.surfaceMuted,
                  }}
                >
                  <Ionicons name="camera-outline" size={24} color={theme.textSecondary} />
                  <Text style={[typography.micro, { color: theme.textSecondary }]}>
                    {datePhotos.length === 0 ? 'Add Front' : `Add (${datePhotos.length}/3)`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {photoWarning ? (
              <Text style={[typography.caption, { color: theme.warning }]}>{photoWarning}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  Front-facing face photo confirmed
                </Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  No sunglasses, masks, or group crops on your primary photo.
                </Text>
              </View>
              <Switch value={frontConfirmed} onValueChange={setFrontConfirmed} />
            </View>
          </Card>

          <NavPair
            onBack={() => setStep(5)}
            onNext={() => {
              if (datePhotos.length === 0 || !frontConfirmed) {
                showAlert(
                  'Front-face photo required',
                  'Please upload at least 1 clear front-facing photo (max 3) and confirm it shows your face clearly.'
                );
                return;
              }
              setStep(7);
            }}
            nextLabel="Review & Finish"
          />
        </View>
      ) : null}

      {/* 7. Review & Finish */}
      {step === 7 ? (
        <View style={styles.section}>
          <Text style={[typography.hero, { color: theme.text }]}>Review your Date preferences</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            You can update these anytime from Date Profile.
          </Text>
          <Card style={{ gap: spacing.sm }}>
            <ReviewRow
              label="Looking for"
              value={datingIntentions.map((k) => DATING_INTENTION_LABELS[k]).join(', ')}
              onEdit={() => setStep(1)}
            />
            <ReviewRow
              label="Gender identity"
              value={GENDER_IDENTITY_LABELS[genderIdentity]}
              onEdit={() => setStep(2)}
            />
            <ReviewRow
              label="Open to meeting"
              value={`${interestedIn.map((k) => ATTRACTION_LABELS[k]).join(', ')} (Private)`}
              onEdit={() => setStep(2)}
            />
            <ReviewRow
              label="Age range"
              value={`${minAge}–${maxAge} yrs`}
              onEdit={() => setStep(3)}
            />
            <ReviewRow
              label="Distance"
              value={maxDistanceKm === 100 ? 'Anywhere in my city' : `Within ${maxDistanceKm} km`}
              onEdit={() => setStep(4)}
            />
            <ReviewRow
              label="Vibe & prompts"
              value={
                selectedPrompts.length > 0
                  ? selectedPrompts.map((p) => p.answer).join(' · ')
                  : 'Optional — tap to add'
              }
              onEdit={() => setStep(5)}
            />
            <ReviewRow
              label="Photos"
              value={`${datePhotos.length} / 3 uploaded (front-face confirmed)`}
              onEdit={() => setStep(6)}
            />
            {idealFirstDate ? (
              <ReviewRow label="Ideal first date" value={idealFirstDate} onEdit={() => setStep(5)} />
            ) : null}
          </Card>
          <Button
            title="Start Exploring Date Plans"
            size="lg"
            loading={saving}
            onPress={handleSave}
          />
          <Button title="Back" variant="ghost" onPress={() => setStep(6)} />
        </View>
      ) : null}
    </Screen>
  );
}

function NavPair({
  onBack,
  onNext,
  nextLabel = 'Continue',
}: {
  onBack: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Button title="Back" variant="outline" size="lg" onPress={onBack} style={{ flex: 1 }} />
      <Button title={nextLabel} size="lg" onPress={onNext} style={{ flex: 1.5 }} />
    </View>
  );
}

function ReviewRow({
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
    <View style={[styles.reviewRow, { borderBottomColor: theme.border }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.micro, { color: theme.textMuted }]}>{label.toUpperCase()}</Text>
        <Text style={[typography.bodyMedium, { color: theme.text }]}>{value}</Text>
      </View>
      <Pressable onPress={onEdit} hitSlop={8}>
        <Text style={[typography.captionStrong, { color: theme.coral }]}>Edit</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.xxl },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  wordmark: { fontFamily: fontFamilies.serifBold, fontSize: 28, letterSpacing: -0.8 },
  progressRow: { flexDirection: 'row', gap: 6, width: 190 },
  progressBar: { height: 4, borderRadius: 2 },
  section: { gap: spacing.md },
  heroImg: { width: '100%', height: 195, borderRadius: radius.xl },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4 },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
});
