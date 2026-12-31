import React, { useState } from 'react';
import { Code2, FileSpreadsheet, Terminal } from 'lucide-react';

interface BossKeyOverlayProps {
  active: boolean;
  onDismiss: () => void;
}

const CODE_LINES: Array<{ num: number; tokens: Array<{ t: string; c: string }> }> = [
  { num: 1, tokens: [{ t: 'import', c: 'text-[#FF7B72]' }, { t: ' { createPool, type PoolClient } ', c: 'text-slate-200' }, { t: 'from', c: 'text-[#FF7B72]' }, { t: " './db/pool';", c: 'text-[#A5D6FF]' }] },
  { num: 2, tokens: [{ t: 'import', c: 'text-[#FF7B72]' }, { t: ' { metrics } ', c: 'text-slate-200' }, { t: 'from', c: 'text-[#FF7B72]' }, { t: " '../telemetry/metrics';", c: 'text-[#A5D6FF]' }] },
  { num: 3, tokens: [] },
  { num: 4, tokens: [{ t: 'export interface', c: 'text-[#FF7B72]' }, { t: ' SyncBatchOptions {', c: 'text-slate-200' }] },
  { num: 5, tokens: [{ t: '  region: ', c: 'text-slate-200' }, { t: 'string', c: 'text-[#79C0FF]' }, { t: ';', c: 'text-slate-400' }] },
  { num: 6, tokens: [{ t: '  maxRetries?: ', c: 'text-slate-200' }, { t: 'number', c: 'text-[#79C0FF]' }, { t: ';', c: 'text-slate-400' }] },
  { num: 7, tokens: [{ t: '  dryRun?: ', c: 'text-slate-200' }, { t: 'boolean', c: 'text-[#79C0FF]' }, { t: ';', c: 'text-slate-400' }] },
  { num: 8, tokens: [{ t: '}', c: 'text-slate-200' }] },
  { num: 9, tokens: [] },
  { num: 10, tokens: [{ t: 'export async function', c: 'text-[#FF7B72]' }, { t: ' runLedgerReconcile', c: 'text-[#D2A8FF]' }, { t: '(opts: SyncBatchOptions) {', c: 'text-slate-200' }] },
  { num: 11, tokens: [{ t: '  const', c: 'text-[#FF7B72]' }, { t: ' startedAt = ', c: 'text-slate-200' }, { t: 'performance', c: 'text-[#79C0FF]' }, { t: '.now();', c: 'text-slate-200' }] },
  { num: 12, tokens: [{ t: '  const', c: 'text-[#FF7B72]' }, { t: ' pool = createPool({ max: ', c: 'text-slate-200' }, { t: '8', c: 'text-[#79C0FF]' }, { t: ', region: opts.region });', c: 'text-slate-200' }] },
  { num: 13, tokens: [{ t: '  const', c: 'text-[#FF7B72]' }, { t: ' client: PoolClient = ', c: 'text-slate-200' }, { t: 'await', c: 'text-[#FF7B72]' }, { t: ' pool.connect();', c: 'text-slate-200' }] },
  { num: 14, tokens: [] },
  { num: 15, tokens: [{ t: '  try', c: 'text-[#FF7B72]' }, { t: ' {', c: 'text-slate-200' }] },
  { num: 16, tokens: [{ t: '    // Fetch unverified delta rows from replica', c: 'text-slate-500' }] },
  { num: 17, tokens: [{ t: '    const', c: 'text-[#FF7B72]' }, { t: ' rows = ', c: 'text-slate-200' }, { t: 'await', c: 'text-[#FF7B72]' }, { t: ' client.query(', c: 'text-slate-200' }] },
  { num: 18, tokens: [{ t: "      'SELECT id, checksum, updated_at FROM ledger_events WHERE synced_at IS NULL LIMIT 250'", c: 'text-[#A5D6FF]' }] },
  { num: 19, tokens: [{ t: '    );', c: 'text-slate-200' }] },
  { num: 20, tokens: [] },
  { num: 21, tokens: [{ t: '    if', c: 'text-[#FF7B72]' }, { t: ' (opts.dryRun || rows.length === ', c: 'text-slate-200' }, { t: '0', c: 'text-[#79C0FF]' }, { t: ') {', c: 'text-slate-200' }] },
  { num: 22, tokens: [{ t: '      return', c: 'text-[#FF7B72]' }, { t: ' { synced: ', c: 'text-slate-200' }, { t: '0', c: 'text-[#79C0FF]' }, { t: ', elapsedMs: ', c: 'text-slate-200' }, { t: 'Math.round', c: 'text-[#D2A8FF]' }, { t: '(performance.now() - startedAt) };', c: 'text-slate-200' }] },
  { num: 23, tokens: [{ t: '    }', c: 'text-slate-200' }] },
  { num: 24, tokens: [] },
  { num: 25, tokens: [{ t: '    metrics.histogram(', c: 'text-slate-200' }, { t: "'ledger.batch_size'", c: 'text-[#A5D6FF]' }, { t: ', rows.length);', c: 'text-slate-200' }] },
  { num: 26, tokens: [{ t: '    return', c: 'text-[#FF7B72]' }, { t: ' { synced: rows.length, elapsedMs: ', c: 'text-slate-200' }, { t: 'Math.round', c: 'text-[#D2A8FF]' }, { t: '(performance.now() - startedAt) };', c: 'text-slate-200' }] },
  { num: 27, tokens: [{ t: '  } ', c: 'text-slate-200' }, { t: 'finally', c: 'text-[#FF7B72]' }, { t: ' {', c: 'text-slate-200' }] },
  { num: 28, tokens: [{ t: '    client.release();', c: 'text-slate-200' }] },
  { num: 29, tokens: [{ t: '  }', c: 'text-slate-200' }] },
  { num: 30, tokens: [{ t: '}', c: 'text-slate-200' }] },
];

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
 * Realistic mobile & desktop code-editor / terminal / spreadsheet decoy overlay.
 * Keeps the underlying WebSocket session and game timers running seamlessly.
 */
