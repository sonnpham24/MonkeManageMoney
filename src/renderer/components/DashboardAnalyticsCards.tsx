import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Flame,
  Gauge,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from './MonkeBrand';
import { formatMoney, toPrimaryCurrency } from '../../shared/currency';
import { calcSelectedWalletsBalancePrimary } from '../../shared/dashboardAnalytics';
import { formatIsoToDm, formatMonthToMy } from '../../shared/dateUtils';
import type { DashboardSummary } from '../../shared/types';

const EXCLUDED_WALLETS_STORAGE_KEY = 'monke_excluded_available_wallet_ids';

function loadExcludedWalletIds(): number[] {
  try {
    const raw = window.localStorage.getItem(EXCLUDED_WALLETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id))
      : [];
  } catch {
    return [];
  }
}

function saveExcludedWalletIds(ids: number[]): void {
  try {
    window.localStorage.setItem(EXCLUDED_WALLETS_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function compactAxisAmount(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}k`;
  return String(value);
}

export function PresetIncomeExpenseCard({ summary }: { summary: DashboardSummary | null }) {
  const { dict, settings } = useApp();
  const income = summary?.totalIncomePrimary ?? 0;
  const expense = summary?.totalExpensePrimary ?? 0;
  const net = summary?.netPrimary ?? 0;
  const hasData = income > 0 || expense > 0;
  const expenseRatio = income > 0 ? Math.round((expense / income) * 100) : null;

  const data = [
    { name: dict.txTypes.income, value: income, color: '#0D9488' },
    { name: dict.txTypes.expense, value: expense, color: '#D9653B' },
  ];

  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
          {dict.dashboard.presetIncomeExpense}
        </h2>
        <div className="flex items-center gap-2 text-xs tabular-nums">
          <span
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold ${
              net >= 0
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
            }`}
          >
            {net >= 0 ? '+' : ''}
            {formatMoney(net, settings.primaryCurrency, settings.language)}
          </span>
          {expenseRatio !== null && (
            <span className="rounded-lg bg-[#F3ECE3] dark:bg-[#26201C] px-2 py-0.5 font-medium text-stone-600 dark:text-stone-300">
              {expenseRatio}%
            </span>
          )}
        </div>
      </div>

      {hasData ? (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barSize={56}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} width={54} tickFormatter={compactAxisAmount} />
              <Tooltip
                cursor={{ fill: 'rgba(200, 90, 50, 0.08)' }}
                formatter={(val: number) => [
                  formatMoney(val, settings.primaryCurrency, settings.language),
                  dict.transactions.amount,
                ]}
              />
              <Bar dataKey="value" name={dict.transactions.amount} radius={[6, 6, 0, 0]}>
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <MonkeEmptyState title={dict.common.noData} />
      )}
    </div>
  );
}

