import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DICTIONARIES, type I18nDict } from '../../shared/i18n';
import type {
  AppSettings,
  Category,
  PendingRecurring,
  TransactionWithDetails,
  Wallet,
} from '../../shared/types';

export type NavPage =
  | 'dashboard'
  | 'transactions'
  | 'wallets'
  | 'categories'
  | 'budgets'
  | 'recurring'
  | 'importExport'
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
  isLocked: boolean;
  isLoading: boolean;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  txModalState: { open: boolean; editing: TransactionWithDetails | null; duplicateMode?: boolean };
  openNewTxModal: () => void;
  openEditTxModal: (tx: TransactionWithDetails) => void;
  openDuplicateTxModal: (tx: TransactionWithDetails) => void;
  closeTxModal: () => void;
  refreshAll: () => Promise<void>;
  updateAppSettings: (
    patch: Partial<Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme'>>,
  ) => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithRecovery: (code: string, newPin: string) => Promise<boolean>;
  factoryResetApp: () => Promise<void>;
  notify: (text: string, kind?: 'success' | 'error' | 'info') => void;
  dataVersion: number;
  bumpDataVersion: () => void;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'vi',
  primaryCurrency: 'VND',
  theme: 'light',
  pinEnabled: false,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [pendingRecurring, setPendingRecurring] = useState<PendingRecurring[]>([]);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [dataVersion, setDataVersion] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [txModalState, setTxModalState] = useState<{
    open: boolean;
    editing: TransactionWithDetails | null;
    duplicateMode?: boolean;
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
    const [w, c, tags, pending] = await Promise.all([
      window.api.wallets.list(true),
      window.api.categories.list(true),
      window.api.transactions.listTags(),
      window.api.recurring.syncDue(),
    ]);
    setWallets(w);
    setCategories(c);
    setAllTags(tags);
    setPendingRecurring(pending);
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

  const updateAppSettings = useCallback(
    async (patch: Partial<Pick<AppSettings, 'language' | 'primaryCurrency' | 'theme'>>) => {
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
  const closeTxModal = useCallback(
    () => setTxModalState({ open: false, editing: null }),
    [],
  );

  const value: AppContextValue = {
    settings,
    dict: DICTIONARIES[settings.language],
    wallets,
    categories,
    allTags,
    pendingRecurring,
    isLocked,
    isLoading,
    activePage,
    setActivePage,
    txModalState,
    openNewTxModal,
    openEditTxModal,
    openDuplicateTxModal,
    closeTxModal,
    refreshAll,
    updateAppSettings,
    unlockWithPin,
    unlockWithRecovery,
    factoryResetApp,
    notify,
    dataVersion,
    bumpDataVersion,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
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
