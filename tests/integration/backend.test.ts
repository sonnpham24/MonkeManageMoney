import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { getSettings, updateSettings } from '../../src/main/repositories/settingsRepo';
import {
  archiveWallet,
  createWallet,
  getWalletById,
  listWallets,
  removeWallet,
  updateWallet,
} from '../../src/main/repositories/walletRepo';
import {
  archiveCategory,
  createCategory,
  listCategories,
  removeCategory,
} from '../../src/main/repositories/categoryRepo';
import {
  createTransaction,
  deleteTransaction,
  duplicateTransaction,
  listTransactions,
  suggestCategoryAndTags,
  updateTransaction,
} from '../../src/main/services/transactionService';
import { listBudgetStatuses, upsertBudget } from '../../src/main/services/budgetService';
import {
  approvePendingRecurring,
  createRecurringRule,
  listPendingRecurring,
  skipPendingRecurring,
  syncDueRecurring,
} from '../../src/main/services/recurringService';
import {
  approvePendingReceipt,
  createPendingReceipt,
  discardPendingReceipt,
  listPendingReceipts,
} from '../../src/main/services/receiptService';
import { getDashboardSummary } from '../../src/main/services/dashboardService';
import {
  disablePin,
  enablePin,
  factoryReset,
  resetPinWithRecovery,
  verifyPin,
} from '../../src/main/services/pinService';
import {
  commitTransactionImport,
  exportTransactionsToBuffer,
  parseSpreadsheetBuffer,
  previewTransactionImport,
} from '../../src/main/services/importExportService';
import { exportJsonBackupString, importJsonBackupString } from '../../src/main/services/backupService';

