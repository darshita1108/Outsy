// Contextual, non-manipulative OUTSY Plus Upgrade Modal (always dismissible).
// Explains exact usage & rolling 7-day reset date without dark patterns or fake urgency.

import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Button } from './ui';
import { getHeadlinePricing, getRegionalConfig } from '../lib/monetizationEngine';
import { useMonetizationStore } from '../store/monetizationStore';
import { useTheme } from '../store/themeStore';
import { radius, spacing, typography } from '../theme/tokens';

export function QuotaPaywallModal() {
  const router = useRouter();
  const theme = useTheme();
  const ctx = useMonetizationStore((s) => s.paywallContext);
  const close = useMonetizationStore((s) => s.closePaywall);
  const region = useMonetizationStore((s) => s.region);
  const introOfferUsed = useMonetizationStore((s) => s.introOfferUsed);
  const checkQuota = useMonetizationStore((s) => s.checkQuota);

  if (!ctx.visible || !ctx.metric) return null;

  const cfg = getRegionalConfig(region);
  const headline = getHeadlinePricing(region, introOfferUsed);
  const quota =
    ctx.metric === 'social_join_requests' ||
    ctx.metric === 'date_interests' ||
    ctx.metric === 'rewind_skips'
      ? checkQuota(ctx.metric)
      : null;

  const copyMap: Record<string, { title: string; message: string }> = {
    social_join_requests: {
      title: 'Your next plan is waiting.',
      message: `You've used all ${cfg.limits.free.socialJoinRequestsPer7d} free join requests this week. Upgrade to OUTSY Plus for ${cfg.limits.outsy_plus.socialJoinRequestsPer7d}/week.`,
    },
    date_interests: {
      title: "Don't miss your next connection.",
      message: `You've used all ${cfg.limits.free.dateInterestsPer7d} free Date Interests this week. Upgrade to OUTSY Plus for ${cfg.limits.outsy_plus.dateInterestsPer7d}/week.`,
    },
    active_joined_plans: {
      title: 'Ready for more plans?',
      message: `You've reached your active joined plan limit (${cfg.limits.free.activeJoinedPlans}). Upgrade to hold up to ${cfg.limits.outsy_plus.activeJoinedPlans} active plans.`,
    },
    active_created_plans: {
      title: 'Host even more experiences.',
      message: `You've reached your active created plan limit (${cfg.limits.free.activeCreatedPlans}). Upgrade for up to ${cfg.limits.outsy_plus.activeCreatedPlans}.`,
    },
    saved_plans: {
      title: 'Save unlimited plans.',
      message: `Free includes ${cfg.limits.free.savedPlans} saved plans. Upgrade to OUTSY Plus for unlimited saves.`,
    },
    rewind_skips: {
      title: 'Want another look?',
      message: `You've used your free rewind for this week. Upgrade to OUTSY Plus for ${cfg.limits.outsy_plus.rewindSkipsPer7d} rewinds/week.`,
    },
    travel_mode: {
      title: 'Your next city is waiting.',
      message: 'Explore plans in other cities before you travel with OUTSY Plus.',
    },
    advanced_filters: {
      title: 'Unlock advanced filters.',
      message: 'Fine-tune discovery across Social & Date modes with OUTSY Plus.',
    },
    boost: {
      title: 'Boost your plan.',
      message: 'Give your active plan extra eligible placement for 24 hours. Plus includes 1 Boost every month.',
    },
  };

  const copy = copyMap[ctx.metric] ?? copyMap.social_join_requests;

  return (
    <Modal visible={ctx.visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={[styles.backdrop, { backgroundColor: theme.overlay }]} onPress={close}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <View style={[styles.iconOrb, { backgroundColor: theme.blush }]}>
            <Ionicons name="sparkles" size={24} color={theme.coral} />
          </View>
          <Text style={[typography.h1, { color: theme.text, textAlign: 'center' }]}>
            {copy.title}
          </Text>
          <Text style={[typography.body, { color: theme.textSecondary, textAlign: 'center' }]}>
            {copy.message}
          </Text>

          {quota?.nextResetAtIso ? (
            <View style={[styles.resetPill, { backgroundColor: theme.surfaceMuted }]}>
              <Text style={[typography.micro, { color: theme.textMuted }]}>
                {`Free allowance resets ${format(new Date(quota.nextResetAtIso), 'EEE, d MMM · h:mm a')}`}
              </Text>
            </View>
          ) : null}

          <View style={{ width: '100%', gap: 8, marginTop: 4 }}>
            <Button
              title={`See OUTSY Plus · ${headline.entryCtaLabel}`}
              size="lg"
              onPress={() => {
                close();
                router.push('/plus' as never);
              }}
            />
            <Button title="Not now" variant="ghost" onPress={close} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  sheet: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  iconOrb: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  resetPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full },
});
