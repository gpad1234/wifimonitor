import {useMemo, useState} from 'react';
import {ArrowUpDown, Pin, Search} from 'lucide-react';
import type {NetworkStats, WifiBand, WifiNetwork} from '../types/wifi';
import {
  TRACE_COLORS,
  TRACE_COLORS_LIGHT,
  getOverlappingNetworks,
  getSignalRating,
} from '../utils/rfMath';

interface NetworksTableProps {
  networks: WifiNetwork[];
  statsByBssid: Record<string, NetworkStats>;
  pinnedBssids: string[];
  onTogglePin: (bssid: string) => void;
  onSelectNetwork: (bssid: string) => void;
  selectedBssid: string | null;
  isDark: boolean;
}

type SortKey = 'rssi' | 'snr' | 'channel' | 'ssid';

export function NetworksTable({
  networks,
  statsByBssid,
  pinnedBssids,
  onTogglePin,
  onSelectNetwork,
  selectedBssid,
  isDark,
}: NetworksTableProps) {
  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<'all' | WifiBand>('all');
  const [sortKey, setSortKey] = useState<SortKey>('rssi');
  const [sortAsc, setSortAsc] = useState(false);

  const palette = isDark ? TRACE_COLORS : TRACE_COLORS_LIGHT;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return networks
      .filter((n) => (bandFilter === 'all' ? true : n.band === bandFilter))
      .filter(
        (n) =>
          !q ||
          n.ssid.toLowerCase().includes(q) ||
          n.bssid.toLowerCase().includes(q) ||
          n.vendor.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        let diff = 0;
        if (sortKey === 'ssid') diff = a.ssid.localeCompare(b.ssid);
        else diff = a[sortKey] - b[sortKey];
        return sortAsc ? diff : -diff;
      });
  }, [networks, search, bandFilter, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((p) => !p);
    else {
      setSortKey(key);
      setSortAsc(key === 'ssid' || key === 'channel');
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111620] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Nearby Networks
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            {filtered.length} of {networks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Band segmented filter */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80">
            {(['all', '2.4 GHz', '5 GHz', '6 GHz'] as const).map((band) => (
              <button
                key={band}
                type="button"
                onClick={() => setBandFilter(band)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  bandFilter === band
                    ? 'bg-white dark:bg-[#161d2b] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {band === 'all' ? 'All' : band}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter SSID or BSSID"
              className="h-7 w-44 pl-8 pr-2.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-2.5 pl-4 pr-2 font-medium w-9">
                <span className="sr-only">Plot</span>
              </th>
              <th className="py-2.5 px-2 font-medium">
                <button
                  type="button"
                  onClick={() => handleSort('ssid')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  Network
                  <ArrowUpDown className="w-3 h-3 opacity-50" />
                </button>
              </th>
              <th className="py-2.5 px-2 font-medium">
                <button
                  type="button"
                  onClick={() => handleSort('channel')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  Band / Ch
                  <ArrowUpDown className="w-3 h-3 opacity-50" />
                </button>
              </th>
              <th className="py-2.5 px-2 font-medium text-right">
                <button
                  type="button"
                  onClick={() => handleSort('rssi')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  Signal
                  <ArrowUpDown className="w-3 h-3 opacity-50" />
                </button>
              </th>
              <th className="py-2.5 px-2 font-medium text-right">
                <button
                  type="button"
                  onClick={() => handleSort('snr')}
                  className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                >
                  SNR
                  <ArrowUpDown className="w-3 h-3 opacity-50" />
                </button>
              </th>
              <th className="py-2.5 px-2 font-medium text-right hidden md:table-cell whitespace-nowrap">
                Min / Max
              </th>
              <th className="py-2.5 pl-2 pr-4 font-medium text-right hidden sm:table-cell whitespace-nowrap">
                Rate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No access points match the current filter.
                </td>
              </tr>
            ) : (
              filtered.map((net) => {
                const pinIdx = pinnedBssids.indexOf(net.bssid);
                const isPinned = pinIdx !== -1;
                const rating = getSignalRating(net.rssi);
                const stats = statsByBssid[net.bssid];
                const overlaps = getOverlappingNetworks(net, networks).length;
                const isSelected = selectedBssid === net.bssid;

                return (
                  <tr
                    key={net.bssid}
                    onClick={() => onSelectNetwork(net.bssid)}
                    className={`h-10 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-cyan-50/70 dark:bg-cyan-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td
                      className="pl-4 pr-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(net.bssid);
                      }}
                    >
                      <button
                        type="button"
                        title={isPinned ? 'Remove from graph' : 'Plot on graph'}
                        aria-label={isPinned ? `Unpin ${net.ssid}` : `Pin ${net.ssid} to graph`}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isPinned
                            ? 'text-cyan-600 dark:text-cyan-400'
                            : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300'
                        }`}
                      >
                        {isPinned ? (
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-full"
                            style={{backgroundColor: palette[pinIdx % palette.length]}}
                          />
                        ) : (
                          <Pin className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </td>
                    <td className="px-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {net.ssid}
                        </span>
                        {net.connected && (
                          <span className="text-[11px] text-cyan-600 dark:text-cyan-400 whitespace-nowrap shrink-0">
                            · Connected
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 dark:text-slate-500 truncate">
                        {net.bssid} · {net.security}
                      </div>
                    </td>
                    <td className="px-2 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div>
                        {net.band} · Ch {net.channel}
                      </div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500">
                        {net.widthMhz} MHz{overlaps > 0 ? ` · ${overlaps} overlap` : ''}
                      </div>
                    </td>
                    <td className="px-2 text-right whitespace-nowrap">
                      <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                        {net.rssi.toFixed(1)} <span className="text-slate-400 font-normal">dBm</span>
                      </div>
                      <div className={`text-[10px] font-medium ${rating.textClass}`}>
                        {rating.glyph} {rating.label}
                      </div>
                    </td>
                    <td className="px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {net.snr.toFixed(1)} dB
                    </td>
                    <td className="px-2 text-right font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 hidden md:table-cell whitespace-nowrap">
                      {stats
                        ? `${stats.minRssi.toFixed(0)} / ${stats.maxRssi.toFixed(0)}`
                        : '—'}
                    </td>
                    <td className="pl-2 pr-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 hidden sm:table-cell whitespace-nowrap">
                      {net.linkRateMbps} Mbps
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
