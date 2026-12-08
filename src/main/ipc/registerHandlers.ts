import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { z } from 'zod';
import type { Db } from '../db/database';
import { getSettings, updateSettings } from '../repositories/settingsRepo';
import {
  archiveWallet,
  createWallet,
  listWallets,
  removeWallet,
  updateWallet,
} from '../repositories/walletRepo';
import {
  archiveCategory,
  createCategory,
  listCategories,
  removeCategory,
  updateCategory,
} from '../repositories/categoryRepo';
import {
  createTransaction,
  deleteTransaction,
  duplicateTransaction,
  listAllTags,
  listTransactions,
  suggestCategoryAndTags,
  updateTransaction,
} from '../services/transactionService';
import { listBudgetStatuses, removeBudget, upsertBudget } from '../services/budgetService';
import {
  approvePendingRecurring,
  createRecurringRule,
  listPendingRecurring,
  listRecurringRules,
  removeRecurringRule,
  skipPendingRecurring,
  syncDueRecurring,
  updateRecurringRule,
} from '../services/recurringService';
import {
  approvePendingReceipt,
  createPendingReceipt,
  discardPendingReceipt,
  listPendingReceipts,
} from '../services/receiptService';
import { recognizeReceiptImageDataUrl } from '../services/ocrService';
import { getDashboardSummary } from '../services/dashboardService';
import {
  disablePin,
  enablePin,
  factoryReset,
  isPinEnabled,
  resetPinWithRecovery,
  verifyPin,
} from '../services/pinService';
import {
  buildTemplateBuffer,
  commitTransactionImport,
  exportTransactionsToBuffer,
  parseSpreadsheetBuffer,
  previewTransactionImport,
} from '../services/importExportService';
import {
  exportJsonBackupString,
  exportSqliteBackupFile,
  importJsonBackupString,
} from '../services/backupService';
import type { UpdaterService } from '../services/updaterService';
import type { LanSyncServer } from '../services/lanSyncServer';
import {
  applyIncomingSyncDataset,
  deduplicateLocalDatabase,
  exportSyncDataset,
} from '../services/syncService';
import { getRawSetting, setRawSetting } from '../repositories/settingsRepo';
import type {
  CategoryKind,
  CreateCategoryInput,
  CreatePendingReceiptInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  CreateWalletInput,
  DashboardQuery,
  ImportMapping,
  TransactionFilter,
  UpdateCategoryInput,
  UpdateRecurringRuleInput,
  UpdateTransactionInput,
  UpdateWalletInput,
  UpsertBudgetInput,
} from '../../shared/types';

