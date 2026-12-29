import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, writeRateLimiter } from '../middleware/firewall';
import { ExpenseModel, PlanMembershipModel, PlanModel, SettlementModel } from '../models';

export const expensesRouter = Router();

expensesRouter.get('/groups', requireAuth, async (req, res, next) => {
  try {
    const uid = req.auth!.userId;
    const memberships = await PlanMembershipModel.find({
      userId: uid,
      status: { $in: ['accepted', 'host'] },
    }).lean();
    const hostedPlans = await PlanModel.find({ hostId: uid }).lean();
    const planIds = Array.from(
      new Set([
        ...memberships.map((m) => String(m.planId)),
        ...hostedPlans.map((p) => String(p._id)),
      ])
    );
    if (planIds.length === 0) return res.json({ groups: [] });

    const [plans, expenses, settlements] = await Promise.all([
      PlanModel.find({ _id: { $in: planIds } }).lean(),
      ExpenseModel.find({ planId: { $in: planIds }, isDeleted: false }).sort({ createdAt: -1 }).lean(),
      SettlementModel.find({ planId: { $in: planIds } }).sort({ createdAt: -1 }).lean(),
    ]);

    const groups = plans.map((plan) => {
      const pid = String(plan._id);
      return {
        plan: {
          id: pid,
          title: plan.title,
          starts_at: plan.startsAt,
          status: plan.status,
          currency: plan.currency,
          city: plan.city,
        },
        expenses: expenses
          .filter((e) => String(e.planId) === pid)
          .map((e) => ({
            id: String(e._id),
            plan_id: pid,
            title: e.title,
            amount_minor: e.amountMinor,
            paid_by: String(e.paidBy),
            currency: e.currency,
            category: e.category,
            split_method: e.splitMethod,
            expense_date: e.expenseDate,
            notes: e.notes,
            splits: e.splits,
            receipts: e.receipts,
            created_at: e.createdAt,
          })),
        settlements: settlements
          .filter((s) => String(s.planId) === pid)
          .map((s) => ({
            id: String(s._id),
            plan_id: pid,
            from_user_id: String(s.fromUserId),
            to_user_id: String(s.toUserId),
            amount_minor: s.amountMinor,
            currency: s.currency,
            method_note: s.methodNote,
            status: s.status,
            created_at: s.createdAt,
          })),
      };
    });

    return res.json({ groups });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.get('/plan/:planId', requireAuth, async (req, res, next) => {
  try {
    const planId = String(req.params.planId);
    const [expenses, settlements] = await Promise.all([
      ExpenseModel.find({ planId, isDeleted: false }).sort({ expenseDate: -1, createdAt: -1 }).lean(),
      SettlementModel.find({ planId }).sort({ createdAt: -1 }).lean(),
    ]);
    return res.json({
      expenses: expenses.map((e) => ({
        id: String(e._id),
        plan_id: planId,
        title: e.title,
        amount_minor: e.amountMinor,
        paid_by: String(e.paidBy),
        currency: e.currency,
        category: e.category,
        split_method: e.splitMethod,
        expense_date: e.expenseDate,
        notes: e.notes,
        splits: e.splits,
        receipts: e.receipts,
        created_at: e.createdAt,
      })),
      settlements: settlements.map((s) => ({
        id: String(s._id),
        plan_id: planId,
        from_user_id: String(s.fromUserId),
        to_user_id: String(s.toUserId),
        amount_minor: s.amountMinor,
        currency: s.currency,
        method_note: s.methodNote,
        status: s.status,
        created_at: s.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

const createExpenseSchema = z.object({
  plan_id: z.string().min(1),
  title: z.string().min(1).max(140),
  amount_minor: z.number().int().positive(),
  paid_by: z.string().min(1),
  currency: z.string().min(2).max(6).default('INR'),
  category: z.string().max(40).default('other'),
  split_method: z.enum(['equal', 'exact', 'percentage']),
  expense_date: z.string().min(4),
  notes: z.string().max(500).nullable().optional(),
  splits: z.array(
    z.object({
      user_id: z.string().min(1),
      amount_minor: z.number().int().nonnegative(),
      percentage: z.number().optional(),
    })
  ),
});

expensesRouter.post('/', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const parsed = createExpenseSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid expense payload.' });
    const exp = await ExpenseModel.create({
      planId: parsed.data.plan_id,
      title: parsed.data.title.trim(),
      amountMinor: parsed.data.amount_minor,
      paidBy: parsed.data.paid_by,
      currency: parsed.data.currency,
      category: parsed.data.category,
      splitMethod: parsed.data.split_method,
      expenseDate: parsed.data.expense_date,
      notes: parsed.data.notes ?? null,
      splits: parsed.data.splits,
    });
    return res.status(201).json({ id: String(exp._id) });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.put('/:id', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = createExpenseSchema.omit({ plan_id: true, currency: true });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid expense update payload.' });
    await ExpenseModel.updateOne(
      { _id: req.params.id },
      {
        $set: {
          title: parsed.data.title.trim(),
          amountMinor: parsed.data.amount_minor,
          paidBy: parsed.data.paid_by,
          category: parsed.data.category,
          splitMethod: parsed.data.split_method,
          expenseDate: parsed.data.expense_date,
          notes: parsed.data.notes ?? null,
          splits: parsed.data.splits,
        },
      }
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.delete('/:id', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    await ExpenseModel.updateOne({ _id: req.params.id }, { $set: { isDeleted: true } });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.post('/:id/receipts', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      storage_path: z.string().min(1),
      mime_type: z.string().min(3),
      size_bytes: z.number().int().nonnegative(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid receipt payload.' });
    const receipt = {
      ...parsed.data,
      uploaded_by: req.auth!.userId,
      created_at: new Date(),
    };
    await ExpenseModel.updateOne({ _id: req.params.id }, { $push: { receipts: receipt } });
    return res.status(201).json({ receipt });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.post('/settlements', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      plan_id: z.string().min(1),
      from_user_id: z.string().min(1),
      to_user_id: z.string().min(1),
      amount_minor: z.number().int().positive(),
      currency: z.string().min(2).max(6).default('INR'),
      method_note: z.string().max(240).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid settlement payload.' });
    const row = await SettlementModel.create({
      planId: parsed.data.plan_id,
      fromUserId: parsed.data.from_user_id,
      toUserId: parsed.data.to_user_id,
      amountMinor: parsed.data.amount_minor,
      currency: parsed.data.currency,
      methodNote: parsed.data.method_note ?? null,
    });
    return res.status(201).json({ id: String(row._id) });
  } catch (err) {
    return next(err);
  }
});

expensesRouter.post('/settlements/:id/confirm', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    const action = req.body?.action;
    if (!['confirmed', 'disputed', 'voided'].includes(action)) {
      return res.status(400).json({ error: 'Invalid settlement action.' });
    }
    await SettlementModel.updateOne({ _id: req.params.id }, { $set: { status: action } });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});
