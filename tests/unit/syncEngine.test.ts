import { describe, expect, it } from 'vitest';
import {
  deduplicateSyncDataset,
  mergeEntityList,
  mergeSyncDatasets,
  recomputeWalletBalances,
} from '../../src/shared/syncEngine';
import type {
  SyncBudgetRecord,
  SyncCategoryRecord,
  SyncDataset,
  SyncPendingRecurringRecord,
  SyncTransactionRecord,
  SyncWalletRecord,
} from '../../src/shared/types';

function makeWallet(partial: Partial<SyncWalletRecord> & { syncId: string }): SyncWalletRecord {
  return {
    name: 'Tiền mặt',
    type: 'cash',
    currency: 'VND',
    exchangeRate: 1,
    initialBalance: 1000000,
    currentBalance: 1000000,
    isArchived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    ...partial,
  };
}

function makeTx(
  partial: Partial<SyncTransactionRecord> & { syncId: string; walletSyncId: string },
): SyncTransactionRecord {
  return {
    type: 'expense',
    amount: 50000,
    destinationWalletSyncId: null,
    destinationAmount: null,
    categorySyncId: null,
    occurredAt: '2026-12-02T10:00',
    note: 'Coffee',
    tags: [],
    recurringSyncId: null,
    createdAt: '2026-12-02T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
    deletedAt: null,
    ...partial,
  };
}

