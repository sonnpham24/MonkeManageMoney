import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { openDatabase, type Db } from './db/database';
import { registerIpcHandlers } from './ipc/registerHandlers';

import { getSettings } from './repositories/settingsRepo';

let mainWindow: BrowserWindow | null = null;
let db: Db | null = null;

function createMainWindow(): void {
  const savedTheme = db ? getSettings(db).theme : 'light';
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 680,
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
        console.log('ELECTRON_SMOKE_OK', JSON.stringify(probe));
        app.exit(probe.hasApi && probe.rootLen > 0 ? 0 : 1);
      } catch (err) {
        console.error('ELECTRON_SMOKE_ERR', err);
        app.exit(1);
      }
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'monke-money.db');
  db = openDatabase(dbPath);
  registerIpcHandlers(db, dbPath, () => mainWindow);
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (db) {
    try {
      db.close();
    } catch {
      // ignore close error
    }
    db = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

