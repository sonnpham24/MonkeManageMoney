import { runInTransaction, type Db } from '../db/database';
import { getSettings, updateSettings } from '../repositories/settingsRepo';
import { mergeSyncDatasets } from '../../shared/syncEngine';
import type {
  CategoryKind,
  RecurringFrequency,
  SyncBudgetRecord,
  SyncCategoryRecord,
  SyncDataset,
  SyncPendingRecurringRecord,
  SyncRecurringRuleRecord,
  SyncTransactionRecord,
  SyncWalletRecord,
  TransactionType,
} from '../../shared/types';

export function exportSyncDataset(db: Db): SyncDataset {
  const settings = getSettings(db);

  const walletRows = db.prepare('SELECT * FROM wallets ORDER BY id ASC').all() as Array<{
    id: number;
    name: string;
    type: string;
    currency: string;
    exchange_rate: number;
    initial_balance: number;
    current_balance: number;
    is_archived: number;
    created_at: string;
    sync_id: string;
    updated_at: string;
    deleted_at: string | null;
  }>;

  const catRows = db.prepare('SELECT * FROM categories ORDER BY id ASC').all() as Array<{
    id: number;
    name: string;
    kind: CategoryKind;
    icon: string;
    color: string;
    is_default: number;
    is_archived: number;
    sync_id: string;
    updated_at: string;
    deleted_at: string | null;
  }>;

  const walletIdToSync = new Map(walletRows.map((w) => [w.id, w.sync_id]));
  const catIdToSync = new Map(catRows.map((c) => [c.id, c.sync_id]));

  const txRows = db.prepare('SELECT * FROM transactions ORDER BY id ASC').all() as Array<{
    id: number;
    type: TransactionType;
    amount: number;
    wallet_id: number;
    destination_wallet_id: number | null;
    destination_amount: number | null;
    category_id: number | null;
    occurred_at: string;
    note: string;
    tags_json: string;
    recurring_id: number | null;
    created_at: string;
    updated_at: string;
    sync_id: string;
    deleted_at: string | null;
  }>;

  const budgetRows = db.prepare('SELECT * FROM budgets ORDER BY id ASC').all() as Array<{
    id: number;
    month: string;
    category_id: number | null;
    limit_amount: number;
    sync_id: string;
    updated_at: string;
    deleted_at: string | null;
  }>;

  const ruleRows = db.prepare('SELECT * FROM recurring_rules ORDER BY id ASC').all() as Array<{
    id: number;
    type: TransactionType;
    amount: number;
    wallet_id: number;
    destination_wallet_id: number | null;
    destination_amount: number | null;
    category_id: number | null;
    note: string;
    tags_json: string;
    frequency: RecurringFrequency;
    next_due_date: string;
    time_of_day: string;
    is_active: number;
    sync_id: string;
    updated_at: string;
    deleted_at: string | null;
  }>;

  const ruleIdToSync = new Map(ruleRows.map((r) => [r.id, r.sync_id]));

  const pendingRows = db
    .prepare('SELECT * FROM pending_recurring ORDER BY id ASC')
    .all() as Array<{
      id: number;
      rule_id: number;
      due_date: string;
      status: 'pending' | 'approved' | 'skipped';
      snapshot_json: string;
      sync_id: string;
      updated_at: string;
      deleted_at: string | null;
    }>;

  const wallets: SyncWalletRecord[] = walletRows.map((w) => ({
    syncId: w.sync_id,
    updatedAt: w.updated_at,
    deletedAt: w.deleted_at,
    name: w.name,
    type: w.type,
    currency: w.currency,
    exchangeRate: w.exchange_rate,
    initialBalance: w.initial_balance,
    currentBalance: w.current_balance,
    isArchived: w.is_archived === 1,
    createdAt: w.created_at,
  }));

  const categories: SyncCategoryRecord[] = catRows.map((c) => ({
    syncId: c.sync_id,
    updatedAt: c.updated_at,
    deletedAt: c.deleted_at,
    name: c.name,
    kind: c.kind,
    icon: c.icon,
    color: c.color,
    isDefault: c.is_default === 1,
    isArchived: c.is_archived === 1,
  }));

  const transactions: SyncTransactionRecord[] = txRows
    .filter((t) => walletIdToSync.has(t.wallet_id))
    .map((t) => {
      let tags: string[] = [];
      try {
        const parsed = JSON.parse(t.tags_json);
        if (Array.isArray(parsed)) tags = parsed;
      } catch {
        tags = [];
      }
      return {
        syncId: t.sync_id,
        updatedAt: t.updated_at,
        deletedAt: t.deleted_at,
        type: t.type,
        amount: t.amount,
        walletSyncId: walletIdToSync.get(t.wallet_id)!,
        destinationWalletSyncId: t.destination_wallet_id
          ? (walletIdToSync.get(t.destination_wallet_id) ?? null)
          : null,
        destinationAmount: t.destination_amount,
        categorySyncId: t.category_id ? (catIdToSync.get(t.category_id) ?? null) : null,
        occurredAt: t.occurred_at,
        note: t.note,
        tags,
        recurringSyncId: t.recurring_id ? (ruleIdToSync.get(t.recurring_id) ?? null) : null,
        createdAt: t.created_at,
      };
    });

  const budgets: SyncBudgetRecord[] = budgetRows.map((b) => ({
    syncId: b.sync_id,
    updatedAt: b.updated_at,
    deletedAt: b.deleted_at,
    month: b.month,
    categorySyncId: b.category_id ? (catIdToSync.get(b.category_id) ?? null) : null,
    limitAmount: b.limit_amount,
  }));

  const recurringRules: SyncRecurringRuleRecord[] = ruleRows
    .filter((r) => walletIdToSync.has(r.wallet_id))
    .map((r) => {
      let tags: string[] = [];
      try {
        const parsed = JSON.parse(r.tags_json);
        if (Array.isArray(parsed)) tags = parsed;
      } catch {
        tags = [];
      }
      return {
        syncId: r.sync_id,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        type: r.type,
        amount: r.amount,
        walletSyncId: walletIdToSync.get(r.wallet_id)!,
        destinationWalletSyncId: r.destination_wallet_id
          ? (walletIdToSync.get(r.destination_wallet_id) ?? null)
          : null,
        destinationAmount: r.destination_amount,
        categorySyncId: r.category_id ? (catIdToSync.get(r.category_id) ?? null) : null,
        note: r.note,
        tags,
        frequency: r.frequency,
        nextDueDate: r.next_due_date,
        timeOfDay: r.time_of_day,
        isActive: r.is_active === 1,
      };
    });

  const pendingRecurring: SyncPendingRecurringRecord[] = pendingRows
    .filter((p) => ruleIdToSync.has(p.rule_id))
    .map((p) => {
      const snap = JSON.parse(p.snapshot_json);
      return {
        syncId: p.sync_id,
        updatedAt: p.updated_at,
        deletedAt: p.deleted_at,
        ruleSyncId: ruleIdToSync.get(p.rule_id)!,
        dueDate: p.due_date,
        status: p.status,
        snapshot: {
          ...snap,
          walletSyncId: walletIdToSync.get(snap.walletId),
          destinationWalletSyncId: snap.destinationWalletId
            ? (walletIdToSync.get(snap.destinationWalletId) ?? null)
            : null,
          categorySyncId: snap.categoryId ? (catIdToSync.get(snap.categoryId) ?? null) : null,
        },
      };
    });

  return {
    wallets,
    categories,
    transactions,
    budgets,
    recurringRules,
    pendingRecurring,
    settings: {
      language: settings.language,
      primaryCurrency: settings.primaryCurrency,
      theme: settings.theme,
    },
  };
}

