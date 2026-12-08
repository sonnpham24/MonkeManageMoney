import { recomputeWalletBalances } from '../shared/syncEngine';
import { toLocalDateTimeStr } from '../shared/dateUtils';
import {
  DEFAULT_CASH_WALLET_SYNC_ID,
  DEFAULT_SEED_CATEGORIES,
} from '../shared/seedDefaults';
import type {
  AppSettings,
  SyncCategoryRecord,
  SyncConfig,
  SyncDataset,
  SyncWalletRecord,
} from '../shared/types';

export interface MobilePinStore {
  pinHash?: string;
  pinSalt?: string;
  recoveryHash?: string;
  recoverySalt?: string;
}

export interface MobileStoreState {
  settings: AppSettings;
  pinStore: MobilePinStore;
  syncConfig: SyncConfig;
  dataset: SyncDataset;
  idMap: Record<string, number>;
  nextId: number;
}

const DB_NAME = 'monke_manage_money_db';
const STORE_NAME = 'state_store';
const STATE_KEY = 'canonical_state';
const LS_FALLBACK_KEY = 'monke_manage_money_fallback_state';

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createInitialMobileState(): MobileStoreState {
  const nowIso = new Date().toISOString();
  const idMap: Record<string, number> = {};
  let nextId = 1;

  const categories: SyncCategoryRecord[] = DEFAULT_SEED_CATEGORIES.map((c) => {
    idMap[c.syncId] = nextId++;
    return {
      syncId: c.syncId,
      updatedAt: nowIso,
      deletedAt: null,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      isDefault: true,
      isArchived: false,
    };
  });

  const walletSyncId = DEFAULT_CASH_WALLET_SYNC_ID;
  idMap[walletSyncId] = nextId++;
  const wallets: SyncWalletRecord[] = [
    {
      syncId: walletSyncId,
      updatedAt: nowIso,
      deletedAt: null,
      name: 'Tiền mặt',
      type: 'cash',
      currency: 'VND',
      exchangeRate: 1,
      initialBalance: 0,
      currentBalance: 0,
      isArchived: false,
      createdAt: toLocalDateTimeStr(new Date()),
    },
  ];

  return {
    settings: {
      language: 'vi',
      primaryCurrency: 'VND',
      theme: 'light',
      pinEnabled: false,
      defaultReceiptWalletId: null,
    },
    pinStore: {},
    syncConfig: {
      pairedUrl: null,
      token: null,
      lastSyncedAt: null,
    },
    dataset: {
      wallets,
      categories,
      transactions: [],
      budgets: [],
      recurringRules: [],
      pendingRecurring: [],
      pendingReceipts: [],
      settings: {
        language: 'vi',
        primaryCurrency: 'VND',
        theme: 'light',
      },
    },
    idMap,
    nextId,
  };
}

export function ensureNumericId(state: MobileStoreState, syncId: string): number {
  if (state.idMap[syncId] != null) return state.idMap[syncId];
  const assigned = state.nextId++;
  state.idMap[syncId] = assigned;
  return assigned;
}

export function syncIdsAfterMerge(state: MobileStoreState): void {
  state.dataset.pendingReceipts = state.dataset.pendingReceipts ?? [];
  const all = [
    ...state.dataset.categories,
    ...state.dataset.wallets,
    ...state.dataset.transactions,
    ...state.dataset.budgets,
    ...state.dataset.recurringRules,
    ...state.dataset.pendingRecurring,
    ...state.dataset.pendingReceipts,
  ];
  for (const item of all) {
    ensureNumericId(state, item.syncId);
  }
  state.dataset.wallets = recomputeWalletBalances(
    state.dataset.wallets,
    state.dataset.transactions,
  );
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadMobileState(): Promise<MobileStoreState> {
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openIdb();
      const loaded = await new Promise<MobileStoreState | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result as MobileStoreState | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (loaded) {
        syncIdsAfterMerge(loaded);
        return loaded;
      }
    } catch {
      // fall through to localStorage/initial
    }
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MobileStoreState;
      syncIdsAfterMerge(parsed);
      return parsed;
    }
  } catch {
    // ignore
  }

  const initial = createInitialMobileState();
  await saveMobileState(initial);
  return initial;
}

export async function saveMobileState(state: MobileStoreState): Promise<void> {
  syncIdsAfterMerge(state);
  if (typeof indexedDB !== 'undefined') {
    try {
      const db = await openIdb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(state, STATE_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      db.close();
      return;
    } catch {
      // fallback
    }
  }
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export { createUuid };

