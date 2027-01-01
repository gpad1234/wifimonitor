import {execFile} from 'node:child_process';
import {existsSync} from 'node:fs';
import {promisify} from 'node:util';

const execFileAsync = promisify(execFile);

const AIRPORT_BIN =
  '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport';

export interface NativeWifiNetwork {
  bssid: string;
  ssid: string;
  vendor: string;
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  channel: number;
  frequencyMhz: number;
  widthMhz: 20 | 40 | 80 | 160;
  rssi: number;
  noise: number;
  snr: number;
  quality: number;
  security: string;
  standard: 'Wi-Fi 4' | 'Wi-Fi 5' | 'Wi-Fi 6' | 'Wi-Fi 6E';
  linkRateMbps: number;
  packetLossPct: number;
  connected: boolean;
  lastSeen: number;
}

function rssiToQuality(rssi: number): number {
  if (rssi <= -100) return 0;
  if (rssi >= -40) return 100;
  return Math.round(((rssi + 100) / 60) * 100);
}

function channelToBandAndFreq(channel: number): {
  band: '2.4 GHz' | '5 GHz' | '6 GHz';
  freq: number;
} {
  if (channel <= 14) {
    return {
      band: '2.4 GHz',
      freq: channel === 14 ? 2484 : 2407 + channel * 5,
    };
  }
  return {
    band: '5 GHz',
    freq: 5000 + channel * 5,
  };
}

function parseWidth(raw: string, band: '2.4 GHz' | '5 GHz' | '6 GHz'): 20 | 40 | 80 | 160 {
  if (raw.includes('160')) return 160;
  if (raw.includes('80')) return 80;
  if (raw.includes('40') || raw.includes('+1') || raw.includes('-1')) return 40;
  return band === '2.4 GHz' ? 20 : 80;
}

function normalizeMac(mac: string): string {
  return mac
    .split(':')
    .map((part) => part.padStart(2, '0'))
    .join(':')
    .toUpperCase();
}

/** Linux scanner using nmcli (safe execFile, no shell interpolation) */
async function scanLinux(): Promise<NativeWifiNetwork[]> {
  const {stdout} = await execFileAsync(
    'nmcli',
    [
      '-t',
      '-e',
      'yes',
      '-f',
      'IN-USE,BSSID,SSID,CHAN,FREQ,RATE,SIGNAL,SECURITY',
      'device',
      'wifi',
      'list',
      '--rescan',
      'auto',
    ],
    {timeout: 8000, maxBuffer: 4 * 1024 * 1024},
  );

  const now = Date.now();
  const lines = stdout.split(/\r?\n/).filter(Boolean);
  const nets: NativeWifiNetwork[] = [];

  for (const line of lines) {
    const parts = line.split(/(?<!\\):/).map((s) => s.replace(/\\:/g, ':').trim());
    if (parts.length < 8) continue;
    const [inUse, bssid, ssid, chanStr, freqStr, rateStr, signalStr, security] = parts;
    if (!bssid) continue;
    const channel = Number.parseInt(chanStr, 10) || 1;
    const freqParsed = Number.parseInt(freqStr, 10);
    const {band, freq} = channelToBandAndFreq(channel);
    const frequencyMhz = freqParsed > 1000 ? freqParsed : freq;
    const quality = Number.parseInt(signalStr, 10) || 0;
    const rssi = Math.round(quality / 2 - 100);
    const noise = band === '2.4 GHz' ? -88 : -92;
    const linkRateMbps = Number.parseInt(rateStr, 10) || 0;

    nets.push({
      bssid: normalizeMac(bssid),
      ssid: ssid || '<Hidden Network>',
      vendor: 'Unknown',
      band: frequencyMhz >= 5925 ? '6 GHz' : band,
      channel,
      frequencyMhz,
      widthMhz: band === '2.4 GHz' ? 20 : 80,
      rssi,
      noise,
      snr: rssi - noise,
      quality,
      security: security || 'Open',
      standard: frequencyMhz >= 5925 ? 'Wi-Fi 6E' : band === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
      linkRateMbps,
      packetLossPct: 0,
      connected: inUse === '*',
      lastSeen: now,
    });
  }
  return nets;
}

