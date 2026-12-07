import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { openDatabase, type Db } from './db/database';
import { registerIpcHandlers } from './ipc/registerHandlers';
import { getSettings } from './repositories/settingsRepo';
import { UpdaterService } from './services/updaterService';
import { LanSyncServer } from './services/lanSyncServer';
import { exportSqliteBackupFile } from './services/backupService';

let mainWindow: BrowserWindow | null = null;
let db: Db | null = null;
let updater: UpdaterService | null = null;
let lanSync: LanSyncServer | null = null;

function closeDbSafely(): void {
  if (lanSync) {
    void lanSync.stop();
    lanSync = null;
  }
  if (db) {
    try {
      db.close();
    } catch {
      // ignore close error
    }
    db = null;
  }
}

function createMainWindow(): void {
  const savedTheme = db ? getSettings(db).theme : 'light';
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    show: false,
    title: 'MonkeManageMoney',
    icon: path.join(__dirname, '../../build/icon.png'),
    backgroundColor: savedTheme === 'dark' ? '#14110F' : '#FBF9F5',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.maximize();
  mainWindow.show();

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  if (process.env.MONKE_SMOKE_TEST === '1') {
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        await new Promise((r) => setTimeout(r, 400));
        const probe = await mainWindow!.webContents.executeJavaScript(
          '({ hasApi: typeof window.api === "object", rootLen: document.getElementById("root")?.innerText.length ?? 0 })',
        );
        const isMaximized = mainWindow?.isMaximized() ?? false;
        console.log('ELECTRON_SMOKE_OK', JSON.stringify({ ...probe, isMaximized }));
        app.exit(probe.hasApi && probe.rootLen > 0 && isMaximized ? 0 : 1);
      } catch (err) {
        console.error('ELECTRON_SMOKE_ERR', err);
        app.exit(1);
      }
    });
  } else if (app.isPackaged) {
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        void updater?.checkForUpdates(true);
      }, 2000);
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'monke-money.db');
  db = openDatabase(dbPath);
  updater = new UpdaterService({
    autoUpdater,
    isPackaged: app.isPackaged,
    currentVersion: app.getVersion(),
    onBeforeInstall: closeDbSafely,
    onStateChange: (state) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('updater:state', state);
      }
    },
  });
  registerIpcHandlers(
    db,
    dbPath,
    () => mainWindow,
    updater,
    (lanSync = new LanSyncServer(
      db,
      () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('sync:data-updated');
        }
      },
      undefined,
      () => {
        try {
          exportSqliteBackupFile(db!, dbPath, `${dbPath}.pre-sync.bak`);
        } catch {
          // best-effort pre-sync backup
        }
      },
    )),
  );
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  closeDbSafely();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
