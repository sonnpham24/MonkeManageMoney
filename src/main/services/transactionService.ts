import crypto from 'node:crypto';
import { runInTransaction, type Db } from '../db/database';
import { getSettings } from '../repositories/settingsRepo';
import { adjustWalletBalance, getWalletById } from '../repositories/walletRepo';
import { getCategoryById, listCategories } from '../repositories/categoryRepo';
import {
  roundMoney,
  suggestTransferDestinationAmount,
  toPrimaryCurrency,
} from '../../shared/currency';
import { normalizeCategoryIdList, parseCategoryIdsJson } from '../../shared/categoryUtils';
import { isValidIsoDateTime, toLocalDateTimeStr } from '../../shared/dateUtils';
import type {
  CategoryKind,
  CategorySummary,
  CreateTransactionInput,
  SuggestionResult,
  TransactionFilter,
  TransactionType,
  TransactionWithDetails,
  UpdateTransactionInput,
} from '../../shared/types';

interface TxJoinedRow {
  id: number;
  type: TransactionType;
  amount: number;
  wallet_id: number;
  destination_wallet_id: number | null;
  destination_amount: number | null;
  category_id: number | null;
  category_ids_json: string | null;
  occurred_at: string;
  note: string;
  tags_json: string;
  recurring_id: number | null;
  created_at: string;
  updated_at: string;
  wallet_name: string;
  wallet_currency: string;
  wallet_exchange_rate: number;
  dest_wallet_name: string | null;
  dest_wallet_currency: string | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
}

function safeParseTags(tagsJson: string): string[] {
  try {
    const parsed = JSON.parse(tagsJson);
    return Array.isArray(parsed) ? parsed.filter((t) => typeof t === 'string' && t.trim() !== '') : [];
  } catch {
    return [];
  }
}

export function normalizeTags(tags?: string[]): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim().replace(/^#/, '');
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      out.push(clean);
    }
  }
  return out;
}

function mapTxRow(
  row: TxJoinedRow,
  primaryCurrency: string,
  catMap: Map<number, CategorySummary>,
): TransactionWithDetails {
  const categoryIds = parseCategoryIdsJson(row.category_ids_json, row.category_id);
  const categories: CategorySummary[] = categoryIds
    .map((id) => catMap.get(id))
    .filter((c): c is CategorySummary => Boolean(c));
  const primaryCat = categories[0];

  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    walletId: row.wallet_id,
    destinationWalletId: row.destination_wallet_id,
    destinationAmount: row.destination_amount,
    categoryId: categoryIds[0] ?? row.category_id,
    categoryIds,
    occurredAt: row.occurred_at,
    note: row.note,
    tags: safeParseTags(row.tags_json),
    recurringId: row.recurring_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    walletName: row.wallet_name,
    walletCurrency: row.wallet_currency,
    walletExchangeRate: row.wallet_exchange_rate,
    destinationWalletName: row.dest_wallet_name,
    destinationWalletCurrency: row.dest_wallet_currency,
    categoryName:
      categories.length > 0 ? categories.map((c) => c.name).join(', ') : row.category_name,
    categoryColor: primaryCat?.color ?? row.category_color,
    categoryIcon: primaryCat?.icon ?? row.category_icon,
    categories,
    primaryAmount: toPrimaryCurrency(row.amount, row.wallet_exchange_rate, primaryCurrency),
  };
}

function loadCategorySummaryMap(db: Db): Map<number, CategorySummary> {
  return new Map(
    listCategories(db, true).map((c) => [
      c.id,
      { id: c.id, name: c.name, color: c.color, icon: c.icon },
    ]),
  );
}

const TX_SELECT = `
  SELECT t.*,
    w.name AS wallet_name,
    w.currency AS wallet_currency,
    w.exchange_rate AS wallet_exchange_rate,
    dw.name AS dest_wallet_name,
    dw.currency AS dest_wallet_currency,
    c.name AS category_name,
    c.color AS category_color,
    c.icon AS category_icon
  FROM transactions t
  JOIN wallets w ON w.id = t.wallet_id
  LEFT JOIN wallets dw ON dw.id = t.destination_wallet_id
  LEFT JOIN categories c ON c.id = t.category_id
`;

