import {useCallback, useEffect, useRef, useState} from 'react';
import type {
  AlertEvent,
  AlertRule,
  DesktopPrefs,
  NetworkStats,
  ScanSession,
  SignalSample,
  WifiNetwork,
  WifiScenario,
} from '../types/wifi';
import {
  isElectronRuntime,
  scanWifiNetworks,
  setSimulatorScenario,
  syncDesktopPreferences,
  triggerDesktopNotification,
  updateSystemTray,
} from '../services/wifiBridge';
import {playAlertSound} from '../utils/audioAlert';
import {getOverlappingNetworks} from '../utils/rfMath';

const STORAGE_KEYS = {
  rules: 'signalbench_rules_v1',
  alerts: 'signalbench_alerts_v1',
  sessions: 'signalbench_sessions_v1',
  prefs: 'signalbench_prefs_v1',
  pinned: 'signalbench_pinned_v1',
  overrides: 'signalbench_network_thresholds_v1',
};

const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'rule-low-rssi',
    name: 'Weak Signal Threshold',
    type: 'low-rssi',
    enabled: true,
    threshold: -70,
    cooldownSec: 20,
    severity: 'warning',
    soundEnabled: true,
    desktopNotification: true,
    targetBssid: 'connected',
  },
  {
    id: 'rule-critical-rssi',
    name: 'Critical Signal Drop',
    type: 'low-rssi',
    enabled: true,
    threshold: -80,
    cooldownSec: 25,
    severity: 'critical',
    soundEnabled: true,
    desktopNotification: true,
    targetBssid: 'connected',
  },
  {
    id: 'rule-rapid-drop',
    name: 'Sudden Attenuation Spike',
    type: 'rapid-drop',
    enabled: true,
    threshold: 10,
    windowSec: 8,
    cooldownSec: 20,
    severity: 'warning',
    soundEnabled: true,
    desktopNotification: false,
    targetBssid: 'connected',
  },
  {
    id: 'rule-low-snr',
    name: 'Low SNR Floor',
    type: 'low-snr',
    enabled: true,
    threshold: 18,
    cooldownSec: 30,
    severity: 'warning',
    soundEnabled: false,
    desktopNotification: false,
    targetBssid: 'connected',
  },
  {
    id: 'rule-overlap',
    name: 'Channel Congestion',
    type: 'high-overlap',
    enabled: true,
    threshold: 3,
    cooldownSec: 60,
    severity: 'info',
    soundEnabled: false,
    desktopNotification: false,
    targetBssid: 'connected',
  },
  {
    id: 'rule-disconnect',
    name: 'Primary Link Disconnect',
    type: 'disconnect',
    enabled: true,
    threshold: 1,
    cooldownSec: 15,
    severity: 'critical',
    soundEnabled: true,
    desktopNotification: true,
    targetBssid: 'connected',
  },
];

const DEFAULT_PREFS: DesktopPrefs = {
  minimizeToTray: true,
  launchAtLogin: false,
  showRssiInTray: true,
  nativeNotifications: true,
  pollIntervalMs: 1000,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota exceeded — ignore safely
  }
}

const MAX_SAMPLES = 360;