export function applyIncomingSyncDataset(
  db: Db,
  incoming: SyncDataset,
): { merged: SyncDataset; appliedCount: number } {
  return runInTransaction(db, () => {
    const local = exportSyncDataset(db);
    const { merged, appliedCount } = mergeSyncDatasets(local, incoming);

    const upsertCat = db.prepare(`
      INSERT INTO categories (name, kind, icon, color, is_default, is_archived, sync_id, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        name = excluded.name,
        kind = excluded.kind,
        icon = excluded.icon,
        color = excluded.color,
        is_default = excluded.is_default,
        is_archived = excluded.is_archived,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const c of merged.categories) {
      upsertCat.run(
        c.name,
        c.kind,
        c.icon,
        c.color,
        c.isDefault ? 1 : 0,
        c.isArchived ? 1 : 0,
        c.syncId,
        c.updatedAt,
        c.deletedAt,
      );
    }

    const upsertWallet = db.prepare(`
      INSERT INTO wallets (name, type, currency, exchange_rate, initial_balance, current_balance, is_archived, created_at, sync_id, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        name = excluded.name,
        type = excluded.type,
        currency = excluded.currency,
        exchange_rate = excluded.exchange_rate,
        initial_balance = excluded.initial_balance,
        current_balance = excluded.current_balance,
        is_archived = excluded.is_archived,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const w of merged.wallets) {
      upsertWallet.run(
        w.name,
        w.type,
        w.currency,
        w.exchangeRate,
        w.initialBalance,
        w.currentBalance,
        w.isArchived ? 1 : 0,
        w.createdAt,
        w.syncId,
        w.updatedAt,
        w.deletedAt,
      );
    }

    const catSyncToId = new Map<string, number>(
      (db.prepare('SELECT id, sync_id FROM categories').all() as Array<{ id: number; sync_id: string }>).map(
        (r) => [r.sync_id, r.id],
      ),
    );
    const walletSyncToId = new Map<string, number>(
      (db.prepare('SELECT id, sync_id FROM wallets').all() as Array<{ id: number; sync_id: string }>).map(
        (r) => [r.sync_id, r.id],
      ),
    );

    const upsertRule = db.prepare(`
      INSERT INTO recurring_rules
        (type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, note, tags_json, frequency, next_due_date, time_of_day, is_active, sync_id, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        type = excluded.type,
        amount = excluded.amount,
        wallet_id = excluded.wallet_id,
        destination_wallet_id = excluded.destination_wallet_id,
        destination_amount = excluded.destination_amount,
        category_id = excluded.category_id,
        note = excluded.note,
        tags_json = excluded.tags_json,
        frequency = excluded.frequency,
        next_due_date = excluded.next_due_date,
        time_of_day = excluded.time_of_day,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const r of merged.recurringRules) {
      const wId = walletSyncToId.get(r.walletSyncId);
      if (!wId) continue;
      const destId = r.destinationWalletSyncId
        ? (walletSyncToId.get(r.destinationWalletSyncId) ?? null)
        : null;
      const catId = r.categorySyncId ? (catSyncToId.get(r.categorySyncId) ?? null) : null;
      upsertRule.run(
        r.type,
        r.amount,
        wId,
        destId,
        r.destinationAmount,
        catId,
        r.note,
        JSON.stringify(r.tags),
        r.frequency,
        r.nextDueDate,
        r.timeOfDay,
        r.isActive ? 1 : 0,
        r.syncId,
        r.updatedAt,
        r.deletedAt,
      );
    }

    const ruleSyncToId = new Map<string, number>(
      (
        db.prepare('SELECT id, sync_id FROM recurring_rules').all() as Array<{
          id: number;
          sync_id: string;
        }>
      ).map((r) => [r.sync_id, r.id]),
    );

    // Process soft-deleted budgets first so partial unique index never collides with restored/new active rows
    const sortedBudgets = [...merged.budgets].sort((a, b) => {
      if (a.deletedAt && !b.deletedAt) return -1;
      if (!a.deletedAt && b.deletedAt) return 1;
      return 0;
    });
    const upsertBudget = db.prepare(`
      INSERT INTO budgets (month, category_id, limit_amount, sync_id, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        month = excluded.month,
        category_id = excluded.category_id,
        limit_amount = excluded.limit_amount,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const b of sortedBudgets) {
      const catId = b.categorySyncId ? (catSyncToId.get(b.categorySyncId) ?? null) : null;
      upsertBudget.run(b.month, catId, b.limitAmount, b.syncId, b.updatedAt, b.deletedAt);
    }

    const upsertTx = db.prepare(`
      INSERT INTO transactions
        (type, amount, wallet_id, destination_wallet_id, destination_amount, category_id, occurred_at, note, tags_json, recurring_id, created_at, updated_at, sync_id, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        type = excluded.type,
        amount = excluded.amount,
        wallet_id = excluded.wallet_id,
        destination_wallet_id = excluded.destination_wallet_id,
        destination_amount = excluded.destination_amount,
        category_id = excluded.category_id,
        occurred_at = excluded.occurred_at,
        note = excluded.note,
        tags_json = excluded.tags_json,
        recurring_id = excluded.recurring_id,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const t of merged.transactions) {
      const wId = walletSyncToId.get(t.walletSyncId);
      if (!wId) continue;
      const destId = t.destinationWalletSyncId
        ? (walletSyncToId.get(t.destinationWalletSyncId) ?? null)
        : null;
      const catId = t.categorySyncId ? (catSyncToId.get(t.categorySyncId) ?? null) : null;
      const recId = t.recurringSyncId ? (ruleSyncToId.get(t.recurringSyncId) ?? null) : null;
      upsertTx.run(
        t.type,
        t.amount,
        wId,
        destId,
        t.destinationAmount,
        catId,
        t.occurredAt,
        t.note,
        JSON.stringify(t.tags),
        recId,
        t.createdAt,
        t.updatedAt,
        t.syncId,
        t.deletedAt,
      );
    }

    const upsertPending = db.prepare(`
      INSERT INTO pending_recurring (rule_id, due_date, status, snapshot_json, sync_id, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sync_id) DO UPDATE SET
        rule_id = excluded.rule_id,
        due_date = excluded.due_date,
        status = excluded.status,
        snapshot_json = excluded.snapshot_json,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at
    `);
    for (const p of merged.pendingRecurring) {
      const ruleId = ruleSyncToId.get(p.ruleSyncId);
      if (!ruleId) continue;
      const resolvedWalletId = p.snapshot.walletSyncId
        ? (walletSyncToId.get(p.snapshot.walletSyncId) ?? p.snapshot.walletId)
        : p.snapshot.walletId;
      const resolvedDestId = p.snapshot.destinationWalletSyncId
        ? (walletSyncToId.get(p.snapshot.destinationWalletSyncId) ?? null)
        : p.snapshot.destinationWalletId;
      const resolvedCatId = p.snapshot.categorySyncId
        ? (catSyncToId.get(p.snapshot.categorySyncId) ?? null)
        : p.snapshot.categoryId;

      upsertPending.run(
        ruleId,
        p.dueDate,
        p.status,
        JSON.stringify({
          ...p.snapshot,
          walletId: resolvedWalletId,
          destinationWalletId: resolvedDestId,
          categoryId: resolvedCatId,
        }),
        p.syncId,
        p.updatedAt,
        p.deletedAt,
      );
    }

    if (merged.settings?.primaryCurrency) {
      updateSettings(db, { primaryCurrency: merged.settings.primaryCurrency });
    }

    return { merged: exportSyncDataset(db), appliedCount };
  });
}

