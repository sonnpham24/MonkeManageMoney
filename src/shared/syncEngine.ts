import { roundMoney } from './currency';
import {
  DEFAULT_CASH_WALLET_SYNC_ID,
  DEFAULT_SEED_CATEGORIES,
} from './seedDefaults';
import type {
  DeduplicateResult,
  SyncBaseRecord,
  SyncBudgetRecord,
  SyncCategoryRecord,
  SyncDataset,
  SyncPendingReceiptRecord,
  SyncPendingRecurringRecord,
  SyncRecurringRuleRecord,
  SyncTransactionRecord,
  SyncWalletRecord,
} from './types';

const SEED_CATEGORY_SYNC_IDS = new Set(DEFAULT_SEED_CATEGORIES.map((c) => c.syncId));

function normalizeKey(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function getCatSyncIds(item: { categorySyncId: string | null; categorySyncIds?: string[] }): string[] {
  const source =
    Array.isArray(item.categorySyncIds) && item.categorySyncIds.length > 0
      ? item.categorySyncIds
      : item.categorySyncId
        ? [item.categorySyncId]
        : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of source) {
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function maxIso(a: string, b: string): string {
  return a >= b ? a : b;
}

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

function deduplicateActiveBudgets(budgets: SyncBudgetRecord[]): {
  budgets: SyncBudgetRecord[];
  removedCount: number;
} {
  const activeByKey = new Map<string, SyncBudgetRecord>();
  const tombstones: SyncBudgetRecord[] = [];
  let removedCount = 0;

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
      tombstones.push({ ...prev, deletedAt: b.updatedAt, updatedAt: b.updatedAt });
      activeByKey.set(key, b);
      removedCount++;
    } else {
      tombstones.push({ ...b, deletedAt: prev.updatedAt, updatedAt: prev.updatedAt });
      removedCount++;
    }
  }

  return { budgets: [...activeByKey.values(), ...tombstones], removedCount };
}

/**
 * Semantically deduplicates duplicate categories, wallets, recurring rules, pending recurring,
 * budgets, and identical double-synced/double-imported transactions while remapping all foreign keys
 * and preserving every distinct user transaction.
 */
