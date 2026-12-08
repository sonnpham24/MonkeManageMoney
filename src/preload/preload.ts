import { contextBridge, ipcRenderer } from 'electron';
import type { MonkeApi } from '../shared/types';

const api: MonkeApi = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
  },
  pin: {
    isLocked: () => ipcRenderer.invoke('pin:isLocked'),
    verify: (pin) => ipcRenderer.invoke('pin:verify', pin),
    enable: (pin) => ipcRenderer.invoke('pin:enable', pin),
    disable: (currentPin) => ipcRenderer.invoke('pin:disable', currentPin),
    resetWithRecovery: (recoveryCode, newPin) =>
      ipcRenderer.invoke('pin:resetWithRecovery', recoveryCode, newPin),
    factoryReset: () => ipcRenderer.invoke('pin:factoryReset'),
  },
  wallets: {
    list: (includeArchived) => ipcRenderer.invoke('wallets:list', includeArchived),
    create: (input) => ipcRenderer.invoke('wallets:create', input),
    update: (input) => ipcRenderer.invoke('wallets:update', input),
    archive: (id, archived) => ipcRenderer.invoke('wallets:archive', id, archived),
    remove: (id) => ipcRenderer.invoke('wallets:remove', id),
  },
  categories: {
    list: (includeArchived) => ipcRenderer.invoke('categories:list', includeArchived),
    create: (input) => ipcRenderer.invoke('categories:create', input),
    update: (input) => ipcRenderer.invoke('categories:update', input),
    archive: (id, archived) => ipcRenderer.invoke('categories:archive', id, archived),
    remove: (id) => ipcRenderer.invoke('categories:remove', id),
  },
  transactions: {
    list: (filter) => ipcRenderer.invoke('transactions:list', filter),
    listTags: () => ipcRenderer.invoke('transactions:listTags'),
    create: (input) => ipcRenderer.invoke('transactions:create', input),
    update: (input) => ipcRenderer.invoke('transactions:update', input),
    duplicate: (id) => ipcRenderer.invoke('transactions:duplicate', id),
    remove: (id) => ipcRenderer.invoke('transactions:remove', id),
    suggest: (note, type) => ipcRenderer.invoke('transactions:suggest', note, type),
  },
  budgets: {
    listStatuses: (month) => ipcRenderer.invoke('budgets:listStatuses', month),
    upsert: (input) => ipcRenderer.invoke('budgets:upsert', input),
    remove: (id) => ipcRenderer.invoke('budgets:remove', id),
  },
  recurring: {
    listRules: () => ipcRenderer.invoke('recurring:listRules'),
    createRule: (input) => ipcRenderer.invoke('recurring:createRule', input),
    updateRule: (input) => ipcRenderer.invoke('recurring:updateRule', input),
    removeRule: (id) => ipcRenderer.invoke('recurring:removeRule', id),
    syncDue: () => ipcRenderer.invoke('recurring:syncDue'),
    listPending: () => ipcRenderer.invoke('recurring:listPending'),
    approvePending: (id) => ipcRenderer.invoke('recurring:approvePending', id),
    skipPending: (id) => ipcRenderer.invoke('recurring:skipPending', id),
  },
  receipts: {
    listPending: () => ipcRenderer.invoke('receipts:listPending'),
    ocrImageDataUrl: (dataUrl) => ipcRenderer.invoke('receipts:ocrImageDataUrl', dataUrl),
    createFromOcr: (input) => ipcRenderer.invoke('receipts:createFromOcr', input),
    approve: (id, txInput) => ipcRenderer.invoke('receipts:approve', id, txInput),
    discard: (id) => ipcRenderer.invoke('receipts:discard', id),
  },
  dashboard: {
    getSummary: (query) => ipcRenderer.invoke('dashboard:getSummary', query),
  },
  importExport: {
    exportTransactions: (format, filter) =>
      ipcRenderer.invoke('importExport:exportTransactions', format, filter),
    downloadTemplate: (format) => ipcRenderer.invoke('importExport:downloadTemplate', format),
    pickAndParseSpreadsheet: () => ipcRenderer.invoke('importExport:pickAndParseSpreadsheet'),
    previewImport: (rows, mapping) => ipcRenderer.invoke('importExport:previewImport', rows, mapping),
    commitImport: (rows, mapping) => ipcRenderer.invoke('importExport:commitImport', rows, mapping),
  },
  backup: {
    exportJson: () => ipcRenderer.invoke('backup:exportJson'),
    importJson: () => ipcRenderer.invoke('backup:importJson'),
    exportDb: () => ipcRenderer.invoke('backup:exportDb'),
  },
  updater: {
    getState: () => ipcRenderer.invoke('updater:getState'),
    checkForUpdates: () => ipcRenderer.invoke('updater:checkForUpdates'),
    downloadUpdate: () => ipcRenderer.invoke('updater:downloadUpdate'),
    installUpdate: () => ipcRenderer.invoke('updater:installUpdate'),
    onStateChange: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, state: Parameters<typeof cb>[0]) => {
        cb(state);
      };
      ipcRenderer.on('updater:state', listener);
      return () => {
        ipcRenderer.removeListener('updater:state', listener);
      };
    },
  },
  sync: {
    getServerStatus: () => ipcRenderer.invoke('sync:getServerStatus'),
    startServer: () => ipcRenderer.invoke('sync:startServer'),
    stopServer: () => ipcRenderer.invoke('sync:stopServer'),
    setServerMode: (mode) => ipcRenderer.invoke('sync:setServerMode', mode),
    deduplicateLocal: () => ipcRenderer.invoke('sync:deduplicateLocal'),
    getSyncConfig: () => ipcRenderer.invoke('sync:getSyncConfig'),
    saveSyncConfig: (patch) => ipcRenderer.invoke('sync:saveSyncConfig', patch),
    syncWithPeer: (url, token, options) =>
      ipcRenderer.invoke('sync:syncWithPeer', url, token, options),
    onRemoteSync: (cb) => {
      const listener = () => cb();
      ipcRenderer.on('sync:data-updated', listener);
      return () => {
        ipcRenderer.removeListener('sync:data-updated', listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld('api', api);

