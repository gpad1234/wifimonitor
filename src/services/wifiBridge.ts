import type {AlertSeverity, DesktopPrefs, WifiNetwork, WifiScenario} from '../types/wifi';
import {WifiSimulator} from '../data/wifiSimulator';

const simulator = new WifiSimulator('office');

export function isElectronRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);
}

export function getRuntimePlatform(): string {
  if (typeof window !== 'undefined' && window.electronAPI?.platform) {
    return window.electronAPI.platform;
  }
  return 'web';
}

export function setSimulatorScenario(scenario: WifiScenario) {
  simulator.setScenario(scenario);
}

export function getSimulatorScenario(): WifiScenario {
  return simulator.getScenario();
}

export async function scanWifiNetworks(): Promise<{
  networks: WifiNetwork[];
  source: 'native' | 'simulated';
  message?: string;
}> {
  if (isElectronRuntime() && window.electronAPI) {
    try {
      const result = await window.electronAPI.scanNetworks();
      if (result.source === 'native' && result.networks.length > 0) {
        return {networks: result.networks, source: 'native'};
      }
      return {
        networks: simulator.scan(),
        source: 'simulated',
        message: result.message ?? 'No Wi-Fi adapter detected; showing simulated readings.',
      };
    } catch {
      return {
        networks: simulator.scan(),
        source: 'simulated',
        message: 'Native scanner failed; showing simulated readings.',
      };
    }
  }
  return {
    networks: simulator.scan(),
    source: 'simulated',
  };
}

export async function triggerDesktopNotification(
  title: string,
  body: string,
  severity: AlertSeverity,
): Promise<boolean> {
  if (isElectronRuntime() && window.electronAPI) {
    return window.electronAPI.sendNotification({title, body, severity});
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      try {
        // Android browsers only allow notifications through the service worker.
        const registration = await navigator.serviceWorker?.getRegistration();
        if (registration) await registration.showNotification(title, {body});
        else new Notification(title, {body});
        return true;
      } catch {
        return false;
      }
    }
  }
  return false;
}

export async function updateSystemTray(
  rssi: number | null,
  ssid: string | null,
  alertCount: number,
) {
  if (isElectronRuntime() && window.electronAPI) {
    await window.electronAPI.updateTray({rssi, ssid, alertCount});
  }
}

export async function syncDesktopPreferences(prefs: DesktopPrefs) {
  if (isElectronRuntime() && window.electronAPI) {
    await window.electronAPI.setPreferences(prefs);
  }
}
