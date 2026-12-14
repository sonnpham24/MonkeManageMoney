import * as XLSX from 'xlsx';
import pkg from '../../package.json';
import {
  roundMoney,
  suggestTransferDestinationAmount,
  toPrimaryCurrency,
} from '../shared/currency';
import { normalizeCategoryIdList } from '../shared/categoryUtils';
import { parseBankReceiptText } from '../shared/receiptParser';
import {
  MobileUpdaterController,
  parseGitHubLatestRelease,
} from '../shared/androidUpdaterUtils';
import {
  advanceDueDate,
  formatIsoDateTimeToDmy,
  getBudgetTargetMonth,
  getPeriodBounds,
  getPreviousPeriodBounds,
  isValidIsoDate,
  isValidIsoDateTime,
  isValidMonthStr,
  isValidTimeStr,
  normalizeImportDateTime,
  toLocalDateStr,
  toLocalDateTimeStr,
} from '../shared/dateUtils';
import { computeDashboardSummary } from '../shared/dashboardAnalytics';
import {
  deduplicateSyncDataset,
  mergeSyncDatasets,
  recomputeWalletBalances,
} from '../shared/syncEngine';
import {
  createInitialMobileState,
  createUuid,
  ensureNumericId,
  loadMobileState,
  saveMobileState,
  type MobileStoreState,
} from './mobileStorage';
import { ocrNativeImageDataUrl } from './receiptShareBridge';
import {
  downloadAndroidUpdateApk,
  installAndroidUpdateApk,
  isNativeAndroidUpdaterAvailable,
} from './appUpdaterBridge';
import type {
  Budget,
  BudgetAlertLevel,
  BudgetStatus,
  Category,
  CategoryKind,
  CreateCategoryInput,
  CreatePendingReceiptInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  CreateWalletInput,
  DashboardQuery,
  DashboardSummary,
  DeleteResult,
  ImportCommitResult,
  ImportMapping,
  ImportPreviewRow,
  LanServerStatus,
  MonkeApi,
  ParsedSpreadsheet,
  PendingReceipt,
  PendingRecurring,
  PinEnableResult,
  RecurringRule,
  SuggestionResult,
  SyncConfig,
  SyncDataset,
  SyncPendingReceiptRecord,
  SyncRunResult,
  TransactionFilter,
  TransactionType,
  TransactionWithDetails,
  UpdateCategoryInput,
  UpdateRecurringRuleInput,
  UpdateTransactionInput,
  UpdateWalletInput,
  UpdaterState,
  UpsertBudgetInput,
  Wallet,
} from '../shared/types';

function evaluateBudgetLevel(spent: number, limit: number): { percentage: number; alertLevel: BudgetAlertLevel } {
  if (limit <= 0) return { percentage: 0, alertLevel: 'ok' };
  const percentage = Math.round((spent / limit) * 1000) / 10;
  if (percentage >= 100) return { percentage, alertLevel: 'exceeded' };
  if (percentage >= 80) return { percentage, alertLevel: 'warning' };
  return { percentage, alertLevel: 'ok' };
}

