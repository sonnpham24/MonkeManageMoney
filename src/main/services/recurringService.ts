import crypto from 'node:crypto';
import { runInTransaction, type Db } from '../db/database';
import { getWalletById } from '../repositories/walletRepo';
import { getCategoryById } from '../repositories/categoryRepo';
import { createTransaction, normalizeTags } from './transactionService';
import { advanceDueDate, isValidIsoDate, isValidTimeStr, toLocalDateStr } from '../../shared/dateUtils';
import type {
  CreateRecurringRuleInput,
  PendingRecurring,
  RecurringFrequency,
  RecurringRule,
  TransactionType,
  TransactionWithDetails,
  UpdateRecurringRuleInput,
} from '../../shared/types';

interface RuleRow {
  id: number;
  type: TransactionType;
  amount: number;
  wallet_id: number;
  destination_wallet_id: number | null;
  destination_amount: number | null;
  category_id: number | null;
  note: string;
  tags_json: string;
  frequency: RecurringFrequency;
  next_due_date: string;
  time_of_day: string;
  is_active: number;
  wallet_name: string;
  dest_wallet_name: string | null;
  category_name: string | null;
}

function mapRuleRow(row: RuleRow): RecurringRule {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags_json);
    if (Array.isArray(parsed)) tags = parsed;
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    walletId: row.wallet_id,
    destinationWalletId: row.destination_wallet_id,
    destinationAmount: row.destination_amount,
    categoryId: row.category_id,
    note: row.note,
    tags,
    frequency: row.frequency,
    nextDueDate: row.next_due_date,
    timeOfDay: row.time_of_day || '09:00',
    isActive: row.is_active === 1,
    walletName: row.wallet_name,
    destinationWalletName: row.dest_wallet_name,
    categoryName: row.category_name,
  };
}

const RULE_SELECT = `
  SELECT r.*,
    w.name AS wallet_name,
    dw.name AS dest_wallet_name,
    c.name AS category_name
  FROM recurring_rules r
  JOIN wallets w ON w.id = r.wallet_id
  LEFT JOIN wallets dw ON dw.id = r.destination_wallet_id
  LEFT JOIN categories c ON c.id = r.category_id
`;

export function listRecurringRules(db: Db): RecurringRule[] {
  const rows = db
    .prepare(
      `${RULE_SELECT} WHERE r.deleted_at IS NULL ORDER BY r.is_active DESC, r.next_due_date ASC, r.id DESC`,
    )
    .all() as unknown as RuleRow[];
  return rows.map(mapRuleRow);
}

export function getRecurringRuleById(db: Db, id: number): RecurringRule | null {
  const row = db
    .prepare(`${RULE_SELECT} WHERE r.id = ? AND r.deleted_at IS NULL`)
    .get(id) as unknown as RuleRow | undefined;
  return row ? mapRuleRow(row) : null;
}

function validateRuleInput(db: Db, input: CreateRecurringRuleInput) {
  const wallet = getWalletById(db, input.walletId);
  if (!wallet) throw new Error('Wallet not found');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  if (input.type === 'transfer') {
    if (!input.destinationWalletId || input.destinationWalletId === input.walletId) {
      throw new Error('Destination wallet must differ from source wallet');
    }
    const dest = getWalletById(db, input.destinationWalletId);
    if (!dest) throw new Error('Destination wallet not found');
  } else {
    if (!input.categoryId) throw new Error('Category is required');
    const cat = getCategoryById(db, input.categoryId);
    if (!cat || cat.kind !== input.type) throw new Error('Invalid category');
  }
  if (!isValidIsoDate(input.nextDueDate)) {
    throw new Error('Invalid next due date');
  }
  const timeOfDay = input.timeOfDay || '09:00';
  if (!isValidTimeStr(timeOfDay)) {
    throw new Error('Invalid recurring time');
  }

  return {
    type: input.type,
    amount: input.amount,
    walletId: input.walletId,
    destinationWalletId: input.type === 'transfer' ? (input.destinationWalletId ?? null) : null,
    destinationAmount: input.type === 'transfer' ? (input.destinationAmount ?? input.amount) : null,
    categoryId: input.type === 'transfer' ? null : (input.categoryId ?? null),
    note: (input.note ?? '').trim(),
    tags: normalizeTags(input.tags),
    frequency: input.frequency,
    nextDueDate: input.nextDueDate,
    timeOfDay,
  };
}

export function createRecurringRule(db: Db, input: CreateRecurringRuleInput): RecurringRule {
  const resolved = validateRuleInput(db, input);
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO recurring_rules
        (type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, note, tags_json, frequency, next_due_date, time_of_day, is_active, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL)`,
    )
    .run(
      resolved.type,
      resolved.amount,
      resolved.walletId,
      resolved.destinationWalletId,
      resolved.destinationAmount,
      resolved.categoryId,
      resolved.note,
      JSON.stringify(resolved.tags),
      resolved.frequency,
      resolved.nextDueDate,
      resolved.timeOfDay,
      crypto.randomUUID(),
      nowIso,
    );
  return getRecurringRuleById(db, Number(res.lastInsertRowid))!;
}

export function updateRecurringRule(db: Db, input: UpdateRecurringRuleInput): RecurringRule {
  const existing = getRecurringRuleById(db, input.id);
  if (!existing) throw new Error('Recurring rule not found');
  const resolved = validateRuleInput(db, input);

  db.prepare(
    `UPDATE recurring_rules SET
      type = ?, amount = ?, wallet_id = ?, destination_wallet_id = ?, destination_amount = ?,
      category_id = ?, note = ?, tags_json = ?, frequency = ?, next_due_date = ?, time_of_day = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    resolved.type,
    resolved.amount,
    resolved.walletId,
    resolved.destinationWalletId,
    resolved.destinationAmount,
    resolved.categoryId,
    resolved.note,
    JSON.stringify(resolved.tags),
    resolved.frequency,
    resolved.nextDueDate,
    resolved.timeOfDay,
    input.isActive ? 1 : 0,
    new Date().toISOString(),
    input.id,
  );
  return getRecurringRuleById(db, input.id)!;
}

