// ============================================================================
// OUTSY Expense & Settlement Engine
// Uses STRICT INTEGER MINOR UNITS (paise / cents) — zero floating-point drift.
// ============================================================================

export type SplitMethod = 'equal' | 'custom' | 'percentage';

export interface SplitAllocation {
  user_id: string;
  share_minor: number;
  percentage_bps?: number | null; // 10000 bps = 100.00%
}

export interface ExpenseInputItem {
  id: string;
  paid_by: string;
  amount_minor: number;
  currency: string;
  category: string;
  expense_date: string;
  is_deleted?: boolean;
  splits: SplitAllocation[];
}

export interface SettlementInputItem {
  from_user_id: string;
  to_user_id: string;
  amount_minor: number;
  currency: string;
  status: 'pending' | 'confirmed' | 'disputed' | 'voided';
}

export interface ParticipantBalance {
  user_id: string;
  paid_minor: number;
  share_minor: number;
  settled_out_minor: number;
  settled_in_minor: number;
  /** Positive = others owe this user. Negative = this user owes others. */
  net_minor: number;
}

export interface SettlementSuggestion {
  from_user_id: string;
  to_user_id: string;
  amount_minor: number;
  currency: string;
}

export interface GroupSummary {
  currency: string;
  total_spent_minor: number;
  balances: ParticipantBalance[];
  suggestions: SettlementSuggestion[];
  total_pending_settlement_minor: number;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'د.إ',
  SGD: 'S$',
};

/**
 * Safely parses a decimal currency string (e.g. "1234.50") into integer minor units (123450).
 * Never uses parseFloat * 100 arithmetic that introduces IEEE-754 drift.
 */
export function parseAmountToMinor(input: string): number {
  const cleaned = input.replace(/[₹$€£,\s]/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a valid amount with up to 2 decimal places.');
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const whole = BigInt(wholePart);
  const frac = BigInt(fracPart.padEnd(2, '0'));
  const total = whole * 100n + frac;
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Amount is too large.');
  }
  return Number(total);
}

/**
 * Formats integer minor units (e.g. 120050) to a localized display string (e.g. "₹1,200.50").
 */
