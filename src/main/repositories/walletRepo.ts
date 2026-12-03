import crypto from 'node:crypto';
import type { Db } from '../db/database';
import type {
  CreateWalletInput,
  DeleteResult,
  UpdateWalletInput,
  Wallet,
} from '../../shared/types';
import { toLocalDateTimeStr } from '../../shared/dateUtils';
import { roundMoney } from '../../shared/currency';

interface WalletRow {
  id: number;
  name: string;
  type: string;
  currency: string;
  exchange_rate: number;
  initial_balance: number;
  current_balance: number;
  is_archived: number;
  tx_count: number;
  created_at: string;
}

function mapWalletRow(row: WalletRow): Wallet {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    exchangeRate: row.exchange_rate,
    initialBalance: row.initial_balance,
    currentBalance: row.current_balance,
    isArchived: row.is_archived === 1,
    transactionCount: row.tx_count ?? 0,
    createdAt: row.created_at,
  };
}

export function listWallets(db: Db, includeArchived = false): Wallet[] {
  const where = includeArchived
    ? 'WHERE w.deleted_at IS NULL'
    : 'WHERE w.deleted_at IS NULL AND w.is_archived = 0';
  const rows = db
    .prepare(
      `SELECT w.*,
        (SELECT COUNT(1) FROM transactions t WHERE t.deleted_at IS NULL AND (t.wallet_id = w.id OR t.destination_wallet_id = w.id)) AS tx_count
       FROM wallets w
       ${where}
       ORDER BY w.is_archived ASC, w.id ASC`,
    )
    .all() as unknown as WalletRow[];
  return rows.map(mapWalletRow);
}

export function getWalletById(db: Db, id: number): Wallet | null {
  const row = db
    .prepare(
      `SELECT w.*,
        (SELECT COUNT(1) FROM transactions t WHERE t.deleted_at IS NULL AND (t.wallet_id = w.id OR t.destination_wallet_id = w.id)) AS tx_count
       FROM wallets w WHERE w.id = ? AND w.deleted_at IS NULL`,
    )
    .get(id) as unknown as WalletRow | undefined;
  return row ? mapWalletRow(row) : null;
}

export function createWallet(db: Db, input: CreateWalletInput): Wallet {
  const name = input.name.trim();
  if (!name) throw new Error('Wallet name is required');
  const currency = input.currency.trim().toUpperCase() || 'VND';
  const rate = Number(input.exchangeRate);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('Exchange rate must be greater than 0');
  }
  const initialBalance = roundMoney(Number(input.initialBalance) || 0, currency);
  const now = toLocalDateTimeStr(new Date());
  const nowIso = new Date().toISOString();

  const res = db
    .prepare(
      `INSERT INTO wallets (name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at, sync_id, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL)`,
    )
    .run(
      name,
      input.type || 'cash',
      currency,
      rate,
      initialBalance,
      initialBalance,
      now,
      crypto.randomUUID(),
      nowIso,
    );

  return getWalletById(db, Number(res.lastInsertRowid))!;
}

export function updateWallet(db: Db, input: UpdateWalletInput): Wallet {
  const existing = getWalletById(db, input.id);
  if (!existing) throw new Error('Wallet not found');
  const name = input.name.trim();
  if (!name) throw new Error('Wallet name is required');
  const currency = input.currency.trim().toUpperCase() || existing.currency;
  const rate = Number(input.exchangeRate);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error('Exchange rate must be greater than 0');
  }

  const nextBalance =
    input.currentBalance !== undefined && Number.isFinite(Number(input.currentBalance))
      ? roundMoney(Number(input.currentBalance), currency)
      : existing.currentBalance;

  // Keep initial_balance mathematically aligned so 2-way sync balance recomputation always preserves edits
  const txEffectSum = existing.currentBalance - existing.initialBalance;
  const nextInitial =
    input.currentBalance !== undefined
      ? roundMoney(nextBalance - txEffectSum, currency)
      : existing.initialBalance;

  db.prepare(
    `UPDATE wallets SET name = ?, type = ?, currency = ?, exchange_rate = ?, initial_balance = ?, current_balance = ?, updated_at = ? WHERE id = ?`,
  ).run(
    name,
    input.type || existing.type,
    currency,
    rate,
    nextInitial,
    nextBalance,
    new Date().toISOString(),
    input.id,
  );

  return getWalletById(db, input.id)!;
}

export function archiveWallet(db: Db, id: number, archived: boolean): Wallet {
  const existing = getWalletById(db, id);
  if (!existing) throw new Error('Wallet not found');
  db.prepare('UPDATE wallets SET is_archived = ?, updated_at = ? WHERE id = ?').run(
    archived ? 1 : 0,
    new Date().toISOString(),
    id,
  );
  return getWalletById(db, id)!;
}

export function removeWallet(db: Db, id: number): DeleteResult {
  const existing = getWalletById(db, id);
  if (!existing) throw new Error('Wallet not found');

  const txRef = db
    .prepare(
      'SELECT COUNT(1) AS cnt FROM transactions WHERE deleted_at IS NULL AND (wallet_id = ? OR destination_wallet_id = ?)',
    )
    .get(id, id) as { cnt: number };
  const recRef = db
    .prepare(
      'SELECT COUNT(1) AS cnt FROM recurring_rules WHERE deleted_at IS NULL AND (wallet_id = ? OR destination_wallet_id = ?)',
    )
    .get(id, id) as { cnt: number };

  if (txRef.cnt > 0 || recRef.cnt > 0) {
    return { action: 'must_archive' };
  }

  const nowIso = new Date().toISOString();
  db.prepare('UPDATE wallets SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    nowIso,
    nowIso,
    id,
  );
  return { action: 'deleted' };
}

export function adjustWalletBalance(db: Db, walletId: number, delta: number, currency: string): void {
  const wallet = getWalletById(db, walletId);
  if (!wallet) throw new Error('Wallet not found');
  const nextBalance = roundMoney(wallet.currentBalance + delta, currency);
  db.prepare('UPDATE wallets SET current_balance = ? WHERE id = ?').run(nextBalance, walletId);
}
