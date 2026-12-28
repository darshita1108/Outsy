import React, { useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, Screen } from '../src/components/ui';
import { CityPicker } from '../src/components/LocationPicker';
import { OUTSY_HERO_IMAGES } from '../src/data/demoData';
import { resolveImageSource } from '../src/lib/imageSource';
import { saveOnboarding } from '../src/services/profileService';
import { isSupabaseConfigured, normalizeError, supabase } from '../src/lib/supabase';
import { useAuthStore } from '../src/store/authStore';
import { useModeStore } from '../src/store/modeStore';
import { useOutseeStore } from '../src/store/outseeStore';
import { useTheme } from '../src/store/themeStore';
import { OutsyBrandLockup } from '../src/components/BrandMark';
import { fontFamilies, radius, shadows, spacing, typography } from '../src/theme/tokens';

const ALL_SET_HERO = require('../assets/all-set-hero.jpg');

const PRESET_INTERESTS = [
  'Food & Dining',
  'Cafes',
  'Movies',
  'Music',
  'Concerts',
  'Travel',
  'Adventure',
  'Sports',
  'Fitness',
  'Board Games',
  'Art & Culture',
  'Nightlife',
  'Shopping',
  'Exploring New Places',
  'Photography',
  'Other Activities',
];

const CONFETTI_DOTS = [
  { top: '8%', left: '12%', w: 8, h: 14, color: '#E7795D', rot: '28deg' },
  { top: '12%', left: '84%', w: 10, h: 7, color: '#9D88D6', rot: '-22deg' },
  { top: '18%', left: '24%', w: 7, h: 7, color: '#F2C572', rot: '12deg' },
  { top: '15%', left: '68%', w: 8, h: 12, color: '#D8A9A7', rot: '-35deg' },
  { top: '26%', left: '8%', w: 9, h: 6, color: '#7FA98B', rot: '42deg' },
  { top: '24%', left: '88%', w: 7, h: 13, color: '#E7795D', rot: '-18deg' },
  { top: '34%', left: '18%', w: 6, h: 11, color: '#9D88D6', rot: '50deg' },
  { top: '31%', left: '78%', w: 9, h: 6, color: '#F2C572', rot: '-40deg' },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const { user, profile, setProfile, setLocation } = useAuthStore();
  const setModeLocal = useModeStore((s) => s.setActiveModeLocal);
  const outsee = useOutseeStore();

  // Compact, progressive 4-step Flow 1:
  // 0: Mode Selection ("What brings you here?" — Pick one OR BOTH, NOT skippable!)
  // 1: Location Selection ("Where are you based?")
  // 2: Interest Selection ("What do you enjoy?" + "+ Anything else")
  // 3: Full-bleed "You're all set!" screen matching reference landmark aesthetic
  const [step, setStep] = useState(0);
  const [selectedModes, setSelectedModes] = useState<Array<'social' | 'date'>>(
    outsee.selectedModes?.length ? outsee.selectedModes : ['social']
  );
  const [city, setCity] = useState(outsee.city || profile?.city || 'Pune');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    outsee.coords ?? null
  );
  const [interests, setInterests] = useState<string[]>(outsee.interests ?? []);
  const [customInterests, setCustomInterests] = useState<string[]>(outsee.customInterests ?? []);
  const [customSheetOpen, setCustomSheetOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const toggleMode = (m: 'social' | 'date') => {
    setError(null);
    setSelectedModes((prev) => {
      if (prev.includes(m)) {
        // Keep at least one mode selected — never allow empty selection
        if (prev.length === 1) return prev;
        return prev.filter((x) => x !== m);
      }
      return [...prev, m];
    });
  };

  const hasSocial = selectedModes.includes('social');
  const hasDate = selectedModes.includes('date');
  const initialActiveMode: 'social' | 'date' = hasSocial ? 'social' : 'date';
  const modePrefValue: 'social' | 'date' | 'both' =
    hasSocial && hasDate ? 'both' : hasDate ? 'date' : 'social';

  const toggleInterest = (label: string) => {
    setInterests((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const addCustomInterest = () => {
    const cleaned = customInput.trim();
    if (cleaned.length < 2) return;
    if (!customInterests.some((x) => x.toLowerCase() === cleaned.toLowerCase())) {
      setCustomInterests((prev) => [...prev, cleaned]);
    }
    setCustomInput('');
    setCustomSheetOpen(false);
  };

  const removeCustomInterest = (label: string) => {
    setCustomInterests((prev) => prev.filter((x) => x !== label));
  };

  const allSelectedInterests = Array.from(new Set([...interests, ...customInterests]));

  const handleFinish = async () => {
    setError(null);
    setSaving(true);
    try {
      const resolvedCity = city.trim() || 'Pune';

      outsee.saveOnboardingState({
        selectedMode: initialActiveMode,
        selectedModes,
        fullName: outsee.fullName || profile?.full_name || '',
        city: resolvedCity,
        coords,
        interests,
        customInterests,
        previewGuestActive: !user,
      });

      setLocation({
        city: resolvedCity,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
      });
      setModeLocal(initialActiveMode);

      if (user && isSupabaseConfigured) {
        const updated = await saveOnboarding(user.id, {
          full_name:
            profile?.full_name || outsee.fullName || user.email?.split('@')[0] || 'OUTSY Member',
          date_of_birth: '2000-01-01',
          gender: profile?.gender ?? 'prefer_not_to_say',
          avatar_url: profile?.avatar_url ?? null,
          city: resolvedCity,
          approx_lat: coords?.latitude ?? null,
          approx_lng: coords?.longitude ?? null,
          bio: profile?.bio ?? '',
          preferred_group_size: 'both',
          social_preferences: [],
          budget_min_minor: null,
          budget_max_minor: null,
          women_only_preference: false,
          interests: allSelectedInterests,
          favorite_category_ids: [],
          privacy: {},
        });
        try {
          await supabase
            .from('profiles')
            .update({ mode_preference: modePrefValue, active_mode: initialActiveMode })
            .eq('id', user.id);
        } catch {
          // Optional migration column
        }
        setProfile({ ...updated, mode_preference: modePrefValue, active_mode: initialActiveMode });
      }

      // If user ONLY chose Date, collect Date preferences right away.
      // If Social or Both, default smoothly into Social Discover!
      if (modePrefValue === 'date' && !outsee.dateOnboardingCompleted) {
        router.replace('/date-onboarding');
      } else {
        router.replace(initialActiveMode === 'date' ? '/(date)/discover' : '/(tabs)/explore');
      }
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  // STEP 3 — Full-bleed "You're all set!" screen matching the shared reference image
  if (step === 3) {
    return (
      <View style={[styles.allSetRoot, { minHeight: height }]}>
        <Image
          source={ALL_SET_HERO}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' }}
          resizeMode="cover"
        />

        {/* Subtle celebration confetti floating over the pale sky */}
        <View style={styles.confettiLayer} pointerEvents="none">
          {CONFETTI_DOTS.map((c, idx) => (
            <View
              key={idx}
              style={{
                position: 'absolute',
                top: c.top as any,
                left: c.left as any,
                width: c.w,
                height: c.h,
                borderRadius: 3,
                backgroundColor: c.color,
                opacity: 0.72,
                transform: [{ rotate: c.rot }],
              }}
            />
          ))}
        </View>

        <SafeAreaView style={styles.allSetSafe}>
          {/* Subtle back control at top-left */}
          <View style={styles.allSetTopRow}>
            <Pressable
              onPress={() => setStep(2)}
              accessibilityRole="button"
              accessibilityLabel="Back to interests"
              style={styles.allSetBackBtn}
            >
              <Ionicons name="arrow-back" size={18} color="#242120" />
            </Pressable>
          </View>

          {/* Upper clean ivory sky content */}
          <View style={styles.allSetCenter}>
            <View style={styles.allSetCheckCircle}>
              <Ionicons name="checkmark" size={40} color="#FFFFFF" />
            </View>
            <Text style={styles.allSetTitle}>You&apos;re all set!</Text>
            <Text style={styles.allSetSubtitle}>
              Let&apos;s find your perfect{'\n'}plans in {city || 'your city'}.
            </Text>
            {allSelectedInterests.length > 0 ? (
              <View style={styles.allSetTags}>
                {allSelectedInterests.slice(0, 4).map((tag) => (
                  <View key={tag} style={styles.allSetTag}>
                    <Text style={styles.allSetTagText}>{tag}</Text>
                  </View>
                ))}
                {allSelectedInterests.length > 4 ? (
                  <View style={[styles.allSetTag, { backgroundColor: '#DCE6D9' }]}>
                    <Text style={styles.allSetTagText}>+{allSelectedInterests.length - 4}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>

          {/* Bottom floating Charcoal CTA over the sunlit landmark */}
          <View style={styles.allSetFooter}>
            {error ? (
              <Text style={styles.allSetError}>{error}</Text>
            ) : null}
            <Pressable
              onPress={handleFinish}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={modePrefValue === 'date' ? 'Set up Date mode' : 'Start Exploring'}
              style={({ pressed }) => [
                styles.allSetCta,
                { opacity: saving ? 0.7 : pressed ? 0.92 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] },
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Text style={styles.allSetCtaText}>
                {saving
                  ? 'Saving...'
                  : modePrefValue === 'date'
                  ? 'Continue to Date Setup'
                  : 'Start Exploring'}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <Screen scroll maxWidth={520} contentContainerStyle={styles.container}>
      {/* Brand + Progress */}
      <View style={styles.headerBlock}>
        <OutsyBrandLockup size="md" />
        <View style={styles.progressRow}>
          {[0, 1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.progressBar,
                {
                  backgroundColor: idx <= step ? theme.primary : theme.border,
                  flex: idx === step ? 2 : 1,
                },
              ]}
            />
          ))}
        </View>
      </View>

      {/* STEP 0: Mode Selection (Required, NOT skippable, Social + Date + Both allowed!) */}
      {step === 0 ? (
        <View style={styles.section}>
          <View style={styles.titleBlock}>
            <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
              What brings you here?
            </Text>
            <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center' }]}>
              Pick one (or both) — you can switch anytime.
            </Text>
          </View>

          <View style={{ gap: spacing.md }}>
            {/* Card 1: Social */}
            <Pressable
              onPress={() => toggleMode('social')}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: hasSocial }}
              style={({ pressed }) => [
                styles.modeCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: hasSocial ? theme.primary : theme.border,
                  borderWidth: hasSocial ? 2 : 1,
                  opacity: pressed ? 0.94 : 1,
                },
                shadows.card,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Image
                source={resolveImageSource(OUTSY_HERO_IMAGES.socialMode)}
                style={styles.modeThumb}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.modeIconDot, { backgroundColor: '#DCE6D9' }]}>
                    <Ionicons name="people" size={14} color="#242120" />
                  </View>
                  <Text style={[typography.h2, { color: theme.text }]}>Social</Text>
                </View>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>
                  Meet new friends, discover plans, and find your next group experience.
                </Text>
              </View>
              <Ionicons
                name={hasSocial ? 'checkmark-circle' : 'ellipse-outline'}
                size={25}
                color={hasSocial ? '#2E6A47' : theme.borderStrong}
              />
            </Pressable>

            {/* Card 2: Date */}
            <Pressable
              onPress={() => toggleMode('date')}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: hasDate }}
              style={({ pressed }) => [
                styles.modeCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: hasDate ? '#C47370' : theme.border,
                  borderWidth: hasDate ? 2 : 1,
                  opacity: pressed ? 0.94 : 1,
                },
                shadows.card,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
              ]}
            >
              <Image
                source={resolveImageSource(OUTSY_HERO_IMAGES.dateMode)}
                style={styles.modeThumb}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.modeIconDot, { backgroundColor: '#EEDBD7' }]}>
                    <Ionicons name="heart" size={14} color="#9E4A4B" />
                  </View>
                  <Text style={[typography.h2, { color: theme.text }]}>Date</Text>
                </View>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>
                  Find someone for meaningful dates and shared experiences.
                </Text>
              </View>
              <Ionicons
                name={hasDate ? 'checkmark-circle' : 'ellipse-outline'}
                size={25}
                color={hasDate ? '#C47370' : theme.borderStrong}
              />
            </Pressable>
          </View>

          <View style={[styles.modeHintPill, { backgroundColor: theme.surfaceMuted }]}>
            <Ionicons name="sparkles-outline" size={14} color={theme.textSecondary} />
            <Text style={[typography.micro, { color: theme.textSecondary, flex: 1 }]}>
              {hasSocial && hasDate
                ? 'Both selected — you’ll start in Social mode, and Date preferences open only when you switch.'
                : hasDate
                ? 'Date selected — we’ll finish shared setup first, then ask a few quick Date preferences.'
                : 'Social selected — tap Date too if you’d like both on one account.'}
            </Text>
          </View>

          {error ? (
            <Text style={[typography.captionStrong, { color: theme.error, textAlign: 'center' }]}>
              {error}
            </Text>
          ) : null}

          <Button
            title="Continue"
            size="lg"
            disabled={selectedModes.length === 0}
            onPress={() => {
              if (selectedModes.length === 0) {
                setError('Please select Social, Date, or both to continue.');
                return;
              }
              setStep(1);
            }}
          />
        </View>
      ) : null}

      {/* STEP 1: Location Selection */}
      {step === 1 ? (
        <View style={styles.section}>
          <View style={styles.titleBlock}>
            <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
              Where are you based?
            </Text>
            <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center' }]}>
              Let&apos;s find great plans happening around you.
            </Text>
          </View>

          <Card style={{ gap: spacing.md }}>
            <CityPicker
              label="Select your city"
              value={city}
              onChange={(nextCity, nextCoords) => {
                setCity(nextCity);
                setCoords(nextCoords ?? null);
              }}
            />
            <View style={[styles.privacyStrip, { backgroundColor: theme.surfaceMuted }]}>
              <Ionicons name="shield-checkmark-outline" size={16} color="#2E6A47" />
              <Text style={[typography.caption, { color: theme.textSecondary, flex: 1 }]}>
                Used only for nearby discovery and approximate distance. Your exact live location is never shared.
              </Text>
            </View>
          </Card>

          <View style={styles.navRow}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <Button
              title="Continue"
              size="lg"
              onPress={() => {
                if (!city.trim()) {
                  setError('Choose or search a city to continue.');
                  return;
                }
                setError(null);
                setStep(2);
              }}
              style={{ flex: 1.5 }}
            />
          </View>
          {error ? (
            <Text style={[typography.captionStrong, { color: theme.error, textAlign: 'center' }]}>
              {error}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* STEP 2: Interest Selection (+ Anything else) */}
      {step === 2 ? (
        <View style={styles.section}>
          <View style={styles.titleBlock}>
            <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
              What do you enjoy?
            </Text>
            <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center' }]}>
              Choose a few interests to discover plans you&apos;ll actually love.
            </Text>
          </View>

          {allSelectedInterests.length > 0 ? (
            <Text style={[typography.captionStrong, { color: '#E7795D', textAlign: 'center' }]}>
              {allSelectedInterests.length} selected
            </Text>
          ) : null}

          <View style={styles.chipsWrap}>
            {PRESET_INTERESTS.map((label) => (
              <Chip
                key={label}
                label={label}
                selected={interests.includes(label)}
                onPress={() => toggleInterest(label)}
              />
            ))}
            {customInterests.map((label) => (
              <Pressable
                key={`custom-${label}`}
                onPress={() => removeCustomInterest(label)}
                accessibilityRole="button"
                accessibilityLabel={`Remove custom interest ${label}`}
                style={[styles.customChip, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              >
                <Text style={[typography.captionStrong, { color: theme.primaryText }]}>{label}</Text>
                <Ionicons name="close-circle" size={15} color={theme.primaryText} />
              </Pressable>
            ))}
            <Pressable
              onPress={() => setCustomSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add a custom interest"
              style={[styles.addCustomChip, { borderColor: theme.coral, backgroundColor: theme.surfaceMuted }]}
            >
              <Ionicons name="add" size={16} color={theme.coral} />
              <Text style={[typography.captionStrong, { color: theme.text }]}>Anything else</Text>
            </Pressable>
          </View>

          <View style={styles.navRow}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStep(1)} style={{ flex: 1 }} />
            <Button
              title={allSelectedInterests.length > 0 ? 'Continue' : 'Skip & Continue'}
              size="lg"
              onPress={() => setStep(3)}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      ) : null}

      {/* Custom Interest Bottom Sheet */}
      <Modal
        visible={customSheetOpen}
        transparent
        animationType="none"
        onRequestClose={() => setCustomSheetOpen(false)}
      >
        <Pressable
          style={[styles.modalBackdrop, { backgroundColor: 'rgba(36, 33, 32, 0.58)' }]}
          onPress={() => setCustomSheetOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.customSheet, { backgroundColor: theme.surface, borderColor: theme.border, zIndex: 20 }]}
          >
            <Text style={[typography.h1, { color: theme.text }]}>Add an interest</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Tell us what else you love doing — we&apos;ll use it to personalize your feed.
            </Text>
            <TextInput
              value={customInput}
              onChangeText={setCustomInput}
              placeholder="e.g. Pottery, Stand-up comedy, Trivia"
              placeholderTextColor={theme.textMuted}
              autoFocus
              onSubmitEditing={addCustomInterest}
              style={[
                styles.sheetInput,
                {
                  color: theme.text,
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.borderStrong,
                },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setCustomSheetOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Add interest"
                onPress={addCustomInterest}
                disabled={customInput.trim().length < 2}
                style={{ flex: 1.4 }}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.xxl },
  headerBlock: { alignItems: 'center', gap: spacing.md },
  wordmark: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 32,
    letterSpacing: -0.9,
  },
  progressRow: { flexDirection: 'row', gap: 6, width: '100%', maxWidth: 240 },
  progressBar: { height: 4, borderRadius: 2 },
  section: { gap: spacing.lg },
  titleBlock: { gap: 6 },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
  },
  modeThumb: { width: 68, height: 68, borderRadius: radius.md },
  modeIconDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  privacyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  customChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  addCustomChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  navRow: { flexDirection: 'row', gap: 10 },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  customSheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    gap: spacing.md,
    ...shadows.elevated,
  },
  sheetInput: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...typography.body,
  },
  // Full-bleed "You're all set!" styles matching reference
  allSetRoot: {
    flex: 1,
    backgroundColor: '#FAF6F1',
    position: 'relative',
  },
  confettiLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  allSetSafe: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  allSetTopRow: {
    paddingTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  allSetBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  allSetCenter: {
    alignItems: 'center',
    gap: spacing.sm + 2,
    marginBottom: 'auto',
    marginTop: spacing.xxl,
  },
  allSetCheckCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#3C8B56',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    ...shadows.card,
  },
  allSetTitle: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.8,
    color: '#242120',
    textAlign: 'center',
  },
  allSetSubtitle: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 16.5,
    lineHeight: 24,
    color: '#544E4B',
    textAlign: 'center',
  },
  allSetTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.xs,
    maxWidth: 320,
  },
  allSetTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: radius.full,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(36, 33, 32, 0.08)',
  },
  allSetTagText: {
    fontFamily: fontFamilies.bodySemi,
    fontSize: 11.5,
    color: '#242120',
  },
  allSetFooter: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: spacing.sm,
  },
  allSetError: {
    ...typography.captionStrong,
    color: '#B5423E',
    textAlign: 'center',
    backgroundColor: 'rgba(250, 246, 241, 0.9)',
    padding: 8,
    borderRadius: radius.sm,
  },
  allSetCta: {
    width: '100%',
    height: 56,
    borderRadius: radius.full,
    backgroundColor: '#242120',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.elevated,
  },
  allSetCtaText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 16,
    color: '#FAF6F1',
  },
});
