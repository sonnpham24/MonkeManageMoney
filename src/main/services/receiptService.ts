import crypto from 'node:crypto';
import { runInTransaction, type Db } from '../db/database';
import { getSettings } from '../repositories/settingsRepo';
import { getWalletById } from '../repositories/walletRepo';
import { listCategories } from '../repositories/categoryRepo';
import { createTransaction, suggestCategoryAndTags } from './transactionService';
import { parseCategoryIdsJson } from '../../shared/categoryUtils';
import { parseBankReceiptText } from '../../shared/receiptParser';
import { roundMoney } from '../../shared/currency';
import type {
  CreatePendingReceiptInput,
  CreateTransactionInput,
  PendingReceipt,
  PendingReceiptSource,
  PendingReceiptStatus,
  TransactionWithDetails,
} from '../../shared/types';

interface PendingReceiptRow {
  id: number;
  status: PendingReceiptStatus;
  source: PendingReceiptSource;
  type: 'income' | 'expense';
  amount: number;
  wallet_id: number | null;
  category_ids_json: string;
  occurred_at: string;
  note: string;
  tags_json: string;
  reference_code: string;
  fingerprint: string;
  raw_text: string;
  created_at: string;
}

function hydratePendingReceiptRow(db: Db, row: PendingReceiptRow): PendingReceipt {
  const wallet = row.wallet_id != null ? getWalletById(db, row.wallet_id) : null;
  const catIds = parseCategoryIdsJson(row.category_ids_json, null);
  const allCats = listCategories(db, true);
  const catMap = new Map(allCats.map((c) => [c.id, c.name]));

  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags_json);
    if (Array.isArray(parsed)) tags = parsed;
  } catch {
    tags = [];
  }

  return {
    id: row.id,
    status: row.status,
    source: row.source,
    type: row.type,
    amount: row.amount,
    walletId: wallet ? wallet.id : null,
    walletName: wallet ? wallet.name : null,
    categoryIds: catIds.filter((cid) => catMap.has(cid)),
    categoryNames: catIds.map((cid) => catMap.get(cid)).filter((n): n is string => Boolean(n)),
    occurredAt: row.occurred_at,
    note: row.note,
    tags,
    referenceCode: row.reference_code,
    fingerprint: row.fingerprint,
    rawText: row.raw_text,
    createdAt: row.created_at,
  };
}

export function listPendingReceipts(db: Db): PendingReceipt[] {
  const rows = db
    .prepare(
      `SELECT id, status, source, type, amount, wallet_id, category_ids_json, occurred_at, note, tags_json, reference_code, fingerprint, raw_text, created_at
       FROM pending_receipts
       WHERE deleted_at IS NULL AND status = 'pending'
       ORDER BY occurred_at DESC, id DESC`,
    )
    .all() as unknown as PendingReceiptRow[];

  return rows.map((r) => hydratePendingReceiptRow(db, r));
}

export function createPendingReceipt(
  db: Db,
  input: CreatePendingReceiptInput,
): { receipt: PendingReceipt; deduplicated: boolean } {
  const settings = getSettings(db);
  const parsed = parseBankReceiptText(input.rawText || '');

  const type = input.type ?? parsed.type;
  const rawAmount = input.amount !== undefined ? input.amount : parsed.amount;
  const amount =
    Number.isFinite(rawAmount) && rawAmount > 0
      ? roundMoney(rawAmount, settings.primaryCurrency)
      : 0;
  const occurredAt = input.occurredAt || parsed.occurredAt;
  const note = (input.note !== undefined ? input.note : parsed.note).trim();
  const referenceCode = (input.referenceCode ?? parsed.referenceCode).trim().toUpperCase();
  const fingerprint = (input.fingerprint || parsed.fingerprint).trim();
  const source: PendingReceiptSource = input.source ?? 'image_upload';

  if (fingerprint) {
    const existing = db
      .prepare(
        `SELECT id, status, source, type, amount, wallet_id, category_ids_json, occurred_at, note, tags_json, reference_code, fingerprint, raw_text, created_at
         FROM pending_receipts
         WHERE deleted_at IS NULL AND fingerprint = ? AND status IN ('pending', 'approved')
         LIMIT 1`,
      )
      .get(fingerprint) as PendingReceiptRow | undefined;

    if (existing) {
      return { receipt: hydratePendingReceiptRow(db, existing), deduplicated: true };
    }
  }

  let walletId: number | null =
    input.walletId !== undefined ? input.walletId : (settings.defaultReceiptWalletId ?? null);
  if (walletId != null) {
    const w = getWalletById(db, walletId);
    if (!w || w.isArchived) walletId = null;
  }

  const suggestion = suggestCategoryAndTags(db, note, type);
  const categoryIds =
    input.categoryIds && input.categoryIds.length > 0
      ? input.categoryIds
      : (suggestion.categoryIds ?? (suggestion.categoryId ? [suggestion.categoryId] : []));
  const tags = input.tags && input.tags.length > 0 ? input.tags : suggestion.tags;

  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO pending_receipts
        (status, source, type, amount, wallet_id, category_ids_json, occurred_at, note, tags_json, reference_code, fingerprint, raw_text, created_at, sync_id, updated_at, deleted_at)
       VALUES ('pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    )
    .run(
      source,
      type,
      amount,
      walletId,
      JSON.stringify(categoryIds),
      occurredAt,
      note,
      JSON.stringify(tags),
      referenceCode,
      fingerprint,
      input.rawText ?? '',
      nowIso,
      crypto.randomUUID(),
      nowIso,
    );

  const created = db
    .prepare(
      `SELECT id, status, source, type, amount, wallet_id, category_ids_json, occurred_at, note, tags_json, reference_code, fingerprint, raw_text, created_at
       FROM pending_receipts WHERE id = ?`,
    )
    .get(Number(res.lastInsertRowid)) as unknown as PendingReceiptRow;

  return { receipt: hydratePendingReceiptRow(db, created), deduplicated: false };
}

export function approvePendingReceipt(
  db: Db,
  receiptId: number,
  txInput: CreateTransactionInput,
): TransactionWithDetails {
  return runInTransaction(db, () => {
    const existing = db
      .prepare('SELECT id, status FROM pending_receipts WHERE id = ? AND deleted_at IS NULL')
      .get(receiptId) as { id: number; status: PendingReceiptStatus } | undefined;

    if (!existing) throw new Error('Pending receipt not found');
    if (existing.status !== 'pending') throw new Error('Pending receipt already processed');

    const createdTx = createTransaction(db, txInput);
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE pending_receipts SET status = 'approved', updated_at = ? WHERE id = ?`,
    ).run(nowIso, receiptId);

    return createdTx;
  });
}

export function discardPendingReceipt(db: Db, receiptId: number): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE pending_receipts SET status = 'discarded', deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
  ).run(nowIso, nowIso, receiptId);
}

