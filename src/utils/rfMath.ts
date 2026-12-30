import type {WifiBand, WifiNetwork} from '../types/wifi';

export function rssiToQuality(rssi: number): number {
  if (rssi <= -100) return 0;
  if (rssi >= -40) return 100;
  return Math.round(((rssi + 100) / 60) * 100);
}

export interface SignalRating {
  label: 'Strong' | 'Good' | 'Fair' | 'Weak' | 'Critical';
  textClass: string;
  dotClass: string;
  glyph: string;
}

export function getSignalRating(rssi: number): SignalRating {
  if (rssi >= -55) {
    return {
      label: 'Strong',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      dotClass: 'bg-emerald-500',
      glyph: '●',
    };
  }
  if (rssi >= -65) {
    return {
      label: 'Good',
      textClass: 'text-cyan-600 dark:text-cyan-400',
      dotClass: 'bg-cyan-500',
      glyph: '●',
    };
  }
  if (rssi >= -74) {
    return {
      label: 'Fair',
      textClass: 'text-amber-600 dark:text-amber-400',
      dotClass: 'bg-amber-500',
      glyph: '▲',
    };
  }
  if (rssi >= -83) {
    return {
      label: 'Weak',
      textClass: 'text-orange-600 dark:text-orange-400',
      dotClass: 'bg-orange-500',
      glyph: '▲',
    };
  }
  return {
    label: 'Critical',
    textClass: 'text-rose-600 dark:text-rose-400',
    dotClass: 'bg-rose-500',
    glyph: '✖',
  };
}

export function channelToFrequency(band: WifiBand, channel: number): number {
  if (band === '2.4 GHz') {
    if (channel === 14) return 2484;
    return 2407 + channel * 5;
  }
  if (band === '5 GHz') {
    return 5000 + channel * 5;
  }
  // 6 GHz
  return 5950 + channel * 5;
}

export const BAND_CHANNELS: Record<WifiBand, number[]> = {
  '2.4 GHz': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  '5 GHz': [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165],
  '6 GHz': [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 65, 69, 73, 77, 81, 85, 89, 93],
};

/** Computes how many networks overlap a given network's frequency range */
export function getOverlappingNetworks(
  target: WifiNetwork,
  all: WifiNetwork[],
): WifiNetwork[] {
  const halfA = target.widthMhz / 2;
  const minA = target.frequencyMhz - halfA;
  const maxA = target.frequencyMhz + halfA;
  return all.filter((other) => {
    if (other.bssid === target.bssid || other.band !== target.band) return false;
    const halfB = other.widthMhz / 2;
    const minB = other.frequencyMhz - halfB;
    const maxB = other.frequencyMhz + halfB;
    return minA < maxB && maxA > minB;
  });
}

export interface ChannelCongestion {
  channel: number;
  frequencyMhz: number;
  overlapCount: number;
  energyScore: number; // 0-100 normalized interference score
  peakRssi: number | null;
}

/** Calculates real interference energy per channel from scanned AP masks */
export function analyzeBandCongestion(
  band: WifiBand,
  networks: WifiNetwork[],
): ChannelCongestion[] {
  const bandNets = networks.filter((n) => n.band === band);
  const channels = BAND_CHANNELS[band];

  return channels.map((channel) => {
    const frequencyMhz = channelToFrequency(band, channel);
    let overlapCount = 0;
    let linearPowerSum = 0;
    let peakRssi: number | null = null;

    for (const net of bandNets) {
      const dist = Math.abs(net.frequencyMhz - frequencyMhz);
      const halfWidth = net.widthMhz / 2;
      if (dist <= halfWidth + 2) {
        overlapCount += 1;
        if (peakRssi === null || net.rssi > peakRssi) {
          peakRssi = net.rssi;
        }
        // Weight by spectral proximity
        const weight = Math.max(0.15, 1 - dist / (halfWidth + 5));
        // Convert dBm to relative mW scale anchored around -95 dBm
        const relPower = Math.pow(10, (net.rssi + 95) / 20);
        linearPowerSum += relPower * weight;
      }
    }

    const energyScore = Math.min(100, Math.round(linearPowerSum * 1.45));
    return {
      channel,
      frequencyMhz,
      overlapCount,
      energyScore,
      peakRssi,
    };
  });
}

export function recommendBestChannel(
  band: WifiBand,
  congestion: ChannelCongestion[],
): ChannelCongestion | null {
  if (congestion.length === 0) return null;
  // For 2.4 GHz, prefer non-overlapping standard channels 1, 6, 11
  const candidates =
    band === '2.4 GHz'
      ? congestion.filter((c) => c.channel === 1 || c.channel === 6 || c.channel === 11)
      : band === '5 GHz'
        ? congestion.filter((c) => [36, 40, 44, 48, 149, 153, 157, 161].includes(c.channel))
        : congestion.filter((_, i) => i % 2 === 0);

  const pool = candidates.length > 0 ? candidates : congestion;
  return [...pool].sort((a, b) => a.energyScore - b.energyScore || a.overlapCount - b.overlapCount)[0];
}

export function formatTimeShort(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], {type: mimeType});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const TRACE_COLORS = [
  '#22d3ee', // Primary cyan
  '#a78bfa', // Violet
  '#34d399', // Emerald
  '#fbbf24', // Amber
  '#fb7185', // Rose
  '#60a5fa', // Blue
];

export const TRACE_COLORS_LIGHT = [
  '#0891b2',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#e11d48',
  '#2563eb',
];
