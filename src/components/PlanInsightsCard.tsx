// Real Measured Plan Engagement Insights + One-Tap Plan Boost CTA (for plan hosts).
// Displays only actual recorded counts — never fabricates views or exposes viewer identities.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Badge, Button, Card } from './ui';
import { computePlanConversion } from '../lib/monetizationEngine';
import { useMonetizationStore } from '../store/monetizationStore';
import { useTheme } from '../store/themeStore';
import { Alert } from '../lib/alert';
import { radius, spacing, typography } from '../theme/tokens';

export function PlanInsightsCard({
  planId,
  mode,
}: {
  planId: string;
  mode: 'social' | 'date';
}) {
  const theme = useTheme();
  const m = useMonetizationStore();
  const stats = m.getPlanAnalytics(planId);
  const { requestConversionPct } = computePlanConversion(stats);
  const isPlus = m.getEffectiveTier() === 'outsy_plus';
  const boosted = m.isPlanBoosted(planId);

  const handleBoost = () => {
    const res = m.activateBoost(planId, 24);
    if (!res.ok) {
      m.openPaywall('boost', mode);
      return;
    }
    Alert.alert('Plan Boosted!', 'Your plan will receive extra eligible discovery placement for 24 hours.');
  };

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={styles.rowBetween}>
        <Text style={[typography.h3, { color: theme.text }]}>Plan Insights</Text>
        <Badge label={boosted ? 'Boosted' : isPlus ? 'Detailed' : 'Basic'} tone={boosted ? 'success' : 'neutral'} />
      </View>

      <View style={styles.metricsRow}>
        <Metric value={stats.views} label="Views" />
        <Metric value={stats.saves} label="Saves" />
        <Metric value={mode === 'date' ? stats.interests : stats.requests} label={mode === 'date' ? 'Interests' : 'Requests'} />
        <Metric value={stats.accepted} label="Accepted" />
      </View>

      {isPlus ? (
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          {`Request conversion: ${requestConversionPct}% · Confirmed: ${stats.confirmedParticipants}`}
        </Text>
      ) : (
        <Text style={[typography.micro, { color: theme.textMuted }]}>
          Upgrade to OUTSY Plus for conversion rates &amp; 1 monthly included Boost.
        </Text>
      )}

      {!boosted ? (
        <Button
          title={m.boostCredits > 0 ? `Boost Plan (${m.boostCredits} credit${m.boostCredits === 1 ? '' : 's'})` : 'Boost Plan'}
          variant="outline"
          size="sm"
          icon="rocket-outline"
          onPress={handleBoost}
        />
      ) : null}
    </Card>
  );
}

function Metric({ value, label }: { value: number; label: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.metricTile, { backgroundColor: theme.surfaceMuted }]}>
      <Text style={[typography.h2, { color: theme.text }]}>{value}</Text>
      <Text style={[typography.micro, { color: theme.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricsRow: { flexDirection: 'row', gap: 6 },
  metricTile: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md },
});
