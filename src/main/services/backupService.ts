import crypto from 'node:crypto';
import fs from 'node:fs';
import { z } from 'zod';
import { runInTransaction, type Db } from '../db/database';
import { getSettings, updateSettings } from '../repositories/settingsRepo';

const BackupSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  settings: z.object({
    language: z.enum(['vi', 'en']),
    primaryCurrency: z.string().min(1),
    theme: z.enum(['light', 'dark']),
  }),
  wallets: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      type: z.string(),
      currency: z.string(),
      exchange_rate: z.number(),
      initial_balance: z.number(),
      current_balance: z.number(),
      is_archived: z.number().int(),
      created_at: z.string(),
      sync_id: z.string().optional(),
      updated_at: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
  categories: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      kind: z.enum(['income', 'expense']),
      icon: z.string(),
      color: z.string(),
      is_default: z.number().int(),
      is_archived: z.number().int(),
      sync_id: z.string().optional(),
      updated_at: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
  transactions: z.array(
    z.object({
      id: z.number().int(),
      type: z.enum(['income', 'expense', 'transfer']),
      amount: z.number(),
      wallet_id: z.number().int(),
      destination_wallet_id: z.number().int().nullable(),
      destination_amount: z.number().nullable(),
      category_id: z.number().int().nullable(),
      category_ids_json: z.string().optional(),
      occurred_at: z.string(),
      note: z.string(),
      tags_json: z.string(),
      recurring_id: z.number().int().nullable(),
      created_at: z.string(),
      updated_at: z.string(),
      sync_id: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
  budgets: z.array(
    z.object({
      id: z.number().int(),
      month: z.string(),
      category_id: z.number().int().nullable(),
      limit_amount: z.number(),
      sync_id: z.string().optional(),
      updated_at: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
  recurring_rules: z.array(
    z.object({
      id: z.number().int(),
      type: z.enum(['income', 'expense', 'transfer']),
      amount: z.number(),
      wallet_id: z.number().int(),
      destination_wallet_id: z.number().int().nullable(),
      destination_amount: z.number().nullable(),
      category_id: z.number().int().nullable(),
      category_ids_json: z.string().optional(),
      note: z.string(),
      tags_json: z.string(),
      frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
      next_due_date: z.string(),
      time_of_day: z.string(),
      is_active: z.number().int(),
      sync_id: z.string().optional(),
      updated_at: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
  pending_recurring: z.array(
    z.object({
      id: z.number().int(),
      rule_id: z.number().int(),
      due_date: z.string(),
      status: z.enum(['pending', 'approved', 'skipped']),
      snapshot_json: z.string(),
      sync_id: z.string().optional(),
      updated_at: z.string().optional(),
      deleted_at: z.string().nullable().optional(),
    }),
  ),
});

export function exportJsonBackupString(db: Db): string {
  const settings = getSettings(db);
  const payload = {
    version: 1 as const,
    exportedAt: new Date().toISOString(),
    settings: {
      language: settings.language,
      primaryCurrency: settings.primaryCurrency,
      theme: settings.theme,
    },
    wallets: db.prepare('SELECT * FROM wallets ORDER BY id ASC').all(),
    categories: db.prepare('SELECT * FROM categories ORDER BY id ASC').all(),
    transactions: db.prepare('SELECT * FROM transactions ORDER BY id ASC').all(),
    budgets: db.prepare('SELECT * FROM budgets ORDER BY id ASC').all(),
    recurring_rules: db.prepare('SELECT * FROM recurring_rules ORDER BY id ASC').all(),
    pending_recurring: db.prepare('SELECT * FROM pending_recurring ORDER BY id ASC').all(),
  };
  return JSON.stringify(payload, null, 2);
}

export function importJsonBackupString(db: Db, rawJson: string): void {
  const parsed = BackupSchema.parse(JSON.parse(rawJson));

  const nowIso = new Date().toISOString();
  runInTransaction(db, () => {
    db.exec(`
      DELETE FROM pending_recurring;
      DELETE FROM recurring_rules;
      DELETE FROM budgets;
      DELETE FROM transactions;
      DELETE FROM categories;
      DELETE FROM wallets;
    `);

    const insertWallet = db.prepare(
      `INSERT INTO wallets (id, name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const w of parsed.wallets) {
      insertWallet.run(
        w.id,
        w.name,
        w.type,
        w.currency,
        w.exchange_rate,
        w.initial_balance,
        w.current_balance,
        w.is_archived,
        w.created_at,
        w.sync_id || crypto.randomUUID(),
        w.updated_at || nowIso,
        w.deleted_at ?? null,
      );
    }

    const insertCat = db.prepare(
      `INSERT INTO categories (id, name, kind, icon, color, is_default, is_archived, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of parsed.categories) {
      insertCat.run(
        c.id,
        c.name,
        c.kind,
        c.icon,
        c.color,
        c.is_default,
        c.is_archived,
        c.sync_id || crypto.randomUUID(),
        c.updated_at || nowIso,
        c.deleted_at ?? null,
      );
    }

    const insertTx = db.prepare(
      `INSERT INTO transactions
        (id, type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, category_ids_json, occurred_at, note, tags_json, recurring_id, created_at, updated_at, sync_id, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const t of parsed.transactions) {
      const catIdsJson =
        t.category_ids_json ?? (t.category_id != null ? JSON.stringify([t.category_id]) : '[]');
      insertTx.run(
        t.id,
        t.type,
        t.amount,
        t.wallet_id,
        t.destination_wallet_id,
        t.destination_amount,
        t.category_id,
        catIdsJson,
        t.occurred_at,
        t.note,
        t.tags_json,
        t.recurring_id,
        t.created_at,
        t.updated_at,
        t.sync_id || crypto.randomUUID(),
        t.deleted_at ?? null,
      );
    }

    const insertBudget = db.prepare(
      `INSERT INTO budgets (id, month, category_id, limit_amount, sync_id, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const b of parsed.budgets) {
      insertBudget.run(
        b.id,
        b.month,
        b.category_id,
        b.limit_amount,
        b.sync_id || crypto.randomUUID(),
        b.updated_at || nowIso,
        b.deleted_at ?? null,
      );
    }

    const insertRule = db.prepare(
      `INSERT INTO recurring_rules
        (id, type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, category_ids_json, note, tags_json, frequency, next_due_date, time_of_day, is_active, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const r of parsed.recurring_rules) {
      const catIdsJson =
        r.category_ids_json ?? (r.category_id != null ? JSON.stringify([r.category_id]) : '[]');
      insertRule.run(
        r.id,
        r.type,
        r.amount,
        r.wallet_id,
        r.destination_wallet_id,
        r.destination_amount,
        r.category_id,
        catIdsJson,
        r.note,
        r.tags_json,
        r.frequency,
        r.next_due_date,
        r.time_of_day,
        r.is_active,
        r.sync_id || crypto.randomUUID(),
        r.updated_at || nowIso,
        r.deleted_at ?? null,
      );
    }

    const insertPending = db.prepare(
      `INSERT INTO pending_recurring (id, rule_id, due_date, status, snapshot_json, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const p of parsed.pending_recurring) {
      insertPending.run(
        p.id,
        p.rule_id,
        p.due_date,
        p.status,
        p.snapshot_json,
        p.sync_id || crypto.randomUUID(),
        p.updated_at || nowIso,
        p.deleted_at ?? null,
      );
    }

    updateSettings(db, parsed.settings);
  });
}

export function exportSqliteBackupFile(db: Db, dbPath: string, destPath: string): void {
  if (dbPath === ':memory:') {
    throw new Error('Cannot export in-memory database file');
  }
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  fs.copyFileSync(dbPath, destPath);
}

