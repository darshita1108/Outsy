import React, { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Screen,
  VerificationBadges,
} from '../../src/components/ui';
import { ModeSegmentedToggle } from '../../src/components/ModeSwitcher';
import { fetchProfileDetail } from '../../src/services/profileService';
import { calculateAgeFromDob, calculateProfileCompletion } from '../../src/lib/profileCompletion';
import { shareProfile } from '../../src/lib/share';
import { resolveImageSource } from '../../src/lib/imageSource';
import { isSupabaseConfigured } from '../../src/lib/supabase';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useModeStore } from '../../src/store/modeStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function ProfileTabScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { user, profile } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const mode = useModeStore((s) => s.activeMode);
  const outsee = useOutseeStore();
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 2400);
  };

  const detailQuery = useQuery({
    queryKey: ['profile-detail', user?.id],
    queryFn: () => fetchProfileDetail(user!.id),
    enabled: Boolean(user) && isSupabaseConfigured && !demoEnabled,
  });

  const p = detailQuery.data?.profile ?? profile;
  const rp = outsee.richProfile;
  const displayName = outsee.fullName || p?.full_name || 'OUTSY Member';
  const activeCity = outsee.city || p?.city || 'Pune';
  const activeLocality = rp.locality ? `${rp.locality}, ${activeCity}` : activeCity;
  const bio = rp.bio || p?.bio || '';
  const primaryPhoto = rp.photos[0]?.uri || p?.avatar_url || null;

  const dobAge = calculateAgeFromDob(rp.dateOfBirth);
  const computedAge = dobAge ?? (p?.birth_year ? new Date().getFullYear() - p.birth_year : null);

  const interests = useMemo(() => {
    const fromLive = detailQuery.data?.interests ?? [];
    const fromLocal = [...outsee.interests, ...outsee.customInterests];
    return Array.from(new Set(fromLive.length > 0 ? fromLive : fromLocal));
  }, [detailQuery.data?.interests, outsee.interests, outsee.customInterests]);

  // Real calculated activity counts (never hardcoded fake numbers!)
  const activityStats = useMemo(() => {
    const hosted = outsee.createdPlans.filter((pl) => pl.status !== 'cancelled').length;
    const joined = Object.values(outsee.joinRequests).filter((r) => r.status === 'accepted').length;
    const upcomingHosted = outsee.createdPlans.filter(
      (pl) => pl.status !== 'cancelled' && new Date(pl.starts_at).getTime() >= Date.now()
    ).length;
    return { hosted, joined, upcoming: upcomingHosted + joined };
  }, [outsee.createdPlans, outsee.joinRequests]);

  const hasLifestyle = Boolean(
    rp.occupation ||
      rp.education ||
      rp.hometown ||
      rp.lifestyle.favouriteMusic ||
      rp.lifestyle.favouriteMovies ||
      rp.lifestyle.favouriteCuisines ||
      rp.lifestyle.travelStyle
  );

  const completion = useMemo(
    () =>
      calculateProfileCompletion({
        photoCount: rp.photos.length > 0 ? rp.photos.length : p?.avatar_url ? 1 : 0,
        hasBio: Boolean(bio.trim()),
        interestsCount: interests.length,
        promptsCount: rp.prompts.length,
        hasCity: Boolean(activeCity.trim()),
        lookingForCount: rp.lookingFor.length,
        hasLifestyleOrWork: hasLifestyle,
      }),
    [rp.photos.length, p?.avatar_url, bio, interests.length, rp.prompts.length, activeCity, rp.lookingFor.length, hasLifestyle]
  );

  const handleShare = async () => {
    const res = await shareProfile({
      id: user?.id ?? 'me',
      displayName,
      city: activeCity,
    });
    if (res === 'copied') flash('Profile link copied!');
    else if (res === 'shared') flash('Shared profile!');
  };

  const openEditor = (section?: string) => {
    router.push((section ? `/profile/edit?section=${section}` : '/profile/edit') as never);
  };

  return (
    <Screen scroll maxWidth={720} contentContainerStyle={styles.container}>
      {/* Top Header */}
      <View style={styles.topHeader}>
        <View>
          <Text style={[typography.display, { color: theme.text }]}>Profile</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {mode === 'date' ? 'Date mode active' : 'Social mode active'}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={handleShare}
            accessibilityRole="button"
            accessibilityLabel="Share profile"
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="share-outline" size={19} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/settings' as never)}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="settings-outline" size={19} color={theme.text} />
          </Pressable>
        </View>
      </View>

      {toast ? (
        <View style={[styles.toastPill, { backgroundColor: theme.sage }]}>
          <Ionicons name="checkmark-circle" size={15} color="#2E6A47" />
          <Text style={[typography.captionStrong, { color: '#242120' }]}>{toast}</Text>
        </View>
      ) : null}

      {/* Hero Profile Card */}
      <Card style={styles.heroCard}>
        <Pressable onPress={() => openEditor('photos')} style={styles.avatarWrap}>
          <Avatar uri={primaryPhoto} name={displayName} size={96} />
          <View style={[styles.cameraBadge, { backgroundColor: theme.primary }]}>
            <Ionicons name="camera" size={14} color={theme.primaryText} />
          </View>
        </Pressable>

        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={[styles.heroName, { color: theme.text }]}>
            {displayName}
            {outsee.profileVisibility.showAge && computedAge ? `, ${computedAge}` : ''}
          </Text>
          {outsee.profileVisibility.showLocation ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="location-outline" size={14} color={theme.textMuted} />
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {activeLocality}
              </Text>
            </View>
          ) : null}
          {user && (p?.phone_verified || p?.identity_verified) ? (
            <VerificationBadges
              phoneVerified={p?.phone_verified}
              identityVerified={p?.identity_verified}
            />
          ) : null}
        </View>

        {bio ? (
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center', maxWidth: 440 }]}>
            &ldquo;{bio}&rdquo;
          </Text>
        ) : (
          <Pressable onPress={() => openEditor('bio')}>
            <Text style={[typography.caption, { color: theme.coral }]}>
              + Give people a little introduction
            </Text>
          </Pressable>
        )}

        <View style={styles.heroActions}>
          <Button
            title="Edit Profile"
            icon="create-outline"
            onPress={() => openEditor()}
            style={{ flex: 1.2 }}
          />
          <Button
            title="Preview Profile"
            variant="outline"
            icon="eye-outline"
            onPress={() => router.push('/profile/preview' as never)}
            style={{ flex: 1.2 }}
          />
        </View>
      </Card>

      {/* Weighted Profile Completion Card (hidden politely at 100%) */}
      {completion.percent < 100 ? (
        <Card style={[styles.completionCard, { backgroundColor: theme.blush, borderColor: theme.mutedRose }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: '#242120' }]}>
                Your profile is {completion.percent}% complete
              </Text>
              <Text style={[typography.caption, { color: '#544E4B' }]}>
                Next: Add {completion.incompleteSections[0]?.label.toLowerCase()}
              </Text>
            </View>
            <Button
              title="Complete"
              size="sm"
              onPress={() => openEditor(completion.nextSection ?? undefined)}
            />
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${completion.percent}%`, backgroundColor: '#242120' },
              ]}
            />
          </View>
        </Card>
      ) : null}

      {/* My OUTSY Activity (real computed counts!) */}
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[typography.h2, { color: theme.text }]}>My OUTSY Activity</Text>
          <Pressable onPress={() => router.push('/(tabs)/my-plans')} hitSlop={8}>
            <Text style={[typography.captionStrong, { color: theme.coral }]}>View plans</Text>
          </Pressable>
        </View>
        <View style={styles.statsRow}>
          <StatTile value={activityStats.hosted} label="Plans Hosted" />
          <StatTile value={activityStats.joined} label="Plans Joined" />
          <StatTile value={activityStats.upcoming} label="Upcoming" />
        </View>
      </Card>

      {/* Photos Gallery */}
      <SectionCard
        title="Photos"
        onEdit={() => openEditor('photos')}
        empty={rp.photos.length === 0 && !primaryPhoto}
        emptyText="Add a photo so people can recognize you."
        emptyAction="Add photos"
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {(rp.photos.length > 0
            ? rp.photos
            : primaryPhoto
            ? [{ id: 'primary', uri: primaryPhoto, caption: 'Primary photo' }]
            : []
          ).map((photo, idx) => (
            <Pressable
              key={photo.id}
              onPress={() => openEditor('photos')}
              style={styles.photoTile}
            >
              <Image
                source={resolveImageSource(photo.uri)}
                style={styles.photoImg}
                resizeMode="cover"
              />
              {idx === 0 ? (
                <View style={styles.primaryTag}>
                  <Text style={styles.primaryTagText}>Primary</Text>
                </View>
              ) : null}
            </Pressable>
          ))}
          <Pressable
            onPress={() => openEditor('photos')}
            style={[styles.addPhotoTile, { borderColor: theme.borderStrong, backgroundColor: theme.surfaceMuted }]}
          >
            <Ionicons name="add" size={26} color={theme.textMuted} />
            <Text style={[typography.micro, { color: theme.textMuted }]}>Add</Text>
          </Pressable>
        </ScrollView>
      </SectionCard>

      {/* Get to Know Me (Prompts) */}
      <SectionCard
        title="Get to Know Me"
        onEdit={() => openEditor('prompts')}
        empty={rp.prompts.length === 0}
        emptyText="Answer a few prompts to show your personality."
        emptyAction="Add a prompt"
      >
        <View style={{ gap: spacing.sm }}>
          {rp.prompts.map((pr) => (
            <View key={pr.id} style={[styles.promptCard, { backgroundColor: theme.surfaceMuted }]}>
              <Text style={[typography.micro, { color: theme.coral }]}>{pr.question}</Text>
              <Text style={[styles.promptAnswer, { color: theme.text }]}>{pr.answer}</Text>
            </View>
          ))}
        </View>
      </SectionCard>

      {/* Things I'm Into (Interests) */}
      <SectionCard
        title="Things I'm Into"
        onEdit={() => openEditor('interests')}
        empty={interests.length === 0}
        emptyText="Add things you enjoy. You might find your people here."
        emptyAction="Pick interests"
      >
        <View style={styles.wrap}>
          {interests.map((tag) => {
            const isFav = rp.favouriteInterests.includes(tag);
            return (
              <View
                key={tag}
                style={[
                  styles.interestPill,
                  {
                    backgroundColor: isFav ? theme.sage : theme.surfaceMuted,
                    borderColor: isFav ? '#2E6A47' : 'transparent',
                    borderWidth: isFav ? 1 : 0,
                  },
                ]}
              >
                {isFav ? <Ionicons name="star" size={12} color="#2E6A47" /> : null}
                <Text style={[typography.captionStrong, { color: theme.text }]}>{tag}</Text>
              </View>
            );
          })}
        </View>
      </SectionCard>

      {/* What I'm Here For (Social Intent) */}
      <SectionCard
        title="What I'm Here For"
        onEdit={() => openEditor('looking_for')}
        empty={rp.lookingFor.length === 0}
        emptyText="Tell others what kind of plans and people you're excited to meet."
        emptyAction="Choose intents"
      >
        <View style={styles.wrap}>
          {rp.lookingFor.map((item) => (
            <Badge key={item} label={item} tone="accent" />
          ))}
        </View>
      </SectionCard>

      {/* Lifestyle & Work Details */}
      <SectionCard
        title="Lifestyle & Details"
        onEdit={() => openEditor('lifestyle')}
        empty={!hasLifestyle}
        emptyText="Add your occupation, hometown, music, or weekend vibe."
        emptyAction="Add details"
      >
        <View style={{ gap: 8 }}>
          {rp.occupation ? <DetailLine icon="briefcase-outline" text={rp.occupation} /> : null}
          {rp.education ? <DetailLine icon="school-outline" text={rp.education} /> : null}
          {rp.hometown ? <DetailLine icon="home-outline" text={`From ${rp.hometown}`} /> : null}
          {rp.languages ? <DetailLine icon="chatbubble-outline" text={rp.languages} /> : null}
          {rp.lifestyle.favouriteMusic ? (
            <DetailLine icon="musical-notes-outline" text={rp.lifestyle.favouriteMusic} />
          ) : null}
          {rp.lifestyle.favouriteCuisines ? (
            <DetailLine icon="restaurant-outline" text={rp.lifestyle.favouriteCuisines} />
          ) : null}
          {rp.lifestyle.travelStyle ? (
            <DetailLine icon="airplane-outline" text={rp.lifestyle.travelStyle} />
          ) : null}
        </View>
      </SectionCard>

      {/* Social / Date Mode Switcher */}
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[typography.h3, { color: theme.text }]}>Experience mode</Text>
          {outsee.dateOnboardingCompleted ? (
            <Pressable onPress={() => router.push('/date-onboarding')} hitSlop={8}>
              <Text style={[typography.captionStrong, { color: theme.coral }]}>Edit Date prefs</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Switch between Social and Date anytime without losing your profile or saved plans.
        </Text>
        <ModeSegmentedToggle />
      </Card>
    </Screen>
  );
}

function SectionCard({
  title,
  onEdit,
  empty,
  emptyText,
  emptyAction,
  children,
}: {
  title: string;
  onEdit: () => void;
  empty: boolean;
  emptyText: string;
  emptyAction: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.rowBetween}>
        <Text style={[typography.h2, { color: theme.text }]}>{title}</Text>
        <Pressable
          onPress={onEdit}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${title}`}
          hitSlop={10}
          style={[styles.editIconBtn, { backgroundColor: theme.surfaceMuted }]}
        >
          <Ionicons name="pencil-outline" size={15} color={theme.text} />
        </Pressable>
      </View>
      {empty ? (
        <View style={{ gap: 8, alignItems: 'flex-start' }}>
          <Text style={[typography.caption, { color: theme.textMuted }]}>{emptyText}</Text>
          <Button title={emptyAction} size="sm" variant="outline" onPress={onEdit} />
        </View>
      ) : (
        children
      )}
    </Card>
  );
}

