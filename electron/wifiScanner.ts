import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execFileAsync = promisify(execFile);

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
    {timeout: 4000},
  );

  const now = Date.now();
  const lines = stdout.split(/\r?\n/).filter(Boolean);
  const nets: NativeWifiNetwork[] = [];

  for (const line of lines) {
    // Split on unescaped colons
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
      bssid: bssid.toUpperCase(),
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
    {timeout: 4000},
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
      bssid: currentBssid.toUpperCase(),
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

/** macOS scanner using system_profiler SPAirPortDataType */
async function scanMacOS(): Promise<NativeWifiNetwork[]> {
  const {stdout} = await execFileAsync(
    'system_profiler',
    ['SPAirPortDataType', '-json'],
    {timeout: 6000},
  );
  const parsed = JSON.parse(stdout) as {
    SPAirPortDataType?: Array<{
      spairport_airport_interfaces?: Array<{
        spairport_current_network_information?: {
          _name?: string;
          spairport_network_channel?: string;
          spairport_network_bssid?: string;
          spairport_security_mode?: string;
          spairport_signal_noise?: string;
          spairport_network_rate?: number;
        };
        spairport_airport_other_local_wireless_networks?: Array<{
          _name?: string;
          spairport_network_channel?: string;
          spairport_network_bssid?: string;
          spairport_security_mode?: string;
          spairport_signal_noise?: string;
        }>;
      }>;
    }>;
  };

  const iface = parsed.SPAirPortDataType?.[0]?.spairport_airport_interfaces?.[0];
  if (!iface) return [];
  const now = Date.now();
  const nets: NativeWifiNetwork[] = [];

  const parseEntry = (
    entry: {
      _name?: string;
      spairport_network_channel?: string;
      spairport_network_bssid?: string;
      spairport_security_mode?: string;
      spairport_signal_noise?: string;
      spairport_network_rate?: number;
    },
    connected: boolean,
  ) => {
    const chMatch = (entry.spairport_network_channel || '').match(/(\d+)/);
    const channel = chMatch ? Number.parseInt(chMatch[1], 10) : 1;
    const snMatch = (entry.spairport_signal_noise || '').match(/(-?\d+)\s*dBm\s*\/\s*(-?\d+)\s*dBm/);
    const rssi = snMatch ? Number.parseInt(snMatch[1], 10) : -70;
    const noise = snMatch ? Number.parseInt(snMatch[2], 10) : -92;
    const {band, freq} = channelToBandAndFreq(channel);
    const is6G = (entry.spairport_network_channel || '').includes('6GHz');
    const finalBand = is6G ? '6 GHz' : band;

    nets.push({
      bssid: (entry.spairport_network_bssid || `MAC-${nets.length}`).toUpperCase(),
      ssid: entry._name || '<Hidden Network>',
      vendor: 'Unknown',
      band: finalBand,
      channel,
      frequencyMhz: is6G ? 5950 + channel * 5 : freq,
      widthMhz: (entry.spairport_network_channel || '').includes('160MHz')
        ? 160
        : (entry.spairport_network_channel || '').includes('80MHz')
          ? 80
          : (entry.spairport_network_channel || '').includes('40MHz')
            ? 40
            : 20,
      rssi,
      noise,
      snr: rssi - noise,
      quality: rssiToQuality(rssi),
      security: (entry.spairport_security_mode || 'Unknown').replace('spairport_security_mode_', ''),
      standard: is6G ? 'Wi-Fi 6E' : finalBand === '5 GHz' ? 'Wi-Fi 6' : 'Wi-Fi 5',
      linkRateMbps: entry.spairport_network_rate || 0,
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

export async function scanNativeWifi(): Promise<{
  networks: NativeWifiNetwork[];
  source: 'native' | 'unavailable';
  message?: string;
}> {
  try {
    if (process.platform === 'linux') {
      const networks = await scanLinux();
      return {networks, source: networks.length > 0 ? 'native' : 'unavailable'};
    }
    if (process.platform === 'win32') {
      const networks = await scanWindows();
      return {networks, source: networks.length > 0 ? 'native' : 'unavailable'};
    }
    if (process.platform === 'darwin') {
      const networks = await scanMacOS();
      return {networks, source: networks.length > 0 ? 'native' : 'unavailable'};
    }
    return {
      networks: [],
      source: 'unavailable',
      message: `Unsupported platform: ${process.platform}`,
    };
  } catch (err) {
    return {
      networks: [],
      source: 'unavailable',
      message: err instanceof Error ? err.message : 'Wi-Fi scan command unavailable',
    };
  }
}
