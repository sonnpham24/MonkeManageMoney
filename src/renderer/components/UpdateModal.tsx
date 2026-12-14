import { Download, RefreshCw, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeBrandIcon } from './MonkeBrand';

export function UpdateModal() {
  const { dict, isLocked, updaterState, updateModalDismissed, dismissUpdateModal } = useApp();

  if (isLocked || updateModalDismissed) return null;
  if (
    updaterState.status !== 'available' &&
    updaterState.status !== 'downloading' &&
    updaterState.status !== 'downloaded'
  ) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
      <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <MonkeBrandIcon size={40} />
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                {updaterState.status === 'downloaded'
                  ? dict.updater.downloadedTitle
                  : updaterState.status === 'downloading'
                    ? dict.updater.downloading
                    : dict.updater.availableTitle}
              </h2>
              {updaterState.availableVersion && (
                <div className="text-xs font-semibold text-[#C85A32] dark:text-[#F0926E]">
                  v{updaterState.currentVersion} → v{updaterState.availableVersion}
                </div>
              )}
            </div>
          </div>
          {updaterState.status !== 'downloading' && (
            <button
              type="button"
              onClick={dismissUpdateModal}
              aria-label={dict.common.close}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 dark:hover:bg-[#26201C]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {updaterState.status === 'available' && (
          <>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              {dict.updater.availableMsg}
            </p>
            {updaterState.releaseNotes && (
              <div className="max-h-32 overflow-y-auto rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] p-3 text-xs text-stone-600 dark:text-stone-300 whitespace-pre-line">
                {updaterState.releaseNotes}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={dismissUpdateModal}
                className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
              >
                {dict.updater.laterBtn}
              </button>
              <button
                type="button"
                onClick={() => void window.api.updater.downloadUpdate()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
              >
                <Download className="h-4 w-4" />
                <span>{dict.updater.downloadBtn}</span>
              </button>
            </div>
          </>
        )}

        {updaterState.status === 'downloading' && (
          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-[#26201C] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#C85A32] transition-all duration-200"
                style={{ width: `${updaterState.downloadPercent}%` }}
              />
            </div>
            <div className="text-right text-xs font-semibold tabular-nums text-stone-500">
              {updaterState.downloadPercent}%
            </div>
          </div>
        )}

        {updaterState.status === 'downloaded' && (
          <>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              {dict.updater.downloadedMsg}
            </p>
            {updaterState.errorMessage === 'INSTALL_PERMISSION_REQUIRED' && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                {dict.updater.androidPermissionHint}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={dismissUpdateModal}
                className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
              >
                {dict.updater.laterBtn}
              </button>
              <button
                type="button"
                onClick={() => void window.api.updater.installUpdate()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{dict.updater.restartInstallBtn}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

