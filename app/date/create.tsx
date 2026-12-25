import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format, addDays } from 'date-fns';
import { Badge, Button, Card, Chip, Input, Screen } from '../../src/components/ui';
import { DatePicker, TimePicker } from '../../src/components/DateTimeField';
import { AgeRangeSlider } from '../../src/components/AgeRangeSlider';
import {
  ATTRACTION_LABELS,
  clampPlanRangeWithinSaved,
  DATE_BUDGET_OPTIONS,
  DATE_PLAN_CATEGORIES,
  DATE_PRESET_INTROS,
  DATE_VIBE_OPTIONS,
  DATING_INTENTION_LABELS,
  type AttractionOption,
  type DatePlanRecord,
  type DateVibe,
  type DatingIntention,
} from '../../src/lib/dateCompatibility';
import { getActiveDateUserProfile } from '../../src/lib/dateUserHelper';
import { getPlanImageUri, resolveImageSource } from '../../src/lib/imageSource';
import { isPlanDateTimeInPast } from '../../src/lib/planMath';
import { showAlert } from '../../src/lib/alert';
import { moderateFields } from '../../src/lib/contentModeration';
import { useAuthStore } from '../../src/store/authStore';
import { useDateStore } from '../../src/store/dateStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, spacing, typography } from '../../src/theme/tokens';

const STAGE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Choose your date',
  2: 'Date details',
  3: 'Who can join',
  4: 'Preview & publish',
};

const defaultDateStr = () => format(addDays(new Date(), 1), 'yyyy-MM-dd');

