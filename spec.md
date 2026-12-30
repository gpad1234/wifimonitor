# SignalBench — Technical Architecture Specification

**Document ID:** `SB-ARCH-1.0`  
**Product:** SignalBench (Electron Desktop Wi-Fi Signal Monitor)  
**Status:** Baseline Implementation  
**Last Updated:** December 2026  

---

## 1. Executive Summary & Scope

**SignalBench** is a cross-platform desktop application for real-time Wi-Fi signal strength monitoring, RF channel spectrum analysis, configurable threshold alerting, and survey session recording.

It ships as a dual-mode architecture:

1. **Desktop Runtime (Electron):** Wraps the compiled React/Vite renderer in a sandboxed `BrowserWindow`, polls the host OS Wi-Fi radio via native system utilities (`nmcli`, `netsh`, `system_profiler`), surfaces live RSSI in the system tray, and dispatches native OS notifications.
2. **Browser Preview Runtime (Web / Vite):** Runs identically in a standard browser when `window.electronAPI` is absent, substituting a deterministic, multi-band RF environment simulator for hardware scanning and using the Web Notifications API and Web Audio API for alert delivery.

### Out of Scope (Current Baseline)
- Active packet capture / monitor-mode injection (802.11 management frames, PCAP export)
- Cloud sync, multi-user accounts, or remote fleet telemetry ingestion
- Automated router/AP configuration or channel switching

---

## 2. High-Level System Architecture

