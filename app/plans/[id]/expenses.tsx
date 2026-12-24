import { themedStyles } from '../../../src/theme/themedStyles';
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../../src/lib/alert';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Avatar, Badge, Button, Card, Chip, EmptyState, Input, Screen } from '../../../src/components/ui';
import { fetchPlanDetail } from '../../../src/services/planService';
import {
  confirmSettlement,
  createExpense,
  deleteExpense,
  fetchPlanExpensesAndSettlements,
  getReceiptSignedUrl,
  recordSettlement,
  updateExpense,
  uploadExpenseReceipt,
} from '../../../src/services/expenseService';
import {
  calculateEqualSplits,
  calculateGroupSummary,
  calculatePercentageSplits,
  formatMinorCurrency,
  parseAmountToMinor,
  percentToBps,
  validateCustomSplits,
  type SplitAllocation,
} from '../../../src/lib/expenseEngine';
import { addYears, createExpenseSchema, parseLocalDate, startOfToday, toLocalDateString } from '../../../src/lib/validation';
import { DatePicker } from '../../../src/components/DateTimeField';
import { normalizeError } from '../../../src/lib/supabase';
import { useAuthStore } from '../../../src/store/authStore';
import { colors, spacing, typography } from '../../../src/theme/tokens';
import type { ExpenseCategory, ExpenseSplitMethod } from '../../../src/types/database';

const EXPENSE_CATS: ExpenseCategory[] = [
  'food', 'tickets', 'transport', 'accommodation', 'shopping', 'activities', 'other',
];

