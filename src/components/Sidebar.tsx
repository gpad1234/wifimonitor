import {
  Activity,
  Bell,
  Clock,
  Laptop,
  Moon,
  Radio,
  Sun,
  X,
} from 'lucide-react';
import type {NavSection} from '../types/wifi';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  unacknowledgedCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  source: 'native' | 'simulated';
  isPaused: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  shortcut: string;
  icon: typeof Activity;
}> = [
  {id: 'monitor', label: 'Live Monitor', shortcut: '1', icon: Activity},
  {id: 'spectrum', label: 'Channel Spectrum', shortcut: '2', icon: Radio},
  {id: 'alerts', label: 'Alerts & Rules', shortcut: '3', icon: Bell},
  {id: 'history', label: 'Scan History', shortcut: '4', icon: Clock},
  {id: 'desktop', label: 'Desktop App', shortcut: '5', icon: Laptop},
];

export function Sidebar({
  activeSection,
  onSelect,
  unacknowledgedCount,
  isDark,
  onToggleTheme,
  source,
  isPaused,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-[#0E131B] border-r border-slate-200 dark:border-slate-800/80 select-none">
      {/* Brand mark */}
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            className="text-cyan-600 dark:text-cyan-400 shrink-0"
            aria-hidden="true"
          >
            <path
              d="M2.5 9.5C7.9 4.7 16.1 4.7 21.5 9.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M6.2 13.5C9.5 10.6 14.5 10.6 17.8 13.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M9.8 17.4C11.1 16.3 12.9 16.3 14.2 17.4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="20" r="1.4" fill="currentColor" />
          </svg>
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            SignalBench
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-cyan-300'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-slate-200'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'alerts' && unacknowledgedCount > 0 ? (
                <span className="font-mono text-[11px] font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {unacknowledgedCount}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-600 hidden sm:inline">
                  {item.shortcut}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer status & theme toggle */}
      <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800/80 space-y-3 shrink-0">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isPaused
                  ? 'bg-amber-500'
                  : source === 'native'
                    ? 'bg-emerald-500'
                    : 'bg-cyan-500'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">
              {isPaused
                ? 'Scan paused'
                : source === 'native'
                  ? 'Native Wi-Fi adapter'
                  : 'Simulated RF preview'}
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>{isDark ? 'Dark interface' : 'Light interface'}</span>
          {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-[232px] shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[260px] max-w-[80vw] h-full shadow-xl">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
