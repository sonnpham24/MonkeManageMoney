import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  ReceiptText,
  Scale,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from '../components/MonkeBrand';
import { DateInput } from '../components/DateInput';
import {
  BudgetVsAvailableCard,
  CategoryComparisonCard,
  PresetIncomeExpenseCard,
  SpendingPaceStrip,
  TopExpensesAndWalletsCard,
} from '../components/DashboardAnalyticsCards';
import { formatMoney } from '../../shared/currency';
import { formatIsoDateTimeToDmy, toLocalDateStr, validateDateRange } from '../../shared/dateUtils';
import type { CategoryKind, DashboardSummary, PeriodPreset } from '../../shared/types';

export function DashboardPage() {
  const { dict, settings, pendingRecurring, pendingReceipts, setActivePage, dataVersion } = useApp();
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [customFrom, setCustomFrom] = useState<string>(toLocalDateStr(new Date()));
  const [customTo, setCustomTo] = useState<string>(toLocalDateStr(new Date()));
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);
  const fromValid = !fromError;
  const toValid = !toError;
  const [chartKind, setChartKind] = useState<CategoryKind>('expense');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    if (preset === 'custom' && (!fromValid || !toValid || validateDateRange(customFrom, customTo) !== 'ok')) {
      return;
    }
    let mounted = true;
    void window.api.dashboard
      .getSummary({
        preset,
        dateFrom: preset === 'custom' ? customFrom : undefined,
        dateTo: preset === 'custom' ? customTo : undefined,
        chartKind,
      })
      .then((res) => {
        if (mounted) setSummary(res);
      });
    return () => {
      mounted = false;
    };
  }, [preset, customFrom, customTo, fromValid, toValid, chartKind, dataVersion]);

  const presets: PeriodPreset[] = [
    'day',
    'week',
    'lastWeek',
    'month',
    'lastMonth',
    'year',
    'custom',
  ];

  return (
    <div className="space-y-6">
      {/* Header + Period selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.dashboard.title}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-0.5 rounded-xl bg-white dark:bg-[#1C1815] border border-[#EAE2D7] dark:border-[#2A231F] p-1">
            {presets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 cursor-pointer ${
                  preset === p
                    ? 'bg-[#C85A32] text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-[#F3ECE3] dark:hover:bg-[#26201C]'
                }`}
              >
                {dict.periods[p]}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <DateInput
                compact
                className="w-36"
                value={customFrom}
                maxIso={customTo || undefined}
                onChange={setCustomFrom}
                onValidityChange={(v, err) => setFromError(v ? null : (err ?? dict.transactions.invalidDate))}
                invalidErrorText={dict.transactions.invalidDate}
                rangeErrorText={dict.transactions.invalidDateRange}
              />
              <span className="text-slate-400">–</span>
              <DateInput
                compact
                className="w-36"
                value={customTo}
                minIso={customFrom || undefined}
                onChange={setCustomTo}
                onValidityChange={(v, err) => setToError(v ? null : (err ?? dict.transactions.invalidDate))}
                invalidErrorText={dict.transactions.invalidDate}
                rangeErrorText={dict.transactions.invalidDateRange}
              />
              {(fromError || toError) && (
                <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {fromError || toError}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pending Recurring Alert */}
      {pendingRecurring.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-800 dark:text-amber-200">
            <Clock className="h-4 w-4 shrink-0" />
            <span>
              <strong>{pendingRecurring.length}</strong> — {dict.dashboard.pendingRecurringBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('recurring')}
            className="rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white"
          >
            {dict.dashboard.reviewNow}
          </button>
        </div>
      )}

      {/* Pending Bank Receipts Alert */}
      {pendingReceipts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C85A32]/30 dark:border-[#F0926E]/30 bg-[#F7EFE5] dark:bg-[#2C211B] px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm text-[#9E3E1B] dark:text-[#F0926E]">
            <ReceiptText className="h-4 w-4 shrink-0" />
            <span>
              <strong>{pendingReceipts.length}</strong> — {dict.dashboard.pendingReceiptBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('receipts')}
            className="rounded-lg bg-[#C85A32] hover:bg-[#B24B26] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {dict.dashboard.reviewNow}
          </button>
        </div>
      )}

      {/* Wallet Balances (Top Overview) */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
            {dict.dashboard.walletBalances}
          </h2>
          <button
            type="button"
            onClick={() => setActivePage('wallets')}
            className="text-xs font-medium text-[#C85A32] hover:underline dark:text-[#F0926E] cursor-pointer"
          >
            {dict.nav.wallets}
          </button>
        </div>
        {summary && summary.wallets.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {summary.wallets.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2.5 text-sm gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-stone-800 dark:text-stone-100 truncate">
                    {w.name}
                  </div>
                  <div className="text-xs text-stone-400">{w.currency}</div>
                </div>
                <div className="font-bold tabular-nums text-stone-900 dark:text-stone-100 shrink-0">
                  {formatMoney(w.currentBalance, w.currency, settings.language)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <MonkeEmptyState title={dict.common.noData} />
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label={dict.dashboard.totalBalance}
          value={formatMoney(
            summary?.totalBalancePrimary ?? 0,
            settings.primaryCurrency,
            settings.language,
          )}
          icon={<WalletIcon className="h-5 w-5 text-[#C85A32] dark:text-[#F0926E]" />}
          accent="bg-[#F7EFE5] dark:bg-[#2C211B]"
        />
        <KpiCard
          label={dict.dashboard.totalIncome}
          value={formatMoney(
            summary?.totalIncomePrimary ?? 0,
            settings.primaryCurrency,
            settings.language,
          )}
          icon={<ArrowDownLeft className="h-5 w-5 text-teal-600 dark:text-teal-400" />}
          accent="bg-teal-50 dark:bg-teal-950/40"
          valueClass="text-teal-700 dark:text-teal-400"
        />
        <KpiCard
          label={dict.dashboard.totalExpense}
          value={formatMoney(
            summary?.totalExpensePrimary ?? 0,
            settings.primaryCurrency,
            settings.language,
          )}
          icon={<ArrowUpRight className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
          accent="bg-rose-50 dark:bg-rose-950/40"
          valueClass="text-rose-600 dark:text-rose-400"
        />
        <KpiCard
          label={dict.dashboard.netCashflow}
          value={formatMoney(summary?.netPrimary ?? 0, settings.primaryCurrency, settings.language)}
          icon={<Scale className="h-5 w-5 text-stone-600 dark:text-stone-300" />}
          accent="bg-stone-100 dark:bg-[#26201C]"
        />
      </div>

      {/* Preset Summary & Budget/Available Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PresetIncomeExpenseCard summary={summary} />
        <BudgetVsAvailableCard summary={summary} />
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Donut */}
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {dict.dashboard.categoryBreakdown}
            </h2>
            <div className="inline-flex rounded-lg bg-[#F3ECE3] dark:bg-[#26201C] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setChartKind('expense')}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  chartKind === 'expense'
                    ? 'bg-white dark:bg-[#342C26] text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                {dict.dashboard.expenseView}
              </button>
              <button
                type="button"
                onClick={() => setChartKind('income')}
                className={`px-2.5 py-1 rounded-md font-medium transition ${
                  chartKind === 'income'
                    ? 'bg-white dark:bg-[#342C26] text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-500'
                }`}
              >
                {dict.dashboard.incomeView}
              </button>
            </div>
          </div>

          {summary && summary.categoryBreakdown.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.categoryBreakdown}
                      dataKey="totalPrimary"
                      nameKey="categoryName"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {summary.categoryBreakdown.map((entry, idx) => (
                        <Cell key={`${entry.categoryName}-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) =>
                        formatMoney(val, settings.primaryCurrency, settings.language)
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {summary.categoryBreakdown.map((item) => (
                  <div
                    key={String(item.categoryId ?? item.categoryName)}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-stone-700 dark:text-stone-200 font-medium">
                        {item.categoryName}
                      </span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <span className="font-semibold text-stone-900 dark:text-stone-100">
                        {formatMoney(item.totalPrimary, settings.primaryCurrency, settings.language)}
                      </span>
                      <span className="ml-1.5 text-stone-400">{item.percentage}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <MonkeEmptyState title={dict.common.noData} />
          )}
        </div>

        {/* Income vs Expense Trend */}
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-4">
            {dict.dashboard.incomeVsExpense}
          </h2>
          {summary && summary.trend.length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.trend}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={70} />
                  <Tooltip
                    cursor={{ fill: 'rgba(200, 90, 50, 0.08)' }}
                    formatter={(val: number) =>
                      formatMoney(val, settings.primaryCurrency, settings.language)
                    }
                  />
                  <Bar
                    dataKey="incomePrimary"
                    name={dict.txTypes.income}
                    fill="#0D9488"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expensePrimary"
                    name={dict.txTypes.expense}
                    fill="#D9653B"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <MonkeEmptyState title={dict.common.noData} />
          )}
        </div>
      </div>

      {/* Spending Pace & Insights */}
      <SpendingPaceStrip summary={summary} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CategoryComparisonCard summary={summary} />
        <TopExpensesAndWalletsCard summary={summary} />
      </div>

      {/* Bottom Grid: Tag Stats, Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tag Stats */}
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-3">
            {dict.dashboard.tagStats}
          </h2>
          {summary && summary.tagStats.length > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {summary.tagStats.map((t) => (
                <div
                  key={t.tag}
                  className="flex items-center justify-between rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-stone-800 dark:text-stone-100">
                      #{t.tag}
                    </span>
                    <span className="ml-1.5 text-stone-400">({t.count})</span>
                  </div>
                  <div className="tabular-nums text-right">
                    {t.expensePrimary > 0 && (
                      <div className="text-rose-600 dark:text-rose-400 font-semibold">
                        -{formatMoney(t.expensePrimary, settings.primaryCurrency, settings.language)}
                      </div>
                    )}
                    {t.incomePrimary > 0 && (
                      <div className="text-teal-700 dark:text-teal-400 font-semibold">
                        +{formatMoney(t.incomePrimary, settings.primaryCurrency, settings.language)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <MonkeEmptyState title={dict.common.noData} />
          )}
        </div>

        {/* Recent Transactions */}
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {dict.dashboard.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => setActivePage('transactions')}
              className="text-xs font-medium text-[#C85A32] hover:underline dark:text-[#F0926E]"
            >
              {dict.common.all}
            </button>
          </div>
          {summary && summary.recentTransactions.length > 0 ? (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {summary.recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-xl border border-stone-100 dark:border-[#2A231F] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-stone-800 dark:text-stone-100 truncate">
                      {tx.type === 'transfer'
                        ? `${tx.walletName} → ${tx.destinationWalletName}`
                        : tx.categories && tx.categories.length > 0
                          ? tx.categories.map((c) => c.name).join(', ')
                          : tx.categoryName}
                    </div>
                    <div className="text-stone-400 truncate tabular-nums">
                      {formatIsoDateTimeToDmy(tx.occurredAt)} {tx.note ? `• ${tx.note}` : ''}
                    </div>
                  </div>
                  <div
                    className={`font-bold tabular-nums shrink-0 ml-2 ${
                      tx.type === 'income'
                        ? 'text-teal-700 dark:text-teal-400'
                        : tx.type === 'expense'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[#C85A32] dark:text-[#F0926E]'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {formatMoney(tx.amount, tx.walletCurrency, settings.language)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <MonkeEmptyState title={dict.common.noData} />
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  accent,
  valueClass = 'text-stone-900 dark:text-stone-100',
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 flex flex-col justify-between gap-3 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-medium text-stone-500 dark:text-stone-400">{label}</div>
        <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
          {icon}
        </div>
      </div>
      <div className={`text-lg sm:text-xl font-bold tabular-nums break-words leading-snug ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

