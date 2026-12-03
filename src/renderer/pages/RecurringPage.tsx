import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Pencil, Play, Plus, SkipForward, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from '../components/MonkeBrand';
import { QuickAmountInput } from '../components/QuickAmountInput';
import { DateInput } from '../components/DateInput';
import { CategoryMultiSelect } from '../components/CategoryMultiSelect';
import { formatMoney } from '../../shared/currency';
import { normalizeCategoryIdList } from '../../shared/categoryUtils';
import { formatIsoToDmy, isValidIsoDate, toLocalDateStr } from '../../shared/dateUtils';
import type {
  RecurringFrequency,
  RecurringRule,
  TransactionType,
} from '../../shared/types';

export function RecurringPage() {
  const {
    dict,
    settings,
    wallets,
    categories,
    pendingRecurring,
    dataVersion,
    bumpDataVersion,
    notify,
  } = useApp();

  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [walletId, setWalletId] = useState<number>(0);
  const [destWalletId, setDestWalletId] = useState<number>(0);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState<string>(toLocalDateStr(new Date()));
  const [nextDueDateValid, setNextDueDateValid] = useState<boolean>(true);
  const [note, setNote] = useState('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const readyRef = useRef(false);
  const lastSavedRef = useRef('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);
  const selectedWallet =
    activeWallets.find((w) => w.id === walletId) ?? wallets.find((w) => w.id === walletId);
  const filteredCategories = useMemo(
    () =>
      categories.filter(
        (c) => !c.isArchived && c.kind === (type === 'income' ? 'income' : 'expense'),
      ),
    [categories, type],
  );

  useEffect(() => {
    let mounted = true;
    void window.api.recurring.listRules().then((res) => {
      if (mounted) setRules(res);
    });
    return () => {
      mounted = false;
    };
  }, [dataVersion]);

  useEffect(() => {
    if (type === 'transfer') return;
    const valid = categoryIds.filter((id) => filteredCategories.some((c) => c.id === id));
    if (valid.length !== categoryIds.length) {
      setCategoryIds(
        valid.length > 0
          ? valid
          : filteredCategories[0]?.id
            ? [filteredCategories[0].id]
            : [],
      );
    }
  }, [type, filteredCategories, categoryIds]);

  const buildEditPayload = useCallback(() => {
    if (!editingRule || !amount || amount <= 0 || !walletId) return null;
    if (!nextDueDateValid || !isValidIsoDate(nextDueDate)) return null;
    if (type === 'transfer') {
      if (!destWalletId || destWalletId === walletId) return null;
    } else if (categoryIds.length === 0) {
      return null;
    }
    return {
      id: editingRule.id,
      type,
      amount,
      walletId,
      destinationWalletId: type === 'transfer' ? destWalletId : null,
      destinationAmount: editingRule.destinationAmount,
      categoryId: type === 'transfer' ? null : (categoryIds[0] ?? null),
      categoryIds: type === 'transfer' ? [] : categoryIds,
      note: note.trim(),
      tags: editingRule.tags,
      frequency,
      nextDueDate,
      timeOfDay: editingRule.timeOfDay,
      isActive: editingRule.isActive,
    };
  }, [editingRule, type, amount, walletId, destWalletId, categoryIds, note, frequency, nextDueDate, nextDueDateValid]);

  const openCreate = () => {
    readyRef.current = false;
    setEditingRule(null);
    setType('expense');
    setAmount(null);
    setWalletId(activeWallets[0]?.id ?? 0);
    setDestWalletId(activeWallets[1]?.id ?? 0);
    const firstExp = categories.find((c) => !c.isArchived && c.kind === 'expense')?.id;
    setCategoryIds(firstExp ? [firstExp] : []);
    setFrequency('monthly');
    setNextDueDate(toLocalDateStr(new Date()));
    setNextDueDateValid(true);
    setNote('');
    setAutoSaveStatus('idle');
    setModalOpen(true);
  };

  const openEdit = (rule: RecurringRule) => {
    readyRef.current = false;
    setEditingRule(rule);
    setType(rule.type);
    setAmount(rule.amount);
    const initCatIds = normalizeCategoryIdList(rule.categoryIds, rule.categoryId);
    setWalletId(rule.walletId);
    setDestWalletId(rule.destinationWalletId ?? 0);
    setCategoryIds(rule.type === 'transfer' ? [] : initCatIds);
    setFrequency(rule.frequency);
    setNextDueDate(rule.nextDueDate);
    setNextDueDateValid(isValidIsoDate(rule.nextDueDate));
    setNote(rule.note);
    setAutoSaveStatus('idle');

    lastSavedRef.current = JSON.stringify({
      id: rule.id,
      type: rule.type,
      amount: rule.amount,
      walletId: rule.walletId,
      destinationWalletId: rule.type === 'transfer' ? rule.destinationWalletId : null,
      destinationAmount: rule.destinationAmount,
      categoryId: rule.type === 'transfer' ? null : (initCatIds[0] ?? null),
      categoryIds: rule.type === 'transfer' ? [] : initCatIds,
      note: rule.note.trim(),
      tags: rule.tags,
      frequency: rule.frequency,
      nextDueDate: rule.nextDueDate,
      timeOfDay: rule.timeOfDay,
      isActive: rule.isActive,
    });
    setModalOpen(true);
    setTimeout(() => {
      readyRef.current = true;
    }, 0);
  };

  useEffect(() => {
    if (!modalOpen || !editingRule || !readyRef.current) return;
    const payload = buildEditPayload();
    if (!payload) return;
    const sig = JSON.stringify(payload);
    if (sig === lastSavedRef.current) return;

    setAutoSaveStatus('saving');
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      void window.api.recurring
        .updateRule(payload)
        .then(async () => {
          lastSavedRef.current = sig;
          setAutoSaveStatus('saved');
          await window.api.recurring.syncDue();
          bumpDataVersion();
        })
        .catch(() => setAutoSaveStatus('idle'));
    }, 320);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [modalOpen, editingRule, buildEditPayload, bumpDataVersion]);

  const handleCloseModal = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (editingRule) {
      const payload = buildEditPayload();
      if (payload && JSON.stringify(payload) !== lastSavedRef.current) {
        try {
          await window.api.recurring.updateRule(payload);
          await window.api.recurring.syncDue();
          bumpDataVersion();
        } catch {
          // ignore
        }
      }
    }
    readyRef.current = false;
    setModalOpen(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRule) {
      await handleCloseModal();
      return;
    }
    if (!amount || amount <= 0) return;
    if (!nextDueDateValid || !isValidIsoDate(nextDueDate)) {
      notify(dict.transactions.invalidDate, 'error');
      return;
    }
    if (type !== 'transfer' && categoryIds.length === 0) {
      notify(dict.transactions.selectAtLeastOneCategory, 'error');
      return;
    }

    await window.api.recurring.createRule({
      type,
      amount,
      walletId,
      destinationWalletId: type === 'transfer' ? destWalletId : null,
      categoryId: type === 'transfer' ? null : (categoryIds[0] ?? null),
      categoryIds: type === 'transfer' ? [] : categoryIds,
      frequency,
      nextDueDate,
      note: note.trim(),
    });
    await window.api.recurring.syncDue();
    setModalOpen(false);
    bumpDataVersion();
    notify(dict.common.add);
  };

  const handleApprove = async (id: number) => {
    await window.api.recurring.approvePending(id);
    bumpDataVersion();
    notify(dict.recurring.approve);
  };

  const handleSkip = async (id: number) => {
    await window.api.recurring.skipPending(id);
    bumpDataVersion();
    notify(dict.recurring.skip, 'info');
  };

  const toggleRuleActive = async (rule: RecurringRule) => {
    await window.api.recurring.updateRule({
      id: rule.id,
      type: rule.type,
      amount: rule.amount,
      walletId: rule.walletId,
      destinationWalletId: rule.destinationWalletId,
      destinationAmount: rule.destinationAmount,
      categoryId: rule.categoryId,
      categoryIds: rule.categoryIds,
      note: rule.note,
      tags: rule.tags,
      frequency: rule.frequency,
      nextDueDate: rule.nextDueDate,
      timeOfDay: rule.timeOfDay,
      isActive: !rule.isActive,
    });
    bumpDataVersion();
  };

  const handleDeleteRule = async (id: number) => {
    await window.api.recurring.removeRule(id);
    bumpDataVersion();
    notify(dict.common.delete);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          {dict.recurring.title}
        </h1>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" />
          <span>{dict.recurring.newRule}</span>
        </button>
      </div>

      {/* Pending Approval Section */}
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-5 space-y-3">
        <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
          {dict.recurring.pendingTitle} ({pendingRecurring.length})
        </h2>
        {pendingRecurring.length === 0 ? (
          <p className="text-sm text-stone-500 dark:text-stone-400">{dict.recurring.noPending}</p>
        ) : (
          <div className="space-y-2">
            {pendingRecurring.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#1C1815] border border-[#EAE2D7] dark:border-[#2A231F] px-4 py-3"
              >
                <div>
                  <div className="font-semibold text-sm text-stone-900 dark:text-stone-100">
                    {p.snapshot.type === 'transfer'
                      ? `${p.snapshot.walletName} → ${p.snapshot.destinationWalletName}`
                      : p.snapshot.categoryName}{' '}
                    <span className="font-bold tabular-nums ml-2">
                      {formatMoney(p.snapshot.amount, p.snapshot.walletCurrency, settings.language)}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    {dict.recurring.dueDate}: {formatIsoToDmy(p.dueDate)} • {p.snapshot.walletName}
                    {p.snapshot.note ? ` • ${p.snapshot.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSkip(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-[#342C26] px-3 py-1.5 text-xs font-medium"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>{dict.recurring.skip}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApprove(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#C85A32] hover:bg-[#B24B26] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{dict.recurring.approve}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rules List */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#EAE2D7] dark:border-[#2A231F] text-sm font-bold">
          {dict.recurring.rulesTitle}
        </div>
        <div className="divide-y divide-stone-100 dark:divide-[#2A231F]">
          {rules.length === 0 ? (
            <MonkeEmptyState title={dict.common.noData} />
          ) : (
            rules.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-stone-900 dark:text-stone-100">
                    [{dict.txTypes[r.type]}] {r.categoryName ?? `${r.walletName} → ${r.destinationWalletName}`}{' '}
                    •{' '}
                    <span className="tabular-nums font-bold">
                      {formatMoney(r.amount, settings.primaryCurrency, settings.language)}
                    </span>
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    {dict.frequencies[r.frequency]} • {dict.recurring.nextDueDate}: {formatIsoToDmy(r.nextDueDate)}
                    {r.note ? ` • ${r.note}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      r.isActive
                        ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                        : 'bg-stone-200 text-stone-600 dark:bg-[#2A231F] dark:text-stone-400'
                    }`}
                  >
                    {r.isActive ? dict.common.active : dict.common.paused}
                  </span>
                  <button
                    type="button"
                    title={dict.common.edit}
                    onClick={() => openEdit(r)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleRuleActive(r)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C]"
                  >
                    {r.isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRule(r.id)}
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
          <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold">
                {editingRule ? dict.recurring.editRule : dict.recurring.newRule}
              </h2>
              {editingRule && autoSaveStatus !== 'idle' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F7EFE5] dark:bg-[#2C211B] px-2.5 py-0.5 text-[11px] font-medium text-[#B24B26] dark:text-[#F0926E]">
                  {autoSaveStatus === 'saved' && <Check className="h-3 w-3" />}
                  {autoSaveStatus === 'saving' ? dict.common.autoSaving : dict.common.autoSaved}
                </span>
              )}
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-[#26201C]">
                {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={`rounded-lg py-1.5 text-xs font-semibold ${
                      type === t ? 'bg-[#C85A32] text-white' : 'text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    {dict.txTypes[t]}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{dict.transactions.amount}</label>
                <QuickAmountInput
                  value={amount}
                  onChange={setAmount}
                  currency={selectedWallet?.currency ?? settings.primaryCurrency}
                  language={settings.language}
                  autoFocus
                  hint={dict.transactions.amountHint}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.transactions.wallet}</label>
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    {activeWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                {type === 'transfer' ? (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      {dict.transactions.toWallet}
                    </label>
                    <select
                      value={destWalletId}
                      onChange={(e) => setDestWalletId(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                    >
                      {activeWallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium mb-1">
                      {dict.transactions.category}
                    </label>
                    <CategoryMultiSelect
                      categories={filteredCategories}
                      selectedIds={categoryIds}
                      onChange={setCategoryIds}
                      errorText={dict.transactions.selectAtLeastOneCategory}
                    />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {dict.recurring.frequency}
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    <option value="daily">{dict.frequencies.daily}</option>
                    <option value="weekly">{dict.frequencies.weekly}</option>
                    <option value="monthly">{dict.frequencies.monthly}</option>
                    <option value="yearly">{dict.frequencies.yearly}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {dict.recurring.nextDueDate}
                  </label>
                  <DateInput
                    value={nextDueDate}
                    onChange={setNextDueDate}
                    onValidityChange={(valid) => setNextDueDateValid(valid)}
                    invalidErrorText={dict.transactions.invalidDate}
                    ariaLabel={dict.recurring.nextDueDate}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{dict.transactions.note}</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleCloseModal()}
                  className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
                >
                  {editingRule ? dict.common.close : dict.common.cancel}
                </button>
                {!editingRule && (
                  <button
                    type="submit"
                    className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
                  >
                    {dict.common.add}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
