import { API_BASE_URL, apiFetch, getAccessToken, isCustomBackendConfigured } from '../lib/apiClient';
import { assertSupabaseConfigured, supabase } from '../lib/supabase';
import type { SplitAllocation } from '../lib/expenseEngine';
import type { Expense, ExpenseCategory, ExpenseSplitMethod, Settlement } from '../types/database';

export async function fetchPlanExpensesAndSettlements(planId: string): Promise<{
  expenses: Expense[];
  settlements: Settlement[];
}> {
  if (isCustomBackendConfigured) {
    return apiFetch<{ expenses: Expense[]; settlements: Settlement[] }>(`/api/expenses/plan/${planId}`);
  }
  assertSupabaseConfigured();
  const [expRes, setRes] = await Promise.all([
    supabase
      .from('expenses')
      .select('*, splits:expense_splits(*), receipts:expense_receipts(*)')
      .eq('plan_id', planId)
      .eq('is_deleted', false)
      .order('expense_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('settlements')
      .select('*')
      .eq('plan_id', planId)
      .order('created_at', { ascending: false }),
  ]);

  if (expRes.error) throw expRes.error;
  if (setRes.error) throw setRes.error;

  return {
    expenses: (expRes.data ?? []) as Expense[],
    settlements: (setRes.data ?? []) as Settlement[],
  };
}

export async function fetchMyExpenseGroups(userId: string) {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ groups: any[] }>('/api/expenses/groups');
    return res.groups ?? [];
  }
  assertSupabaseConfigured();
  const { data: participations, error: partErr } = await supabase
    .from('plan_participants')
    .select('plan_id, plan:plans(id, title, starts_at, status, currency, city)')
    .eq('user_id', userId)
    .eq('status', 'active');
  if (partErr) throw partErr;

  const plans = (participations ?? []).map((p: any) => p.plan).filter(Boolean);
  if (plans.length === 0) return [];

  const planIds = plans.map((p: any) => p.id);
  const [expRes, setRes] = await Promise.all([
    supabase
      .from('expenses')
      .select('*, splits:expense_splits(*)')
      .in('plan_id', planIds)
      .eq('is_deleted', false),
    supabase.from('settlements').select('*').in('plan_id', planIds),
  ]);
  if (expRes.error) throw expRes.error;
  if (setRes.error) throw setRes.error;

  return plans.map((plan: any) => ({
    plan,
    expenses: (expRes.data ?? []).filter((e: any) => e.plan_id === plan.id) as Expense[],
    settlements: (setRes.data ?? []).filter((s: any) => s.plan_id === plan.id) as Settlement[],
  }));
}

export interface CreateExpenseInput {
  plan_id: string;
  title: string;
  amount_minor: number;
  paid_by: string;
  currency: string;
  category: ExpenseCategory;
  split_method: ExpenseSplitMethod;
  expense_date: string;
  notes?: string | null;
  splits: SplitAllocation[];
}

export async function createExpense(input: CreateExpenseInput): Promise<string> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ id: string }>('/api/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.id;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('create_expense_atomic', {
    p_plan_id: input.plan_id,
    p_title: input.title,
    p_amount_minor: input.amount_minor,
    p_paid_by: input.paid_by,
    p_currency: input.currency,
    p_category: input.category,
    p_split_method: input.split_method,
    p_expense_date: input.expense_date,
    p_notes: input.notes ?? null,
    p_splits: input.splits,
  });
  if (error) throw error;
  return data as string;
}

export async function updateExpense(
  expenseId: string,
  input: Omit<CreateExpenseInput, 'plan_id' | 'currency'>
) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/expenses/${expenseId}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('update_expense_atomic', {
    p_expense_id: expenseId,
    p_title: input.title,
    p_amount_minor: input.amount_minor,
    p_paid_by: input.paid_by,
    p_category: input.category,
    p_split_method: input.split_method,
    p_expense_date: input.expense_date,
    p_notes: input.notes ?? null,
    p_splits: input.splits,
  });
  if (error) throw error;
}

