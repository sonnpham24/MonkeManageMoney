import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { seedInitialData } from './seed';

export type Db = DatabaseSync;

const txDepthMap = new WeakMap<Db, number>();

export function openDatabase(dbPath: string): Db {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  runMigrations(db);
  seedInitialData(db);
  return db;
}

export function runInTransaction<T>(db: Db, fn: () => T): T {
  const depth = txDepthMap.get(db) ?? 0;
  if (depth === 0) {
    db.exec('BEGIN IMMEDIATE;');
  } else {
    db.exec(`SAVEPOINT sp_${depth};`);
  }
  txDepthMap.set(db, depth + 1);

  try {
    const result = fn();
    if (depth === 0) {
      db.exec('COMMIT;');
    } else {
      db.exec(`RELEASE SAVEPOINT sp_${depth};`);
    }
    return result;
  } catch (err) {
    try {
      if (depth === 0) {
        db.exec('ROLLBACK;');
      } else {
        db.exec(`ROLLBACK TO SAVEPOINT sp_${depth};`);
        db.exec(`RELEASE SAVEPOINT sp_${depth};`);
      }
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  } finally {
    txDepthMap.set(db, depth);
  }
}

function ensureColumn(db: Db, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function backfillSyncColumns(db: Db, table: string, fallbackUpdatedAt?: string): void {
  const rows = db
    .prepare(`SELECT id, sync_id, updated_at FROM ${table} WHERE sync_id IS NULL OR sync_id = '' OR updated_at IS NULL OR updated_at = ''`)
    .all() as Array<{ id: number; sync_id: string | null; updated_at: string | null }>;

  if (rows.length === 0) return;

  const updateStmt = db.prepare(
    `UPDATE ${table} SET sync_id = ?, updated_at = ? WHERE id = ?`,
  );
  const now = fallbackUpdatedAt ?? new Date().toISOString();
  for (const row of rows) {
    updateStmt.run(row.sync_id || crypto.randomUUID(), row.updated_at || now, row.id);
  }
}

export function runMigrations(db: Db): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'cash',
      currency TEXT NOT NULL DEFAULT 'VND',
      exchange_rate REAL NOT NULL DEFAULT 1,
      initial_balance REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('income', 'expense')),
      icon TEXT NOT NULL DEFAULT 'Tag',
      color TEXT NOT NULL DEFAULT '#64748b',
      is_default INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      amount REAL NOT NULL CHECK(amount > 0),
      wallet_id INTEGER NOT NULL REFERENCES wallets(id),
      destination_wallet_id INTEGER REFERENCES wallets(id),
      destination_amount REAL,
      category_id INTEGER REFERENCES categories(id),
      occurred_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      recurring_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_occurred_at ON transactions(occurred_at);
    CREATE INDEX IF NOT EXISTS idx_tx_wallet_id ON transactions(wallet_id);
    CREATE INDEX IF NOT EXISTS idx_tx_dest_wallet_id ON transactions(destination_wallet_id);
    CREATE INDEX IF NOT EXISTS idx_tx_category_id ON transactions(category_id);

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      month TEXT NOT NULL,
      category_id INTEGER REFERENCES categories(id),
      limit_amount REAL NOT NULL CHECK(limit_amount > 0)
    );

    CREATE TABLE IF NOT EXISTS recurring_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      amount REAL NOT NULL CHECK(amount > 0),
      wallet_id INTEGER NOT NULL REFERENCES wallets(id),
      destination_wallet_id INTEGER REFERENCES wallets(id),
      destination_amount REAL,
      category_id INTEGER REFERENCES categories(id),
      note TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      frequency TEXT NOT NULL CHECK(frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
      next_due_date TEXT NOT NULL,
      time_of_day TEXT NOT NULL DEFAULT '09:00',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS pending_recurring (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_id INTEGER NOT NULL REFERENCES recurring_rules(id) ON DELETE CASCADE,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'skipped')) DEFAULT 'pending',
      snapshot_json TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_rule_due
      ON pending_recurring(rule_id, due_date);

    CREATE TABLE IF NOT EXISTS pending_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'discarded')) DEFAULT 'pending',
      source TEXT NOT NULL CHECK(source IN ('android_share', 'image_upload')) DEFAULT 'image_upload',
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')) DEFAULT 'expense',
      amount REAL NOT NULL DEFAULT 0,
      wallet_id INTEGER REFERENCES wallets(id) ON DELETE SET NULL,
      category_ids_json TEXT NOT NULL DEFAULT '[]',
      occurred_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      reference_code TEXT NOT NULL DEFAULT '',
      fingerprint TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pending_receipts_fp
      ON pending_receipts(fingerprint);
  `);

  // Reversible/idempotent sync metadata migration (preserves 100% existing local rows)
  const syncTables = [
    'wallets',
    'categories',
    'transactions',
    'budgets',
    'recurring_rules',
    'pending_recurring',
    'pending_receipts',
  ] as const;

  for (const tbl of syncTables) {
    ensureColumn(db, tbl, 'sync_id', 'TEXT');
    ensureColumn(db, tbl, 'updated_at', 'TEXT');
    ensureColumn(db, tbl, 'deleted_at', 'TEXT');
    backfillSyncColumns(db, tbl);
    db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${tbl}_sync_id ON ${tbl}(sync_id);`);
  }

  // Recreate budget uniqueness indexes excluding soft-deleted rows
  db.exec(`
    DROP INDEX IF EXISTS idx_budgets_overall_month;
    DROP INDEX IF EXISTS idx_budgets_cat_month;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_overall_month
      ON budgets(month) WHERE category_id IS NULL AND deleted_at IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_budgets_cat_month
      ON budgets(month, category_id) WHERE category_id IS NOT NULL AND deleted_at IS NULL;
  `);

  // Multi-category support migration for transactions and recurring_rules
  ensureColumn(db, 'transactions', 'category_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'recurring_rules', 'category_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  db.exec(`
    UPDATE transactions
    SET category_ids_json = '[' || category_id || ']'
    WHERE category_id IS NOT NULL
      AND (category_ids_json IS NULL OR category_ids_json = '' OR category_ids_json = '[]');

    UPDATE recurring_rules
    SET category_ids_json = '[' || category_id || ']'
    WHERE category_id IS NOT NULL
      AND (category_ids_json IS NULL OR category_ids_json = '' OR category_ids_json = '[]');
  `);
}
