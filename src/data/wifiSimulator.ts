import type {WifiNetwork, WifiScenario} from '../types/wifi';
import {channelToFrequency, rssiToQuality} from '../utils/rfMath';

interface SimSeed {
  bssid: string;
  ssid: string;
  vendor: string;
  band: WifiNetwork['band'];
  channel: number;
  widthMhz: WifiNetwork['widthMhz'];
  baseRssi: number;
  baseNoise: number;
  volatility: number;
  security: string;
  standard: WifiNetwork['standard'];
  maxRateMbps: number;
  connected?: boolean;
}

const SCENARIO_SEEDS: Record<WifiScenario, SimSeed[]> = {
  office: [
    {
      bssid: 'A4:2B:8C:14:9E:01',
      ssid: 'Northwing-Corp-5G',
      vendor: 'Ubiquiti Networks',
      band: '5 GHz',
      channel: 149,
      widthMhz: 80,
      baseRssi: -49,
      baseNoise: -93,
      volatility: 2.2,
      security: 'WPA3-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 1200,
      connected: true,
    },
    {
      bssid: 'A4:2B:8C:14:9E:02',
      ssid: 'Northwing-Corp-6E',
      vendor: 'Ubiquiti Networks',
      band: '6 GHz',
      channel: 37,
      widthMhz: 160,
      baseRssi: -54,
      baseNoise: -96,
      volatility: 2.8,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6E',
      maxRateMbps: 2400,
    },
    {
      bssid: 'A4:2B:8C:14:9E:03',
      ssid: 'Northwing-Guest',
      vendor: 'Ubiquiti Networks',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 20,
      baseRssi: -58,
      baseNoise: -88,
      volatility: 2.5,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 6',
      maxRateMbps: 286,
    },
    {
      bssid: 'B8:50:D8:42:11:A0',
      ssid: 'Lab-IoT-Sensors',
      vendor: 'Cisco Meraki',
      band: '2.4 GHz',
      channel: 1,
      widthMhz: 20,
      baseRssi: -64,
      baseNoise: -89,
      volatility: 3.1,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 4',
      maxRateMbps: 144,
    },
    {
      bssid: 'C0:56:27:77:0F:2C',
      ssid: 'EastAnnex-Mesh',
      vendor: 'Aruba Networks',
      band: '5 GHz',
      channel: 36,
      widthMhz: 80,
      baseRssi: -68,
      baseNoise: -92,
      volatility: 3.6,
      security: 'WPA2-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 866,
    },
    {
      bssid: 'D8:47:32:90:4A:11',
      ssid: 'Studio-Backhaul',
      vendor: 'TP-Link',
      band: '5 GHz',
      channel: 153,
      widthMhz: 40,
      baseRssi: -73,
      baseNoise: -91,
      volatility: 3.2,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 400,
    },
    {
      bssid: 'E4:F0:42:19:BC:77',
      ssid: 'Lobby-Public',
      vendor: 'Ruckus Wireless',
      band: '2.4 GHz',
      channel: 11,
      widthMhz: 20,
      baseRssi: -77,
      baseNoise: -87,
      volatility: 4.0,
      security: 'Open (OWE)',
      standard: 'Wi-Fi 5',
      maxRateMbps: 130,
    },
    {
      bssid: 'F0:9F:C2:33:88:1E',
      ssid: 'PrintServer-Direct',
      vendor: 'HP Inc.',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 20,
      baseRssi: -81,
      baseNoise: -88,
      volatility: 2.9,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 4',
      maxRateMbps: 72,
    },
  ],
  apartment: [
    {
      bssid: '3C:84:6A:20:4E:91',
      ssid: 'HomeFiber-5G',
      vendor: 'eero Inc.',
      band: '5 GHz',
      channel: 44,
      widthMhz: 80,
      baseRssi: -52,
      baseNoise: -91,
      volatility: 3.0,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6',
      maxRateMbps: 1200,
      connected: true,
    },
    {
      bssid: '3C:84:6A:20:4E:90',
      ssid: 'HomeFiber-2.4G',
      vendor: 'eero Inc.',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 40,
      baseRssi: -47,
      baseNoise: -84,
      volatility: 3.4,
      security: 'WPA2/WPA3',
      standard: 'Wi-Fi 6',
      maxRateMbps: 573,
    },
    {
      bssid: '78:D2:94:AB:12:04',
      ssid: 'Apt4B-Studio',
      vendor: 'Netgear',
      band: '2.4 GHz',
      channel: 3,
      widthMhz: 40,
      baseRssi: -61,
      baseNoise: -83,
      volatility: 3.8,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 300,
    },
    {
      bssid: '18:E8:29:5C:F1:80',
      ssid: 'MapleMesh-6E',
      vendor: 'ASUS',
      band: '6 GHz',
      channel: 21,
      widthMhz: 160,
      baseRssi: -66,
      baseNoise: -95,
      volatility: 3.1,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6E',
      maxRateMbps: 1800,
    },
    {
      bssid: '50:D4:F7:31:99:2A',
      ssid: 'Xfinity-Guest-402',
      vendor: 'CommScope',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 20,
      baseRssi: -68,
      baseNoise: -84,
      volatility: 4.5,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 144,
    },
    {
      bssid: '94:A6:7E:01:44:BC',
      ssid: 'Unit5A-Fiber',
      vendor: 'Google Nest',
      band: '5 GHz',
      channel: 40,
      widthMhz: 80,
      baseRssi: -71,
      baseNoise: -90,
      volatility: 3.6,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6',
      maxRateMbps: 866,
    },
    {
      bssid: 'AC:9E:17:84:6D:12',
      ssid: 'Neighbor-ATT',
      vendor: 'ARRIS',
      band: '2.4 GHz',
      channel: 11,
      widthMhz: 20,
      baseRssi: -74,
      baseNoise: -83,
      volatility: 3.9,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 4',
      maxRateMbps: 144,
    },
    {
      bssid: '24:4B:FE:63:77:0F',
      ssid: 'Rooftop-Cam-Net',
      vendor: 'TP-Link',
      band: '5 GHz',
      channel: 149,
      widthMhz: 40,
      baseRssi: -80,
      baseNoise: -92,
      volatility: 4.2,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 400,
    },
  ],
  'signal-drop': [
    {
      bssid: 'A4:2B:8C:14:9E:01',
      ssid: 'Northwing-Corp-5G',
      vendor: 'Ubiquiti Networks',
      band: '5 GHz',
      channel: 149,
      widthMhz: 80,
      baseRssi: -55,
      baseNoise: -91,
      volatility: 4.0,
      security: 'WPA3-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 1200,
      connected: true,
    },
    {
      bssid: 'A4:2B:8C:14:9E:02',
      ssid: 'Warehouse-AP-2',
      vendor: 'Ubiquiti Networks',
      band: '2.4 GHz',
      channel: 1,
      widthMhz: 20,
      baseRssi: -63,
      baseNoise: -86,
      volatility: 4.4,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 144,
    },
    {
      bssid: 'B8:50:D8:42:11:A0',
      ssid: 'LoadingDock-5G',
      vendor: 'Cisco Meraki',
      band: '5 GHz',
      channel: 36,
      widthMhz: 80,
      baseRssi: -71,
      baseNoise: -90,
      volatility: 4.8,
      security: 'WPA2-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 866,
    },
    {
      bssid: 'D8:47:32:90:4A:11',
      ssid: 'Backup-LTE-Hotspot',
      vendor: 'Netgear',
      band: '2.4 GHz',
      channel: 11,
      widthMhz: 20,
      baseRssi: -58,
      baseNoise: -88,
      volatility: 2.1,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 286,
    },
  ],
  congestion: [
    {
      bssid: '10:FE:ED:11:22:01',
      ssid: 'ConfRoom-Main',
      vendor: 'Cisco',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 40,
      baseRssi: -50,
      baseNoise: -80,
      volatility: 4.2,
      security: 'WPA2-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 573,
      connected: true,
    },
    {
      bssid: '10:FE:ED:11:22:02',
      ssid: 'ExpoBooth-Alpha',
      vendor: 'Aruba Networks',
      band: '2.4 GHz',
      channel: 6,
      widthMhz: 20,
      baseRssi: -54,
      baseNoise: -79,
      volatility: 4.8,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 5',
      maxRateMbps: 144,
    },
    {
      bssid: '10:FE:ED:11:22:03',
      ssid: 'ExpoBooth-Beta',
      vendor: 'Ubiquiti Networks',
      band: '2.4 GHz',
      channel: 5,
      widthMhz: 40,
      baseRssi: -57,
      baseNoise: -79,
      volatility: 5.1,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 6',
      maxRateMbps: 286,
    },
    {
      bssid: '10:FE:ED:11:22:04',
      ssid: 'MediaStream-5G',
      vendor: 'Ruckus Wireless',
      band: '5 GHz',
      channel: 36,
      widthMhz: 80,
      baseRssi: -56,
      baseNoise: -86,
      volatility: 3.9,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6',
      maxRateMbps: 1200,
    },
    {
      bssid: '10:FE:ED:11:22:05',
      ssid: 'PressRoom-Hotspot',
      vendor: 'Apple',
      band: '2.4 GHz',
      channel: 7,
      widthMhz: 20,
      baseRssi: -62,
      baseNoise: -80,
      volatility: 4.0,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6',
      maxRateMbps: 144,
    },
    {
      bssid: '10:FE:ED:11:22:06',
      ssid: 'Keynote-Backstage',
      vendor: 'Meraki',
      band: '5 GHz',
      channel: 40,
      widthMhz: 80,
      baseRssi: -63,
      baseNoise: -86,
      volatility: 3.8,
      security: 'WPA2-Enterprise',
      standard: 'Wi-Fi 6',
      maxRateMbps: 866,
    },
    {
      bssid: '10:FE:ED:11:22:07',
      ssid: 'Sponsor-Lounge',
      vendor: 'TP-Link',
      band: '2.4 GHz',
      channel: 4,
      widthMhz: 20,
      baseRssi: -66,
      baseNoise: -81,
      volatility: 3.5,
      security: 'WPA2-PSK',
      standard: 'Wi-Fi 4',
      maxRateMbps: 144,
    },
    {
      bssid: '10:FE:ED:11:22:08',
      ssid: 'Venue-6E-Clean',
      vendor: 'Ubiquiti Networks',
      band: '6 GHz',
      channel: 53,
      widthMhz: 160,
      baseRssi: -59,
      baseNoise: -95,
      volatility: 2.3,
      security: 'WPA3-SAE',
      standard: 'Wi-Fi 6E',
      maxRateMbps: 2400,
    },
  ],
};

