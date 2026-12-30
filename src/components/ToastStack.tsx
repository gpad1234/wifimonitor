import {Check, X} from 'lucide-react';
import type {AlertEvent} from '../types/wifi';
import {formatTimeShort} from '../utils/rfMath';

interface ToastStackProps {
  toasts: AlertEvent[];
  onAcknowledge: (id: string) => void;
  onDismiss: (id: string) => void;
}

export function ToastStack({toasts, onAcknowledge, onDismiss}: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)]"
      role="region"
      aria-label="Live signal alerts"
    >
      {toasts.map((alert) => {
        const severityMeta =
          alert.severity === 'critical'
            ? {label: 'Critical', color: 'text-rose-600 dark:text-rose-400', glyph: '✖'}
            : alert.severity === 'warning'
              ? {label: 'Warning', color: 'text-amber-600 dark:text-amber-400', glyph: '▲'}
              : {label: 'Notice', color: 'text-cyan-600 dark:text-cyan-400', glyph: '●'};

        return (
          <div
            key={alert.id}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121824] px-3.5 py-3 shadow-lg"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className={`font-semibold ${severityMeta.color}`}>
                    {severityMeta.glyph} {severityMeta.label}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {formatTimeShort(alert.timestamp)}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate">
                  {alert.ruleName} — {alert.ssid}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {alert.message}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
                aria-label="Dismiss alert"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => onAcknowledge(alert.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Acknowledge
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