describe('Backend SQLite Integration', () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(':memory:');
  });

  it('seeds initial defaults cleanly', () => {
    const settings = getSettings(db);
    expect(settings).toEqual({
      language: 'vi',
      primaryCurrency: 'VND',
      theme: 'light',
      pinEnabled: false,
      defaultReceiptWalletId: null,
    });
    const wallets = listWallets(db);
    expect(wallets.length).toBe(1);
    expect(wallets[0].name).toBe('Tiền mặt');

    const categories = listCategories(db);
    expect(categories.some((c) => c.kind === 'expense')).toBe(true);
    expect(categories.some((c) => c.kind === 'income')).toBe(true);
  });

  it('enforces ACID balances across income, expense, cross-currency transfer, edit, duplicate, and delete', () => {
    const vndWallet = listWallets(db)[0];
    const usdWallet = createWallet(db, {
      name: 'USD Bank',
      type: 'bank',
      currency: 'USD',
      exchangeRate: 25000,
      initialBalance: 100,
    });
    const foodCat = listCategories(db).find((c) => c.kind === 'expense')!;
    const salaryCat = listCategories(db).find((c) => c.kind === 'income')!;

    const inc = createTransaction(db, {
      type: 'income',
      amount: 1000000,
      walletId: vndWallet.id,
      categoryId: salaryCat.id,
      occurredAt: '2026-12-01T09:00',
      note: 'Luong thang 12',
      tags: ['luong'],
    });
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(1000000);

    const exp = createTransaction(db, {
      type: 'expense',
      amount: 50000,
      walletId: vndWallet.id,
      categoryId: foodCat.id,
      occurredAt: '2026-12-02T12:00',
      note: 'Com trua',
      tags: ['an-trua'],
    });
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(950000);

    // Cross-currency transfer: 500,000 VND -> 20 USD (override to 19.5 USD after fee)
    const tr = createTransaction(db, {
      type: 'transfer',
      amount: 500000,
      walletId: vndWallet.id,
      destinationWalletId: usdWallet.id,
      destinationAmount: 19.5,
      occurredAt: '2026-12-03T10:00',
      note: 'Nap USD',
    });
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(450000);
    expect(getWalletById(db, usdWallet.id)!.currentBalance).toBe(119.5);

    // Update expense from 50,000 to 150,000
    updateTransaction(db, {
      id: exp.id,
      type: 'expense',
      amount: 150000,
      walletId: vndWallet.id,
      categoryId: foodCat.id,
      occurredAt: exp.occurredAt,
      note: 'Com trua dac biet',
      tags: ['an-trua'],
    });
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(350000);

    // Duplicate income
    const dup = duplicateTransaction(db, inc.id);
    expect(dup.amount).toBe(1000000);
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(1350000);

    // Delete transfer reverts both wallets (1,000,000 * 2 - 150,000 = 1,850,000)
    deleteTransaction(db, tr.id);
    expect(getWalletById(db, vndWallet.id)!.currentBalance).toBe(1850000);
    expect(getWalletById(db, usdWallet.id)!.currentBalance).toBe(100);

    // Suggestion check
    const suggestion = suggestCategoryAndTags(db, 'com trua', 'expense');
    expect(suggestion.categoryId).toBe(foodCat.id);
    expect(suggestion.tags).toContain('an-trua');
  });

  it('blocks deleting wallets/categories with transactions and allows archive/restore', () => {
    const tempWallet = createWallet(db, {
      name: 'Temp Wallet',
      type: 'cash',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 0,
    });
    const unusedWallet = createWallet(db, {
      name: 'Unused Wallet',
      type: 'cash',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 0,
    });
    const tempCat = createCategory(db, {
      name: 'Temp Cat',
      kind: 'expense',
      icon: 'Tag',
      color: '#000000',
    });
    const unusedCat = createCategory(db, {
      name: 'Unused Cat',
      kind: 'expense',
      icon: 'Tag',
      color: '#111111',
    });

    createTransaction(db, {
      type: 'expense',
      amount: 20000,
      walletId: tempWallet.id,
      categoryId: tempCat.id,
      occurredAt: '2026-12-03T10:00',
    });

    expect(removeWallet(db, tempWallet.id)).toEqual({ action: 'must_archive' });
    expect(removeWallet(db, unusedWallet.id)).toEqual({ action: 'deleted' });

    expect(removeCategory(db, tempCat.id)).toEqual({ action: 'must_archive' });
    expect(removeCategory(db, unusedCat.id)).toEqual({ action: 'deleted' });

    archiveWallet(db, tempWallet.id, true);
    expect(listWallets(db, false).some((w) => w.id === tempWallet.id)).toBe(false);
    expect(listWallets(db, true).some((w) => w.id === tempWallet.id)).toBe(true);

    archiveCategory(db, tempCat.id, true);
    expect(listCategories(db, false).some((c) => c.id === tempCat.id)).toBe(false);
  });

  it('evaluates overall and category budgets across multi-currency wallets with 80%/100% thresholds', () => {
    const vndWallet = listWallets(db)[0];
    const usdWallet = createWallet(db, {
      name: 'USD',
      type: 'bank',
      currency: 'USD',
      exchangeRate: 25000,
      initialBalance: 500,
    });
    const cats = listCategories(db).filter((c) => c.kind === 'expense');
    const foodCat = cats[0];
    const travelCat = cats[1];

    upsertBudget(db, { month: '2026-12', categoryId: null, limitAmount: 2000000 });
    upsertBudget(db, { month: '2026-12', categoryId: foodCat.id, limitAmount: 1000000 });
    upsertBudget(db, { month: '2026-12', categoryId: travelCat.id, limitAmount: 1000000 });

    // Food: 850,000 VND (85% -> warning)
    createTransaction(db, {
      type: 'expense',
      amount: 850000,
      walletId: vndWallet.id,
      categoryId: foodCat.id,
      occurredAt: '2026-12-02T10:00',
    });

    // Travel: 50 USD = 1,250,000 VND (125% -> exceeded); Total = 2,100,000 (105% -> exceeded)
    createTransaction(db, {
      type: 'expense',
      amount: 50,
      walletId: usdWallet.id,
      categoryId: travelCat.id,
      occurredAt: '2026-12-03T10:00',
    });

    const statuses = listBudgetStatuses(db, '2026-12');
    const overall = statuses.find((s) => s.categoryId === null)!;
    const food = statuses.find((s) => s.categoryId === foodCat.id)!;
    const travel = statuses.find((s) => s.categoryId === travelCat.id)!;

    expect(overall.spentAmount).toBe(2100000);
    expect(overall.alertLevel).toBe('exceeded');
    expect(food.alertLevel).toBe('warning');
    expect(travel.alertLevel).toBe('exceeded');
  });

  it('queues due recurring occurrences as pending and updates balance only upon approval', () => {
    const wallet = listWallets(db)[0];
    const expCat = listCategories(db).find((c) => c.kind === 'expense')!;

    createRecurringRule(db, {
      type: 'expense',
      amount: 3000000,
      walletId: wallet.id,
      categoryId: expCat.id,
      note: 'Tien nha',
      frequency: 'monthly',
      nextDueDate: '2026-11-01',
    });

    const pending = syncDueRecurring(db, '2026-12-03');
    expect(pending.length).toBe(2); // 2026-11-01 and 2026-12-01
    expect(getWalletById(db, wallet.id)!.currentBalance).toBe(0);

    approvePendingRecurring(db, pending[0].id);
    expect(getWalletById(db, wallet.id)!.currentBalance).toBe(-3000000);

    skipPendingRecurring(db, pending[1].id);
    expect(getWalletById(db, wallet.id)!.currentBalance).toBe(-3000000);
    expect(listPendingRecurring(db).length).toBe(0);
  });

  it('filters transactions and builds dashboard summary accurately', () => {
    const wallet = listWallets(db)[0];
    const expCat = listCategories(db).find((c) => c.kind === 'expense')!;
    const incCat = listCategories(db).find((c) => c.kind === 'income')!;

    createTransaction(db, {
      type: 'income',
      amount: 5000000,
      walletId: wallet.id,
      categoryId: incCat.id,
      occurredAt: '2026-12-01T08:00',
      note: 'Luong',
      tags: ['work'],
    });
    createTransaction(db, {
      type: 'expense',
      amount: 120000,
      walletId: wallet.id,
      categoryId: expCat.id,
      occurredAt: '2026-12-02T12:00',
      note: 'Pho bo',
      tags: ['food'],
    });

    expect(listTransactions(db, { search: 'pho' }).length).toBe(1);
    expect(listTransactions(db, { tag: 'work' }).length).toBe(1);

    const summary = getDashboardSummary(db, {
      preset: 'custom',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      chartKind: 'expense',
    });
    expect(summary.totalIncomePrimary).toBe(5000000);
    expect(summary.totalExpensePrimary).toBe(120000);
    expect(summary.netPrimary).toBe(4880000);
    expect(summary.categoryBreakdown.length).toBe(1);
    expect(summary.tagStats.length).toBe(2);
    expect(summary.trend.some((t) => t.label === '01/12')).toBe(true);
    expect(() =>
      getDashboardSummary(db, {
        preset: 'custom',
        dateFrom: '2026-12-15',
        dateTo: '2026-12-01',
      }),
    ).toThrow();
  });

  it('supports Excel/CSV export, column-mapped import preview/commit, and JSON backup restore', () => {
    const wallet = listWallets(db)[0];
    const expCat = listCategories(db).find((c) => c.kind === 'expense')!;
    createTransaction(db, {
      type: 'expense',
      amount: 45000,
      walletId: wallet.id,
      categoryId: expCat.id,
      occurredAt: '2026-12-01T09:00',
      note: 'Ca phe sang',
      tags: ['cafe'],
    });

    const exported = exportTransactionsToBuffer(db, 'xlsx');
    expect(exported.count).toBe(1);
    const parsed = parseSpreadsheetBuffer(exported.buffer);
    expect(parsed.rows.length).toBe(1);
    expect(parsed.rows[0].occurred_at).toBe('01/12/2026 09:00');

    const mapping = {
      occurredAt: 'occurred_at',
      type: 'type',
      amount: 'amount',
      walletName: 'wallet',
      categoryName: 'category',
      note: 'note',
      tags: 'tags',
    };

    const preview = previewTransactionImport(
      db,
      [
        ...parsed.rows,
        {
          occurred_at: 'bad-date',
          type: 'expense',
          amount: '1000',
          wallet: wallet.name,
          category: expCat.name,
          note: 'Invalid row',
          tags: '',
        },
        {
          occurred_at: '31/02/2026 09:00',
          type: 'expense',
          amount: '1000',
          wallet: wallet.name,
          category: expCat.name,
          note: 'Impossible Feb 31',
          tags: '',
        },
        {
          occurred_at: '12/25/2026 09:00',
          type: 'expense',
          amount: '1000',
          wallet: wallet.name,
          category: expCat.name,
          note: 'US format mm/dd/yyyy',
          tags: '',
        },
      ],
      mapping,
    );
    expect(preview[0].valid).toBe(true);
    expect(preview[1].valid).toBe(false);
    expect(preview[2].valid).toBe(false);
    expect(preview[3].valid).toBe(false);

    const commitRes = commitTransactionImport(db, [parsed.rows[0]], mapping);
    expect(commitRes.importedCount).toBe(1);
    expect(getWalletById(db, wallet.id)!.currentBalance).toBe(-90000);

    // Backup & Restore
    updateSettings(db, { theme: 'dark', language: 'en' });
    const backupStr = exportJsonBackupString(db);
    factoryReset(db);
    expect(listTransactions(db).length).toBe(0);

    importJsonBackupString(db, backupStr);
    expect(listTransactions(db).length).toBe(2);
    expect(getSettings(db).theme).toBe('dark');
    expect(getWalletById(db, wallet.id)!.currentBalance).toBe(-90000);
  });

  it('hashes PIN and recovery code safely and supports reset/disable', () => {
    const { recoveryCode } = enablePin(db, '1234');
    expect(recoveryCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(verifyPin(db, '1234')).toBe(true);
    expect(verifyPin(db, '9999')).toBe(false);

    expect(resetPinWithRecovery(db, 'WRONG-CODE-0000', '5678')).toBe(false);
    expect(resetPinWithRecovery(db, recoveryCode.toLowerCase(), '5678')).toBe(true);
    expect(verifyPin(db, '1234')).toBe(false);
    expect(verifyPin(db, '5678')).toBe(true);

    expect(disablePin(db, '0000')).toBe(false);
    expect(disablePin(db, '5678')).toBe(true);
    expect(getSettings(db).pinEnabled).toBe(false);
  });

  it('allows updating wallet currentBalance directly when user fixes balance mistakes', () => {
    const w = createWallet(db, {
      name: 'Ví lỗi',
      type: 'cash',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 100000,
    });
    const updated = updateWallet(db, {
      id: w.id,
      name: 'Ví đã sửa',
      type: 'cash',
      currency: 'VND',
      exchangeRate: 1,
      currentBalance: 250000,
    });
    expect(updated.name).toBe('Ví đã sửa');
    expect(updated.currentBalance).toBe(250000);
    expect(updated.initialBalance).toBe(250000);
  });

  it('rejects impossible dates in transactions, recurring rules, and budgets', () => {
    const wallet = listWallets(db)[0];
    const expCat = listCategories(db).find((c) => c.kind === 'expense')!;
    expect(() =>
      createTransaction(db, {
        type: 'expense',
        amount: 10000,
        walletId: wallet.id,
        categoryId: expCat.id,
        occurredAt: '2026-02-31T09:00',
        note: 'Invalid date',
        tags: [],
      }),
    ).toThrow();
    expect(() =>
      createRecurringRule(db, {
        type: 'expense',
        amount: 10000,
        walletId: wallet.id,
        categoryId: expCat.id,
        frequency: 'monthly',
        nextDueDate: '2025-02-29',
        note: 'Non-leap year',
      }),
    ).toThrow();
    expect(() =>
      upsertBudget(db, { month: '2026-13', categoryId: null, limitAmount: 100000 }),
    ).toThrow();
  });

  it('supports multiple categories per transaction across CRUD, budgets, dashboard, recurring, and CSV import/export', () => {
    const wallet = listWallets(db)[0];
    const foodCat = listCategories(db).find((c) => c.kind === 'expense')!;
    const loveCat = createCategory(db, {
      name: 'Người yêu',
      kind: 'expense',
      icon: 'Heart',
      color: '#e11d48',
    });

    const multiTx = createTransaction(db, {
      type: 'expense',
      amount: 100000,
      walletId: wallet.id,
      categoryIds: [foodCat.id, loveCat.id],
      occurredAt: '2026-12-03T19:00',
      note: 'Ăn tối hẹn hò',
      tags: ['date'],
    });

    expect(multiTx.categoryIds).toEqual([foodCat.id, loveCat.id]);
    expect(multiTx.categories.map((c) => c.name)).toEqual([foodCat.name, 'Người yêu']);

    // Filter by either category finds the transaction
    expect(listTransactions(db, { categoryId: foodCat.id }).map((t) => t.id)).toContain(multiTx.id);
    expect(listTransactions(db, { categoryId: loveCat.id }).map((t) => t.id)).toContain(multiTx.id);

    // Category ref count & delete guard protect both categories
    const refreshedLove = listCategories(db).find((c) => c.id === loveCat.id)!;
    expect(refreshedLove.transactionCount).toBe(1);
    expect(removeCategory(db, loveCat.id)).toEqual({ action: 'must_archive' });

    // Budgets: overall counts 100,000 once; each assigned category budget counts 100,000
    upsertBudget(db, { month: '2026-12', categoryId: null, limitAmount: 1000000 });
    upsertBudget(db, { month: '2026-12', categoryId: foodCat.id, limitAmount: 500000 });
    upsertBudget(db, { month: '2026-12', categoryId: loveCat.id, limitAmount: 300000 });

    const statuses = listBudgetStatuses(db, '2026-12');
    expect(statuses.find((b) => b.categoryId === null)?.spentAmount).toBe(100000);
    expect(statuses.find((b) => b.categoryId === foodCat.id)?.spentAmount).toBe(100000);
    expect(statuses.find((b) => b.categoryId === loveCat.id)?.spentAmount).toBe(100000);

    // Dashboard: totalExpensePrimary counts 100,000 once; breakdown shows both categories at 100,000
    const summary = getDashboardSummary(db, {
      preset: 'custom',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      chartKind: 'expense',
    });
    expect(summary.totalExpensePrimary).toBe(100000);
    expect(summary.categoryBreakdown.find((c) => c.categoryId === foodCat.id)?.totalPrimary).toBe(100000);
    expect(summary.categoryBreakdown.find((c) => c.categoryId === loveCat.id)?.totalPrimary).toBe(100000);

    // Export CSV/XLSX & re-import comma-separated categories
    const exported = exportTransactionsToBuffer(db, 'xlsx');
    const parsed = parseSpreadsheetBuffer(exported.buffer);
    expect(parsed.rows[0].category).toBe(`${foodCat.name}, Người yêu`);

    const mapping = {
      occurredAt: 'occurred_at',
      type: 'type',
      amount: 'amount',
      walletName: 'wallet',
      categoryName: 'category',
      note: 'note',
      tags: 'tags',
    };
    const commitRes = commitTransactionImport(db, parsed.rows, mapping);
    expect(commitRes.importedCount).toBe(1);
    const allAfterImport = listTransactions(db);
    expect(allAfterImport.filter((t) => t.categoryIds.length === 2).length).toBe(2);

    // Recurring rule with multiple categories generates pending & approves multi-category tx
    const rule = createRecurringRule(db, {
      type: 'expense',
      amount: 50000,
      walletId: wallet.id,
      categoryIds: [foodCat.id, loveCat.id],
      frequency: 'monthly',
      nextDueDate: '2026-12-03',
      note: 'Quà hàng tháng',
    });
    expect(rule.categoryIds).toEqual([foodCat.id, loveCat.id]);
    const pending = syncDueRecurring(db, '2026-12-03');
    const createdFromRec = approvePendingRecurring(db, pending[0].id);
    expect(createdFromRec.categoryIds).toEqual([foodCat.id, loveCat.id]);
  });

  it('computes dashboard overall budget for viewed month, period comparison, wallet spend shares, and top expenses', () => {
    const mainWallet = listWallets(db)[0];
    const bankWallet = createWallet(db, {
      name: 'Ví Ngân hàng',
      type: 'bank',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 10000000,
    });
    const foodCat = listCategories(db).find((c) => c.kind === 'expense')!;
    const transportCat = listCategories(db).filter((c) => c.kind === 'expense')[1] ?? foodCat;

    // November baseline expense + overall budget
    createTransaction(db, {
      type: 'expense',
      amount: 200000,
      walletId: mainWallet.id,
      categoryIds: [foodCat.id],
      occurredAt: '2026-11-15T12:00',
      note: 'Ăn tháng 11',
    });
    upsertBudget(db, { month: '2026-11', categoryId: null, limitAmount: 3000000 });
    upsertBudget(db, { month: '2026-12', categoryId: null, limitAmount: 5000000 });

    // December expenses across two wallets
    createTransaction(db, {
      type: 'expense',
      amount: 450000,
      walletId: bankWallet.id,
      categoryIds: [foodCat.id],
      occurredAt: '2026-12-05T19:00',
      note: 'Tiệc tối',
    });
    createTransaction(db, {
      type: 'expense',
      amount: 150000,
      walletId: mainWallet.id,
      categoryIds: [transportCat.id],
      occurredAt: '2026-12-06T08:00',
      note: 'Xăng xe',
    });

    const decSummary = getDashboardSummary(db, {
      preset: 'custom',
      dateFrom: '2026-12-01',
      dateTo: '2026-12-31',
      chartKind: 'expense',
    });
    expect(decSummary.overallBudgetMonth).toBe('2026-12');
    expect(decSummary.overallBudgetPrimary).toBe(5000000);
    expect(decSummary.topExpenses?.length).toBe(2);
    expect(decSummary.topExpenses?.[0].note).toBe('Tiệc tối');
    expect(decSummary.topExpenses?.[0].primaryAmount).toBe(450000);
    expect(decSummary.expenseByWallet?.find((w) => w.walletId === bankWallet.id)?.percentage).toBe(75);
    expect(decSummary.expenseByWallet?.find((w) => w.walletId === mainWallet.id)?.percentage).toBe(25);

    // Month-over-month comparison when comparing whole months
    const novComparisonSummary = getDashboardSummary(db, {
      preset: 'lastMonth',
      chartKind: 'expense',
    });
    expect(novComparisonSummary.overallBudgetPrimary).toBeDefined();
    expect(novComparisonSummary.spendingPace?.isPeriodCompleted).toBeDefined();
  });

  it('queues scanned bank receipts with default wallet, deduplicates identical refs, and commits transaction on approve', () => {
    const tcbWallet = createWallet(db, {
      name: 'Techcombank',
      type: 'bank',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 5000000,
    });
    updateSettings(db, { defaultReceiptWalletId: tcbWallet.id });
    expect(getSettings(db).defaultReceiptWalletId).toBe(tcbWallet.id);

    const foodCat = listCategories(db).find((c) => c.kind === 'expense')!;
    const rawOcr = `
      TECHCOMBANK
      Chuyển tiền thành công
      VND 120,000
      Lời nhắn: An trua van phong
      Thời gian: 08/12/2026 12:10
      Mã giao dịch: FT26342000111
    `;

    const first = createPendingReceipt(db, {
      rawText: rawOcr,
      source: 'android_share',
    });
    expect(first.deduplicated).toBe(false);
    expect(first.receipt.walletId).toBe(tcbWallet.id);
    expect(first.receipt.amount).toBe(120000);
    expect(first.receipt.referenceCode).toBe('FT26342000111');

    // Wallet balance is NOT affected while receipt is pending
    expect(getWalletById(db, tcbWallet.id)!.currentBalance).toBe(5000000);

    // Sharing same receipt again deduplicates instead of creating duplicate pending row
    const duplicateShare = createPendingReceipt(db, {
      rawText: rawOcr,
      source: 'image_upload',
    });
    expect(duplicateShare.deduplicated).toBe(true);
    expect(listPendingReceipts(db)).toHaveLength(1);

    // Approve receipt -> atomically creates real transaction & updates wallet balance
    const createdTx = approvePendingReceipt(db, first.receipt.id, {
      type: 'expense',
      amount: 120000,
      walletId: tcbWallet.id,
      categoryIds: [foodCat.id],
      occurredAt: first.receipt.occurredAt,
      note: 'Ăn trưa cùng team',
      tags: ['office'],
    });
    expect(createdTx.amount).toBe(120000);
    expect(getWalletById(db, tcbWallet.id)!.currentBalance).toBe(4880000);
    expect(listPendingReceipts(db)).toHaveLength(0);

    // Create another and discard it cleanly
    const second = createPendingReceipt(db, {
      rawText: 'VND 50,000\n08/12/2026 15:00\nMã giao dịch FT26342000999',
      source: 'image_upload',
    });
    expect(listPendingReceipts(db)).toHaveLength(1);
    discardPendingReceipt(db, second.receipt.id);
    expect(listPendingReceipts(db)).toHaveLength(0);
    expect(getWalletById(db, tcbWallet.id)!.currentBalance).toBe(4880000);
  });
});
