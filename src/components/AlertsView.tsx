import {useState} from 'react';
import {Bell, CheckCheck, Download, Plus, Trash2, Volume2} from 'lucide-react';
import type {AlertEvent, AlertRule, AlertRuleType, AlertSeverity} from '../types/wifi';
import {downloadTextFile, formatTimeShort} from '../utils/rfMath';

interface AlertsViewProps {
  rules: AlertRule[];
  alerts: AlertEvent[];
  onUpdateRule: (id: string, patch: Partial<AlertRule>) => void;
  onAddRule: (rule: Omit<AlertRule, 'id'>) => void;
  onDeleteRule: (id: string) => void;
  onAcknowledgeAlert: (id: string) => void;
  onAcknowledgeAll: () => void;
  onClearAlerts: () => void;
  onTriggerTest: () => void;
}

const RULE_TYPE_LABELS: Record<AlertRuleType, {label: string; unit: string; min: number; max: number}> = {
  'low-rssi': {label: 'Low signal (RSSI ≤)', unit: 'dBm', min: -95, max: -35},
  'rapid-drop': {label: 'Sudden drop (Δ ≥)', unit: 'dB', min: 4, max: 35},
  'low-snr': {label: 'Low SNR (≤)', unit: 'dB', min: 5, max: 40},
  'high-overlap': {label: 'Channel overlap (≥)', unit: 'APs', min: 1, max: 10},
  disconnect: {label: 'Primary link disconnect', unit: 'event', min: 1, max: 1},
};

