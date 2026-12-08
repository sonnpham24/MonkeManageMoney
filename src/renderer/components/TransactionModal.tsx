import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QuickAmountInput } from './QuickAmountInput';
import { DateInput } from './DateInput';
import { CategoryMultiSelect } from './CategoryMultiSelect';
import { formatMoney, suggestTransferDestinationAmount } from '../../shared/currency';
import { normalizeCategoryIdList } from '../../shared/categoryUtils';
import { isValidIsoDate, isValidTimeStr, toLocalDateStr } from '../../shared/dateUtils';
import type { CategoryKind, SuggestionResult, TransactionType } from '../../shared/types';

export function TransactionModal() {
  const {
    dict,
    settings,
    wallets,
    categories,
    allTags,
    txModalState,
    closeTxModal,
    bumpDataVersion,
    notify,
  } = useApp();

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);
  const editing = txModalState.editing;
  const receiptDraft = txModalState.receiptDraft ?? null;
  const isDuplicate = Boolean(txModalState.duplicateMode);
  const isEditingExisting = Boolean(editing && !isDuplicate);

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState<number | null>(null);
  const [walletId, setWalletId] = useState<number>(0);
  const [destWalletId, setDestWalletId] = useState<number>(0);
  const [destAmount, setDestAmount] = useState<number | null>(null);
  const [destAmountEdited, setDestAmountEdited] = useState<boolean>(false);
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [dateStr, setDateStr] = useState<string>(toLocalDateStr(new Date()));
  const [dateValid, setDateValid] = useState<boolean>(true);
  const [timeStr, setTimeStr] = useState<string>('09:00');
  const [note, setNote] = useState<string>('');
  const [tagsText, setTagsText] = useState<string>('');
  const [suggestion, setSuggestion] = useState<SuggestionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const wasOpenRef = useRef(false);
  const readyForAutoSaveRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filteredCategories = useMemo(
    () =>
      categories.filter(
        (c) => !c.isArchived && c.kind === (type === 'income' ? 'income' : 'expense'),
      ),
    [categories, type],
  );

  const buildPayload = useCallback(() => {
    if (!amount || amount <= 0 || !walletId) return null;
    if (!dateValid || !isValidIsoDate(dateStr) || !isValidTimeStr(timeStr)) return null;
    if (type === 'transfer') {
      if (!destWalletId || destWalletId === walletId || !destAmount || destAmount <= 0) return null;
    } else if (categoryIds.length === 0) {
      return null;
    }
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      type,
      amount,
      walletId,
      destinationWalletId: type === 'transfer' ? destWalletId : null,
      destinationAmount: type === 'transfer' ? destAmount : null,
      categoryId: type === 'transfer' ? null : (categoryIds[0] ?? null),
      categoryIds: type === 'transfer' ? [] : categoryIds,
      occurredAt: `${dateStr}T${timeStr}`,
      note: note.trim(),
      tags,
    };
  }, [amount, walletId, type, destWalletId, destAmount, categoryIds, dateStr, dateValid, timeStr, note, tagsText]);

  useEffect(() => {
    if (!txModalState.open) {
      wasOpenRef.current = false;
      readyForAutoSaveRef.current = false;
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    readyForAutoSaveRef.current = false;

    setError(null);
    setSuggestion(null);
    setAutoSaveStatus('idle');

    if (editing) {
      const initDate = isDuplicate ? toLocalDateStr(new Date()) : editing.occurredAt.slice(0, 10);
      const initTime = isDuplicate
        ? `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`
        : editing.occurredAt.slice(11, 16) || '09:00';
      const initTagsText = editing.tags.join(', ');

      const initCatIds = normalizeCategoryIdList(editing.categoryIds, editing.categoryId);
      setType(editing.type);
      setAmount(editing.amount);
      setWalletId(editing.walletId);
      setDestWalletId(editing.destinationWalletId ?? 0);
      setDestAmount(editing.destinationAmount);
      setDestAmountEdited(true);
      setCategoryIds(editing.type === 'transfer' ? [] : initCatIds);
      setDateStr(initDate);
      setDateValid(isValidIsoDate(initDate));
      setTimeStr(initTime);
      setNote(editing.note);
      setTagsText(initTagsText);

      lastSavedSignatureRef.current = JSON.stringify({
        type: editing.type,
        amount: editing.amount,
        walletId: editing.walletId,
        destinationWalletId: editing.type === 'transfer' ? (editing.destinationWalletId ?? null) : null,
        destinationAmount: editing.type === 'transfer' ? editing.destinationAmount : null,
        categoryId: editing.type === 'transfer' ? null : (initCatIds[0] ?? null),
        categoryIds: editing.type === 'transfer' ? [] : initCatIds,
        occurredAt: `${initDate}T${initTime}`,
        note: editing.note.trim(),
        tags: editing.tags,
      });

      setTimeout(() => {
        readyForAutoSaveRef.current = true;
      }, 0);
    } else if (receiptDraft) {
      const initDate = receiptDraft.occurredAt.slice(0, 10);
      const initTime = receiptDraft.occurredAt.slice(11, 16) || '09:00';
      const defaultWallet =
        receiptDraft.walletId ?? settings.defaultReceiptWalletId ?? activeWallets[0]?.id ?? 0;
      const validCats = categories.filter(
        (c) => !c.isArchived && c.kind === receiptDraft.type,
      );
      const preselectedCats = receiptDraft.categoryIds.filter((cid) =>
        validCats.some((c) => c.id === cid),
      );
      setType(receiptDraft.type);
      setAmount(receiptDraft.amount > 0 ? receiptDraft.amount : null);
      setWalletId(defaultWallet);
      setDestWalletId(activeWallets.find((w) => w.id !== defaultWallet)?.id ?? 0);
      setDestAmount(null);
      setDestAmountEdited(false);
      setCategoryIds(
        preselectedCats.length > 0
          ? preselectedCats
          : validCats[0]?.id
            ? [validCats[0].id]
            : [],
      );
      setDateStr(isValidIsoDate(initDate) ? initDate : toLocalDateStr(new Date()));
      setDateValid(true);
      setTimeStr(isValidTimeStr(initTime) ? initTime : '09:00');
      setNote(receiptDraft.note);
      setTagsText(receiptDraft.tags.join(', '));
    } else {
      const now = new Date();
      setType('expense');
      setAmount(null);
      const firstWallet = activeWallets[0]?.id ?? 0;
      const secondWallet = activeWallets[1]?.id ?? 0;
      setWalletId(firstWallet);
      setDestWalletId(secondWallet);
      setDestAmount(null);
      setDestAmountEdited(false);
      const firstExpCat = categories.find((c) => !c.isArchived && c.kind === 'expense')?.id;
      setCategoryIds(firstExpCat ? [firstExpCat] : []);
      setDateStr(toLocalDateStr(now));
      setDateValid(true);
      setTimeStr(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      );
      setNote('');
      setTagsText('');
    }
  }, [txModalState.open, editing, receiptDraft, isDuplicate, activeWallets, categories, settings.defaultReceiptWalletId]);

  useEffect(() => {
    if (type === 'transfer') return;
    const validIds = categoryIds.filter((id) => filteredCategories.some((c) => c.id === id));
    if (validIds.length !== categoryIds.length) {
      setCategoryIds(
        validIds.length > 0
          ? validIds
          : filteredCategories[0]?.id
            ? [filteredCategories[0].id]
            : [],
      );
    } else if (categoryIds.length === 0 && !isEditingExisting && !wasOpenRef.current) {
      if (filteredCategories[0]?.id) setCategoryIds([filteredCategories[0].id]);
    }
  }, [type, filteredCategories, categoryIds, isEditingExisting]);

  const sourceWallet =
    activeWallets.find((w) => w.id === walletId) ?? wallets.find((w) => w.id === walletId);
  const destWallet =
    activeWallets.find((w) => w.id === destWalletId) ?? wallets.find((w) => w.id === destWalletId);

  const suggestedDestAmount = useMemo(() => {
    if (type !== 'transfer' || !amount || !sourceWallet || !destWallet) return null;
    return suggestTransferDestinationAmount(
      amount,
      sourceWallet.exchangeRate,
      destWallet.exchangeRate,
      destWallet.currency,
    );
  }, [type, amount, sourceWallet, destWallet]);

  useEffect(() => {
    if (type === 'transfer' && !destAmountEdited && suggestedDestAmount != null) {
      setDestAmount(suggestedDestAmount);
    }
  }, [type, destAmountEdited, suggestedDestAmount]);

  // Auto-save whenever editing an existing transaction
  useEffect(() => {
    if (!txModalState.open || !isEditingExisting || !editing || !readyForAutoSaveRef.current) {
      return;
    }
    const payload = buildPayload();
    if (!payload) return;
    const signature = JSON.stringify(payload);
    if (signature === lastSavedSignatureRef.current) return;

    setAutoSaveStatus('saving');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = setTimeout(() => {
      void window.api.transactions
        .update({ ...payload, id: editing.id })
        .then(() => {
          lastSavedSignatureRef.current = signature;
          setAutoSaveStatus('saved');
          setError(null);
          bumpDataVersion();
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Failed to save');
          setAutoSaveStatus('idle');
        });
    }, 320);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [txModalState.open, isEditingExisting, editing, buildPayload, bumpDataVersion]);

  // Smart category/tag suggestion on new transaction
  useEffect(() => {
    if (!txModalState.open || type === 'transfer' || isEditingExisting) return;
    const trimmed = note.trim();
    if (trimmed.length < 2) {
      setSuggestion(null);
      return;
    }
    const timer = setTimeout(() => {
      void window.api.transactions
        .suggest(trimmed, type as CategoryKind)
        .then((res) => {
          if (res.categoryId || res.tags.length > 0) {
            setSuggestion(res);
          } else {
            setSuggestion(null);
          }
        })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [note, type, txModalState.open, isEditingExisting]);

  if (!txModalState.open) return null;

  const handleCloseWithFlush = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (isEditingExisting && editing) {
      const payload = buildPayload();
      if (payload && JSON.stringify(payload) !== lastSavedSignatureRef.current) {
        try {
          await window.api.transactions.update({ ...payload, id: editing.id });
          bumpDataVersion();
        } catch {
          // ignore flush error
        }
      }
    }
    closeTxModal();
  };

  const applySuggestion = () => {
    if (!suggestion) return;
    const nextCats = normalizeCategoryIdList(suggestion.categoryIds, suggestion.categoryId);
    if (nextCats.length > 0) setCategoryIds(nextCats);
    if (suggestion.tags.length > 0) {
      setTagsText(suggestion.tags.join(', '));
    }
    setSuggestion(null);
  };

  const toggleTagChip = (tag: string) => {
    const existing = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    if (existing.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setTagsText(existing.filter((t) => t.toLowerCase() !== tag.toLowerCase()).join(', '));
    } else {
      setTagsText([...existing, tag].join(', '));
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditingExisting) {
      await handleCloseWithFlush();
      return;
    }
    setError(null);

    if (!amount || amount <= 0) {
      setError(dict.transactions.amountPositive);
      return;
    }
    if (!walletId) {
      setError('Wallet is required');
      return;
    }
    if (type === 'transfer') {
      if (!destWalletId || destWalletId === walletId) {
        setError(dict.transactions.mustSelectDifferentWallet);
        return;
      }
      if (!destAmount || destAmount <= 0) {
        setError(dict.transactions.amountPositive);
        return;
      }
    } else if (categoryIds.length === 0) {
      setError(dict.transactions.selectAtLeastOneCategory);
      return;
    }
    if (!dateValid || !isValidIsoDate(dateStr)) {
      setError(dict.transactions.invalidDate);
      return;
    }
    if (!isValidTimeStr(timeStr)) {
      setError(dict.transactions.invalidTime);
      return;
    }

    const payload = buildPayload();
    if (!payload) return;

    setSubmitting(true);
    try {
      if (receiptDraft) {
        await window.api.receipts.approve(receiptDraft.id, payload);
        bumpDataVersion();
        notify(dict.receipts.approvedToast);
        closeTxModal();
      } else {
        await window.api.transactions.create(payload);
        bumpDataVersion();
        notify(dict.common.add);
        closeTxModal();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSubmitting(false);
    }
  };

  const suggestedCatNames = normalizeCategoryIdList(suggestion?.categoryIds, suggestion?.categoryId)
    .map((id) => categories.find((c) => c.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  const suggestedCatName = suggestedCatNames.length > 0 ? suggestedCatNames.join(', ') : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
      <div className="monke-modal-enter w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE2D7] dark:border-[#2A231F]">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {isEditingExisting ? dict.transactions.editTitle : dict.transactions.newTitle}
            </h2>
            {isEditingExisting && autoSaveStatus !== 'idle' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F7EFE5] dark:bg-[#2C211B] px-2.5 py-0.5 text-[11px] font-medium text-[#B24B26] dark:text-[#F0926E]">
                {autoSaveStatus === 'saved' && <Check className="h-3 w-3" />}
                {autoSaveStatus === 'saving' ? dict.common.autoSaving : dict.common.autoSaved}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleCloseWithFlush()}
            aria-label={dict.common.close}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 dark:hover:bg-[#26201C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleCreateSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Type Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-[#26201C]">
            {(['expense', 'income', 'transfer'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  type === t
                    ? t === 'expense'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : t === 'income'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'bg-[#C85A32] text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
                }`}
              >
                {dict.txTypes[t]}
              </button>
            ))}
          </div>

          {/* Amount */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500 dark:text-stone-400 mb-1">
              {dict.transactions.amount}
            </label>
            <QuickAmountInput
              value={amount}
              onChange={setAmount}
              currency={sourceWallet?.currency ?? settings.primaryCurrency}
              language={settings.language}
              autoFocus
              hint={dict.transactions.amountHint}
            />
          </div>

          {/* Wallets & Category */}
          {type === 'transfer' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                    {dict.transactions.fromWallet}
                  </label>
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    {activeWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.currency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                    {dict.transactions.toWallet}
                  </label>
                  <select
                    value={destWalletId}
                    onChange={(e) => {
                      setDestWalletId(Number(e.target.value));
                      setDestAmountEdited(false);
                    }}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    <option value={0}>--</option>
                    {activeWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-300">
                    {dict.transactions.destinationAmount}
                  </label>
                  {suggestedDestAmount != null && destWallet && (
                    <button
                      type="button"
                      onClick={() => {
                        setDestAmount(suggestedDestAmount);
                        setDestAmountEdited(false);
                      }}
                      className="text-xs text-[#C85A32] hover:underline dark:text-[#F0926E]"
                    >
                      {dict.transactions.suggestedAmount}:{' '}
                      {formatMoney(suggestedDestAmount, destWallet.currency, settings.language)}
                    </button>
                  )}
                </div>
                <QuickAmountInput
                  value={destAmount}
                  onChange={(val) => {
                    setDestAmount(val);
                    setDestAmountEdited(true);
                  }}
                  currency={destWallet?.currency ?? settings.primaryCurrency}
                  language={settings.language}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                  {dict.transactions.wallet}
                </label>
                <select
                  value={walletId}
                  onChange={(e) => setWalletId(Number(e.target.value))}
                  className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.currency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1.5">
                  {dict.transactions.category}
                </label>
                <CategoryMultiSelect
                  categories={filteredCategories}
                  selectedIds={categoryIds}
                  onChange={setCategoryIds}
                  errorText={dict.transactions.selectAtLeastOneCategory}
                />
              </div>
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                {dict.transactions.date}
              </label>
              <DateInput
                value={dateStr}
                onChange={setDateStr}
                onValidityChange={(valid) => setDateValid(valid)}
                invalidErrorText={dict.transactions.invalidDate}
                ariaLabel={dict.transactions.date}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                {dict.transactions.time}
              </label>
              <input
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                required
                className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Transaction Name + Smart Suggestion */}
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
              {dict.transactions.note}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="..."
              className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
            />
            {suggestion && (suggestedCatName || suggestion.tags.length > 0) && (
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-[#F7EFE5] dark:bg-[#2A201B] border border-[#E6CBB9] dark:border-[#4A3227] px-3 py-1.5 text-xs">
                <div className="flex items-center gap-1.5 text-[#9E3E1B] dark:text-[#F0926E]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {suggestedCatName}
                    {suggestion.tags.length > 0 ? ` • #${suggestion.tags.join(' #')}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={applySuggestion}
                  className="font-semibold text-[#9E3E1B] dark:text-[#F0926E] hover:underline shrink-0"
                >
                  {dict.transactions.applySuggestion}
                </button>
              </div>
            )}
          </div>

          {/* Tags */}
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
              {dict.transactions.tags}
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder={dict.transactions.tagsPlaceholder}
              className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
            />
            {allTags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {allTags.slice(0, 10).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTagChip(tag)}
                    className="rounded-md bg-stone-100 hover:bg-stone-200 dark:bg-[#26201C] dark:hover:bg-[#342C26] px-2 py-0.5 text-xs text-stone-700 dark:text-stone-300"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleCloseWithFlush()}
              className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-[#26201C]"
            >
              {isEditingExisting ? dict.common.close : dict.common.cancel}
            </button>
            {!isEditingExisting && (
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] disabled:opacity-50 px-5 py-2 text-sm font-semibold text-white"
              >
                {dict.common.add}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
