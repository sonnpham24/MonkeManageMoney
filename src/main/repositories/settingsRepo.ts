import type { Db } from '../db/database';
import type { AppSettings, Language, ThemeMode } from '../../shared/types';

export function getRawSetting(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setRawSetting(db: Db, key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(key, value);
}

export function deleteRawSetting(db: Db, key: string): void {
  db.prepare('DELETE FROM settings WHERE key = ?').run(key);
}

export function getSettings(db: Db): AppSettings {
  const lang = (getRawSetting(db, 'language') || 'vi') as Language;
  const primaryCurrency = (getRawSetting(db, 'primary_currency') || 'VND').toUpperCase();
  const theme = (getRawSetting(db, 'theme') || 'light') as ThemeMode;
  const pinEnabled = getRawSetting(db, 'pin_enabled') === 'true';
  const rawWalletId = getRawSetting(db, 'default_receipt_wallet_id');
  const parsedWalletId = rawWalletId ? Number(rawWalletId) : null;
  const defaultReceiptWalletId =
    parsedWalletId && Number.isInteger(parsedWalletId) && parsedWalletId > 0 ? parsedWalletId : null;

  return {
    language: lang === 'en' ? 'en' : 'vi',
    primaryCurrency,
    theme: theme === 'dark' ? 'dark' : 'light',
    pinEnabled,
    defaultReceiptWalletId,
  };
}

export function updateSettings(
  db: Db,
  patch: Partial<Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme' | 'defaultReceiptWalletId'>>,
): AppSettings {
  if (patch.language) {
    setRawSetting(db, 'language', patch.language === 'en' ? 'en' : 'vi');
  }
  if (patch.primaryCurrency && patch.primaryCurrency.trim()) {
    setRawSetting(db, 'primary_currency', patch.primaryCurrency.trim().toUpperCase());
  }
  if (patch.theme) {
    setRawSetting(db, 'theme', patch.theme === 'dark' ? 'dark' : 'light');
  }
  if (patch.defaultReceiptWalletId !== undefined) {
    if (patch.defaultReceiptWalletId && Number.isInteger(patch.defaultReceiptWalletId)) {
      setRawSetting(db, 'default_receipt_wallet_id', String(patch.defaultReceiptWalletId));
    } else {
      deleteRawSetting(db, 'default_receipt_wallet_id');
    }
  }
  return getSettings(db);
}

