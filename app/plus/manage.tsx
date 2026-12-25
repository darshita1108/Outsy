import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { format } from 'date-fns';
import { Badge, Button, Card, Chip, Screen } from '../../src/components/ui';
import { getRegionalConfig } from '../../src/lib/monetizationEngine';
import { ALLOW_TESTING_SHORTCUTS } from '../../src/lib/env';
import { getManageSubscriptionUrl, getProviderDisplayName } from '../../src/services/paymentService';
import { useMonetizationStore } from '../../src/store/monetizationStore';
import { useTheme } from '../../src/store/themeStore';
import { Alert } from '../../src/lib/alert';
import { spacing, typography } from '../../src/theme/tokens';

const TRAVEL_CITIES = ['Pune', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Delhi', 'Goa'];

export default function ManageSubscriptionScreen() {
  const router = useRouter();
  const theme = useTheme();
  const m = useMonetizationStore();
  const tier = m.getEffectiveTier();
  const cfg = getRegionalConfig(m.region);
  const socialQ = m.checkQuota('social_join_requests');
  const dateQ = m.checkQuota('date_interests');
  const rewindQ = m.checkQuota('rewind_skips');
  const [note, setNote] = useState<string | null>(null);

  return (
    <Screen scroll maxWidth={640} contentContainerStyle={styles.container}>
      <View style={styles.rowBetween}>
        <Text style={[typography.display, { color: theme.text }]}>Subscription</Text>
        <Badge label={m.status.replace(/_/g, ' ')} tone={tier === 'outsy_plus' ? 'success' : 'neutral'} />
      </View>

      {note ? (
        <Card style={{ backgroundColor: theme.sage }}>
          <Text style={[typography.captionStrong, { color: theme.text }]}>{note}</Text>
        </Card>
      ) : null}

      {/* Current Plan Summary */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.h2, { color: theme.text }]}>
          {tier === 'outsy_plus' ? 'OUTSY Plus' : 'OUTSY Free'}
        </Text>
        <Text style={[typography.caption, { color: theme.textSecondary }]}>
          {tier === 'outsy_plus' && m.currentPeriodEndIso
            ? `${m.status === 'cancelled_active' ? 'Access ends' : 'Renews'} ${format(new Date(m.currentPeriodEndIso), 'd MMM yyyy')} · ${cfg.displayName} (${cfg.currency})`
            : `Free tier · ${cfg.displayName} (${cfg.currency}) limits applied`}
        </Text>
        {m.provider ? (
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            {`Provider: ${getProviderDisplayName(m.provider)}`}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          {tier === 'free' ? (
            <Button title="Upgrade to OUTSY Plus" onPress={() => router.push('/plus' as never)} />
          ) : (
            <Button title="View Plans" variant="outline" size="sm" onPress={() => router.push('/plus' as never)} />
          )}
          <Button
            title="Restore Purchases"
            variant="ghost"
            size="sm"
            onPress={() => {
              const res = m.restoreSandboxPurchases();
              setNote(res.message);
            }}
          />
        </View>
      </Card>

      {/* Rolling 7-Day Usage Quotas */}
      <Card style={{ gap: spacing.sm }}>
        <Text style={[typography.h2, { color: theme.text }]}>Weekly Quota Usage</Text>
        <QuotaRow
          label="Social join requests"
          used={socialQ.used}
          limit={socialQ.limit}
          resetIso={socialQ.nextResetAtIso}
        />
        <QuotaRow
          label="Date interests"
          used={dateQ.used}
          limit={dateQ.limit}
          resetIso={dateQ.nextResetAtIso}
        />
        <QuotaRow
          label="Rewind skips"
          used={rewindQ.used}
          limit={rewindQ.limit}
          resetIso={rewindQ.nextResetAtIso}
        />
        <View style={{ paddingTop: 4 }}>
          <Text style={[typography.captionStrong, { color: theme.text }]}>
            {`Plan Boost credits: ${m.boostCredits}`}
          </Text>
        </View>
      </Card>

      {/* Travel Mode (Plus-only) */}
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.rowBetween}>
          <Text style={[typography.h2, { color: theme.text }]}>Travel Mode</Text>
          {tier !== 'outsy_plus' ? <Badge label="Plus" tone="accent" /> : null}
        </View>
        <Text style={[typography.caption, { color: theme.textMuted }]}>
          Explore plans in another city before you arrive. Your home location stays private.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip
            label="Off (Local city)"
            selected={!m.travelModeCity}
            onPress={() => m.setTravelModeCity(null)}
          />
          {TRAVEL_CITIES.map((city) => (
            <Chip
              key={city}
              label={city}
              selected={m.travelModeCity === city}
              onPress={() => {
                const res = m.setTravelModeCity(city);
                if (!res.ok) {
                  m.openPaywall('travel_mode', 'social');
                } else {
                  setNote(`Travel Mode active: discovering plans in ${city}.`);
                }
              }}
            />
          ))}
        </View>
      </Card>

      {/* Cancellation & Sandbox Testing (Sandbox buttons automatically hidden in production builds!) */}
      {tier === 'outsy_plus' ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.h3, { color: theme.text }]}>
            {ALLOW_TESTING_SHORTCUTS ? 'Cancellation & Sandbox Testing' : 'Manage or Cancel Subscription'}
          </Text>
          <Text style={[typography.micro, { color: theme.textMuted }]}>
            Live subscriptions are cancelled via Apple App Store, Google Play, or payment provider settings.
            {ALLOW_TESTING_SHORTCUTS ? ' In Sandbox, you can test cancel/expiry safely below.' : ''}
          </Text>
          {ALLOW_TESTING_SHORTCUTS ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Button
                title="Cancel (keep until expiry)"
                variant="outline"
                size="sm"
                onPress={() => {
                  m.cancelSandboxSubscription();
                  setNote('Cancelled — Plus remains active until paid-through date.');
                }}
              />
              <Button
                title="Simulate Expiry"
                variant="danger"
                size="sm"
                onPress={() =>
                  Alert.alert('Simulate expiry?', 'Tests reverting entitlements to Free while preserving existing plans & chats.', [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Expire now',
                      style: 'destructive',
                      onPress: () => {
                        m.expireSandboxSubscription();
                        setNote('Expired — reverted to Free limits. Existing plans & chats stay intact.');
                      },
                    },
                  ])
                }
              />
            </View>
          ) : (
            <Button
              title="Open Store Subscription Settings"
              variant="outline"
              size="sm"
              onPress={() => {
                const url = m.provider ? getManageSubscriptionUrl(m.provider) : null;
                Alert.alert(
                  'Cancel Subscription',
                  url
                    ? `Manage or cancel directly in your provider settings:\n${url}`
                    : 'Manage or cancel from your App Store or Google Play Subscriptions screen.'
                );
              }}
            />
          )}
        </Card>
      ) : null}

      {/* Purchase History */}
      {m.history.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.h2, { color: theme.text }]}>Purchase History</Text>
          {m.history.map((h) => (
            <View key={h.id} style={[styles.histRow, { borderTopColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: theme.text }]}>{h.label}</Text>
                <Text style={[typography.micro, { color: theme.textMuted }]}>
                  {`${format(new Date(h.createdAtIso), 'd MMM yyyy · h:mm a')} · ${h.amountDisplay}`}
                </Text>
              </View>
              <Badge label={h.status} tone="success" />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function QuotaRow({
  label,
  used,
  limit,
  resetIso,
}: {
  label: string;
  used: number;
  limit: number | null;
  resetIso: string | null;
}) {
  const theme = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <View style={styles.rowBetween}>
        <Text style={[typography.bodyMedium, { color: theme.text }]}>{label}</Text>
        <Text style={[typography.captionStrong, { color: theme.textSecondary }]}>
          {limit == null ? `${used} used` : `${used} of ${limit} used`}
        </Text>
      </View>
      {resetIso ? (
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          {`Next slot resets ${format(new Date(resetIso), 'EEE, d MMM · h:mm a')}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, paddingBottom: 72 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: 1 },
});