/** Windows scanner using netsh wlan show networks mode=bssid */
async function scanWindows(): Promise<NativeWifiNetwork[]> {
  const {stdout} = await execFileAsync(
    'netsh',
    ['wlan', 'show', 'networks', 'mode=bssid'],
    {timeout: 8000, maxBuffer: 4 * 1024 * 1024},
  );
  const now = Date.now();
  const nets: NativeWifiNetwork[] = [];
  let currentSsid = '<Hidden Network>';
  let currentSecurity = 'Unknown';
  let currentBssid = '';
  let currentSignal = 0;
  let currentChannel = 1;

  const flush = () => {
    if (!currentBssid) return;
    const rssi = Math.round(currentSignal / 2 - 100);
    const {band, freq} = channelToBandAndFreq(currentChannel);
    const noise = band === '2.4 GHz' ? -88 : -92;
    nets.push({
      bssid: normalizeMac(currentBssid),
      ssid: currentSsid,
      vendor: 'Unknown',
      band,
      channel: currentChannel,
      frequencyMhz: freq,
      widthMhz: band === '2.4 GHz' ? 20 : 80,
      rssi,
      noise,
      snr: rssi - noise,
      quality: rssiToQuality(rssi),
      security: currentSecurity,
      standard: band === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
      linkRateMbps: 0,
      packetLossPct: 0,
      connected: false,
      lastSeen: now,
    });
    currentBssid = '';
  };

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^SSID\s+\d+\s*:/.test(line)) {
      flush();
      currentSsid = line.split(':').slice(1).join(':').trim() || '<Hidden Network>';
    } else if (/^Authentication\s*:/.test(line)) {
      currentSecurity = line.split(':').slice(1).join(':').trim() || 'Unknown';
    } else if (/^BSSID\s+\d+\s*:/.test(line)) {
      flush();
      currentBssid = line.split(':').slice(1).join(':').trim();
    } else if (/^Signal\s*:/.test(line)) {
      currentSignal = Number.parseInt(line.split(':')[1] || '0', 10) || 0;
    } else if (/^Channel\s*:/.test(line)) {
      currentChannel = Number.parseInt(line.split(':')[1] || '1', 10) || 1;
    }
  }
  flush();
  return nets;
}

/**
 * Stand-in ID for when macOS withholds the BSSID (no Location Services access).
 * Access points sharing a name and channel collapse into one entry.
 */
function placeholderId(ssid: string, channel: number): string {
  return `NOBSSID-${ssid}-CH${channel}`;
}