function StatTile({ value, label }: { value: number; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.statTile, { backgroundColor: theme.surfaceMuted }]}>
      <Text style={[typography.hero, { color: theme.text }]}>{value}</Text>
      <Text style={[typography.micro, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
}

function DetailLine({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Ionicons name={icon} size={16} color={theme.textMuted} />
      <Text style={[typography.body, { color: theme.textSecondary }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 112 },
  topHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  heroCard: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    ...shadows.card,
  },
  avatarWrap: { position: 'relative' },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  heroName: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 28,
    letterSpacing: -0.4,
  },
  heroActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 4 },
  completionCard: { gap: spacing.sm, borderWidth: 1 },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(36, 33, 32, 0.14)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  editIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', gap: 8 },
  statTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    gap: 2,
  },
  photoTile: {
    width: 112,
    height: 140,
    borderRadius: radius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  photoImg: { width: '100%', height: '100%' },
  primaryTag: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(36, 33, 32, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  primaryTagText: { color: '#FAF6F1', fontSize: 10, fontFamily: fontFamilies.bodySemi },
  addPhotoTile: {
    width: 96,
    height: 140,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  promptCard: {
    padding: spacing.md,
    borderRadius: radius.lg,
    gap: 6,
  },
  promptAnswer: {
    fontFamily: fontFamilies.serifSemi,
    fontSize: 18,
    lineHeight: 24,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  interestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
});
