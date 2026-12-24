import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEqualSplits,
  calculateGroupSummary,
  calculatePercentageSplits,
  calculatePersonalExpenseStats,
  formatMinorCurrency,
  parseAmountToMinor,
  percentToBps,
  validateCustomSplits,
} from '../../src/lib/expenseEngine.ts';

test('parseAmountToMinor parses exact minor units without float drift', () => {
  assert.equal(parseAmountToMinor('1200'), 120000);
  assert.equal(parseAmountToMinor('1234.5'), 123450);
  assert.equal(parseAmountToMinor('₹1,234.56'), 123456);
  assert.equal(parseAmountToMinor('0.01'), 1);
  assert.equal(parseAmountToMinor('19.99'), 1999);
  assert.throws(() => parseAmountToMinor('-10'));
  assert.throws(() => parseAmountToMinor('12.345'));
  assert.throws(() => parseAmountToMinor('abc'));
});

test('formatMinorCurrency formats INR and USD properly', () => {
  assert.equal(formatMinorCurrency(120000, 'INR'), '₹1,200');
  assert.equal(formatMinorCurrency(120050, 'INR'), '₹1,200.50');
  assert.equal(formatMinorCurrency(-50000, 'INR'), '-₹500');
  assert.equal(formatMinorCurrency(125000, 'USD'), '$1,250');
});

test('calculateEqualSplits handles exact division and remainder rounding', () => {
  const exact = calculateEqualSplits(120000, ['a', 'b', 'c', 'd']);
  assert.deepEqual(
    exact.map((s) => s.share_minor),
    [30000, 30000, 30000, 30000]
  );

  // ₹100.00 (10000 paise) split 3 ways => 3334, 3333, 3333 = 10000 exact!
  const odd = calculateEqualSplits(10000, ['a', 'b', 'c']);
  assert.deepEqual(
    odd.map((s) => s.share_minor),
    [3334, 3333, 3333]
  );
  assert.equal(
    odd.reduce((acc, s) => acc + s.share_minor, 0),
    10000
  );
});

test('calculateEqualSplits rejects invalid inputs and deduplicates participants', () => {
  assert.throws(() => calculateEqualSplits(0, ['a']));
  assert.throws(() => calculateEqualSplits(1000, []));
  const deduped = calculateEqualSplits(1000, ['a', 'a', 'b']);
  assert.equal(deduped.length, 2);
  assert.equal(deduped[0].share_minor, 500);
});

test('validateCustomSplits validates sum equality and catches mismatches', () => {
  const ok = validateCustomSplits(100000, [
    { user_id: 'a', share_minor: 60000 },
    { user_id: 'b', share_minor: 40000 },
  ]);
  assert.equal(ok.length, 2);
  assert.throws(() =>
    validateCustomSplits(100000, [
      { user_id: 'a', share_minor: 60000 },
      { user_id: 'b', share_minor: 39999 },
    ])
  );
  assert.throws(() =>
    validateCustomSplits(100000, [
      { user_id: 'a', share_minor: 100000 },
      { user_id: 'a', share_minor: 0 },
    ])
  );
  assert.throws(() =>
    validateCustomSplits(100000, [
      { user_id: 'a', share_minor: -100 },
      { user_id: 'b', share_minor: 100100 },
    ])
  );
});

test('calculatePercentageSplits uses largest-remainder rounding to hit exact total', () => {
  assert.equal(percentToBps('33.34'), 3334);
  const splits = calculatePercentageSplits(10001, [
    { user_id: 'a', percentage_bps: 3334 },
    { user_id: 'b', percentage_bps: 3333 },
    { user_id: 'c', percentage_bps: 3333 },
  ]);
  const sum = splits.reduce((acc, s) => acc + s.share_minor, 0);
  assert.equal(sum, 10001);

  assert.throws(() =>
    calculatePercentageSplits(10000, [
      { user_id: 'a', percentage_bps: 5000 },
      { user_id: 'b', percentage_bps: 4000 },
    ])
  );
});