export async function deleteExpense(expenseId: string) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/expenses/${expenseId}`, { method: 'DELETE' });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.from('expenses').update({ is_deleted: true }).eq('id', expenseId);
  if (error) throw error;
}

export async function uploadExpenseReceipt(
  planId: string,
  expenseId: string,
  uploadedBy: string,
  uri: string,
  mimeType = 'image/jpeg'
) {
  if (isCustomBackendConfigured) {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(mimeType)) {
      throw new Error('Receipts must be JPEG, PNG, WebP, or PDF.');
    }
    const res = await fetch(uri);
    const blob = await res.blob();
    if (blob.size > 10 * 1024 * 1024) {
      throw new Error('Receipt file must be smaller than 10 MB.');
    }
    const ext =
      mimeType === 'application/pdf'
        ? 'pdf'
        : mimeType === 'image/png'
        ? 'png'
        : mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
    const signed = await apiFetch<{ mode: 's3' | 'local'; uploadUrl: string; publicUrl: string }>(
      '/api/media/signed-url',
      {
        method: 'POST',
        body: JSON.stringify({ folder: 'plans', contentType: mimeType, ext }),
      }
    );
    const targetUrl = signed.uploadUrl.startsWith('/') ? `${API_BASE_URL}${signed.uploadUrl}` : signed.uploadUrl;
    const token = signed.mode === 'local' ? await getAccessToken() : null;
    await fetch(targetUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: blob,
    });
    const publicUrl = signed.publicUrl.startsWith('/') ? `${API_BASE_URL}${signed.publicUrl}` : signed.publicUrl;
    const receiptRes = await apiFetch<{ receipt: any }>(`/api/expenses/${expenseId}/receipts`, {
      method: 'POST',
      body: JSON.stringify({
        storage_path: publicUrl,
        mime_type: mimeType,
        size_bytes: blob.size,
      }),
    });
    return receiptRes.receipt;
  }
  assertSupabaseConfigured();
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if (!allowed.includes(mimeType)) {
    throw new Error('Receipts must be JPEG, PNG, WebP, or PDF.');
  }
  const res = await fetch(uri);
  const blob = await res.blob();
  if (blob.size > 10 * 1024 * 1024) {
    throw new Error('Receipt file must be smaller than 10 MB.');
  }
  const ext =
    mimeType === 'application/pdf'
      ? 'pdf'
      : mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
      ? 'webp'
      : 'jpg';
  const storagePath = `${planId}/${expenseId}/receipt-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('receipts')
    .upload(storagePath, blob, { contentType: mimeType });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from('expense_receipts')
    .insert({
      expense_id: expenseId,
      plan_id: planId,
      uploaded_by: uploadedBy,
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: blob.size,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function getReceiptSignedUrl(storagePath: string): Promise<string | null> {
  if (isCustomBackendConfigured) {
    if (!storagePath) return null;
    return storagePath.startsWith('/') ? `${API_BASE_URL}${storagePath}` : storagePath;
  }
  const { data, error } = await supabase.storage
    .from('receipts')
    .createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

export async function recordSettlement(params: {
  plan_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_minor: number;
  currency: string;
  method_note?: string;
}): Promise<string> {
  if (isCustomBackendConfigured) {
    const res = await apiFetch<{ id: string }>('/api/expenses/settlements', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    return res.id;
  }
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc('record_settlement_atomic', {
    p_plan_id: params.plan_id,
    p_from_user_id: params.from_user_id,
    p_to_user_id: params.to_user_id,
    p_amount_minor: params.amount_minor,
    p_currency: params.currency,
    p_method_note: params.method_note ?? null,
  });
  if (error) throw error;
  return data as string;
}

export async function confirmSettlement(
  settlementId: string,
  action: 'confirmed' | 'disputed' | 'voided'
) {
  if (isCustomBackendConfigured) {
    await apiFetch(`/api/expenses/settlements/${settlementId}/confirm`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    return;
  }
  assertSupabaseConfigured();
  const { error } = await supabase.rpc('confirm_settlement_atomic', {
    p_settlement_id: settlementId,
    p_action: action,
  });
  if (error) throw error;
}