export function registerIpcHandlers(
  db: Db,
  dbPath: string,
  getWindow: () => BrowserWindow | null,
  updater?: UpdaterService,
  lanSync?: LanSyncServer,
): void {
  let sessionUnlocked = !isPinEnabled(db);

  function assertUnlocked(): void {
    if (isPinEnabled(db) && !sessionUnlocked) {
      throw new Error('APP_LOCKED');
    }
  }

  // Settings (safe read for theme/language even when locked)
  ipcMain.handle('settings:get', () => getSettings(db));
  ipcMain.handle('settings:update', (_e, patch) => {
    assertUnlocked();
    return updateSettings(db, patch ?? {});
  });

  // PIN security
  ipcMain.handle('pin:isLocked', () => isPinEnabled(db) && !sessionUnlocked);
  ipcMain.handle('pin:verify', (_e, pin: string) => {
    const ok = verifyPin(db, String(pin ?? ''));
    if (ok) sessionUnlocked = true;
    return ok;
  });
  ipcMain.handle('pin:enable', (_e, pin: string) => {
    assertUnlocked();
    const res = enablePin(db, String(pin ?? ''));
    sessionUnlocked = true;
    return res;
  });
  ipcMain.handle('pin:disable', (_e, currentPin: string) => {
    assertUnlocked();
    return disablePin(db, String(currentPin ?? ''));
  });
  ipcMain.handle('pin:resetWithRecovery', (_e, recoveryCode: string, newPin: string) => {
    const ok = resetPinWithRecovery(db, String(recoveryCode ?? ''), String(newPin ?? ''));
    if (ok) sessionUnlocked = true;
    return ok;
  });
  ipcMain.handle('pin:factoryReset', () => {
    factoryReset(db);
    sessionUnlocked = true;
  });

  // Wallets
  ipcMain.handle('wallets:list', (_e, includeArchived = false) => {
    assertUnlocked();
    return listWallets(db, Boolean(includeArchived));
  });
  ipcMain.handle('wallets:create', (_e, input: CreateWalletInput) => {
    assertUnlocked();
    return createWallet(db, input);
  });
  ipcMain.handle('wallets:update', (_e, input: UpdateWalletInput) => {
    assertUnlocked();
    return updateWallet(db, input);
  });
  ipcMain.handle('wallets:archive', (_e, id: number, archived: boolean) => {
    assertUnlocked();
    return archiveWallet(db, Number(id), Boolean(archived));
  });
  ipcMain.handle('wallets:remove', (_e, id: number) => {
    assertUnlocked();
    return removeWallet(db, Number(id));
  });

  // Categories
  ipcMain.handle('categories:list', (_e, includeArchived = false) => {
    assertUnlocked();
    return listCategories(db, Boolean(includeArchived));
  });
  ipcMain.handle('categories:create', (_e, input: CreateCategoryInput) => {
    assertUnlocked();
    return createCategory(db, input);
  });
  ipcMain.handle('categories:update', (_e, input: UpdateCategoryInput) => {
    assertUnlocked();
    return updateCategory(db, input);
  });
  ipcMain.handle('categories:archive', (_e, id: number, archived: boolean) => {
    assertUnlocked();
    return archiveCategory(db, Number(id), Boolean(archived));
  });
  ipcMain.handle('categories:remove', (_e, id: number) => {
    assertUnlocked();
    return removeCategory(db, Number(id));
  });

  // Transactions
  ipcMain.handle('transactions:list', (_e, filter?: TransactionFilter) => {
    assertUnlocked();
    return listTransactions(db, filter ?? {});
  });
  ipcMain.handle('transactions:listTags', () => {
    assertUnlocked();
    return listAllTags(db);
  });
  ipcMain.handle('transactions:create', (_e, input: CreateTransactionInput) => {
    assertUnlocked();
    return createTransaction(db, input);
  });
  ipcMain.handle('transactions:update', (_e, input: UpdateTransactionInput) => {
    assertUnlocked();
    return updateTransaction(db, input);
  });
  ipcMain.handle('transactions:duplicate', (_e, id: number) => {
    assertUnlocked();
    return duplicateTransaction(db, Number(id));
  });
  ipcMain.handle('transactions:remove', (_e, id: number) => {
    assertUnlocked();
    deleteTransaction(db, Number(id));
  });
  ipcMain.handle('transactions:suggest', (_e, note: string, type: CategoryKind) => {
    assertUnlocked();
    return suggestCategoryAndTags(db, String(note ?? ''), type);
  });

  // Budgets
  ipcMain.handle('budgets:listStatuses', (_e, month: string) => {
    assertUnlocked();
    return listBudgetStatuses(db, z.string().parse(month));
  });
  ipcMain.handle('budgets:upsert', (_e, input: UpsertBudgetInput) => {
    assertUnlocked();
    return upsertBudget(db, input);
  });
  ipcMain.handle('budgets:remove', (_e, id: number) => {
    assertUnlocked();
    removeBudget(db, Number(id));
  });

  // Recurring
  ipcMain.handle('recurring:listRules', () => {
    assertUnlocked();
    return listRecurringRules(db);
  });
  ipcMain.handle('recurring:createRule', (_e, input: CreateRecurringRuleInput) => {
    assertUnlocked();
    return createRecurringRule(db, input);
  });
  ipcMain.handle('recurring:updateRule', (_e, input: UpdateRecurringRuleInput) => {
    assertUnlocked();
    return updateRecurringRule(db, input);
  });
  ipcMain.handle('recurring:removeRule', (_e, id: number) => {
    assertUnlocked();
    removeRecurringRule(db, Number(id));
  });
  ipcMain.handle('recurring:syncDue', () => {
    assertUnlocked();
    return syncDueRecurring(db);
  });
  ipcMain.handle('recurring:listPending', () => {
    assertUnlocked();
    return listPendingRecurring(db);
  });
  ipcMain.handle('recurring:approvePending', (_e, id: number) => {
    assertUnlocked();
    return approvePendingRecurring(db, Number(id));
  });
  ipcMain.handle('recurring:skipPending', (_e, id: number) => {
    assertUnlocked();
    skipPendingRecurring(db, Number(id));
  });

  // Receipts OCR & Pending Queue
  ipcMain.handle('receipts:listPending', () => {
    assertUnlocked();
    return listPendingReceipts(db);
  });
  ipcMain.handle('receipts:ocrImageDataUrl', async (_e, dataUrl: string) => {
    assertUnlocked();
    return recognizeReceiptImageDataUrl(String(dataUrl ?? ''));
  });
  ipcMain.handle('receipts:createFromOcr', (_e, input: CreatePendingReceiptInput) => {
    assertUnlocked();
    return createPendingReceipt(db, input);
  });
  ipcMain.handle('receipts:approve', (_e, id: number, txInput: CreateTransactionInput) => {
    assertUnlocked();
    return approvePendingReceipt(db, Number(id), txInput);
  });
  ipcMain.handle('receipts:discard', (_e, id: number) => {
    assertUnlocked();
    discardPendingReceipt(db, Number(id));
  });

  // Dashboard
  ipcMain.handle('dashboard:getSummary', (_e, query: DashboardQuery) => {
    assertUnlocked();
    return getDashboardSummary(db, query);
  });

  // Import / Export
  ipcMain.handle(
    'importExport:exportTransactions',
    async (_e, format: 'csv' | 'xlsx', filter?: TransactionFilter) => {
      assertUnlocked();
      const win = getWindow();
      const ext = format === 'csv' ? 'csv' : 'xlsx';
      const defaultPath = path.join(app.getPath('documents'), `monke-transactions.${ext}`);
      const res = await dialog.showSaveDialog(win ?? undefined!, {
        defaultPath,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      });
      if (res.canceled || !res.filePath) return { canceled: true };
      const { buffer, count } = exportTransactionsToBuffer(db, format, filter);
      fs.writeFileSync(res.filePath, buffer);
      return { canceled: false, filePath: res.filePath, count };
    },
  );

  ipcMain.handle('importExport:downloadTemplate', async (_e, format: 'csv' | 'xlsx') => {
    assertUnlocked();
    const win = getWindow();
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    const defaultPath = path.join(app.getPath('documents'), `monke-import-template.${ext}`);
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      defaultPath,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    fs.writeFileSync(res.filePath, buildTemplateBuffer(format));
    return { canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('importExport:pickAndParseSpreadsheet', async () => {
    assertUnlocked();
    const win = getWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      properties: ['openFile'],
      filters: [{ name: 'Spreadsheets', extensions: ['csv', 'xlsx', 'xls'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { canceled: true };
    const filePath = res.filePaths[0];
    const buffer = fs.readFileSync(filePath);
    const data = parseSpreadsheetBuffer(buffer);
    return { canceled: false, fileName: path.basename(filePath), data };
  });

  ipcMain.handle(
    'importExport:previewImport',
    (_e, rows: Record<string, string>[], mapping: ImportMapping) => {
      assertUnlocked();
      return previewTransactionImport(db, rows, mapping);
    },
  );

  ipcMain.handle(
    'importExport:commitImport',
    (_e, rows: Record<string, string>[], mapping: ImportMapping) => {
      assertUnlocked();
      return commitTransactionImport(db, rows, mapping);
    },
  );

  // Backup / Restore
  ipcMain.handle('backup:exportJson', async () => {
    assertUnlocked();
    const win = getWindow();
    const defaultPath = path.join(
      app.getPath('documents'),
      `monke-money-backup-${new Date().toISOString().slice(0, 10)}.json`,
    );
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      defaultPath,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    fs.writeFileSync(res.filePath, exportJsonBackupString(db), 'utf8');
    return { canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('backup:importJson', async () => {
    assertUnlocked();
    const win = getWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      properties: ['openFile'],
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { canceled: true };
    try {
      const content = fs.readFileSync(res.filePaths[0], 'utf8');
      importJsonBackupString(db, content);
      return { canceled: false, restored: true };
    } catch (err) {
      return {
        canceled: false,
        restored: false,
        error: err instanceof Error ? err.message : 'Invalid backup file',
      };
    }
  });

  ipcMain.handle('backup:exportDb', async () => {
    assertUnlocked();
    const win = getWindow();
    const defaultPath = path.join(
      app.getPath('documents'),
      `monke-money-${new Date().toISOString().slice(0, 10)}.db`,
    );
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      defaultPath,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    exportSqliteBackupFile(db, dbPath, res.filePath);
    return { canceled: false, filePath: res.filePath };
  });

  // Updater
  ipcMain.handle('updater:getState', () => {
    if (!updater) {
      return {
        status: 'not-packaged',
        currentVersion: app.getVersion(),
        availableVersion: null,
        releaseNotes: null,
        downloadPercent: 0,
        errorMessage: null,
      };
    }
    return updater.getState();
  });
  ipcMain.handle('updater:checkForUpdates', () => updater?.checkForUpdates(false));
  ipcMain.handle('updater:downloadUpdate', () => updater?.downloadUpdate());
  ipcMain.handle('updater:installUpdate', () => {
    updater?.installUpdate();
  });

  // LAN Sync
  ipcMain.handle('sync:getServerStatus', () => {
    assertUnlocked();
    if (!lanSync) {
      return {
        running: false,
        urls: [],
        port: null,
        token: null,
        apkUrl: 'https://github.com/sonnpham24/MonkeManageMoney/releases/latest/download/MonkeManageMoney.apk',
        lanApkUrl: null,
      };
    }
    return lanSync.getStatus();
  });
  ipcMain.handle('sync:startServer', async () => {
    assertUnlocked();
    return lanSync ? lanSync.start(0) : null;
  });
  ipcMain.handle('sync:stopServer', async () => {
    assertUnlocked();
    return lanSync ? lanSync.stop() : null;
  });
  ipcMain.handle('sync:setServerMode', (_e, mode: 'merge' | 'adopt_phone' | 'push_pc') => {
    assertUnlocked();
    return lanSync ? lanSync.setMode(mode) : null;
  });
  ipcMain.handle('sync:deduplicateLocal', () => {
    assertUnlocked();
    if (dbPath && dbPath !== ':memory:') {
      try {
        exportSqliteBackupFile(db, dbPath, `${dbPath}.pre-dedup.bak`);
      } catch {
        // best-effort safety backup
      }
    }
    return deduplicateLocalDatabase(db);
  });
  ipcMain.handle('sync:getSyncConfig', () => {
    assertUnlocked();
    return {
      pairedUrl: getRawSetting(db, 'sync_paired_url'),
      token: getRawSetting(db, 'sync_token'),
      lastSyncedAt: getRawSetting(db, 'sync_last_at'),
    };
  });
  ipcMain.handle('sync:saveSyncConfig', (_e, patch: { pairedUrl?: string | null; token?: string | null; lastSyncedAt?: string | null }) => {
    assertUnlocked();
    if (patch.pairedUrl !== undefined) {
      setRawSetting(db, 'sync_paired_url', patch.pairedUrl ?? '');
    }
    if (patch.token !== undefined) {
      setRawSetting(db, 'sync_token', patch.token ?? '');
    }
    if (patch.lastSyncedAt !== undefined) {
      setRawSetting(db, 'sync_last_at', patch.lastSyncedAt ?? '');
    }
    return {
      pairedUrl: getRawSetting(db, 'sync_paired_url') || null,
      token: getRawSetting(db, 'sync_token') || null,
      lastSyncedAt: getRawSetting(db, 'sync_last_at') || null,
    };
  });
  ipcMain.handle(
    'sync:syncWithPeer',
    async (_e, url: string, token: string, options?: { overwriteLocalFromPeer?: boolean }) => {
      assertUnlocked();
      const localDataset = exportSyncDataset(db);
      const cleanUrl = url.replace(/\/+$/, '');
      const resp = await fetch(`${cleanUrl}/api/sync/exchange`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Token': token,
        },
        body: JSON.stringify({ dataset: localDataset }),
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const json = (await resp.json()) as {
        ok: boolean;
        syncedAt: string;
        appliedCount: number;
        dataset: typeof localDataset;
        error?: string;
      };
      if (!json.ok || !json.dataset) {
        throw new Error(json.error || 'Sync failed');
      }
      const { appliedCount } = applyIncomingSyncDataset(
        db,
        json.dataset,
        options?.overwriteLocalFromPeer ? 'adopt_phone' : 'merge',
      );
      setRawSetting(db, 'sync_paired_url', cleanUrl);
      setRawSetting(db, 'sync_token', token);
      setRawSetting(db, 'sync_last_at', json.syncedAt);
      return {
        ok: true,
        syncedAt: json.syncedAt,
        pushed: json.appliedCount ?? 0,
        pulled: appliedCount,
      };
    },
  );
}

