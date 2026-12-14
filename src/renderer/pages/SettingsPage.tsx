import React, { useState } from 'react';
import { Download, Info, Keyboard, Lock, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SUPPORTED_CURRENCIES } from '../../shared/currency';
import type { Language, ThemeMode } from '../../shared/types';

export function SettingsPage() {
  const {
    dict,
    settings,
    wallets,
    updateAppSettings,
    refreshAll,
    factoryResetApp,
    updaterState,
    reopenUpdateModal,
    notify,
  } = useApp();

  const [pinModal, setPinModal] = useState<'enable' | 'disable' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    if (!/^\d{4,6}$/.test(pinInput)) {
      setPinError(dict.settings.pinFormat);
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError(dict.settings.pinMismatch);
      return;
    }
    const res = await window.api.pin.enable(pinInput);
    setRecoveryCode(res.recoveryCode);
    setPinInput('');
    setPinConfirm('');
    await refreshAll();
  };

  const handleDisablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const ok = await window.api.pin.disable(pinInput);
    if (!ok) {
      setPinError(dict.pinLock.wrongPin);
      return;
    }
    setPinModal(null);
    setPinInput('');
    await refreshAll();
    notify(dict.settings.disablePin);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
        {dict.settings.title}
      </h1>

      {/* General Settings */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {dict.settings.language}
            </label>
            <select
              value={settings.language}
              onChange={(e) => void updateAppSettings({ language: e.target.value as Language })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">English</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              {dict.settings.primaryCurrency}
            </label>
            <select
              value={settings.primaryCurrency}
              onChange={(e) => void updateAppSettings({ primaryCurrency: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {settings.language === 'vi' ? c.labelVi : c.labelEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            {dict.receipts.defaultWalletLabel}
          </label>
          <select
            value={settings.defaultReceiptWalletId ?? ''}
            onChange={(e) => {
              const val = e.target.value ? Number(e.target.value) : null;
              void updateAppSettings({ defaultReceiptWalletId: val });
            }}
            className="w-full sm:w-1/2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">{dict.receipts.noneWalletOption}</option>
            {wallets
              .filter((w) => !w.isArchived)
              .map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.currency})
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            {dict.settings.theme}
          </label>
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(['light', 'dark'] as ThemeMode[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => void updateAppSettings({ theme: t })}
                className={`rounded-lg px-4 py-1.5 text-sm font-medium ${
                  settings.theme === t
                    ? 'bg-white dark:bg-slate-700 shadow-xs text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t === 'light' ? dict.settings.themeLight : dict.settings.themeDark}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Security PIN */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#F7EFE5] dark:bg-[#2C211B] text-[#C85A32] flex items-center justify-center">
            {settings.pinEnabled ? <ShieldCheck className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {dict.settings.security}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {dict.settings.pinEnabled}:{' '}
              <strong>{settings.pinEnabled ? 'ON' : 'OFF'}</strong>
            </div>
          </div>
        </div>

        {settings.pinEnabled ? (
          <button
            type="button"
            onClick={() => {
              setPinInput('');
              setPinError(null);
              setPinModal('disable');
            }}
            className="rounded-xl border border-rose-500 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 px-4 py-2 text-sm font-semibold"
          >
            {dict.settings.disablePin}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPinInput('');
              setPinConfirm('');
              setPinError(null);
              setRecoveryCode(null);
              setPinModal('enable');
            }}
            className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            {dict.settings.enablePin}
          </button>
        )}
      </div>

      {/* Version & Updates */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#F7EFE5] dark:bg-[#2C211B] text-[#C85A32] flex items-center justify-center">
            <RefreshCw
              className={`h-5 w-5 ${updaterState.status === 'checking' ? 'animate-spin' : ''}`}
            />
          </div>
          <div>
            <div className="text-sm font-bold text-stone-900 dark:text-stone-100">
              {dict.updater.title}
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {dict.updater.currentVersion}: <strong>v{updaterState.currentVersion}</strong>
              {updaterState.status === 'not-available' && ` • ${dict.updater.upToDate}`}
              {updaterState.status === 'not-packaged' && ` • ${dict.updater.notPackaged}`}
              {updaterState.status === 'available' &&
                ` • ${dict.updater.availableTitle}: v${updaterState.availableVersion}`}
              {updaterState.status === 'downloading' &&
                ` • ${dict.updater.downloading} (${updaterState.downloadPercent}%)`}
              {updaterState.status === 'downloaded' && ` • ${dict.updater.downloadedTitle}`}
              {updaterState.errorMessage === 'INSTALL_PERMISSION_REQUIRED'
                ? ` • ${dict.updater.androidPermissionHint}`
                : updaterState.status === 'error' &&
                  updaterState.errorMessage &&
                  ` • ${dict.updater.errorPrefix}: ${updaterState.errorMessage}`}
            </div>
          </div>
        </div>

        {updaterState.status === 'available' ? (
          <button
            type="button"
            onClick={() => {
              reopenUpdateModal();
              void window.api.updater.downloadUpdate();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <Download className="h-4 w-4" />
            <span>{dict.updater.downloadBtn}</span>
          </button>
        ) : updaterState.status === 'downloaded' ? (
          <button
            type="button"
            onClick={() => void window.api.updater.installUpdate()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <RefreshCw className="h-4 w-4" />
            <span>{dict.updater.restartInstallBtn}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={updaterState.status === 'checking' || updaterState.status === 'downloading'}
            onClick={async () => {
              const st = await window.api.updater.checkForUpdates();
              if (st.status === 'available' || st.status === 'downloaded') {
                reopenUpdateModal();
              }
            }}
            className="rounded-xl border border-stone-300 dark:border-[#342C26] hover:bg-stone-50 dark:hover:bg-[#26201C] disabled:opacity-50 px-4 py-2 text-sm font-semibold"
          >
            {updaterState.status === 'checking' ? dict.updater.checking : dict.updater.checkBtn}
          </button>
        )}
      </div>

      {/* Keyboard Shortcuts */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Keyboard className="h-4 w-4 text-stone-500" />
          <span>{dict.settings.shortcutsTitle}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 flex items-center justify-between">
            <span>{dict.common.addQuick}</span>
            <kbd className="rounded bg-white dark:bg-[#14110F] border border-[#EAE2D7] dark:border-[#342C26] px-1.5 py-0.5 font-mono">
              Ctrl+N
            </kbd>
          </div>
          <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 flex items-center justify-between">
            <span>{dict.common.search}</span>
            <kbd className="rounded bg-white dark:bg-[#14110F] border border-[#EAE2D7] dark:border-[#342C26] px-1.5 py-0.5 font-mono">
              Ctrl+F
            </kbd>
          </div>
          <div className="rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] px-3 py-2 flex items-center justify-between">
            <span>{dict.common.close}</span>
            <kbd className="rounded bg-white dark:bg-[#14110F] border border-[#EAE2D7] dark:border-[#342C26] px-1.5 py-0.5 font-mono">
              Esc
            </kbd>
          </div>
        </div>
      </div>

      {/* Factory Reset (Testing / Fresh Start) */}
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/50 dark:bg-rose-950/20 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <RotateCcw className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-rose-900 dark:text-rose-200">
              {dict.settings.resetDataTitle}
            </span>
            <span
              title={dict.settings.resetDataDesc}
              className="text-rose-600/80 dark:text-rose-300/80 cursor-help"
            >
              <Info className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
        <button
          type="button"
          title={dict.settings.resetDataDesc}
          onClick={() => setConfirmResetOpen(true)}
          className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white shrink-0"
        >
          {dict.settings.resetDataBtn}
        </button>
      </div>

      {/* Confirm Factory Reset Modal */}
      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
          <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {dict.settings.resetConfirmTitle}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              {dict.settings.resetConfirmMsg}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetOpen(false)}
                className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={async () => {
                  setResetting(true);
                  try {
                    await factoryResetApp();
                    setConfirmResetOpen(false);
                    notify(dict.settings.resetSuccess);
                  } finally {
                    setResetting(false);
                  }
                }}
                className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 px-4 py-2 text-sm font-semibold text-white"
              >
                {dict.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PIN Modal */}
      {pinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            {recoveryCode ? (
              <div className="space-y-4 text-center">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {dict.settings.recoveryCodeTitle}
                </h2>
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-lg p-3">
                  {dict.settings.recoveryCodeWarning}
                </p>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 py-3 px-4 font-mono text-lg font-bold tracking-widest select-all">
                  {recoveryCode}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecoveryCode(null);
                    setPinModal(null);
                  }}
                  className="w-full rounded-xl bg-[#C85A32] hover:bg-[#B24B26] py-2.5 text-sm font-semibold text-white"
                >
                  {dict.settings.iSavedRecoveryCode}
                </button>
              </div>
            ) : pinModal === 'enable' ? (
              <form onSubmit={handleEnablePin} className="space-y-4">
                <h2 className="text-lg font-bold">{dict.settings.enablePin}</h2>
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.settings.enterPin}</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    {dict.settings.confirmPin}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinConfirm}
                    onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPinModal(null)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
                  >
                    {dict.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
                  >
                    {dict.common.save}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleDisablePin} className="space-y-4">
                <h2 className="text-lg font-bold">{dict.settings.disablePin}</h2>
                <div>
                  <label className="block text-xs font-medium mb-1">{dict.settings.enterPin}</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                {pinError && <p className="text-xs text-red-600">{pinError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPinModal(null)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm"
                  >
                    {dict.common.cancel}
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white"
                  >
                    {dict.common.confirm}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

