"use server";

// Server actions for the Costs & Expenditure workspace. Every action is
// superadmin-gated (defence in depth — the /command layout already gates the
// route) and records an audit row on the success path. Actions never throw:
// they return { ok:true, ... } | { ok:false, error }.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import {
  createExpense,
  updateExpense,
  setExpenseArchived,
  recordPriceChange,
  logPayment,
  removePayment,
  createCategory,
  updateCategory,
  setCategoryArchived,
  createSupplier,
  updateSupplier,
  removeSupplier,
  setBudget,
  removeBudget,
  addDocument,
  removeDocument,
  type ExpenseInput,
  type PriceChangeInput,
  type PaymentInput,
  type BudgetInput,
} from "@/lib/command/costs/service";

type Ok<T = unknown> = { ok: true } & T;
type Err = { ok: false; error: string };
type Result<T = unknown> = Ok<T> | Err;

async function guard(): Promise<{ userId: string } | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) return null;
  return { userId: session.user.id ?? "unknown" };
}

// ─── Expenses ─────────────────────────────────────────────────────────────────

export async function createExpenseAction(input: ExpenseInput): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  if (!input.name?.trim()) return { ok: false, error: "A name is required." };
  try {
    const id = await createExpense(input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense.create",
      targetType: "expense",
      targetId: id,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the expense." };
  }
}

export async function updateExpenseAction(id: string, input: ExpenseInput): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  if (!input.name?.trim()) return { ok: false, error: "A name is required." };
  try {
    await updateExpense(id, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense.update",
      targetType: "expense",
      targetId: id,
      afterValue: input,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the expense." };
  }
}

export async function setExpenseArchivedAction(id: string, archived: boolean): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await setExpenseArchived(id, archived);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: archived ? "command.expense.archive" : "command.expense.restore",
      targetType: "expense",
      targetId: id,
      afterValue: { archived },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the expense." };
  }
}

export async function recordPriceChangeAction(
  expenseId: string,
  input: PriceChangeInput,
): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await recordPriceChange(expenseId, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense.price_change",
      targetType: "expense",
      targetId: expenseId,
      afterValue: input,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not record the price change." };
  }
}

// ─── Payments ─────────────────────────────────────────────────────────────────

export async function logPaymentAction(expenseId: string, input: PaymentInput): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    const id = await logPayment(expenseId, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense.payment_log",
      targetType: "expense",
      targetId: expenseId,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not log the payment." };
  }
}

export async function removePaymentAction(id: string): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await removePayment(id);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense.payment_remove",
      targetType: "expense_payment",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not remove the payment." };
  }
}

// ─── Categories ───────────────────────────────────────────────────────────────

export async function createCategoryAction(input: {
  name: string;
  color?: string | null;
  sortOrder?: number;
}): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  if (!input.name?.trim()) return { ok: false, error: "A name is required." };
  try {
    const id = await createCategory(input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_category.create",
      targetType: "expense_category",
      targetId: id,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the category." };
  }
}

export async function updateCategoryAction(
  id: string,
  input: { name?: string; color?: string | null; sortOrder?: number },
): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await updateCategory(id, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_category.update",
      targetType: "expense_category",
      targetId: id,
      afterValue: input,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the category." };
  }
}

export async function setCategoryArchivedAction(id: string, archived: boolean): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await setCategoryArchived(id, archived);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: archived ? "command.expense_category.archive" : "command.expense_category.restore",
      targetType: "expense_category",
      targetId: id,
      afterValue: { archived },
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the category." };
  }
}

// ─── Suppliers ────────────────────────────────────────────────────────────────

export async function createSupplierAction(input: {
  name: string;
  website?: string | null;
  accountRef?: string | null;
  notes?: string | null;
}): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  if (!input.name?.trim()) return { ok: false, error: "A name is required." };
  try {
    const id = await createSupplier(input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_supplier.create",
      targetType: "expense_supplier",
      targetId: id,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save the provider." };
  }
}

export async function updateSupplierAction(
  id: string,
  input: { name?: string; website?: string | null; accountRef?: string | null; notes?: string | null },
): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await updateSupplier(id, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_supplier.update",
      targetType: "expense_supplier",
      targetId: id,
      afterValue: input,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update the provider." };
  }
}

export async function removeSupplierAction(id: string): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await removeSupplier(id);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_supplier.remove",
      targetType: "expense_supplier",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not remove the provider." };
  }
}

// ─── Budgets ──────────────────────────────────────────────────────────────────

export async function setBudgetAction(input: BudgetInput): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    const id = await setBudget(input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_budget.set",
      targetType: "expense_budget",
      targetId: id,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not set the budget." };
  }
}

export async function removeBudgetAction(id: string): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await removeBudget(id);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_budget.remove",
      targetType: "expense_budget",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not remove the budget." };
  }
}

// ─── Documents ────────────────────────────────────────────────────────────────

export async function addDocumentAction(
  expenseId: string,
  input: { filename: string; storagePath: string; sizeBytes?: number | null },
): Promise<Result<{ id: string }>> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  if (!input.filename?.trim()) return { ok: false, error: "A filename is required." };
  try {
    const id = await addDocument(expenseId, input);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_document.add",
      targetType: "expense",
      targetId: expenseId,
      afterValue: input,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not add the document." };
  }
}

export async function removeDocumentAction(id: string): Promise<Result> {
  const g = await guard();
  if (!g) return { ok: false, error: "Not authorised." };
  try {
    await removeDocument(id);
    await recordAdminActionSafe({
      adminUserId: g.userId,
      action: "command.expense_document.remove",
      targetType: "expense_document",
      targetId: id,
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not remove the document." };
  }
}
