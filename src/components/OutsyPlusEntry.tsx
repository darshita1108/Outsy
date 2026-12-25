// Reusable OUTSY Plus entry points so pricing & subscription controls are always easy to find
// without cluttering discovery cards.

import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getRegionalConfig, isIntroOfferEligible } from '../lib/monetizationEngine';
import { useMonetizationStore } from '../store/monetizationStore';
import { useTheme } from '../store/themeStore';
import { fontFamilies, radius, shadows, spacing, typography } from '../theme/tokens';

/** Compact editorial pill for Discover headers (Social & Date) */
export function OutsyPlusHeaderPill() {
  const router = useRouter();
  const theme = useTheme();
  const region = useMonetizationStore((s) => s.region);
  const introOfferUsed = useMonetizationStore((s) => s.introOfferUsed);
  const tier = useMonetizationStore((s) => s.getEffectiveTier());

  const cfg = getRegionalConfig(region);
  const introEligible = isIntroOfferEligible({ region, hasUsedIntroBefore: introOfferUsed });
  const startLabel =
    tier === 'outsy_plus'
      ? 'Plus'
      : introEligible && cfg.introOffer
      ? cfg.introOffer.displayPrice
      : cfg.prices.monthly.displayPrice;

  const isDark = theme.mode === 'dark';
  const pillBg =
    tier === 'outsy_plus' ? (isDark ? '#213025' : '#DCE6D9') : isDark ? '#3B282A' : '#EEDBD7';
  const pillBorder =
    tier === 'outsy_plus'
      ? isDark
        ? 'rgba(220, 230, 217, 0.3)'
        : '#B8CEB2'
      : isDark
      ? 'rgba(238, 219, 215, 0.32)'
      : '#D8A9A7';
  const pillFg = isDark ? '#FAF6F1' : '#242120';

  return (
    <Pressable
      onPress={() => router.push((tier === 'outsy_plus' ? '/plus/manage' : '/plus') as never)}
      accessibilityRole="button"
      accessibilityLabel={
        tier === 'outsy_plus'
          ? 'Manage OUTSY Plus subscription'
          : `See OUTSY Plus pricing starting at ${startLabel}`
      }
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: pillBg,
          borderColor: pillBorder,
          opacity: pressed ? 0.85 : 1,
        },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      <Ionicons
        name={tier === 'outsy_plus' ? 'checkmark-circle' : 'sparkles'}
        size={13}
        color={tier === 'outsy_plus' ? theme.success : theme.coral}
      />
      <Text style={[styles.pillText, { color: pillFg }]}>
        {tier === 'outsy_plus' ? 'Plus' : `Plus · ${startLabel}`}
      </Text>
    </Pressable>
  );
}

/** High-visibility editorial card placed near the top of Profile & Date Profile */
export function OutsyPlusPromoCard() {
  const router = useRouter();
  const theme = useTheme();
  const region = useMonetizationStore((s) => s.region);
  const introOfferUsed = useMonetizationStore((s) => s.introOfferUsed);
  const tier = useMonetizationStore((s) => s.getEffectiveTier());

  const cfg = getRegionalConfig(region);
  const introEligible = isIntroOfferEligible({ region, hasUsedIntroBefore: introOfferUsed });
  const monthlyPrice =
    introEligible && cfg.introOffer ? cfg.introOffer.displayPrice : cfg.prices.monthly.displayPrice;
  const annualMonthly = cfg.prices.annual.monthlyEquivalentDisplay;

  const isDark = theme.mode === 'dark';
  const cardBg = tier === 'outsy_plus' ? (isDark ? '#213025' : '#DCE6D9') : isDark ? '#322223' : '#242120';
  const primaryFg = tier === 'outsy_plus' ? theme.text : '#FAF6F1';
  const secondaryFg = tier === 'outsy_plus' ? theme.textSecondary : 'rgba(250, 246, 241, 0.78)';
  const borderColor =
    tier === 'outsy_plus'
      ? isDark
        ? 'rgba(220, 230, 217, 0.25)'
        : '#B8CEB2'
      : 'rgba(238, 219, 215, 0.22)';

  return (
    <Pressable
      onPress={() => router.push((tier === 'outsy_plus' ? '/plus/manage' : '/plus') as never)}
      accessibilityRole="button"
      accessibilityLabel={
        tier === 'outsy_plus'
          ? 'Manage OUTSY Plus subscription'
          : `Upgrade to OUTSY Plus starting from ${monthlyPrice} per month`
      }
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: cardBg, borderColor, opacity: pressed ? 0.92 : 1 },
        shadows.card,
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as ViewStyle) : null,
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardTitleRow}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: tier === 'outsy_plus' ? theme.surface : 'rgba(231, 121, 93, 0.22)' },
            ]}
          >
            <Ionicons
              name={tier === 'outsy_plus' ? 'checkmark-circle' : 'sparkles'}
              size={18}
              color={tier === 'outsy_plus' ? theme.success : '#E7795D'}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: primaryFg }]}>
              {tier === 'outsy_plus' ? 'OUTSY Plus · Active' : 'OUTSY Plus'}
            </Text>
            <Text style={[typography.micro, { color: secondaryFg }]}>
              {tier === 'outsy_plus'
                ? `${cfg.limits.outsy_plus.socialJoinRequestsPer7d} Social & ${cfg.limits.outsy_plus.dateInterestsPer7d} Date requests/wk · Travel Mode`
                : `From ${monthlyPrice}/mo · ${annualMonthly} on annual`}
            </Text>
          </View>
        </View>
        <View
          style={[
            styles.ctaPill,
            { backgroundColor: tier === 'outsy_plus' ? theme.primary : '#FAF6F1' },
          ]}
        >
          <Text
            style={[
              styles.ctaText,
              { color: tier === 'outsy_plus' ? theme.primaryText : '#242120' },
            ]}
          >
            {tier === 'outsy_plus' ? 'Manage' : 'See Plans'}
          </Text>
        </View>
      </View>

      {tier !== 'outsy_plus' ? (
        <View style={styles.perksRow}>
          <Text style={[styles.perkText, { color: secondaryFg }]}>
            {`${cfg.prices.monthly.displayPrice}/mo · ${cfg.prices.quarterly.displayPrice}/3mo · ${cfg.prices.annual.displayPrice}/yr`}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={secondaryFg} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 38,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  pillText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 12,
    letterSpacing: -0.1,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md + 2,
    gap: 10,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: fontFamilies.serifBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  ctaPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.full,
    flexShrink: 0,
  },
  ctaText: {
    fontFamily: fontFamilies.bodyBold,
    fontSize: 12,
  },
  perksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(250, 246, 241, 0.12)',
  },
  perkText: {
    fontFamily: fontFamilies.bodyMed,
    fontSize: 11.5,
  },
});
