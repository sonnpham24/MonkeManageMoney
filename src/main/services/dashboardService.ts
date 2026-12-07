import type { Db } from '../db/database';
import { getSettings } from '../repositories/settingsRepo';
import { listWallets } from '../repositories/walletRepo';
import { listTransactions } from './transactionService';
import { getBudgetTargetMonth, getPeriodBounds, getPreviousPeriodBounds } from '../../shared/dateUtils';
import { computeDashboardSummary } from '../../shared/dashboardAnalytics';
import type { DashboardQuery, DashboardSummary } from '../../shared/types';

export function getDashboardSummary(db: Db, query: DashboardQuery): DashboardSummary {
  const now = new Date();
  const settings = getSettings(db);
  const { dateFrom, dateTo } = getPeriodBounds(
    query.preset,
    now,
    query.dateFrom,
    query.dateTo,
  );
  const prevBounds = getPreviousPeriodBounds(query.preset, dateFrom, dateTo);
  const chartKind = query.chartKind ?? 'expense';
  const overallBudgetMonth = getBudgetTargetMonth(query.preset, dateFrom, dateTo, now);

  const overallBudgetRow = db
    .prepare(
      'SELECT limit_amount FROM budgets WHERE month = ? AND category_id IS NULL AND deleted_at IS NULL LIMIT 1',
    )
    .get(overallBudgetMonth) as { limit_amount: number } | undefined;

  const wallets = listWallets(db, false);
  const periodTxs = listTransactions(db, {
    dateFrom,
    dateTo,
    sortBy: 'occurredAt',
    sortDir: 'asc',
  });
  const prevPeriodTxs = listTransactions(db, {
    dateFrom: prevBounds.dateFrom,
    dateTo: prevBounds.dateTo,
    sortBy: 'occurredAt',
    sortDir: 'asc',
  });
  const recentTransactions = listTransactions(db, {
    sortBy: 'occurredAt',
    sortDir: 'desc',
    limit: 8,
  });

  return computeDashboardSummary({
    preset: query.preset,
    dateFrom,
    dateTo,
    chartKind,
    primaryCurrency: settings.primaryCurrency,
    wallets,
    periodTxs,
    prevPeriodTxs,
    overallBudgetPrimary: overallBudgetRow ? overallBudgetRow.limit_amount : null,
    overallBudgetMonth,
    recentTransactions,
    referenceDate: now,
  });
}

