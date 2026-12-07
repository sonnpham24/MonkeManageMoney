import type { Db } from './database';
import { toLocalDateTimeStr } from '../../shared/dateUtils';
import {
  DEFAULT_CASH_WALLET_SYNC_ID,
  DEFAULT_SEED_CATEGORIES,
  DEFAULT_SEED_SETTINGS,
} from '../../shared/seedDefaults';

export function seedInitialData(db: Db): void {
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
  );
  for (const [k, v] of Object.entries(DEFAULT_SEED_SETTINGS)) {
    insertSetting.run(k, v);
  }

  const nowIso = new Date().toISOString();

  const catCountRow = db
    .prepare('SELECT COUNT(1) AS cnt FROM categories WHERE deleted_at IS NULL')
    .get() as { cnt: number };
  if (catCountRow.cnt === 0) {
    const insertCat = db.prepare(
      `INSERT INTO categories (name, kind, icon, color, is_default, is_archived, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, 1, 0, ?, ?, NULL)`,
    );
    for (const cat of DEFAULT_SEED_CATEGORIES) {
      insertCat.run(cat.name, cat.kind, cat.icon, cat.color, cat.syncId, nowIso);
    }
  }

  const walletCountRow = db
    .prepare('SELECT COUNT(1) AS cnt FROM wallets WHERE deleted_at IS NULL')
    .get() as { cnt: number };
  if (walletCountRow.cnt === 0) {
    db.prepare(
      `INSERT INTO wallets (name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at, sync_id, updated_at, deleted_at)
       VALUES (?, 'cash', 'VND', 1, 0, 0, 0, ?, ?, ?, NULL)`,
    ).run('Tiền mặt', toLocalDateTimeStr(new Date()), DEFAULT_CASH_WALLET_SYNC_ID, nowIso);
  }
}
