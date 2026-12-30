import React, { useState } from 'react';
import { FileSpreadsheet, Terminal } from 'lucide-react';

interface BossKeyOverlayProps {
  active: boolean;
  onDismiss: () => void;
}

const LOG_LINES = [
  '[14:02:11.204] INFO  vite v6.4.6 building client bundle for production...',
  '[14:02:12.018] INFO  transforming (142) src/modules/analytics/aggregator.ts',
  '[14:02:12.642] INFO  transforming (418) src/modules/reports/formatter.ts',
  '[14:02:13.105] INFO  computing gzip sizes...',
  '[14:02:13.388] OK    dist/assets/vendor-9f2a1c4e.js   142.18 kB │ gzip: 44.02 kB',
  '[14:02:13.389] OK    dist/assets/index-b81d4c90.js     88.41 kB │ gzip: 26.74 kB',
  '[14:02:13.390] OK    dist/assets/styles-2c7e0a11.css   24.12 kB │ gzip:  5.49 kB',
  '[14:02:13.412] INFO  running typecheck across 3 tsconfig references...',
  '[14:02:14.901] OK    0 errors, 0 warnings in 1.49s',
  '[14:02:15.102] INFO  starting local staging verification runner (node v22)...',
  '[14:02:15.655] PASS  tests/unit/billing.spec.ts (14 tests) 28ms',
  '[14:02:16.012] PASS  tests/unit/auth-session.spec.ts (9 tests) 19ms',
  '[14:02:16.440] INFO  waiting for file changes on src/**/* ...',
];

const SHEET_ROWS = [
  ['Q4-API-01', 'Gateway Latency (p95)', '142ms', '128ms', '-9.8%', 'On Track'],
  ['Q4-API-02', 'Batch Export Worker', '4.2s', '3.8s', '-9.5%', 'Verified'],
  ['Q4-DB-04', 'Read Replica Sync Lag', '38ms', '22ms', '-42.1%', 'Healthy'],
  ['Q4-UI-09', 'Bundle Chunk Size (gz)', '114 KB', '106 KB', '-7.0%', 'Review'],
  ['Q4-QA-12', 'Regression Suite Pass', '98.4%', '99.2%', '+0.8%', 'Green'],
  ['Q4-OPS-03', 'Cache Hit Ratio', '91.2%', '94.6%', '+3.4%', 'Healthy'],
];

/**
 * Discrete decoy dark-mode build log / spreadsheet overlay.
 * Keeps the underlying WebSocket session and game timers running seamlessly.
 */
export const BossKeyOverlay: React.FC<BossKeyOverlayProps> = ({ active, onDismiss }) => {
  const [tab, setTab] = useState<'log' | 'sheet'>('log');

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[#0D1117] text-slate-300 font-mono flex flex-col select-none">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 bg-[#161B22] text-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded ${
              tab === 'log' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            build-output.log
          </button>
          <button
            type="button"
            onClick={() => setTab('sheet')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded ${
              tab === 'sheet' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            q4-metrics.csv
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-[11px] text-slate-500 hover:text-slate-300 px-2 py-0.5 rounded border border-slate-800 hover:border-slate-600 cursor-pointer"
          title="Press Esc to resume"
        >
          Esc to resume
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 text-xs leading-relaxed">
        {tab === 'log' ? (
          <div className="space-y-1 max-w-4xl">
            {LOG_LINES.map((line, i) => (
              <div
                key={i}
                className={
                  line.includes('OK') || line.includes('PASS')
                    ? 'text-emerald-400/90'
                    : 'text-slate-400'
                }
              >
                {line}
              </div>
            ))}
            <div className="text-slate-500 pt-2">
              $ <span className="inline-block w-2 h-3.5 bg-slate-500 animate-pulse align-middle" />
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto max-w-4xl">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-700 text-slate-400">
                  {['ID', 'Metric', 'Baseline', 'Current', 'Delta', 'Status'].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SHEET_ROWS.map((row) => (
                  <tr key={row[0]} className="border-b border-slate-800/70 hover:bg-slate-900/60">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`px-3 py-2 ${
                          ci === 0 ? 'text-slate-500' : ci === 4 ? 'text-emerald-400/80' : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

