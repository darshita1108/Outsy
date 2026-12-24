import React, { useEffect, useMemo, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, nextSaturday, nextSunday } from 'date-fns';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Input,
  NumberStepper,
  OptionCard,
  Screen,
} from '../../src/components/ui';
import { DatePicker, TimePicker } from '../../src/components/DateTimeField';
import { fetchActivityCategories } from '../../src/services/profileService';
import { createPlan } from '../../src/services/planService';
import { useAuthStore } from '../../src/store/authStore';
import { useTheme } from '../../src/store/themeStore';
import {
  addDays,
  combineLocalDateTime,
  createPlanSchema,
  toLocalDateString,
} from '../../src/lib/validation';
import { formatMinorCurrency } from '../../src/lib/expenseEngine';
import { normalizeError, supabase } from '../../src/lib/supabase';
import { CATEGORY_STYLE, LAUNCH_LOCALITIES, radius, spacing, typography } from '../../src/theme/tokens';
import type { JoinMode } from '../../src/types/database';

const STEPS = ['Activity', 'When', 'Where', 'Who', 'Details'] as const;
const DRAFT_KEY = 'outsy.create_plan_draft.v1';

const VIBE_OPTIONS = ['Social', 'Casual', 'Fun', 'Chill', 'Active', 'Foodie', 'Creative', 'Late night'];
const BUDGET_PRESETS: Array<{ label: string; minor: number }> = [
  { label: 'Free', minor: 0 },
  { label: '₹300', minor: 30000 },
  { label: '₹500', minor: 50000 },
  { label: '₹1,000', minor: 100000 },
  { label: '₹2,000+', minor: 200000 },
];
const TIME_PRESETS = [
  { label: '10:00 AM', value: '10:00' },
  { label: '1:00 PM', value: '13:00' },
  { label: '5:00 PM', value: '17:00' },
  { label: '7:00 PM', value: '19:00' },
  { label: '9:00 PM', value: '21:00' },
];

