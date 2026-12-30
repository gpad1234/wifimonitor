import {useEffect, useMemo, useRef, useState} from 'react';
import type {WifiBand, WifiNetwork} from '../types/wifi';
import {
  TRACE_COLORS,
  TRACE_COLORS_LIGHT,
  analyzeBandCongestion,
  channelToFrequency,
  recommendBestChannel,
} from '../utils/rfMath';

interface SpectrumChartProps {
  networks: WifiNetwork[];
  band: WifiBand;
  isDark: boolean;
  onSelectNetwork: (bssid: string) => void;
}

const BAND_RANGE: Record<WifiBand, {minFreq: number; maxFreq: number}> = {
  '2.4 GHz': {minFreq: 2400, maxFreq: 2495},
  '5 GHz': {minFreq: 5160, maxFreq: 5845},
  '6 GHz': {minFreq: 5940, maxFreq: 6430},
};

const MIN_DBM = -100;
const MAX_DBM = -30;

export function SpectrumChart({
  networks,
  band,
  isDark,
  onSelectNetwork,
}: SpectrumChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(800);
  const [hoveredFreq, setHoveredFreq] = useState<number | null>(null);
  const height = 340;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setWidth(Math.max(280, Math.floor(entry.contentRect.width)));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bandNetworks = useMemo(
    () => networks.filter((n) => n.band === band).sort((a, b) => b.rssi - a.rssi),
    [networks, band],
  );

  const congestion = useMemo(
    () => analyzeBandCongestion(band, networks),
    [band, networks],
  );

  const bestChannel = useMemo(
    () => recommendBestChannel(band, congestion),
    [band, congestion],
  );

  const palette = isDark ? TRACE_COLORS : TRACE_COLORS_LIGHT;
  const pad = {top: 22, right: 20, bottom: 36, left: 48};
  const range = BAND_RANGE[band];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    ctx.clearRect(0, 0, width, height);

    const freqToX = (f: number) =>
      pad.left + ((f - range.minFreq) / (range.maxFreq - range.minFreq)) * plotW;
    const dbmToY = (dbm: number) => {
      const clamped = Math.max(MIN_DBM, Math.min(MAX_DBM, dbm));
      return pad.top + ((MAX_DBM - clamped) / (MAX_DBM - MIN_DBM)) * plotH;
    };

    const gridColor = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.08)';
    const labelColor = isDark ? '#94a3b8' : '#64748b';
    ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';

    // Y gridlines
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const dbm of [-30, -40, -50, -60, -70, -80, -90, -100]) {
      const y = Math.round(dbmToY(dbm)) + 0.5;
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();
      ctx.fillStyle = labelColor;
      ctx.fillText(`${dbm}`, pad.left - 8, y);
    }

    // Channel X ticks
    const tickChannels =
      band === '2.4 GHz'
        ? [1, 3, 6, 9, 11, 13]
        : band === '5 GHz'
          ? [36, 48, 64, 100, 116, 132, 149, 165]
          : [1, 17, 33, 49, 65, 81, 93];

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const ch of tickChannels) {
      const f = channelToFrequency(band, ch);
      const x = Math.round(freqToX(f)) + 0.5;
      ctx.strokeStyle = gridColor;
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
      ctx.fillStyle = labelColor;
      ctx.fillText(`Ch ${ch}`, x, pad.top + plotH + 8);
    }

    // Highlight recommended cleanest channel with subtle vertical band
    if (bestChannel) {
      const bx1 = freqToX(bestChannel.frequencyMhz - 10);
      const bx2 = freqToX(bestChannel.frequencyMhz + 10);
      ctx.fillStyle = isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.1)';
      ctx.fillRect(bx1, pad.top, Math.max(4, bx2 - bx1), plotH);
      ctx.fillStyle = isDark ? '#34d399' : '#059669';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`Best: ${bestChannel.channel}`, (bx1 + bx2) / 2, pad.top - 4);
    }

    // Clip spectral masks
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    // Draw RF spectral masks (raised-cosine flat-top OFDM lobes)
    bandNetworks.forEach((net, idx) => {
      const color = palette[idx % palette.length];
      const half = net.widthMhz / 2;
      const shoulder = half * 0.68;
      const baseY = dbmToY(MIN_DBM);
      const peakY = dbmToY(net.rssi);

      const xL0 = freqToX(net.frequencyMhz - half - 2);
      const xL1 = freqToX(net.frequencyMhz - shoulder);
      const xR1 = freqToX(net.frequencyMhz + shoulder);
      const xR0 = freqToX(net.frequencyMhz + half + 2);

      ctx.beginPath();
      ctx.moveTo(xL0, baseY);
      ctx.bezierCurveTo(
        xL0 + (xL1 - xL0) * 0.45,
        baseY,
        xL0 + (xL1 - xL0) * 0.55,
        peakY,
        xL1,
        peakY,
      );
      ctx.lineTo(xR1, peakY);
      ctx.bezierCurveTo(
        xR1 + (xR0 - xR1) * 0.45,
        peakY,
        xR1 + (xR0 - xR1) * 0.55,
        baseY,
        xR0,
        baseY,
      );
      ctx.closePath();

      ctx.save();
      ctx.globalAlpha = net.connected ? 0.24 : 0.12;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = color;
      ctx.lineWidth = net.connected ? 2.2 : 1.5;
      ctx.stroke();

      // Label above curve
      const centerX = freqToX(net.frequencyMhz);
      ctx.font = '500 11px "IBM Plex Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = isDark ? '#e2e8f0' : '#0f172a';
      ctx.fillText(net.ssid, centerX, Math.max(pad.top + 14, peakY - 5));
    });

    // Hover crosshair frequency probe
    if (hoveredFreq !== null) {
      const hx = Math.round(freqToX(hoveredFreq)) + 0.5;
      ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.35)' : 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, pad.top);
      ctx.lineTo(hx, pad.top + plotH);
      ctx.stroke();
    }

    ctx.restore();

    // Axes frame
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left + 0.5, pad.top);
    ctx.lineTo(pad.left + 0.5, pad.top + plotH + 0.5);
    ctx.lineTo(pad.left + plotW, pad.top + plotH + 0.5);
    ctx.stroke();
  }, [width, height, bandNetworks, band, bestChannel, isDark, palette, hoveredFreq, range, pad.left, pad.right, pad.top, pad.bottom]);

  const hoveredNetworks = useMemo(() => {
    if (hoveredFreq === null) return [];
    return bandNetworks.filter(
      (n) => Math.abs(n.frequencyMhz - hoveredFreq) <= n.widthMhz / 2 + 2,
    );
  }, [hoveredFreq, bandNetworks]);

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {band} Spectral Occupancy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {range.minFreq}–{range.maxFreq} MHz · {bandNetworks.length} active access points
              {bestChannel ? ` · Recommended cleanest channel: Ch ${bestChannel.channel}` : ''}
            </p>
          </div>
          {hoveredFreq !== null && (
            <div className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
              {hoveredFreq.toFixed(0)} MHz · {hoveredNetworks.length} overlapping
            </div>
          )}
        </div>

        <div ref={containerRef} className="relative w-full">
          <canvas
            ref={canvasRef}
            style={{width, height}}
            className="block cursor-crosshair"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const plotW = width - pad.left - pad.right;
              const rel = (e.clientX - rect.left - pad.left) / plotW;
              if (rel >= 0 && rel <= 1) {
                setHoveredFreq(range.minFreq + rel * (range.maxFreq - range.minFreq));
              } else {
                setHoveredFreq(null);
              }
            }}
            onMouseLeave={() => setHoveredFreq(null)}
            aria-label={`${band} Wi-Fi channel spectrum graph`}
          />
        </div>
      </div>

      {/* Per-channel congestion bar matrix */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] p-5">
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Channel Interference Matrix
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Lower energy score indicates cleaner airtime
          </span>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-[repeat(13,minmax(0,1fr))] gap-2">
          {congestion.slice(0, 13).map((ch) => {
            const isBest = bestChannel?.channel === ch.channel;
            const barTone =
              ch.energyScore >= 65
                ? 'bg-rose-500'
                : ch.energyScore >= 35
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            return (
              <div
                key={ch.channel}
                className={`flex flex-col items-center rounded-md border px-2 py-2.5 ${
                  isBest
                    ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-500/5'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {ch.channel}
                </span>
                <div className="w-full h-14 flex items-end justify-center my-2 bg-slate-100 dark:bg-slate-800/70 rounded-sm overflow-hidden">
                  <div
                    className={`w-full transition-all duration-200 ${barTone}`}
                    style={{height: `${Math.max(4, ch.energyScore)}%`}}
                  />
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {ch.energyScore}
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">
                  {ch.overlapCount} AP{ch.overlapCount === 1 ? '' : 's'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Band AP summary table */}
      {bandNetworks.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Active {band} Networks
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-5 font-medium">SSID</th>
                  <th className="py-2.5 px-3 font-medium">Channel</th>
                  <th className="py-2.5 px-3 font-medium text-right">Center Freq</th>
                  <th className="py-2.5 px-3 font-medium text-right">Width</th>
                  <th className="py-2.5 px-3 font-medium text-right">RSSI</th>
                  <th className="py-2.5 px-5 font-medium text-right">SNR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {bandNetworks.map((net, idx) => (
                  <tr
                    key={net.bssid}
                    onClick={() => onSelectNetwork(net.bssid)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-slate-100">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="w-2.5 h-0.5 shrink-0"
                          style={{backgroundColor: palette[idx % palette.length]}}
                        />
                        <span>{net.ssid}</span>
                        {net.connected && (
                          <span className="text-[11px] font-normal text-cyan-600 dark:text-cyan-400">
                            · Connected
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      Ch {net.channel}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-400">
                      {net.frequencyMhz} MHz
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-600 dark:text-slate-400">
                      {net.widthMhz} MHz
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-900 dark:text-slate-100">
                      {net.rssi.toFixed(1)} dBm
                    </td>
                    <td className="py-2.5 px-5 font-mono tabular-nums text-right text-slate-600 dark:text-slate-300">
                      {net.snr.toFixed(1)} dB
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
