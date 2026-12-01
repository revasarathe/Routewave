import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, RefreshCw, Terminal } from 'lucide-react';
import { api } from '../services/api';
import type { ToolExecutionLog } from '../types';
import { ToolStatusBadge } from '../components/common/Badges';

export const ToolInspectorPage: React.FC = () => {
  const [logs, setLogs] = useState<ToolExecutionLog[]>([]);
  const [toolFilter, setToolFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getToolLogs({
        tool_name: toolFilter || undefined,
        status: statusFilter || undefined,
        limit: 150,
      });
      setLogs(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [toolFilter, statusFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const distinctTools = Array.from(new Set(logs.map((l) => l.tool_name)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Terminal className="h-5 w-5 text-[#22D3EE]" />
            Tool Call Inspector — Live Execution Traces
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Persisted SQLite audit log of every genuine backend tool call (inputs, outputs, latency, retries, and errors).
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Traces
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:grid-cols-3">
        <select
          value={toolFilter}
          onChange={(e) => setToolFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
        >
          <option value="">All Tools</option>
          {distinctTools.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
        >
          <option value="">All Execution Statuses</option>
          <option value="Running">Running</option>
          <option value="Success">Success</option>
          <option value="Warning">Warning</option>
          <option value="Failed">Failed</option>
        </select>

        <div className="flex items-center justify-end text-xs text-slate-400">
          Showing {logs.length} execution trace(s)
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-400">{error}</div>
      )}

      {/* Timeline List */}
      <div className="space-y-3">
        {loading && logs.length === 0 ? (
          <p className="text-xs text-slate-400">Loading execution traces...</p>
        ) : logs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400 dark:border-slate-800 dark:bg-[#14233D]/60">
            No tool executions recorded yet. Trigger a weather check, OSRM route, AI Dispatch prompt, or Demo Scenario to inspect real traces.
          </div>
        ) : (
          logs.map((log) => {
            const open = expandedId === log.id;
            return (
              <div
                key={log.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14233D]/60"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : log.id)}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center gap-3">
                    {open ? (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-400" />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#22D3EE]">{log.tool_name}</span>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-[#0B1220] dark:text-slate-300">
                          {log.id}
                        </span>
                        <span className="text-[11px] text-slate-400">source: {log.source}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(log.timestamp).toLocaleString()}
                        {log.conversation_id ? ` • session ${log.conversation_id}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-400">{log.duration_ms} ms</span>
                    {log.retry_count > 0 && (
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-400">
                        retries: {log.retry_count}
                      </span>
                    )}
                    <ToolStatusBadge status={log.status} />
                  </div>
                </button>

                {open && (
                  <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1220]/80">
                    {log.error_details && (
                      <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                        <strong>Error Details:</strong> {log.error_details}
                      </div>
                    )}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                      <div>
                        <p className="mb-1 text-xs font-semibold text-slate-400">Input Parameters (JSON)</p>
                        <pre className="max-h-64 overflow-auto rounded-lg border border-slate-700/60 bg-[#070C17] p-3 font-mono text-[11px] text-slate-200">
                          {JSON.stringify(log.input_params, null, 2)}
                        </pre>
                      </div>
                      <div>
                        <p className="mb-1 text-xs font-semibold text-slate-400">Output Payload (JSON)</p>
                        <pre className="max-h-64 overflow-auto rounded-lg border border-slate-700/60 bg-[#070C17] p-3 font-mono text-[11px] text-slate-200">
                          {JSON.stringify(log.output_data, null, 2)}
                        </pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
