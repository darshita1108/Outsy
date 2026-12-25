import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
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
import { OutsyPlusPromoCard } from '../../src/components/OutsyPlusEntry';
import { fetchProfileDetail } from '../../src/services/profileService';
import { deleteMyAccount, signOut } from '../../src/services/authService';
import { unblockUser } from '../../src/services/socialSafetyService';
import { calculateAgeFromDob, calculateProfileCompletion } from '../../src/lib/profileCompletion';
import { shareProfile } from '../../src/lib/share';
import { resolveImageSource } from '../../src/lib/imageSource';
import { Alert } from '../../src/lib/alert';
import { isSupabaseConfigured, normalizeError } from '../../src/lib/supabase';
import { DEMO_PEOPLE, DEMO_PLANS } from '../../src/data/demoData';
import { useAuthStore } from '../../src/store/authStore';
import { useDemoStore } from '../../src/store/demoStore';
import { useModeStore } from '../../src/store/modeStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useDateStore } from '../../src/store/dateStore';
import { useTheme, useThemeStore } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function ProfileTabScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { preference, setPreference } = useThemeStore();
  const { user, profile, reset } = useAuthStore();
  const demoEnabled = useDemoStore((s) => s.enabled);
  const mode = useModeStore((s) => s.activeMode);
  const outsee = useOutseeStore();
  const [toast, setToast] = useState<string | null>(null);
  const [blockedModalOpen, setBlockedModalOpen] = useState(false);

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

  const blockedUsersList = useMemo(() => {
    return outsee.blockedHostIds.map((id) => {
      const person = DEMO_PEOPLE.find((pItem) => pItem.id === id);
      if (person) {
        return { id, name: person.full_name, avatar: person.avatar_url ?? null, city: person.city ?? null };
      }
      const planHost = DEMO_PLANS.find((pl) => pl.host_id === id);
      if (planHost) {
        return { id, name: planHost.host_name, avatar: planHost.host_avatar_url ?? null, city: planHost.city ?? null };
      }
      const conv = Object.values(outsee.directConversations).find((c) => c.otherUserId === id);
      if (conv) {
        return { id, name: conv.otherUserName, avatar: conv.otherUserAvatar ?? null, city: null };
      }
      return { id, name: 'OUTSY Member', avatar: null, city: null };
    });
  }, [outsee.blockedHostIds, outsee.directConversations]);

  const handleUnblock = async (blockedId: string, name: string) => {
    outsee.unblockHostLocal(blockedId);
    if (user && isSupabaseConfigured && !demoEnabled) {
      await unblockUser(user.id, blockedId).catch(() => {});
    }
    flash(`Unblocked ${name}`);
  };

  const handleLogOut = () => {
    Alert.alert('Log out?', 'You can sign back in anytime without losing your saved plans or profile.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          if (user && isSupabaseConfigured) {
            await signOut().catch(() => {});
          }
          reset();
          router.replace('/(auth)/welcome');
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    if (!user || !isSupabaseConfigured || demoEnabled) {
      Alert.alert(
        'Reset local account?',
        'You are currently using a local preview session. This clears your onboarding progress and local profile data on this device.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Clear & restart',
            style: 'destructive',
            onPress: () => {
              outsee.resetOnboardingForTest();
              useDateStore.getState().resetForTest();
              reset();
              router.replace('/(auth)/welcome');
            },
          },
        ]
      );
      return;
    }

    Alert.alert(
      'Delete account permanently?',
      'This permanently removes your profile, memberships, and account data. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete permanently',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteMyAccount();
              reset();
              router.replace('/(auth)/welcome');
            } catch (e) {
              Alert.alert('Could not delete account', normalizeError(e));
            }
          },
        },
      ]
    );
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
          <Ionicons name="checkmark-circle" size={15} color={theme.success} />
          <Text style={[typography.captionStrong, { color: theme.text }]}>{toast}</Text>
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

      {/* OUTSY Plus Pricing & Subscription Card (immediately visible without scrolling) */}
      <OutsyPlusPromoCard />

      {/* Weighted Profile Completion Card (hidden politely at 100%) */}
      {completion.percent < 100 ? (
        <Card
          style={[
            styles.completionCard,
            {
              backgroundColor: theme.blush,
              borderColor: theme.mode === 'dark' ? 'rgba(216, 169, 167, 0.35)' : theme.mutedRose,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>
                Your profile is {completion.percent}% complete
              </Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                Next: Add {completion.incompleteSections[0]?.label.toLowerCase()}
              </Text>
            </View>
            <Button
              title="Complete"
              size="sm"
              onPress={() => openEditor(completion.nextSection ?? undefined)}
            />
          </View>
          <View
            style={[
              styles.progressTrack,
              {
                backgroundColor:
                  theme.mode === 'dark' ? 'rgba(250, 246, 241, 0.16)' : 'rgba(36, 33, 32, 0.14)',
              },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                { width: `${completion.percent}%`, backgroundColor: theme.primary },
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
                {isFav ? <Ionicons name="star" size={12} color={theme.success} /> : null}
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
            <Pressable onPress={() => router.push('/date-onboarding?step=6' as never)} hitSlop={8}>
              <Text style={[typography.captionStrong, { color: theme.coral }]}>Edit Date prefs</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Switch between Social and Date anytime without losing your profile or saved plans.
        </Text>
        <ModeSegmentedToggle />
      </Card>

      {/* Account & Settings (Bumble / Hinge quick access pattern) */}
      <Card style={styles.accountCard}>
        <Text style={[typography.h2, { color: theme.text, paddingHorizontal: spacing.lg, paddingTop: spacing.md }]}>
          Account &amp; Settings
        </Text>
        <Text style={[typography.micro, { color: theme.textMuted, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }]}>
          {user?.email ? `Signed in as ${user.email}` : 'Manage preferences, safety, and your session'}
        </Text>

        {/* Inline Appearance selector */}
        <View style={[styles.appearanceRow, { borderBottomColor: theme.border }]}>
          <View style={styles.accountIconBox}>
            <Ionicons name="contrast-outline" size={18} color={theme.text} />
          </View>
          <Text style={[typography.bodyMedium, { color: theme.text, flex: 1 }]}>Appearance</Text>
          <View style={[styles.themePills, { backgroundColor: theme.surfaceMuted }]}>
            {(['light', 'dark', 'system'] as const).map((opt) => {
              const active = preference === opt;
              return (
                <Pressable
                  key={opt}
                  onPress={() => setPreference(opt)}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch appearance to ${opt}`}
                  style={[
                    styles.themePill,
                    active && { backgroundColor: theme.surface, ...shadows.card },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: active ? theme.text : theme.textMuted,
                        fontFamily: active ? fontFamilies.bodySemi : fontFamilies.bodyMed,
                      },
                    ]}
                  >
                    {opt === 'light' ? 'Light' : opt === 'dark' ? 'Dark' : 'Auto'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AccountRow
          icon="sparkles-outline"
          label="OUTSY Plus & Subscription"
          sub="Manage plan limits, Travel Mode, Boosts & billing"
          onPress={() => router.push('/plus' as never)}
        />
        <AccountRow
          icon="notifications-outline"
          label="Notification settings"
          sub="Push alerts, DMs, join requests & reminders"
          onPress={() => router.push('/settings' as never)}
        />
        <AccountRow
          icon="lock-closed-outline"
          label="Privacy & visibility"
          sub="Control who sees your age, city & activity"
          onPress={() => openEditor('privacy')}
        />
        <AccountRow
          icon="heart-outline"
          label="Date mode preferences"
          sub={outsee.dateOnboardingCompleted ? 'Update dating intentions & range' : 'Set up Date mode'}
          onPress={() => router.push('/date-onboarding?step=6' as never)}
        />
        <AccountRow
          icon="people-outline"
          label="Friends & companions"
          sub="People you've connected with on OUTSY"
          onPress={() => router.push('/friends' as never)}
        />
        <AccountRow
          icon="ban-outline"
          label="Blocked users"
          sub={
            blockedUsersList.length > 0
              ? `${blockedUsersList.length} blocked user${blockedUsersList.length === 1 ? '' : 's'}`
              : 'Manage people you have blocked'
          }
          onPress={() => setBlockedModalOpen(true)}
        />
        <AccountRow
          icon="shield-checkmark-outline"
          label="Safety Centre"
          sub="Trust tips, emergency contacts & guidelines"
          onPress={() => router.push('/safety' as never)}
        />
        <AccountRow
          icon="help-circle-outline"
          label="Help & support"
          sub="FAQs, feedback & contacting our team"
          onPress={() => router.push('/help' as never)}
        />
        <AccountRow
          icon="share-outline"
          label="Share profile"
          sub="Send your OUTSY profile link to friends"
          onPress={handleShare}
        />
        <AccountRow
          icon="options-outline"
          label="All settings"
          sub="Account, security & app preferences"
          onPress={() => router.push('/settings' as never)}
          last
        />
      </Card>

      {/* Session & Destructive Controls */}
      <Card style={{ gap: spacing.sm }}>
        <Button
          title="Log out"
          variant="outline"
          icon="log-out-outline"
          onPress={handleLogOut}
        />
        <Pressable
          onPress={handleDeleteAccount}
          accessibilityRole="button"
          accessibilityLabel="Delete account"
          style={styles.deleteLink}
        >
          <Ionicons name="trash-outline" size={15} color={theme.error} />
          <Text style={[typography.captionStrong, { color: theme.error }]}>
            {user && isSupabaseConfigured && !demoEnabled ? 'Delete account' : 'Clear local data & restart'}
          </Text>
        </Pressable>
        <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
          OUTSY · v1.0.0
        </Text>
      </Card>

      {/* Blocked Users Modal */}
      <Modal
        visible={blockedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBlockedModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setBlockedModalOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.text }]}>Blocked users</Text>
              <Pressable
                onPress={() => setBlockedModalOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close blocked users"
                hitSlop={10}
                style={[styles.closeBtn, { backgroundColor: theme.surfaceMuted }]}
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Blocked people cannot message you or interact with your plans.
            </Text>

            {blockedUsersList.length === 0 ? (
              <View style={[styles.emptyBlocked, { backgroundColor: theme.surfaceMuted }]}>
                <Ionicons name="shield-checkmark-outline" size={28} color={theme.textMuted} />
                <Text style={[typography.bodyStrong, { color: theme.text }]}>No blocked users</Text>
                <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center' }]}>
                  Anyone you block from a profile, plan, or message thread will appear here.
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 10 }}>
                {blockedUsersList.map((item) => (
                  <View
                    key={item.id}
                    style={[styles.blockedRow, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                  >
                    <Avatar uri={item.avatar} name={item.name} size={40} />
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodyStrong, { color: theme.text }]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      {item.city ? (
                        <Text style={[typography.micro, { color: theme.textMuted }]}>{item.city}</Text>
                      ) : null}
                    </View>
                    <Button
                      title="Unblock"
                      variant="outline"
                      size="sm"
                      onPress={() => handleUnblock(item.id, item.name)}
                    />
                  </View>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

function AccountRow({
  icon,
  label,
  sub,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  onPress: () => void;
  last?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.accountRow,
        !last && { borderBottomWidth: 1, borderBottomColor: theme.border },
        pressed && { backgroundColor: theme.surfaceMuted },
      ]}
    >
      <View style={[styles.accountIconBox, { backgroundColor: theme.surfaceMuted }]}>
        <Ionicons name={icon} size={18} color={theme.text} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={[typography.bodyMedium, { color: theme.text }]}>{label}</Text>
        {sub ? (
          <Text style={[typography.micro, { color: theme.textMuted }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
    </Pressable>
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
  accountCard: {
    padding: 0,
    overflow: 'hidden',
    gap: 0,
  },
  appearanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  themePills: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.full,
    gap: 2,
  },
  themePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: 13,
  },
  accountIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 18, 17, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
    ...shadows.elevated,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBlocked: {
    alignItems: 'center',
    gap: 6,
    padding: spacing.xl,
    borderRadius: radius.lg,
  },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
