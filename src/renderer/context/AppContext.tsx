import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DICTIONARIES, type I18nDict } from '../../shared/i18n';
import {
  drainNativeSharedReceipts,
  subscribeNativeSharedReceipts,
} from '../../mobile/receiptShareBridge';
import { isNativeAndroidUpdaterAvailable } from '../../mobile/appUpdaterBridge';
import type {
  AppSettings,
  Category,
  PendingReceipt,
  PendingRecurring,
  TransactionWithDetails,
  UpdaterState,
  Wallet,
} from '../../shared/types';

export type NavPage =
  | 'dashboard'
  | 'transactions'
  | 'wallets'
  | 'categories'
  | 'budgets'
  | 'recurring'
  | 'receipts'
  | 'importExport'
  | 'phoneSync'
  | 'settings';

interface ToastMessage {
  id: number;
  text: string;
  kind: 'success' | 'error' | 'info';
}

interface AppContextValue {
  settings: AppSettings;
  dict: I18nDict;
  wallets: Wallet[];
  categories: Category[];
  allTags: string[];
  pendingRecurring: PendingRecurring[];
  pendingReceipts: PendingReceipt[];
  isLocked: boolean;
  isLoading: boolean;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  txModalState: {
    open: boolean;
    editing: TransactionWithDetails | null;
    duplicateMode?: boolean;
    receiptDraft?: PendingReceipt | null;
  };
  openNewTxModal: () => void;
  openEditTxModal: (tx: TransactionWithDetails) => void;
  openDuplicateTxModal: (tx: TransactionWithDetails) => void;
  openApproveReceiptModal: (receipt: PendingReceipt) => void;
  closeTxModal: () => void;
  refreshAll: () => Promise<void>;
  updateAppSettings: (
    patch: Partial<
      Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme' | 'defaultReceiptWalletId'>
    >,
  ) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithRecovery: (code: string, newPin: string) => Promise<boolean>;
  factoryResetApp: () => Promise<void>;
  notify: (text: string, kind?: 'success' | 'error' | 'info') => void;
  dataVersion: number;
  bumpDataVersion: () => void;
  updaterState: UpdaterState;
  updateModalDismissed: boolean;
  dismissUpdateModal: () => void;
  reopenUpdateModal: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  primaryCurrency: 'VND',
  theme: 'light',
  pinEnabled: false,
};

