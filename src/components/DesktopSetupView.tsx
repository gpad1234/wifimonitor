import {useState} from 'react';
import {Check, Copy, Terminal} from 'lucide-react';
import type {DesktopPrefs} from '../types/wifi';
import {getRuntimePlatform, isElectronRuntime} from '../services/wifiBridge';

interface DesktopSetupViewProps {
  prefs: DesktopPrefs;
  onUpdatePrefs: (patch: Partial<DesktopPrefs>) => void;
  source: 'native' | 'simulated';
  sourceMessage?: string;
}

const COMMANDS = [
  {
    label: '1. Install Electron packaging tools',
    cmd: 'npm install -D electron electron-builder',
  },
  {
    label: '2. Compile Electron main process & preload',
    cmd: 'npx tsc -p tsconfig.electron.json',
  },
  {
    label: '3. Build UI and launch desktop window',
    cmd: 'npm run build && npx electron dist-electron/main.js',
  },
  {
    label: '4. Package installer (.dmg / .exe / .AppImage)',
    cmd: 'npx electron-builder --config electron-builder.json',
  },
];

const ELECTRON_FILES = [
  {
    path: 'electron/main.ts',
    role: 'Main process — BrowserWindow, system tray icon with live RSSI title, native OS Notifications, and IPC handlers.',
  },
  {
    path: 'electron/preload.ts',
    role: 'Security boundary — exposes typed window.electronAPI via contextBridge with contextIsolation and sandbox enabled.',
  },
  {
    path: 'electron/wifiScanner.ts',
    role: 'Cross-platform adapter — uses safe execFile calls for nmcli (Linux), netsh wlan (Windows), and system_profiler (macOS).',
  },
  {
    path: 'electron-builder.json',
    role: 'Packaging spec targeting macOS DMG/ZIP, Windows NSIS/Portable, and Linux AppImage/DEB.',
  },
];

export function DesktopSetupView({
  prefs,
  onUpdatePrefs,
  source,
  sourceMessage,
}: DesktopSetupViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const inElectron = isElectronRuntime();
  const platform = getRuntimePlatform();

  const copyCommand = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div className="space-y-6">
      {/* Runtime status */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Runtime Environment
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              {inElectron
                ? `Running inside the Electron desktop shell (${platform}). Native OS Wi-Fi scanning, tray telemetry, and system notifications are connected.`
                : 'Running in browser preview mode with a physically modeled RF simulator. Build the included Electron wrapper to scan your hardware Wi-Fi adapter directly.'}
            </p>
            {sourceMessage && (
              <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                {sourceMessage}
              </p>
            )}
          </div>
          <div className="text-right font-mono text-xs tabular-nums">
            <div className="text-slate-900 dark:text-slate-100">
              {inElectron ? 'Electron Shell' : 'Browser Preview'}
            </div>
            <div className="text-slate-500 dark:text-slate-400 mt-0.5">
              Source: {source === 'native' ? 'Hardware adapter' : 'RF simulator'}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop behavior preferences */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Desktop Behavior & Polling
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          <div className="flex items-center justify-between gap-4 px-5 py-3.5">
            <div>
              <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100">
                Scan interval
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                How frequently the monitor polls RSSI, noise floor, and nearby BSSIDs.
              </div>
            </div>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 shrink-0">
              {([500, 1000, 2000, 5000] as const).map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onUpdatePrefs({pollIntervalMs: ms})}
                  className={`px-2.5 py-1 font-mono text-xs tabular-nums rounded transition-colors cursor-pointer ${
                    prefs.pollIntervalMs === ms
                      ? 'bg-white dark:bg-[#161d2b] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {ms < 1000 ? `${ms}ms` : `${ms / 1000}s`}
                </button>
              ))}
            </div>
          </div>

          {[
            {
              key: 'minimizeToTray' as const,
              title: 'Minimize to system tray on close',
              desc: 'Keep background Wi-Fi monitoring and threshold alerts running when the window is closed.',
            },
            {
              key: 'showRssiInTray' as const,
              title: 'Display live RSSI in menu bar',
              desc: 'Shows the connected signal strength in dBm beside the tray icon on macOS.',
            },
            {
              key: 'nativeNotifications' as const,
              title: 'Native OS alert banners',
              desc: 'Forward warning and critical alerts to the operating system notification center.',
            },
            {
              key: 'launchAtLogin' as const,
              title: 'Launch at login',
              desc: 'Start SignalBench automatically when signing into your desktop session.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-4 px-5 py-3.5 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
            >
              <div>
                <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100">
                  {item.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) => onUpdatePrefs({[item.key]: e.target.checked})}
                className="w-4 h-4 accent-cyan-600 shrink-0 cursor-pointer"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Included Electron architecture */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Electron Packaging Files
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {ELECTRON_FILES.map((file) => (
              <div key={file.path} className="px-5 py-3.5">
                <div className="font-mono text-xs font-medium text-cyan-700 dark:text-cyan-400">
                  {file.path}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{file.role}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <Terminal className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Build & Package Commands
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {COMMANDS.map((entry) => (
              <div key={entry.label} className="px-5 py-3">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {entry.label}
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 px-3 py-2">
                  <code className="font-mono text-[11px] text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-nowrap">
                    {entry.cmd}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyCommand(entry.label, entry.cmd)}
                    className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0 cursor-pointer"
                    aria-label={`Copy ${entry.label}`}
                  >
                    {copiedKey === entry.label ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
