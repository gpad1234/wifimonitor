import path from 'node:path';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  session,
  Tray,
} from 'electron';
import {scanNativeWifi} from './wifiScanner';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;

let prefs = {
  minimizeToTray: true,
  launchAtLogin: false,
  showRssiInTray: true,
  nativeNotifications: true,
  pollIntervalMs: 1000,
};

function createTrayIcon() {
  // Minimal crisp 16x16 template SVG icon rendered via data URL
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" stroke-width="2.2" stroke-linecap="round"><path d="M2 9c5.5-5 14.5-5 20 0"/><path d="M6 13c3.5-3 8.5-3 12 0"/><path d="M10 17c1.2-1 2.8-1 4 0"/><circle cx="12" cy="20" r="1.4" fill="#22d3ee"/></svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
  );
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    backgroundColor: '#0B0E14',
    title: 'SignalBench',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting && prefs.minimizeToTray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function setupTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('SignalBench — Wi-Fi Signal Monitor');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open SignalBench',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: 'Scan Now',
      click: () => {
        mainWindow?.webContents.send('wifi:triggerScan');
      },
    },
    {type: 'separator'},
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}

function registerIpc() {
  ipcMain.handle('app:version', () => app.getVersion());

  ipcMain.handle('wifi:scan', async () => {
    return scanNativeWifi();
  });

  ipcMain.handle(
    'wifi:notify',
    (
      _event,
      payload: {title: string; body: string; severity: 'info' | 'warning' | 'critical'},
    ) => {
      if (!prefs.nativeNotifications || !Notification.isSupported()) {
        return false;
      }
      const notification = new Notification({
        title: payload.title,
        body: payload.body,
        urgency:
          payload.severity === 'critical'
            ? 'critical'
            : payload.severity === 'warning'
              ? 'normal'
              : 'low',
      });
      notification.on('click', () => {
        mainWindow?.show();
        mainWindow?.focus();
      });
      notification.show();
      return true;
    },
  );

  ipcMain.handle(
    'wifi:updateTray',
    (
      _event,
      payload: {rssi: number | null; ssid: string | null; alertCount: number},
    ) => {
      if (!tray) return;
      const rssiLabel =
        payload.rssi !== null ? `${payload.rssi.toFixed(0)} dBm` : 'No link';
      const ssidLabel = payload.ssid ? `${payload.ssid} · ` : '';
      const alertLabel =
        payload.alertCount > 0 ? ` (${payload.alertCount} alerts)` : '';
      tray.setToolTip(`SignalBench — ${ssidLabel}${rssiLabel}${alertLabel}`);

      if (process.platform === 'darwin' && prefs.showRssiInTray) {
        tray.setTitle(payload.rssi !== null ? ` ${payload.rssi.toFixed(0)} dBm` : '');
      } else if (process.platform === 'darwin') {
        tray.setTitle('');
      }
    },
  );

  ipcMain.handle('app:setPreferences', (_event, nextPrefs: typeof prefs) => {
    prefs = {...prefs, ...nextPrefs};
    app.setLoginItemSettings({openAtLogin: Boolean(prefs.launchAtLogin)});
  });
}

app.whenReady().then(() => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self';",
        ],
      },
    });
  });

  registerIpc();
  createWindow();
  setupTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !prefs.minimizeToTray) {
    app.quit();
  }
});
