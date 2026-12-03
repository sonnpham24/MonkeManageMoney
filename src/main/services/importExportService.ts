import * as XLSX from 'xlsx';
import { runInTransaction, type Db } from '../db/database';
import { listWallets } from '../repositories/walletRepo';
import { listCategories } from '../repositories/categoryRepo';
import { formatIsoDateTimeToDmy, normalizeImportDateTime } from '../../shared/dateUtils';
import { createTransaction, listTransactions } from './transactionService';
import type {
  ImportCommitResult,
  ImportMapping,
  ImportPreviewRow,
  ParsedSpreadsheet,
  TransactionFilter,
  TransactionType,
} from '../../shared/types';

export const TEMPLATE_HEADERS = [
  'occurred_at',
  'type',
  'amount',
  'wallet',
  'destination_wallet',
  'destination_amount',
  'category',
  'note',
  'tags',
];

function normalizeType(raw: string): TransactionType | null {
  const val = raw.trim().toLowerCase();
  if (val === 'income' || val === 'thu' || val === 'thu nhap' || val === 'thu nhập') {
    return 'income';
  }
  if (val === 'expense' || val === 'chi' || val === 'chi tieu' || val === 'chi tiêu') {
    return 'expense';
  }
  if (
    val === 'transfer' ||
    val === 'chuyen khoan' ||
    val === 'chuyển khoản' ||
    val === 'chuyen tien'
  ) {
    return 'transfer';
  }
  return null;
}

function parseNumericAmount(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(/[₫$€£¥₩]/g, '');
  if (!cleaned) return null;
  // Handle common 100,000 or 100.000 integer-like formatting vs decimal
  const normalized =
    /^\d{1,3}(,\d{3})+$/.test(cleaned)
      ? cleaned.replace(/,/g, '')
      : /^\d{1,3}(\.\d{3})+$/.test(cleaned)
        ? cleaned.replace(/\./g, '')
        : cleaned.replace(/,/g, '');
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0) return null;
  return val;
}

export function exportTransactionsToBuffer(
  db: Db,
  format: 'csv' | 'xlsx',
  filter?: TransactionFilter,
): { buffer: Buffer; count: number } {
  const txs = listTransactions(db, filter);
  const rows = txs.map((tx) => ({
    occurred_at: formatIsoDateTimeToDmy(tx.occurredAt),
    type: tx.type,
    amount: tx.amount,
    wallet: tx.walletName,
    destination_wallet: tx.destinationWalletName ?? '',
    destination_amount: tx.destinationAmount ?? '',
    category: tx.categoryName ?? '',
    note: tx.note,
    tags: tx.tags.join(', '),
  }));

  const ws = XLSX.utils.json_to_sheet(rows, { header: TEMPLATE_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Transactions');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return { buffer: Buffer.from('\uFEFF' + csv, 'utf8'), count: txs.length };
  }
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return { buffer: Buffer.from(buf), count: txs.length };
}

export function buildTemplateBuffer(format: 'csv' | 'xlsx'): Buffer {
  const sampleRows = [
    {
      occurred_at: '01/12/2026 12:30',
      type: 'expense',
      amount: 55000,
      wallet: 'Tiền mặt',
      destination_wallet: '',
      destination_amount: '',
      category: 'Ăn uống',
      note: 'Cơm trưa văn phòng',
      tags: 'an-trua, cong-viec',
    },
    {
      occurred_at: '01/12/2026 18:00',
      type: 'income',
      amount: 15000000,
      wallet: 'Tiền mặt',
      destination_wallet: '',
      destination_amount: '',
      category: 'Lương',
      note: 'Lương tháng 12',
      tags: 'luong',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows, { header: TEMPLATE_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from('\uFEFF' + csv, 'utf8');
  }
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return Buffer.from(buf);
}

export function parseSpreadsheetBuffer(buffer: Buffer): ParsedSpreadsheet {
  const wb = XLSX.read(buffer, { type: 'buffer', raw: false });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return { headers: [], rows: [] };
  }
  const ws = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, defval: '' });
  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((h) => String(h ?? '').trim()).filter((h) => h.length > 0);
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const rowArr = matrix[i];
    if (!rowArr || rowArr.every((cell) => String(cell ?? '').trim() === '')) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = String(rowArr[c] ?? '').trim();
    }
    rows.push(obj);
  }

  return { headers, rows };
}