/** Fast macOS scanner using Apple's legacy airport CLI (present on macOS 12/13) */
async function scanMacOSAirport(): Promise<NativeWifiNetwork[]> {
  if (!existsSync(AIRPORT_BIN)) return [];

  const now = Date.now();
  const byBssid = new Map<string, NativeWifiNetwork>();
  let connectedBssid = '';
  let connectedSsid = '';

  // 1. Query current connected link (-I is very fast, ~50ms)
  try {
    const {stdout: infoOut} = await execFileAsync(AIRPORT_BIN, ['-I'], {
      timeout: 3000,
    });
    const kv = new Map<string, string>();
    for (const rawLine of infoOut.split(/\r?\n/)) {
      const idx = rawLine.indexOf(':');
      if (idx === -1) continue;
      kv.set(rawLine.slice(0, idx).trim(), rawLine.slice(idx + 1).trim());
    }

    const rssi = Number.parseInt(kv.get('agrCtlRSSI') || '', 10);
    const noise = Number.parseInt(kv.get('agrCtlNoise') || '', 10);
    const rawChan = kv.get('channel') || '1';
    const channel = Number.parseInt(rawChan, 10) || 1;
    const rawBssid = kv.get('BSSID') || '';
    const ssid = kv.get('SSID') || '<Hidden Network>';
    const txRate = Number.parseInt(kv.get('lastTxRate') || '0', 10) || 0;
    const linkAuth = kv.get('link auth') || 'Unknown';
    const state = kv.get('state') || '';

    if (state === 'running' && Number.isFinite(rssi) && rssi !== 0) {
      const bssid = rawBssid ? normalizeMac(rawBssid) : placeholderId(ssid, channel);
      connectedBssid = bssid;
      connectedSsid = ssid;
      const {band, freq} = channelToBandAndFreq(channel);
      const safeNoise = Number.isFinite(noise) && noise !== 0 ? noise : band === '2.4 GHz' ? -88 : -92;
      byBssid.set(bssid, {
        bssid,
        ssid,
        vendor: 'Unknown',
        band,
        channel,
        frequencyMhz: freq,
        widthMhz: parseWidth(rawChan, band),
        rssi,
        noise: safeNoise,
        snr: rssi - safeNoise,
        quality: rssiToQuality(rssi),
        security: linkAuth.toUpperCase(),
        standard: band === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
        linkRateMbps: txRate,
        packetLossPct: 0,
        connected: true,
        lastSeen: now,
      });
    }
  } catch {
    // Continue to nearby scan even if -I fails
  }

  // 2. Scan nearby access points (-s takes ~1-3s on macOS 12/13)
  try {
    const {stdout: scanOut} = await execFileAsync(AIRPORT_BIN, ['-s'], {
      timeout: 8000,
      maxBuffer: 4 * 1024 * 1024,
    });
    const lines = scanOut.split(/\r?\n/).slice(1).filter(Boolean);
    for (const line of lines) {
      // Anchor on the RSSI, channel and HT columns so SSIDs containing spaces parse
      // cleanly. The BSSID column is blank without Location Services access.
      const match = line.match(
        /^(.*?)\s+(?:([0-9a-fA-F]{1,2}(?::[0-9a-fA-F]{1,2}){5})\s+)?(-\d+)\s+(\d+(?:,[+-]?\d+)?)\s+[YN]\s+\S+\s*(.*)$/,
      );
      if (!match) continue;
      const [, rawSsid, rawBssid, rssiStr, rawChan, security] = match;
      const ssid = rawSsid.trim() || '<Hidden Network>';
      const rssi = Number.parseInt(rssiStr, 10);
      const channel = Number.parseInt(rawChan, 10) || 1;
      if (!Number.isFinite(rssi)) continue;
      const bssid = rawBssid ? normalizeMac(rawBssid) : placeholderId(ssid, channel);

      const existing = byBssid.get(bssid);
      if (existing) {
        existing.security = security.trim() || existing.security;
        existing.widthMhz = parseWidth(rawChan, existing.band);
        // Several access points can share a placeholder ID: keep the strongest.
        if (!rawBssid && !existing.connected && rssi > existing.rssi) {
          existing.rssi = rssi;
          existing.snr = rssi - existing.noise;
          existing.quality = rssiToQuality(rssi);
        }
        continue;
      }

      const {band, freq} = channelToBandAndFreq(channel);
      const noise = band === '2.4 GHz' ? -88 : -92;
      const isConnected =
        (connectedBssid && bssid === connectedBssid) ||
        (!connectedBssid && connectedSsid !== '' && ssid === connectedSsid);

      byBssid.set(bssid, {
        bssid,
        ssid,
        vendor: 'Unknown',
        band,
        channel,
        frequencyMhz: freq,
        widthMhz: parseWidth(rawChan, band),
        rssi,
        noise,
        snr: rssi - noise,
        quality: rssiToQuality(rssi),
        security: security.trim() || 'Open',
        standard: band === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
        linkRateMbps: 0,
        packetLossPct: 0,
        connected: Boolean(isConnected),
        lastSeen: now,
      });
    }
  } catch {
    // If -s fails or is deprecated (macOS 14.4+), still return connected -I entry if found
  }

  return Array.from(byBssid.values()).sort((a, b) => Number(b.connected) - Number(a.connected) || b.rssi - a.rssi);
}

