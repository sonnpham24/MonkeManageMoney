import { useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { PinLockScreen } from './components/PinLockScreen';
import { TransactionModal } from './components/TransactionModal';
import { UpdateModal } from './components/UpdateModal';
import { MonkeLogoMark } from './components/MonkeBrand';
import { DashboardPage } from './pages/DashboardPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { WalletsPage } from './pages/WalletsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { BudgetsPage } from './pages/BudgetsPage';
import { RecurringPage } from './pages/RecurringPage';
import { ReceiptQueuePage } from './pages/ReceiptQueuePage';
import { ImportExportPage } from './pages/ImportExportPage';
import { PhoneSyncPage } from './pages/PhoneSyncPage';
import { SettingsPage } from './pages/SettingsPage';

function AppShell() {
  const {
    dict,
    isLoading,
    isLocked,
    activePage,
    setActivePage,
    openNewTxModal,
    closeTxModal,
    txModalState,
  } = useApp();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openNewTxModal();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setActivePage('transactions');
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === 'Escape' && txModalState.open) {
        closeTxModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, openNewTxModal, closeTxModal, setActivePage, txModalState.open]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#FBF9F5] dark:bg-[#14110F] text-stone-500">
        <MonkeLogoMark size={52} className="animate-pulse" />
        <span className="text-sm font-medium">{dict.common.loading}</span>
      </div>
    );
  }

  if (isLocked) {
    return <PinLockScreen />;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-[#FBF9F5] dark:bg-[#14110F] text-stone-900 dark:text-stone-100 transition-colors duration-200">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 pb-24 md:pb-8">
        <div key={activePage} className="monke-page-enter max-w-6xl mx-auto">
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'transactions' && (
            <TransactionsPage searchInputRef={searchInputRef} />
          )}
          {activePage === 'wallets' && <WalletsPage />}
          {activePage === 'categories' && <CategoriesPage />}
          {activePage === 'budgets' && <BudgetsPage />}
          {activePage === 'recurring' && <RecurringPage />}
          {activePage === 'receipts' && <ReceiptQueuePage />}
          {activePage === 'importExport' && <ImportExportPage />}
          {activePage === 'phoneSync' && <PhoneSyncPage />}
          {activePage === 'settings' && <SettingsPage />}
        </div>
      </main>
      <TransactionModal />
      <UpdateModal />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