function normalizeTags(tags?: string[]): string[] {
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

async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-HTTPS jsdom environments
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function randomHex(len = 16): string {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function pickBrowserFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function createMobileApi(): MonkeApi & { __isMobile: true } {
  let statePromise: Promise<MobileStoreState> | null = null;
  let sessionUnlocked = true;
  let initializedLock = false;
  let syncInFlight: Promise<SyncRunResult> | null = null;
  const syncListeners = new Set<() => void>();
  const androidUpdater = new MobileUpdaterController({
    isNativeAndroid: isNativeAndroidUpdaterAvailable(),
    currentVersion: pkg.version,
    fetchLatestRelease: async () => {
      const resp = await fetch(
        'https://api.github.com/repos/sonnpham24/MonkeManageMoney/releases/latest',
        { headers: { Accept: 'application/vnd.github+json' } },
      );
      if (!resp.ok) throw new Error(`HTTP_${resp.status}`);
      return parseGitHubLatestRelease(await resp.json());
    },
    downloadApk: downloadAndroidUpdateApk,
    installApk: installAndroidUpdateApk,
  });

  async function getState(): Promise<MobileStoreState> {
    if (!statePromise) {
      statePromise = loadMobileState().then((st) => {
        if (!initializedLock) {
          sessionUnlocked = !st.settings.pinEnabled;
          initializedLock = true;
        }
        return st;
      });
    }
    return statePromise;
  }

  async function persist(st: MobileStoreState): Promise<void> {
    await saveMobileState(st);
  }

  function findById<T extends { syncId: string; deletedAt: string | null }>(
    st: MobileStoreState,
    list: T[],
    id: number,
  ): T | undefined {
    return list.find((item) => item.deletedAt == null && ensureNumericId(st, item.syncId) === id);
  }

  function toWalletDto(st: MobileStoreState, w: MobileStoreState['dataset']['wallets'][number]): Wallet {
    const id = ensureNumericId(st, w.syncId);
    const txCount = st.dataset.transactions.filter(
      (t) =>
        t.deletedAt == null &&
        (t.walletSyncId === w.syncId || t.destinationWalletSyncId === w.syncId),
    ).length;
    return {
      id,
      name: w.name,
      type: w.type,
      currency: w.currency,
      exchangeRate: w.exchangeRate,
      initialBalance: w.initialBalance,
      currentBalance: w.currentBalance,
      isArchived: w.isArchived,
      transactionCount: txCount,
      createdAt: w.createdAt,
    };
  }

  function getEntityCatSyncIds(item: {
    categorySyncId: string | null;
    categorySyncIds?: string[];
  }): string[] {
    if (Array.isArray(item.categorySyncIds) && item.categorySyncIds.length > 0) {
      return Array.from(new Set(item.categorySyncIds.filter(Boolean)));
    }
    return item.categorySyncId ? [item.categorySyncId] : [];
  }

  function resolveInputCatSyncs(
    st: MobileStoreState,
    type: TransactionType,
    categoryIds?: number[],
    legacyCategoryId?: number | null,
  ): string[] {
    if (type === 'transfer') return [];
    const ids = normalizeCategoryIdList(categoryIds, legacyCategoryId);
    const out: string[] = [];
    for (const id of ids) {
      const cat = findById(st, st.dataset.categories, id);
      if (cat && cat.kind === type) out.push(cat.syncId);
    }
    if (out.length === 0) throw new Error('Category is required');
    return out;
  }

  function computeMobileSuggestion(
    st: MobileStoreState,
    note: string,
    type: CategoryKind,
  ): SuggestionResult {
    const words = note.trim().toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
    const matches = st.dataset.transactions.filter(
      (t) => t.deletedAt == null && t.type === type && getEntityCatSyncIds(t).length > 0,
    );
    for (let i = matches.length - 1; i >= 0; i--) {
      const row = matches[i];
      if (words.length === 0 || words.some((w) => row.note.toLowerCase().includes(w))) {
        const catIds = getEntityCatSyncIds(row)
          .map((s) =>
            st.dataset.categories.find(
              (c) => c.syncId === s && c.deletedAt == null && !c.isArchived,
            ),
          )
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => ensureNumericId(st, c.syncId));
        if (catIds.length > 0) {
          return { categoryId: catIds[0], categoryIds: catIds, tags: row.tags.slice(0, 3) };
        }
      }
    }
    return { categoryId: null, categoryIds: [], tags: [] };
  }

  function insertMobileTransaction(st: MobileStoreState, input: CreateTransactionInput) {
    const w = findById(st, st.dataset.wallets, input.walletId);
    if (!w) throw new Error('Source wallet not found');
    const dest = input.destinationWalletId
      ? findById(st, st.dataset.wallets, input.destinationWalletId)
      : undefined;
    const catSyncs = resolveInputCatSyncs(st, input.type, input.categoryIds, input.categoryId);
    const nowIso = new Date().toISOString();
    const amount = roundMoney(Number(input.amount), w.currency);
    const destAmt =
      input.type === 'transfer' && dest
        ? roundMoney(
            input.destinationAmount ??
              suggestTransferDestinationAmount(amount, w.exchangeRate, dest.exchangeRate, dest.currency),
            dest.currency,
          )
        : null;
    const occurredAt = input.occurredAt || toLocalDateTimeStr(new Date());
    if (!isValidIsoDateTime(occurredAt)) {
      throw new Error('Invalid transaction date or time');
    }
    const tx = {
      syncId: createUuid(),
      updatedAt: nowIso,
      deletedAt: null,
      type: input.type,
      amount,
      walletSyncId: w.syncId,
      destinationWalletSyncId: dest?.syncId ?? null,
      destinationAmount: destAmt,
      categorySyncId: catSyncs[0] ?? null,
      categorySyncIds: catSyncs,
      occurredAt,
      note: (input.note ?? '').trim(),
      tags: normalizeTags(input.tags),
      recurringSyncId: null,
      createdAt: nowIso,
    };
    st.dataset.transactions.push(tx);
    return tx;
  }

  function toPendingReceiptDto(
    st: MobileStoreState,
    r: SyncPendingReceiptRecord,
  ): PendingReceipt {
    const w = r.walletSyncId
      ? st.dataset.wallets.find((x) => x.syncId === r.walletSyncId && x.deletedAt == null)
      : undefined;
    const matchedCats = (r.categorySyncIds ?? [])
      .map((s) => st.dataset.categories.find((c) => c.syncId === s && c.deletedAt == null))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    return {
      id: ensureNumericId(st, r.syncId),
      status: r.status,
      source: r.source,
      type: r.type,
      amount: r.amount,
      walletId: w ? ensureNumericId(st, w.syncId) : null,
      walletName: w ? w.name : null,
      categoryIds: matchedCats.map((c) => ensureNumericId(st, c.syncId)),
      categoryNames: matchedCats.map((c) => c.name),
      occurredAt: r.occurredAt,
      note: r.note,
      tags: r.tags ?? [],
      referenceCode: r.referenceCode ?? '',
      fingerprint: r.fingerprint ?? '',
      rawText: r.rawText ?? '',
      createdAt: r.createdAt,
    };
  }

  function toCategoryDto(
    st: MobileStoreState,
    c: MobileStoreState['dataset']['categories'][number],
  ): Category {
    const id = ensureNumericId(st, c.syncId);
    const txCount = st.dataset.transactions.filter(
      (t) => t.deletedAt == null && getEntityCatSyncIds(t).includes(c.syncId),
    ).length;
    return {
      id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      isDefault: c.isDefault,
      isArchived: c.isArchived,
      transactionCount: txCount,
    };
  }

  function toTxDto(
    st: MobileStoreState,
    t: MobileStoreState['dataset']['transactions'][number],
  ): TransactionWithDetails {
    const wallet = st.dataset.wallets.find((w) => w.syncId === t.walletSyncId);
    const dest = t.destinationWalletSyncId
      ? st.dataset.wallets.find((w) => w.syncId === t.destinationWalletSyncId)
      : undefined;
    const catSyncs = getEntityCatSyncIds(t);
    const matchedCats = catSyncs
      .map((s) => st.dataset.categories.find((c) => c.syncId === s))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const categoryIds = matchedCats.map((c) => ensureNumericId(st, c.syncId));
    const categories = matchedCats.map((c) => ({
      id: ensureNumericId(st, c.syncId),
      name: c.name,
      color: c.color,
      icon: c.icon,
    }));
    const primaryCat = matchedCats[0];

    return {
      id: ensureNumericId(st, t.syncId),
      type: t.type,
      amount: t.amount,
      walletId: wallet ? ensureNumericId(st, wallet.syncId) : 0,
      destinationWalletId: dest ? ensureNumericId(st, dest.syncId) : null,
      destinationAmount: t.destinationAmount,
      categoryId: categoryIds[0] ?? null,
      categoryIds,
      occurredAt: t.occurredAt,
      note: t.note,
      tags: t.tags,
      recurringId: t.recurringSyncId ? ensureNumericId(st, t.recurringSyncId) : null,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      walletName: wallet?.name ?? '',
      walletCurrency: wallet?.currency ?? st.settings.primaryCurrency,
      walletExchangeRate: wallet?.exchangeRate ?? 1,
      destinationWalletName: dest?.name ?? null,
      destinationWalletCurrency: dest?.currency ?? null,
      categoryName: categories.length > 0 ? categories.map((c) => c.name).join(', ') : null,
      categoryColor: primaryCat?.color ?? null,
      categoryIcon: primaryCat?.icon ?? null,
      categories,
      primaryAmount: toPrimaryCurrency(
        t.amount,
        wallet?.exchangeRate ?? 1,
        st.settings.primaryCurrency,
      ),
    };
  }

  function queryTransactions(st: MobileStoreState, filter: TransactionFilter = {}): TransactionWithDetails[] {
    let items = st.dataset.transactions
      .filter((t) => t.deletedAt == null)
      .map((t) => toTxDto(st, t));

    if (filter.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      items = items.filter((t) => t.note.toLowerCase().includes(q));
    }
    if (filter.dateFrom) items = items.filter((t) => t.occurredAt >= filter.dateFrom!);
    if (filter.dateTo) items = items.filter((t) => t.occurredAt <= filter.dateTo!);
    if (filter.type && filter.type !== 'all') items = items.filter((t) => t.type === filter.type);
    if (filter.categoryId && filter.categoryId !== 'all') {
      const targetCatId = filter.categoryId;
      items = items.filter((t) => t.categoryIds.includes(targetCatId));
    }
    if (filter.walletId && filter.walletId !== 'all') {
      items = items.filter(
        (t) => t.walletId === filter.walletId || t.destinationWalletId === filter.walletId,
      );
    }
    if (filter.tag && filter.tag !== 'all') {
      const target = filter.tag.toLowerCase();
      items = items.filter((t) => t.tags.some((tag) => tag.toLowerCase() === target));
    }

    const dir = filter.sortDir === 'asc' ? 1 : -1;
    items.sort((a, b) => {
      if (filter.sortBy === 'amount') {
        return (a.amount - b.amount) * dir || b.id - a.id;
      }
      return a.occurredAt.localeCompare(b.occurredAt) * dir || b.id - a.id;
    });

    if (filter.limit && filter.limit > 0) {
      items = items.slice(0, filter.limit);
    }
    return items;
  }

  function previewImportRows(
    st: MobileStoreState,
    rows: Record<string, string>[],
    mapping: ImportMapping,
  ): ImportPreviewRow[] {
    const activeWallets = st.dataset.wallets.filter((w) => w.deletedAt == null && !w.isArchived);
    const activeCats = st.dataset.categories.filter((c) => c.deletedAt == null && !c.isArchived);
    const walletByName = new Map(activeWallets.map((w) => [w.name.trim().toLowerCase(), w]));

    return rows.map((row, idx) => {
      const rowNumber = idx + 1;
      const rawDate = (row[mapping.occurredAt] ?? '').trim();
      const rawType = (row[mapping.type] ?? '').trim().toLowerCase();
      const rawAmount = (row[mapping.amount] ?? '').trim().replace(/\s+/g, '').replace(/[₫$€£¥₩,.]/g, '');
      const rawWallet = (row[mapping.walletName] ?? '').trim();
      const rawDestWallet = mapping.destinationWalletName
        ? (row[mapping.destinationWalletName] ?? '').trim()
        : '';
      const rawCat = mapping.categoryName ? (row[mapping.categoryName] ?? '').trim() : '';
      const rawNote = mapping.note ? (row[mapping.note] ?? '').trim() : '';
      const rawTags = mapping.tags ? (row[mapping.tags] ?? '').trim() : '';

      const occurredAt = normalizeImportDateTime(rawDate);
      if (!occurredAt) return { rowNumber, valid: false, error: `Invalid date: "${rawDate}"`, parsed: null };

      const type: TransactionType | null =
        rawType === 'income' || rawType === 'thu'
          ? 'income'
          : rawType === 'expense' || rawType === 'chi'
            ? 'expense'
            : rawType === 'transfer' || rawType === 'chuyển khoản'
              ? 'transfer'
              : null;
      if (!type) return { rowNumber, valid: false, error: `Invalid type: "${rawType}"`, parsed: null };

      const amount = Number(rawAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return { rowNumber, valid: false, error: `Invalid amount`, parsed: null };
      }

      const wallet = walletByName.get(rawWallet.toLowerCase());
      if (!wallet) {
        return { rowNumber, valid: false, error: `Wallet not found: "${rawWallet}"`, parsed: null };
      }

      let destName: string | null = null;
      let catName: string | null = null;
      let catNames: string[] = [];
      if (type === 'transfer') {
        const dest = walletByName.get(rawDestWallet.toLowerCase());
        if (!dest || dest.syncId === wallet.syncId) {
          return { rowNumber, valid: false, error: 'Invalid destination wallet', parsed: null };
        }
        destName = dest.name;
      } else {
        const reqNames = rawCat
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (reqNames.length === 0) {
          return { rowNumber, valid: false, error: `Category not found: "${rawCat}"`, parsed: null };
        }
        const matched: typeof activeCats = [];
        for (const reqName of reqNames) {
          const found = activeCats.find(
            (c) => c.kind === type && c.name.trim().toLowerCase() === reqName.toLowerCase(),
          );
          if (!found) {
            return { rowNumber, valid: false, error: `Category not found: "${reqName}"`, parsed: null };
          }
          if (!matched.some((m) => m.syncId === found.syncId)) matched.push(found);
        }
        catNames = matched.map((c) => c.name);
        catName = catNames.join(', ');
      }

      return {
        rowNumber,
        valid: true,
        error: null,
        parsed: {
          occurredAt,
          type,
          amount,
          walletName: wallet.name,
          destinationWalletName: destName,
          destinationAmount: null,
          categoryName: catName,
          categoryNames: catNames,
          note: rawNote,
          tags: rawTags ? rawTags.split(',').map((t) => t.trim()).filter(Boolean) : [],
        },
      };
    });
  }

  return {
    __isMobile: true,
    settings: {
      get: async () => (await getState()).settings,
      update: async (patch) => {
        const st = await getState();
        st.settings = { ...st.settings, ...patch };
        st.dataset.settings = {
          language: st.settings.language,
          primaryCurrency: st.settings.primaryCurrency,
          theme: st.settings.theme,
        };
        await persist(st);
        return st.settings;
      },
    },
    pin: {
      isLocked: async () => {
        const st = await getState();
        return st.settings.pinEnabled && !sessionUnlocked;
      },
      verify: async (pin) => {
        const st = await getState();
        if (!st.settings.pinEnabled) return true;
        if (!st.pinStore.pinSalt || !st.pinStore.pinHash) return false;
        const actual = await sha256Hex(`${st.pinStore.pinSalt}:${pin}`);
        const ok = actual === st.pinStore.pinHash;
        if (ok) sessionUnlocked = true;
        return ok;
      },
      enable: async (pin): Promise<PinEnableResult> => {
        if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4 to 6 digits');
        const st = await getState();
        const pinSalt = randomHex(16);
        const pinHash = await sha256Hex(`${pinSalt}:${pin}`);
        const recoveryCode = generateRecoveryCode();
        const recoverySalt = randomHex(16);
        const recoveryHash = await sha256Hex(
          `${recoverySalt}:${recoveryCode.replace(/[^A-Z0-9]/g, '')}`,
        );
        st.pinStore = { pinSalt, pinHash, recoverySalt, recoveryHash };
        st.settings.pinEnabled = true;
        sessionUnlocked = true;
        await persist(st);
        return { recoveryCode };
      },
      disable: async (currentPin) => {
        const st = await getState();
        if (!st.pinStore.pinSalt || !st.pinStore.pinHash) return false;
        const actual = await sha256Hex(`${st.pinStore.pinSalt}:${currentPin}`);
        if (actual !== st.pinStore.pinHash) return false;
        st.pinStore = {};
        st.settings.pinEnabled = false;
        await persist(st);
        return true;
      },
      resetWithRecovery: async (recoveryCode, newPin) => {
        if (!/^\d{4,6}$/.test(newPin)) throw new Error('PIN must be 4 to 6 digits');
        const st = await getState();
        if (!st.pinStore.recoverySalt || !st.pinStore.recoveryHash) return false;
        const normalized = recoveryCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const actual = await sha256Hex(`${st.pinStore.recoverySalt}:${normalized}`);
        if (actual !== st.pinStore.recoveryHash) return false;
        const pinSalt = randomHex(16);
        const pinHash = await sha256Hex(`${pinSalt}:${newPin}`);
        st.pinStore.pinSalt = pinSalt;
        st.pinStore.pinHash = pinHash;
        st.settings.pinEnabled = true;
        sessionUnlocked = true;
        await persist(st);
        return true;
      },
      factoryReset: async () => {
        const fresh = createInitialMobileState();
        statePromise = Promise.resolve(fresh);
        sessionUnlocked = true;
        await persist(fresh);
      },
    },
    wallets: {
      list: async (includeArchived = false) => {
        const st = await getState();
        return st.dataset.wallets
          .filter((w) => w.deletedAt == null && (includeArchived || !w.isArchived))
          .map((w) => toWalletDto(st, w));
      },
      create: async (input: CreateWalletInput) => {
        const st = await getState();
        const nowIso = new Date().toISOString();
        const currency = input.currency.trim().toUpperCase() || 'VND';
        const bal = roundMoney(Number(input.initialBalance) || 0, currency);
        const w = {
          syncId: createUuid(),
          updatedAt: nowIso,
          deletedAt: null,
          name: input.name.trim(),
          type: input.type || 'cash',
          currency,
          exchangeRate: Number(input.exchangeRate) || 1,
          initialBalance: bal,
          currentBalance: bal,
          isArchived: false,
          createdAt: toLocalDateTimeStr(new Date()),
        };
        st.dataset.wallets.push(w);
        await persist(st);
        return toWalletDto(st, w);
      },
      update: async (input: UpdateWalletInput) => {
        const st = await getState();
        const w = findById(st, st.dataset.wallets, input.id);
        if (!w) throw new Error('Wallet not found');
        const currency = input.currency.trim().toUpperCase() || w.currency;
        const txSum = w.currentBalance - w.initialBalance;
        const nextBal =
          input.currentBalance !== undefined
            ? roundMoney(Number(input.currentBalance), currency)
            : w.currentBalance;
        w.name = input.name.trim();
        w.type = input.type;
        w.currency = currency;
        w.exchangeRate = Number(input.exchangeRate);
        w.initialBalance =
          input.currentBalance !== undefined ? roundMoney(nextBal - txSum, currency) : w.initialBalance;
        w.currentBalance = nextBal;
        w.updatedAt = new Date().toISOString();
        await persist(st);
        return toWalletDto(st, w);
      },
      archive: async (id, archived) => {
        const st = await getState();
        const w = findById(st, st.dataset.wallets, id);
        if (!w) throw new Error('Wallet not found');
        w.isArchived = archived;
        w.updatedAt = new Date().toISOString();
        await persist(st);
        return toWalletDto(st, w);
      },
      remove: async (id): Promise<DeleteResult> => {
        const st = await getState();
        const w = findById(st, st.dataset.wallets, id);
        if (!w) throw new Error('Wallet not found');
        const used =
          st.dataset.transactions.some(
            (t) => t.deletedAt == null && (t.walletSyncId === w.syncId || t.destinationWalletSyncId === w.syncId),
          ) ||
          st.dataset.recurringRules.some(
            (r) => r.deletedAt == null && (r.walletSyncId === w.syncId || r.destinationWalletSyncId === w.syncId),
          );
        if (used) return { action: 'must_archive' };
        const nowIso = new Date().toISOString();
        w.deletedAt = nowIso;
        w.updatedAt = nowIso;
        await persist(st);
        return { action: 'deleted' };
      },
    },
    categories: {
      list: async (includeArchived = false) => {
        const st = await getState();
        return st.dataset.categories
          .filter((c) => c.deletedAt == null && (includeArchived || !c.isArchived))
          .map((c) => toCategoryDto(st, c));
      },
      create: async (input: CreateCategoryInput) => {
        const st = await getState();
        const c = {
          syncId: createUuid(),
          updatedAt: new Date().toISOString(),
          deletedAt: null,
          name: input.name.trim(),
          kind: input.kind,
          icon: input.icon || 'Tag',
          color: input.color || '#64748b',
          isDefault: false,
          isArchived: false,
        };
        st.dataset.categories.push(c);
        await persist(st);
        return toCategoryDto(st, c);
      },
      update: async (input: UpdateCategoryInput) => {
        const st = await getState();
        const c = findById(st, st.dataset.categories, input.id);
        if (!c) throw new Error('Category not found');
        c.name = input.name.trim();
        c.icon = input.icon;
        c.color = input.color;
        c.updatedAt = new Date().toISOString();
        await persist(st);
        return toCategoryDto(st, c);
      },
      archive: async (id, archived) => {
        const st = await getState();
        const c = findById(st, st.dataset.categories, id);
        if (!c) throw new Error('Category not found');
        c.isArchived = archived;
        c.updatedAt = new Date().toISOString();
        await persist(st);
        return toCategoryDto(st, c);
      },
      remove: async (id): Promise<DeleteResult> => {
        const st = await getState();
        const c = findById(st, st.dataset.categories, id);
        if (!c) throw new Error('Category not found');
        const used =
          st.dataset.transactions.some(
            (t) => t.deletedAt == null && getEntityCatSyncIds(t).includes(c.syncId),
          ) ||
          st.dataset.budgets.some((b) => b.deletedAt == null && b.categorySyncId === c.syncId) ||
          st.dataset.recurringRules.some(
            (r) => r.deletedAt == null && getEntityCatSyncIds(r).includes(c.syncId),
          );
        if (used) return { action: 'must_archive' };
        const nowIso = new Date().toISOString();
        c.deletedAt = nowIso;
        c.updatedAt = nowIso;
        await persist(st);
        return { action: 'deleted' };
      },
    },
    transactions: {
      list: async (filter) => queryTransactions(await getState(), filter),
      listTags: async () => {
        const st = await getState();
        const set = new Set<string>();
        for (const t of st.dataset.transactions) {
          if (t.deletedAt == null) t.tags.forEach((tag) => set.add(tag));
        }
        return Array.from(set).sort();
      },
      create: async (input: CreateTransactionInput) => {
        const st = await getState();
        const tx = insertMobileTransaction(st, input);
        await persist(st);
        return toTxDto(st, tx);
      },
      update: async (input: UpdateTransactionInput) => {
        const st = await getState();
        const tx = findById(st, st.dataset.transactions, input.id);
        if (!tx) throw new Error('Transaction not found');
        const w = findById(st, st.dataset.wallets, input.walletId);
        if (!w) throw new Error('Wallet not found');
        const dest = input.destinationWalletId
          ? findById(st, st.dataset.wallets, input.destinationWalletId)
          : undefined;
        const catSyncs = resolveInputCatSyncs(st, input.type, input.categoryIds, input.categoryId);
        tx.type = input.type;
        tx.amount = roundMoney(Number(input.amount), w.currency);
        tx.walletSyncId = w.syncId;
        tx.destinationWalletSyncId = input.type === 'transfer' ? (dest?.syncId ?? null) : null;
        tx.destinationAmount =
          input.type === 'transfer' && dest
            ? roundMoney(
                input.destinationAmount ??
                  suggestTransferDestinationAmount(tx.amount, w.exchangeRate, dest.exchangeRate, dest.currency),
                dest.currency,
              )
            : null;
        tx.categorySyncId = catSyncs[0] ?? null;
        tx.categorySyncIds = catSyncs;
        if (!isValidIsoDateTime(input.occurredAt)) {
          throw new Error('Invalid transaction date or time');
        }
        tx.occurredAt = input.occurredAt;
        tx.note = (input.note ?? '').trim();
        tx.tags = normalizeTags(input.tags);
        tx.updatedAt = new Date().toISOString();
        await persist(st);
        return toTxDto(st, tx);
      },
      duplicate: async (id) => {
        const st = await getState();
        const orig = findById(st, st.dataset.transactions, id);
        if (!orig) throw new Error('Transaction not found');
        const nowIso = new Date().toISOString();
        const copy = {
          ...orig,
          syncId: createUuid(),
          occurredAt: toLocalDateTimeStr(new Date()),
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        st.dataset.transactions.push(copy);
        await persist(st);
        return toTxDto(st, copy);
      },
      remove: async (id) => {
        const st = await getState();
        const tx = findById(st, st.dataset.transactions, id);
        if (!tx) return;
        const nowIso = new Date().toISOString();
        tx.deletedAt = nowIso;
        tx.updatedAt = nowIso;
        await persist(st);
      },
      suggest: async (note, type): Promise<SuggestionResult> => {
        const st = await getState();
        return computeMobileSuggestion(st, note, type);
      },
    },
    receipts: {
      listPending: async (): Promise<PendingReceipt[]> => {
        const st = await getState();
        const list = (st.dataset.pendingReceipts ?? [])
          .filter((r) => r.deletedAt == null && r.status === 'pending')
          .slice()
          .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt));
        return list.map((r) => toPendingReceiptDto(st, r));
      },
      ocrImageDataUrl: async (dataUrl: string) => {
        const rawText = await ocrNativeImageDataUrl(dataUrl);
        const parsed = parseBankReceiptText(rawText);
        return {
          rawText,
          parsed: {
            type: parsed.type,
            amount: parsed.amount,
            occurredAt: parsed.occurredAt,
            note: parsed.note,
            referenceCode: parsed.referenceCode,
            fingerprint: parsed.fingerprint,
            bankHint: parsed.bankHint,
          },
        };
      },
      createFromOcr: async (input: CreatePendingReceiptInput) => {
        const st = await getState();
        st.dataset.pendingReceipts = st.dataset.pendingReceipts ?? [];
        const parsed = parseBankReceiptText(input.rawText || '');
        const type = input.type ?? parsed.type;
        const rawAmount = input.amount !== undefined ? input.amount : parsed.amount;
        const amount =
          Number.isFinite(rawAmount) && rawAmount > 0
            ? roundMoney(rawAmount, st.settings.primaryCurrency)
            : 0;
        const occurredAt = input.occurredAt || parsed.occurredAt;
        const note = (input.note !== undefined ? input.note : parsed.note).trim();
        const referenceCode = (input.referenceCode ?? parsed.referenceCode).trim().toUpperCase();
        const fingerprint = (input.fingerprint || parsed.fingerprint).trim();
        const source = input.source ?? 'image_upload';

        if (fingerprint) {
          const existing = st.dataset.pendingReceipts.find(
            (r) =>
              r.deletedAt == null &&
              r.fingerprint === fingerprint &&
              (r.status === 'pending' || r.status === 'approved'),
          );
          if (existing) {
            return { receipt: toPendingReceiptDto(st, existing), deduplicated: true };
          }
        }

        const candidateWalletId =
          input.walletId !== undefined ? input.walletId : (st.settings.defaultReceiptWalletId ?? null);
        const wallet =
          candidateWalletId != null ? findById(st, st.dataset.wallets, candidateWalletId) : undefined;
        const walletSyncId = wallet && !wallet.isArchived ? wallet.syncId : null;

        const suggestion = computeMobileSuggestion(st, note, type);
        const catIds =
          input.categoryIds && input.categoryIds.length > 0
            ? input.categoryIds
            : (suggestion.categoryIds ?? (suggestion.categoryId ? [suggestion.categoryId] : []));
        const categorySyncIds = catIds
          .map((cid) => findById(st, st.dataset.categories, cid)?.syncId)
          .filter((s): s is string => Boolean(s));
        const tags = input.tags && input.tags.length > 0 ? input.tags : suggestion.tags;

        const nowIso = new Date().toISOString();
        const rec: SyncPendingReceiptRecord = {
          syncId: createUuid(),
          updatedAt: nowIso,
          deletedAt: null,
          status: 'pending',
          source,
          type,
          amount,
          walletSyncId,
          categorySyncIds,
          occurredAt,
          note,
          tags,
          referenceCode,
          fingerprint,
          rawText: input.rawText ?? '',
          createdAt: nowIso,
        };
        st.dataset.pendingReceipts.push(rec);
        await persist(st);
        return { receipt: toPendingReceiptDto(st, rec), deduplicated: false };
      },
      approve: async (id: number, txInput: CreateTransactionInput) => {
        const st = await getState();
        st.dataset.pendingReceipts = st.dataset.pendingReceipts ?? [];
        const rec = findById(st, st.dataset.pendingReceipts, id);
        if (!rec || rec.deletedAt != null) throw new Error('Pending receipt not found');
        if (rec.status !== 'pending') throw new Error('Pending receipt already processed');

        const tx = insertMobileTransaction(st, txInput);
        rec.status = 'approved';
        rec.updatedAt = new Date().toISOString();
        await persist(st);
        return toTxDto(st, tx);
      },
      discard: async (id: number) => {
        const st = await getState();
        st.dataset.pendingReceipts = st.dataset.pendingReceipts ?? [];
        const rec = findById(st, st.dataset.pendingReceipts, id);
        if (!rec || rec.deletedAt != null) return;
        const nowIso = new Date().toISOString();
        rec.status = 'discarded';
        rec.deletedAt = nowIso;
        rec.updatedAt = nowIso;
        await persist(st);
      },
    },
    budgets: {
      listStatuses: async (month): Promise<BudgetStatus[]> => {
        const st = await getState();
        const budgets = st.dataset.budgets.filter((b) => b.deletedAt == null && b.month === month);
        const expenses = st.dataset.transactions.filter(
          (t) =>
            t.deletedAt == null &&
            t.type === 'expense' &&
            t.occurredAt >= `${month}-01T00:00` &&
            t.occurredAt <= `${month}-31T23:59`,
        );

        let totalSpent = 0;
        const byCat = new Map<string, number>();
        for (const tx of expenses) {
          const w = st.dataset.wallets.find((x) => x.syncId === tx.walletSyncId);
          const p = toPrimaryCurrency(tx.amount, w?.exchangeRate ?? 1, st.settings.primaryCurrency);
          totalSpent = roundMoney(totalSpent + p, st.settings.primaryCurrency);
          for (const catSync of getEntityCatSyncIds(tx)) {
            byCat.set(
              catSync,
              roundMoney((byCat.get(catSync) ?? 0) + p, st.settings.primaryCurrency),
            );
          }
        }

        return budgets.map((b) => {
          const cat = b.categorySyncId
            ? st.dataset.categories.find((c) => c.syncId === b.categorySyncId)
            : undefined;
          const spentAmount = b.categorySyncId ? (byCat.get(b.categorySyncId) ?? 0) : totalSpent;
          const { percentage, alertLevel } = evaluateBudgetLevel(spentAmount, b.limitAmount);
          return {
            id: ensureNumericId(st, b.syncId),
            month: b.month,
            categoryId: cat ? ensureNumericId(st, cat.syncId) : null,
            limitAmount: b.limitAmount,
            categoryName: cat?.name ?? null,
            categoryColor: cat?.color ?? null,
            spentAmount,
            percentage,
            alertLevel,
          };
        });
      },
      upsert: async (input: UpsertBudgetInput): Promise<Budget> => {
        if (!isValidMonthStr(input.month)) {
          throw new Error('Month must be valid (mm/yyyy)');
        }
        const st = await getState();
        const cat = input.categoryId ? findById(st, st.dataset.categories, input.categoryId) : undefined;
        const catSync = cat?.syncId ?? null;
        const limitAmount = roundMoney(Number(input.limitAmount), st.settings.primaryCurrency);
        const nowIso = new Date().toISOString();

        const existing = st.dataset.budgets.find(
          (b) => b.deletedAt == null && b.month === input.month && b.categorySyncId === catSync,
        );
        if (existing) {
          existing.limitAmount = limitAmount;
          existing.updatedAt = nowIso;
          await persist(st);
          return {
            id: ensureNumericId(st, existing.syncId),
            month: existing.month,
            categoryId: input.categoryId,
            limitAmount,
          };
        }
        const created = {
          syncId: createUuid(),
          updatedAt: nowIso,
          deletedAt: null,
          month: input.month,
          categorySyncId: catSync,
          limitAmount,
        };
        st.dataset.budgets.push(created);
        await persist(st);
        return {
          id: ensureNumericId(st, created.syncId),
          month: created.month,
          categoryId: input.categoryId,
          limitAmount,
        };
      },
      remove: async (id) => {
        const st = await getState();
        const b = findById(st, st.dataset.budgets, id);
        if (!b) return;
        const nowIso = new Date().toISOString();
        b.deletedAt = nowIso;
        b.updatedAt = nowIso;
        await persist(st);
      },
    },
    recurring: {
      listRules: async (): Promise<RecurringRule[]> => {
        const st = await getState();
        return st.dataset.recurringRules
          .filter((r) => r.deletedAt == null)
          .map((r) => {
            const w = st.dataset.wallets.find((x) => x.syncId === r.walletSyncId);
            const dest = r.destinationWalletSyncId
              ? st.dataset.wallets.find((x) => x.syncId === r.destinationWalletSyncId)
              : undefined;
            const matchedCats = getEntityCatSyncIds(r)
              .map((s) => st.dataset.categories.find((x) => x.syncId === s))
              .filter((c): c is NonNullable<typeof c> => Boolean(c));
            const categoryIds = matchedCats.map((c) => ensureNumericId(st, c.syncId));
            return {
              id: ensureNumericId(st, r.syncId),
              type: r.type,
              amount: r.amount,
              walletId: w ? ensureNumericId(st, w.syncId) : 0,
              destinationWalletId: dest ? ensureNumericId(st, dest.syncId) : null,
              destinationAmount: r.destinationAmount,
              categoryId: categoryIds[0] ?? null,
              categoryIds,
              note: r.note,
              tags: r.tags,
              frequency: r.frequency,
              nextDueDate: r.nextDueDate,
              timeOfDay: r.timeOfDay,
              isActive: r.isActive,
              walletName: w?.name,
              destinationWalletName: dest?.name ?? null,
              categoryName:
                matchedCats.length > 0 ? matchedCats.map((c) => c.name).join(', ') : null,
              categories: matchedCats.map((c) => ({
                id: ensureNumericId(st, c.syncId),
                name: c.name,
                color: c.color,
                icon: c.icon,
              })),
            };
          });
      },
      createRule: async (input: CreateRecurringRuleInput) => {
        const st = await getState();
        const w = findById(st, st.dataset.wallets, input.walletId);
        if (!w) throw new Error('Wallet not found');
        const dest = input.destinationWalletId
          ? findById(st, st.dataset.wallets, input.destinationWalletId)
          : undefined;
        const catSyncs = resolveInputCatSyncs(st, input.type, input.categoryIds, input.categoryId);
        if (!isValidIsoDate(input.nextDueDate)) {
          throw new Error('Invalid next due date');
        }
        const timeOfDay = input.timeOfDay || '09:00';
        if (!isValidTimeStr(timeOfDay)) {
          throw new Error('Invalid recurring time');
        }
        const rule = {
          syncId: createUuid(),
          updatedAt: new Date().toISOString(),
          deletedAt: null,
          type: input.type,
          amount: input.amount,
          walletSyncId: w.syncId,
          destinationWalletSyncId: dest?.syncId ?? null,
          destinationAmount: input.destinationAmount ?? null,
          categorySyncId: catSyncs[0] ?? null,
          categorySyncIds: catSyncs,
          note: (input.note ?? '').trim(),
          tags: normalizeTags(input.tags),
          frequency: input.frequency,
          nextDueDate: input.nextDueDate,
          timeOfDay: input.timeOfDay || '09:00',
          isActive: true,
        };
        st.dataset.recurringRules.push(rule);
        await persist(st);
        const list = await createMobileApi().recurring.listRules();
        return list.find((x) => x.id === ensureNumericId(st, rule.syncId))!;
      },
      updateRule: async (input: UpdateRecurringRuleInput) => {
        const st = await getState();
        const rule = findById(st, st.dataset.recurringRules, input.id);
        if (!rule) throw new Error('Rule not found');
        const w = findById(st, st.dataset.wallets, input.walletId);
        if (!w) throw new Error('Wallet not found');
        const dest = input.destinationWalletId
          ? findById(st, st.dataset.wallets, input.destinationWalletId)
          : undefined;
        const catSyncs = resolveInputCatSyncs(st, input.type, input.categoryIds, input.categoryId);
        if (!isValidIsoDate(input.nextDueDate)) {
          throw new Error('Invalid next due date');
        }
        const timeOfDay = input.timeOfDay || '09:00';
        if (!isValidTimeStr(timeOfDay)) {
          throw new Error('Invalid recurring time');
        }
        rule.type = input.type;
        rule.amount = input.amount;
        rule.walletSyncId = w.syncId;
        rule.destinationWalletSyncId = input.type === 'transfer' ? (dest?.syncId ?? null) : null;
        rule.destinationAmount = input.destinationAmount ?? null;
        rule.categorySyncId = catSyncs[0] ?? null;
        rule.categorySyncIds = catSyncs;
        rule.note = (input.note ?? '').trim();
        rule.tags = normalizeTags(input.tags);
        rule.frequency = input.frequency;
        rule.nextDueDate = input.nextDueDate;
        rule.timeOfDay = input.timeOfDay || '09:00';
        rule.isActive = input.isActive;
        rule.updatedAt = new Date().toISOString();
        await persist(st);
        const rules = await (await getState()).dataset.recurringRules;
        const matched = rules.find((x) => x.syncId === rule.syncId)!;
        const resolvedOutIds = catSyncs.map((s) => ensureNumericId(st, s));
        return {
          id: ensureNumericId(st, matched.syncId),
          type: matched.type,
          amount: matched.amount,
          walletId: input.walletId,
          destinationWalletId: input.destinationWalletId ?? null,
          destinationAmount: matched.destinationAmount,
          categoryId: resolvedOutIds[0] ?? null,
          categoryIds: resolvedOutIds,
          note: matched.note,
          tags: matched.tags,
          frequency: matched.frequency,
          nextDueDate: matched.nextDueDate,
          timeOfDay: matched.timeOfDay,
          isActive: matched.isActive,
        };
      },
      removeRule: async (id) => {
        const st = await getState();
        const rule = findById(st, st.dataset.recurringRules, id);
        if (!rule) return;
        const nowIso = new Date().toISOString();
        rule.deletedAt = nowIso;
        rule.updatedAt = nowIso;
        for (const p of st.dataset.pendingRecurring) {
          if (p.ruleSyncId === rule.syncId) {
            p.deletedAt = nowIso;
            p.updatedAt = nowIso;
          }
        }
        await persist(st);
      },
      syncDue: async (): Promise<PendingRecurring[]> => {
        const st = await getState();
        const today = toLocalDateStr(new Date());
        const nowIso = new Date().toISOString();
        for (const r of st.dataset.recurringRules) {
          if (r.deletedAt != null || !r.isActive || r.nextDueDate > today) continue;
          const w = st.dataset.wallets.find((x) => x.syncId === r.walletSyncId);
          if (!w) continue;
          const dest = r.destinationWalletSyncId
            ? st.dataset.wallets.find((x) => x.syncId === r.destinationWalletSyncId)
            : undefined;
          const matchedCats = getEntityCatSyncIds(r)
            .map((s) => st.dataset.categories.find((x) => x.syncId === s))
            .filter((c): c is NonNullable<typeof c> => Boolean(c));
          const catIds = matchedCats.map((c) => ensureNumericId(st, c.syncId));
          const catSyncIds = matchedCats.map((c) => c.syncId);
          let cursor = r.nextDueDate;
          let guard = 0;
          while (cursor <= today && guard < 366) {
            const exists = st.dataset.pendingRecurring.some(
              (p) => p.ruleSyncId === r.syncId && p.dueDate === cursor,
            );
            if (!exists) {
              st.dataset.pendingRecurring.push({
                syncId: createUuid(),
                updatedAt: nowIso,
                deletedAt: null,
                ruleSyncId: r.syncId,
                dueDate: cursor,
                status: 'pending',
                snapshot: {
                  type: r.type,
                  amount: r.amount,
                  walletId: ensureNumericId(st, w.syncId),
                  walletSyncId: w.syncId,
                  walletName: w.name,
                  walletCurrency: w.currency,
                  destinationWalletId: dest ? ensureNumericId(st, dest.syncId) : null,
                  destinationWalletSyncId: dest?.syncId ?? null,
                  destinationWalletName: dest?.name ?? null,
                  destinationAmount: r.destinationAmount,
                  categoryId: catIds[0] ?? null,
                  categoryIds: catIds,
                  categorySyncId: catSyncIds[0] ?? null,
                  categorySyncIds: catSyncIds,
                  categoryName:
                    matchedCats.length > 0 ? matchedCats.map((c) => c.name).join(', ') : null,
                  categoryNames: matchedCats.map((c) => c.name),
                  note: r.note,
                  tags: r.tags,
                  frequency: r.frequency,
                  timeOfDay: r.timeOfDay,
                },
              });
            }
            cursor = advanceDueDate(cursor, r.frequency);
            guard++;
          }
          r.nextDueDate = cursor;
          r.updatedAt = nowIso;
        }
        await persist(st);
        return st.dataset.pendingRecurring
          .filter((p) => p.deletedAt == null && p.status === 'pending')
          .map((p) => ({
            id: ensureNumericId(st, p.syncId),
            ruleId: ensureNumericId(st, p.ruleSyncId),
            dueDate: p.dueDate,
            status: p.status,
            snapshot: p.snapshot,
          }));
      },
      listPending: async () => {
        const st = await getState();
        return st.dataset.pendingRecurring
          .filter((p) => p.deletedAt == null && p.status === 'pending')
          .map((p) => ({
            id: ensureNumericId(st, p.syncId),
            ruleId: ensureNumericId(st, p.ruleSyncId),
            dueDate: p.dueDate,
            status: p.status,
            snapshot: p.snapshot,
          }));
      },
      approvePending: async (id) => {
        const st = await getState();
        const pending = findById(st, st.dataset.pendingRecurring, id);
        if (!pending || pending.status !== 'pending') throw new Error('Pending not found');
        const nowIso = new Date().toISOString();
        const w =
          (pending.snapshot.walletSyncId &&
            st.dataset.wallets.find((x) => x.syncId === pending.snapshot.walletSyncId)) ||
          findById(st, st.dataset.wallets, pending.snapshot.walletId);
        if (!w) throw new Error('Wallet not found');
        const dest = pending.snapshot.destinationWalletSyncId
          ? st.dataset.wallets.find((x) => x.syncId === pending.snapshot.destinationWalletSyncId)
          : undefined;
        const catSyncIds =
          pending.snapshot.categorySyncIds && pending.snapshot.categorySyncIds.length > 0
            ? pending.snapshot.categorySyncIds.filter((s) =>
                st.dataset.categories.some((x) => x.syncId === s),
              )
            : pending.snapshot.categorySyncId
              ? [pending.snapshot.categorySyncId]
              : [];

        const tx = {
          syncId: createUuid(),
          updatedAt: nowIso,
          deletedAt: null,
          type: pending.snapshot.type,
          amount: pending.snapshot.amount,
          walletSyncId: w.syncId,
          destinationWalletSyncId: dest?.syncId ?? null,
          destinationAmount: pending.snapshot.destinationAmount,
          categorySyncId: catSyncIds[0] ?? null,
          categorySyncIds: catSyncIds,
          occurredAt: `${pending.dueDate}T${pending.snapshot.timeOfDay || '09:00'}`,
          note: pending.snapshot.note,
          tags: pending.snapshot.tags,
          recurringSyncId: pending.ruleSyncId,
          createdAt: nowIso,
        };
        st.dataset.transactions.push(tx);
        pending.status = 'approved';
        pending.updatedAt = nowIso;
        await persist(st);
        return toTxDto(st, tx);
      },
      skipPending: async (id) => {
        const st = await getState();
        const pending = findById(st, st.dataset.pendingRecurring, id);
        if (!pending) return;
        pending.status = 'skipped';
        pending.updatedAt = new Date().toISOString();
        await persist(st);
      },
    },
    dashboard: {
      getSummary: async (query: DashboardQuery): Promise<DashboardSummary> => {
        const now = new Date();
        const st = await getState();
        const { dateFrom, dateTo } = getPeriodBounds(
          query.preset,
          now,
          query.dateFrom,
          query.dateTo,
        );
        const prevBounds = getPreviousPeriodBounds(query.preset, dateFrom, dateTo);
        const chartKind = query.chartKind ?? 'expense';
        const overallBudgetMonth = getBudgetTargetMonth(query.preset, dateFrom, dateTo, now);
        const overallBudget = st.dataset.budgets.find(
          (b) => b.deletedAt == null && b.month === overallBudgetMonth && b.categorySyncId == null,
        );

        const activeWallets = st.dataset.wallets
          .filter((w) => w.deletedAt == null && !w.isArchived)
          .map((w) => toWalletDto(st, w));

        const periodTxs = queryTransactions(st, {
          dateFrom,
          dateTo,
          sortBy: 'occurredAt',
          sortDir: 'asc',
        });
        const prevPeriodTxs = queryTransactions(st, {
          dateFrom: prevBounds.dateFrom,
          dateTo: prevBounds.dateTo,
          sortBy: 'occurredAt',
          sortDir: 'asc',
        });
        const recentTransactions = queryTransactions(st, {
          sortBy: 'occurredAt',
          sortDir: 'desc',
          limit: 8,
        });

        return computeDashboardSummary({
          preset: query.preset,
          dateFrom,
          dateTo,
          chartKind,
          primaryCurrency: st.settings.primaryCurrency,
          wallets: activeWallets,
          periodTxs,
          prevPeriodTxs,
          overallBudgetPrimary: overallBudget ? overallBudget.limitAmount : null,
          overallBudgetMonth,
          recentTransactions,
          referenceDate: now,
        });
      },
    },
    importExport: {
      exportTransactions: async (format, filter) => {
        const st = await getState();
        const txs = queryTransactions(st, filter);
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
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Transactions');
        if (format === 'csv') {
          const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
          triggerBrowserDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'monke-transactions.csv');
        } else {
          const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
          triggerBrowserDownload(
            new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
            'monke-transactions.xlsx',
          );
        }
        return { canceled: false, count: txs.length };
      },
      downloadTemplate: async (format) => {
        const ws = XLSX.utils.json_to_sheet([
          {
            occurred_at: '01/12/2026 12:30',
            type: 'expense',
            amount: 55000,
            wallet: 'Tiền mặt',
            destination_wallet: '',
            destination_amount: '',
            category: 'Ăn uống',
            note: 'Cơm trưa',
            tags: 'an-trua',
          },
        ]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template');
        if (format === 'csv') {
          triggerBrowserDownload(
            new Blob(['\uFEFF' + XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv;charset=utf-8' }),
            'monke-import-template.csv',
          );
        } else {
          const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
          triggerBrowserDownload(
            new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
            'monke-import-template.xlsx',
          );
        }
        return { canceled: false };
      },
      pickAndParseSpreadsheet: async (): Promise<{ canceled: boolean; fileName?: string; data?: ParsedSpreadsheet }> => {
        const file = await pickBrowserFile('.csv,.xlsx,.xls');
        if (!file) return { canceled: true };
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', raw: false });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '' });
        const headers = (matrix[0] ?? []).map((h) => String(h ?? '').trim()).filter(Boolean);
        const rows: Record<string, string>[] = [];
        for (let i = 1; i < matrix.length; i++) {
          const r = matrix[i];
          if (!r || r.every((c) => !String(c ?? '').trim())) continue;
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            obj[h] = String(r[idx] ?? '').trim();
          });
          rows.push(obj);
        }
        return { canceled: false, fileName: file.name, data: { headers, rows } };
      },
      previewImport: async (rows, mapping) => previewImportRows(await getState(), rows, mapping),
      commitImport: async (rows, mapping): Promise<ImportCommitResult> => {
        const st = await getState();
        const preview = previewImportRows(st, rows, mapping);
        let importedCount = 0;
        let skippedCount = 0;
        const nowIso = new Date().toISOString();
        for (const item of preview) {
          if (!item.valid || !item.parsed) {
            skippedCount++;
            continue;
          }
          const p = item.parsed;
          const w = st.dataset.wallets.find((x) => x.deletedAt == null && x.name === p.walletName)!;
          const dest = p.destinationWalletName
            ? st.dataset.wallets.find((x) => x.deletedAt == null && x.name === p.destinationWalletName)
            : undefined;
          const reqNames =
            p.categoryNames && p.categoryNames.length > 0
              ? p.categoryNames
              : p.categoryName
                ? p.categoryName.split(',').map((s) => s.trim()).filter(Boolean)
                : [];
          const catSyncIds = reqNames
            .map(
              (name) =>
                st.dataset.categories.find(
                  (x) =>
                    x.deletedAt == null &&
                    x.kind === p.type &&
                    x.name.trim().toLowerCase() === name.toLowerCase(),
                )?.syncId,
            )
            .filter((s): s is string => Boolean(s));
          st.dataset.transactions.push({
            syncId: createUuid(),
            updatedAt: nowIso,
            deletedAt: null,
            type: p.type,
            amount: p.amount,
            walletSyncId: w.syncId,
            destinationWalletSyncId: dest?.syncId ?? null,
            destinationAmount: p.destinationAmount,
            categorySyncId: catSyncIds[0] ?? null,
            categorySyncIds: catSyncIds,
            occurredAt: p.occurredAt,
            note: p.note,
            tags: p.tags,
            recurringSyncId: null,
            createdAt: nowIso,
          });
          importedCount++;
        }
        await persist(st);
        return { importedCount, skippedCount };
      },
    },
    backup: {
      exportJson: async () => {
        const st = await getState();
        const payload = JSON.stringify({ mobileBackup: true, state: st.dataset, settings: st.settings }, null, 2);
        triggerBrowserDownload(
          new Blob([payload], { type: 'application/json' }),
          `monke-money-backup-${new Date().toISOString().slice(0, 10)}.json`,
        );
        return { canceled: false };
      },
      importJson: async () => {
        const file = await pickBrowserFile('.json');
        if (!file) return { canceled: true };
        try {
          const parsed = JSON.parse(await file.text()) as { state?: SyncDataset };
          if (!parsed.state || !Array.isArray(parsed.state.wallets)) {
            return { canceled: false, restored: false, error: 'Invalid backup' };
          }
          const st = await getState();
          st.dataset = parsed.state;
          st.dataset.wallets = recomputeWalletBalances(st.dataset.wallets, st.dataset.transactions);
          await persist(st);
          return { canceled: false, restored: true };
        } catch (err) {
          return {
            canceled: false,
            restored: false,
            error: err instanceof Error ? err.message : 'Invalid backup',
          };
        }
      },
      exportDb: async () => {
        // On Android/browser, export JSON snapshot since SQLite file lives on Desktop
        const st = await getState();
        triggerBrowserDownload(
          new Blob([JSON.stringify(st.dataset, null, 2)], { type: 'application/json' }),
          `monke-money-data-${new Date().toISOString().slice(0, 10)}.json`,
        );
        return { canceled: false };
      },
    },
    updater: {
      getState: async (): Promise<UpdaterState> => androidUpdater.getState(),
      checkForUpdates: async (silent = false) => androidUpdater.checkForUpdates(silent),
      downloadUpdate: async () => androidUpdater.downloadUpdate(),
      installUpdate: async () => androidUpdater.installUpdate(),
      onStateChange: (cb) => androidUpdater.onStateChange(cb),
    },
    sync: {
      getServerStatus: async (): Promise<LanServerStatus> => ({
        running: false,
        urls: [],
        port: null,
        token: null,
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      }),
      startServer: async () => {
        throw new Error('LAN server runs on Desktop');
      },
      stopServer: async () => {
        throw new Error('LAN server runs on Desktop');
      },
      setServerMode: async () => {
        throw new Error('LAN server runs on Desktop');
      },
      deduplicateLocal: async () => {
        const st = await getState();
        const { dataset, removed } = deduplicateSyncDataset(st.dataset);
        st.dataset = dataset;
        await persist(st);
        syncListeners.forEach((cb) => cb());
        return removed;
      },
      getSyncConfig: async (): Promise<SyncConfig> => (await getState()).syncConfig,
      saveSyncConfig: async (patch) => {
        const st = await getState();
        st.syncConfig = { ...st.syncConfig, ...patch };
        await persist(st);
        return st.syncConfig;
      },
      syncWithPeer: async (
        url: string,
        token: string,
        options?: { overwriteLocalFromPeer?: boolean },
      ): Promise<SyncRunResult> => {
        if (syncInFlight) {
          return syncInFlight;
        }
        const task = (async (): Promise<SyncRunResult> => {
          const st = await getState();
          const cleanUrl = url.trim().replace(/\/+$/, '');
          const cleanToken = token.trim().toUpperCase();

          // On first-ever pairing with an untouched phone (0 transactions & 0 pending receipts)
          // OR explicit overwrite request, send empty dataset so phone cleanly adopts Desktop's clean state
          const isFirstUnusedPair =
            st.syncConfig.lastSyncedAt == null &&
            st.dataset.transactions.filter((t) => t.deletedAt == null).length === 0 &&
            (st.dataset.pendingReceipts ?? []).filter((r) => r.deletedAt == null).length === 0;
          const adoptPeerDirectly = Boolean(options?.overwriteLocalFromPeer) || isFirstUnusedPair;

          const outgoing: SyncDataset = adoptPeerDirectly
            ? {
                wallets: [],
                categories: [],
                transactions: [],
                budgets: [],
                recurringRules: [],
                pendingRecurring: [],
                pendingReceipts: [],
              }
            : st.dataset;

          const resp = await fetch(`${cleanUrl}/api/sync/exchange`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Sync-Token': cleanToken,
            },
            body: JSON.stringify({ dataset: outgoing }),
          });

          if (!resp.ok) {
            throw new Error(resp.status === 401 ? 'INVALID_TOKEN' : `HTTP_${resp.status}`);
          }

          const json = (await resp.json()) as {
            ok: boolean;
            syncedAt: string;
            appliedCount: number;
            dataset: SyncDataset;
            error?: string;
          };

          if (!json.ok || !json.dataset) {
            throw new Error(json.error || 'SYNC_FAILED');
          }

          if (adoptPeerDirectly) {
            const { dataset: cleanIncoming } = deduplicateSyncDataset(json.dataset);
            st.dataset = cleanIncoming;
            if (json.dataset.settings) {
              st.settings = {
                ...st.settings,
                ...json.dataset.settings,
              };
            }
          } else {
            const { merged } = mergeSyncDatasets(st.dataset, json.dataset);
            st.dataset = merged;
          }

          st.syncConfig = {
            pairedUrl: cleanUrl,
            token: cleanToken,
            lastSyncedAt: json.syncedAt,
          };
          await persist(st);
          syncListeners.forEach((cb) => cb());

          return {
            ok: true,
            syncedAt: json.syncedAt,
            pushed: json.appliedCount ?? 0,
            pulled: st.dataset.transactions.filter((t) => t.deletedAt == null).length,
          };
        })();

        syncInFlight = task;
        try {
          return await task;
        } finally {
          syncInFlight = null;
        }
      },
      onRemoteSync: (cb) => {
        syncListeners.add(cb);
        return () => syncListeners.delete(cb);
      },
    },
  };
}