export function previewTransactionImport(
  db: Db,
  rows: Record<string, string>[],
  mapping: ImportMapping,
): ImportPreviewRow[] {
  const wallets = listWallets(db, false);
  const categories = listCategories(db, false);
  const walletByName = new Map(wallets.map((w) => [w.name.trim().toLowerCase(), w]));

  return rows.map((row, idx) => {
    const rowNumber = idx + 1;
    const rawDate = row[mapping.occurredAt] ?? '';
    const rawType = row[mapping.type] ?? '';
    const rawAmount = row[mapping.amount] ?? '';
    const rawWallet = row[mapping.walletName] ?? '';
    const rawDestWallet = mapping.destinationWalletName ? (row[mapping.destinationWalletName] ?? '') : '';
    const rawDestAmount = mapping.destinationAmount ? (row[mapping.destinationAmount] ?? '') : '';
    const rawCategory = mapping.categoryName ? (row[mapping.categoryName] ?? '') : '';
    const rawNote = mapping.note ? (row[mapping.note] ?? '') : '';
    const rawTags = mapping.tags ? (row[mapping.tags] ?? '') : '';

    const occurredAt = normalizeImportDateTime(rawDate);
    if (!occurredAt) {
      return { rowNumber, valid: false, error: `Invalid date: "${rawDate}"`, parsed: null };
    }

    const type = normalizeType(rawType);
    if (!type) {
      return { rowNumber, valid: false, error: `Invalid type: "${rawType}"`, parsed: null };
    }

    const amount = parseNumericAmount(rawAmount);
    if (amount == null) {
      return { rowNumber, valid: false, error: `Invalid amount: "${rawAmount}"`, parsed: null };
    }

    const wallet = walletByName.get(rawWallet.trim().toLowerCase());
    if (!wallet) {
      return { rowNumber, valid: false, error: `Wallet not found: "${rawWallet}"`, parsed: null };
    }

    let destinationWalletName: string | null = null;
    let destinationAmount: number | null = null;
    let categoryName: string | null = null;
    let categoryNames: string[] = [];

    if (type === 'transfer') {
      const destWallet = walletByName.get(rawDestWallet.trim().toLowerCase());
      if (!destWallet) {
        return {
          rowNumber,
          valid: false,
          error: `Destination wallet not found: "${rawDestWallet}"`,
          parsed: null,
        };
      }
      if (destWallet.id === wallet.id) {
        return {
          rowNumber,
          valid: false,
          error: 'Source and destination wallets must differ',
          parsed: null,
        };
      }
      destinationWalletName = destWallet.name;
      if (rawDestAmount.trim()) {
        const parsedDestAmt = parseNumericAmount(rawDestAmount);
        if (parsedDestAmt == null) {
          return {
            rowNumber,
            valid: false,
            error: `Invalid destination amount: "${rawDestAmount}"`,
            parsed: null,
          };
        }
        destinationAmount = parsedDestAmt;
      }
    } else {
      const requestedCatNames = rawCategory
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      if (requestedCatNames.length === 0) {
        return {
          rowNumber,
          valid: false,
          error: `Category not found for ${type}: "${rawCategory}"`,
          parsed: null,
        };
      }
      const matchedCats: typeof categories = [];
      for (const reqName of requestedCatNames) {
        const found = categories.find(
          (c) => c.kind === type && c.name.trim().toLowerCase() === reqName.toLowerCase(),
        );
        if (!found) {
          return {
            rowNumber,
            valid: false,
            error: `Category not found for ${type}: "${reqName}"`,
            parsed: null,
          };
        }
        if (!matchedCats.some((m) => m.id === found.id)) {
          matchedCats.push(found);
        }
      }
      categoryNames = matchedCats.map((c) => c.name);
      categoryName = categoryNames.join(', ');
    }

    const tags = rawTags
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    return {
      rowNumber,
      valid: true,
      error: null,
      parsed: {
        occurredAt,
        type,
        amount,
        walletName: wallet.name,
        destinationWalletName,
        destinationAmount,
        categoryName,
        categoryNames,
        note: rawNote.trim(),
        tags,
      },
    };
  });
}

export function commitTransactionImport(
  db: Db,
  rows: Record<string, string>[],
  mapping: ImportMapping,
): ImportCommitResult {
  const preview = previewTransactionImport(db, rows, mapping);
  const wallets = listWallets(db, false);
  const categories = listCategories(db, false);
  const walletByName = new Map(wallets.map((w) => [w.name.trim().toLowerCase(), w]));

  let importedCount = 0;
  let skippedCount = 0;

  runInTransaction(db, () => {
    for (const item of preview) {
      if (!item.valid || !item.parsed) {
        skippedCount++;
        continue;
      }
      const p = item.parsed;
      const wallet = walletByName.get(p.walletName.toLowerCase())!;
      const destWallet = p.destinationWalletName
        ? walletByName.get(p.destinationWalletName.toLowerCase())
        : undefined;
      const requestedNames =
        p.categoryNames && p.categoryNames.length > 0
          ? p.categoryNames
          : p.categoryName
            ? p.categoryName.split(',').map((s) => s.trim()).filter(Boolean)
            : [];
      const catIds = requestedNames
        .map((name) =>
          categories.find(
            (c) => c.kind === p.type && c.name.trim().toLowerCase() === name.toLowerCase(),
          )?.id,
        )
        .filter((id): id is number => id != null);

      createTransaction(db, {
        type: p.type,
        amount: p.amount,
        walletId: wallet.id,
        destinationWalletId: destWallet?.id ?? null,
        destinationAmount: p.destinationAmount,
        categoryId: catIds[0] ?? null,
        categoryIds: catIds,
        occurredAt: p.occurredAt,
        note: p.note,
        tags: p.tags,
      });
      importedCount++;
    }
  });

  return { importedCount, skippedCount };
}