```text
┌────────────────────────────────────────────────────────────────────────┐
│                     Electron Main Process (Node.js)                    │
│  electron/main.ts                                                      │
│  ┌────────────────┐  ┌──────────────────┐  ┌────────────────────────┐  │
│  │ BrowserWindow  │  │ Tray Manager     │  │ OS Notification Bridge │  │
│  │ (sandbox:true) │  │ (live RSSI title)│  │ (Notification API)     │  │
│  └───────┬────────┘  └────────┬─────────┘  └───────────┬────────────┘  │
│          │                    │                        │               │
│          │         IPC Handlers (ipcMain.handle)       │               │
│          └────────────────────┼────────────────────────┘               │
│                               │                                        │
│                  ┌────────────▼────────────┐                           │
│                  │ electron/wifiScanner.ts │                           │
│                  │ execFile (no shell)     │                           │
│                  │ Linux: nmcli            │                           │
│                  │ Win32: netsh wlan       │                           │
│                  │ macOS: system_profiler  │                           │
│                  └─────────────────────────┘                           │
└───────────────────────────────▲────────────────────────────────────────┘
                                │ contextBridge ('electronAPI')
                                │ electron/preload.ts
┌───────────────────────────────▼────────────────────────────────────────┐
│                     Renderer Process (React 19 + Vite)                 │
│                                                                        │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │ Unified Adapter: src/services/wifiBridge.ts                      │  │
│  │ Routes scan/notify/tray/prefs to Electron IPC or RF Simulator    │  │
│  └───────────────┬────────────────────────────────┬─────────────────┘  │
│                  │                                │                    │
│  ┌───────────────▼────────────────┐   ┌───────────▼─────────────────┐  │
│  │ Central Hook: useWifiMonitor   │   │ Simulator: wifiSimulator.ts │  │
│  │ • Polling loop (500ms–5s)      │   │ • 4 selectable scenarios    │  │
│  │ • 360-sample ring buffer       │   │ • Mean-reverting fade walk  │  │
│  │ • Per-BSSID running stats      │   │ • Dynamic SNR/rate/loss     │  │
│  │ • Alert engine + cooldowns     │   └─────────────────────────────┘  │
│  │ • Session recording & export   │                                    │
│  │ • localStorage persistence     │   ┌─────────────────────────────┐  │
│  └───────────────┬────────────────┘   │ Audio: src/utils/audioAlert │  │
│                  │                    │ Web Audio API sine chimes   │  │
│  ┌───────────────▼────────────────┐   └─────────────────────────────┘  │
│  │ Visualization & Views          │                                    │
│  │ • SignalChart (HiDPI Canvas)   │                                    │
│  │ • SpectrumChart (HiDPI Canvas) │                                    │
│  │ • NetworksTable / NetworkDrawer│                                    │
│  │ • AlertsView / HistoryView     │                                    │
│  │ • DesktopSetupView             │                                    │
│  └────────────────────────────────┘                                    │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Repository & Module Layout

| Path | Responsibility |
| :--- | :--- |
| `electron/main.ts` | Electron main process: `BrowserWindow` lifecycle, `Tray`, context menu, login-item settings, `Notification` dispatch, and `ipcMain` handlers. |
| `electron/preload.ts` | Security isolation boundary exposing `window.electronAPI` via `contextBridge.exposeInMainWorld`. |
| `electron/wifiScanner.ts` | Cross-platform native Wi-Fi parser using `child_process.execFile` (no shell interpolation). |
| `electron/README.md` | Quick-start packaging commands for desktop builds. |
| `electron-builder.json` | Installer packaging configuration for macOS (`dmg`, `zip`), Windows (`nsis`, `portable`), and Linux (`AppImage`, `deb`). |
| `tsconfig.electron.json` | Standalone TypeScript config compiling `electron/**/*.ts` to CommonJS in `dist-electron/`. |
| `src/types/wifi.ts` | Canonical TypeScript interfaces for networks, samples, alert rules, alert events, sessions, desktop preferences, and `ElectronAPI`. |
| `src/services/wifiBridge.ts` | Runtime abstraction selecting between `window.electronAPI` and `WifiSimulator`. |
| `src/data/wifiSimulator.ts` | Multi-band RF simulation engine supporting `office`, `apartment`, `signal-drop`, and `congestion` scenarios. |
| `src/hooks/useWifiMonitor.ts` | Primary client state store, polling scheduler, ring buffer, alert rule evaluator, recording controller, and `localStorage` sync. |
| `src/utils/rfMath.ts` | RSSI-to-quality conversion, signal rating bands, frequency mapping, spectral overlap detection, congestion scoring, channel recommendation, and file export helpers. |
| `src/utils/audioAlert.ts` | Zero-asset Web Audio API synthesizer generating distinct chimes by alert severity. |
| `src/components/SignalChart.tsx` | HiDPI Canvas time-series oscilloscope supporting up to 6 traces, warning/critical thresholds, optional noise floor line, and crosshair probe tooltip. |
| `src/components/SpectrumChart.tsx` | HiDPI Canvas RF channel spectrum analyzer (2.4 / 5 / 6 GHz) with raised-cosine OFDM masks, cleanest-channel highlight, and congestion bar matrix. |
| `src/components/NetworksTable.tsx` | Sortable, searchable, band-filterable access point grid with graph pin toggles. |
| `src/components/NetworkDrawer.tsx` | Slide-over detail inspector per BSSID with dedicated 60s trace, radio properties, overlapping peers, and per-network RSSI override slider. |
| `src/components/AlertsView.tsx` | Alert rule editor (CRUD, threshold sliders, audio/banner flags), OS notification permission trigger, test alert button, and filterable/exportable log. |
| `src/components/HistoryView.tsx` | Timed session recording, quick buffer snapshot capture, replay chart, summary stats, and CSV/JSON export. |
| `src/components/DesktopSetupView.tsx` | Runtime diagnostics, polling/tray settings, Electron file inventory, and copyable build commands. |
| `src/components/Sidebar.tsx` | Responsive navigation shell (232px fixed desktop sidebar, slide-over mobile drawer), live mode indicator, and light/dark theme toggle. |
| `src/components/ToastStack.tsx` | Bottom-right live alert banner stack with acknowledge/dismiss actions. |
| `src/App.tsx` | Top-level layout shell, single-row header, keyboard shortcuts (`1–5`, `Space`, `Esc`), KPI strip, and view routing. |

---

## 4. Security Architecture

### 4.1 Electron Process Isolation
`electron/main.ts` configures `BrowserWindow` with hardened defaults:
- `contextIsolation: true` — Renderer cannot access Node.js globals or mutate preload internals.
- `nodeIntegration: false` — No direct `require()` or OS access from UI code.
- `sandbox: true` — OS-level renderer sandboxing enabled.
- `preload.ts` exposes only an explicit allowlisted surface (`window.electronAPI`) of async `ipcRenderer.invoke` wrappers and a single unsubscribe-safe listener (`onScanTrigger`).

### 4.2 Safe Subprocess Execution
`electron/wifiScanner.ts` uses `promisify(execFile)` exclusively—never `exec()` or string-interpolated shells—eliminating command injection risk. Every invocation sets a strict timeout:
- Linux (`nmcli`): `4000 ms`
- Windows (`netsh`): `4000 ms`
- macOS (`system_profiler`): `6000 ms`

### 4.3 Renderer Input & Output Safety
- All dynamic values (SSID, BSSID, messages) are rendered via React JSX escaping (no `dangerouslySetInnerHTML`).
- CSV export in `AlertsView` and `HistoryView` double-quote escapes embedded quotes (`""`).
- No API keys, credentials, or external network requests are used at runtime (fonts loaded from Google Fonts with system fallbacks when offline).

### 4.4 Security Recommendations for Production Hardening
- Add a strict `Content-Security-Policy` meta tag or `session.defaultSession.webRequest.onHeadersReceived` header once bundled fonts are self-hosted for fully air-gapped desktop installs.
- Validate IPC payload schemas inside `ipcMain.handle('app:setPreferences', ...)` and `ipcMain.handle('wifi:notify', ...)` with explicit type/range checks.
- Code-sign and notarize macOS binaries (required for reliable Wi-Fi/Location permission prompts on macOS 14+) and Authenticode-sign Windows executables.

---

## 5. Electron IPC Contract

| Channel | Direction | Payload | Return | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `app:version` | Renderer → Main (`invoke`) | `void` | `string` | Returns `app.getVersion()`. |
| `wifi:scan` | Renderer → Main (`invoke`) | `void` | `{ networks, source: 'native' \| 'unavailable', message? }` | Runs platform-specific OS scanner and normalizes output to `NativeWifiNetwork[]`. |
| `wifi:notify` | Renderer → Main (`invoke`) | `{ title, body, severity }` | `boolean` | Displays native OS notification if enabled and supported; clicking focuses main window. |
| `wifi:updateTray` | Renderer → Main (`invoke`) | `{ rssi, ssid, alertCount }` | `void` | Updates tray tooltip; on macOS, optionally renders live RSSI (`-49 dBm`) beside the menu bar icon. |
| `app:setPreferences` | Renderer → Main (`invoke`) | `DesktopPrefs` | `void` | Updates in-memory tray/notification flags and calls `app.setLoginItemSettings`. |
| `wifi:triggerScan` | Main → Renderer (`send`) | `void` | — | Triggered from the tray context menu "Scan Now" item. |

> **Architectural note:** Currently `useWifiMonitor` drives the polling timer inside the renderer and calls `updateTray` after each scan. When minimized to tray, Chromium background timer throttling can slow down intervals unless `backgroundThrottling: false` is set on `webPreferences` or the polling loop is moved into the main process. See Section 10 for the recommended production refactor.

---

## 6. Native Wi-Fi Scanner Specifications

### 6.1 Normalized Data Model (`WifiNetwork`)
All platform parsers map raw OS output into a uniform schema:
- Identity: `bssid` (uppercase MAC), `ssid` (defaults to `<Hidden Network>`), `vendor`
- Radio: `band` (`2.4 GHz` | `5 GHz` | `6 GHz`), `channel`, `frequencyMhz`, `widthMhz` (`20` | `40` | `80` | `160`)
- Telemetry: `rssi` (dBm), `noise` (dBm), `snr` (dB = `rssi - noise`), `quality` (`0–100%`)
- Link: `security`, `standard` (`Wi-Fi 4` | `5` | `6` | `6E`), `linkRateMbps`, `packetLossPct`, `connected`, `lastSeen` (epoch ms)

### 6.2 Platform Parsers

| Platform | Command | RSSI & Noise Extraction | Caveats |
| :--- | :--- | :--- | :--- |
| **Linux** | `nmcli -t -e yes -f IN-USE,BSSID,SSID,CHAN,FREQ,RATE,SIGNAL,SECURITY device wifi list --rescan auto` | `rssi ≈ round(signal% / 2 - 100)`; default noise `-88 dBm` (2.4 GHz) / `-92 dBm` (5/6 GHz). | Splits on unescaped colons (`/(?<!\\):/`). Requires NetworkManager running. |
| **Windows** | `netsh wlan show networks mode=bssid` | `rssi ≈ round(signal% / 2 - 100)`; default noise `-88` / `-92 dBm`. | Currently does not mark the active connected BSSID (`connected: false`); pair with `netsh wlan show interfaces` to flag the primary link. |
| **macOS** | `system_profiler SPAirPortDataType -json` | Direct dBm/dBm parsing via `spairport_signal_noise` (`-XX dBm / -YY dBm`). Parses 40/80/160 MHz channel width and `6GHz` band flag. | Can take 1–4s per full scan; consider caching or pairing with CoreWLAN (`node-objc`/native helper) for sub-second polling. On macOS 14+, SSID/BSSID redaction may require Location Services permission. |

---

## 7. RF Math & Spectral Analysis

All calculations reside in `src/utils/rfMath.ts`:

### 7.1 Quality & Rating Bands
Linear quality mapping clamps RSSI to `[-100, -40] dBm`:
```text
quality = round(((clamp(rssi, -100, -40) + 100) / 60) * 100)
```
Every semantic state pairs color with an explicit text label and geometric glyph for color-blind accessibility:

| Band | RSSI Range | Label | Glyph |
| :--- | :--- | :--- | :--- |
| Excellent | `≥ -55 dBm` | Strong | `●` |
| Good | `-56 to -65 dBm` | Good | `●` |
| Fair | `-66 to -74 dBm` | Fair | `▲` |
| Weak | `-75 to -83 dBm` | Weak | `▲` |
| Poor | `≤ -84 dBm` | Critical | `✖` |

### 7.2 Frequency Mapping
- **2.4 GHz:** `ch === 14 ? 2484 : 2407 + ch * 5` MHz
- **5 GHz:** `5000 + ch * 5` MHz
- **6 GHz:** `5950 + ch * 5` MHz

### 7.3 Channel Overlap & Congestion Energy Score
Two APs on the same band overlap if their half-width intervals intersect:
```text
(freqA - widthA/2) < (freqB + widthB/2)  AND  (freqA + widthA/2) > (freqB - widthB/2)
```
For each candidate channel `f_c`, `analyzeBandCongestion` sums proximity-weighted relative power:
```text
weight = max(0.15, 1 - |f_ap - f_c| / (width_ap/2 + 5))
relPower = 10 ^ ((rssi_ap + 95) / 20)
energyScore = min(100, round(sum(relPower * weight) * 1.45))
```
`recommendBestChannel` ranks canonical non-overlapping channels (`1, 6, 11` on 2.4 GHz; `36–48, 149–161` on 5 GHz; alternating channels on 6 GHz) by lowest `energyScore`, breaking ties with lowest `overlapCount`.

---

## 8. Alert Engine Design

Managed inside `src/hooks/useWifiMonitor.ts`:

### 8.1 Supported Rule Types
| `type` | Trigger Condition | Default Severity |
| :--- | :--- | :--- |
| `low-rssi` | `net.rssi <= rule.threshold` (default `-70` warning, `-80` critical) | Warning / Critical |
| `rapid-drop` | `peakInWindow - net.rssi >= rule.threshold` within `windowSec` (default `10 dB / 8s`) | Warning |
| `low-snr` | `net.snr <= rule.threshold` (default `18 dB`) | Warning |
| `high-overlap` | `overlaps.length >= rule.threshold` (default `3 APs`) | Notice (`info`) |
| `disconnect` | Previously connected BSSID absent from latest scan | Critical |
| Per-network override | `net.rssi <= customLimit` configured in `NetworkDrawer` | Warning (Critical at `-8 dB` below limit) |

### 8.2 Cooldown & Fan-Out
- Cooldowns are tracked in memory (`lastFiredRef`) keyed by `${ruleId}:${bssid}` to prevent alert storms during sustained fades.
- Triggered events simultaneously:
  1. Prepend to `alerts` (capped at 200 in memory, 150 persisted)
  2. Push to `toastQueue` (max 4 visible)
  3. Increment `alertCount` on per-BSSID stats and active recording session
  4. Play synthesized Web Audio sine chime (`playAlertSound`) if `rule.soundEnabled`
  5. Dispatch native Electron notification or Web Notification if `rule.desktopNotification && prefs.nativeNotifications`

### 8.3 Web Audio Synthesis (`src/utils/audioAlert.ts`)
Uses a lazily instantiated `AudioContext` with exponential attack/release gain envelopes:
- `critical`: 3 descending tones (`880 → 660 → 520 Hz`)
- `warning`: 2 descending tones (`660 → 495 Hz`)
- `info`: 2 soft ascending tones (`523.25 → 659.25 Hz`)

---

## 9. Visualization Pipeline & State Persistence

### 9.1 HiDPI Canvas Rendering
Both `SignalChart.tsx` and `SpectrumChart.tsx` use HTML5 Canvas 2D with `ResizeObserver` and DPR clamping (`Math.min(window.devicePixelRatio || 1, 2)`):
- **Why Canvas over SVG/DOM charting libraries:** Maintains smooth frame times at 500ms polling intervals across 6 simultaneous 360-sample traces without React reconciliation overhead on hundreds of `<path>` nodes.
- **SignalChart:** Fixed Y domain `[-100, -30] dBm`, dynamic X window (`30s`, `60s`, `2m`, `5m`), translucent warning/critical band washes, optional dashed noise floor curve, gradient fill exclusively on the primary trace (index `0`), and nearest-timestamp crosshair tooltip.
- **SpectrumChart:** Fixed band frequency domains (`2400–2495`, `5160–5845`, `5940–6430 MHz`), raised-cosine flat-top cubic Bézier spectral masks, recommended-channel vertical highlight, and 13-channel normalized energy matrix.

### 9.2 Memory Bounds & `localStorage` Keys
| Key | Contents | Retention Limit |
| :--- | :--- | :--- |
| `signalbench_rules_v1` | `AlertRule[]` | Unbounded (user-managed) |
| `signalbench_alerts_v1` | `AlertEvent[]` | Latest 150 events |
| `signalbench_sessions_v1` | `ScanSession[]` | Latest 25 sessions |
| `signalbench_prefs_v1` | `DesktopPrefs` | Single object |
| `signalbench_pinned_v1` | `string[]` (BSSIDs) | Max 6 pinned traces |
| `signalbench_network_thresholds_v1` | `Record<string, number>` | Per-BSSID RSSI overrides |
| `signalbench_theme` | `'dark' \| 'light'` | Single string |

Live ring buffer `samples` is capped in memory at `MAX_SAMPLES = 360` (6 minutes at 1s interval, 30 minutes at 5s interval). On initial mount, 32 historical samples are pre-seeded so graphs render populated on first frame.

---

## 10. Known Constraints & Production Roadmap

For engineering teams evolving this baseline into a distributed enterprise desktop release:

1. **Background Polling Fidelity:** Move the polling timer and alert evaluation into the Electron main process (or set `backgroundThrottling: false`) so 1s alerting remains exact when the window is minimized to tray.
2. **Windows Active Connection Flag:** Extend `scanWindows()` in `electron/wifiScanner.ts` with `netsh wlan show interfaces` to accurately populate `connected: true`, real PHY transmit/receive rate, and radio type.
3. **macOS Scan Latency & Permissions:** Consider a lightweight Swift/CoreWLAN helper binary or `wdutil` adapter to reduce scan latency below 500ms, and bundle an `Info.plist` usage description (`NSLocationUsageDescription`) for macOS 14+ BSSID access.
4. **Offline Font Bundling:** Self-host `IBM Plex Sans` and `JetBrains Mono` `.woff2` assets inside `public/fonts/` so air-gapped desktop installs render identical typography without external Google Fonts requests.
5. **Storage Scaling:** Migrate `ScanSession[]` persistence from `localStorage` (5–10 MB origin limit) to **SQLite** or **IndexedDB** in the main process for multi-hour site surveys.
6. **Alert Recovery Events:** Implement hysteresis-based "recovered" notifications (e.g., RSSI stays above `threshold + 4 dB` for 10s) to automatically mark open alerts as `resolved: true`.
7. **Auto-Update & Code Signing:** Integrate `electron-updater` with signed artifacts via GitHub Releases or an internal artifact server.

---

## 11. Build, Test & Packaging Reference

```bash
# 1. Web preview / development server
npm run dev

# 2. Type-check browser renderer & build production bundle
npm run lint
npm run build

# 3. Install Electron packaging toolchain (desktop build host)
npm install -D electron electron-builder

# 4. Compile Electron main process, preload bridge, and OS scanner
npx tsc -p tsconfig.electron.json

# 5. Launch compiled desktop window locally
npx electron dist-electron/main.js

# 6. Build platform installers (outputs to release/)
npx electron-builder --config electron-builder.json
```

### Verification Checklist
- Confirm `npm run lint` passes with zero errors (`electron/` is intentionally excluded in `tsconfig.json` and checked separately via `tsconfig.electron.json`).
- Confirm `npx tsc -p tsconfig.electron.json` emits `dist-electron/main.js`, `dist-electron/preload.js`, and `dist-electron/wifiScanner.js`.
- Verify tray icon, live RSSI title (macOS), native OS notifications, and minimize-to-tray behavior on each target OS.
- Verify offline launch with network disabled (no unhandled rejections or blank screens).
