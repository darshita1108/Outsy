import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Badge, Button, Card, Chip, Screen } from '../../src/components/ui';
import { calculateAgeFromDob } from '../../src/lib/profileCompletion';
import { resolveImageSource } from '../../src/lib/imageSource';
import { useAuthStore } from '../../src/store/authStore';
import { useOutseeStore } from '../../src/store/outseeStore';
import { useTheme } from '../../src/store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../../src/theme/tokens';

export default function ProfilePreviewScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { profile } = useAuthStore();
  const outsee = useOutseeStore();
  const [previewMode, setPreviewMode] = useState<'social' | 'date'>('social');

  const rp = outsee.richProfile;
  const vis = outsee.profileVisibility;
  const displayName = outsee.fullName || profile?.full_name || 'OUTSY Member';
  const city = outsee.city || profile?.city || 'Pune';
  const locationLabel = rp.locality ? `${rp.locality}, ${city}` : city;
  const age = calculateAgeFromDob(rp.dateOfBirth);
  const bio = previewMode === 'date' ? outsee.datePreferences?.bio || rp.bio : rp.bio || profile?.bio || '';
  const interests = Array.from(new Set([...outsee.interests, ...outsee.customInterests]));
  const primaryPhoto = rp.photos[0]?.uri || profile?.avatar_url || null;

  const hosted = outsee.createdPlans.filter((p) => p.status !== 'cancelled').length;
  const joined = Object.values(outsee.joinRequests).filter((r) => r.status === 'accepted').length;

  return (
    <Screen scroll maxWidth={680} contentContainerStyle={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={18} color={theme.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: theme.text }]}>Profile Preview</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            How other OUTSY members see you
          </Text>
        </View>
        <Button title="Edit" size="sm" variant="outline" onPress={() => router.back()} />
      </View>

      {outsee.dateOnboardingCompleted ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="Social Profile" selected={previewMode === 'social'} onPress={() => setPreviewMode('social')} />
          <Chip label="Date Profile" selected={previewMode === 'date'} onPress={() => setPreviewMode('date')} />
        </View>
      ) : null}

      <Card style={[styles.heroCard, shadows.elevated]}>
        <Avatar uri={primaryPhoto} name={displayName} size={96} />
        <Text style={[styles.heroName, { color: theme.text }]}>
          {displayName}
          {vis.showAge && age ? `, ${age}` : ''}
        </Text>
        {vis.showLocation ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="location-outline" size={14} color={theme.textMuted} />
            <Text style={[typography.caption, { color: theme.textSecondary }]}>{locationLabel}</Text>
          </View>
        ) : null}
        {bio ? (
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center' }]}>
            {bio}
          </Text>
        ) : null}
        {previewMode === 'date' && outsee.datePreferences ? (
          <Badge label={outsee.datePreferences.intention.replace('_', ' ')} tone="accent" />
        ) : null}
      </Card>

      {rp.photos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {rp.photos.map((ph) => (
            <Image
              key={ph.id}
              source={resolveImageSource(ph.uri)}
              style={styles.photoCard}
              resizeMode="cover"
            />
          ))}
        </ScrollView>
      ) : null}

      {rp.prompts.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          {rp.prompts.map((pr) => (
            <Card key={pr.id} style={{ gap: 6, backgroundColor: theme.surfaceMuted }}>
              <Text style={[typography.micro, { color: theme.coral }]}>{pr.question}</Text>
              <Text style={[styles.promptAnswer, { color: theme.text }]}>{pr.answer}</Text>
            </Card>
          ))}
        </View>
      ) : null}

      {vis.showInterests && interests.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.h3, { color: theme.text }]}>Things I&apos;m Into</Text>
          <View style={styles.wrap}>
            {interests.map((tag) => (
              <Badge key={tag} label={tag} tone="neutral" />
            ))}
          </View>
        </Card>
      ) : null}

      {vis.showActivity && previewMode === 'social' ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.h3, { color: theme.text }]}>OUTSY Activity</Text>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>
            {hosted} Plans Hosted · {joined} Plans Joined
          </Text>
        </Card>
      ) : null}

      {vis.showLifestyle && (rp.occupation || rp.hometown || rp.lifestyle.favouriteMusic) ? (
        <Card style={{ gap: 6 }}>
          <Text style={[typography.h3, { color: theme.text }]}>About</Text>
          {rp.occupation ? <Text style={[typography.caption, { color: theme.textSecondary }]}>Work: {rp.occupation}</Text> : null}
          {rp.hometown ? <Text style={[typography.caption, { color: theme.textSecondary }]}>From: {rp.hometown}</Text> : null}
          {rp.lifestyle.favouriteMusic ? (
            <Text style={[typography.caption, { color: theme.textSecondary }]}>Music: {rp.lifestyle.favouriteMusic}</Text>
          ) : null}
        </Card>
      ) : null}

      <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center' }]}>
        Hidden fields &amp; private contact details (email, phone, DOB) never appear here.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 64 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  heroName: { fontFamily: fontFamilies.serifBold, fontSize: 28 },
  photoCard: { width: 150, height: 190, borderRadius: radius.lg },
  promptAnswer: { fontFamily: fontFamilies.serifSemi, fontSize: 18, lineHeight: 24 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