export function removeRecurringRule(db: Db, id: number): void {
  const nowIso = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare('UPDATE pending_recurring SET deleted_at = ?, updated_at = ? WHERE rule_id = ?').run(
      nowIso,
      nowIso,
      id,
    );
    db.prepare('UPDATE recurring_rules SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
      nowIso,
      nowIso,
      id,
    );
  });
}

export function syncDueRecurring(db: Db, todayStr: string = toLocalDateStr(new Date())): PendingRecurring[] {
  const nowIso = new Date().toISOString();
  runInTransaction(db, () => {
    const dueRules = db
      .prepare(
        `SELECT * FROM recurring_rules WHERE deleted_at IS NULL AND is_active = 1 AND next_due_date <= ?`,
      )
      .all(todayStr) as Array<{
        id: number;
        type: TransactionType;
        amount: number;
        wallet_id: number;
        destination_wallet_id: number | null;
        destination_amount: number | null;
        category_id: number | null;
        note: string;
        tags_json: string;
        frequency: RecurringFrequency;
        next_due_date: string;
        time_of_day: string;
      }>;

    const insertPending = db.prepare(
      `INSERT OR IGNORE INTO pending_recurring (rule_id, due_date, status, snapshot_json, sync_id, updated_at, deleted_at)
       VALUES (?, ?, 'pending', ?, ?, ?, NULL)`,
    );
    const updateRuleDue = db.prepare(
      `UPDATE recurring_rules SET next_due_date = ?, updated_at = ? WHERE id = ?`,
    );

    for (const rule of dueRules) {
      const wallet = getWalletById(db, rule.wallet_id);
      if (!wallet) continue;
      const destWallet = rule.destination_wallet_id
        ? getWalletById(db, rule.destination_wallet_id)
        : null;
      const cat = rule.category_id ? getCategoryById(db, rule.category_id) : null;

      let tags: string[] = [];
      try {
        const parsed = JSON.parse(rule.tags_json);
        if (Array.isArray(parsed)) tags = parsed;
      } catch {
        tags = [];
      }

      let cursor = rule.next_due_date;
      let guard = 0;
      while (cursor <= todayStr && guard < 366) {
        const snapshot = {
          type: rule.type,
          amount: rule.amount,
          walletId: rule.wallet_id,
          walletName: wallet.name,
          walletCurrency: wallet.currency,
          destinationWalletId: rule.destination_wallet_id,
          destinationWalletName: destWallet ? destWallet.name : null,
          destinationAmount: rule.destination_amount,
          categoryId: rule.category_id,
          categoryName: cat ? cat.name : null,
          note: rule.note,
          tags,
          frequency: rule.frequency,
          timeOfDay: rule.time_of_day || '09:00',
        };
        insertPending.run(rule.id, cursor, JSON.stringify(snapshot), crypto.randomUUID(), nowIso);
        cursor = advanceDueDate(cursor, rule.frequency);
        guard++;
      }

      updateRuleDue.run(cursor, nowIso, rule.id);
    }
  });

  return listPendingRecurring(db);
}

export function listPendingRecurring(db: Db): PendingRecurring[] {
  const rows = db
    .prepare(
      `SELECT * FROM pending_recurring WHERE deleted_at IS NULL AND status = 'pending' ORDER BY due_date ASC, id ASC`,
    )
    .all() as Array<{
      id: number;
      rule_id: number;
      due_date: string;
      status: 'pending' | 'approved' | 'skipped';
      snapshot_json: string;
    }>;

  return rows.map((r) => ({
    id: r.id,
    ruleId: r.rule_id,
    dueDate: r.due_date,
    status: r.status,
    snapshot: JSON.parse(r.snapshot_json),
  }));
}

export function approvePendingRecurring(db: Db, pendingId: number): TransactionWithDetails {
  const row = db
    .prepare(`SELECT * FROM pending_recurring WHERE id = ? AND status = 'pending' AND deleted_at IS NULL`)
    .get(pendingId) as
    | {
        id: number;
        rule_id: number;
        due_date: string;
        snapshot_json: string;
      }
    | undefined;

  if (!row) {
    throw new Error('Pending recurring item not found or already processed');
  }

  const snapshot = JSON.parse(row.snapshot_json) as PendingRecurring['snapshot'];

  return runInTransaction(db, () => {
    const tx = createTransaction(db, {
      type: snapshot.type,
      amount: snapshot.amount,
      walletId: snapshot.walletId,
      destinationWalletId: snapshot.destinationWalletId,
      destinationAmount: snapshot.destinationAmount,
      categoryId: snapshot.categoryId,
      occurredAt: `${row.due_date}T${snapshot.timeOfDay || '09:00'}`,
      note: snapshot.note,
      tags: snapshot.tags,
      recurringId: row.rule_id,
    });

    db.prepare(`UPDATE pending_recurring SET status = 'approved', updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      pendingId,
    );
    return tx;
  });
}

export function skipPendingRecurring(db: Db, pendingId: number): void {
  db.prepare(
    `UPDATE pending_recurring SET status = 'skipped', updated_at = ? WHERE id = ? AND status = 'pending' AND deleted_at IS NULL`,
  ).run(new Date().toISOString(), pendingId);
}