export function getTransactionById(db: Db, id: number): TransactionWithDetails | null {
  const settings = getSettings(db);
  const row = db
    .prepare(`${TX_SELECT} WHERE t.id = ? AND t.deleted_at IS NULL`)
    .get(id) as unknown as TxJoinedRow | undefined;
  return row ? mapTxRow(row, settings.primaryCurrency, loadCategorySummaryMap(db)) : null;
}

function applyBalanceEffect(
  db: Db,
  tx: {
    type: TransactionType;
    amount: number;
    walletId: number;
    walletCurrency: string;
    destinationWalletId: number | null;
    destinationWalletCurrency: string | null;
    destinationAmount: number | null;
  },
  sign: 1 | -1,
): void {
  if (tx.type === 'income') {
    adjustWalletBalance(db, tx.walletId, sign * tx.amount, tx.walletCurrency);
  } else if (tx.type === 'expense') {
    adjustWalletBalance(db, tx.walletId, -sign * tx.amount, tx.walletCurrency);
  } else if (tx.type === 'transfer') {
    adjustWalletBalance(db, tx.walletId, -sign * tx.amount, tx.walletCurrency);
    if (tx.destinationWalletId && tx.destinationWalletCurrency) {
      const destAmt = tx.destinationAmount ?? tx.amount;
      adjustWalletBalance(db, tx.destinationWalletId, sign * destAmt, tx.destinationWalletCurrency);
    }
  }
}

function validateAndResolveTxInput(db: Db, input: CreateTransactionInput) {
  const wallet = getWalletById(db, input.walletId);
  if (!wallet) throw new Error('Source wallet not found');

  const rawAmount = Number(input.amount);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  const amount = roundMoney(rawAmount, wallet.currency);
  if (amount <= 0) throw new Error('Amount must be greater than 0');

  let destinationWalletId: number | null = null;
  let destinationWalletCurrency: string | null = null;
  let destinationAmount: number | null = null;
  let categoryIds: number[] = [];

  if (input.type === 'transfer') {
    if (!input.destinationWalletId) {
      throw new Error('Destination wallet is required for transfers');
    }
    if (input.destinationWalletId === input.walletId) {
      throw new Error('Source and destination wallets must be different');
    }
    const destWallet = getWalletById(db, input.destinationWalletId);
    if (!destWallet) throw new Error('Destination wallet not found');

    destinationWalletId = destWallet.id;
    destinationWalletCurrency = destWallet.currency;
    if (input.destinationAmount != null && Number.isFinite(Number(input.destinationAmount))) {
      destinationAmount = roundMoney(Number(input.destinationAmount), destWallet.currency);
    } else {
      destinationAmount = suggestTransferDestinationAmount(
        amount,
        wallet.exchangeRate,
        destWallet.exchangeRate,
        destWallet.currency,
      );
    }
    if (destinationAmount <= 0) {
      throw new Error('Destination amount must be greater than 0');
    }
  } else {
    categoryIds = normalizeCategoryIdList(input.categoryIds, input.categoryId);
    if (categoryIds.length === 0) {
      throw new Error('Category is required for income/expense');
    }
    for (const cid of categoryIds) {
      const category = getCategoryById(db, cid);
      if (!category) throw new Error('Category not found');
      if (category.kind !== input.type) {
        throw new Error('Category kind does not match transaction type');
      }
    }
  }

  const resolvedOccurredAt = input.occurredAt || toLocalDateTimeStr(new Date());
  if (!isValidIsoDateTime(resolvedOccurredAt)) {
    throw new Error('Invalid transaction date or time');
  }

  return {
    type: input.type,
    amount,
    walletId: wallet.id,
    walletCurrency: wallet.currency,
    destinationWalletId,
    destinationWalletCurrency,
    destinationAmount,
    categoryId: categoryIds[0] ?? null,
    categoryIds,
    occurredAt: resolvedOccurredAt,
    note: (input.note ?? '').trim(),
    tags: normalizeTags(input.tags),
    recurringId: input.recurringId ?? null,
  };
}

