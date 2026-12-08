import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ImagePlus,
  Loader2,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MonkeEmptyState } from '../components/MonkeBrand';
import { formatMoney } from '../../shared/currency';
import { formatIsoDateTimeToDmy } from '../../shared/dateUtils';
import type { PendingReceipt } from '../../shared/types';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function ReceiptQueuePage() {
  const {
    dict,
    settings,
    wallets,
    pendingReceipts,
    openApproveReceiptModal,
    updateAppSettings,
    bumpDataVersion,
    notify,
  } = useApp();

  const [scanning, setScanning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeWallets = useMemo(() => wallets.filter((w) => !w.isArchived), [wallets]);
  const defaultWalletId = settings.defaultReceiptWalletId ?? '';

  const processFiles = useCallback(
    async (files: FileList | File[]) => {
      const imageFiles = Array.from(files).filter(
        (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp)$/i.test(f.name),
      );
      if (imageFiles.length === 0) return;

      setScanning(true);
      let added = 0;
      let duplicated = 0;
      try {
        for (const file of imageFiles) {
          const dataUrl = await readFileAsDataUrl(file);
          const ocr = await window.api.receipts.ocrImageDataUrl(dataUrl);
          const res = await window.api.receipts.createFromOcr({
            rawText: ocr.rawText,
            source: 'image_upload',
            type: ocr.parsed.type,
            amount: ocr.parsed.amount,
            occurredAt: ocr.parsed.occurredAt,
            note: ocr.parsed.note,
            referenceCode: ocr.parsed.referenceCode,
            fingerprint: ocr.parsed.fingerprint,
          });
          if (res.deduplicated) {
            duplicated++;
          } else {
            added++;
          }
        }
        bumpDataVersion();
        if (added > 0) {
          notify(dict.receipts.addedCount.replace('{count}', String(added)));
        } else if (duplicated > 0) {
          notify(dict.receipts.duplicateSkipped, 'info');
        }
      } catch (err) {
        notify(
          `${dict.receipts.scanFailed}${err instanceof Error ? `: ${err.message}` : ''}`,
          'error',
        );
      } finally {
        setScanning(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [bumpDataVersion, dict.receipts, notify],
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        e.preventDefault();
        void processFiles(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [processFiles]);

  const handleDiscard = async (receipt: PendingReceipt) => {
    await window.api.receipts.discard(receipt.id);
    bumpDataVersion();
    notify(dict.receipts.discardedToast, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {dict.receipts.title}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            {dict.receipts.subtitle}
          </p>
        </div>

        <div className="min-w-[220px]">
          <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
            {dict.receipts.defaultWalletLabel}
          </label>
          <select
            value={defaultWalletId}
            onChange={(e) => {
              const val = e.target.value ? Number(e.target.value) : null;
              void updateAppSettings({ defaultReceiptWalletId: val });
            }}
            className="w-full rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] px-3 py-2 text-sm text-stone-800 dark:text-stone-100"
          >
            <option value="">{dict.receipts.noneWalletOption}</option>
            {activeWallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.currency})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Upload / Dropzone / Clipboard Paste */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files?.length) {
            void processFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-5 flex flex-wrap items-center justify-between gap-4 transition-colors ${
          dragOver
            ? 'border-[#C85A32] bg-[#F7EFE5]/60 dark:bg-[#2C211B]/60'
            : 'border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-[#F7EFE5] dark:bg-[#2C211B] flex items-center justify-center shrink-0">
            {scanning ? (
              <Loader2 className="h-5 w-5 animate-spin text-[#C85A32] dark:text-[#F0926E]" />
            ) : (
              <ImagePlus className="h-5 w-5 text-[#C85A32] dark:text-[#F0926E]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              {scanning ? dict.receipts.scanning : dict.receipts.uploadBtn}
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {dict.receipts.pasteHint}
            </div>
          </div>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files?.length) {
                void processFiles(e.target.files);
              }
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] disabled:opacity-60 text-white px-4 py-2 text-sm font-semibold cursor-pointer transition-colors"
          >
            <ReceiptText className="h-4 w-4" />
            <span>{dict.receipts.uploadBtn}</span>
          </button>
        </div>
      </div>

      {/* Pending Queue List */}
      {pendingReceipts.length === 0 ? (
        <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-8">
          <MonkeEmptyState
            title={dict.receipts.emptyTitle}
            subtitle={dict.receipts.emptyHint}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {pendingReceipts.map((r) => {
            const wallet = wallets.find((w) => w.id === r.walletId);
            const currency = wallet?.currency ?? settings.primaryCurrency;
            return (
              <div
                key={r.id}
                className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-4 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          r.type === 'income'
                            ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {r.type === 'income' ? dict.txTypes.income : dict.txTypes.expense}
                      </span>
                      <span className="rounded-md bg-[#F3ECE3] dark:bg-[#26201C] px-2 py-0.5 text-stone-600 dark:text-stone-300">
                        {r.source === 'android_share'
                          ? dict.receipts.sourceShare
                          : dict.receipts.sourceUpload}
                      </span>
                      {r.referenceCode && (
                        <span className="rounded-md bg-stone-100 dark:bg-stone-800 px-2 py-0.5 font-mono text-stone-600 dark:text-stone-300">
                          {dict.receipts.refCodeLabel}: {r.referenceCode}
                        </span>
                      )}
                      {r.amount <= 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/50 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                          <AlertCircle className="h-3.5 w-3.5" />
                          {dict.receipts.missingAmount}
                        </span>
                      )}
                    </div>

                    <div className="text-base font-bold text-stone-900 dark:text-stone-100 break-words">
                      {r.note || dict.txTypes[r.type]}
                    </div>

                    <div className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-2 tabular-nums">
                      <span>{formatIsoDateTimeToDmy(r.occurredAt)}</span>
                      {r.walletName && <span>• {r.walletName}</span>}
                      {r.categoryNames.length > 0 && <span>• {r.categoryNames.join(', ')}</span>}
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div
                      className={`text-lg font-bold tabular-nums ${
                        r.amount <= 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : r.type === 'income'
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {r.amount > 0
                        ? `${r.type === 'income' ? '+' : '-'}${formatMoney(r.amount, currency, settings.language)}`
                        : '—'}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openApproveReceiptModal(r)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{dict.receipts.approveBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDiscard(r)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#EAE2D7] dark:border-[#2A231F] px-3 py-1.5 text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{dict.receipts.discardBtn}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {r.rawText && (
                  <details className="text-xs text-stone-500 dark:text-stone-400">
                    <summary className="cursor-pointer hover:text-stone-700 dark:hover:text-stone-200 font-medium">
                      {dict.receipts.rawOcrToggle}
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-[#F8F4EE] dark:bg-[#25201C] p-3 font-mono text-[11px] text-stone-700 dark:text-stone-300 max-h-40 overflow-y-auto">
                      {r.rawText}
                    </pre>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
