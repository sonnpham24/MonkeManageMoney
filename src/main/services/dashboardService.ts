import type { Db } from '../db/database';
import { getSettings } from '../repositories/settingsRepo';
import { listWallets } from '../repositories/walletRepo';
import { listTransactions } from './transactionService';
import { formatIsoToDm, formatMonthToMy, getPeriodBounds } from '../../shared/dateUtils';
import { roundMoney, toPrimaryCurrency } from '../../shared/currency';
import type {
  CategoryBreakdownItem,
  DashboardQuery,
  DashboardSummary,
  TagStatItem,
  TrendPoint,
} from '../../shared/types';

export function getDashboardSummary(db: Db, query: DashboardQuery): DashboardSummary {
  const settings = getSettings(db);
  const { dateFrom, dateTo } = getPeriodBounds(
    query.preset,
    new Date(),
    query.dateFrom,
    query.dateTo,
  );
  const chartKind = query.chartKind ?? 'expense';

  const wallets = listWallets(db, false);
  let totalBalancePrimary = 0;
  for (const w of wallets) {
    totalBalancePrimary = roundMoney(
      totalBalancePrimary + toPrimaryCurrency(w.currentBalance, w.exchangeRate, settings.primaryCurrency),
      settings.primaryCurrency,
    );
  }

  const periodTxs = listTransactions(db, {
    dateFrom,
    dateTo,
    sortBy: 'occurredAt',
    sortDir: 'asc',
  });

  let totalIncomePrimary = 0;
  let totalExpensePrimary = 0;

  const catTotals = new Map<
    string,
    { categoryId: number | null; categoryName: string; color: string; totalPrimary: number }
  >();

  const useMonthlyBuckets =
    query.preset === 'year' ||
    (query.preset === 'custom' && dateFrom.slice(0, 7) !== dateTo.slice(0, 7));

  const trendMap = new Map<string, { incomePrimary: number; expensePrimary: number }>();
  const tagMap = new Map<string, TagStatItem>();

  for (const tx of periodTxs) {
    const pAmt = tx.primaryAmount;
    const bucket = useMonthlyBuckets ? tx.occurredAt.slice(0, 7) : tx.occurredAt.slice(0, 10);

    if (tx.type === 'income') {
      totalIncomePrimary = roundMoney(totalIncomePrimary + pAmt, settings.primaryCurrency);
      const t = trendMap.get(bucket) ?? { incomePrimary: 0, expensePrimary: 0 };
      t.incomePrimary = roundMoney(t.incomePrimary + pAmt, settings.primaryCurrency);
      trendMap.set(bucket, t);
    } else if (tx.type === 'expense') {
      totalExpensePrimary = roundMoney(totalExpensePrimary + pAmt, settings.primaryCurrency);
      const t = trendMap.get(bucket) ?? { incomePrimary: 0, expensePrimary: 0 };
      t.expensePrimary = roundMoney(t.expensePrimary + pAmt, settings.primaryCurrency);
      trendMap.set(bucket, t);
    }

    if (tx.type === chartKind) {
      const catList =
        tx.categories.length > 0
          ? tx.categories
          : [{ id: tx.categoryId ?? -1, name: tx.categoryName ?? 'Khác', color: tx.categoryColor ?? '#64748b', icon: 'Tag' }];
      for (const cat of catList) {
        const key = String(cat.id > 0 ? cat.id : 'none');
        const existing = catTotals.get(key) ?? {
          categoryId: cat.id > 0 ? cat.id : null,
          categoryName: cat.name,
          color: cat.color,
          totalPrimary: 0,
        };
        existing.totalPrimary = roundMoney(existing.totalPrimary + pAmt, settings.primaryCurrency);
        catTotals.set(key, existing);
      }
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
          entry.expensePrimary = roundMoney(entry.expensePrimary + pAmt, settings.primaryCurrency);
        } else {
          entry.incomePrimary = roundMoney(entry.incomePrimary + pAmt, settings.primaryCurrency);
        }
        entry.count += 1;
        tagMap.set(tag, entry);
      }
    }
  }

  const chartDenominator = chartKind === 'income' ? totalIncomePrimary : totalExpensePrimary;
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catTotals.values())
    .sort((a, b) => b.totalPrimary - a.totalPrimary)
    .map((item) => ({
      ...item,
      percentage:
        chartDenominator > 0
          ? Math.round((item.totalPrimary / chartDenominator) * 1000) / 10
          : 0,
    }));

  const trend: TrendPoint[] = Array.from(trendMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([bucket, vals]) => ({
      bucket,
      label: useMonthlyBuckets ? formatMonthToMy(bucket) : formatIsoToDm(bucket),
      incomePrimary: vals.incomePrimary,
      expensePrimary: vals.expensePrimary,
    }));

  const tagStats: TagStatItem[] = Array.from(tagMap.values()).sort(
    (a, b) => b.expensePrimary - a.expensePrimary || b.count - a.count,
  );

  const recentTransactions = listTransactions(db, {
    sortBy: 'occurredAt',
    sortDir: 'desc',
    limit: 8,
  });

  return {
    dateFrom,
    dateTo,
    totalBalancePrimary,
    totalIncomePrimary,
    totalExpensePrimary,
    netPrimary: roundMoney(totalIncomePrimary - totalExpensePrimary, settings.primaryCurrency),
    wallets,
    categoryBreakdown,
    trend,
    tagStats,
    recentTransactions,
  };
}