export default function PlanExpensesScreen() {
  const { id: planId } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();

  const [showAdd, setShowAdd] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [paidBy, setPaidBy] = useState(user?.id ?? '');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [splitMethod, setSplitMethod] = useState<ExpenseSplitMethod>('equal');
  const [notes, setNotes] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => toLocalDateString(new Date()));
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptMime, setReceiptMime] = useState('image/jpeg');
  const [saving, setSaving] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['plan-detail', planId, user?.id],
    queryFn: () => fetchPlanDetail(planId!, user?.id),
    enabled: Boolean(planId),
  });
  const expQuery = useQuery({
    queryKey: ['plan-expenses', planId],
    queryFn: () => fetchPlanExpensesAndSettlements(planId!),
    enabled: Boolean(planId),
  });

  const plan = detailQuery.data?.plan;
  const participants = detailQuery.data?.participants ?? [];
  const currency = plan?.currency ?? 'INR';
  const nameOf = (uid: string) =>
    participants.find((p) => p.user_id === uid)?.profile?.full_name || 'Member';

  const summary = useMemo(() => {
    return calculateGroupSummary(
      expQuery.data?.expenses ?? [],
      expQuery.data?.settlements ?? [],
      currency,
      participants.map((p) => p.user_id)
    );
  }, [expQuery.data, currency, participants]);

  const includedParticipants = participants.filter((p) => !excludedIds.includes(p.user_id));

  const toggleExclude = (uid: string) => {
    setExcludedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handlePickReceipt = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    });
    if (!res.canceled && res.assets[0]) {
      setReceiptUri(res.assets[0].uri);
      setReceiptMime(res.assets[0].mimeType ?? 'image/jpeg');
    }
  };

  const handleSaveExpense = async () => {
    if (!user || !planId) return;
    setSaving(true);
    try {
      const amountMinor = parseAmountToMinor(amountStr);
      const payerId = paidBy || user.id;
      const parsed = createExpenseSchema.safeParse({
        title,
        amount_minor: amountMinor,
        paid_by: payerId,
        category,
        split_method: splitMethod,
        expense_date: expenseDate,
        notes: notes || null,
      });
      if (!parsed.success) {
        Alert.alert('Check expense', parsed.error.issues[0].message);
        setSaving(false);
        return;
      }

      let splits: SplitAllocation[];
      if (splitMethod === 'equal') {
        splits = calculateEqualSplits(
          amountMinor,
          includedParticipants.map((p) => p.user_id)
        );
      } else if (splitMethod === 'custom') {
        splits = validateCustomSplits(
          amountMinor,
          includedParticipants.map((p) => ({
            user_id: p.user_id,
            share_minor: customValues[p.user_id]?.trim()
              ? parseAmountToMinor(customValues[p.user_id])
              : 0,
          }))
        );
      } else {
        splits = calculatePercentageSplits(
          amountMinor,
          includedParticipants.map((p) => ({
            user_id: p.user_id,
            percentage_bps: customValues[p.user_id]?.trim()
              ? percentToBps(customValues[p.user_id])
              : 0,
          }))
        );
      }

      let expId = editingExpenseId;
      if (editingExpenseId) {
        await updateExpense(editingExpenseId, {
          title: parsed.data.title,
          amount_minor: amountMinor,
          paid_by: payerId,
          category: parsed.data.category,
          split_method: splitMethod,
          expense_date: parsed.data.expense_date,
          notes: parsed.data.notes,
          splits,
        });
      } else {
        expId = await createExpense({
          plan_id: planId,
          title: parsed.data.title,
          amount_minor: amountMinor,
          paid_by: payerId,
          currency,
          category: parsed.data.category,
          split_method: splitMethod,
          expense_date: parsed.data.expense_date,
          notes: parsed.data.notes,
          splits,
        });
      }

      if (receiptUri && expId) {
        await uploadExpenseReceipt(planId, expId, user.id, receiptUri, receiptMime);
      }

      setEditingExpenseId(null);
      setTitle('');
      setAmountStr('');
      setNotes('');
      setExpenseDate(toLocalDateString(new Date()));
      setCustomValues({});
      setExcludedIds([]);
      setReceiptUri(null);
      setShowAdd(false);
      queryClient.invalidateQueries({ queryKey: ['plan-expenses', planId] });
      queryClient.invalidateQueries({ queryKey: ['my-expense-groups'] });
    } catch (e) {
      Alert.alert('Expense error', normalizeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.container}>
      <Card style={{ gap: 6 }}>
        <Text style={styles.muted}>Total group spending</Text>
        <Text style={styles.heroAmount}>
          {formatMinorCurrency(summary.total_spent_minor, currency)}
        </Text>
        {summary.total_pending_settlement_minor > 0 ? (
          <Badge
            label={`${formatMinorCurrency(summary.total_pending_settlement_minor, currency)} pending confirmation`}
            tone="warning"
          />
        ) : null}
        <Text style={styles.caption}>
          V1 records expenses and confirmations only — it does not process UPI or bank payments.
        </Text>
      </Card>

      <Button
        title={showAdd ? 'Close expense form' : 'Add expense'}
        icon={showAdd ? 'close' : 'add'}
        variant={showAdd ? 'outline' : 'accent'}
        onPress={() => {
          if (!paidBy && user?.id) setPaidBy(user.id);
          setShowAdd((s) => !s);
        }}
      />

      {showAdd ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>{editingExpenseId ? 'Edit expense' : 'New expense'}</Text>
          <Input label="Title" placeholder="Movie tickets & popcorn" value={title} onChangeText={setTitle} />
          <Input
            label={`Amount (${currency})`}
            placeholder="1200.00"
            keyboardType="decimal-pad"
            value={amountStr}
            onChangeText={setAmountStr}
          />
          <DatePicker
            label="Date"
            value={expenseDate}
            onChange={setExpenseDate}
            minimumDate={addYears(startOfToday(), -2)}
            maximumDate={startOfToday()}
          />
          <Text style={styles.label}>Paid by</Text>
          <View style={styles.wrap}>
            {participants.map((p) => (
              <Chip
                key={p.user_id}
                label={p.user_id === user?.id ? 'Me' : p.profile?.full_name || 'Member'}
                selected={(paidBy || user?.id) === p.user_id}
                onPress={() => setPaidBy(p.user_id)}
              />
            ))}
          </View>
          <Text style={styles.label}>Category</Text>
          <View style={styles.wrap}>
            {EXPENSE_CATS.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
            ))}
          </View>
          <Text style={styles.label}>Split method</Text>
          <View style={styles.wrap}>
            <Chip label="Equal" selected={splitMethod === 'equal'} onPress={() => setSplitMethod('equal')} />
            <Chip label="Custom" selected={splitMethod === 'custom'} onPress={() => setSplitMethod('custom')} />
            <Chip label="Percentage" selected={splitMethod === 'percentage'} onPress={() => setSplitMethod('percentage')} />
          </View>
          <Text style={styles.label}>Participants included (tap to exclude/include)</Text>
          <View style={styles.wrap}>
            {participants.map((p) => (
              <Chip
                key={p.user_id}
                label={p.user_id === user?.id ? 'Me' : p.profile?.full_name || 'Member'}
                selected={!excludedIds.includes(p.user_id)}
                onPress={() => toggleExclude(p.user_id)}
              />
            ))}
          </View>
          {splitMethod !== 'equal' ? (
            <View style={{ gap: 8 }}>
              {includedParticipants.map((p) => (
                <Input
                  key={p.user_id}
                  label={`${p.profile?.full_name || 'Member'} (${
                    splitMethod === 'percentage' ? '%' : currency
                  })`}
                  placeholder={splitMethod === 'percentage' ? '25' : '300.00'}
                  keyboardType="decimal-pad"
                  value={customValues[p.user_id] ?? ''}
                  onChangeText={(t) =>
                    setCustomValues((prev) => ({ ...prev, [p.user_id]: t }))
                  }
                />
              ))}
            </View>
          ) : null}
          <Input label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Receipt ref or details" />
          <Button
            title={receiptUri ? 'Receipt attached (change)' : 'Attach receipt (optional)'}
            variant="secondary"
            icon="camera-outline"
            size="sm"
            onPress={handlePickReceipt}
          />
          <Button title={editingExpenseId ? 'Update expense' : 'Save expense'} onPress={handleSaveExpense} loading={saving} />
        </Card>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Suggested settlements</Text>
        {summary.suggestions.length === 0 ? (
          <Text style={styles.caption}>Everyone is settled up!</Text>
        ) : (
          summary.suggestions.map((s, idx) => (
            <View key={idx} style={styles.settleRow}>
              <Text style={styles.settleText}>
                <Text style={{ fontWeight: '700' }}>{nameOf(s.from_user_id)}</Text> pays{' '}
                <Text style={{ fontWeight: '700' }}>{nameOf(s.to_user_id)}</Text>{' '}
                {formatMinorCurrency(s.amount_minor, s.currency)}
              </Text>
              {user && (user.id === s.from_user_id || user.id === s.to_user_id) ? (
                <Button
                  title={user.id === s.to_user_id ? 'Mark received' : 'Record paid'}
                  size="sm"
                  variant="secondary"
                  onPress={async () => {
                    try {
                      await recordSettlement({
                        plan_id: planId!,
                        from_user_id: s.from_user_id,
                        to_user_id: s.to_user_id,
                        amount_minor: s.amount_minor,
                        currency: s.currency,
                        method_note: user.id === s.to_user_id ? 'Confirmed by payee' : 'Logged by payer',
                      });
                      queryClient.invalidateQueries({ queryKey: ['plan-expenses', planId] });
                      queryClient.invalidateQueries({ queryKey: ['my-expense-groups'] });
                    } catch (e) {
                      Alert.alert('Settlement error', normalizeError(e));
                    }
                  }}
                />
              ) : null}
            </View>
          ))
        )}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.sectionTitle}>Balances</Text>
        {summary.balances.map((b) => (
          <View key={b.user_id} style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Avatar name={nameOf(b.user_id)} size={32} />
              <View>
                <Text style={styles.name}>{nameOf(b.user_id)}</Text>
                <Text style={styles.caption}>
                  Paid {formatMinorCurrency(b.paid_minor, currency)} · Share{' '}
                  {formatMinorCurrency(b.share_minor, currency)}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.netText,
                { color: b.net_minor > 0 ? colors.success : b.net_minor < 0 ? colors.error : colors.textMuted },
              ]}
            >
              {b.net_minor > 0 ? '+' : ''}
              {formatMinorCurrency(b.net_minor, currency)}
            </Text>
          </View>
        ))}
      </Card>

      <Text style={styles.sectionTitle}>Expense history</Text>
      {(expQuery.data?.expenses ?? []).length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="No expenses yet"
          message="Add shared bills to automatically calculate shares and optimized settlements."
        />
      ) : (
        (expQuery.data?.expenses ?? []).map((exp) => (
          <Card key={exp.id} style={{ gap: 6 }}>
            <View style={styles.rowBetween}>
              <Text style={styles.expTitle}>{exp.title}</Text>
              <Text style={styles.expAmt}>{formatMinorCurrency(exp.amount_minor, exp.currency)}</Text>
            </View>
            <Text style={styles.caption}>
              Paid by {nameOf(exp.paid_by)} · {exp.category} · {exp.split_method} ·{' '}
              {format(parseLocalDate(exp.expense_date) ?? new Date(exp.expense_date), 'd MMM')}
            </Text>
            {(exp.receipts ?? []).map((r) => (
              <Pressable
                key={r.id}
                onPress={async () => {
                  const url = await getReceiptSignedUrl(r.storage_path);
                  if (url) Linking.openURL(url);
                }}
              >
                <Badge label="View receipt" tone="info" icon="document-attach" />
              </Pressable>
            ))}
            {exp.created_by === user?.id ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  title="Edit"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setEditingExpenseId(exp.id);
                    setTitle(exp.title);
                    setAmountStr(String(exp.amount_minor / 100));
                    setPaidBy(exp.paid_by);
                    setCategory(exp.category);
                    setSplitMethod(exp.split_method);
                    setNotes(exp.notes ?? '');
                    setExpenseDate(exp.expense_date);
                    setShowAdd(true);
                  }}
                />
                <Button
                  title="Delete"
                  size="sm"
                  variant="ghost"
                  onPress={() =>
                    Alert.alert('Delete expense?', 'Balances will recalculate automatically.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                          await deleteExpense(exp.id);
                          queryClient.invalidateQueries({ queryKey: ['plan-expenses', planId] });
                          queryClient.invalidateQueries({ queryKey: ['my-expense-groups'] });
                        },
                      },
                    ])
                  }
                />
              </View>
            ) : null}
          </Card>
        ))
      )}

      {(expQuery.data?.settlements ?? []).length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={styles.sectionTitle}>Settlement audit trail</Text>
          {expQuery.data!.settlements.map((st) => (
            <View key={st.id} style={styles.settleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.caption}>
                  {nameOf(st.from_user_id)} → {nameOf(st.to_user_id)} ·{' '}
                  {formatMinorCurrency(st.amount_minor, st.currency)}
                </Text>
                <Badge
                  label={st.status}
                  tone={st.status === 'confirmed' ? 'success' : st.status === 'pending' ? 'warning' : 'error'}
                />
              </View>
              {st.status === 'pending' && st.to_user_id === user?.id ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button
                    title="Confirm"
                    size="sm"
                    onPress={async () => {
                      await confirmSettlement(st.id, 'confirmed');
                      queryClient.invalidateQueries({ queryKey: ['plan-expenses', planId] });
                    }}
                  />
                  <Button
                    title="Dispute"
                    size="sm"
                    variant="outline"
                    onPress={async () => {
                      await confirmSettlement(st.id, 'disputed');
                      queryClient.invalidateQueries({ queryKey: ['plan-expenses', planId] });
                    }}
                  />
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  container: { gap: spacing.md },
  muted: { ...typography.micro, color: colors.textMuted, textTransform: 'uppercase' },
  heroAmount: { ...typography.hero, color: colors.text },
  caption: { ...typography.caption, color: colors.textSecondary },
  sectionTitle: { ...typography.h3, color: colors.text },
  label: { ...typography.captionStrong, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  settleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  settleText: { ...typography.body, color: colors.text, flex: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { ...typography.bodyStrong, color: colors.text },
  netText: { ...typography.bodyStrong },
  expTitle: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  expAmt: { ...typography.bodyStrong, color: colors.primary },
}));
