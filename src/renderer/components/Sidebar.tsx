import {
  ArrowLeftRight,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Moon,
  PieChart,
  Plus,
  ReceiptText,
  Settings,
  Smartphone,
  Sun,
  Tags,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useApp, type NavPage } from '../context/AppContext';
import { MonkeBrandIcon } from './MonkeBrand';

export function Sidebar() {
  const {
    dict,
    activePage,
    setActivePage,
    pendingRecurring,
    pendingReceipts,
    openNewTxModal,
    settings,
    updateAppSettings,
  } = useApp();

  const items: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: dict.nav.dashboard, icon: LayoutDashboard },
    { id: 'transactions', label: dict.nav.transactions, icon: ArrowLeftRight },
    { id: 'wallets', label: dict.nav.wallets, icon: WalletIcon },
    { id: 'categories', label: dict.nav.categories, icon: Tags },
    { id: 'budgets', label: dict.nav.budgets, icon: PieChart },
    {
      id: 'recurring',
      label: dict.nav.recurring,
      icon: Clock,
      badge: pendingRecurring.length > 0 ? pendingRecurring.length : undefined,
    },
    {
      id: 'receipts',
      label: dict.nav.receipts,
      icon: ReceiptText,
      badge: pendingReceipts.length > 0 ? pendingReceipts.length : undefined,
    },
    { id: 'importExport', label: dict.nav.importExport, icon: FileSpreadsheet },
    { id: 'phoneSync', label: dict.nav.phoneSync, icon: Smartphone },
    { id: 'settings', label: dict.nav.settings, icon: Settings },
  ];

  return (
    <>
      <aside className="hidden md:flex w-64 shrink-0 border-r border-[#EAE2D7] dark:border-[#2A231F] bg-[#F5F0E8]/90 dark:bg-[#191512] backdrop-blur-sm flex-col justify-between p-4 select-none">
      <div className="space-y-5">
        {/* Monkey Brand Header */}
        <div className="flex items-center gap-3 px-1.5 py-1">
          <MonkeBrandIcon size={40} />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate">
              {dict.appName}
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
              {settings.primaryCurrency} • Offline
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={openNewTxModal}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] active:scale-[0.98] text-white font-semibold py-2.5 px-3 text-sm shadow-sm shadow-[#C85A32]/20 transition-all duration-150 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{dict.common.addQuick}</span>
          <span className="ml-auto text-[10px] font-mono opacity-90 bg-[#9F3F1D]/80 px-1.5 py-0.5 rounded-md">
            Ctrl+N
          </span>
        </button>

        <nav className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#EAE0D2] text-[#9E3E1B] dark:bg-[#2B221D] dark:text-[#F0926E] shadow-2xs ring-1 ring-[#C85A32]/25'
                    : 'text-stone-600 hover:bg-[#ECE4D8]/80 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-[#231D19] dark:hover:text-stone-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? 'text-[#C85A32] dark:text-[#F0926E]' : ''
                  }`}
                />
                <span className="truncate">{item.label}</span>
                {item.badge != null && (
                  <span className="ml-auto inline-flex items-center justify-center rounded-full bg-amber-500 text-white text-[11px] font-bold min-w-[20px] h-5 px-1.5 shadow-xs">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-[#EAE2D7] dark:border-[#2A231F]">
        <button
          type="button"
          onClick={() =>
            void updateAppSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
          }
          className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-stone-600 hover:bg-[#ECE4D8] dark:text-stone-300 dark:hover:bg-[#231D19] transition-colors cursor-pointer"
        >
          <span>{settings.theme === 'dark' ? dict.settings.themeDark : dict.settings.themeLight}</span>
          {settings.theme === 'dark' ? (
            <Moon className="h-4 w-4 text-amber-400" />
          ) : (
            <Sun className="h-4 w-4 text-amber-500" />
          )}
        </button>
      </div>
    </aside>

    {/* Mobile Bottom Navigation */}
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#EAE2D7] dark:border-[#2A231F] bg-[#F5F0E8]/95 dark:bg-[#191512]/95 backdrop-blur-md px-2 py-1.5 flex items-center gap-1 overflow-x-auto select-none">
      <button
        type="button"
        onClick={openNewTxModal}
        aria-label={dict.common.addQuick}
        className="shrink-0 flex items-center justify-center rounded-xl bg-[#C85A32] text-white h-10 w-10 shadow-sm shadow-[#C85A32]/25 cursor-pointer"
      >
        <Plus className="h-5 w-5" />
      </button>
      {items.map((item) => {
        const Icon = item.icon;
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActivePage(item.id)}
            aria-label={item.label}
            className={`relative shrink-0 flex flex-col items-center justify-center rounded-xl px-2.5 py-1.5 min-w-[60px] text-[10px] font-medium transition-colors cursor-pointer ${
              active
                ? 'bg-[#EAE0D2] text-[#9E3E1B] dark:bg-[#2B221D] dark:text-[#F0926E]'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            <Icon className="h-4 w-4 mb-0.5" />
            <span className="truncate max-w-[64px]">{item.label}</span>
            {item.badge != null && (
              <span className="absolute top-1 right-1 inline-flex items-center justify-center rounded-full bg-amber-500 text-white text-[9px] font-bold min-w-[15px] h-[15px] px-1">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
    </>
  );
}