export function formatMinorCurrency(
  amountMinor: number,
  currency = 'INR',
  options?: { showDecimalsIfZero?: boolean }
): string {
  if (!Number.isInteger(amountMinor)) {
    amountMinor = Math.round(amountMinor);
  }
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency.toUpperCase()} `;
  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;

  const locale = currency.toUpperCase() === 'INR' ? 'en-IN' : 'en-US';
  const wholeStr = whole.toLocaleString(locale);
  const showDecimals = options?.showDecimalsIfZero ?? frac !== 0;
  const formatted = showDecimals
    ? `${symbol}${wholeStr}.${String(frac).padStart(2, '0')}`
    : `${symbol}${wholeStr}`;

  return negative ? `-${formatted}` : formatted;
}

/**
 * Splits `totalMinor` equally across `participantIds`.
 * Any rounding remainder is distributed 1 minor unit at a time deterministically
 * (sorted by user_id or caller order) so the sum ALWAYS equals `totalMinor` exactly.
 */
export function calculateEqualSplits(
  totalMinor: number,
  participantIds: string[]
): SplitAllocation[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Expense amount must be a positive integer in minor units.');
  }
  const uniqueIds = Array.from(new Set(participantIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error('Select at least one participant to split the expense.');
  }
  const count = uniqueIds.length;
  const baseShare = Math.floor(totalMinor / count);
  const remainder = totalMinor - baseShare * count;

  return uniqueIds.map((user_id, index) => ({
    user_id,
    share_minor: baseShare + (index < remainder ? 1 : 0),
    percentage_bps: null,
  }));
}

/**
 * Validates custom unequal splits. Every entry must be >= 0 integer minor units
 * and the sum must exactly match `totalMinor`.
 */
export function validateCustomSplits(
  totalMinor: number,
  entries: Array<{ user_id: string; share_minor: number }>
): SplitAllocation[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Expense amount must be a positive integer in minor units.');
  }
  if (entries.length === 0) {
    throw new Error('Include at least one participant.');
  }
  const seen = new Set<string>();
  let sum = 0;
  for (const e of entries) {
    if (seen.has(e.user_id)) {
      throw new Error('Duplicate participant in split list.');
    }
    seen.add(e.user_id);
    if (!Number.isInteger(e.share_minor) || e.share_minor < 0) {
      throw new Error('Split amounts must be non-negative whole minor units.');
    }
    sum += e.share_minor;
  }
  if (sum !== totalMinor) {
    const diff = totalMinor - sum;
    throw new Error(
      diff > 0
        ? `Split total is short by ${diff} minor units.`
        : `Split total exceeds expense by ${Math.abs(diff)} minor units.`
    );
  }
  return entries.map((e) => ({
    user_id: e.user_id,
    share_minor: e.share_minor,
    percentage_bps: null,
  }));
}

/**
 * Calculates splits by percentage (input in basis points where 10000 = 100.00%,
 * or use `percentToBps`). Uses largest-remainder method so rounding ALWAYS sums
 * to `totalMinor` exactly.
 */
export function calculatePercentageSplits(
  totalMinor: number,
  entries: Array<{ user_id: string; percentage_bps: number }>
): SplitAllocation[] {
  if (!Number.isInteger(totalMinor) || totalMinor <= 0) {
    throw new Error('Expense amount must be a positive integer in minor units.');
  }
  if (entries.length === 0) {
    throw new Error('Include at least one participant.');
  }
  const seen = new Set<string>();
  let totalBps = 0;
  for (const e of entries) {
    if (seen.has(e.user_id)) {
      throw new Error('Duplicate participant in percentage split.');
    }
    seen.add(e.user_id);
    if (!Number.isInteger(e.percentage_bps) || e.percentage_bps < 0 || e.percentage_bps > 10000) {
      throw new Error('Percentages must be between 0% and 100%.');
    }
    totalBps += e.percentage_bps;
  }
  if (totalBps !== 10000) {
    throw new Error(
      `Percentages must add up to 100% (currently ${(totalBps / 100).toFixed(2)}%).`
    );
  }

  // Largest-remainder allocation using integer math
  const raw = entries.map((e, idx) => {
    const numerator = BigInt(totalMinor) * BigInt(e.percentage_bps);
    const floorShare = Number(numerator / 10000n);
    const remainder = Number(numerator % 10000n);
    return { user_id: e.user_id, percentage_bps: e.percentage_bps, floorShare, remainder, idx };
  });

  const allocated = raw.reduce((acc, r) => acc + r.floorShare, 0);
  let remaining = totalMinor - allocated;

  const sortedByRemainder = [...raw].sort((a, b) =>
    b.remainder !== a.remainder ? b.remainder - a.remainder : a.idx - b.idx
  );
  for (let i = 0; i < sortedByRemainder.length && remaining > 0; i++) {
    sortedByRemainder[i].floorShare += 1;
    remaining -= 1;
  }

  return raw.map((r) => ({
    user_id: r.user_id,
    share_minor: r.floorShare,
    percentage_bps: r.percentage_bps,
  }));
}

export function percentToBps(percentStr: string): number {
  const cleaned = percentStr.replace('%', '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a valid percentage (up to 2 decimal places).');
  }
  const [whole, frac = ''] = cleaned.split('.');
  return Number(BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0')));
}

/**
 * Calculates per-participant balances and minimum-cash-flow settlement suggestions.
 * Only `confirmed` settlements reduce outstanding net balances.
 * `pending` settlements are tracked separately so users never confuse logged
 * claims with confirmed repayments.
 */
export function calculateGroupSummary(
  expenses: ExpenseInputItem[],
  settlements: SettlementInputItem[],
  currency = 'INR',
  includeParticipantIds: string[] = []
): GroupSummary {
  const map = new Map<string, ParticipantBalance>();
  const ensure = (userId: string): ParticipantBalance => {
    let row = map.get(userId);
    if (!row) {
      row = {
        user_id: userId,
        paid_minor: 0,
        share_minor: 0,
        settled_out_minor: 0,
        settled_in_minor: 0,
        net_minor: 0,
      };
      map.set(userId, row);
    }
    return row;
  };

  for (const id of includeParticipantIds) ensure(id);

  let totalSpent = 0;
  for (const exp of expenses) {
    if (exp.is_deleted) continue;
    if (exp.currency.toUpperCase() !== currency.toUpperCase()) continue;
    totalSpent += exp.amount_minor;
    const payer = ensure(exp.paid_by);
    payer.paid_minor += exp.amount_minor;
    for (const s of exp.splits) {
      const member = ensure(s.user_id);
      member.share_minor += s.share_minor;
    }
  }

  let pendingMinor = 0;
  for (const st of settlements) {
    if (st.currency.toUpperCase() !== currency.toUpperCase()) continue;
    if (st.status === 'pending') {
      pendingMinor += st.amount_minor;
      continue;
    }
    if (st.status !== 'confirmed') continue;
    const sender = ensure(st.from_user_id);
    const receiver = ensure(st.to_user_id);
    sender.settled_out_minor += st.amount_minor;
    receiver.settled_in_minor += st.amount_minor;
  }

  const balances: ParticipantBalance[] = [];
  for (const b of map.values()) {
    // Paying money increases net; owing a share decreases net.
    // Sending a confirmed settlement reduces your debt (increases net).
    // Receiving a confirmed settlement reduces what you're owed (decreases net).
    b.net_minor = b.paid_minor - b.share_minor + b.settled_out_minor - b.settled_in_minor;
    balances.push(b);
  }

  balances.sort((a, b) => b.net_minor - a.net_minor);
  const suggestions = simplifyDebts(balances, currency);

  return {
    currency,
    total_spent_minor: totalSpent,
    balances,
    suggestions,
    total_pending_settlement_minor: pendingMinor,
  };
}

/**
 * Greedy minimum-cash-flow debt simplification.
 * Matches largest creditor with largest debtor iteratively until all nets are 0.
 * Deterministic ordering by amount DESC then user_id ASC.
 */
export function simplifyDebts(
  balances: Array<{ user_id: string; net_minor: number }>,
  currency = 'INR'
): SettlementSuggestion[] {
  const creditors = balances
    .filter((b) => b.net_minor > 0)
    .map((b) => ({ user_id: b.user_id, amount: b.net_minor }))
    .sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : a.user_id.localeCompare(b.user_id)));

  const debtors = balances
    .filter((b) => b.net_minor < 0)
    .map((b) => ({ user_id: b.user_id, amount: -b.net_minor }))
    .sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : a.user_id.localeCompare(b.user_id)));

  const suggestions: SettlementSuggestion[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const transfer = Math.min(c.amount, d.amount);
    if (transfer > 0) {
      suggestions.push({
        from_user_id: d.user_id,
        to_user_id: c.user_id,
        amount_minor: transfer,
        currency,
      });
    }
    c.amount -= transfer;
    d.amount -= transfer;
    if (c.amount === 0) ci += 1;
    if (d.amount === 0) di += 1;
  }

  return suggestions;
}

export interface PersonalExpenseStats {
  total_my_share_minor: number;
  total_i_paid_minor: number;
  total_owed_minor: number;
  total_receivable_minor: number;
  by_category: Record<string, number>;
  by_month: Record<string, number>;
}

/**
 * Aggregates personal expense statistics across all outing groups for a single user.
 */
export function calculatePersonalExpenseStats(
  userId: string,
  groups: Array<{
    currency: string;
    expenses: ExpenseInputItem[];
    settlements: SettlementInputItem[];
  }>,
  targetCurrency = 'INR'
): PersonalExpenseStats {
  let totalShare = 0;
  let totalPaid = 0;
  let totalOwed = 0;
  let totalReceivable = 0;
  const byCategory: Record<string, number> = {};
  const byMonth: Record<string, number> = {};

  for (const g of groups) {
    const summary = calculateGroupSummary(g.expenses, g.settlements, targetCurrency, [userId]);
    const me = summary.balances.find((b) => b.user_id === userId);
    if (me) {
      totalShare += me.share_minor;
      totalPaid += me.paid_minor;
      if (me.net_minor < 0) totalOwed += -me.net_minor;
      if (me.net_minor > 0) totalReceivable += me.net_minor;
    }

    for (const exp of g.expenses) {
      if (exp.is_deleted || exp.currency.toUpperCase() !== targetCurrency.toUpperCase()) continue;
      const mySplit = exp.splits.find((s) => s.user_id === userId);
      if (!mySplit || mySplit.share_minor <= 0) continue;
      byCategory[exp.category] = (byCategory[exp.category] ?? 0) + mySplit.share_minor;
      const monthKey = exp.expense_date.slice(0, 7); // YYYY-MM
      byMonth[monthKey] = (byMonth[monthKey] ?? 0) + mySplit.share_minor;
    }
  }

  return {
    total_my_share_minor: totalShare,
    total_i_paid_minor: totalPaid,
    total_owed_minor: totalOwed,
    total_receivable_minor: totalReceivable,
    by_category: byCategory,
    by_month: byMonth,
  };
}