export function deduplicateSyncDataset(
  input: SyncDataset,
  referenceIso: string = new Date().toISOString(),
): { dataset: SyncDataset; removed: DeduplicateResult } {
  const removed: DeduplicateResult = {
    removedCategories: 0,
    removedWallets: 0,
    removedTransactions: 0,
    removedBudgets: 0,
    removedRecurring: 0,
    removedReceipts: 0,
  };

  // Count active tx references so canonical selection keeps the most referenced record if seed IDs absent
  const catRefCount = new Map<string, number>();
  const walletRefCount = new Map<string, number>();
  for (const t of input.transactions) {
    if (t.deletedAt != null) continue;
    for (const c of getCatSyncIds(t)) {
      catRefCount.set(c, (catRefCount.get(c) ?? 0) + 1);
    }
    walletRefCount.set(t.walletSyncId, (walletRefCount.get(t.walletSyncId) ?? 0) + 1);
    if (t.destinationWalletSyncId) {
      walletRefCount.set(
        t.destinationWalletSyncId,
        (walletRefCount.get(t.destinationWalletSyncId) ?? 0) + 1,
      );
    }
  }

  // 1. Deduplicate active categories by (kind, normalized name)
  const catRemap = new Map<string, string>();
  const catGroups = new Map<string, SyncCategoryRecord[]>();
  const deletedCategories: SyncCategoryRecord[] = [];
  for (const c of input.categories) {
    if (c.deletedAt != null) {
      deletedCategories.push(c);
      continue;
    }
    const key = `${c.kind}::${normalizeKey(c.name)}`;
    const arr = catGroups.get(key) ?? [];
    arr.push(c);
    catGroups.set(key, arr);
  }

  const activeCategories: SyncCategoryRecord[] = [];
  for (const group of catGroups.values()) {
    group.sort((a, b) => {
      const aSeed = SEED_CATEGORY_SYNC_IDS.has(a.syncId) ? 0 : 1;
      const bSeed = SEED_CATEGORY_SYNC_IDS.has(b.syncId) ? 0 : 1;
      if (aSeed !== bSeed) return aSeed - bSeed;
      const aArch = a.isArchived ? 1 : 0;
      const bArch = b.isArchived ? 1 : 0;
      if (aArch !== bArch) return aArch - bArch;
      const aRef = catRefCount.get(a.syncId) ?? 0;
      const bRef = catRefCount.get(b.syncId) ?? 0;
      if (aRef !== bRef) return bRef - aRef;
      const aDef = a.isDefault ? 0 : 1;
      const bDef = b.isDefault ? 0 : 1;
      if (aDef !== bDef) return aDef - bDef;
      return a.syncId.localeCompare(b.syncId);
    });

    const winner = group[0];
    activeCategories.push(winner);
    for (let i = 1; i < group.length; i++) {
      const dup = group[i];
      catRemap.set(dup.syncId, winner.syncId);
      const stamp = maxIso(referenceIso, dup.updatedAt);
      deletedCategories.push({ ...dup, deletedAt: stamp, updatedAt: stamp });
      removed.removedCategories++;
    }
  }

  // 2. Deduplicate active wallets by (normalized name, type, currency)
  const walletRemap = new Map<string, string>();
  const walletGroups = new Map<string, SyncWalletRecord[]>();
  const deletedWallets: SyncWalletRecord[] = [];
  for (const w of input.wallets) {
    if (w.deletedAt != null) {
      deletedWallets.push(w);
      continue;
    }
    const key = `${normalizeKey(w.name)}::${w.type}::${w.currency}`;
    const arr = walletGroups.get(key) ?? [];
    arr.push(w);
    walletGroups.set(key, arr);
  }

  const activeWallets: SyncWalletRecord[] = [];
  for (const group of walletGroups.values()) {
    group.sort((a, b) => {
      const aSeed = a.syncId === DEFAULT_CASH_WALLET_SYNC_ID ? 0 : 1;
      const bSeed = b.syncId === DEFAULT_CASH_WALLET_SYNC_ID ? 0 : 1;
      if (aSeed !== bSeed) return aSeed - bSeed;
      const aArch = a.isArchived ? 1 : 0;
      const bArch = b.isArchived ? 1 : 0;
      if (aArch !== bArch) return aArch - bArch;
      const aRef = walletRefCount.get(a.syncId) ?? 0;
      const bRef = walletRefCount.get(b.syncId) ?? 0;
      if (aRef !== bRef) return bRef - aRef;
      if (a.initialBalance !== 0 && b.initialBalance === 0) return -1;
      if (b.initialBalance !== 0 && a.initialBalance === 0) return 1;
      return a.createdAt.localeCompare(b.createdAt) || a.syncId.localeCompare(b.syncId);
    });

    const winnerBase = group[0];
    let mergedInitialBalance = winnerBase.initialBalance;
    if (mergedInitialBalance === 0) {
      const nonZero = group.find((g) => g.initialBalance !== 0);
      if (nonZero) mergedInitialBalance = nonZero.initialBalance;
    }
    const winner: SyncWalletRecord =
      mergedInitialBalance === winnerBase.initialBalance
        ? winnerBase
        : {
            ...winnerBase,
            initialBalance: mergedInitialBalance,
            updatedAt: maxIso(referenceIso, winnerBase.updatedAt),
          };
    activeWallets.push(winner);

    for (let i = 1; i < group.length; i++) {
      const dup = group[i];
      walletRemap.set(dup.syncId, winner.syncId);
      const stamp = maxIso(referenceIso, dup.updatedAt);
      deletedWallets.push({ ...dup, deletedAt: stamp, updatedAt: stamp });
      removed.removedWallets++;
    }
  }

  const mapCat = (s: string | null): string | null => (s ? (catRemap.get(s) ?? s) : null);
  const mapCatList = (list: string[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of list) {
      const mapped = catRemap.get(s) ?? s;
      if (mapped && !seen.has(mapped)) {
        seen.add(mapped);
        out.push(mapped);
      }
    }
    return out;
  };
  const mapWallet = (s: string): string => walletRemap.get(s) ?? s;

  // 3. Remap recurring rules & deduplicate duplicate rules
  const remappedRules = input.recurringRules.map((r) => {
    const mappedCats = mapCatList(getCatSyncIds(r));
    return {
      ...r,
      walletSyncId: mapWallet(r.walletSyncId),
      destinationWalletSyncId: r.destinationWalletSyncId
        ? mapWallet(r.destinationWalletSyncId)
        : null,
      categorySyncId: mappedCats[0] ?? null,
      categorySyncIds: mappedCats,
    };
  });

  const ruleRemap = new Map<string, string>();
  const activeRuleByKey = new Map<string, SyncRecurringRuleRecord>();
  const dedupedRules: SyncRecurringRuleRecord[] = [];
  for (const r of remappedRules) {
    if (r.deletedAt != null) {
      dedupedRules.push(r);
      continue;
    }
    const key = `${r.type}::${r.amount}::${r.walletSyncId}::${r.destinationWalletSyncId ?? ''}::${r.frequency}::${r.nextDueDate}::${normalizeKey(r.note)}`;
    const prev = activeRuleByKey.get(key);
    if (!prev) {
      activeRuleByKey.set(key, r);
      dedupedRules.push(r);
    } else {
      ruleRemap.set(r.syncId, prev.syncId);
      const stamp = maxIso(referenceIso, r.updatedAt);
      dedupedRules.push({ ...r, deletedAt: stamp, updatedAt: stamp });
      removed.removedRecurring++;
    }
  }

  // 4. Remap & deduplicate pending_recurring by (ruleSyncId, dueDate)
  const pendingStatusRank: Record<'approved' | 'skipped' | 'pending', number> = {
    approved: 3,
    skipped: 2,
    pending: 1,
  };
  const pendingByKey = new Map<string, SyncPendingRecurringRecord>();
  const deletedPending: SyncPendingRecurringRecord[] = [];
  for (const rawP of input.pendingRecurring) {
    const mappedCats = mapCatList(
      rawP.snapshot.categorySyncIds && rawP.snapshot.categorySyncIds.length > 0
        ? rawP.snapshot.categorySyncIds
        : rawP.snapshot.categorySyncId
          ? [rawP.snapshot.categorySyncId]
          : [],
    );
    const p: SyncPendingRecurringRecord = {
      ...rawP,
      ruleSyncId: ruleRemap.get(rawP.ruleSyncId) ?? rawP.ruleSyncId,
      snapshot: {
        ...rawP.snapshot,
        walletSyncId: rawP.snapshot.walletSyncId
          ? mapWallet(rawP.snapshot.walletSyncId)
          : undefined,
        destinationWalletSyncId: rawP.snapshot.destinationWalletSyncId
          ? mapWallet(rawP.snapshot.destinationWalletSyncId)
          : null,
        categorySyncId: mappedCats[0] ?? rawP.snapshot.categorySyncId ?? null,
        categorySyncIds: mappedCats,
      },
    };
    if (p.deletedAt != null) {
      deletedPending.push(p);
      continue;
    }
    const key = `${p.ruleSyncId}::${p.dueDate}`;
    const prev = pendingByKey.get(key);
    if (!prev) {
      pendingByKey.set(key, p);
    } else {
      const pBetter =
        pendingStatusRank[p.status] > pendingStatusRank[prev.status] ||
        (pendingStatusRank[p.status] === pendingStatusRank[prev.status] &&
          p.updatedAt > prev.updatedAt);
      const winner = pBetter ? p : prev;
      const loser = pBetter ? prev : p;
      const stamp = maxIso(referenceIso, winner.updatedAt);
      deletedPending.push({ ...loser, deletedAt: stamp, updatedAt: stamp });
      pendingByKey.set(key, winner);
      removed.removedRecurring++;
    }
  }

  // 5. Remap budgets & deduplicate
  const remappedBudgets = input.budgets.map((b) => ({
    ...b,
    categorySyncId: mapCat(b.categorySyncId),
  }));
  const budgetDedup = deduplicateActiveBudgets(remappedBudgets);
  removed.removedBudgets = budgetDedup.removedCount;

  // 6. Remap & deduplicate exact duplicate active transactions
  const txGroups = new Map<string, SyncTransactionRecord[]>();
  const deletedTxs: SyncTransactionRecord[] = [];
  for (const rawT of input.transactions) {
    const mappedCats = mapCatList(getCatSyncIds(rawT));
    const t: SyncTransactionRecord = {
      ...rawT,
      walletSyncId: mapWallet(rawT.walletSyncId),
      destinationWalletSyncId: rawT.destinationWalletSyncId
        ? mapWallet(rawT.destinationWalletSyncId)
        : null,
      categorySyncId: mappedCats[0] ?? null,
      categorySyncIds: mappedCats,
      recurringSyncId: rawT.recurringSyncId
        ? (ruleRemap.get(rawT.recurringSyncId) ?? rawT.recurringSyncId)
        : null,
    };
    if (t.deletedAt != null) {
      deletedTxs.push(t);
      continue;
    }
    const catKey = mappedCats.slice().sort().join(',');
    const fp = `${t.type}::${t.amount}::${t.walletSyncId}::${t.destinationWalletSyncId ?? ''}::${t.occurredAt}::${normalizeKey(t.note)}::${catKey}`;
    const arr = txGroups.get(fp) ?? [];
    arr.push(t);
    txGroups.set(fp, arr);
  }

  const activeTxs: SyncTransactionRecord[] = [];
  for (const group of txGroups.values()) {
    group.sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.syncId.localeCompare(b.syncId),
    );
    activeTxs.push(group[0]);
    for (let i = 1; i < group.length; i++) {
      const dup = group[i];
      const stamp = maxIso(referenceIso, dup.updatedAt);
      deletedTxs.push({ ...dup, deletedAt: stamp, updatedAt: stamp });
      removed.removedTransactions++;
    }
  }

  // 7. Remap & deduplicate pending receipts by fingerprint
  const receiptStatusRank: Record<'approved' | 'discarded' | 'pending', number> = {
    approved: 3,
    discarded: 2,
    pending: 1,
  };
  const receiptByFp = new Map<string, SyncPendingReceiptRecord>();
  const deletedReceipts: SyncPendingReceiptRecord[] = [];
  for (const rawR of input.pendingReceipts ?? []) {
    const mappedCats = mapCatList(rawR.categorySyncIds ?? []);
    const r: SyncPendingReceiptRecord = {
      ...rawR,
      walletSyncId: rawR.walletSyncId ? mapWallet(rawR.walletSyncId) : null,
      categorySyncIds: mappedCats,
    };
    if (r.deletedAt != null) {
      deletedReceipts.push(r);
      continue;
    }
    const fpKey = r.fingerprint || `sync:${r.syncId}`;
    const prev = receiptByFp.get(fpKey);
    if (!prev) {
      receiptByFp.set(fpKey, r);
    } else {
      const rBetter =
        receiptStatusRank[r.status] > receiptStatusRank[prev.status] ||
        (receiptStatusRank[r.status] === receiptStatusRank[prev.status] && r.updatedAt > prev.updatedAt);
      const winner = rBetter ? r : prev;
      const loser = rBetter ? prev : r;
      const stamp = maxIso(referenceIso, winner.updatedAt);
      deletedReceipts.push({ ...loser, deletedAt: stamp, updatedAt: stamp });
      receiptByFp.set(fpKey, winner);
      removed.removedReceipts = (removed.removedReceipts ?? 0) + 1;
    }
  }

  const allTransactions = [...activeTxs, ...deletedTxs];
  const allWallets = recomputeWalletBalances(
    [...activeWallets, ...deletedWallets],
    allTransactions,
  );

  return {
    dataset: {
      categories: [...activeCategories, ...deletedCategories],
      wallets: allWallets,
      recurringRules: dedupedRules,
      pendingRecurring: [...pendingByKey.values(), ...deletedPending],
      pendingReceipts: [...receiptByFp.values(), ...deletedReceipts],
      budgets: budgetDedup.budgets,
      transactions: allTransactions,
      settings: input.settings,
    },
    removed,
  };
}

