import { themedStyles } from '../../src/theme/themedStyles';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Badge, Card, EmptyState, Screen, SectionHeader } from '../../src/components/ui';
import { fetchMyExpenseGroups } from '../../src/services/expenseService';
import {
  calculateGroupSummary,
  calculatePersonalExpenseStats,
  formatMinorCurrency,
} from '../../src/lib/expenseEngine';
import { useAuthStore } from '../../src/store/authStore';
import { colors, radius, spacing, typography } from '../../src/theme/tokens';

export default function ExpensesTabScreen() {
  const router = useRouter();
  const { user, profile } = useAuthStore();
  const currency = profile?.currency ?? 'INR';

  const groupsQuery = useQuery({
    queryKey: ['my-expense-groups', user?.id],
    queryFn: () => fetchMyExpenseGroups(user!.id),
    enabled: Boolean(user),
  });

  const stats = useMemo(() => {
    if (!user || !groupsQuery.data) return null;
    return calculatePersonalExpenseStats(
      user.id,
      groupsQuery.data.map((g: any) => ({
        currency: g.plan.currency ?? currency,
        expenses: g.expenses,
        settlements: g.settlements,
      })),
      currency
    );
  }, [user, groupsQuery.data, currency]);

  if (!user) {
    return (
      <Screen scroll maxWidth={560} contentContainerStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <EmptyState
          icon="wallet-outline"
          title="Track outing expenses together"
          message="Split bills equally, by custom amounts, or percentages with exact integer math and smart debt simplification."
          actionLabel="Sign in"
          onAction={() => router.push('/(auth)/login')}
        />
      </Screen>
    );
  }

  const groups = groupsQuery.data ?? [];
  const categories = Object.entries(stats?.by_category ?? {}).sort((a, b) => b[1] - a[1]);
  const months = Object.entries(stats?.by_month ?? {}).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Text style={styles.title}>Expenses</Text>
      <Text style={styles.sub}>
        Shared outing ledger — V1 tracks and simplifies balances. Settlements record confirmations, not external UPI transfers.
      </Text>

      <View style={styles.summaryGrid}>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>My total share</Text>
          <Text style={styles.statValue}>
            {formatMinorCurrency(stats?.total_my_share_minor ?? 0, currency)}
          </Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statLabel}>Total I paid</Text>
          <Text style={styles.statValue}>
            {formatMinorCurrency(stats?.total_i_paid_minor ?? 0, currency)}
          </Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.errorSoft, borderColor: colors.error + '55' }]}>
          <Text style={[styles.statLabel, { color: colors.error }]}>You owe</Text>
          <Text style={[styles.statValue, { color: colors.error }]}>
            {formatMinorCurrency(stats?.total_owed_minor ?? 0, currency)}
          </Text>
        </Card>
        <Card style={[styles.statCard, { backgroundColor: colors.successSoft, borderColor: colors.success + '55' }]}>
          <Text style={[styles.statLabel, { color: colors.success }]}>You are owed</Text>
          <Text style={[styles.statValue, { color: colors.success }]}>
            {formatMinorCurrency(stats?.total_receivable_minor ?? 0, currency)}
          </Text>
        </Card>
      </View>

      {categories.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.cardHeading}>Spending by category</Text>
          {categories.map(([cat, minor]) => (
            <View key={cat} style={styles.rowBetween}>
              <Text style={styles.rowLabel}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</Text>
              <Text style={styles.rowValue}>{formatMinorCurrency(minor, currency)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {months.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.cardHeading}>Monthly spending</Text>
          {months.map(([month, minor]) => (
            <View key={month} style={styles.rowBetween}>
              <Text style={styles.rowLabel}>{month}</Text>
              <Text style={styles.rowValue}>{formatMinorCurrency(minor, currency)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <SectionHeader title="Outing groups" subtitle="Tap a plan to add expenses or settle balances" />
      {groups.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No outing expense groups yet"
          message="Every plan you create or join automatically gets its own expense tracker."
          actionLabel="Explore outings"
          onAction={() => router.push('/(tabs)/explore')}
        />
      ) : (
        groups.map((g: any) => {
          const summary = calculateGroupSummary(g.expenses, g.settlements, g.plan.currency ?? currency, [user.id]);
          const myNet = summary.balances.find((b) => b.user_id === user.id)?.net_minor ?? 0;
          return (
            <Card
              key={g.plan.id}
              style={{ gap: 6 }}
              onPress={() => router.push(`/plans/${g.plan.id}/expenses`)}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.groupTitle}>{g.plan.title}</Text>
                <Badge
                  label={
                    myNet === 0
                      ? 'Settled'
                      : myNet > 0
                      ? `Owed ${formatMinorCurrency(myNet, g.plan.currency)}`
                      : `Owe ${formatMinorCurrency(-myNet, g.plan.currency)}`
                  }
                  tone={myNet === 0 ? 'neutral' : myNet > 0 ? 'success' : 'error'}
                />
              </View>
              <Text style={styles.meta}>
                {g.plan.starts_at ? format(new Date(g.plan.starts_at), 'd MMM yyyy') : ''} · Total{' '}
                {formatMinorCurrency(summary.total_spent_minor, g.plan.currency)} · {g.expenses.length}{' '}
                expense{g.expenses.length === 1 ? '' : 's'}
              </Text>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.lg },
  title: { ...typography.hero, color: colors.text },
  sub: { ...typography.caption, color: colors.textSecondary },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: { width: '48.5%', gap: 4, borderRadius: radius.lg },
  statLabel: { ...typography.micro, color: colors.textSecondary, textTransform: 'uppercase' },
  statValue: { ...typography.h2, color: colors.text },
  cardHeading: { ...typography.h3, color: colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowLabel: { ...typography.body, color: colors.textSecondary },
  rowValue: { ...typography.bodyStrong, color: colors.text },
  groupTitle: { ...typography.h3, color: colors.text, flex: 1 },
  meta: { ...typography.caption, color: colors.textSecondary },
}));
