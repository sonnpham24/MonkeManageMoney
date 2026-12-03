import React, { useState } from 'react';
import { KeyRound, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeBrandIcon } from './MonkeBrand';

export function PinLockScreen() {
  const { dict, unlockWithPin, unlockWithRecovery, factoryResetApp } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const ok = await unlockWithPin(pin);
    if (!ok) {
      setError(dict.pinLock.wrongPin);
      setPin('');
    }
  };

  const handleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4,6}$/.test(newPin)) {
      setError(dict.settings.pinFormat);
      return;
    }
    const ok = await unlockWithRecovery(recoveryCode, newPin);
    if (!ok) {
      setError(dict.pinLock.wrongRecoveryCode);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FBF9F5] dark:bg-[#14110F] px-4">
      <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-8 shadow-xl">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="mb-3">
            {recoveryMode ? (
              <div className="h-14 w-14 rounded-2xl bg-[#C85A32]/15 text-[#C85A32] dark:text-[#F0926E] flex items-center justify-center">
                <KeyRound className="h-7 w-7" />
              </div>
            ) : (
              <MonkeBrandIcon size={64} />
            )}
          </div>
          <div className="text-[11px] font-bold tracking-widest uppercase text-[#B24B26] dark:text-[#F0926E] mb-1">
            MonkeManageMoney
          </div>
          <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
            {recoveryMode ? dict.pinLock.recoveryTitle : dict.pinLock.title}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            {dict.pinLock.subtitle}
          </p>
        </div>

        {!recoveryMode ? (
          <form onSubmit={handleUnlock} className="space-y-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full text-center tracking-[0.6em] text-2xl font-bold rounded-xl border border-stone-300 dark:border-[#342C26] bg-stone-50 dark:bg-[#14110F] px-4 py-3 text-stone-900 dark:text-stone-100 focus:border-[#C85A32] focus:outline-none focus:ring-2 focus:ring-[#C85A32]/20"
            />
            {error && <p className="text-sm text-center text-rose-600 dark:text-rose-400">{error}</p>}
            <button
              type="submit"
              disabled={pin.length < 4}
              className="w-full rounded-xl bg-[#C85A32] hover:bg-[#B24B26] active:scale-[0.98] disabled:opacity-50 text-white font-semibold py-2.5 transition-all"
            >
              {dict.pinLock.unlock}
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setRecoveryMode(true);
              }}
              className="w-full text-sm text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 py-1"
            >
              {dict.pinLock.forgotPin}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRecovery} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                {dict.pinLock.recoveryCodeLabel}
              </label>
              <input
                type="text"
                autoFocus
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX-XXXX"
                className="w-full font-mono uppercase rounded-lg border border-stone-300 dark:border-[#342C26] bg-stone-50 dark:bg-[#14110F] px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
                {dict.pinLock.newPinLabel}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-lg border border-stone-300 dark:border-[#342C26] bg-stone-50 dark:bg-[#14110F] px-3 py-2 text-sm text-stone-900 dark:text-stone-100"
              />
            </div>
            {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setRecoveryMode(false);
                }}
                className="flex-1 rounded-lg border border-stone-300 dark:border-[#342C26] py-2 text-sm font-medium text-stone-700 dark:text-stone-200"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#C85A32] hover:bg-[#B24B26] text-white py-2 text-sm font-semibold"
              >
                {dict.pinLock.resetPinBtn}
              </button>
            </div>

            <div className="pt-4 border-t border-[#EAE2D7] dark:border-[#2A231F]">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full flex items-center justify-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 dark:text-rose-400"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{dict.pinLock.factoryResetBtn}</span>
                </button>
              ) : (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-center space-y-2">
                  <p className="text-xs text-rose-700 dark:text-rose-300">
                    {dict.pinLock.factoryResetConfirm}
                  </p>
                  <div className="flex gap-2 justify-center">
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="px-3 py-1 text-xs rounded border border-stone-300 dark:border-[#24362D]"
                    >
                      {dict.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void factoryResetApp()}
                      className="px-3 py-1 text-xs rounded bg-rose-600 text-white font-semibold"
                    >
                      {dict.common.confirm}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
