import { formatIsoToDm, formatMonthToMy, toLocalDateStr } from './dateUtils';
import { roundMoney, toPrimaryCurrency } from './currency';
import type {
  CategoryBreakdownItem,
  CategoryComparisonItem,
  CategoryKind,
  PeriodPreset,
  SpendingPaceMetrics,
  TagStatItem,
  TopExpenseItem,
  TransactionWithDetails,
  TrendPoint,
  Wallet,
  WalletExpenseShare,
} from './types';

function diffInclusiveDays(startIso: string, endIso: string): number {
  const [sy, sm, sd] = startIso.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = endIso.slice(0, 10).split('-').map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((end - start) / 86400000) + 1);
}

/**
 * Sums current balances (in primaryCurrency) across active wallets not in excludedWalletIds.
 */
export function calcSelectedWalletsBalancePrimary(
  wallets: Wallet[],
  excludedWalletIds: readonly number[],
  primaryCurrency: string,
): number {
  const excluded = new Set(excludedWalletIds);
  let total = 0;
  for (const w of wallets) {
    if (w.isArchived || excluded.has(w.id)) continue;
    total = roundMoney(
      total + toPrimaryCurrency(w.currentBalance, w.exchangeRate, primaryCurrency),
      primaryCurrency,
    );
  }
  return total;
}

export function computeSpendingPace(
  totalIncomePrimary: number,
  totalExpensePrimary: number,
  dateFrom: string,
  dateTo: string,
  primaryCurrency: string,
  referenceDate: Date = new Date(),
): SpendingPaceMetrics {
  const fromDate = dateFrom.slice(0, 10);
  const toDate = dateTo.slice(0, 10);
  const todayStr = toLocalDateStr(referenceDate);
  const totalDays = Math.max(1, diffInclusiveDays(fromDate, toDate));
  const isPeriodCompleted = todayStr > toDate;

  let daysElapsed = 0;
  if (todayStr < fromDate) {
    daysElapsed = 0;
  } else if (isPeriodCompleted) {
    daysElapsed = totalDays;
  } else {
    daysElapsed = Math.max(1, diffInclusiveDays(fromDate, todayStr));
  }

  const avgDailyExpensePrimary =
    daysElapsed > 0 ? roundMoney(totalExpensePrimary / daysElapsed, primaryCurrency) : 0;
  const projectedExpensePrimary = isPeriodCompleted
    ? totalExpensePrimary
    : daysElapsed > 0
      ? roundMoney(avgDailyExpensePrimary * totalDays, primaryCurrency)
      : 0;
  const savingsRatePercent =
    totalIncomePrimary > 0
      ? Math.round(((totalIncomePrimary - totalExpensePrimary) / totalIncomePrimary) * 1000) / 10
      : null;

  return {
    savingsRatePercent,
    daysElapsed,
    totalDays,
    avgDailyExpensePrimary,
    projectedExpensePrimary,
    isPeriodCompleted,
  };
}

function accumulateCategoriesByKind(
  txs: TransactionWithDetails[],
  kind: CategoryKind,
  primaryCurrency: string,
): Map<string, { categoryId: number | null; categoryName: string; color: string; totalPrimary: number }> {
  const totals = new Map<
    string,
    { categoryId: number | null; categoryName: string; color: string; totalPrimary: number }
  >();
  for (const tx of txs) {
    if (tx.type !== kind) continue;
    const catList =
      tx.categories.length > 0
        ? tx.categories
        : [
            {
              id: tx.categoryId ?? -1,
              name: tx.categoryName ?? 'Khác',
              color: tx.categoryColor ?? '#64748b',
              icon: 'Tag',
            },
          ];
    for (const cat of catList) {
      const key = String(cat.id > 0 ? cat.id : 'none');
      const existing = totals.get(key) ?? {
        categoryId: cat.id > 0 ? cat.id : null,
        categoryName: cat.name,
        color: cat.color,
        totalPrimary: 0,
      };
      existing.totalPrimary = roundMoney(existing.totalPrimary + tx.primaryAmount, primaryCurrency);
      totals.set(key, existing);
    }
  }
  return totals;
}

