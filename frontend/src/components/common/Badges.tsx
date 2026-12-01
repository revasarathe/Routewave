import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Database, Info, ShieldAlert, XCircle } from 'lucide-react';
import type { AssignmentStatus, ConfidenceLevel, DecisionStatus, ToolStatus } from '../../types';

export const StatusBadge: React.FC<{ status: AssignmentStatus | string }> = ({ status }) => {
  const styles: Record<string, string> = {
    Draft: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    'Pending Approval': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    Confirmed: 'bg-teal-500/15 text-teal-300 border-teal-400/30',
    'In Progress': 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    Completed: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    Rescheduled: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    Cancelled: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  };
  const cls = styles[status] || 'bg-slate-500/15 text-slate-400 border-slate-500/30';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {status}
    </span>
  );
};

export const DecisionBadge: React.FC<{ status: DecisionStatus | string }> = ({ status }) => {
  const styles: Record<string, string> = {
    FEASIBLE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    FEASIBLE_WITH_WARNING: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    NEEDS_REVIEW: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    RESCHEDULE_RECOMMENDED: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    NOT_FEASIBLE: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    INSUFFICIENT_DATA: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
        styles[status] || 'bg-slate-500/15 text-slate-300 border-slate-500/30'
      }`}
    >
      {status}
    </span>
  );
};

export const ConfidenceBadge: React.FC<{ confidence: ConfidenceLevel | string }> = ({ confidence }) => {
  const styles: Record<string, string> = {
    HIGH: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    MEDIUM: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    LOW: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        styles[confidence] || styles.LOW
      }`}
    >
      Confidence: {confidence}
    </span>
  );
};

export const ToolStatusBadge: React.FC<{ status: ToolStatus | string }> = ({ status }) => {
  const map: Record<string, { cls: string; icon: React.ReactNode }> = {
    Running: {
      cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
      icon: <Clock className="h-3 w-3 animate-spin" />,
    },
    Success: {
      cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    Warning: {
      cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      icon: <AlertTriangle className="h-3 w-3" />,
    },
    Failed: {
      cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
      icon: <XCircle className="h-3 w-3" />,
    },
  };
  const item = map[status] || map.Warning;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.cls}`}>
      {item.icon}
      {status}
    </span>
  );
};

export const DemoBadge: React.FC<{ label?: string }> = ({ label = 'DEMO DATA' }) => (
  <span className="inline-flex items-center gap-1 rounded-full border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-300">
    <Database className="h-2.5 w-2.5" />
    {label}
  </span>
);

export const DataFreshnessBadge: React.FC<{
  source: string;
  cached?: boolean;
  cacheAgeSeconds?: number;
  timestamp?: string;
}> = ({ source, cached, cacheAgeSeconds = 0, timestamp }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] text-slate-400">
    <Info className="h-3 w-3 text-cyan-400" />
    <span>{source}</span>
    <span>•</span>
    <span>{cached ? `Cached (${cacheAgeSeconds}s old)` : 'Live'}</span>
    {timestamp && (
      <>
        <span>•</span>
        <span>{new Date(timestamp).toLocaleTimeString()}</span>
      </>
    )}
  </span>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
  loading = false,
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-amber-200/20 dark:bg-[#0B2528] dark:shadow-[0_0_32px_rgba(232,194,122,0.12)]">
        <div className="flex items-start gap-3">
          <div
            className={`rounded-lg p-2 ${
              danger ? 'bg-rose-500/15 text-rose-400' : 'bg-blue-500/15 text-blue-400'
            }`}
          >
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{description}</p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition ${
              danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-blue-600 hover:bg-blue-500'
            } disabled:opacity-60`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
