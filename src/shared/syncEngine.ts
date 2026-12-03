import { roundMoney } from './currency';
import type {
  SyncBaseRecord,
  SyncBudgetRecord,
  SyncDataset,
  SyncTransactionRecord,
  SyncWalletRecord,
} from './types';

export function mergeEntityList<T extends SyncBaseRecord>(
  localList: T[],
  incomingList: T[],
): { merged: T[]; added: number; updated: number } {
  const map = new Map<string, T>();
  for (const item of localList) {
    map.set(item.syncId, item);
  }

  let added = 0;
  let updated = 0;

  for (const inc of incomingList) {
    const existing = map.get(inc.syncId);
    if (!existing) {
      map.set(inc.syncId, inc);
      added++;
    } else if (inc.updatedAt > existing.updatedAt) {
      map.set(inc.syncId, inc);
      updated++;
    }
  }

  return {
    merged: Array.from(map.values()),
    added,
    updated,
  };
}

export function recomputeWalletBalances(
  wallets: SyncWalletRecord[],
  transactions: SyncTransactionRecord[],
): SyncWalletRecord[] {
  const effects = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.deletedAt != null) continue;
    if (tx.type === 'income') {
      effects.set(tx.walletSyncId, (effects.get(tx.walletSyncId) ?? 0) + tx.amount);
    } else if (tx.type === 'expense') {
      effects.set(tx.walletSyncId, (effects.get(tx.walletSyncId) ?? 0) - tx.amount);
    } else if (tx.type === 'transfer') {
      effects.set(tx.walletSyncId, (effects.get(tx.walletSyncId) ?? 0) - tx.amount);
      if (tx.destinationWalletSyncId) {
        const destAmt = tx.destinationAmount ?? tx.amount;
        effects.set(
          tx.destinationWalletSyncId,
          (effects.get(tx.destinationWalletSyncId) ?? 0) + destAmt,
        );
      }
    }
  }

  return wallets.map((w) => ({
    ...w,
    currentBalance: roundMoney(w.initialBalance + (effects.get(w.syncId) ?? 0), w.currency),
  }));
}

function deduplicateActiveBudgets(budgets: SyncBudgetRecord[]): SyncBudgetRecord[] {
  const activeByKey = new Map<string, SyncBudgetRecord>();
  const tombstones: SyncBudgetRecord[] = [];

  for (const b of budgets) {
    if (b.deletedAt != null) {
      tombstones.push(b);
      continue;
    }
    const key = `${b.month}::${b.categorySyncId ?? 'overall'}`;
    const prev = activeByKey.get(key);
    if (!prev) {
      activeByKey.set(key, b);
    } else if (b.updatedAt > prev.updatedAt) {
      // Soft-delete older duplicate so index constraints remain clean
      tombstones.push({ ...prev, deletedAt: b.updatedAt, updatedAt: b.updatedAt });
      activeByKey.set(key, b);
    } else {
      tombstones.push({ ...b, deletedAt: prev.updatedAt, updatedAt: prev.updatedAt });
    }
  }

  return [...activeByKey.values(), ...tombstones];
}

export function mergeSyncDatasets(
  local: SyncDataset,
  incoming: SyncDataset,
): { merged: SyncDataset; appliedCount: number } {
  const catRes = mergeEntityList(local.categories, incoming.categories);
  const walletRes = mergeEntityList(local.wallets, incoming.wallets);
  const ruleRes = mergeEntityList(local.recurringRules, incoming.recurringRules);
  const pendingRes = mergeEntityList(local.pendingRecurring, incoming.pendingRecurring);
  const budgetRes = mergeEntityList(local.budgets, incoming.budgets);
  const txRes = mergeEntityList(local.transactions, incoming.transactions);

  const mergedBudgets = deduplicateActiveBudgets(budgetRes.merged);
  const recomputedWallets = recomputeWalletBalances(walletRes.merged, txRes.merged);

  const appliedCount =
    catRes.added +
    catRes.updated +
    walletRes.added +
    walletRes.updated +
    ruleRes.added +
    ruleRes.updated +
    pendingRes.added +
    pendingRes.updated +
    budgetRes.added +
    budgetRes.updated +
    txRes.added +
    txRes.updated;

  return {
    merged: {
      categories: catRes.merged,
      wallets: recomputedWallets,
      recurringRules: ruleRes.merged,
      pendingRecurring: pendingRes.merged,
      budgets: mergedBudgets,
      transactions: txRes.merged,
      settings: local.settings ?? incoming.settings,
    },
    appliedCount,
  };
}

