import { useEffect, useState } from 'react';
import { Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from '../components/MonkeBrand';
import { DateInput } from '../components/DateInput';
import { formatMoney } from '../../shared/currency';
import {
  formatIsoDateTimeToDmy,
  getPeriodBounds,
  toLocalDateStr,
  validateDateRange,
} from '../../shared/dateUtils';
import type { PeriodPreset, TransactionType, TransactionWithDetails } from '../../shared/types';

export function TransactionsPage({
  searchInputRef,
}: {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const {
    dict,
    settings,
    wallets,
    categories,
    allTags,
    openNewTxModal,
    openEditTxModal,
    openDuplicateTxModal,
    bumpDataVersion,
    dataVersion,
    notify,
  } = useApp();

  const [search, setSearch] = useState('');
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset | 'all'>('month');
  const [customFrom, setCustomFrom] = useState(toLocalDateStr(new Date()));
  const [customTo, setCustomTo] = useState(toLocalDateStr(new Date()));
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);
  const fromValid = !fromError;
  const toValid = !toError;
  const [typeFilter, setTypeFilter] = useState<TransactionType | 'all'>('all');
  const [walletFilter, setWalletFilter] = useState<number | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortOption, setSortOption] = useState<string>('occurredAt:desc');
  const [rows, setRows] = useState<TransactionWithDetails[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<TransactionWithDetails | null>(null);

  useEffect(() => {
    let dateFrom: string | undefined;
    let dateTo: string | undefined;
    if (periodPreset === 'custom') {
      if (!fromValid || !toValid || validateDateRange(customFrom, customTo) !== 'ok') {
        return;
      }
      const bounds = getPeriodBounds('custom', new Date(), customFrom, customTo);
      dateFrom = bounds.dateFrom;
      dateTo = bounds.dateTo;
    } else if (periodPreset !== 'all') {
      const bounds = getPeriodBounds(periodPreset, new Date());
      dateFrom = bounds.dateFrom;
      dateTo = bounds.dateTo;
    }

    const [sortBy, sortDir] = sortOption.split(':') as ['occurredAt' | 'amount', 'asc' | 'desc'];
    let mounted = true;
    void window.api.transactions
      .list({
        search: search || undefined,
        dateFrom,
        dateTo,
        type: typeFilter,
        walletId: walletFilter,
        categoryId: categoryFilter,
        tag: tagFilter,
        sortBy,
        sortDir,
      })
      .then((res) => {
        if (mounted) setRows(res);
      });
    return () => {
      mounted = false;
    };
  }, [
    search,
    periodPreset,
    customFrom,
    customTo,
    fromValid,
    toValid,
    typeFilter,
    walletFilter,
    categoryFilter,
    tagFilter,
    sortOption,
    dataVersion,
  ]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await window.api.transactions.remove(deleteTarget.id);
    setDeleteTarget(null);
    bumpDataVersion();
    notify(dict.common.delete);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          {dict.transactions.title}
        </h1>
        <button
          type="button"
          onClick={openNewTxModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>{dict.common.addQuick}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="relative md:col-span-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={dict.transactions.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <select
            value={periodPreset}
            onChange={(e) => setPeriodPreset(e.target.value as PeriodPreset | 'all')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="all">{dict.common.all}</option>
            <option value="day">{dict.periods.day}</option>
            <option value="week">{dict.periods.week}</option>
            <option value="lastWeek">{dict.periods.lastWeek}</option>
            <option value="month">{dict.periods.month}</option>
            <option value="lastMonth">{dict.periods.lastMonth}</option>
            <option value="year">{dict.periods.year}</option>
            <option value="custom">{dict.periods.custom}</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TransactionType | 'all')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="all">{dict.common.all}</option>
            <option value="expense">{dict.txTypes.expense}</option>
            <option value="income">{dict.txTypes.income}</option>
            <option value="transfer">{dict.txTypes.transfer}</option>
          </select>

          <select
            value={walletFilter}
            onChange={(e) =>
              setWalletFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="all">{dict.transactions.wallet}: {dict.common.all}</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="occurredAt:desc">{dict.transactions.sortNewest}</option>
            <option value="occurredAt:asc">{dict.transactions.sortOldest}</option>
            <option value="amount:desc">{dict.transactions.sortAmountDesc}</option>
            <option value="amount:asc">{dict.transactions.sortAmountAsc}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
          >
            <option value="all">{dict.transactions.category}: {dict.common.all}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
          >
            <option value="all">Tag: {dict.common.all}</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>

          {periodPreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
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
              <span>–</span>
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
                <span className="text-rose-600 dark:text-rose-400 font-medium">
                  {fromError || toError}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs uppercase text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">{dict.transactions.date}</th>
                <th className="px-4 py-3">{dict.transactions.category}</th>
                <th className="px-4 py-3">{dict.transactions.wallet}</th>
                <th className="px-4 py-3">{dict.transactions.note}</th>
                <th className="px-4 py-3 text-right">{dict.transactions.amount}</th>
                <th className="px-4 py-3 text-right">{dict.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <MonkeEmptyState
                      title={dict.common.noData}
                      action={
                        <button
                          type="button"
                          onClick={openNewTxModal}
                          className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-3.5 py-1.5 text-xs font-semibold text-white"
                        >
                          {dict.common.addQuick}
                        </button>
                      }
                    />
                  </td>
                </tr>
              ) : (
                rows.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatIsoDateTimeToDmy(tx.occurredAt)}
                    </td>
                    <td className="px-4 py-3">
                      {tx.type === 'transfer' ? (
                        <span className="inline-flex items-center rounded-md bg-[#F7EFE5] dark:bg-[#2C211B] text-[#B24B26] dark:text-[#F0926E] px-2 py-0.5 text-xs font-medium">
                          {dict.txTypes.transfer}
                        </span>
                      ) : tx.categories && tx.categories.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {tx.categories.map((c) => (
                            <span
                              key={c.id}
                              className="inline-flex items-center gap-1.5 rounded-md bg-stone-100/80 dark:bg-[#26201C] px-2 py-0.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                            >
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: c.color }}
                              />
                              {c.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tx.categoryColor ?? '#64748b' }}
                          />
                          {tx.categoryName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {tx.type === 'transfer'
                        ? `${tx.walletName} → ${tx.destinationWalletName}`
                        : tx.walletName}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="truncate text-slate-700 dark:text-slate-200">{tx.note}</div>
                      {tx.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {tx.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-500 dark:text-slate-400"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-teal-700 dark:text-teal-400'
                          : tx.type === 'expense'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[#C85A32] dark:text-[#F0926E]'
                      }`}
                    >
                      <div>
                        {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                        {formatMoney(tx.amount, tx.walletCurrency, settings.language)}
                      </div>
                      {tx.type === 'transfer' &&
                        tx.destinationWalletCurrency &&
                        tx.destinationAmount != null &&
                        tx.destinationWalletCurrency !== tx.walletCurrency && (
                          <div className="text-[11px] font-normal text-slate-400">
                            → {formatMoney(tx.destinationAmount, tx.destinationWalletCurrency, settings.language)}
                          </div>
                        )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={dict.common.duplicate}
                          onClick={() => openDuplicateTxModal(tx)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title={dict.common.edit}
                          onClick={() => openEditTxModal(tx)}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title={dict.common.delete}
                          onClick={() => setDeleteTarget(tx)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {dict.transactions.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {dict.transactions.confirmDeleteMsg}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white"
              >
                {dict.common.delete}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

