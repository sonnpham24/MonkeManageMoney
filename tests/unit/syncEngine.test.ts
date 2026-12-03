import { describe, expect, it } from 'vitest';
import {
  mergeEntityList,
  mergeSyncDatasets,
  recomputeWalletBalances,
} from '../../src/shared/syncEngine';
import type {
  SyncBudgetRecord,
  SyncDataset,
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
});
