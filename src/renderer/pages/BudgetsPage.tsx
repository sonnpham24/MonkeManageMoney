import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from '../components/MonkeBrand';
import { QuickAmountInput } from '../components/QuickAmountInput';
import { formatMoney } from '../../shared/currency';
import { toMonthStr } from '../../shared/dateUtils';
import type { BudgetStatus } from '../../shared/types';

export function BudgetsPage() {
  const { dict, settings, categories, dataVersion, bumpDataVersion, notify } = useApp();
  const [month, setMonth] = useState<string>(toMonthStr(new Date()));
  const [statuses, setStatuses] = useState<BudgetStatus[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [targetCategoryId, setTargetCategoryId] = useState<string>('overall');
  const [limitAmount, setLimitAmount] = useState<number | null>(null);

  const [editingBudgetId, setEditingBudgetId] = useState<number | null>(null);
  const [inlineLimit, setInlineLimit] = useState<number | null>(null);
  const [inlineStatus, setInlineStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const inlineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => !c.isArchived && c.kind === 'expense'),
    [categories],
  );

  useEffect(() => {
    let mounted = true;
    void window.api.budgets.listStatuses(month).then((res) => {
      if (mounted) setStatuses(res);
    });
    return () => {
      mounted = false;
    };
  }, [month, dataVersion]);

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitAmount || limitAmount <= 0) return;

    await window.api.budgets.upsert({
      month,
      categoryId: targetCategoryId === 'overall' ? null : Number(targetCategoryId),
      limitAmount,
    });
    setModalOpen(false);
    setLimitAmount(null);
    bumpDataVersion();
    notify(dict.common.add);
  };

  const handleInlineLimitChange = (b: BudgetStatus, val: number | null) => {
    setInlineLimit(val);
    if (!val || val <= 0 || val === b.limitAmount) return;

    setInlineStatus('saving');
    if (inlineTimerRef.current) clearTimeout(inlineTimerRef.current);
    inlineTimerRef.current = setTimeout(() => {
      void window.api.budgets
        .upsert({
          month: b.month,
          categoryId: b.categoryId,
          limitAmount: val,
        })
        .then(() => {
          setInlineStatus('saved');
          bumpDataVersion();
        });
    }, 350);
  };

  const handleRemove = async (id: number) => {
    await window.api.budgets.remove(id);
    bumpDataVersion();
    notify(dict.common.delete);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          {dict.budgets.title}
        </h1>
        <div className="flex items-center gap-3">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#1C1815] px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => {
              setTargetCategoryId('overall');
              setLimitAmount(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.budgets.addCategoryBudget}</span>
          </button>
        </div>
      </div>

      {statuses.length === 0 ? (
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815]">
          <MonkeEmptyState title={dict.common.noData} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {statuses.map((b) => {
            const barWidth = Math.min(100, b.percentage);
            const barColor =
              b.alertLevel === 'exceeded'
                ? 'bg-rose-600'
                : b.alertLevel === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-teal-600';
            const badgeClass =
              b.alertLevel === 'exceeded'
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                : b.alertLevel === 'warning'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300';
            const statusText =
              b.alertLevel === 'exceeded'
                ? dict.budgets.statusExceeded
                : b.alertLevel === 'warning'
                  ? dict.budgets.statusWarning
                  : dict.budgets.statusOk;
            const remaining = b.limitAmount - b.spentAmount;
            const isEditingCard = editingBudgetId === b.id;

            return (
              <div
                key={b.id}
                className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-base font-bold text-stone-900 dark:text-stone-100">
                      {b.categoryId == null ? dict.budgets.overallBudget : b.categoryName}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {b.alertLevel !== 'ok' && <AlertTriangle className="h-3.5 w-3.5" />}
                        {statusText} ({b.percentage}%)
                      </span>
                      {isEditingCard && inlineStatus !== 'idle' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B24B26] dark:text-[#F0926E]">
                          {inlineStatus === 'saved' && <Check className="h-3 w-3" />}
                          {inlineStatus === 'saving'
                            ? dict.common.autoSaving
                            : dict.common.autoSaved}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title={dict.common.edit}
                      onClick={() => {
                        if (isEditingCard) {
                          setEditingBudgetId(null);
                          setInlineStatus('idle');
                        } else {
                          setEditingBudgetId(b.id);
                          setInlineLimit(b.limitAmount);
                          setInlineStatus('idle');
                        }
                      }}
                      className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemove(b.id)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {isEditingCard && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-medium text-stone-500 mb-1">
                      {dict.budgets.limitAmount} ({dict.common.autoSaved})
                    </label>
                    <QuickAmountInput
                      value={inlineLimit}
                      onChange={(val) => handleInlineLimitChange(b, val)}
                      currency={settings.primaryCurrency}
                      language={settings.language}
                      autoFocus
                    />
                  </div>
                )}

                <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-[#26201C] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 text-xs tabular-nums gap-2 pt-1">
                  <div>
                    <div className="text-stone-400">{dict.budgets.spentAmount}</div>
                    <div className="font-semibold text-stone-800 dark:text-stone-100 break-words">
                      {formatMoney(b.spentAmount, settings.primaryCurrency, settings.language)}
                    </div>
                  </div>
                  <div>
                    <div className="text-stone-400">{dict.budgets.limitAmount}</div>
                    <div className="font-semibold text-stone-800 dark:text-stone-100 break-words">
                      {formatMoney(b.limitAmount, settings.primaryCurrency, settings.language)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-stone-400">{dict.budgets.remaining}</div>
                    <div
                      className={`font-semibold break-words ${
                        remaining < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {formatMoney(remaining, settings.primaryCurrency, settings.language)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
          <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-xl">
            <h2 className="text-lg font-bold mb-4">{dict.budgets.addCategoryBudget}</h2>
            <form onSubmit={handleAddBudget} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">{dict.transactions.category}</label>
                <select
                  value={targetCategoryId}
                  onChange={(e) => setTargetCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                >
                  <option value="overall">{dict.budgets.overallBudget}</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  {dict.budgets.limitAmount} ({settings.primaryCurrency})
                </label>
                <QuickAmountInput
                  value={limitAmount}
                  onChange={setLimitAmount}
                  currency={settings.primaryCurrency}
                  language={settings.language}
                  autoFocus
                  hint={dict.transactions.amountHint}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
                >
                  {dict.common.cancel}
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
                >
                  {dict.common.add}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
