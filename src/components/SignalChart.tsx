import {useEffect, useMemo, useRef, useState} from 'react';
import type {SignalSample, WifiNetwork} from '../types/wifi';
import {TRACE_COLORS, TRACE_COLORS_LIGHT, formatTimeShort} from '../utils/rfMath';

interface SignalChartProps {
  samples: SignalSample[];
  networks: WifiNetwork[];
  visibleBssids: string[];
  windowSec: number;
  thresholdDbm: number;
  criticalDbm?: number;
  isDark: boolean;
  height?: number;
  showNoise?: boolean;
  onSelectNetwork?: (bssid: string) => void;
}

const MIN_DBM = -100;
const MAX_DBM = -30;

export function SignalChart({
  samples,
  networks,
  visibleBssids,
  windowSec,
  thresholdDbm,
  criticalDbm,
  isDark,
  height = 310,
  showNoise = false,
  onSelectNetwork,
}: SignalChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({width: 800, height});
  const [hoverX, setHoverX] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        setSize({width: w, height});
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [height]);

  const palette = isDark ? TRACE_COLORS : TRACE_COLORS_LIGHT;

  const visibleSamples = useMemo(() => {
    if (samples.length === 0) return [];
    const latestTs = samples[samples.length - 1].timestamp;
    const cutoff = latestTs - windowSec * 1000;
    const filtered = samples.filter((s) => s.timestamp >= cutoff);
    return filtered.length > 0 ? filtered : samples.slice(-2);
  }, [samples, windowSec]);

  const netMap = useMemo(() => {
    const m = new Map<string, WifiNetwork>();
    for (const n of networks) m.set(n.bssid, n);
    return m;
  }, [networks]);

  // Chart padding constants
  const pad = {top: 18, right: 16, bottom: 28, left: 48};

  // Determine hovered sample
  const hoveredInfo = useMemo(() => {
    if (hoverX === null || visibleSamples.length === 0) return null;
    const plotW = size.width - pad.left - pad.right;
    if (plotW <= 0) return null;
    const rel = Math.max(0, Math.min(1, (hoverX - pad.left) / plotW));
    const latestTs = visibleSamples[visibleSamples.length - 1].timestamp;
    const earliestTs = latestTs - windowSec * 1000;
    const targetTs = earliestTs + rel * (windowSec * 1000);

    let closestIdx = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < visibleSamples.length; i++) {
      const diff = Math.abs(visibleSamples[i].timestamp - targetTs);
      if (diff < bestDiff) {
        bestDiff = diff;
        closestIdx = i;
      }
    }
    const sample = visibleSamples[closestIdx];
    const xPos =
      pad.left +
      Math.max(0, Math.min(1, (sample.timestamp - earliestTs) / (windowSec * 1000))) * plotW;

    return {sample, xPos};
  }, [hoverX, visibleSamples, size.width, windowSec, pad.left, pad.right]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = size.width;
    const H = size.height;
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    ctx.clearRect(0, 0, W, H);

    const dbmToY = (dbm: number) => {
      const clamped = Math.max(MIN_DBM, Math.min(MAX_DBM, dbm));
      const ratio = (MAX_DBM - clamped) / (MAX_DBM - MIN_DBM);
      return pad.top + ratio * plotH;
    };

    const gridColor = isDark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.08)';
    const axisTextColor = isDark ? '#94a3b8' : '#64748b';
    const fontMono = '11px "JetBrains Mono", ui-monospace, monospace';

    // Subtle zone wash below alert threshold
    const threshY = dbmToY(thresholdDbm);
    ctx.fillStyle = isDark ? 'rgba(245, 158, 11, 0.05)' : 'rgba(245, 158, 11, 0.06)';
    ctx.fillRect(pad.left, threshY, plotW, pad.top + plotH - threshY);

    if (typeof criticalDbm === 'number') {
      const critY = dbmToY(criticalDbm);
      ctx.fillStyle = isDark ? 'rgba(244, 63, 94, 0.06)' : 'rgba(225, 29, 72, 0.06)';
      ctx.fillRect(pad.left, critY, plotW, pad.top + plotH - critY);
    }

    // Horizontal dBm grid lines
    const dbmTicks = [-30, -40, -50, -60, -70, -80, -90, -100];
    ctx.font = fontMono;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const tick of dbmTicks) {
      const y = Math.round(dbmToY(tick)) + 0.5;
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = axisTextColor;
      ctx.fillText(`${tick}`, pad.left - 8, y);
    }

    // Vertical time grid lines
    const timeTickCount = Math.min(6, Math.max(4, Math.floor(plotW / 120)));
    const latestTs =
      visibleSamples.length > 0
        ? visibleSamples[visibleSamples.length - 1].timestamp
        : Date.now();
    const earliestTs = latestTs - windowSec * 1000;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= timeTickCount; i++) {
      const frac = i / timeTickCount;
      const x = Math.round(pad.left + frac * plotW) + 0.5;
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();

      const ts = earliestTs + frac * windowSec * 1000;
      const label = i === timeTickCount ? 'now' : formatTimeShort(ts);
      ctx.fillStyle = axisTextColor;
      ctx.fillText(label, x, pad.top + plotH + 8);
    }

    // Dashed warning threshold line
    ctx.save();
    ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.72)' : 'rgba(217, 119, 6, 0.8)';
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pad.left, threshY);
    ctx.lineTo(pad.left + plotW, threshY);
    ctx.stroke();
    ctx.restore();

    ctx.font = fontMono;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = isDark ? '#fbbf24' : '#b45309';
    ctx.fillText(`Warn ${thresholdDbm} dBm`, pad.left + 6, threshY - 3);

    if (typeof criticalDbm === 'number') {
      const critY = dbmToY(criticalDbm);
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(251, 113, 133, 0.65)' : 'rgba(225, 29, 72, 0.7)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(pad.left, critY);
      ctx.lineTo(pad.left + plotW, critY);
      ctx.stroke();
      ctx.restore();
    }

    // Draw clip region for traces
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, pad.top, plotW, plotH);
    ctx.clip();

    // Optional noise floor trace for primary network
    if (showNoise && visibleBssids.length > 0 && visibleSamples.length > 1) {
      const primaryId = visibleBssids[0];
      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.5)' : 'rgba(100, 116, 139, 0.55)';
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      let started = false;
      for (const s of visibleSamples) {
        const reading = s.readings[primaryId];
        if (!reading) continue;
        const x = pad.left + ((s.timestamp - earliestTs) / (windowSec * 1000)) * plotW;
        const y = dbmToY(reading.noise);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw signal traces (primary last so it sits on top)
    const orderedIds = [...visibleBssids].reverse();
    orderedIds.forEach((bssid) => {
      const colorIdx = visibleBssids.indexOf(bssid);
      const color = palette[colorIdx % palette.length];
      const isPrimary = colorIdx === 0;

      const pts: Array<{x: number; y: number; rssi: number}> = [];
      for (const s of visibleSamples) {
        const reading = s.readings[bssid];
        if (!reading) continue;
        const x = pad.left + ((s.timestamp - earliestTs) / (windowSec * 1000)) * plotW;
        const y = dbmToY(reading.rssi);
        pts.push({x, y, rssi: reading.rssi});
      }
      if (pts.length === 0) return;

      // Subtle area fill under primary trace only
      if (isPrimary && pts.length > 1) {
        const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
        grad.addColorStop(0, isDark ? 'rgba(34, 211, 238, 0.22)' : 'rgba(8, 145, 178, 0.16)');
        grad.addColorStop(1, isDark ? 'rgba(34, 211, 238, 0.0)' : 'rgba(8, 145, 178, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pad.top + plotH);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = isPrimary ? 2.2 : 1.5;
      ctx.globalAlpha = isPrimary ? 1 : 0.85;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Latest sample terminal marker
      const last = pts[pts.length - 1];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(last.x, last.y, isPrimary ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Crosshair hover guide line and points
    if (hoveredInfo) {
      ctx.strokeStyle = isDark ? 'rgba(226, 232, 240, 0.35)' : 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(hoveredInfo.xPos) + 0.5, pad.top);
      ctx.lineTo(Math.round(hoveredInfo.xPos) + 0.5, pad.top + plotH);
      ctx.stroke();

      visibleBssids.forEach((bssid, idx) => {
        const reading = hoveredInfo.sample.readings[bssid];
        if (!reading) return;
        const y = dbmToY(reading.rssi);
        ctx.fillStyle = isDark ? '#0B0E14' : '#ffffff';
        ctx.strokeStyle = palette[idx % palette.length];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hoveredInfo.xPos, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    ctx.restore();

    // Axis border frame (bottom + left hairlines)
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left + 0.5, pad.top);
    ctx.lineTo(pad.left + 0.5, pad.top + plotH + 0.5);
    ctx.lineTo(pad.left + plotW, pad.top + plotH + 0.5);
    ctx.stroke();
  }, [
    size,
    visibleSamples,
    visibleBssids,
    windowSec,
    thresholdDbm,
    criticalDbm,
    isDark,
    palette,
    showNoise,
    hoveredInfo,
    pad.left,
    pad.right,
    pad.top,
    pad.bottom,
  ]);

  // Compute tooltip positioning so it never clips off either side
  const tooltipOnLeft = hoveredInfo ? hoveredInfo.xPos > size.width * 0.62 : false;

  return (
    <div ref={containerRef} className="relative w-full select-none">
      <canvas
        ref={canvasRef}
        style={{width: size.width, height: size.height}}
        className="block cursor-crosshair"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHoverX(e.clientX - rect.left);
        }}
        onMouseLeave={() => setHoverX(null)}
        aria-label="Real-time Wi-Fi signal strength graph in dBm"
      />

      {/* Interactive hover probe readout */}
      {hoveredInfo && (
        <div
          className="pointer-events-none absolute top-4 z-10 min-w-[205px] rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0F141D]/95 backdrop-blur-sm px-3 py-2 shadow-sm"
          style={{
            left: tooltipOnLeft ? undefined : Math.min(size.width - 220, hoveredInfo.xPos + 14),
            right: tooltipOnLeft ? Math.max(12, size.width - hoveredInfo.xPos + 14) : undefined,
          }}
        >
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1 mb-1.5 tabular-nums">
            {formatTimeShort(hoveredInfo.sample.timestamp)}
          </div>
          <div className="space-y-1">
            {visibleBssids.map((bssid, idx) => {
              const reading = hoveredInfo.sample.readings[bssid];
              if (!reading) return null;
              const net = netMap.get(bssid);
              return (
                <div
                  key={bssid}
                  className="flex items-center justify-between gap-3 text-[11px]"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-0.5 shrink-0"
                      style={{backgroundColor: palette[idx % palette.length]}}
                    />
                    <span className="truncate text-slate-700 dark:text-slate-200 max-w-[115px]">
                      {net?.ssid ?? bssid}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                    {reading.rssi.toFixed(1)} <span className="text-slate-400">dBm</span>
                  </span>
                </div>
              );
            })}
            {showNoise && visibleBssids[0] && hoveredInfo.sample.readings[visibleBssids[0]] && (
              <div className="flex items-center justify-between gap-3 pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">Noise floor</span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {hoveredInfo.sample.readings[visibleBssids[0]].noise.toFixed(1)} dBm
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Trace legend strip below canvas */}
      {visibleBssids.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-xs">
          {visibleBssids.map((bssid, idx) => {
            const net = netMap.get(bssid);
            const color = palette[idx % palette.length];
            return (
              <button
                key={bssid}
                type="button"
                onClick={() => onSelectNetwork?.(bssid)}
                className="flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="w-3 h-0.5 shrink-0" style={{backgroundColor: color}} />
                <span className="font-medium truncate max-w-[150px]">{net?.ssid ?? bssid}</span>
                {net && (
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {net.rssi.toFixed(0)} dBm · Ch {net.channel}
                  </span>
                )}
              </button>
            );
          })}
          {showNoise && (
            <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span className="w-3 border-t border-dashed border-slate-400" />
              <span>Noise floor</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
