import { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatIsoDateTimeToDmy } from '../../shared/dateUtils';
import type {
  ImportMapping,
  ImportPreviewRow,
  ParsedSpreadsheet,
} from '../../shared/types';

function autoDetectMapping(headers: string[]): ImportMapping {
  const findCol = (candidates: string[]) =>
    headers.find((h) => candidates.includes(h.trim().toLowerCase())) ?? '';

  return {
    occurredAt: findCol(['occurred_at', 'date', 'ngay', 'ngày', 'thoi gian']) || headers[0] || '',
    type: findCol(['type', 'loai', 'loại', 'kind']) || headers[1] || '',
    amount: findCol(['amount', 'so tien', 'số tiền', 'money']) || headers[2] || '',
    walletName: findCol(['wallet', 'vi', 'ví', 'account']) || headers[3] || '',
    destinationWalletName: findCol(['destination_wallet', 'to_wallet', 'vi dich', 'ví đích']),
    destinationAmount: findCol(['destination_amount', 'to_amount', 'so tien nhan']),
    categoryName: findCol(['category', 'danh muc', 'danh mục']),
    note: findCol([
      'note',
      'ten giao dich',
      'tên giao dịch',
      'transaction name',
      'name',
      'ghi chu',
      'ghi chú',
      'description',
      'mo ta',
    ]),
    tags: findCol(['tags', 'tag', 'nhan', 'nhãn']),
  };
}

