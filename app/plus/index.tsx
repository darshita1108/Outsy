import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Button, Card, Chip, Screen } from '../../src/components/ui';
import {
  getRegionalConfig,
  isIntroOfferEligible,
  selectCompliantProvider,
  type BillingInterval,
  type RegionCode,
} from '../../src/lib/monetizationEngine';
import {
  getActivePlatform,
  getProviderDisplayName,
  initiateCompliantCheckout,
  isProviderLiveConfigured,
} from '../../src/services/paymentService';
import { useAuthStore } from '../../src/store/authStore';
import { useMonetizationStore } from '../../src/store/monetizationStore';
import { useTheme } from '../../src/store/themeStore';
import { Alert } from '../../src/lib/alert';
import { fontFamilies, radius, spacing, typography } from '../../src/theme/tokens';

const INTERVALS: BillingInterval[] = ['monthly', 'quarterly', 'annual'];
const REGION_CHIPS: RegionCode[] = ['IN', 'US', 'GB', 'EU', 'CA', 'DEFAULT'];

export default function OutsyPlusScreen() {
  const router = useRouter();
  const theme = useTheme();
  const userId = useAuthStore((s) => s.user?.id) ?? 'local-user-me';
  const m = useMonetizationStore();
  const [selected, setSelected] = useState<BillingInterval>('annual');
  const [busy, setBusy] = useState(false);

  const cfg = useMemo(() => getRegionalConfig(m.region), [m.region]);
  const tier = m.getEffectiveTier();
  const activePlatform = getActivePlatform();
  const provider = selectCompliantProvider(activePlatform, m.region);
  const liveReady = isProviderLiveConfigured(provider);
  const introEligible = isIntroOfferEligible({
    region: m.region,
    hasUsedIntroBefore: m.introOfferUsed,
  });

  const activePrice = cfg.prices[selected];
  const benefits = [
    {
      icon: 'paper-plane-outline' as const,
      title: `${cfg.limits.outsy_plus.socialJoinRequestsPer7d} Social join requests / week`,
      sub: `Up from ${cfg.limits.free.socialJoinRequestsPer7d} free per rolling 7 days`,
    },
    {
      icon: 'heart-outline' as const,
      title: `${cfg.limits.outsy_plus.dateInterestsPer7d} Date interests / week`,
      sub: `Separate quota · Up from ${cfg.limits.free.dateInterestsPer7d} free`,
    },
    {
      icon: 'calendar-outline' as const,
      title: `${cfg.limits.outsy_plus.activeJoinedPlans} active joined · ${cfg.limits.outsy_plus.activeCreatedPlans} created plans`,
      sub: `Free includes ${cfg.limits.free.activeJoinedPlans} joined & ${cfg.limits.free.activeCreatedPlans} created`,
    },
    {
      icon: 'airplane-outline' as const,
      title: 'Travel Mode & Unlimited Saved Plans',
      sub: 'Explore plans in other cities before you arrive',
    },
    {
      icon: 'options-outline' as const,
      title: 'Advanced Filters & 10 Rewinds / week',
      sub: 'Fine-tune discovery across both Social & Date',
    },
    {
      icon: 'rocket-outline' as const,
      title: '1 Monthly Plan Boost + Detailed Insights',
      sub: 'See real views, saves, requests & conversion',
    },
  ];

  const handleSubscribe = async () => {
    setBusy(true);
    try {
      const res = await initiateCompliantCheckout({
        userId,
        region: m.region,
        interval: selected,
        productId: activePrice.productId,
        idempotencyKey: `sub-${userId}-${activePrice.productId}-${Date.now()}`,
      });
      if (!res.ok) {
        if (res.mode === 'not_configured') {
          Alert.alert(
            'Sandbox environment',
            `${res.error}\n\nWant to activate a local SANDBOX subscription (no real charge) for testing?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Activate Sandbox Plus',
                onPress: () => {
                  m.activateSandboxSubscription(selected, provider);
                  router.replace('/plus/manage' as never);
                },
              },
            ]
          );
          return;
        }
        Alert.alert('Checkout unavailable', res.error || 'Please try again.');
        return;
      }
      Alert.alert('Checkout started', 'Complete authorization to activate OUTSY Plus.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll maxWidth={640} contentContainerStyle={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          style={[styles.circleBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="close" size={20} color={theme.text} />
        </Pressable>
        <Badge label={tier === 'outsy_plus' ? 'Plus Active' : 'OUTSY Plus'} tone={tier === 'outsy_plus' ? 'success' : 'accent'} />
        <Pressable onPress={() => router.push('/plus/manage' as never)} hitSlop={8}>
          <Text style={[typography.captionStrong, { color: theme.coral }]}>Manage</Text>
        </Pressable>
      </View>

      <View style={{ gap: 6, alignItems: 'center', paddingVertical: spacing.xs }}>
        <Text style={[styles.brandEyebrow, { color: theme.coral }]}>ONE SUBSCRIPTION · BOTH MODES</Text>
        <Text style={[typography.display, { color: theme.text, textAlign: 'center' }]}>
          Make more plans happen.
        </Text>
        <Text style={[typography.body, { color: theme.textMuted, textAlign: 'center', maxWidth: 420 }]}>
          Keep Free forever — or unlock extra requests, Travel Mode, advanced filters, rewinds, and a monthly Boost.
        </Text>
      </View>

      {/* Regional Pricing Selector (for QA / multi-region preview) */}
      <View style={{ gap: 6 }}>
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          {`REGION & CURRENCY · ${cfg.displayName.toUpperCase()} (${cfg.currency})`}
        </Text>
        <View style={styles.wrap}>
          {REGION_CHIPS.map((r) => (
            <Chip key={r} label={r === 'DEFAULT' ? 'Global' : r} selected={m.region === r} onPress={() => m.setRegion(r)} />
          ))}
        </View>
      </View>

      {/* Plan Cards */}
      <View style={{ gap: 10 }}>
        {INTERVALS.map((interval) => {
          const opt = cfg.prices[interval];
          const active = selected === interval;
          const showIntro = interval === 'monthly' && introEligible && cfg.introOffer;
          return (
            <Pressable
              key={interval}
              onPress={() => setSelected(interval)}
              style={[
                styles.priceCard,
                {
                  backgroundColor: active ? theme.blush : theme.surface,
                  borderColor: active ? theme.coral : theme.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={[typography.h3, { color: theme.text }]}>
                    {interval === 'monthly' ? 'Monthly' : interval === 'quarterly' ? '3 Months' : 'Annual'}
                  </Text>
                  {opt.savingsLabel ? <Badge label={opt.savingsLabel} tone="success" /> : null}
                  {showIntro ? <Badge label="Launch Offer" tone="accent" /> : null}
                </View>
                <Text style={[typography.micro, { color: theme.textSecondary }]}>
                  {showIntro && cfg.introOffer
                    ? `${cfg.introOffer.displayPrice} ${cfg.introOffer.durationLabel}, then ${opt.displayPrice}/mo`
                    : `${opt.billingLabel} · ${opt.renewalDisclosure}`}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.priceBig, { color: theme.text }]}>
                  {showIntro && cfg.introOffer ? cfg.introOffer.displayPrice : opt.displayPrice}
                </Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {opt.monthlyEquivalentDisplay}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Honest Provider & Compliance Notice */}
      <Card style={{ gap: 6, backgroundColor: theme.surfaceMuted }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name={liveReady ? 'shield-checkmark-outline' : 'flask-outline'} size={16} color={liveReady ? theme.success : theme.coral} />
          <Text style={[typography.captionStrong, { color: theme.text }]}>
            {liveReady ? getProviderDisplayName(provider) : `Sandbox Mode · ${getProviderDisplayName(provider)}`}
          </Text>
        </View>
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          {activePlatform === 'ios'
            ? 'iOS subscriptions use Apple In-App Purchase (StoreKit). External UPI links are never shown in iOS builds.'
            : activePlatform === 'android'
            ? 'Android subscriptions use Google Play Billing.'
            : m.region === 'IN'
            ? `Web (India): ${cfg.supportedWebMethods.join(', ')}. ${cfg.taxNote}`
            : `Web (${cfg.displayName}): ${cfg.supportedWebMethods.join(', ')}. ${cfg.taxNote}`}
        </Text>
        {!liveReady ? (
          <Text style={[typography.micro, { color: theme.coral }]}>
            Live merchant credentials are not configured yet — checkout runs in Sandbox preview (no real charge).
          </Text>
        ) : null}
      </Card>

      <Button
        title={
          tier === 'outsy_plus'
            ? 'Manage OUTSY Plus'
            : `Continue · ${selected === 'monthly' && introEligible && cfg.introOffer ? cfg.introOffer.displayPrice : activePrice.displayPrice}`
        }
        size="lg"
        loading={busy}
        onPress={() => (tier === 'outsy_plus' ? router.push('/plus/manage' as never) : handleSubscribe())}
      />

      {/* Benefits List */}
      <Card style={{ gap: spacing.md }}>
        <Text style={[typography.h2, { color: theme.text }]}>Everything included in Plus</Text>
        {benefits.map((b) => (
          <View key={b.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
            <View style={[styles.benefitIcon, { backgroundColor: theme.sage }]}>
              <Ionicons name={b.icon} size={17} color={theme.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyStrong, { color: theme.text }]}>{b.title}</Text>
              <Text style={[typography.micro, { color: theme.textMuted }]}>{b.sub}</Text>
            </View>
          </View>
        ))}
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          Free always keeps safety, reporting, private Date chat, Social group chats, and seeing who is interested in your plans.
        </Text>
      </Card>

      {/* Boost Packs */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.h3, { color: theme.text }]}>One-time Plan Boost packs</Text>
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          Give an active plan extra eligible placement for 24 hours. Does not bypass filters or safety rules.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {cfg.boostPacks.map((pack) => (
            <Pressable
              key={pack.packId}
              onPress={() => {
                Alert.alert(
                  `Get ${pack.quantity} Boost${pack.quantity === 1 ? '' : 's'}`,
                  liveReady
                    ? `Proceed to checkout (${pack.displayPrice})`
                    : `Sandbox mode: add ${pack.quantity} test Boost credit${pack.quantity === 1 ? '' : 's'} (${pack.displayPrice}, no real charge)?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: liveReady ? 'Buy' : 'Add Sandbox',
                      onPress: () => m.grantSandboxBoostPack(pack.packId, pack.quantity, pack.displayPrice, provider),
                    },
                  ]
                );
              }}
              style={[styles.boostTile, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
            >
              <Text style={[typography.bodyStrong, { color: theme.text }]}>
                {`${pack.quantity}×`}
              </Text>
              <Text style={[typography.captionStrong, { color: theme.coral }]}>
                {pack.displayPrice}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {/* Restore & Legal Disclosures */}
      <View style={{ alignItems: 'center', gap: 8, paddingBottom: spacing.xl }}>
        <Button
          title="Restore Purchases"
          variant="ghost"
          size="sm"
          onPress={() => {
            const res = m.restoreSandboxPurchases();
            Alert.alert('Restore Purchases', res.message);
          }}
        />
        <Text style={[typography.micro, { color: theme.textMuted, textAlign: 'center', maxWidth: 420 }]}>
          {`${activePrice.renewalDisclosure} Cancel anytime through your App Store, Play Store, or account settings. Existing plans and chats remain accessible even if Plus expires.`}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  circleBtn: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  brandEyebrow: { fontFamily: fontFamilies.bodyBold, fontSize: 11, letterSpacing: 1.1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  priceCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: spacing.lg, borderRadius: radius.lg },
  priceBig: { fontFamily: fontFamilies.serifBold, fontSize: 22 },
  benefitIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  boostTile: { flex: 1, paddingVertical: spacing.md, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', gap: 2 },
});