export function createTransaction(db: Db, input: CreateTransactionInput): TransactionWithDetails {
  const resolved = validateAndResolveTxInput(db, input);
  const nowIso = new Date().toISOString();

  const newId = runInTransaction(db, () => {
    const res = db
      .prepare(
        `INSERT INTO transactions
          (type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, category_ids_json, occurred_at, note, tags_json, recurring_id, created_at, updated_at, sync_id, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        resolved.type,
        resolved.amount,
        resolved.walletId,
        resolved.destinationWalletId,
        resolved.destinationAmount,
        resolved.categoryId,
        JSON.stringify(resolved.categoryIds),
        resolved.occurredAt,
        resolved.note,
        JSON.stringify(resolved.tags),
        resolved.recurringId,
        nowIso,
        nowIso,
        crypto.randomUUID(),
      );

    applyBalanceEffect(db, resolved, 1);
    return Number(res.lastInsertRowid);
  });

  return getTransactionById(db, newId)!;
}

export function updateTransaction(db: Db, input: UpdateTransactionInput): TransactionWithDetails {
  const existing = getTransactionById(db, input.id);
  if (!existing) throw new Error('Transaction not found');
  const resolved = validateAndResolveTxInput(db, input);
  const nowIso = new Date().toISOString();

  runInTransaction(db, () => {
    applyBalanceEffect(
      db,
      {
        type: existing.type,
        amount: existing.amount,
        walletId: existing.walletId,
        walletCurrency: existing.walletCurrency,
        destinationWalletId: existing.destinationWalletId,
        destinationWalletCurrency: existing.destinationWalletCurrency,
        destinationAmount: existing.destinationAmount,
      },
      -1,
    );

    db.prepare(
      `UPDATE transactions SET
        type = ?,
        amount = ?,
        wallet_id = ?,
        destination_wallet_id = ?,
        destination_amount = ?,
        category_id = ?,
        category_ids_json = ?,
        occurred_at = ?,
        note = ?,
        tags_json = ?,
        updated_at = ?
       WHERE id = ?`,
    ).run(
      resolved.type,
      resolved.amount,
      resolved.walletId,
      resolved.destinationWalletId,
      resolved.destinationAmount,
      resolved.categoryId,
      JSON.stringify(resolved.categoryIds),
      resolved.occurredAt,
      resolved.note,
      JSON.stringify(resolved.tags),
      nowIso,
      input.id,
    );

    applyBalanceEffect(db, resolved, 1);
  });

  return getTransactionById(db, input.id)!;
}

export function deleteTransaction(db: Db, id: number): void {
  const existing = getTransactionById(db, id);
  if (!existing) throw new Error('Transaction not found');

  runInTransaction(db, () => {
    applyBalanceEffect(
      db,
      {
        type: existing.type,
        amount: existing.amount,
        walletId: existing.walletId,
        walletCurrency: existing.walletCurrency,
        destinationWalletId: existing.destinationWalletId,
        destinationWalletCurrency: existing.destinationWalletCurrency,
        destinationAmount: existing.destinationAmount,
      },
      -1,
    );
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE transactions SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
      nowIso,
      nowIso,
      id,
    );
  });
}

export function duplicateTransaction(db: Db, id: number): TransactionWithDetails {
  const existing = getTransactionById(db, id);
  if (!existing) throw new Error('Transaction not found');

  return createTransaction(db, {
    type: existing.type,
    amount: existing.amount,
    walletId: existing.walletId,
    destinationWalletId: existing.destinationWalletId,
    destinationAmount: existing.destinationAmount,
    categoryId: existing.categoryId,
    categoryIds: existing.categoryIds,
    occurredAt: toLocalDateTimeStr(new Date()),
    note: existing.note,
    tags: existing.tags,
  });
}

export function listTransactions(db: Db, filter: TransactionFilter = {}): TransactionWithDetails[] {
  const settings = getSettings(db);
  const clauses: string[] = ['t.deleted_at IS NULL'];
  const params: Array<string | number> = [];

  if (filter.search && filter.search.trim()) {
    clauses.push('LOWER(t.note) LIKE ?');
    params.push(`%${filter.search.trim().toLowerCase()}%`);
  }
  if (filter.dateFrom) {
    clauses.push('t.occurred_at >= ?');
    params.push(filter.dateFrom);
  }
  if (filter.dateTo) {
    clauses.push('t.occurred_at <= ?');
    params.push(filter.dateTo);
  }
  if (filter.type && filter.type !== 'all') {
    clauses.push('t.type = ?');
    params.push(filter.type);
  }
  if (filter.walletId && filter.walletId !== 'all') {
    clauses.push('(t.wallet_id = ? OR t.destination_wallet_id = ?)');
    params.push(filter.walletId, filter.walletId);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sortCol = filter.sortBy === 'amount' ? 't.amount' : 't.occurred_at';
  const sortDir = filter.sortDir === 'asc' ? 'ASC' : 'DESC';
  const hasJsCategoryFilter = Boolean(filter.categoryId && filter.categoryId !== 'all');
  const hasJsTagFilter = Boolean(filter.tag && filter.tag !== 'all');

  let sql = `${TX_SELECT} ${whereSql} ORDER BY ${sortCol} ${sortDir}, t.id DESC`;
  if (filter.limit && filter.limit > 0 && !hasJsCategoryFilter && !hasJsTagFilter) {
    sql += ` LIMIT ${Math.floor(filter.limit)}`;
  }

  const catMap = loadCategorySummaryMap(db);
  const rows = db.prepare(sql).all(...params) as unknown as TxJoinedRow[];
  let mapped = rows.map((r) => mapTxRow(r, settings.primaryCurrency, catMap));

  if (hasJsCategoryFilter && typeof filter.categoryId === 'number') {
    const targetCatId = filter.categoryId;
    mapped = mapped.filter((tx) => tx.categoryIds.includes(targetCatId));
  }

  if (hasJsTagFilter) {
    const targetTag = filter.tag!.toLowerCase();
    mapped = mapped.filter((tx) => tx.tags.some((t) => t.toLowerCase() === targetTag));
  }

  if (filter.limit && filter.limit > 0 && (hasJsCategoryFilter || hasJsTagFilter)) {
    mapped = mapped.slice(0, Math.floor(filter.limit));
  }

  return mapped;
}

export function listAllTags(db: Db): string[] {
  const rows = db
    .prepare('SELECT tags_json FROM transactions WHERE deleted_at IS NULL')
    .all() as Array<{ tags_json: string }>;
  const tagSet = new Set<string>();
  for (const row of rows) {
    for (const tag of safeParseTags(row.tags_json)) {
      tagSet.add(tag);
    }
  }
  return Array.from(tagSet).sort((a, b) => a.localeCompare(b));
}

export function suggestCategoryAndTags(
  db: Db,
  note: string,
  type: CategoryKind,
): SuggestionResult {
  const rows = db
    .prepare(
      `SELECT t.category_id, t.category_ids_json, t.note, t.tags_json
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.deleted_at IS NULL AND c.deleted_at IS NULL AND t.type = ? AND c.is_archived = 0
       ORDER BY t.occurred_at DESC, t.id DESC
       LIMIT 150`,
    )
    .all(type) as Array<{
    category_id: number | null;
    category_ids_json: string | null;
    note: string;
    tags_json: string;
  }>;

  if (rows.length === 0) {
    return { categoryId: null, categoryIds: [], tags: [] };
  }

  const words = note
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  const scored = new Map<
    number,
    { score: number; catIds: number[]; tagCounts: Map<string, number> }
  >();

  for (const row of rows) {
    if (!row.category_id) continue;
    const rowNote = (row.note || '').toLowerCase();
    let matchWeight = 1;
    if (words.length > 0) {
      const matchedWords = words.filter((w) => rowNote.includes(w)).length;
      if (matchedWords === 0) continue;
      matchWeight = matchedWords * 5;
    }

    const rowCatIds = parseCategoryIdsJson(row.category_ids_json, row.category_id);
    const entry = scored.get(row.category_id) ?? {
      score: 0,
      catIds: rowCatIds,
      tagCounts: new Map<string, number>(),
    };
    entry.score += matchWeight;
    for (const tag of safeParseTags(row.tags_json)) {
      entry.tagCounts.set(tag, (entry.tagCounts.get(tag) ?? 0) + matchWeight);
    }
    scored.set(row.category_id, entry);
  }

  if (scored.size === 0) {
    return { categoryId: null, categoryIds: [], tags: [] };
  }

  let bestCatId: number | null = null;
  let bestCatIds: number[] = [];
  let bestScore = -1;
  let bestTags: string[] = [];

  for (const [catId, data] of scored.entries()) {
    if (data.score > bestScore) {
      bestScore = data.score;
      bestCatId = catId;
      bestCatIds = data.catIds;
      bestTags = Array.from(data.tagCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([tag]) => tag);
    }
  }

  return { categoryId: bestCatId, categoryIds: bestCatIds, tags: bestTags };
}