/** Fallback macOS scanner using system_profiler SPAirPortDataType */
async function scanMacOSProfiler(): Promise<NativeWifiNetwork[]> {
  const {stdout} = await execFileAsync(
    'system_profiler',
    ['SPAirPortDataType', '-json'],
    {timeout: 15000, maxBuffer: 10 * 1024 * 1024},
  );
  const parsed = JSON.parse(stdout) as {
    SPAirPortDataType?: Array<{
      spairport_airport_interfaces?: Array<{
        spairport_current_network_information?: Record<string, unknown>;
        spairport_airport_other_local_wireless_networks?: Array<Record<string, unknown>>;
      }>;
    }>;
  };

  const iface = parsed.SPAirPortDataType?.[0]?.spairport_airport_interfaces?.[0];
  if (!iface) return [];
  const now = Date.now();
  const nets: NativeWifiNetwork[] = [];

  const parseEntry = (entry: Record<string, unknown>, connected: boolean) => {
    const chStr = String(entry.spairport_network_channel || '');
    const chMatch = chStr.match(/(\d+)/);
    const channel = chMatch ? Number.parseInt(chMatch[1], 10) : 1;
    const snStr = String(entry.spairport_signal_noise || '');
    const snMatch = snStr.match(/(-?\d+)\s*dBm\s*\/\s*(-?\d+)\s*dBm/i);
    const rssi = snMatch ? Number.parseInt(snMatch[1], 10) : -70;
    const noise = snMatch ? Number.parseInt(snMatch[2], 10) : -92;
    const {band, freq} = channelToBandAndFreq(channel);
    const is6G = /6\s*GHz/i.test(chStr);
    const finalBand = is6G ? '6 GHz' : band;
    const rawBssid = String(entry.spairport_network_bssid || '').trim();
    const name = String(entry._name || '<Hidden Network>');
    const rate = Number(entry.spairport_network_rate || 0) || 0;

    nets.push({
      bssid: rawBssid ? normalizeMac(rawBssid) : `AP-${finalBand.replace(/\s+/g, '')}-${channel}-${nets.length}`,
      ssid: name,
      vendor: 'Unknown',
      band: finalBand,
      channel,
      frequencyMhz: is6G ? 5950 + channel * 5 : freq,
      widthMhz: parseWidth(chStr, finalBand),
      rssi,
      noise,
      snr: rssi - noise,
      quality: rssiToQuality(rssi),
      security: String(entry.spairport_security_mode || 'Unknown').replace(
        'spairport_security_mode_',
        '',
      ),
      standard: is6G ? 'Wi-Fi 6E' : finalBand === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
      linkRateMbps: rate,
      packetLossPct: 0,
      connected,
      lastSeen: now,
    });
  };

  if (iface.spairport_current_network_information) {
    parseEntry(iface.spairport_current_network_information, true);
  }
  for (const other of iface.spairport_airport_other_local_wireless_networks || []) {
    parseEntry(other, false);
  }
  return nets;
}

async function scanMacOS(): Promise<NativeWifiNetwork[]> {
  // Prefer fast airport CLI (sub-second on macOS 12/13), then system_profiler
  const airportNets = await scanMacOSAirport();
  if (airportNets.length > 0) return airportNets;
  return scanMacOSProfiler();
}

let inFlightScan: Promise<{
  networks: NativeWifiNetwork[];
  source: 'native' | 'unavailable';
  message?: string;
}> | null = null;

export async function scanNativeWifi(): Promise<{
  networks: NativeWifiNetwork[];
  source: 'native' | 'unavailable';
  message?: string;
}> {
  if (inFlightScan) return inFlightScan;

  inFlightScan = (async () => {
    try {
      if (process.platform === 'linux') {
        const networks = await scanLinux();
        return {
          networks,
          source: networks.length > 0 ? 'native' : 'unavailable',
          message: networks.length === 0 ? 'nmcli returned no Wi-Fi networks.' : undefined,
        };
      }
      if (process.platform === 'win32') {
        const networks = await scanWindows();
        return {
          networks,
          source: networks.length > 0 ? 'native' : 'unavailable',
          message: networks.length === 0 ? 'netsh returned no Wi-Fi networks.' : undefined,
        };
      }
      if (process.platform === 'darwin') {
        const networks = await scanMacOS();
        return {
          networks,
          source: networks.length > 0 ? 'native' : 'unavailable',
          message:
            networks.length === 0
              ? 'macOS Wi-Fi scan returned no networks. Ensure Wi-Fi is turned on.'
              : undefined,
        };
      }
      return {
        networks: [],
        source: 'unavailable',
        message: `Unsupported platform: ${process.platform}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Wi-Fi scan command unavailable';
      console.error('[SignalBench wifiScanner]', msg);
      return {
        networks: [],
        source: 'unavailable',
        message: msg,
      };
    } finally {
      inFlightScan = null;
    }
  })();

  return inFlightScan;
}
