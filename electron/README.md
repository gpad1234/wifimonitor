# SignalBench Desktop (Electron)

This project ships with a complete Electron main process (`electron/main.ts`), secure preload bridge (`electron/preload.ts`), and cross-platform native Wi-Fi scanner (`electron/wifiScanner.ts`).

## Install Electron Packaging Dependencies

```bash
npm install -D electron electron-builder
```

## Compile Electron Main Process

```bash
npx tsc electron/main.ts electron/preload.ts electron/wifiScanner.ts --outDir dist-electron --module commonjs --target es2022 --esModuleInterop --skipLibCheck
```

## Build & Run Desktop App

```bash
npm run build
ELECTRON_ENTRY=dist-electron/main.js npx electron dist-electron/main.js
```

## Package Installers (macOS / Windows / Linux)

```bash
npx electron-builder --config electron-builder.json
```

Native scanner support:
- **Linux**: `nmcli` (NetworkManager)
- **Windows**: `netsh wlan show networks mode=bssid`
- **macOS**: `system_profiler SPAirPortDataType -json`

When no physical Wi-Fi adapter is available (or in a standard browser), SignalBench runs its built-in RF environment simulator.