export function mergeSyncDatasets(
  local: SyncDataset,
  incoming: SyncDataset,
): { merged: SyncDataset; appliedCount: number } {
  const catRes = mergeEntityList(local.categories, incoming.categories);
  const walletRes = mergeEntityList(local.wallets, incoming.wallets);
  const ruleRes = mergeEntityList(local.recurringRules, incoming.recurringRules);
  const pendingRes = mergeEntityList(local.pendingRecurring, incoming.pendingRecurring);
  const receiptRes = mergeEntityList(local.pendingReceipts ?? [], incoming.pendingReceipts ?? []);
  const budgetRes = mergeEntityList(local.budgets, incoming.budgets);
  const txRes = mergeEntityList(local.transactions, incoming.transactions);

  const rawMerged: SyncDataset = {
    categories: catRes.merged,
    wallets: walletRes.merged,
    recurringRules: ruleRes.merged,
    pendingRecurring: pendingRes.merged,
    pendingReceipts: receiptRes.merged,
    budgets: budgetRes.merged,
    transactions: txRes.merged,
    settings: local.settings ?? incoming.settings,
  };

  const { dataset: merged, removed } = deduplicateSyncDataset(rawMerged);

  const appliedCount =
    catRes.added +
    catRes.updated +
    walletRes.added +
    walletRes.updated +
    ruleRes.added +
    ruleRes.updated +
    pendingRes.added +
    pendingRes.updated +
    receiptRes.added +
    receiptRes.updated +
    budgetRes.added +
    budgetRes.updated +
    txRes.added +
    txRes.updated +
    removed.removedCategories +
    removed.removedWallets +
    removed.removedBudgets +
    removed.removedRecurring +
    (removed.removedReceipts ?? 0) +
    removed.removedTransactions;

  return { merged, appliedCount };
}
