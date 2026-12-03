import crypto from 'node:crypto';
import type { Db } from './database';
import { toLocalDateTimeStr } from '../../shared/dateUtils';

const DEFAULT_SETTINGS: Record<string, string> = {
  language: 'vi',
  primary_currency: 'VND',
  theme: 'light',
  pin_enabled: 'false',
};

const DEFAULT_CATEGORIES: Array<{ name: string; kind: 'income' | 'expense'; icon: string; color: string }> = [
  { name: 'Ăn uống', kind: 'expense', icon: 'Utensils', color: '#f97316' },
  { name: 'Di chuyển', kind: 'expense', icon: 'Car', color: '#3b82f6' },
  { name: 'Nhà cửa & Hóa đơn', kind: 'expense', icon: 'Home', color: '#8b5cf6' },
  { name: 'Mua sắm', kind: 'expense', icon: 'ShoppingBag', color: '#ec4899' },
  { name: 'Sức khỏe', kind: 'expense', icon: 'HeartPulse', color: '#ef4444' },
  { name: 'Giải trí', kind: 'expense', icon: 'Gamepad2', color: '#14b8a6' },
  { name: 'Giáo dục', kind: 'expense', icon: 'BookOpen', color: '#6366f1' },
  { name: 'Chi khác', kind: 'expense', icon: 'MoreHorizontal', color: '#64748b' },
  { name: 'Lương', kind: 'income', icon: 'Briefcase', color: '#10b981' },
  { name: 'Thưởng', kind: 'income', icon: 'Gift', color: '#22c55e' },
  { name: 'Đầu tư', kind: 'income', icon: 'TrendingUp', color: '#06b6d4' },
  { name: 'Thu khác', kind: 'income', icon: 'PlusCircle', color: '#64748b' },
];

export function seedInitialData(db: Db): void {
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
  );
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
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
    for (const cat of DEFAULT_CATEGORIES) {
      insertCat.run(cat.name, cat.kind, cat.icon, cat.color, crypto.randomUUID(), nowIso);
    }
  }

  const walletCountRow = db
    .prepare('SELECT COUNT(1) AS cnt FROM wallets WHERE deleted_at IS NULL')
    .get() as { cnt: number };
  if (walletCountRow.cnt === 0) {
    db.prepare(
      `INSERT INTO wallets (name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at, sync_id, updated_at, deleted_at)
       VALUES (?, 'cash', 'VND', 1, 0, 0, 0, ?, ?, ?, NULL)`,
    ).run('Tiền mặt', toLocalDateTimeStr(new Date()), crypto.randomUUID(), nowIso);
  }
}