export function useWifiMonitor() {
  const [networks, setNetworks] = useState<WifiNetwork[]>([]);
  const [samples, setSamples] = useState<SignalSample[]>([]);
  const [statsByBssid, setStatsByBssid] = useState<Record<string, NetworkStats>>({});
  const [isPaused, setIsPaused] = useState(false);
  const [source, setSource] = useState<'native' | 'simulated'>(
    isElectronRuntime() ? 'native' : 'simulated',
  );
  const [sourceMessage, setSourceMessage] = useState<string | undefined>();
  const [scenario, setScenarioState] = useState<WifiScenario>('office');
  const [pinnedBssids, setPinnedBssids] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_KEYS.pinned, []),
  );
  const [rules, setRules] = useState<AlertRule[]>(() =>
    readJson<AlertRule[]>(STORAGE_KEYS.rules, DEFAULT_RULES),
  );
  const [alerts, setAlerts] = useState<AlertEvent[]>(() =>
    readJson<AlertEvent[]>(STORAGE_KEYS.alerts, []),
  );
  const [toastQueue, setToastQueue] = useState<AlertEvent[]>([]);
  const [sessions, setSessions] = useState<ScanSession[]>(() =>
    readJson<ScanSession[]>(STORAGE_KEYS.sessions, []),
  );
  const [prefs, setPrefs] = useState<DesktopPrefs>(() =>
    readJson<DesktopPrefs>(STORAGE_KEYS.prefs, DEFAULT_PREFS),
  );
  const [networkThresholds, setNetworkThresholds] = useState<Record<string, number>>(() =>
    readJson<Record<string, number>>(STORAGE_KEYS.overrides, {}),
  );

  // Session recording state
  const [isRecording, setIsRecording] = useState(false);
  const recordingStartRef = useRef<number | null>(null);
  const recordingSamplesRef = useRef<SignalSample[]>([]);
  const recordingAlertCountRef = useRef(0);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);

  // Cooldown tracking and refs for interval callback
  const lastFiredRef = useRef<Record<string, number>>({});
  const samplesRef = useRef<SignalSample[]>([]);
  const rulesRef = useRef(rules);
  const prefsRef = useRef(prefs);
  const pinnedRef = useRef(pinnedBssids);
  const overridesRef = useRef(networkThresholds);
  const prevConnectedRef = useRef<WifiNetwork | null>(null);
  const isRecordingRef = useRef(isRecording);

  rulesRef.current = rules;
  prefsRef.current = prefs;
  pinnedRef.current = pinnedBssids;
  overridesRef.current = networkThresholds;
  isRecordingRef.current = isRecording;

  // Persist user configurations
  useEffect(() => writeJson(STORAGE_KEYS.rules, rules), [rules]);
  useEffect(() => writeJson(STORAGE_KEYS.alerts, alerts.slice(0, 150)), [alerts]);
  useEffect(() => writeJson(STORAGE_KEYS.sessions, sessions.slice(0, 25)), [sessions]);
  useEffect(() => {
    writeJson(STORAGE_KEYS.prefs, prefs);
    void syncDesktopPreferences(prefs);
  }, [prefs]);
  useEffect(() => writeJson(STORAGE_KEYS.pinned, pinnedBssids), [pinnedBssids]);
  useEffect(() => writeJson(STORAGE_KEYS.overrides, networkThresholds), [networkThresholds]);

  const emitAlert = useCallback(
    (
      alert: Omit<AlertEvent, 'id' | 'timestamp' | 'acknowledged'>,
      soundEnabled: boolean,
      desktopEnabled: boolean,
    ) => {
      const event: AlertEvent = {
        ...alert,
        id: `alt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        acknowledged: false,
      };
      setAlerts((prev) => [event, ...prev].slice(0, 200));
      setToastQueue((prev) => [event, ...prev].slice(0, 4));
      if (isRecordingRef.current) {
        recordingAlertCountRef.current += 1;
      }
      setStatsByBssid((prev) => {
        const cur = prev[event.bssid];
        if (!cur) return prev;
        return {
          ...prev,
          [event.bssid]: {...cur, alertCount: cur.alertCount + 1},
        };
      });

      if (soundEnabled) {
        playAlertSound(event.severity);
      }
      if (desktopEnabled && prefsRef.current.nativeNotifications) {
        void triggerDesktopNotification(
          `SignalBench · ${event.ruleName}`,
          `${event.ssid}: ${event.message}`,
          event.severity,
        );
      }
    },
    [],
  );

  const evaluateAlerts = useCallback(
    (nets: WifiNetwork[], history: SignalSample[]) => {
      const now = Date.now();
      const activeRules = rulesRef.current.filter((r) => r.enabled);
      const connected = nets.find((n) => n.connected) ?? nets[0] ?? null;

      // Disconnect detection
      if (prevConnectedRef.current && !nets.find((n) => n.bssid === prevConnectedRef.current?.bssid)) {
        const rule = activeRules.find((r) => r.type === 'disconnect');
        if (rule) {
          const key = `${rule.id}:${prevConnectedRef.current.bssid}`;
          if (!lastFiredRef.current[key] || now - lastFiredRef.current[key] > rule.cooldownSec * 1000) {
            lastFiredRef.current[key] = now;
            emitAlert(
              {
                ruleId: rule.id,
                ruleName: rule.name,
                type: 'disconnect',
                severity: rule.severity,
                bssid: prevConnectedRef.current.bssid,
                ssid: prevConnectedRef.current.ssid,
                message: `Lost connection to ${prevConnectedRef.current.ssid} (${prevConnectedRef.current.bssid})`,
                value: 0,
                threshold: rule.threshold,
              },
              rule.soundEnabled,
              rule.desktopNotification,
            );
          }
        }
      }
      prevConnectedRef.current = connected;

      for (const rule of activeRules) {
        if (rule.type === 'disconnect') continue;

        const targets: WifiNetwork[] =
          rule.targetBssid === 'any-pinned'
            ? nets.filter((n) => n.connected || pinnedRef.current.includes(n.bssid))
            : connected
              ? [connected]
              : [];

        for (const net of targets) {
          const key = `${rule.id}:${net.bssid}`;
          const cooledDown =
            !lastFiredRef.current[key] ||
            now - lastFiredRef.current[key] > rule.cooldownSec * 1000;
          if (!cooledDown) continue;

          if (rule.type === 'low-rssi' && net.rssi <= rule.threshold) {
            lastFiredRef.current[key] = now;
            emitAlert(
              {
                ruleId: rule.id,
                ruleName: rule.name,
                type: rule.type,
                severity: rule.severity,
                bssid: net.bssid,
                ssid: net.ssid,
                message: `Signal dropped to ${net.rssi.toFixed(1)} dBm (threshold ${rule.threshold} dBm)`,
                value: net.rssi,
                threshold: rule.threshold,
              },
              rule.soundEnabled,
              rule.desktopNotification,
            );
          } else if (rule.type === 'low-snr' && net.snr <= rule.threshold) {
            lastFiredRef.current[key] = now;
            emitAlert(
              {
                ruleId: rule.id,
                ruleName: rule.name,
                type: rule.type,
                severity: rule.severity,
                bssid: net.bssid,
                ssid: net.ssid,
                message: `SNR fell to ${net.snr.toFixed(1)} dB (threshold ${rule.threshold} dB)`,
                value: net.snr,
                threshold: rule.threshold,
              },
              rule.soundEnabled,
              rule.desktopNotification,
            );
          } else if (rule.type === 'high-overlap') {
            const overlaps = getOverlappingNetworks(net, nets);
            if (overlaps.length >= rule.threshold) {
              lastFiredRef.current[key] = now;
              emitAlert(
                {
                  ruleId: rule.id,
                  ruleName: rule.name,
                  type: rule.type,
                  severity: rule.severity,
                  bssid: net.bssid,
                  ssid: net.ssid,
                  message: `${overlaps.length} overlapping networks on ${net.band} Ch ${net.channel}`,
                  value: overlaps.length,
                  threshold: rule.threshold,
                },
                rule.soundEnabled,
                rule.desktopNotification,
              );
            }
          } else if (rule.type === 'rapid-drop') {
            const winMs = (rule.windowSec ?? 8) * 1000;
            const pastSamples = history.filter((s) => now - s.timestamp <= winMs);
            if (pastSamples.length >= 3) {
              let peak = net.rssi;
              for (const ps of pastSamples) {
                const r = ps.readings[net.bssid]?.rssi;
                if (typeof r === 'number' && r > peak) peak = r;
              }
              const delta = peak - net.rssi;
              if (delta >= rule.threshold) {
                lastFiredRef.current[key] = now;
                emitAlert(
                  {
                    ruleId: rule.id,
                    ruleName: rule.name,
                    type: rule.type,
                    severity: rule.severity,
                    bssid: net.bssid,
                    ssid: net.ssid,
                    message: `Dropped ${delta.toFixed(1)} dB in ${rule.windowSec ?? 8}s (${peak.toFixed(0)} → ${net.rssi.toFixed(0)} dBm)`,
                    value: Math.round(delta * 10) / 10,
                    threshold: rule.threshold,
                  },
                  rule.soundEnabled,
                  rule.desktopNotification,
                );
              }
            }
          }
        }
      }

      // Per-network custom RSSI overrides
      for (const [bssid, customLimit] of Object.entries(overridesRef.current)) {
        const net = nets.find((n) => n.bssid === bssid);
        if (!net) continue;
        const key = `override:${bssid}`;
        const cooledDown = !lastFiredRef.current[key] || now - lastFiredRef.current[key] > 20000;
        if (cooledDown && net.rssi <= customLimit) {
          lastFiredRef.current[key] = now;
          emitAlert(
            {
              ruleId: key,
              ruleName: 'Custom Network Threshold',
              type: 'low-rssi',
              severity: net.rssi <= customLimit - 8 ? 'critical' : 'warning',
              bssid: net.bssid,
              ssid: net.ssid,
              message: `${net.ssid} hit ${net.rssi.toFixed(1)} dBm (custom limit ${customLimit} dBm)`,
              value: net.rssi,
              threshold: customLimit,
            },
            true,
            true,
          );
        }
      }
    },
    [emitAlert],
  );

  const performScan = useCallback(
    async (evaluate = true, overrideTimestamp?: number) => {
      const result = await scanWifiNetworks();
      const ts = overrideTimestamp ?? Date.now();
      setSource(result.source);
      setSourceMessage(result.message);
      setNetworks(result.networks);

      const sample: SignalSample = {
        timestamp: ts,
        readings: {},
      };
      for (const n of result.networks) {
        sample.readings[n.bssid] = {
          rssi: n.rssi,
          noise: n.noise,
          snr: n.snr,
          linkRateMbps: n.linkRateMbps,
          packetLossPct: n.packetLossPct,
        };
      }

      const nextSamples = [...samplesRef.current, sample].slice(-MAX_SAMPLES);
      samplesRef.current = nextSamples;
      setSamples(nextSamples);

      if (isRecordingRef.current) {
        recordingSamplesRef.current.push(sample);
        if (recordingStartRef.current) {
          setRecordingElapsedMs(ts - recordingStartRef.current);
        }
      }

      setStatsByBssid((prev) => {
        const next = {...prev};
        for (const n of result.networks) {
          const existing = next[n.bssid];
          if (!existing) {
            next[n.bssid] = {
              minRssi: n.rssi,
              maxRssi: n.rssi,
              avgRssi: n.rssi,
              minSnr: n.snr,
              avgSnr: n.snr,
              sampleCount: 1,
              alertCount: 0,
            };
          } else {
            const count = existing.sampleCount + 1;
            next[n.bssid] = {
              minRssi: Math.min(existing.minRssi, n.rssi),
              maxRssi: Math.max(existing.maxRssi, n.rssi),
              avgRssi:
                Math.round(((existing.avgRssi * existing.sampleCount + n.rssi) / count) * 10) / 10,
              minSnr: Math.min(existing.minSnr, n.snr),
              avgSnr:
                Math.round(((existing.avgSnr * existing.sampleCount + n.snr) / count) * 10) / 10,
              sampleCount: count,
              alertCount: existing.alertCount,
            };
          }
        }
        return next;
      });

      // Default pinned list on first scan so multi-trace chart looks informative right away
      if (pinnedRef.current.length === 0 && result.networks.length > 0) {
        const initialPins = result.networks
          .slice(0, Math.min(4, result.networks.length))
          .map((n) => n.bssid);
        setPinnedBssids(initialPins);
      }

      const primary = result.networks.find((n) => n.connected) ?? result.networks[0];
      if (primary) {
        const unackCount = alerts.filter((a) => !a.acknowledged).length;
        void updateSystemTray(primary.rssi, primary.ssid, unackCount);
      }

      if (evaluate) {
        evaluateAlerts(result.networks, nextSamples);
      }
    },
    [evaluateAlerts, alerts],
  );

  // Pre-seed 32 samples immediately in simulator mode; run a single scan on boot in Electron
  const seededRef = useRef(false);
  useEffect(() => {
    if (seededRef.current) return;
    seededRef.current = true;
    const now = Date.now();
    if (isElectronRuntime()) {
      void performScan(false, now);
      return;
    }
    const preloadCount = 32;
    void (async () => {
      for (let i = preloadCount; i >= 1; i--) {
        await performScan(false, now - i * prefsRef.current.pollIntervalMs);
      }
    })();
  }, [performScan]);

  // Continuous non-overlapping polling loop (waits for each scan to finish)
  useEffect(() => {
    if (isPaused) return;
    let cancelled = false;
    let timer: number | null = null;

    const tick = async () => {
      await performScan(true);
      if (!cancelled) {
        timer = window.setTimeout(() => {
          void tick();
        }, prefs.pollIntervalMs);
      }
    };

    timer = window.setTimeout(() => {
      void tick();
    }, prefs.pollIntervalMs);

    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isPaused, prefs.pollIntervalMs, performScan]);

  // Switch simulator scenario cleanly
  const setScenario = useCallback(
    (next: WifiScenario) => {
      setSimulatorScenario(next);
      setScenarioState(next);
      samplesRef.current = [];
      setSamples([]);
      setStatsByBssid({});
      setPinnedBssids([]);
      lastFiredRef.current = {};
      const now = Date.now();
      void (async () => {
        for (let i = 20; i >= 1; i--) {
          await performScan(false, now - i * prefsRef.current.pollIntervalMs);
        }
      })();
    },
    [performScan],
  );

  const togglePin = useCallback((bssid: string) => {
    setPinnedBssids((prev) =>
      prev.includes(bssid) ? prev.filter((id) => id !== bssid) : [...prev, bssid].slice(-6),
    );
  }, []);

  const clearBuffer = useCallback(() => {
    samplesRef.current = [];
    setSamples([]);
    setStatsByBssid({});
  }, []);

  const acknowledgeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? {...a, acknowledged: true} : a)));
    setToastQueue((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    setAlerts((prev) => prev.map((a) => ({...a, acknowledged: true})));
    setToastQueue([]);
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
    setToastQueue([]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToastQueue((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateRule = useCallback((id: string, patch: Partial<AlertRule>) => {
    setRules((prev) => prev.map((r) => (r.id === id ? {...r, ...patch} : r)));
  }, []);

  const addRule = useCallback((rule: Omit<AlertRule, 'id'>) => {
    const newRule: AlertRule = {
      ...rule,
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setRules((prev) => [newRule, ...prev]);
  }, []);

  const deleteRule = useCallback((id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const setNetworkThreshold = useCallback((bssid: string, thresholdDbm: number | null) => {
    setNetworkThresholds((prev) => {
      const next = {...prev};
      if (thresholdDbm === null) {
        delete next[bssid];
      } else {
        next[bssid] = thresholdDbm;
      }
      return next;
    });
  }, []);

  const triggerTestAlert = useCallback(() => {
    const primary = networks.find((n) => n.connected) ?? networks[0];
    emitAlert(
      {
        ruleId: 'test-alert',
        ruleName: 'Manual Test Alert',
        type: 'low-rssi',
        severity: 'warning',
        bssid: primary?.bssid ?? '00:00:00:00:00:00',
        ssid: primary?.ssid ?? 'Primary Network',
        message: 'Test alert triggered successfully. Sound and desktop delivery are active.',
        value: primary?.rssi ?? -74,
        threshold: -70,
      },
      true,
      true,
    );
  }, [networks, emitAlert]);

  const startRecording = useCallback(() => {
    recordingStartRef.current = Date.now();
    recordingSamplesRef.current = [...samplesRef.current.slice(-1)];
    recordingAlertCountRef.current = 0;
    setRecordingElapsedMs(0);
    setIsRecording(true);
  }, []);

  const stopRecording = useCallback(
    (label?: string) => {
      if (!isRecordingRef.current) return null;
      const endedAt = Date.now();
      const startedAt = recordingStartRef.current ?? endedAt;
      const captured = [...recordingSamplesRef.current];
      setIsRecording(false);
      recordingStartRef.current = null;
      setRecordingElapsedMs(0);

      if (captured.length < 2) return null;
      const primary = networks.find((n) => n.connected) ?? networks[0];
      const session: ScanSession = {
        id: `ses-${endedAt}`,
        name: label?.trim() || `Scan ${new Date(startedAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`,
        startedAt,
        endedAt,
        scenario: source === 'native' ? 'native' : scenario,
        sampleIntervalMs: prefs.pollIntervalMs,
        primarySsid: primary?.ssid ?? 'Unknown',
        primaryBssid: primary?.bssid ?? '',
        samples: captured,
        networksSnapshot: networks,
        statsByBssid: {...statsByBssid},
        alertCount: recordingAlertCountRef.current,
      };
      setSessions((prev) => [session, ...prev].slice(0, 25));
      return session;
    },
    [networks, source, scenario, prefs.pollIntervalMs, statsByBssid],
  );

  const saveQuickSnapshot = useCallback(
    (name?: string) => {
      if (samplesRef.current.length === 0) return null;
      const firstTs = samplesRef.current[0].timestamp;
      const lastTs = samplesRef.current[samplesRef.current.length - 1].timestamp;
      const primary = networks.find((n) => n.connected) ?? networks[0];
      const session: ScanSession = {
        id: `snap-${Date.now()}`,
        name:
          name?.trim() ||
          `Snapshot ${new Date(lastTs).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'})}`,
        startedAt: firstTs,
        endedAt: lastTs,
        scenario: source === 'native' ? 'native' : scenario,
        sampleIntervalMs: prefs.pollIntervalMs,
        primarySsid: primary?.ssid ?? 'Unknown',
        primaryBssid: primary?.bssid ?? '',
        samples: [...samplesRef.current],
        networksSnapshot: networks,
        statsByBssid: {...statsByBssid},
        alertCount: alerts.filter((a) => a.timestamp >= firstTs).length,
      };
      setSessions((prev) => [session, ...prev].slice(0, 25));
      return session;
    },
    [networks, source, scenario, prefs.pollIntervalMs, statsByBssid, alerts],
  );

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const primaryNetwork = networks.find((n) => n.connected) ?? networks[0] ?? null;
  const unacknowledgedCount = alerts.filter((a) => !a.acknowledged).length;

  return {
    networks,
    primaryNetwork,
    samples,
    statsByBssid,
    isPaused,
    setIsPaused,
    source,
    sourceMessage,
    scenario,
    setScenario,
    pinnedBssids,
    togglePin,
    clearBuffer,
    rules,
    updateRule,
    addRule,
    deleteRule,
    alerts,
    unacknowledgedCount,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    clearAlerts,
    toastQueue,
    dismissToast,
    triggerTestAlert,
    sessions,
    isRecording,
    recordingElapsedMs,
    startRecording,
    stopRecording,
    saveQuickSnapshot,
    deleteSession,
    prefs,
    setPrefs,
    networkThresholds,
    setNetworkThreshold,
    scanNow: () => performScan(true),
  };
}
