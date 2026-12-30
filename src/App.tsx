import {useEffect, useMemo, useState} from 'react';
import {
  Camera,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import {Sidebar} from './components/Sidebar';
import {SignalChart} from './components/SignalChart';
import {SpectrumChart} from './components/SpectrumChart';
import {NetworksTable} from './components/NetworksTable';
import {NetworkDrawer} from './components/NetworkDrawer';
import {AlertsView} from './components/AlertsView';
import {HistoryView} from './components/HistoryView';
import {DesktopSetupView} from './components/DesktopSetupView';
import {ToastStack} from './components/ToastStack';
import {useWifiMonitor} from './hooks/useWifiMonitor';
import {SCENARIO_META} from './data/wifiSimulator';
import type {NavSection, WifiBand, WifiScenario} from './types/wifi';
import {formatTimeShort, getSignalRating} from './utils/rfMath';

const SECTION_TITLES: Record<NavSection, string> = {
  monitor: 'Live Monitor',
  spectrum: 'Channel Spectrum',
  alerts: 'Alerts & Rules',
  history: 'Scan History',
  desktop: 'Desktop App',
};

const TIME_WINDOWS = [
  {sec: 30, label: '30s'},
  {sec: 60, label: '1m'},
  {sec: 120, label: '2m'},
  {sec: 300, label: '5m'},
];

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('monitor');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedBssid, setSelectedBssid] = useState<string | null>(null);
  const [windowSec, setWindowSec] = useState(60);
  const [showNoise, setShowNoise] = useState(true);
  const [spectrumBand, setSpectrumBand] = useState<WifiBand>('2.4 GHz');
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);

  const [isDark, setIsDark] = useState(() => {
    try {
      const saved = localStorage.getItem('signalbench_theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('signalbench_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  const monitor = useWifiMonitor();

  // Keyboard shortcuts: 1-5 navigation, Space pause/resume, Esc close drawer
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setSelectedBssid(null);
      } else if (e.key === ' ') {
        e.preventDefault();
        monitor.setIsPaused((p) => !p);
      } else if (e.key === '1') setActiveSection('monitor');
      else if (e.key === '2') setActiveSection('spectrum');
      else if (e.key === '3') setActiveSection('alerts');
      else if (e.key === '4') setActiveSection('history');
      else if (e.key === '5') setActiveSection('desktop');
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [monitor]);

  const warningRule = monitor.rules.find(
    (r) => r.id === 'rule-low-rssi' || (r.type === 'low-rssi' && r.severity === 'warning'),
  );
  const criticalRule = monitor.rules.find(
    (r) => r.id === 'rule-critical-rssi' || (r.type === 'low-rssi' && r.severity === 'critical'),
  );

  const warningThreshold = warningRule?.threshold ?? -70;
  const criticalThreshold = criticalRule?.threshold ?? -80;

  // Ensure primary connected network is always trace 0 on the main chart
  const chartBssids = useMemo(() => {
    const list: string[] = [];
    if (monitor.primaryNetwork) list.push(monitor.primaryNetwork.bssid);
    for (const id of monitor.pinnedBssids) {
      if (!list.includes(id)) list.push(id);
    }
    return list.slice(0, 6);
  }, [monitor.primaryNetwork, monitor.pinnedBssids]);

  const selectedNetwork = useMemo(
    () => monitor.networks.find((n) => n.bssid === selectedBssid) ?? null,
    [monitor.networks, selectedBssid],
  );

  const primary = monitor.primaryNetwork;
  const primaryRating = primary ? getSignalRating(primary.rssi) : null;
  const primaryStats = primary ? monitor.statsByBssid[primary.bssid] : undefined;

  const handleQuickSnapshot = () => {
    const ses = monitor.saveQuickSnapshot();
    if (ses) {
      setSnapshotNotice('Saved to Scan History');
      window.setTimeout(() => setSnapshotNotice(null), 2200);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        unacknowledgedCount={monitor.unacknowledgedCount}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        source={monitor.source}
        isPaused={monitor.isPaused}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex flex-1 flex-col min-w-0 h-full overflow-hidden">
        {/* Clean single-row top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0E131B]/90 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                SignalBench
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {snapshotNotice && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400 hidden md:inline whitespace-nowrap">
                {snapshotNotice}
              </span>
            )}
            <button
              type="button"
              onClick={() => monitor.setIsPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {monitor.isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable workspace viewport */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="mx-auto max-w-[1380px] space-y-5">
            {activeSection === 'monitor' && (
              <>
                {/* Workspace toolbar: environment selector (when simulated) & quick actions */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    {primary && (
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {primary.ssid}
                      </span>
                    )}
                    {primary && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {primary.band} · Ch {primary.channel} ({primary.widthMhz} MHz)
                        </span>
                      </>
                    )}
                    {monitor.source === 'simulated' && (
                      <>
                        <span aria-hidden="true" className="hidden sm:inline">·</span>
                        <div className="inline-flex items-center gap-1.5">
                          <label htmlFor="scenario-select" className="sr-only">
                            Simulation scenario
                          </label>
                          <select
                            id="scenario-select"
                            value={monitor.scenario}
                            onChange={(e) => monitor.setScenario(e.target.value as WifiScenario)}
                            className="h-7 px-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111620] text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-cyan-500"
                          >
                            {Object.entries(SCENARIO_META).map(([key, meta]) => (
                              <option key={key} value={key}>
                                Scenario: {meta.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleQuickSnapshot}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-[#111620] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Snapshot
                    </button>
                    <button
                      type="button"
                      onClick={monitor.clearBuffer}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-[#111620] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </div>
                </div>

                {/* Single-elevation KPI strip divided by hairlines */}
                <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620]">
                  <div className="px-5 py-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Signal Strength
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {primary ? primary.rssi.toFixed(1) : '—'}
                      </span>
                      <span className="font-mono text-xs text-slate-400">dBm</span>
                    </div>
                    <div className="mt-1 text-xs tabular-nums">
                      {primaryRating ? (
                        <span className={`font-medium ${primaryRating.textClass}`}>
                          {primaryRating.glyph} {primaryRating.label}
                        </span>
                      ) : (
                        '—'
                      )}
                      {primaryStats && (
                        <span className="text-slate-500 dark:text-slate-400">
                          {' '}· Avg {primaryStats.avgRssi.toFixed(1)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Signal-to-Noise (SNR)
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {primary ? primary.snr.toFixed(1) : '—'}
                      </span>
                      <span className="font-mono text-xs text-slate-400">dB</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Noise {primary ? `${primary.noise.toFixed(1)} dBm` : '—'}
                    </div>
                  </div>

                  <div className="px-5 py-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      PHY Link Rate
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {primary ? primary.linkRateMbps : '—'}
                      </span>
                      <span className="font-mono text-xs text-slate-400">Mbps</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {primary ? `${primary.standard} · Loss ${primary.packetLossPct.toFixed(1)}%` : '—'}
                    </div>
                  </div>

                  <div className="px-5 py-4">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Open Alerts
                    </div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span
                        className={`font-mono text-2xl font-semibold tabular-nums ${
                          monitor.unacknowledgedCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {monitor.unacknowledgedCount}
                      </span>
                      <span className="text-xs text-slate-400">unacknowledged</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Threshold {warningThreshold} dBm · {monitor.networks.length} APs
                    </div>
                  </div>
                </div>

                {/* Hero real-time signal strength graph */}
                <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Real-Time Signal Strength
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {chartBssids.length} plotted trace{chartBssids.length === 1 ? '' : 's'} · Hover chart to inspect exact dBm readings
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={showNoise}
                          onChange={(e) => setShowNoise(e.target.checked)}
                          className="accent-cyan-600"
                        />
                        Noise floor
                      </label>

                      <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                        {TIME_WINDOWS.map((tw) => (
                          <button
                            key={tw.sec}
                            type="button"
                            onClick={() => setWindowSec(tw.sec)}
                            className={`px-2.5 py-1 font-mono text-xs tabular-nums rounded transition-colors cursor-pointer whitespace-nowrap ${
                              windowSec === tw.sec
                                ? 'bg-white dark:bg-[#161d2b] text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {tw.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <SignalChart
                    samples={monitor.samples}
                    networks={monitor.networks}
                    visibleBssids={chartBssids}
                    windowSec={windowSec}
                    thresholdDbm={warningThreshold}
                    criticalDbm={criticalThreshold}
                    isDark={isDark}
                    height={310}
                    showNoise={showNoise}
                    onSelectNetwork={setSelectedBssid}
                  />
                </section>

                {/* Lower workspace split: Networks table + Live alerts / quick threshold panel */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-8 min-w-0">
                    <NetworksTable
                      networks={monitor.networks}
                      statsByBssid={monitor.statsByBssid}
                      pinnedBssids={chartBssids}
                      onTogglePin={monitor.togglePin}
                      onSelectNetwork={setSelectedBssid}
                      selectedBssid={selectedBssid}
                      isDark={isDark}
                    />
                  </div>

                  {/* Quick alerts & threshold panel */}
                  <aside className="xl:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Alerts & Threshold
                      </h2>
                      <button
                        type="button"
                        onClick={monitor.triggerTestAlert}
                        className="inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Test
                      </button>
                    </div>

                    {/* Quick warning threshold slider */}
                    <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          Warning threshold
                        </span>
                        <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 font-medium">
                          {warningThreshold} dBm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-90}
                        max={-45}
                        step={1}
                        value={warningThreshold}
                        onChange={(e) => {
                          if (warningRule) {
                            monitor.updateRule(warningRule.id, {
                              threshold: Number(e.target.value),
                            });
                          }
                        }}
                        className="w-full cursor-pointer"
                        aria-label="Global RSSI warning threshold"
                      />
                      <div className="flex justify-between font-mono text-[10px] text-slate-400">
                        <span>-90 dBm</span>
                        <span>-67 dBm</span>
                        <span>-45 dBm</span>
                      </div>
                    </div>

                    {/* Recent alerts feed */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[300px] overflow-y-auto">
                      {monitor.alerts.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          All monitored links are within threshold limits. Raise the slider or switch to Signal Drop Test to trigger live alerts.
                        </div>
                      ) : (
                        monitor.alerts.slice(0, 8).map((alert) => {
                          const sev =
                            alert.severity === 'critical'
                              ? {glyph: '✖', cls: 'text-rose-600 dark:text-rose-400'}
                              : alert.severity === 'warning'
                                ? {glyph: '▲', cls: 'text-amber-600 dark:text-amber-400'}
                                : {glyph: '●', cls: 'text-cyan-600 dark:text-cyan-400'};
                          return (
                            <div
                              key={alert.id}
                              className={`px-4 py-3 text-xs ${alert.acknowledged ? 'opacity-55' : ''}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-medium truncate ${sev.cls}`}>
                                  {sev.glyph} {alert.ruleName}
                                </span>
                                <span className="font-mono text-[10px] tabular-nums text-slate-400 shrink-0">
                                  {formatTimeShort(alert.timestamp)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-slate-600 dark:text-slate-400 line-clamp-2">
                                {alert.message}
                              </p>
                              {!alert.acknowledged && (
                                <button
                                  type="button"
                                  onClick={() => monitor.acknowledgeAlert(alert.id)}
                                  className="mt-1.5 text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                                >
                                  Acknowledge
                                </button>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActiveSection('alerts')}
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 cursor-pointer"
                      >
                        Configure all rules →
                      </button>
                    </div>
                  </aside>
                </div>
              </>
            )}

            {activeSection === 'spectrum' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-800">
                    {(['2.4 GHz', '5 GHz', '6 GHz'] as WifiBand[]).map((band) => (
                      <button
                        key={band}
                        type="button"
                        onClick={() => setSpectrumBand(band)}
                        className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                          spectrumBand === band
                            ? 'bg-white dark:bg-[#161d2b] text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {band}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {monitor.networks.filter((n) => n.band === spectrumBand).length} APs in {spectrumBand}
                  </span>
                </div>
                <SpectrumChart
                  networks={monitor.networks}
                  band={spectrumBand}
                  isDark={isDark}
                  onSelectNetwork={setSelectedBssid}
                />
              </div>
            )}

            {activeSection === 'alerts' && (
              <AlertsView
                rules={monitor.rules}
                alerts={monitor.alerts}
                onUpdateRule={monitor.updateRule}
                onAddRule={monitor.addRule}
                onDeleteRule={monitor.deleteRule}
                onAcknowledgeAlert={monitor.acknowledgeAlert}
                onAcknowledgeAll={monitor.acknowledgeAllAlerts}
                onClearAlerts={monitor.clearAlerts}
                onTriggerTest={monitor.triggerTestAlert}
              />
            )}

            {activeSection === 'history' && (
              <HistoryView
                sessions={monitor.sessions}
                isRecording={monitor.isRecording}
                recordingElapsedMs={monitor.recordingElapsedMs}
                onStartRecording={monitor.startRecording}
                onStopRecording={monitor.stopRecording}
                onSaveSnapshot={monitor.saveQuickSnapshot}
                onDeleteSession={monitor.deleteSession}
                thresholdDbm={warningThreshold}
                isDark={isDark}
              />
            )}

            {activeSection === 'desktop' && (
              <DesktopSetupView
                prefs={monitor.prefs}
                onUpdatePrefs={(patch) => monitor.setPrefs((p) => ({...p, ...patch}))}
                source={monitor.source}
                sourceMessage={monitor.sourceMessage}
              />
            )}
          </div>
        </main>
      </div>

      {/* Network Detail Slide-Over Drawer */}
      <NetworkDrawer
        network={selectedNetwork}
        allNetworks={monitor.networks}
        samples={monitor.samples}
        stats={selectedNetwork ? monitor.statsByBssid[selectedNetwork.bssid] : undefined}
        isPinned={selectedNetwork ? chartBssids.includes(selectedNetwork.bssid) : false}
        onTogglePin={monitor.togglePin}
        customThreshold={
          selectedNetwork ? monitor.networkThresholds[selectedNetwork.bssid] : undefined
        }
        defaultThreshold={warningThreshold}
        onSetCustomThreshold={monitor.setNetworkThreshold}
        onClose={() => setSelectedBssid(null)}
        isDark={isDark}
      />

      {/* Live Toast Notifications */}
      <ToastStack
        toasts={monitor.toastQueue}
        onAcknowledge={monitor.acknowledgeAlert}
        onDismiss={monitor.dismissToast}
      />
    </div>
  );
}