export const BossKeyOverlay: React.FC<BossKeyOverlayProps> = ({ active, onDismiss }) => {
  const [tab, setTab] = useState<'code' | 'log' | 'sheet'>('code');

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[#0D1117] text-slate-300 font-mono flex flex-col select-none safe-area-pad">
      {/* Authentic dark IDE tab strip */}
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-b border-slate-800 bg-[#161B22] text-[11px] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => setTab('code')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md shrink-0 cursor-pointer ${
              tab === 'code'
                ? 'bg-[#0D1117] text-slate-100 border border-slate-700/80'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="h-3.5 w-3.5 text-[#3178C6]" />
            sync.service.ts
          </button>
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md shrink-0 cursor-pointer ${
              tab === 'log'
                ? 'bg-[#0D1117] text-slate-100 border border-slate-700/80'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-emerald-400/80" />
            build.log
          </button>
          <button
            type="button"
            onClick={() => setTab('sheet')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md shrink-0 cursor-pointer ${
              tab === 'sheet'
                ? 'bg-[#0D1117] text-slate-100 border border-slate-700/80'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400/80" />
            metrics.csv
          </button>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="text-[10px] text-slate-500 hover:text-slate-300 px-2 py-1 rounded border border-slate-800 hover:border-slate-600 cursor-pointer shrink-0"
          title="Tap to return (or press Esc)"
        >
          ← Back
        </button>
      </div>

      {/* Main Editor / Terminal / Sheet Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3 text-[11px] sm:text-xs leading-relaxed">
        {tab === 'code' ? (
          <div className="space-y-0.5 max-w-4xl">
            {CODE_LINES.map((line) => (
              <div key={line.num} className="flex items-start gap-3">
                <span className="w-5 text-right text-slate-600 shrink-0 tabular-nums">
                  {line.num}
                </span>
                <pre className="whitespace-pre-wrap break-all font-mono">
                  {line.tokens.map((tok, ti) => (
                    <span key={ti} className={tok.c}>
                      {tok.t}
                    </span>
                  ))}
                  {line.tokens.length === 0 ? ' ' : null}
                </pre>
              </div>
            ))}
          </div>
        ) : tab === 'log' ? (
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

      {/* Subtle VS Code–style status bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-[#161B22] border-t border-slate-800 text-[10px] text-slate-500 shrink-0">
        <span>main* · TypeScript 5.8 · UTF-8</span>
        <span className="tabular-nums">Ln 17, Col 24 · 0 errors</span>
      </div>
    </div>
  );
};