const DEFAULT_UPDATER_STATE: UpdaterState = {
  status: 'idle',
  currentVersion: '1.0.0',
  availableVersion: null,
  releaseNotes: null,
  downloadPercent: 0,
  errorMessage: null,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [pendingRecurring, setPendingRecurring] = useState<PendingRecurring[]>([]);
  const [pendingReceipts, setPendingReceipts] = useState<PendingReceipt[]>([]);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [dataVersion, setDataVersion] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [updaterState, setUpdaterState] = useState<UpdaterState>(DEFAULT_UPDATER_STATE);
  const [updateModalDismissed, setUpdateModalDismissed] = useState<boolean>(false);
  const [txModalState, setTxModalState] = useState<{
    open: boolean;
    editing: TransactionWithDetails | null;
    duplicateMode?: boolean;
    receiptDraft?: PendingReceipt | null;
  }>({ open: false, editing: null });

  const notify = useCallback((text: string, kind: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, text, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const loadUnlockedData = useCallback(async () => {
    const [w, c, tags, pending, receipts] = await Promise.all([
      window.api.wallets.list(true),
      window.api.categories.list(true),
      window.api.transactions.listTags(),
      window.api.recurring.syncDue(),
      window.api.receipts?.listPending ? window.api.receipts.listPending() : Promise.resolve([]),
    ]);
    setWallets(w);
    setCategories(c);
    setAllTags(tags);
    setPendingRecurring(pending);
    setPendingReceipts(receipts);
    setDataVersion((v) => v + 1);
  }, []);

  const refreshAll = useCallback(async () => {
    const [s, locked] = await Promise.all([
      window.api.settings.get(),
      window.api.pin.isLocked(),
    ]);
    setSettings(s);
    setIsLocked(locked);
    if (!locked) {
      await loadUnlockedData();
    }
  }, [loadUnlockedData]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshAll();
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshAll]);

  useEffect(() => {
    if (!window.api?.updater) return;
    let mounted = true;
    void window.api.updater.getState().then((st) => {
      if (mounted && st) setUpdaterState(st);
    });
    const unsub = window.api.updater.onStateChange((st) => {
      setUpdaterState(st);
      if (st.status === 'available' || st.status === 'downloaded') {
        setUpdateModalDismissed(false);
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (isLoading || isLocked || !isNativeAndroidUpdaterAvailable()) return;
    void window.api?.updater?.checkForUpdates?.(true);
  }, [isLoading, isLocked]);

  useEffect(() => {
    const unsub = window.api?.sync?.onRemoteSync?.(() => {
      void loadUnlockedData();
    });
    return () => {
      unsub?.();
    };
  }, [loadUnlockedData]);

  useEffect(() => {
    if (isLoading || isLocked || !window.api?.receipts?.createFromOcr) return;
    let active = true;
    let unsub: (() => void) | undefined;

    const ingestNativeItem = async (items: Array<{ rawText: string; source: 'android_share' }>) => {
      if (!active || items.length === 0) return;
      let added = 0;
      for (const item of items) {
        if (!item.rawText.trim()) continue;
        const res = await window.api.receipts.createFromOcr({
          rawText: item.rawText,
          source: item.source,
        });
        if (!res.deduplicated) added++;
      }
      if (active) {
        await loadUnlockedData();
        if (added > 0) {
          const dict = DICTIONARIES[settings.language];
          notify(dict.receipts.addedCount.replace('{count}', String(added)));
          setActivePage('receipts');
        }
      }
    };

    void drainNativeSharedReceipts().then((items) => ingestNativeItem(items));
    void subscribeNativeSharedReceipts((item) => {
      void ingestNativeItem([item]);
    }).then((fn) => {
      if (active) {
        unsub = fn;
      } else {
        fn();
      }
    });

    return () => {
      active = false;
      unsub?.();
    };
  }, [isLoading, isLocked, loadUnlockedData, notify, settings.language]);

  const updateAppSettings = useCallback(
    async (
      patch: Partial<
        Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme' | 'defaultReceiptWalletId'>
      >,
    ) => {
      const next = await window.api.settings.update(patch);
      setSettings(next);
      setDataVersion((v) => v + 1);
    },
    [],
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      const ok = await window.api.pin.verify(pin);
      if (ok) {
        setIsLocked(false);
        await loadUnlockedData();
      }
      return ok;
    },
    [loadUnlockedData],
  );

  const unlockWithRecovery = useCallback(
    async (code: string, newPin: string) => {
      const ok = await window.api.pin.resetWithRecovery(code, newPin);
      if (ok) {
        setIsLocked(false);
        await refreshAll();
      }
      return ok;
    },
    [refreshAll],
  );

  const factoryResetApp = useCallback(async () => {
    await window.api.pin.factoryReset();
    setIsLocked(false);
    await refreshAll();
  }, [refreshAll]);

  const bumpDataVersion = useCallback(() => {
    void loadUnlockedData();
  }, [loadUnlockedData]);

  const openNewTxModal = useCallback(
    () => setTxModalState({ open: true, editing: null }),
    [],
  );
  const openEditTxModal = useCallback(
    (tx: TransactionWithDetails) =>
      setTxModalState({ open: true, editing: tx, duplicateMode: false }),
    [],
  );
  const openDuplicateTxModal = useCallback(
    (tx: TransactionWithDetails) =>
      setTxModalState({ open: true, editing: tx, duplicateMode: true }),
    [],
  );
  const openApproveReceiptModal = useCallback(
    (receipt: PendingReceipt) =>
      setTxModalState({ open: true, editing: null, duplicateMode: false, receiptDraft: receipt }),
    [],
  );
  const closeTxModal = useCallback(
    () => setTxModalState({ open: false, editing: null, receiptDraft: null }),
    [],
  );

  const value: AppContextValue = {
    settings,
    dict: DICTIONARIES[settings.language],
    wallets,
    categories,
    allTags,
    pendingRecurring,
    pendingReceipts,
    isLocked,
    isLoading,
    activePage,
    setActivePage,
    txModalState,
    openNewTxModal,
    openEditTxModal,
    openDuplicateTxModal,
    openApproveReceiptModal,
    closeTxModal,
    refreshAll,
    updateAppSettings,
    unlockWithPin,
    unlockWithRecovery,
    factoryResetApp,
    notify,
    dataVersion,
    bumpDataVersion,
    updaterState,
    updateModalDismissed,
    dismissUpdateModal: () => setUpdateModalDismissed(true),
    reopenUpdateModal: () => setUpdateModalDismissed(false),
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg px-4 py-2.5 text-sm font-medium shadow-lg border transition-all ${
                t.kind === 'error'
                  ? 'bg-rose-600 text-white border-rose-700'
                  : t.kind === 'info'
                    ? 'bg-[#26201C] text-stone-100 border-[#3B312B]'
                    : 'bg-[#C85A32] text-white border-[#A84724]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