export const SCENARIO_META: Record<WifiScenario, {label: string; description: string}> = {
  office: {
    label: 'Office Floor',
    description: 'Clean dual-band and 6 GHz enterprise layout with mild roaming variance',
  },
  apartment: {
    label: 'Dense Apartment',
    description: 'Crowded 2.4 GHz neighbors with overlapping 40 MHz channels',
  },
  'signal-drop': {
    label: 'Signal Drop Test',
    description: 'Periodic RSSI fadeouts designed to trigger threshold and drop alerts',
  },
  congestion: {
    label: 'Channel Congestion',
    description: 'Heavy co-channel interference on 2.4 GHz and elevated noise floor',
  },
};

export class WifiSimulator {
  private scenario: WifiScenario = 'office';
  private tick = 0;
  private state: Map<string, number> = new Map();

  constructor(initialScenario: WifiScenario = 'office') {
    this.setScenario(initialScenario);
  }

  public setScenario(scenario: WifiScenario) {
    this.scenario = scenario;
    this.state.clear();
    this.tick = 0;
    for (const seed of SCENARIO_SEEDS[scenario]) {
      this.state.set(seed.bssid, seed.baseRssi);
    }
  }

  public getScenario(): WifiScenario {
    return this.scenario;
  }

  public scan(): WifiNetwork[] {
    this.tick += 1;
    const now = Date.now();
    const seeds = SCENARIO_SEEDS[this.scenario];

    return seeds.map((seed, idx) => {
      const prev = this.state.get(seed.bssid) ?? seed.baseRssi;
      // Smooth mean-reverting random walk for realistic multipath fading
      const pull = (seed.baseRssi - prev) * 0.22;
      const wave = Math.sin((this.tick + idx * 7) * 0.14) * (seed.volatility * 0.55);
      const jitter = (Math.random() - 0.5) * seed.volatility * 1.4;

      let fadePenalty = 0;
      if (this.scenario === 'signal-drop' && seed.connected) {
        // Every ~18 samples produce a distinct realistic drop event to demonstrate alerts
        const cycle = this.tick % 24;
        if (cycle >= 10 && cycle <= 16) {
          fadePenalty = -22 - Math.sin(((cycle - 10) / 6) * Math.PI) * 6;
        }
      } else if (this.scenario === 'office' && seed.connected) {
        // Occasional gentle dip
        const cycle = this.tick % 45;
        if (cycle >= 28 && cycle <= 31) {
          fadePenalty = -10;
        }
      } else if (this.scenario === 'congestion' && seed.band === '2.4 GHz') {
        fadePenalty = (Math.random() < 0.2 ? -6 : 0);
      }

      const rawNext = prev + pull + wave * 0.2 + jitter + fadePenalty * 0.35;
      const target = Math.max(-96, Math.min(-28, Math.round(rawNext * 10) / 10));
      // Store un-faded state baseline slightly blended so recovery is smooth
      this.state.set(seed.bssid, fadePenalty < -8 ? prev * 0.7 + seed.baseRssi * 0.3 : target);

      const noiseShift =
        this.scenario === 'congestion' && seed.band === '2.4 GHz'
          ? Math.sin(this.tick * 0.3) * 3.5 + (Math.random() - 0.5) * 2
          : (Math.random() - 0.5) * 1.8;

      const noise = Math.max(-102, Math.min(-72, Math.round((seed.baseNoise + noiseShift) * 10) / 10));
      const rssi = Math.max(-96, Math.min(-28, Math.round((target + (fadePenalty < -8 ? fadePenalty * 0.45 : 0)) * 10) / 10));
      const snr = Math.max(0, Math.round((rssi - noise) * 10) / 10);
      const quality = rssiToQuality(rssi);

      // Estimate dynamic link rate from SNR
      const rateFactor = Math.max(0.08, Math.min(1, (snr - 6) / 34));
      const linkRateMbps = Math.max(12, Math.round(seed.maxRateMbps * rateFactor));

      // Realistic packet loss grows sharply below -75 dBm or low SNR
      const packetLossPct =
        snr < 14
          ? Math.round((14 - snr) * 1.4 * 10) / 10
          : rssi < -76
            ? Math.round((Math.random() * 2.4 + 0.5) * 10) / 10
            : Math.round(Math.random() * 0.3 * 10) / 10;

      return {
        bssid: seed.bssid,
        ssid: seed.ssid,
        vendor: seed.vendor,
        band: seed.band,
        channel: seed.channel,
        frequencyMhz: channelToFrequency(seed.band, seed.channel),
        widthMhz: seed.widthMhz,
        rssi,
        noise,
        snr,
        quality,
        security: seed.security,
        standard: seed.standard,
        linkRateMbps,
        packetLossPct,
        connected: Boolean(seed.connected),
        lastSeen: now,
      };
    });
  }
}
