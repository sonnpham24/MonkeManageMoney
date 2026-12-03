import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Check, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QuickAmountInput } from '../components/QuickAmountInput';
import { SUPPORTED_CURRENCIES, formatMoney, toPrimaryCurrency } from '../../shared/currency';
import type { Wallet } from '../../shared/types';

export function WalletsPage() {
  const { dict, settings, wallets, bumpDataVersion, notify } = useApp();
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Wallet | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState('cash');
  const [currency, setCurrency] = useState(settings.primaryCurrency);
  const [exchangeRate, setExchangeRate] = useState('1');
  const [balanceInput, setBalanceInput] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const readyRef = useRef(false);
  const lastSavedRef = useRef('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const visibleWallets = showArchived ? wallets : wallets.filter((w) => !w.isArchived);

  const buildEditPayload = useCallback(() => {
    if (!editing) return null;
    const rate = Number(exchangeRate);
    if (!name.trim() || !Number.isFinite(rate) || rate <= 0 || balanceInput == null) {
      return null;
    }
    return {
      id: editing.id,
      name: name.trim(),
      type,
      currency,
      exchangeRate: rate,
      currentBalance: balanceInput,
    };
  }, [editing, name, type, currency, exchangeRate, balanceInput]);

  const openCreate = () => {
    readyRef.current = false;
    setEditing(null);
    setName('');
    setType('cash');
    setCurrency(settings.primaryCurrency);
    setExchangeRate('1');
    setBalanceInput(0);
    setError(null);
    setAutoSaveStatus('idle');
    setModalOpen(true);
  };

  const openEdit = (w: Wallet) => {
    readyRef.current = false;
    setEditing(w);
    setName(w.name);
    setType(w.type);
    setCurrency(w.currency);
    setExchangeRate(String(w.exchangeRate));
    setBalanceInput(w.currentBalance);
    setError(null);
    setAutoSaveStatus('idle');
    lastSavedRef.current = JSON.stringify({
      id: w.id,
      name: w.name.trim(),
      type: w.type,
      currency: w.currency,
      exchangeRate: w.exchangeRate,
      currentBalance: w.currentBalance,
    });
    setModalOpen(true);
    setTimeout(() => {
      readyRef.current = true;
    }, 0);
  };

  useEffect(() => {
    if (!modalOpen || !editing || !readyRef.current) return;
    const payload = buildEditPayload();
    if (!payload) return;
    const sig = JSON.stringify(payload);
    if (sig === lastSavedRef.current) return;

    setAutoSaveStatus('saving');
    if (timerRef.current) clearTimeout(timerRef.current);

    timerRef.current = setTimeout(() => {
      void window.api.wallets
        .update(payload)
        .then(() => {
          lastSavedRef.current = sig;
          setAutoSaveStatus('saved');
          setError(null);
          bumpDataVersion();
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Error');
          setAutoSaveStatus('idle');
        });
    }, 320);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [modalOpen, editing, buildEditPayload, bumpDataVersion]);

  const handleCloseModal = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (editing) {
      const payload = buildEditPayload();
      if (payload && JSON.stringify(payload) !== lastSavedRef.current) {
        try {
          await window.api.wallets.update(payload);
          bumpDataVersion();
        } catch {
          // ignore
        }
      }
    }
    readyRef.current = false;
    setModalOpen(false);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editing) {
      await handleCloseModal();
      return;
    }
    setError(null);
    const rate = Number(exchangeRate);
    if (!name.trim() || !Number.isFinite(rate) || rate <= 0) {
      setError('Invalid wallet name or exchange rate');
      return;
    }

    try {
      await window.api.wallets.create({
        name: name.trim(),
        type,
        currency,
        exchangeRate: rate,
        initialBalance: balanceInput ?? 0,
      });
      setModalOpen(false);
      bumpDataVersion();
      notify(dict.common.add);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleArchive = async (w: Wallet, archived: boolean) => {
    await window.api.wallets.archive(w.id, archived);
    bumpDataVersion();
    notify(archived ? dict.common.archive : dict.common.restore);
  };

  const handleRemove = async (w: Wallet) => {
    const res = await window.api.wallets.remove(w.id);
    if (res.action === 'must_archive') {
      notify(dict.wallets.archiveReason, 'info');
      return;
    }
    bumpDataVersion();
    notify(dict.common.delete);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
          {dict.wallets.title}
        </h1>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded"
            />
            <span>{dict.common.showArchived}</span>
          </label>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>{dict.wallets.newWallet}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visibleWallets.map((w) => {
          const hasTx = (w.transactionCount ?? 0) > 0;
          const primaryEquiv = toPrimaryCurrency(
            w.currentBalance,
            w.exchangeRate,
            settings.primaryCurrency,
          );
          return (
            <div
              key={w.id}
              className={`rounded-2xl border p-5 space-y-4 ${
                w.isArchived
                  ? 'border-[#EAE2D7] dark:border-[#2A231F] bg-stone-100/70 dark:bg-[#1C1815]/40 opacity-75'
                  : 'border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
                      {w.name}
                    </h3>
                    {w.isArchived && (
                      <span className="rounded bg-stone-200 dark:bg-[#2A231F] px-2 py-0.5 text-[11px] font-medium">
                        {dict.common.archived}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    {dict.wallets.types[w.type as keyof typeof dict.wallets.types] ?? w.type} •{' '}
                    {w.currency} (1 = {w.exchangeRate} {settings.primaryCurrency})
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={dict.common.edit}
                    onClick={() => openEdit(w)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-[#26201C]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  {w.isArchived ? (
                    <button
                      type="button"
                      title={dict.common.restore}
                      onClick={() => void handleArchive(w, false)}
                      className="p-1.5 rounded-lg text-[#C85A32] hover:bg-[#F7EFE5] dark:hover:bg-[#2C211B]"
                    >
                      <ArchiveRestore className="h-4 w-4" />
                    </button>
                  ) : hasTx ? (
                    <button
                      type="button"
                      title={dict.wallets.archiveReason}
                      onClick={() => void handleArchive(w, true)}
                      className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      title={dict.common.delete}
                      onClick={() => void handleRemove(w)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  {dict.wallets.currentBalance}
                </div>
                <div className="text-xl sm:text-2xl font-bold tabular-nums break-words text-stone-900 dark:text-stone-100 mt-0.5">
                  {formatMoney(w.currentBalance, w.currency, settings.language)}
                </div>
                {w.currency !== settings.primaryCurrency && (
                  <div className="text-xs text-stone-400 tabular-nums break-words mt-0.5">
                    ≈ {formatMoney(primaryEquiv, settings.primaryCurrency, settings.language)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
          <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                {editing ? dict.wallets.editWallet : dict.wallets.newWallet}
              </h2>
              {editing && autoSaveStatus !== 'idle' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F7EFE5] dark:bg-[#2C211B] px-2.5 py-0.5 text-[11px] font-medium text-[#B24B26] dark:text-[#F0926E]">
                  {autoSaveStatus === 'saved' && <Check className="h-3 w-3" />}
                  {autoSaveStatus === 'saving' ? dict.common.autoSaving : dict.common.autoSaved}
                </span>
              )}
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">{dict.wallets.name}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.wallets.type}</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    <option value="cash">{dict.wallets.types.cash}</option>
                    <option value="bank">{dict.wallets.types.bank}</option>
                    <option value="ewallet">{dict.wallets.types.ewallet}</option>
                    <option value="other">{dict.wallets.types.other}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.wallets.currency}</label>
                  <select
                    value={currency}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCurrency(next);
                      if (next === settings.primaryCurrency) setExchangeRate('1');
                    }}
                    className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium mb-1">
                  <span>{dict.wallets.exchangeRate}</span>
                  <span title={dict.wallets.exchangeRateHint} className="text-stone-400 cursor-help">
                    <Info className="h-3.5 w-3.5" />
                  </span>
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  required
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  title={dict.wallets.exchangeRateHint}
                  className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-white dark:bg-[#14110F] px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  {editing ? dict.wallets.currentBalance : dict.wallets.initialBalance}
                </label>
                <QuickAmountInput
                  value={balanceInput}
                  onChange={setBalanceInput}
                  currency={currency}
                  language={settings.language}
                  allowZero
                  allowNegative
                />
              </div>

              {error && <p className="text-xs text-rose-600">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleCloseModal()}
                  className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
                >
                  {editing ? dict.common.close : dict.common.cancel}
                </button>
                {!editing && (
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
