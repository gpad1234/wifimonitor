import {useState} from 'react';
import {Camera, Circle, Download, Square, Trash2} from 'lucide-react';
import type {ScanSession} from '../types/wifi';
import {downloadTextFile, formatDuration, formatTimeShort} from '../utils/rfMath';
import {SignalChart} from './SignalChart';

interface HistoryViewProps {
  sessions: ScanSession[];
  isRecording: boolean;
  recordingElapsedMs: number;
  onStartRecording: () => void;
  onStopRecording: (label?: string) => void;
  onSaveSnapshot: (name?: string) => void;
  onDeleteSession: (id: string) => void;
  thresholdDbm: number;
  isDark: boolean;
}

export function HistoryView({
  sessions,
  isRecording,
  recordingElapsedMs,
  onStartRecording,
  onStopRecording,
  onSaveSnapshot,
  onDeleteSession,
  thresholdDbm,
  isDark,
}: HistoryViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(sessions[0]?.id ?? null);
  const [labelInput, setLabelInput] = useState('');

  const selected = sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null;

  const exportSessionCsv = (session: ScanSession) => {
    const bssids = session.networksSnapshot.map((n) => n.bssid);
    const header = ['timestamp', ...bssids.map((b) => {
      const n = session.networksSnapshot.find((x) => x.bssid === b);
      return `"${(n?.ssid ?? b).replace(/"/g, '""')} (${b}) dBm"`;
    })].join(',');
    const rows = session.samples.map((s) => {
      const vals = bssids.map((b) => s.readings[b]?.rssi ?? '');
      return [`"${new Date(s.timestamp).toISOString()}"`, ...vals].join(',');
    });
    downloadTextFile(
      `${session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      [header, ...rows].join('\n'),
      'text/csv',
    );
  };

  const exportSessionJson = (session: ScanSession) => {
    downloadTextFile(
      `${session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`,
      JSON.stringify(session, null, 2),
      'application/json',
    );
  };

  const primaryStats = selected ? selected.statsByBssid[selected.primaryBssid] : undefined;
  const replayWindowSec = selected
    ? Math.max(20, Math.ceil((selected.endedAt - selected.startedAt) / 1000) + 2)
    : 60;

  return (
    <div className="space-y-6">
      {/* Recording controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Session Recording
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isRecording
              ? `Recording in progress · ${formatDuration(recordingElapsedMs)} elapsed`
              : 'Record a timed survey walk or save the current ring buffer as a replayable snapshot.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="Optional session label"
            className="h-8 w-44 px-2.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          {isRecording ? (
            <button
              type="button"
              onClick={() => {
                onStopRecording(labelInput);
                setLabelInput('');
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop & save
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartRecording}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Circle className="w-3 h-3 fill-current" />
              Start recording
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onSaveSnapshot(labelInput);
              setLabelInput('');
            }}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            Save snapshot
          </button>
        </div>
      </div>

      {/* Main split */}
      {sessions.length === 0 ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] py-16 px-6 text-center">
          <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No saved scan sessions yet
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Click Save snapshot to capture the active graph buffer, or start a recording while walking between rooms to compare RSSI stability.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Saved sessions list */}
          <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {sessions.map((ses) => {
              const active = selected?.id === ses.id;
              return (
                <div
                  key={ses.id}
                  onClick={() => setSelectedId(ses.id)}
                  className={`px-4 py-3 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                    active
                      ? 'bg-cyan-50/70 dark:bg-cyan-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                      {ses.name}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {formatTimeShort(ses.startedAt)} · {formatDuration(ses.endedAt - ses.startedAt)} · {ses.samples.length} pts
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {ses.primarySsid} · {ses.alertCount} alert{ses.alertCount === 1 ? '' : 's'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(ses.id);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer shrink-0"
                    aria-label={`Delete ${ses.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Selected session replay */}
          {selected && (
            <div className="lg:col-span-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {selected.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {selected.primarySsid} · {selected.networksSnapshot.length} networks ·{' '}
                    {selected.samples.length} samples · {selected.scenario}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => exportSessionCsv(selected)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSessionJson(selected)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    JSON
                  </button>
                </div>
              </div>

              {primaryStats && (
                <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 py-3">
                  {[
                    ['Min RSSI', `${primaryStats.minRssi.toFixed(1)} dBm`],
                    ['Avg RSSI', `${primaryStats.avgRssi.toFixed(1)} dBm`],
                    ['Max RSSI', `${primaryStats.maxRssi.toFixed(1)} dBm`],
                    ['Avg SNR', `${primaryStats.avgSnr.toFixed(1)} dB`],
                  ].map(([k, v]) => (
                    <div key={k} className="px-3 first:pl-0">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{k}</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                        {v}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <SignalChart
                samples={selected.samples}
                networks={selected.networksSnapshot}
                visibleBssids={selected.networksSnapshot.slice(0, 4).map((n) => n.bssid)}
                windowSec={replayWindowSec}
                thresholdDbm={thresholdDbm}
                isDark={isDark}
                height={260}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
