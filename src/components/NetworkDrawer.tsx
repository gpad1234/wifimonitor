import {Pin, X} from 'lucide-react';
import type {NetworkStats, SignalSample, WifiNetwork} from '../types/wifi';
import {getOverlappingNetworks, getSignalRating} from '../utils/rfMath';
import {SignalChart} from './SignalChart';

interface NetworkDrawerProps {
  network: WifiNetwork | null;
  allNetworks: WifiNetwork[];
  samples: SignalSample[];
  stats?: NetworkStats;
  isPinned: boolean;
  onTogglePin: (bssid: string) => void;
  customThreshold: number | undefined;
  defaultThreshold: number;
  onSetCustomThreshold: (bssid: string, value: number | null) => void;
  onClose: () => void;
  isDark: boolean;
}

export function NetworkDrawer({
  network,
  allNetworks,
  samples,
  stats,
  isPinned,
  onTogglePin,
  customThreshold,
  defaultThreshold,
  onSetCustomThreshold,
  onClose,
  isDark,
}: NetworkDrawerProps) {
  if (!network) return null;

  const rating = getSignalRating(network.rssi);
  const overlaps = getOverlappingNetworks(network, allNetworks);
  const effectiveThreshold = customThreshold ?? defaultThreshold;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-[440px] flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141D] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {network.ssid}
              </h2>
              {network.connected && (
                <span className="text-xs text-cyan-600 dark:text-cyan-400 shrink-0">
                  · Connected
                </span>
              )}
            </div>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {network.bssid.startsWith('NOBSSID-') ? 'BSSID unavailable' : network.bssid} · {network.vendor}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(network.bssid)}
              className={`px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isPinned
                  ? 'border-cyan-500/50 bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              {isPinned ? 'Pinned' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              aria-label="Close network details"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Primary readout */}
          <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Current Signal</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {network.rssi.toFixed(1)}
                </span>
                <span className="font-mono text-xs text-slate-400">dBm</span>
              </div>
              <div className={`mt-1 text-xs font-medium ${rating.textClass}`}>
                {rating.glyph} {rating.label} ({network.quality}% quality)
              </div>
            </div>
            <div className="text-right font-mono text-xs tabular-nums space-y-1 text-slate-600 dark:text-slate-300">
              <div>Min {stats ? stats.minRssi.toFixed(1) : '—'} dBm</div>
              <div>Avg {stats ? stats.avgRssi.toFixed(1) : '—'} dBm</div>
              <div>Max {stats ? stats.maxRssi.toFixed(1) : '—'} dBm</div>
            </div>
          </div>

          {/* Dedicated signal trace */}
          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Live Signal Trace (60s)
            </div>
            <div className="rounded-md border border-slate-200 dark:border-slate-800 p-2 bg-slate-50/60 dark:bg-[#0B0E14]">
              <SignalChart
                samples={samples}
                networks={[network]}
                visibleBssids={[network.bssid]}
                windowSec={60}
                thresholdDbm={effectiveThreshold}
                isDark={isDark}
                height={180}
                showNoise
              />
            </div>
          </div>

          {/* Per-network custom alert threshold */}
          <div className="space-y-2.5 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Per-network alert threshold
              </span>
              {customThreshold !== undefined ? (
                <button
                  type="button"
                  onClick={() => onSetCustomThreshold(network.bssid, null)}
                  className="text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                >
                  Reset to global
                </button>
              ) : (
                <span className="text-slate-400">Using global ({defaultThreshold} dBm)</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={-95}
                max={-40}
                step={1}
                value={effectiveThreshold}
                onChange={(e) => onSetCustomThreshold(network.bssid, Number(e.target.value))}
                className="flex-1 cursor-pointer"
              />
              <span className="font-mono text-xs tabular-nums w-16 text-right text-slate-900 dark:text-slate-100">
                {effectiveThreshold} dBm
              </span>
            </div>
          </div>

          {/* Radio properties */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
            {[
              ['Band', network.band],
              ['Channel', `Ch ${network.channel} (${network.frequencyMhz} MHz)`],
              ['Channel Width', `${network.widthMhz} MHz`],
              ['Standard', network.standard],
              ['Noise Floor', `${network.noise.toFixed(1)} dBm`],
              ['SNR', `${network.snr.toFixed(1)} dB`],
              ['Link Rate', `${network.linkRateMbps} Mbps`],
              ['Est. Packet Loss', `${network.packetLossPct.toFixed(1)}%`],
              ['Security', network.security],
              ['Samples Logged', stats ? String(stats.sampleCount) : '0'],
            ].map(([label, value]) => (
              <div key={label} className="border-b border-slate-100 dark:border-slate-800/70 pb-2">
                <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                <dd className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {/* Overlapping access points */}
          <div>
            <h3 className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Overlapping Access Points ({overlaps.length})
            </h3>
            {overlaps.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No neighboring networks overlap this channel width.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-md border border-slate-200 dark:border-slate-800">
                {overlaps.map((o) => (
                  <div
                    key={o.bssid}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {o.ssid}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Ch {o.channel} · {o.widthMhz} MHz
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                      {o.rssi.toFixed(1)} dBm
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