export function BudgetVsAvailableCard({ summary }: { summary: DashboardSummary | null }) {
  const { dict, settings, setActivePage } = useApp();
  const [excludedWalletIds, setExcludedWalletIds] = useState<number[]>(loadExcludedWalletIds);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveExcludedWalletIds(excludedWalletIds);
  }, [excludedWalletIds]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pickerOpen]);

  const wallets = summary?.wallets ?? [];
  const activeWalletIdSet = useMemo(() => new Set(wallets.map((w) => w.id)), [wallets]);
  const effectiveExcluded = useMemo(
    () => excludedWalletIds.filter((id) => activeWalletIdSet.has(id)),
    [excludedWalletIds, activeWalletIdSet],
  );
  const includedCount = wallets.length - effectiveExcluded.length;

  const availableBalancePrimary = useMemo(
    () => calcSelectedWalletsBalancePrimary(wallets, effectiveExcluded, settings.primaryCurrency),
    [wallets, effectiveExcluded, settings.primaryCurrency],
  );

  const expensePrimary = summary?.totalExpensePrimary ?? 0;
  const overallBudgetPrimary = summary?.overallBudgetPrimary ?? null;
  const budgetMonthLabel = summary?.overallBudgetMonth
    ? formatMonthToMy(summary.overallBudgetMonth)
    : '';

  const toggleWallet = (walletId: number) => {
    setExcludedWalletIds((prev) =>
      prev.includes(walletId) ? prev.filter((id) => id !== walletId) : [...prev, walletId],
    );
  };

  const chartData = [
    { name: dict.txTypes.expense, value: expensePrimary, color: '#E11D48' },
    {
      name: budgetMonthLabel
        ? `${dict.dashboard.budgetLabel} (${budgetMonthLabel})`
        : dict.dashboard.budgetLabel,
      value: overallBudgetPrimary ?? 0,
      color: '#D97706',
    },
    {
      name: dict.dashboard.availableBalanceLabel,
      value: availableBalancePrimary,
      color: '#0284C7',
    },
  ];

  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
          {dict.dashboard.budgetVsAvailable}
        </h2>

        <div className="relative" ref={pickerRef}>
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            aria-expanded={pickerOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE2D7] dark:border-[#2A231F] bg-[#FBF9F5] dark:bg-[#25201C] px-2.5 py-1 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#F3ECE3] dark:hover:bg-[#312A24] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#C85A32] dark:text-[#F0926E]" />
            <span>
              {dict.dashboard.selectWallets} ({includedCount}/{wallets.length})
            </span>
          </button>

          {pickerOpen && (
            <div className="absolute right-0 mt-1.5 w-72 z-30 rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-3 shadow-lg space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-[#EAE2D7] dark:border-[#2A231F]">
                <span className="text-xs font-bold text-stone-800 dark:text-stone-100">
                  {dict.dashboard.availableBalanceLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setExcludedWalletIds([])}
                  className="text-xs font-medium text-[#C85A32] dark:text-[#F0926E] hover:underline cursor-pointer"
                >
                  {dict.dashboard.selectAllWallets}
                </button>
              </div>
              {wallets.length === 0 ? (
                <div className="text-xs text-stone-400 py-1">{dict.common.noData}</div>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {wallets.map((w) => {
                    const checked = !effectiveExcluded.includes(w.id);
                    const primaryBal = toPrimaryCurrency(
                      w.currentBalance,
                      w.exchangeRate,
                      settings.primaryCurrency,
                    );
                    return (
                      <label
                        key={w.id}
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F8F4EE] dark:hover:bg-[#25201C] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleWallet(w.id)}
                            className="h-3.5 w-3.5 rounded accent-[#C85A32]"
                          />
                          <span className="truncate font-medium text-stone-800 dark:text-stone-100">
                            {w.name}
                          </span>
                        </span>
                        <span className="tabular-nums text-stone-500 dark:text-stone-400 shrink-0">
                          {formatMoney(primaryBal, settings.primaryCurrency, settings.language)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} barSize={44}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} width={54} tickFormatter={compactAxisAmount} />
            <Tooltip
              cursor={{ fill: 'rgba(200, 90, 50, 0.08)' }}
              formatter={(val: number) => [
                formatMoney(val, settings.primaryCurrency, settings.language),
                dict.transactions.amount,
              ]}
            />
            <Bar dataKey="value" name={dict.transactions.amount} radius={[6, 6, 0, 0]}>
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-[#EAE2D7] dark:border-[#2A231F] text-xs">
        <div>
          <div className="text-stone-400">{dict.txTypes.expense}</div>
          <div className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {formatMoney(expensePrimary, settings.primaryCurrency, settings.language)}
          </div>
        </div>
        <div>
          <div className="text-stone-400">
            {dict.dashboard.budgetLabel} {budgetMonthLabel ? `(${budgetMonthLabel})` : ''}
          </div>
          {overallBudgetPrimary !== null ? (
            <div className="font-bold tabular-nums text-amber-600 dark:text-amber-400">
              {formatMoney(overallBudgetPrimary, settings.primaryCurrency, settings.language)}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActivePage('budgets')}
              title={dict.dashboard.noOverallBudget}
              className="font-semibold text-[#C85A32] dark:text-[#F0926E] hover:underline cursor-pointer"
            >
              {dict.dashboard.setBudgetNow}
            </button>
          )}
        </div>
        <div>
          <div className="text-stone-400">{dict.dashboard.availableBalanceLabel}</div>
          <div
            className="font-bold tabular-nums text-sky-600 dark:text-sky-400"
            data-testid="available-balance-value"
          >
            {formatMoney(availableBalancePrimary, settings.primaryCurrency, settings.language)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SpendingPaceStrip({ summary }: { summary: DashboardSummary | null }) {
  const { dict, settings } = useApp();
  const pace = summary?.spendingPace;
  if (!pace) return null;

  const rate = pace.savingsRatePercent;
  const rateColor =
    rate === null
      ? 'text-stone-400'
      : rate >= 20
        ? 'text-teal-700 dark:text-teal-400'
        : rate >= 0
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-rose-600 dark:text-rose-400';

  const progressPct =
    pace.totalDays > 0 ? Math.min(100, Math.round((pace.daysElapsed / pace.totalDays) * 100)) : 0;
  const overBudget =
    summary?.overallBudgetPrimary != null &&
    summary.overallBudgetPrimary > 0 &&
    pace.projectedExpensePrimary > summary.overallBudgetPrimary;

  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-[#C85A32] dark:text-[#F0926E]" />
          <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
            {dict.dashboard.spendingPaceTitle}
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg bg-[#F3ECE3] dark:bg-[#26201C] px-2.5 py-0.5 font-medium text-stone-600 dark:text-stone-300 tabular-nums">
            {pace.isPeriodCompleted
              ? dict.dashboard.periodEnded
              : `${pace.daysElapsed}/${pace.totalDays} ${settings.language === 'vi' ? 'ngày' : 'd'} (${progressPct}%)`}
          </span>
          {overBudget && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 px-2.5 py-0.5 font-semibold text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              {dict.dashboard.overProjectedBudget}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] p-3.5">
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {dict.dashboard.savingsRate}
          </div>
          <div className={`text-xl font-bold tabular-nums mt-1 ${rateColor}`}>
            {rate === null ? '—' : `${rate}%`}
          </div>
        </div>
        <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] p-3.5">
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {dict.dashboard.avgDailySpend}
          </div>
          <div className="text-xl font-bold tabular-nums mt-1 text-stone-900 dark:text-stone-100">
            {formatMoney(pace.avgDailyExpensePrimary, settings.primaryCurrency, settings.language)}
          </div>
        </div>
        <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] p-3.5">
          <div className="text-xs text-stone-500 dark:text-stone-400">
            {dict.dashboard.projectedPeriodSpend}
          </div>
          <div
            className={`text-xl font-bold tabular-nums mt-1 ${
              overBudget
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-stone-900 dark:text-stone-100'
            }`}
          >
            {formatMoney(pace.projectedExpensePrimary, settings.primaryCurrency, settings.language)}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CategoryComparisonCard({ summary }: { summary: DashboardSummary | null }) {
  const { dict, settings } = useApp();
  const items = summary?.categoryComparison ?? [];

  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
          {dict.dashboard.categoryComparisonTitle}
        </h2>
        <div className="flex items-center gap-3 text-xs text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#C85A32]" />
            {dict.dashboard.currentPeriod}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-stone-500" />
            {dict.dashboard.previousPeriod}
          </span>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="space-y-4">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
                <XAxis dataKey="categoryName" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={54} tickFormatter={compactAxisAmount} />
                <Tooltip
                  cursor={{ fill: 'rgba(200, 90, 50, 0.08)' }}
                  formatter={(val: number) =>
                    formatMoney(val, settings.primaryCurrency, settings.language)
                  }
                />
                <Bar
                  dataKey="currentPrimary"
                  name={dict.dashboard.currentPeriod}
                  fill="#C85A32"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="previousPrimary"
                  name={dict.dashboard.previousPeriod}
                  fill="#78716C"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((item) => {
              const isIncrease = item.deltaPrimary > 0;
              return (
                <div
                  key={String(item.categoryId ?? item.categoryName)}
                  className="flex items-center justify-between rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 text-xs gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-medium text-stone-800 dark:text-stone-100">
                      {item.categoryName}
                    </span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold tabular-nums shrink-0 ${
                      item.deltaPrimary === 0
                        ? 'text-stone-400'
                        : isIncrease
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {item.deltaPrimary > 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : item.deltaPrimary < 0 ? (
                      <TrendingDown className="h-3 w-3" />
                    ) : null}
                    {item.deltaPercent === null
                      ? dict.dashboard.newInPeriod
                      : `${item.deltaPercent > 0 ? '+' : ''}${item.deltaPercent}%`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <MonkeEmptyState title={dict.common.noData} />
      )}
    </div>
  );
}

export function TopExpensesAndWalletsCard({ summary }: { summary: DashboardSummary | null }) {
  const { dict, settings } = useApp();
  const topExpenses = summary?.topExpenses ?? [];
  const expenseByWallet = summary?.expenseByWallet ?? [];
  const hasAny = topExpenses.length > 0 || expenseByWallet.length > 0;

  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs flex flex-col justify-between">
      <div className="flex items-center gap-2 mb-4">
        <Flame className="h-4 w-4 text-[#C85A32] dark:text-[#F0926E]" />
        <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
          {dict.dashboard.topExpensesAndWallets}
        </h2>
      </div>

      {hasAny ? (
        <div className="space-y-5">
          {expenseByWallet.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                {dict.dashboard.expenseByWallet}
              </div>
              <div className="space-y-2">
                {expenseByWallet.map((w) => (
                  <div key={w.walletId} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-stone-800 dark:text-stone-100 truncate">
                        {w.walletName}
                      </span>
                      <span className="tabular-nums text-stone-700 dark:text-stone-200 font-semibold">
                        {formatMoney(w.totalPrimary, settings.primaryCurrency, settings.language)}{' '}
                        <span className="text-stone-400 font-normal">({w.percentage}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F3ECE3] dark:bg-[#26201C] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C85A32]"
                        style={{ width: `${Math.min(100, w.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {topExpenses.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                {dict.dashboard.topExpenses}
              </div>
              <div className="space-y-1.5">
                {topExpenses.map((tx, idx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-5 w-5 rounded-full bg-white dark:bg-[#1C1815] border border-[#EAE2D7] dark:border-[#2A231F] text-[11px] font-bold flex items-center justify-center shrink-0 text-stone-600 dark:text-stone-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-stone-800 dark:text-stone-100 truncate">
                          {tx.note || tx.categoryName}
                        </div>
                        <div className="text-stone-400 truncate tabular-nums">
                          {formatIsoToDm(tx.occurredAt)} • {tx.categoryName} • {tx.walletName}
                        </div>
                      </div>
                    </div>
                    <div className="font-bold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                      -{formatMoney(tx.primaryAmount, settings.primaryCurrency, settings.language)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <MonkeEmptyState title={dict.common.noData} />
      )}
    </div>
  );
}

