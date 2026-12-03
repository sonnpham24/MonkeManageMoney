import crypto from 'node:crypto';
import type { Db } from '../db/database';
import { getSettings } from '../repositories/settingsRepo';
import { isValidMonthStr } from '../../shared/dateUtils';
import { parseCategoryIdsJson } from '../../shared/categoryUtils';
import { roundMoney, toPrimaryCurrency } from '../../shared/currency';
import type {
  Budget,
  BudgetAlertLevel,
  BudgetStatus,
  UpsertBudgetInput,
} from '../../shared/types';

export function evaluateBudgetAlertLevel(
  spentAmount: number,
  limitAmount: number,
): { percentage: number; alertLevel: BudgetAlertLevel } {
  if (limitAmount <= 0) {
    return { percentage: 0, alertLevel: 'ok' };
  }
  const percentage = Math.round((spentAmount / limitAmount) * 1000) / 10;
  if (percentage >= 100) {
    return { percentage, alertLevel: 'exceeded' };
  }
  if (percentage >= 80) {
    return { percentage, alertLevel: 'warning' };
  }
  return { percentage, alertLevel: 'ok' };
}

export function upsertBudget(db: Db, input: UpsertBudgetInput): Budget {
  if (!isValidMonthStr(input.month)) {
    throw new Error('Month must be valid (mm/yyyy)');
  }
  const settings = getSettings(db);
  const limitAmount = roundMoney(Number(input.limitAmount), settings.primaryCurrency);
  if (!Number.isFinite(limitAmount) || limitAmount <= 0) {
    throw new Error('Budget limit must be greater than 0');
  }
  const nowIso = new Date().toISOString();

  if (input.categoryId == null) {
    const existing = db
      .prepare('SELECT id FROM budgets WHERE month = ? AND category_id IS NULL AND deleted_at IS NULL')
      .get(input.month) as { id: number } | undefined;

    if (existing) {
      db.prepare('UPDATE budgets SET limit_amount = ?, updated_at = ? WHERE id = ?').run(
        limitAmount,
        nowIso,
        existing.id,
      );
      return { id: existing.id, month: input.month, categoryId: null, limitAmount };
    }
    const res = db
      .prepare(
        'INSERT INTO budgets (month, category_id, limit_amount, sync_id, updated_at, deleted_at) VALUES (?, NULL, ?, ?, ?, NULL)',
      )
      .run(input.month, limitAmount, crypto.randomUUID(), nowIso);
    return { id: Number(res.lastInsertRowid), month: input.month, categoryId: null, limitAmount };
  }

  const existing = db
    .prepare('SELECT id FROM budgets WHERE month = ? AND category_id = ? AND deleted_at IS NULL')
    .get(input.month, input.categoryId) as { id: number } | undefined;

  if (existing) {
    db.prepare('UPDATE budgets SET limit_amount = ?, updated_at = ? WHERE id = ?').run(
      limitAmount,
      nowIso,
      existing.id,
    );
    return { id: existing.id, month: input.month, categoryId: input.categoryId, limitAmount };
  }
  const res = db
    .prepare(
      'INSERT INTO budgets (month, category_id, limit_amount, sync_id, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)',
    )
    .run(input.month, input.categoryId, limitAmount, crypto.randomUUID(), nowIso);
  return {
    id: Number(res.lastInsertRowid),
    month: input.month,
    categoryId: input.categoryId,
    limitAmount,
  };
}

export function removeBudget(db: Db, id: number): void {
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE budgets SET deleted_at = ?, updated_at = ? WHERE id = ?').run(nowIso, nowIso, id);
}

export function listBudgetStatuses(db: Db, month: string): BudgetStatus[] {
  const settings = getSettings(db);
  const budgetRows = db
    .prepare(
      `SELECT b.id, b.month, b.category_id, b.limit_amount,
              c.name AS category_name, c.color AS category_color
       FROM budgets b
       LEFT JOIN categories c ON c.id = b.category_id
       WHERE b.month = ? AND b.deleted_at IS NULL
       ORDER BY (b.category_id IS NOT NULL) ASC, b.id ASC`,
    )
    .all(month) as Array<{
      id: number;
      month: string;
      category_id: number | null;
      limit_amount: number;
      category_name: string | null;
      category_color: string | null;
    }>;

  if (budgetRows.length === 0) return [];

  const dateFrom = `${month}-01T00:00`;
  const dateTo = `${month}-31T23:59`;

  const expenseRows = db
    .prepare(
      `SELECT t.category_id, t.category_ids_json, t.amount, w.exchange_rate
       FROM transactions t
       JOIN wallets w ON w.id = t.wallet_id
       WHERE t.deleted_at IS NULL AND t.type = 'expense' AND t.occurred_at >= ? AND t.occurred_at <= ?`,
    )
    .all(dateFrom, dateTo) as Array<{
      category_id: number | null;
      category_ids_json: string | null;
      amount: number;
      exchange_rate: number;
    }>;

  let totalSpent = 0;
  const spentByCategory = new Map<number, number>();

  for (const row of expenseRows) {
    const primary = toPrimaryCurrency(row.amount, row.exchange_rate, settings.primaryCurrency);
    totalSpent = roundMoney(totalSpent + primary, settings.primaryCurrency);
    for (const cid of parseCategoryIdsJson(row.category_ids_json, row.category_id)) {
      const prev = spentByCategory.get(cid) ?? 0;
      spentByCategory.set(cid, roundMoney(prev + primary, settings.primaryCurrency));
    }
  }

  return budgetRows.map((b) => {
    const spentAmount =
      b.category_id == null ? totalSpent : (spentByCategory.get(b.category_id) ?? 0);
    const { percentage, alertLevel } = evaluateBudgetAlertLevel(spentAmount, b.limit_amount);
    return {
      id: b.id,
      month: b.month,
      categoryId: b.category_id,
      limitAmount: b.limit_amount,
      categoryName: b.category_name,
      categoryColor: b.category_color,
      spentAmount,
      percentage,
      alertLevel,
    };
  });
}