export function AlertsView({
  rules,
  alerts,
  onUpdateRule,
  onAddRule,
  onDeleteRule,
  onAcknowledgeAlert,
  onAcknowledgeAll,
  onClearAlerts,
  onTriggerTest,
}: AlertsViewProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<AlertRuleType>('low-rssi');
  const [newThreshold, setNewThreshold] = useState(-72);
  const [newSeverity, setNewSeverity] = useState<AlertSeverity>('warning');
  const [notifStatus, setNotifStatus] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const handleRequestNotifications = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      const result = await Notification.requestPermission();
      setNotifStatus(result);
    }
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddRule({
      name: newName.trim(),
      type: newType,
      enabled: true,
      threshold: newThreshold,
      windowSec: newType === 'rapid-drop' ? 8 : undefined,
      cooldownSec: 20,
      severity: newSeverity,
      soundEnabled: true,
      desktopNotification: true,
      targetBssid: 'connected',
    });
    setNewName('');
    setShowAddForm(false);
  };

  const handleExportCsv = () => {
    const header = 'timestamp,severity,rule,ssid,bssid,value,threshold,acknowledged,message\n';
    const rows = alerts
      .map(
        (a) =>
          `"${new Date(a.timestamp).toISOString()}","${a.severity}","${a.ruleName.replace(/"/g, '""')}","${a.ssid.replace(/"/g, '""')}","${a.bssid}",${a.value},${a.threshold},${a.acknowledged},"${a.message.replace(/"/g, '""')}"`,
      )
      .join('\n');
    downloadTextFile(`signalbench-alerts-${Date.now()}.csv`, header + rows, 'text/csv');
  };

  const filteredAlerts = alerts.filter((a) =>
    severityFilter === 'all' ? true : a.severity === severityFilter,
  );

  return (
    <div className="space-y-6">
      {/* Notification permission & test bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Desktop Notification Delivery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Alerts play a synthesized Web Audio chime and dispatch native OS banners inside Electron or browser notifications when allowed.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {notifStatus === 'default' && (
            <button
              type="button"
              onClick={() => void handleRequestNotifications()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              Enable OS alerts
            </button>
          )}
          {notifStatus === 'granted' && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              ● OS alerts allowed
            </span>
          )}
          <button
            type="button"
            onClick={onTriggerTest}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Test alert
          </button>
        </div>
      </div>

      {/* Rules configuration */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Alert Rules
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {rules.filter((r) => r.enabled).length} of {rules.length} active
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New rule
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateRule}
            className="px-5 py-4 bg-slate-50 dark:bg-[#0B0E14] border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-4">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Rule Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Conference Room Floor"
                className="w-full h-8 px-2.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111620] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Condition
              </label>
              <select
                value={newType}
                onChange={(e) => {
                  const t = e.target.value as AlertRuleType;
                  setNewType(t);
                  setNewThreshold(
                    t === 'low-rssi' ? -72 : t === 'rapid-drop' ? 10 : t === 'low-snr' ? 18 : 3,
                  );
                }}
                className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111620] text-slate-900 dark:text-slate-100"
              >
                {Object.entries(RULE_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Threshold ({RULE_TYPE_LABELS[newType].unit})
              </label>
              <input
                type="number"
                value={newThreshold}
                min={RULE_TYPE_LABELS[newType].min}
                max={RULE_TYPE_LABELS[newType].max}
                onChange={(e) => setNewThreshold(Number(e.target.value))}
                className="w-full h-8 px-2.5 font-mono text-xs tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111620] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Severity
              </label>
              <select
                value={newSeverity}
                onChange={(e) => setNewSeverity(e.target.value as AlertSeverity)}
                className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111620] text-slate-900 dark:text-slate-100"
              >
                <option value="info">Notice</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="md:col-span-1">
              <button
                type="submit"
                className="w-full h-8 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium cursor-pointer"
              >
                Add
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {rules.map((rule) => {
            const meta = RULE_TYPE_LABELS[rule.type];
            const sevColor =
              rule.severity === 'critical'
                ? 'text-rose-600 dark:text-rose-400'
                : rule.severity === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-cyan-600 dark:text-cyan-400';

            return (
              <div
                key={rule.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3 min-w-[220px] flex-1">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => onUpdateRule(rule.id, {enabled: e.target.checked})}
                    className="mt-1 w-4 h-4 accent-cyan-600 cursor-pointer"
                    aria-label={`Enable ${rule.name}`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[13px] font-medium ${
                          rule.enabled
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {rule.name}
                      </span>
                      <span className={`text-[11px] font-medium ${sevColor}`}>
                        · {rule.severity === 'info' ? 'Notice' : rule.severity === 'warning' ? 'Warning' : 'Critical'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {meta.label} {rule.type !== 'disconnect' ? `${rule.threshold} ${meta.unit}` : ''}
                      {rule.windowSec ? ` within ${rule.windowSec}s` : ''} · Cooldown {rule.cooldownSec}s
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {rule.type !== 'disconnect' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={meta.min}
                        max={meta.max}
                        step={1}
                        value={rule.threshold}
                        onChange={(e) =>
                          onUpdateRule(rule.id, {threshold: Number(e.target.value)})
                        }
                        className="w-24 cursor-pointer"
                        aria-label={`Threshold for ${rule.name}`}
                      />
                      <span className="font-mono text-xs tabular-nums w-16 text-right text-slate-700 dark:text-slate-300">
                        {rule.threshold} {meta.unit}
                      </span>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={rule.soundEnabled}
                      onChange={(e) => onUpdateRule(rule.id, {soundEnabled: e.target.checked})}
                      className="accent-cyan-600"
                    />
                    Sound
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={rule.desktopNotification}
                      onChange={(e) =>
                        onUpdateRule(rule.id, {desktopNotification: e.target.checked})
                      }
                      className="accent-cyan-600"
                    />
                    Banner
                  </label>

                  <button
                    type="button"
                    onClick={() => onDeleteRule(rule.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    aria-label={`Delete ${rule.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Alert history log */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Triggered Alert Log
            </h2>
            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
              {(['all', 'critical', 'warning', 'info'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-2 py-0.5 text-xs font-medium rounded capitalize cursor-pointer ${
                    severityFilter === sev
                      ? 'bg-white dark:bg-[#161d2b] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {sev === 'info' ? 'Notice' : sev}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAcknowledgeAll}
              disabled={alerts.every((a) => a.acknowledged)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Ack all
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={alerts.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClearAlerts}
              disabled={alerts.length === 0}
              className="px-2.5 py-1 rounded-md text-xs text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-[380px] overflow-y-auto">
          {filteredAlerts.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No alerts recorded yet. Lower a threshold or switch to the Signal Drop Test scenario to see alerts trigger live.
            </div>
          ) : (
            filteredAlerts.map((alert) => {
              const sev =
                alert.severity === 'critical'
                  ? {label: 'Critical', glyph: '✖', cls: 'text-rose-600 dark:text-rose-400'}
                  : alert.severity === 'warning'
                    ? {label: 'Warning', glyph: '▲', cls: 'text-amber-600 dark:text-amber-400'}
                    : {label: 'Notice', glyph: '●', cls: 'text-cyan-600 dark:text-cyan-400'};
              return (
                <div
                  key={alert.id}
                  className={`flex items-center justify-between gap-4 px-5 py-3 text-xs ${
                    alert.acknowledged ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${sev.cls}`}>
                        {sev.glyph} {sev.label}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {alert.ruleName}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {alert.ssid}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">{alert.message}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {formatTimeShort(alert.timestamp)}
                    </span>
                    {!alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeAlert(alert.id)}
                        className="text-cyan-600 dark:text-cyan-400 hover:underline font-medium cursor-pointer"
                      >
                        Ack
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