test('Prompt scenario: A=1200, B=800, C=400, D=0 with 4 equal participants', () => {
  const members = ['A', 'B', 'C', 'D'];
  const expenses = [
    {
      id: 'e1',
      paid_by: 'A',
      amount_minor: 120000,
      currency: 'INR',
      category: 'food',
      expense_date: '2026-12-21',
      splits: calculateEqualSplits(120000, members),
    },
    {
      id: 'e2',
      paid_by: 'B',
      amount_minor: 80000,
      currency: 'INR',
      category: 'tickets',
      expense_date: '2026-12-21',
      splits: calculateEqualSplits(80000, members),
    },
    {
      id: 'e3',
      paid_by: 'C',
      amount_minor: 40000,
      currency: 'INR',
      category: 'transport',
      expense_date: '2026-12-21',
      splits: calculateEqualSplits(40000, members),
    },
  ];

  const summary = calculateGroupSummary(expenses, [], 'INR', members);
  assert.equal(summary.total_spent_minor, 240000);

  const byId = Object.fromEntries(summary.balances.map((b) => [b.user_id, b]));
  // Each person's fair share is ₹600 (60000 paise)
  assert.equal(byId.A.share_minor, 60000);
  assert.equal(byId.A.net_minor, 60000);  // owed ₹600
  assert.equal(byId.B.net_minor, 20000);  // owed ₹200
  assert.equal(byId.C.net_minor, -20000); // owes ₹200
  assert.equal(byId.D.net_minor, -60000); // owes ₹600

  // Minimum cash flow: D pays A ₹600, C pays B ₹200 (only 2 transfers!)
  assert.equal(summary.suggestions.length, 2);
  assert.deepEqual(summary.suggestions[0], {
    from_user_id: 'D',
    to_user_id: 'A',
    amount_minor: 60000,
    currency: 'INR',
  });
  assert.deepEqual(summary.suggestions[1], {
    from_user_id: 'C',
    to_user_id: 'B',
    amount_minor: 20000,
    currency: 'INR',
  });

  // Pending settlement must NOT clear balances until confirmed
  const withPending = calculateGroupSummary(
    expenses,
    [
      {
        from_user_id: 'D',
        to_user_id: 'A',
        amount_minor: 60000,
        currency: 'INR',
        status: 'pending',
      },
    ],
    'INR',
    members
  );
  assert.equal(withPending.total_pending_settlement_minor, 60000);
  assert.equal(withPending.suggestions.length, 2);

  // Partial confirmed settlement reduces debt accurately
  const withPartial = calculateGroupSummary(
    expenses,
    [
      {
        from_user_id: 'D',
        to_user_id: 'A',
        amount_minor: 25000,
        currency: 'INR',
        status: 'confirmed',
      },
    ],
    'INR',
    members
  );
  const partialD = withPartial.balances.find((b) => b.user_id === 'D')!;
  const partialA = withPartial.balances.find((b) => b.user_id === 'A')!;
  assert.equal(partialD.net_minor, -35000);
  assert.equal(partialA.net_minor, 35000);
});

test('Excluded participants and deleted expenses recalculate properly', () => {
  const expenses = [
    {
      id: 'e1',
      paid_by: 'A',
      amount_minor: 90000,
      currency: 'INR',
      category: 'food',
      expense_date: '2026-12-20',
      // C excluded from this expense
      splits: calculateEqualSplits(90000, ['A', 'B']),
    },
    {
      id: 'e2',
      paid_by: 'C',
      amount_minor: 50000,
      currency: 'INR',
      category: 'other',
      expense_date: '2026-12-20',
      is_deleted: true,
      splits: calculateEqualSplits(50000, ['A', 'B', 'C']),
    },
  ];
  const summary = calculateGroupSummary(expenses, [], 'INR', ['A', 'B', 'C']);
  assert.equal(summary.total_spent_minor, 90000);
  const byId = Object.fromEntries(summary.balances.map((b) => [b.user_id, b]));
  assert.equal(byId.C.share_minor, 0);
  assert.equal(byId.C.net_minor, 0);
  assert.equal(byId.B.net_minor, -45000);
  assert.equal(byId.A.net_minor, 45000);
});

test('calculatePersonalExpenseStats aggregates across groups by category and month', () => {
  const stats = calculatePersonalExpenseStats('A', [
    {
      currency: 'INR',
      expenses: [
        {
          id: '1',
          paid_by: 'A',
          amount_minor: 100000,
          currency: 'INR',
          category: 'food',
          expense_date: '2026-12-05',
          splits: calculateEqualSplits(100000, ['A', 'B']),
        },
        {
          id: '2',
          paid_by: 'B',
          amount_minor: 40000,
          currency: 'INR',
          category: 'tickets',
          expense_date: '2026-11-18',
          splits: calculateEqualSplits(40000, ['A', 'B']),
        },
      ],
      settlements: [],
    },
  ]);

  assert.equal(stats.total_i_paid_minor, 100000);
  assert.equal(stats.total_my_share_minor, 70000);
  assert.equal(stats.total_receivable_minor, 30000);
  assert.equal(stats.total_owed_minor, 0);
  assert.equal(stats.by_category.food, 50000);
  assert.equal(stats.by_category.tickets, 20000);
  assert.equal(stats.by_month['2026-12'], 50000);
  assert.equal(stats.by_month['2026-11'], 20000);
});