export function ImportExportPage() {
  const { dict, bumpDataVersion, refreshAll, notify } = useApp();

  const [parsed, setParsed] = useState<{ fileName: string; data: ParsedSpreadsheet } | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [preview, setPreview] = useState<ImportPreviewRow[] | null>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);

  const handleExport = async (format: 'csv' | 'xlsx') => {
    const res = await window.api.importExport.exportTransactions(format);
    if (!res.canceled) {
      notify(`${dict.importExport.exportSection}: ${res.count ?? 0}`);
    }
  };

  const handleTemplate = async (format: 'csv' | 'xlsx') => {
    const res = await window.api.importExport.downloadTemplate(format);
    if (!res.canceled) {
      notify(dict.common.save);
    }
  };

  const handlePickFile = async () => {
    const res = await window.api.importExport.pickAndParseSpreadsheet();
    if (res.canceled || !res.data) return;
    setParsed({ fileName: res.fileName ?? 'import', data: res.data });
    setMapping(autoDetectMapping(res.data.headers));
    setPreview(null);
  };

  const handlePreview = async () => {
    if (!parsed || !mapping) return;
    const rows = await window.api.importExport.previewImport(parsed.data.rows, mapping);
    setPreview(rows);
  };

  const handleCommit = async () => {
    if (!parsed || !mapping) return;
    const res = await window.api.importExport.commitImport(parsed.data.rows, mapping);
    bumpDataVersion();
    notify(`${dict.importExport.importSuccess}: ${res.importedCount}`);
    setParsed(null);
    setMapping(null);
    setPreview(null);
  };

  const handleExportJson = async () => {
    const res = await window.api.backup.exportJson();
    if (!res.canceled) notify(dict.common.save);
  };

  const handleImportJson = async () => {
    const res = await window.api.backup.importJson();
    if (res.canceled) return;
    if (res.restored) {
      await refreshAll();
      notify(dict.common.restore);
    } else {
      notify(res.error || 'Restore failed', 'error');
    }
  };

  const handleExportDb = async () => {
    const res = await window.api.backup.exportDb();
    if (!res.canceled) notify(dict.common.save);
  };

  const validCount = preview?.filter((r) => r.valid).length ?? 0;
  const invalidCount = preview?.filter((r) => !r.valid).length ?? 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
        {dict.importExport.title}
      </h1>

      {/* Export Section */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-4">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Download className="h-4 w-4 text-[#C85A32]" />
          <span>{dict.importExport.exportSection}</span>
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExport('xlsx')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{dict.importExport.exportXlsx}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExport('csv')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            <span>{dict.importExport.exportCsv}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleTemplate('xlsx')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            <span>{dict.importExport.downloadTemplateXlsx}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleTemplate('csv')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
          >
            <span>{dict.importExport.downloadTemplateCsv}</span>
          </button>
        </div>
      </div>

      {/* Import Section */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Upload className="h-4 w-4 text-[#C85A32]" />
            <span>{dict.importExport.importSection}</span>
          </h2>
          <button
            type="button"
            onClick={() => void handlePickFile()}
            className="rounded-xl bg-[#26201C] hover:bg-[#3B312B] dark:bg-[#342C26] dark:hover:bg-[#463B33] px-4 py-2 text-sm font-semibold text-white"
          >
            {dict.importExport.pickFile}
          </button>
        </div>

        {parsed && mapping && (
          <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-500">
              File: <strong>{parsed.fileName}</strong> ({parsed.data.rows.length} rows)
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">
                {dict.importExport.columnMapping}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(
                  [
                    ['occurredAt', dict.transactions.date],
                    ['type', 'Type (income/expense/transfer)'],
                    ['amount', dict.transactions.amount],
                    ['walletName', dict.transactions.wallet],
                    ['categoryName', dict.transactions.category],
                    ['note', dict.transactions.note],
                    ['tags', dict.transactions.tags],
                    ['destinationWalletName', dict.transactions.toWallet],
                    ['destinationAmount', dict.transactions.destinationAmount],
                  ] as Array<[keyof ImportMapping, string]>
                ).map(([field, label]) => (
                  <div key={field}>
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                      {label}
                    </label>
                    <select
                      value={mapping[field] ?? ''}
                      onChange={(e) =>
                        setMapping((prev) => (prev ? { ...prev, [field]: e.target.value } : prev))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">--</option>
                      {parsed.data.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handlePreview()}
                className="rounded-xl border border-[#C85A32] text-[#C85A32] hover:bg-[#F7EFE5] dark:hover:bg-[#2C211B] px-4 py-2 text-sm font-semibold"
              >
                {dict.importExport.previewTitle}
              </button>
              {preview && validCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCommit()}
                  className="rounded-xl bg-[#C85A32] hover:bg-[#B24B26] px-4 py-2 text-sm font-semibold text-white"
                >
                  {dict.importExport.commitImport} ({validCount})
                </button>
              )}
            </div>

            {preview && (
              <div className="space-y-2">
                <div className="flex gap-4 text-xs font-semibold">
                  <span className="text-teal-700 dark:text-teal-400">
                    {dict.importExport.validRows}: {validCount}
                  </span>
                  <span className="text-rose-600">
                    {dict.importExport.invalidRows}: {invalidCount}
                  </span>
                </div>
                <div className="max-h-64 overflow-y-auto rounded-xl border border-[#EAE2D7] dark:border-[#2A231F]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#F5F0E8] dark:bg-[#26201C]">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">{dict.common.status}</th>
                        <th className="px-3 py-2">{dict.transactions.date}</th>
                        <th className="px-3 py-2">{dict.transactions.wallet}</th>
                        <th className="px-3 py-2">{dict.transactions.amount}</th>
                        <th className="px-3 py-2">{dict.transactions.note}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 dark:divide-[#2A231F]">
                      {preview.map((row) => (
                        <tr key={row.rowNumber}>
                          <td className="px-3 py-2">{row.rowNumber}</td>
                          <td className="px-3 py-2">
                            {row.valid ? (
                              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" /> OK
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                                <XCircle className="h-3.5 w-3.5" /> {row.error}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {row.parsed?.occurredAt
                              ? formatIsoDateTimeToDmy(row.parsed.occurredAt)
                              : '-'}
                          </td>
                          <td className="px-3 py-2">{row.parsed?.walletName ?? '-'}</td>
                          <td className="px-3 py-2 tabular-nums">{row.parsed?.amount ?? '-'}</td>
                          <td className="px-3 py-2">{row.parsed?.note ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Backup Section */}
      <div className="rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-5 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Database className="h-4 w-4 text-slate-600 dark:text-slate-300" />
          <span>{dict.importExport.backupSection}</span>
        </h2>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {dict.importExport.exportBackupJson}
          </button>
          <button
            type="button"
            title={dict.importExport.backupWarning}
            onClick={() => setConfirmRestoreOpen(true)}
            className="rounded-xl border border-amber-500 text-amber-700 dark:text-amber-300 px-4 py-2 text-sm font-medium hover:bg-amber-50 dark:hover:bg-amber-950/30"
          >
            {dict.importExport.importBackupJson}
          </button>
          <button
            type="button"
            onClick={() => void handleExportDb()}
            className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {dict.importExport.exportBackupDb}
          </button>
        </div>
      </div>

      {confirmRestoreOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 backdrop-blur-xs p-4">
          <div className="monke-modal-enter w-full max-w-md rounded-2xl border border-[#EAE2D7] dark:border-[#2A231F] bg-white dark:bg-[#1C1815] p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {dict.importExport.importBackupJson}
            </h2>
            <p className="text-sm text-stone-600 dark:text-stone-300">
              {dict.importExport.backupWarning}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRestoreOpen(false)}
                className="rounded-xl border border-stone-300 dark:border-[#342C26] px-4 py-2 text-sm"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmRestoreOpen(false);
                  await handleImportJson();
                }}
                className="rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white"
              >
                {dict.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

