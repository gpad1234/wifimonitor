export type WifiBand = '2.4 GHz' | '5 GHz' | '6 GHz';

export type WifiScenario =
  | 'office'
  | 'apartment'
  | 'signal-drop'
  | 'congestion';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertRuleType =
  | 'low-rssi'
  | 'rapid-drop'
  | 'low-snr'
  | 'high-overlap'
  | 'disconnect';

export type NavSection =
  | 'monitor'
  | 'spectrum'
  | 'alerts'
  | 'history'
  | 'desktop';

export interface WifiNetwork {
  bssid: string;
  ssid: string;
  vendor: string;
  band: WifiBand;
  channel: number;
  frequencyMhz: number;
  widthMhz: 20 | 40 | 80 | 160;
  rssi: number; // dBm (-100 to -20)
  noise: number; // dBm (-105 to -75)
  snr: number; // dB
  quality: number; // 0-100 %
  security: string;
  standard: 'Wi-Fi 4' | 'Wi-Fi 5' | 'Wi-Fi 6' | 'Wi-Fi 6E';
  linkRateMbps: number;
  packetLossPct: number;
  connected: boolean;
  lastSeen: number;
}

export interface SignalSample {
  timestamp: number;
  readings: Record<
    string,
    {
      rssi: number;
      noise: number;
      snr: number;
      linkRateMbps: number;
      packetLossPct: number;
    }
  >;
}

export interface AlertRule {
  id: string;
  name: string;
  type: AlertRuleType;
  enabled: boolean;
  threshold: number;
  windowSec?: number; // For rapid-drop
  cooldownSec: number;
  severity: AlertSeverity;
  soundEnabled: boolean;
  desktopNotification: boolean;
  targetBssid?: string | 'connected' | 'any-pinned';
}

export interface AlertEvent {
  id: string;
  ruleId: string;
  ruleName: string;
  type: AlertRuleType;
  severity: AlertSeverity;
  bssid: string;
  ssid: string;
  message: string;
  value: number;
  threshold: number;
  timestamp: number;
  acknowledged: boolean;
  resolved?: boolean;
}

export interface NetworkStats {
  minRssi: number;
  maxRssi: number;
  avgRssi: number;
  minSnr: number;
  avgSnr: number;
  sampleCount: number;
  alertCount: number;
}

export interface ScanSession {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number;
  scenario: WifiScenario | 'native';
  sampleIntervalMs: number;
  primarySsid: string;
  primaryBssid: string;
  samples: SignalSample[];
  networksSnapshot: WifiNetwork[];
  statsByBssid: Record<string, NetworkStats>;
  alertCount: number;
}

export interface DesktopPrefs {
  minimizeToTray: boolean;
  launchAtLogin: boolean;
  showRssiInTray: boolean;
  nativeNotifications: boolean;
  pollIntervalMs: 500 | 1000 | 2000 | 5000;
}

export interface ElectronAPI {
  isElectron: boolean;
  platform: string;
  getVersion: () => Promise<string>;
  scanNetworks: () => Promise<{
    networks: WifiNetwork[];
    source: 'native' | 'unavailable';
    message?: string;
  }>;
  sendNotification: (payload: {
    title: string;
    body: string;
    severity: AlertSeverity;
  }) => Promise<boolean>;
  updateTray: (payload: {
    rssi: number | null;
    ssid: string | null;
    alertCount: number;
  }) => Promise<void>;
  setPreferences: (prefs: DesktopPrefs) => Promise<void>;
  onScanTrigger?: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
