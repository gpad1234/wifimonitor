import {contextBridge, ipcRenderer} from 'electron';

const electronAPI = {
  isElectron: true,
  platform: process.platform,
  getVersion: () => ipcRenderer.invoke('app:version'),
  scanNetworks: () => ipcRenderer.invoke('wifi:scan'),
  sendNotification: (payload: {
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'critical';
  }) => ipcRenderer.invoke('wifi:notify', payload),
  updateTray: (payload: {
    rssi: number | null;
    ssid: string | null;
    alertCount: number;
  }) => ipcRenderer.invoke('wifi:updateTray', payload),
  setPreferences: (prefs: {
    minimizeToTray: boolean;
    launchAtLogin: boolean;
    showRssiInTray: boolean;
    nativeNotifications: boolean;
    pollIntervalMs: number;
  }) => ipcRenderer.invoke('app:setPreferences', prefs),
  onScanTrigger: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('wifi:triggerScan', handler);
    return () => {
      ipcRenderer.removeListener('wifi:triggerScan', handler);
    };
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