describe('syncEngine LWW & Balance Recomputation', () => {
  it('merges entity lists using Last-Write-Wins and propagates soft-deletes', () => {
    const local = [
      makeWallet({ syncId: 'w1', name: 'Old Cash', updatedAt: '2026-12-01T08:00:00.000Z' }),
      makeWallet({ syncId: 'w2', name: 'Local Kept', updatedAt: '2026-12-01T12:00:00.000Z' }),
    ];
    const remote = [
      makeWallet({ syncId: 'w1', name: 'Renamed On Phone', updatedAt: '2026-12-01T10:00:00.000Z' }),
      makeWallet({
        syncId: 'w2',
        name: 'Stale Remote',
        updatedAt: '2026-12-01T09:00:00.000Z',
        deletedAt: '2026-12-01T09:00:00.000Z',
      }),
      makeWallet({ syncId: 'w3', name: 'New Bank', updatedAt: '2026-12-01T11:00:00.000Z' }),
    ];

    const res = mergeEntityList(local, remote);
    const byId = new Map(res.merged.map((w) => [w.syncId, w]));

    expect(byId.get('w1')?.name).toBe('Renamed On Phone');
    expect(byId.get('w2')?.name).toBe('Local Kept');
    expect(byId.get('w2')?.deletedAt).toBeNull();
    expect(byId.get('w3')?.name).toBe('New Bank');
    expect(res.added).toBe(1); // w3
    expect(res.updated).toBe(1); // w1
  });

  it('recomputes wallet balances accurately from non-deleted transactions including transfers', () => {
    const wallets = [
      makeWallet({ syncId: 'w1', initialBalance: 1000000, currentBalance: 999 }),
      makeWallet({ syncId: 'w2', initialBalance: 200000, currentBalance: 999 }),
    ];
    const transactions: SyncTransactionRecord[] = [
      makeTx({ syncId: 't1', walletSyncId: 'w1', type: 'income', amount: 500000 }),
      makeTx({ syncId: 't2', walletSyncId: 'w1', type: 'expense', amount: 120000 }),
      makeTx({
        syncId: 't3',
        walletSyncId: 'w1',
        destinationWalletSyncId: 'w2',
        type: 'transfer',
        amount: 300000,
        destinationAmount: 300000,
      }),
      makeTx({
        syncId: 't4',
        walletSyncId: 'w1',
        type: 'expense',
        amount: 999999,
        deletedAt: '2026-12-02T11:00:00.000Z',
      }),
    ];

    const computed = recomputeWalletBalances(wallets, transactions);
    expect(computed.find((w) => w.syncId === 'w1')?.currentBalance).toBe(1080000);
    expect(computed.find((w) => w.syncId === 'w2')?.currentBalance).toBe(500000);
  });

  it('deduplicates active budgets targeting the same month/scope/category using LWW', () => {
    const olderBudget: SyncBudgetRecord = {
      syncId: 'b1',
      month: '2026-12',
      categorySyncId: null,
      amountLimit: 5000000,
      isOverall: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
      deletedAt: null,
    };
    const newerBudget: SyncBudgetRecord = {
      syncId: 'b2',
      month: '2026-12',
      categorySyncId: null,
      amountLimit: 7500000,
      isOverall: true,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
      deletedAt: null,
    };

    const emptyBase: Omit<SyncDataset, 'budgets'> = {
      wallets: [],
      categories: [],
      transactions: [],
      recurringRules: [],
      pendingRecurring: [],
      settings: { language: 'vi', primaryCurrency: 'VND', theme: 'light' },
      exportedAt: '2026-12-01T10:00:00.000Z',
    };

    const { merged } = mergeSyncDatasets(
      { ...emptyBase, budgets: [olderBudget] },
      { ...emptyBase, budgets: [newerBudget] },
    );

    const active = merged.budgets.filter((b) => b.deletedAt == null);
    expect(active).toHaveLength(1);
    expect(active[0].syncId).toBe('b2');
    expect(active[0].amountLimit).toBe(7500000);
  });

  it('semantically deduplicates categories, wallets, budgets, pending recurring, and identical double transactions while remapping foreign keys', () => {
    const catPc: SyncCategoryRecord = {
      syncId: '10000000-0000-4000-8000-000000000001',
      name: 'Ăn uống',
      kind: 'expense',
      icon: 'Utensils',
      color: '#f97316',
      isDefault: true,
      isArchived: false,
      updatedAt: '2026-12-01T00:00:00.000Z',
      deletedAt: null,
    };
    const catPhoneDup: SyncCategoryRecord = {
      ...catPc,
      syncId: 'phone-random-food-uuid',
      updatedAt: '2026-12-02T00:00:00.000Z',
    };
    const wPc = makeWallet({
      syncId: '20000000-0000-4000-8000-000000000001',
      name: 'Tiền mặt',
      initialBalance: 500000,
    });
    const wPhoneDup = makeWallet({
      syncId: 'phone-random-cash-uuid',
      name: '  tiền   mặt ',
      initialBalance: 0,
    });

    const txFromPc = makeTx({
      syncId: 'tx-1',
      walletSyncId: wPc.syncId,
      categorySyncId: catPc.syncId,
      categorySyncIds: [catPc.syncId],
      amount: 40000,
      occurredAt: '2026-12-02T08:00',
      note: 'Bánh mì',
    });
    // Exact duplicate caused by double sync/import pointing to dup wallet & dup category
    const txExactDup = makeTx({
      syncId: 'tx-1-dup',
      walletSyncId: wPhoneDup.syncId,
      categorySyncId: catPhoneDup.syncId,
      categorySyncIds: [catPhoneDup.syncId],
      amount: 40000,
      occurredAt: '2026-12-02T08:00',
      note: 'Bánh mì',
    });
    // Real separate transaction on Phone later the same day -> MUST BE KEPT
    const txRealPhone = makeTx({
      syncId: 'tx-real-phone',
      walletSyncId: wPhoneDup.syncId,
      categorySyncId: catPhoneDup.syncId,
      categorySyncIds: [catPhoneDup.syncId],
      amount: 40000,
      occurredAt: '2026-12-02T19:30',
      note: 'Bánh mì',
    });

    const pendingA: SyncPendingRecurringRecord = {
      syncId: 'p-1',
      ruleSyncId: 'rule-1',
      dueDate: '2026-12-03',
      status: 'pending',
      snapshot: {
        type: 'expense',
        amount: 100000,
        walletId: 1,
        walletName: 'Tiền mặt',
        walletCurrency: 'VND',
        destinationWalletId: null,
        destinationWalletName: null,
        destinationAmount: null,
        categoryId: 1,
        categoryName: 'Ăn uống',
        note: 'Internet',
        tags: [],
        frequency: 'monthly',
        timeOfDay: '09:00',
        walletSyncId: wPhoneDup.syncId,
        categorySyncId: catPhoneDup.syncId,
      },
      updatedAt: '2026-12-03T00:00:00.000Z',
      deletedAt: null,
    };
    const pendingApproved: SyncPendingRecurringRecord = {
      ...pendingA,
      syncId: 'p-2',
      status: 'approved',
      updatedAt: '2026-12-03T09:05:00.000Z',
    };

    const raw: SyncDataset = {
      categories: [catPc, catPhoneDup],
      wallets: [wPc, wPhoneDup],
      transactions: [txFromPc, txExactDup, txRealPhone],
      budgets: [
        {
          syncId: 'b-cat-pc',
          month: '2026-12',
          categorySyncId: catPc.syncId,
          limitAmount: 1000000,
          updatedAt: '2026-12-01T00:00:00.000Z',
          deletedAt: null,
        },
        {
          syncId: 'b-cat-phone',
          month: '2026-12',
          categorySyncId: catPhoneDup.syncId,
          limitAmount: 2000000,
          updatedAt: '2026-12-02T00:00:00.000Z',
          deletedAt: null,
        },
      ],
      recurringRules: [
        {
          syncId: 'rule-1',
          type: 'expense',
          amount: 100000,
          walletSyncId: wPhoneDup.syncId,
          destinationWalletSyncId: null,
          destinationAmount: null,
          categorySyncId: catPhoneDup.syncId,
          note: 'Internet',
          tags: [],
          frequency: 'monthly',
          nextDueDate: '2027-01-03',
          timeOfDay: '09:00',
          isActive: true,
          updatedAt: '2026-12-01T00:00:00.000Z',
          deletedAt: null,
        },
      ],
      pendingRecurring: [pendingA, pendingApproved],
    };

    const { dataset, removed } = deduplicateSyncDataset(raw, '2026-12-07T10:00:00.000Z');

    expect(removed).toEqual({
      removedCategories: 1,
      removedWallets: 1,
      removedTransactions: 1,
      removedBudgets: 1,
      removedRecurring: 1,
      removedReceipts: 0,
    });

    const activeCats = dataset.categories.filter((c) => c.deletedAt == null);
    expect(activeCats).toHaveLength(1);
    expect(activeCats[0].syncId).toBe(catPc.syncId);

    const activeWallets = dataset.wallets.filter((w) => w.deletedAt == null);
    expect(activeWallets).toHaveLength(1);
    expect(activeWallets[0].syncId).toBe(wPc.syncId);
    // 500,000 initial - 40,000 (morning) - 40,000 (evening) = 420,000 (exact duplicate removed!)
    expect(activeWallets[0].currentBalance).toBe(420000);

    const activeTxs = dataset.transactions.filter((t) => t.deletedAt == null);
    expect(activeTxs).toHaveLength(2);
    expect(activeTxs.every((t) => t.walletSyncId === wPc.syncId)).toBe(true);
    expect(activeTxs.every((t) => t.categorySyncId === catPc.syncId)).toBe(true);

    const activeBudgets = dataset.budgets.filter((b) => b.deletedAt == null);
    expect(activeBudgets).toHaveLength(1);
    expect(activeBudgets[0].categorySyncId).toBe(catPc.syncId);
    expect(activeBudgets[0].limitAmount).toBe(2000000);

    const activePending = dataset.pendingRecurring.filter((p) => p.deletedAt == null);
    expect(activePending).toHaveLength(1);
    expect(activePending[0].status).toBe('approved');
  });
});