export default function CreateDatePlanScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile } = useAuthStore();
  const outsee = useOutseeStore();
  const dateStore = useDateStore();

  const me = getActiveDateUserProfile({
    authUserId: user?.id,
    profile,
    outsee,
    datePrefs: dateStore.prefs,
  });

  const existingDraft = dateStore.draft;
  const [stage, setStage] = useState<1 | 2 | 3 | 4>(1);
  const [showResume, setShowResume] = useState(Boolean(existingDraft));

  const [categorySlug, setCategorySlug] = useState(existingDraft?.categorySlug ?? 'coffee-date');
  const [title, setTitle] = useState(existingDraft?.title ?? '');
  const [description, setDescription] = useState(existingDraft?.description ?? '');
  const [dateStr, setDateStr] = useState(existingDraft?.date ?? defaultDateStr());
  const [timeStr, setTimeStr] = useState(existingDraft?.time ?? '18:30');
  const [area, setArea] = useState(existingDraft?.area ?? (outsee.richProfile.locality || 'Koregaon Park'));
  const [venueName, setVenueName] = useState(existingDraft?.venueName ?? '');
  const [locationTbd, setLocationTbd] = useState(existingDraft?.locationTbd ?? false);
  const [budgetLabel, setBudgetLabel] = useState(existingDraft?.budgetLabel ?? '₹500–₹1,000');
  const [vibe, setVibe] = useState<DateVibe>(existingDraft?.vibe ?? 'chill');
  const [coverImageUrl, setCoverImageUrl] = useState(existingDraft?.coverImageUrl ?? '');
  const [planMinAge, setPlanMinAge] = useState(existingDraft?.planMinAge ?? me.preferredMinAge);
  const [planMaxAge, setPlanMaxAge] = useState(existingDraft?.planMaxAge ?? me.preferredMaxAge);
  const [eligibleGenders, setEligibleGenders] = useState<AttractionOption[]>(
    existingDraft?.eligibleGenders ?? me.interestedIn
  );
  const [intentionOverride, setIntentionOverride] = useState<DatingIntention | null>(
    existingDraft?.intentionOverride ?? (me.datingIntentions[0] ?? null)
  );
  const [discloseIntention, setDiscloseIntention] = useState(
    existingDraft?.discloseIntention ?? me.discloseIntention
  );
  const [verifiedOnly, setVerifiedOnly] = useState(existingDraft?.verifiedOnly ?? false);
  const [publishing, setPublishing] = useState(false);
  const [publishedPlan, setPublishedPlan] = useState<DatePlanRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sliderDragging, setSliderDragging] = useState(false);

  const selectedCat =
    DATE_PLAN_CATEGORIES.find((c) => c.slug === categorySlug) ?? DATE_PLAN_CATEGORIES[0];

  const resolvedCover =
    coverImageUrl ||
    getPlanImageUri({ category_slug: categorySlug, category_name: selectedCat.name, title });

  const persistDraftNow = (overrides?: Partial<{ categorySlug: string; title: string }>) => {
    dateStore.saveDraft({
      categorySlug: overrides?.categorySlug ?? categorySlug,
      categoryName: selectedCat.name,
      title: overrides?.title ?? title,
      description,
      date: dateStr,
      time: timeStr,
      area,
      venueName,
      locationTbd,
      budgetLabel,
      vibe,
      coverImageUrl: resolvedCover,
      planMinAge,
      planMaxAge,
      eligibleGenders,
      intentionOverride,
      discloseIntention,
      verifiedOnly,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectCategory = (slug: string) => {
    const def = DATE_PLAN_CATEGORIES.find((c) => c.slug === slug);
    setCategorySlug(slug);
    if (!title.trim() && def) setTitle(def.suggestedTitle);
    if (def) setBudgetLabel(def.defaultBudget);
    setCoverImageUrl('');
    setShowResume(false);
    persistDraftNow({ categorySlug: slug, title: title.trim() || def?.suggestedTitle || '' });
    setStage(2);
  };

  const validateStage2 = (): boolean => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Please add a title for your Date plan.');
      return false;
    }
    if (!dateStr || !timeStr) {
      setErrorMsg('Please select a date and time.');
      return false;
    }
    if (isPlanDateTimeInPast(dateStr, timeStr)) {
      setErrorMsg('Please choose a future date and time.');
      return false;
    }
    if (!area.trim()) {
      setErrorMsg('Please enter an approximate locality (never your exact home address).');
      return false;
    }
    return true;
  };

  const validateStage3 = (): boolean => {
    setErrorMsg(null);
    const clamped = clampPlanRangeWithinSaved(
      me.preferredMinAge,
      me.preferredMaxAge,
      planMinAge,
      planMaxAge
    );
    if (!clamped.ok) {
      setErrorMsg(clamped.error);
      return false;
    }
    if (eligibleGenders.length === 0) {
      setErrorMsg('Choose at least one preference for who can join.');
      return false;
    }
    return true;
  };

  const handlePublish = () => {
    if (publishing) return;
    if (!validateStage2()) {
      setStage(2);
      return;
    }
    if (!validateStage3()) {
      setStage(3);
      return;
    }
    const modCheck = moderateFields([title, description, area, venueName], 'date_public');
    if (!modCheck.allowed) {
      setErrorMsg(modCheck.message ?? 'Content violates OUTSY Community Guidelines.');
      setStage(2);
      return;
    }
    setPublishing(true);
    setErrorMsg(null);
    try {
      const [yy, mm, dd] = dateStr.split('-').map(Number);
      const [hh, mi] = timeStr.split(':').map(Number);
      const startsAt = new Date(yy, mm - 1, dd, hh, mi, 0, 0).toISOString();
      const nowIso = new Date().toISOString();

      const record: DatePlanRecord = {
        id: `user-date-${Date.now()}`,
        mode: 'date',
        creatorId: me.userId,
        creatorName: me.displayName,
        creatorAge: me.age,
        creatorAvatarUrl: me.avatarUrl ?? null,
        creatorVerified: me.verified,
        creatorInterests: me.interests,
        categorySlug,
        categoryName: selectedCat.name,
        title: title.trim(),
        shortDescription:
          description.trim().slice(0, 90) ||
          `A thoughtful 1-to-1 ${selectedCat.name.toLowerCase()} in ${area.trim()}.`,
        description: description.trim(),
        coverImageUrl: resolvedCover,
        galleryUrls: [resolvedCover],
        startsAt,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        city: me.city,
        area: area.trim(),
        venueName: locationTbd ? 'To be decided together' : venueName.trim() || area.trim(),
        locationTbd,
        isPrivateVenue: false,
        coords: me.coords ?? null,
        budgetLabel,
        maxAdditionalParticipants: 1,
        acceptedParticipantId: null,
        planMinAge,
        planMaxAge,
        eligibleGenders,
        intentionOverride,
        discloseIntention,
        verifiedOnly,
        vibe,
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
        revision: 1,
      };

      const res = dateStore.publishDatePlan(record);
      if (!res.ok) {
        setErrorMsg(res.error);
        showAlert('Cannot publish', res.error);
        return;
      }
      setPublishedPlan(res.plan);
    } finally {
      setPublishing(false);
    }
  };

  if (publishedPlan) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={styles.successContainer}>
        <View style={[styles.successOrb, { backgroundColor: theme.sage }]}>
          <Ionicons name="checkmark" size={38} color={theme.success} />
        </View>
        <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
          Your Date Plan is live!
        </Text>
        <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center' }]}>
          Only mutually compatible 18+ users can discover it. It&apos;s strictly 1-to-1.
        </Text>
        <Card style={{ padding: 0, overflow: 'hidden', width: '100%' }}>
          <Image source={resolveImageSource(publishedPlan.coverImageUrl)} style={styles.previewImg} resizeMode="cover" />
          <View style={{ padding: spacing.lg, gap: 6 }}>
            <Badge label={`${publishedPlan.categoryName} · 1-to-1`} tone="accent" />
            <Text style={[typography.h1, { color: theme.text }]}>{publishedPlan.title}</Text>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>
              {`${format(new Date(publishedPlan.startsAt), 'EEE, d MMM · h:mm a')} · ${publishedPlan.area}, ${publishedPlan.city}`}
            </Text>
          </View>
        </Card>
        <Button
          title="View My Plan"
          size="lg"
          onPress={() => router.replace(`/date/plans/${publishedPlan.id}` as never)}
          style={{ width: '100%' }}
        />
        <Button
          title="Back to Date Discover"
          variant="ghost"
          onPress={() => router.replace('/(date)/discover')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll scrollEnabled={!sliderDragging} maxWidth={680} contentContainerStyle={styles.container}>
      {/* Top Progress Header */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            if (stage > 1) setStage((stage - 1) as 1 | 2 | 3 | 4);
            else {
              persistDraftNow();
              router.back();
            }
          }}
          style={[styles.circleBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.micro, { color: theme.coral }]}>
            {`0${stage} / 04  ·  ${STAGE_LABELS[stage].toUpperCase()}`}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            dateStore.saveDraft(null);
            setShowResume(false);
            setTitle('');
            setDescription('');
            setStage(1);
          }}
          hitSlop={8}
        >
          <Text style={[typography.captionStrong, { color: theme.textMuted }]}>Reset</Text>
        </Pressable>
      </View>

      <View style={styles.progressRow}>
        {([1, 2, 3, 4] as const).map((s) => (
          <View
            key={s}
            style={[
              styles.progressSeg,
              {
                backgroundColor: s <= stage ? theme.primary : theme.borderStrong,
                opacity: s < stage ? 0.5 : 1,
              },
            ]}
          />
        ))}
      </View>

      {showResume && existingDraft && stage === 1 ? (
        <Card style={[styles.resumeCard, { backgroundColor: theme.blush, borderColor: theme.mutedRose }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typography.bodyStrong, { color: theme.text }]}>Resume Date plan draft?</Text>
            <Text style={[typography.caption, { color: theme.textSecondary }]} numberOfLines={1}>
              {existingDraft.title || existingDraft.categoryName}
            </Text>
          </View>
          <Button
            title="Resume"
            size="sm"
            onPress={() => {
              setShowResume(false);
              setStage(2);
            }}
          />
        </Card>
      ) : null}

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: theme.errorSoft, borderColor: theme.error }]}>
          <Ionicons name="alert-circle-outline" size={16} color={theme.error} />
          <Text style={[typography.caption, { color: theme.error, flex: 1 }]}>{errorMsg}</Text>
        </View>
      ) : null}

      {/* STAGE 1: Choose Date Experience */}
      {stage === 1 ? (
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.display, { color: theme.text }]}>What would you like to do?</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Pick a 1-to-1 date experience. We&apos;ll help you set it up in under a minute.
          </Text>
          <View style={styles.catGrid}>
            {DATE_PLAN_CATEGORIES.map((cat) => {
              const selected = categorySlug === cat.slug;
              return (
                <Pressable
                  key={cat.slug}
                  onPress={() => handleSelectCategory(cat.slug)}
                  style={[
                    styles.catCard,
                    {
                      backgroundColor: selected ? theme.blush : theme.surface,
                      borderColor: selected ? theme.coral : theme.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={cat.icon as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={selected ? theme.coral : theme.text}
                  />
                  <Text style={[typography.captionStrong, { color: theme.text, textAlign: 'center' }]}>
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* STAGE 2: Date Details */}
      {stage === 2 ? (
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.hero, { color: theme.text }]}>{selectedCat.name} details</Text>
          <Card style={{ gap: spacing.md }}>
            <Input
              label="Plan title"
              placeholder={selectedCat.suggestedTitle}
              value={title}
              onChangeText={setTitle}
            />
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Date vibe
              </Text>
              <View style={styles.wrap}>
                {DATE_VIBE_OPTIONS.map((v) => (
                  <Chip
                    key={v.key}
                    label={`${v.emoji} ${v.label}`}
                    selected={vibe === v.key}
                    onPress={() => setVibe(v.key)}
                  />
                ))}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Ready-made intro (optional — tap one)
              </Text>
              <View style={{ gap: 6 }}>
                {DATE_PRESET_INTROS.map((intro) => {
                  const selected = description === intro;
                  return (
                    <Pressable
                      key={intro}
                      onPress={() => setDescription(selected ? '' : intro)}
                      style={[
                        styles.introOption,
                        {
                          backgroundColor: selected ? theme.blush : theme.surfaceMuted,
                          borderColor: selected ? theme.coral : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: theme.text, flex: 1 }]}>
                        {intro}
                      </Text>
                      {selected ? (
                        <Ionicons name="checkmark-circle" size={16} color={theme.coral} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Input
              label="Or write your own (optional)"
              placeholder="Tell someone a little about the date you're planning..."
              value={description}
              onChangeText={setDescription}
              multiline
            />
            <DatePicker
              label="Date"
              value={dateStr}
              minimumDate={new Date()}
              onChange={setDateStr}
            />
            <TimePicker label="Time" value={timeStr} onChange={setTimeStr} />
            <Input
              label="Approximate locality (public)"
              placeholder="e.g. Koregaon Park, Baner, Bandra"
              value={area}
              onChangeText={setArea}
              hint="Public venues are recommended for first dates. Never share a private home address here."
            />
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]}>
                  Decide exact venue together
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  Pick the exact spot in private chat once confirmed.
                </Text>
              </View>
              <Switch value={locationTbd} onValueChange={setLocationTbd} />
            </View>
            {!locationTbd ? (
              <Input
                label="Venue / cafe / cinema (optional)"
                placeholder="e.g. Third Wave Coffee, Westend Mall"
                value={venueName}
                onChangeText={setVenueName}
              />
            ) : null}
            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Estimated budget (per person)
              </Text>
              <View style={styles.wrap}>
                {DATE_BUDGET_OPTIONS.map((b) => (
                  <Chip
                    key={b}
                    label={b}
                    selected={budgetLabel === b}
                    onPress={() => setBudgetLabel(b)}
                  />
                ))}
              </View>
            </View>
          </Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStage(1)} style={{ flex: 1 }} />
            <Button
              title="Continue"
              size="lg"
              onPress={() => {
                if (validateStage2()) {
                  persistDraftNow();
                  setStage(3);
                }
              }}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      ) : null}

      {/* STAGE 3: Who Can Join (Strictly 1-to-1!) */}
      {stage === 3 ? (
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.hero, { color: theme.text }]}>Who would you like to join?</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            Date plans are strictly 1-to-1 (you + 1 confirmed guest). Narrow within your saved preferences.
          </Text>
          <Card style={{ gap: spacing.md }}>
            <View style={[styles.oneToOnePill, { backgroundColor: theme.sage }]}>
              <Ionicons name="people-outline" size={16} color={theme.success} />
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Capacity fixed at 1 additional participant (1-to-1)
              </Text>
            </View>

            <AgeRangeSlider
              label="Age preference (within your saved range)"
              minBound={me.preferredMinAge}
              maxBound={me.preferredMaxAge}
              minValue={planMinAge}
              maxValue={planMaxAge}
              onDragStateChange={setSliderDragging}
              onChange={(lo, hi) => {
                setPlanMinAge(lo);
                setPlanMaxAge(hi);
              }}
            />

            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>Who can join?</Text>
              <View style={styles.wrap}>
                {(['woman', 'man', 'non_binary', 'everyone'] as AttractionOption[])
                  .filter((k) => me.interestedIn.includes('everyone') || me.interestedIn.includes(k))
                  .map((key) => {
                    const selected = eligibleGenders.includes(key);
                    return (
                      <Chip
                        key={key}
                        label={ATTRACTION_LABELS[key]}
                        selected={selected}
                        onPress={() =>
                          setEligibleGenders((prev) =>
                            key === 'everyone'
                              ? ['everyone']
                              : prev.includes(key)
                              ? prev.filter((x) => x !== key)
                              : [...prev.filter((x) => x !== 'everyone'), key]
                          )
                        }
                      />
                    );
                  })}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={[typography.captionStrong, { color: theme.text }]}>
                Connection intention for this date
              </Text>
              <View style={styles.wrap}>
                {Array.from(new Set([...me.datingIntentions, ...(me.openToIntentions ?? [])])).map((key) => (
                  <Chip
                    key={key}
                    label={DATING_INTENTION_LABELS[key]}
                    selected={intentionOverride === key}
                    onPress={() => setIntentionOverride(key)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  Show intention on this card
                </Text>
              </View>
              <Switch value={discloseIntention} onValueChange={setDiscloseIntention} />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.captionStrong, { color: theme.text }]}>
                  Verified profiles only
                </Text>
              </View>
              <Switch value={verifiedOnly} onValueChange={setVerifiedOnly} />
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Back" variant="outline" size="lg" onPress={() => setStage(2)} style={{ flex: 1 }} />
            <Button
              title="Preview"
              size="lg"
              onPress={() => {
                if (validateStage3()) {
                  persistDraftNow();
                  setStage(4);
                }
              }}
              style={{ flex: 1.5 }}
            />
          </View>
        </View>
      ) : null}

      {/* STAGE 4: Preview & Publish */}
      {stage === 4 ? (
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.hero, { color: theme.text }]}>Preview &amp; Publish</Text>
          <Text style={[typography.body, { color: theme.textMuted }]}>
            This is how your Date plan appears to mutually compatible users.
          </Text>

          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <Image source={resolveImageSource(resolvedCover)} style={styles.previewImg} resizeMode="cover" />
            <View style={{ padding: spacing.lg, gap: 8 }}>
              <View style={styles.wrap}>
                <Badge label={selectedCat.name} tone="accent" />
                <Badge
                  label={`${DATE_VIBE_OPTIONS.find((v) => v.key === vibe)?.emoji ?? ''} ${DATE_VIBE_OPTIONS.find((v) => v.key === vibe)?.label ?? 'Chill'}`}
                  tone="neutral"
                />
                <Badge label="1 spot · 1-to-1" tone="success" />
                {discloseIntention && intentionOverride ? (
                  <Badge label={DATING_INTENTION_LABELS[intentionOverride]} tone="neutral" />
                ) : null}
              </View>
              <Text style={[typography.h1, { color: theme.text }]}>{title || selectedCat.suggestedTitle}</Text>
              {description ? (
                <Text style={[typography.body, { color: theme.textSecondary }]}>{description}</Text>
              ) : null}
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {`${dateStr} at ${timeStr} · ${area}, ${me.city} · ${budgetLabel}`}
              </Text>
            </View>
          </Card>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Edit" variant="outline" size="lg" onPress={() => setStage(2)} style={{ flex: 1 }} />
            <Button
              title="Publish Date Plan"
              size="lg"
              loading={publishing}
              onPress={handlePublish}
              style={{ flex: 1.7 }}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  successContainer: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.md },
  successOrb: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progressRow: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2 },
  resumeCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, borderWidth: 1 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catCard: {
    width: '30.8%',
    minWidth: 100,
    flexGrow: 1,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  introOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    width: '100%',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  oneToOnePill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md },
  previewImg: { width: '100%', height: 220 },
});