export default function CreatePlanScreen() {
  const router = useRouter();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    prefill?: string;
    eventId?: string;
    category?: string;
    title?: string;
    prefillTitle?: string;
    venueName?: string;
    prefillVenue?: string;
    address?: string;
    area?: string;
    city?: string;
    prefillCity?: string;
    date?: string;
    lat?: string;
    lng?: string;
  }>();
  const { user, profile, location } = useAuthStore();

  const tomorrowStr = useMemo(() => toLocalDateString(addDays(new Date(), 1)), []);
  const datePresets = useMemo(() => {
    const now = new Date();
    return [
      { label: 'Today', value: toLocalDateString(now) },
      { label: 'Tomorrow', value: toLocalDateString(addDays(now, 1)) },
      { label: 'Sat', value: toLocalDateString(nextSaturday(now)) },
      { label: 'Sun', value: toLocalDateString(nextSunday(now)) },
    ];
  }, []);

  const [step, setStep] = useState(0);
  const [maxReachedStep, setMaxReachedStep] = useState(0);
  const [categoryId, setCategoryId] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(tomorrowStr);
  const [timeStr, setTimeStr] = useState('19:00');
  const [city, setCity] = useState(location.city ?? profile?.city ?? 'Hyderabad');
  const [area, setArea] = useState('');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [extraPeople, setExtraPeople] = useState<number>(3);
  const [budgetMinor, setBudgetMinor] = useState<number>(0);
  const [joinMode, setJoinMode] = useState<JoinMode>('approval');
  const [description, setDescription] = useState('');
  const [vibeTags, setVibeTags] = useState<string[]>(['Social', 'Casual']);
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const categoriesQuery = useQuery({ queryKey: ['categories'], queryFn: fetchActivityCategories });

  // Restore saved draft if no prefill params were passed
  useEffect(() => {
    if (params.prefill || params.title || params.venueName) {
      setDraftLoaded(true);
      return;
    }
    AsyncStorage.getItem(DRAFT_KEY)
      .then((raw) => {
        if (!raw) return;
        const d = JSON.parse(raw);
        if (d.title) setTitle(d.title);
        if (d.categoryId) setCategoryId(d.categoryId);
        if (d.categorySlug) setCategorySlug(d.categorySlug);
        if (d.dateStr) setDateStr(d.dateStr);
        if (d.timeStr) setTimeStr(d.timeStr);
        if (d.city) setCity(d.city);
        if (d.area) setArea(d.area);
        if (d.venueName) setVenueName(d.venueName);
        if (d.extraPeople) setExtraPeople(d.extraPeople);
        if (typeof d.budgetMinor === 'number') setBudgetMinor(d.budgetMinor);
        if (d.joinMode) setJoinMode(d.joinMode);
        if (d.description) setDescription(d.description);
        if (Array.isArray(d.vibeTags)) setVibeTags(d.vibeTags);
      })
      .catch(() => {})
      .finally(() => setDraftLoaded(true));
  }, [params.prefill, params.title, params.venueName]);

  // Auto-save draft while user edits
  useEffect(() => {
    if (!draftLoaded) return;
    const payload = {
      title, categoryId, categorySlug, dateStr, timeStr, city, area, venueName,
      extraPeople, budgetMinor, joinMode, description, vibeTags,
    };
    AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(payload)).catch(() => {});
  }, [draftLoaded, title, categoryId, categorySlug, dateStr, timeStr, city, area, venueName, extraPeople, budgetMinor, joinMode, description, vibeTags]);

  // Apply deep prefills from Explore / Events / Places
  useEffect(() => {
    const nextTitle = params.title ?? (params.prefillTitle ? `Go to ${params.prefillTitle}` : '');
    const nextVenue = params.venueName ?? params.prefillVenue ?? '';
    const nextCity = params.city ?? params.prefillCity ?? '';
    if (nextTitle) setTitle(nextTitle);
    if (nextVenue) setVenueName(nextVenue);
    if (nextCity) setCity(nextCity);
    if (params.area) setArea(params.area);
    if (params.address) setAddress(params.address);
    if (params.date) setDateStr(params.date);
    if (params.lat && !Number.isNaN(Number(params.lat))) setLat(Number(params.lat));
    if (params.lng && !Number.isNaN(Number(params.lng))) setLng(Number(params.lng));
    if (params.category && categoriesQuery.data?.length) {
      const hit = categoriesQuery.data.find(
        (c) => c.slug.toLowerCase() === params.category?.toLowerCase()
      );
      if (hit) {
        setCategoryId(hit.id);
        setCategorySlug(hit.slug);
      }
    }
  }, [
    params.prefill, params.title, params.prefillTitle, params.venueName, params.prefillVenue,
    params.address, params.area, params.city, params.prefillCity, params.date, params.lat, params.lng,
    params.category, categoriesQuery.data,
  ]);

  const resetForm = async () => {
    setStep(0);
    setMaxReachedStep(0);
    setCategoryId('');
    setCategorySlug('');
    setTitle('');
    setDateStr(tomorrowStr);
    setTimeStr('19:00');
    setArea('');
    setVenueName('');
    setAddress('');
    setLat(null);
    setLng(null);
    setExtraPeople(3);
    setBudgetMinor(0);
    setJoinMode('approval');
    setDescription('');
    setVibeTags(['Social', 'Casual']);
    setCoverUri(null);
    setError(null);
    await AsyncStorage.removeItem(DRAFT_KEY).catch(() => {});
  };

  if (!user) {
    return (
      <Screen scroll maxWidth={520} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="add-circle-outline"
          title="Create a plan in seconds"
          message="Sign in to host an outing, pick your group, and unlock real-time group chat."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const maxParticipants = Math.max(2, extraPeople + 1);
  const localities = LAUNCH_LOCALITIES[city] ?? [];
  const selectedCategoryName =
    (categoriesQuery.data ?? []).find((c) => c.id === categoryId)?.name ?? 'Activity';
  const catStyle = CATEGORY_STYLE[categorySlug] ?? CATEGORY_STYLE.other;

  const pickCover = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 10],
      quality: 0.78,
    });
    if (!res.canceled && res.assets[0]) setCoverUri(res.assets[0].uri);
  };

  const toggleVibe = (tag: string) => {
    setVibeTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 4 ? [...prev, tag] : prev
    );
  };

  const goToStep = (next: number) => {
    setError(null);
    setStep(next);
    if (next > maxReachedStep) setMaxReachedStep(next);
  };

  const handleNext = () => {
    setError(null);
    if (step === 0 && !categoryId) {
      setError('Choose an activity category so people can discover your plan.');
      return;
    }
    if (step === 1) {
      const dt = combineLocalDateTime(dateStr, timeStr);
      if (!dt || dt.getTime() < Date.now() - 60_000) {
        setError('Pick a future date and time.');
        return;
      }
    }
    if (step === 2 && !venueName.trim() && !area.trim()) {
      setError('Add a venue or area so people know where to meet.');
      return;
    }
    goToStep(Math.min(STEPS.length - 1, step + 1));
  };

  const handlePublish = async () => {
    setError(null);
    const startDate = combineLocalDateTime(dateStr, timeStr);
    if (!startDate || startDate.getTime() < Date.now() - 60_000) {
      setError('Choose a valid future date and time.');
      setStep(1);
      return;
    }

    const parsed = createPlanSchema.safeParse({
      category_id: categoryId,
      title: title.trim() || `${selectedCategoryName} plan`,
      description: description.trim(),
      starts_at: startDate.toISOString(),
      venue_name: venueName.trim() || area.trim() || city,
      address: address.trim() || null,
      meeting_point: area.trim() || null,
      city,
      latitude: lat,
      longitude: lng,
      estimated_budget_minor: budgetMinor,
      currency: profile?.currency ?? 'INR',
      max_participants: maxParticipants,
      min_age: null,
      max_age: null,
      gender_preference: 'any',
      preferred_group_size: maxParticipants === 2 ? 'individual' : 'small_group',
      visibility: 'public',
      join_mode: joinMode,
      is_public_place: true,
      status: 'open',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPlan(parsed.data);

      // Optional cover image upload to existing storage bucket (non-fatal)
      let coverUrl: string | null = null;
      if (coverUri) {
        try {
          const resp = await fetch(coverUri);
          const blob = await resp.blob();
          const path = `${user.id}/plan-${created.id}-${Date.now()}.jpg`;
          const { error: upErr } = await supabase.storage
            .from('avatars')
            .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
          if (!upErr) {
            coverUrl = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
          }
        } catch {
          // Proceed cleanly without cover photo
        }
      }

      // Persist optional vibe tags, cover, area & event link safely
      try {
        await supabase
          .from('plans')
          .update({
            area: area.trim() || null,
            vibe_tags: vibeTags,
            ...(coverUrl ? { cover_image_url: coverUrl } : {}),
            ...(params.eventId ? { event_id: params.eventId } : {}),
          })
          .eq('id', created.id);
      } catch {
        // Core plan saved cleanly even if migration 0006 isn't applied yet
      }

      queryClient.invalidateQueries({ queryKey: ['explore-plans'] });
      queryClient.invalidateQueries({ queryKey: ['my-plans', user.id] });
      const createdId = created.id;
      await resetForm();
      router.push(`/plans/${createdId}?from=created` as never);
    } catch (e) {
      setError(normalizeError(e));
    } finally {
      setSubmitting(false);
    }
  };

  const formattedDate = (() => {
    const dt = combineLocalDateTime(dateStr, timeStr);
    return dt ? format(dt, 'EEE, d MMM · h:mm a') : `${dateStr} · ${timeStr}`;
  })();

  return (
    <Screen scroll maxWidth={660} contentContainerStyle={styles.container}>
      <View style={{ gap: spacing.md }}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.text }]}>Create a plan</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Draft saves automatically · 5 quick steps
            </Text>
          </View>
          <Badge label={`${step + 1} / ${STEPS.length}`} tone="accent" />
        </View>

        <View accessibilityRole="tablist" style={styles.stepStrip}>
          {STEPS.map((label, idx) => {
            const active = idx === step;
            const done = idx < step;
            const reachable = idx <= maxReachedStep;
            return (
              <Pressable
                key={label}
                disabled={!reachable}
                onPress={() => goToStep(idx)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active, disabled: !reachable }}
                style={[styles.stepCol, Platform.OS === 'web' && reachable ? ({ cursor: 'pointer' } as ViewStyle) : null]}
              >
                <View style={[styles.bar, { backgroundColor: active || done ? theme.primary : theme.borderStrong, opacity: done ? 0.55 : 1 }]} />
                <Text style={[typography.micro, { color: active ? theme.text : theme.textMuted }]} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* STEP 1 — WHAT ARE WE DOING? */}
      {step === 0 ? (
        <Card style={styles.sectionCard}>
          <Text style={[typography.hero, { color: theme.text }]}>What are we doing?</Text>
          <Input
            label="Plan name"
            placeholder="e.g. Saturday Night Bowling, Sunday Coffee Run"
            value={title}
            onChangeText={setTitle}
            hint="Leave blank to auto-name from the activity."
          />
          <View style={{ gap: 8 }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>Pick an activity *</Text>
            <View style={styles.wrap}>
              {(categoriesQuery.data ?? []).map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.name}
                  selected={categoryId === cat.id}
                  onPress={() => {
                    setCategoryId(cat.id);
                    setCategorySlug(cat.slug);
                    setError(null);
                    if (!title.trim()) setTitle(`${cat.name} plan`);
                  }}
                />
              ))}
            </View>
          </View>
        </Card>
      ) : null}

      {/* STEP 2 — WHEN? */}
      {step === 1 ? (
        <Card style={styles.sectionCard}>
          <Text style={[typography.hero, { color: theme.text }]}>When is it happening?</Text>
          <View style={styles.wrap}>
            {datePresets.map((p) => (
              <Chip key={p.label} label={p.label} selected={dateStr === p.value} onPress={() => setDateStr(p.value)} />
            ))}
          </View>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <DatePicker label="Date" value={dateStr} onChange={setDateStr} minimumDate={new Date()} />
            </View>
            <View style={{ flex: 1 }}>
              <TimePicker label="Start time" value={timeStr} onChange={setTimeStr} />
            </View>
          </View>
          <View style={styles.wrap}>
            {TIME_PRESETS.map((t) => (
              <Chip key={t.value} label={t.label} selected={timeStr === t.value} onPress={() => setTimeStr(t.value)} />
            ))}
          </View>
        </Card>
      ) : null}

      {/* STEP 3 — WHERE? */}
      {step === 2 ? (
        <Card style={styles.sectionCard}>
          <Text style={[typography.hero, { color: theme.text }]}>Where should we meet?</Text>
          <View style={styles.wrap}>
            {['Hyderabad', 'Pune', 'Bengaluru', 'Mumbai', 'Delhi NCR', 'Chennai'].map((c) => (
              <Chip key={c} label={c} selected={city === c} onPress={() => setCity(c)} />
            ))}
          </View>
          {localities.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>Popular neighbourhoods</Text>
              <View style={styles.wrap}>
                {localities.map((a) => (
                  <Chip key={a} label={a} selected={area === a} onPress={() => setArea(a)} />
                ))}
              </View>
            </View>
          ) : null}
          <Input
            label="Venue or meeting point *"
            placeholder="e.g. Third Wave Coffee, Viman Nagar"
            value={venueName}
            onChangeText={setVenueName}
            leftIcon="location-outline"
          />
        </Card>
      ) : null}

      {/* STEP 4 — WHO CAN JOIN? */}
      {step === 3 ? (
        <Card style={styles.sectionCard}>
          <Text style={[typography.hero, { color: theme.text }]}>Who can join?</Text>
          <NumberStepper
            label="Spots open for others"
            hint={`Total group size including you: ${maxParticipants}`}
            value={extraPeople}
            onChange={(v) => setExtraPeople(v ?? 1)}
            min={1}
            max={30}
          />
          <View style={{ gap: 8 }}>
            <Text style={[typography.captionStrong, { color: theme.text }]}>Estimated cost per person</Text>
            <View style={styles.wrap}>
              {BUDGET_PRESETS.map((b) => (
                <Chip key={b.label} label={b.label} selected={budgetMinor === b.minor} onPress={() => setBudgetMinor(b.minor)} />
              ))}
            </View>
          </View>
          <View style={{ gap: 10 }}>
            <OptionCard
              title="Request approval"
              description="Review interested people before they join your group chat."
              icon="hand-left-outline"
              selected={joinMode === 'approval'}
              onPress={() => setJoinMode('approval')}
            />
            <OptionCard
              title="Instant join"
              description="Anyone eligible joins straight in and unlocks chat right away."
              icon="flash-outline"
              selected={joinMode === 'instant'}
              onPress={() => setJoinMode('instant')}
            />
          </View>
        </Card>
      ) : null}

      {/* STEP 5 — DETAILS, COVER, VIBE & LIVE PREVIEW */}
      {step === 4 ? (
        <View style={{ gap: spacing.lg }}>
          <Card style={styles.sectionCard}>
            <Text style={[typography.hero, { color: theme.text }]}>Add vibe & preview</Text>
            <Pressable
              onPress={pickCover}
              style={[styles.coverPicker, { backgroundColor: catStyle.bg, borderColor: theme.borderStrong }]}
            >
              {coverUri ? (
                <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <Ionicons name="image-outline" size={28} color={catStyle.fg} />
                  <Text style={[typography.captionStrong, { color: catStyle.fg }]}>
                    Add optional cover image
                  </Text>
                </View>
              )}
            </Pressable>

            <Input
              label="Short description (optional)"
              placeholder="Share the vibe, plan, or what to bring..."
              value={description}
              onChangeText={setDescription}
              multiline
            />

            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>Vibe tags (up to 4)</Text>
              <View style={styles.wrap}>
                {VIBE_OPTIONS.map((tag) => (
                  <Chip key={tag} label={tag} selected={vibeTags.includes(tag)} onPress={() => toggleVibe(tag)} />
                ))}
              </View>
            </View>
          </Card>

          {/* Live Editorial Preview Card */}
          <Card style={{ gap: spacing.sm, borderColor: theme.primary, borderWidth: 1 }}>
            <View style={styles.wrap}>
              <Badge label={selectedCategoryName} tone="neutral" />
              <Badge label={joinMode === 'instant' ? 'Instant Join' : 'Approval'} tone="accent" />
              <Badge label={`${maxParticipants} total`} tone="info" />
            </View>
            <Text style={[typography.h1, { color: theme.text }]}>
              {title.trim() || `${selectedCategoryName} plan`}
            </Text>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>
              {formattedDate} · {venueName || area || city}, {city}
            </Text>
            <Text style={[typography.captionStrong, { color: theme.primary }]}>
              {budgetMinor > 0 ? `Est. ${formatMinorCurrency(budgetMinor, profile?.currency ?? 'INR')} / person` : 'Free outing'}
            </Text>
            {vibeTags.length > 0 ? (
              <View style={styles.wrap}>
                {vibeTags.map((v) => <Badge key={v} label={v} tone="neutral" />)}
              </View>
            ) : null}
          </Card>
        </View>
      ) : null}

      {error ? (
        <View
          accessibilityRole="alert"
          style={[styles.errorBox, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}
        >
          <Ionicons name="alert-circle" size={18} color={theme.error} />
          <Text style={[typography.captionStrong, { color: theme.error, flex: 1 }]}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.footerRow}>
        {step > 0 ? (
          <Button title="Back" variant="outline" icon="arrow-back" onPress={() => goToStep(step - 1)} style={{ flex: 1 }} />
        ) : (
          <Button title="Clear draft" variant="ghost" onPress={resetForm} />
        )}
        {step < STEPS.length - 1 ? (
          <Button title="Continue" icon="arrow-forward" onPress={handleNext} style={{ flex: 1.5 }} />
        ) : (
          <Button title="Publish Plan" icon="checkmark-circle" loading={submitting} onPress={handlePublish} style={{ flex: 1.5 }} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.lg, paddingBottom: 112 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  stepStrip: { flexDirection: 'row', gap: 6 },
  stepCol: { flex: 1, gap: 6 },
  bar: { height: 4, borderRadius: 2 },
  sectionCard: { gap: spacing.lg },
  row2: { flexDirection: 'row', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  coverPicker: {
    height: 150,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  footerRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
});