export interface ComputeDashboardInput {
  preset: PeriodPreset;
  dateFrom: string;
  dateTo: string;
  chartKind: CategoryKind;
  primaryCurrency: string;
  wallets: Wallet[];
  periodTxs: TransactionWithDetails[];
  prevPeriodTxs: TransactionWithDetails[];
  overallBudgetPrimary: number | null;
  overallBudgetMonth: string;
  recentTransactions: TransactionWithDetails[];
  referenceDate?: Date;
}

/**
 * Pure dashboard aggregation shared identically by desktop SQLite and mobile storage backends.
 */
export function computeDashboardSummary(input: ComputeDashboardInput) {
  const {
    preset,
    dateFrom,
    dateTo,
    chartKind,
    primaryCurrency,
    wallets,
    periodTxs,
    prevPeriodTxs,
    overallBudgetPrimary,
    overallBudgetMonth,
    recentTransactions,
    referenceDate = new Date(),
  } = input;

  const totalBalancePrimary = calcSelectedWalletsBalancePrimary(wallets, [], primaryCurrency);

  let totalIncomePrimary = 0;
  let totalExpensePrimary = 0;

  const useMonthlyBuckets =
    preset === 'year' ||
    (preset === 'custom' && dateFrom.slice(0, 7) !== dateTo.slice(0, 7));

  const trendMap = new Map<string, { incomePrimary: number; expensePrimary: number }>();
  const tagMap = new Map<string, TagStatItem>();
  const walletExpenseMap = new Map<number, WalletExpenseShare>();
  const expenseTxs: TransactionWithDetails[] = [];

  for (const tx of periodTxs) {
    const pAmt = tx.primaryAmount;
    const bucket = useMonthlyBuckets ? tx.occurredAt.slice(0, 7) : tx.occurredAt.slice(0, 10);

    if (tx.type === 'income') {
      totalIncomePrimary = roundMoney(totalIncomePrimary + pAmt, primaryCurrency);
      const t = trendMap.get(bucket) ?? { incomePrimary: 0, expensePrimary: 0 };
      t.incomePrimary = roundMoney(t.incomePrimary + pAmt, primaryCurrency);
      trendMap.set(bucket, t);
    } else if (tx.type === 'expense') {
      totalExpensePrimary = roundMoney(totalExpensePrimary + pAmt, primaryCurrency);
      const t = trendMap.get(bucket) ?? { incomePrimary: 0, expensePrimary: 0 };
      t.expensePrimary = roundMoney(t.expensePrimary + pAmt, primaryCurrency);
      trendMap.set(bucket, t);

      expenseTxs.push(tx);
      const wShare = walletExpenseMap.get(tx.walletId) ?? {
        walletId: tx.walletId,
        walletName: tx.walletName,
        currency: tx.walletCurrency,
        totalPrimary: 0,
        percentage: 0,
      };
      wShare.totalPrimary = roundMoney(wShare.totalPrimary + pAmt, primaryCurrency);
      walletExpenseMap.set(tx.walletId, wShare);
    }

    if (tx.type === 'income' || tx.type === 'expense') {
      for (const tag of tx.tags) {
        const entry = tagMap.get(tag) ?? {
          tag,
          expensePrimary: 0,
          incomePrimary: 0,
          count: 0,
        };
        if (tx.type === 'expense') {
          entry.expensePrimary = roundMoney(entry.expensePrimary + pAmt, primaryCurrency);
        } else {
          entry.incomePrimary = roundMoney(entry.incomePrimary + pAmt, primaryCurrency);
        }
        entry.count += 1;
        tagMap.set(tag, entry);
      }
    }
  }

  const curCatTotals = accumulateCategoriesByKind(periodTxs, chartKind, primaryCurrency);
  const prevCatTotals = accumulateCategoriesByKind(prevPeriodTxs, chartKind, primaryCurrency);

  const chartDenominator = chartKind === 'income' ? totalIncomePrimary : totalExpensePrimary;
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(curCatTotals.values())
    .sort((a, b) => b.totalPrimary - a.totalPrimary)
    .map((item) => ({
      ...item,
      percentage:
        chartDenominator > 0
          ? Math.round((item.totalPrimary / chartDenominator) * 1000) / 10
          : 0,
    }));

  const allKeys = new Set([...curCatTotals.keys(), ...prevCatTotals.keys()]);
  const categoryComparison: CategoryComparisonItem[] = Array.from(allKeys)
    .map((key) => {
      const cur = curCatTotals.get(key);
      const prev = prevCatTotals.get(key);
      const currentPrimary = cur?.totalPrimary ?? 0;
      const previousPrimary = prev?.totalPrimary ?? 0;
      const deltaPrimary = roundMoney(currentPrimary - previousPrimary, primaryCurrency);
      const deltaPercent =
        previousPrimary > 0
          ? Math.round(((currentPrimary - previousPrimary) / previousPrimary) * 1000) / 10
          : null;
      return {
        categoryId: cur?.categoryId ?? prev?.categoryId ?? null,
        categoryName: cur?.categoryName ?? prev?.categoryName ?? 'Khác',
        color: cur?.color ?? prev?.color ?? '#64748b',
        currentPrimary,
        previousPrimary,
        deltaPrimary,
        deltaPercent,
      };
    })
    .filter((item) => item.currentPrimary > 0 || item.previousPrimary > 0)
    .sort(
      (a, b) =>
        Math.abs(b.deltaPrimary) - Math.abs(a.deltaPrimary) || b.currentPrimary - a.currentPrimary,
    )
    .slice(0, 6);

  const trend: TrendPoint[] = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([bucket, vals]) => ({
      bucket,
      label: useMonthlyBuckets ? formatMonthToMy(bucket) : formatIsoToDm(bucket),
      incomePrimary: vals.incomePrimary,
      expensePrimary: vals.expensePrimary,
    }));

  const expenseByWallet: WalletExpenseShare[] = Array.from(walletExpenseMap.values())
    .sort((a, b) => b.totalPrimary - a.totalPrimary)
    .map((item) => ({
      ...item,
      percentage:
        totalExpensePrimary > 0
          ? Math.round((item.totalPrimary / totalExpensePrimary) * 1000) / 10
          : 0,
    }));

  const topExpenses: TopExpenseItem[] = expenseTxs
    .slice()
    .sort((a, b) => b.primaryAmount - a.primaryAmount || b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 5)
    .map((tx) => ({
      id: tx.id,
      note: tx.note || '',
      categoryName:
        tx.categories && tx.categories.length > 0
          ? tx.categories.map((c) => c.name).join(', ')
          : tx.categoryName ?? 'Khác',
      categoryColor:
        tx.categories && tx.categories.length > 0
          ? tx.categories[0].color
          : tx.categoryColor ?? '#64748b',
      walletName: tx.walletName,
      occurredAt: tx.occurredAt,
      primaryAmount: tx.primaryAmount,
    }));

  const tagStats: TagStatItem[] = Array.from(tagMap.values()).sort(
    (a, b) => b.expensePrimary - a.expensePrimary || b.count - a.count,
  );

  return {
    dateFrom,
    dateTo,
    totalBalancePrimary,
    totalIncomePrimary,
    totalExpensePrimary,
    netPrimary: roundMoney(totalIncomePrimary - totalExpensePrimary, primaryCurrency),
    overallBudgetPrimary,
    overallBudgetMonth,
    spendingPace: computeSpendingPace(
      totalIncomePrimary,
      totalExpensePrimary,
      dateFrom,
      dateTo,
      primaryCurrency,
      referenceDate,
    ),
    categoryComparison,
    expenseByWallet,
    topExpenses,
    wallets,
    categoryBreakdown,
    trend,
    tagStats,
    recentTransactions,
  };
}

