import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, Calendar, CloudRain, Info, MapPin, RefreshCw, Users } from 'lucide-react';
import { api } from '../services/api';
import type { Assignment, NotificationItem, Worker } from '../types';
import { DecisionBadge, DemoBadge, StatusBadge } from '../components/common/Badges';

export const LiveOperationsPage: React.FC = () => {
  const navigate = useNavigate();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dateFilter, setDateFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [asgns, wrks, notifs] = await Promise.all([
        api.getAssignments({
          date: dateFilter || undefined,
          location: locationFilter || undefined,
          status: statusFilter || undefined,
        }),
        api.getWorkers(),
        api.getNotifications(),
      ]);
      setAssignments(asgns);
      setWorkers(wrks);
      setNotifications(notifs);
    } catch (err) {
      setError((err as Error).message || 'Failed to load live operations');
    } finally {
      setLoading(false);
    }
  }, [dateFilter, locationFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeAssignments = assignments.filter((a) => ['Confirmed', 'In Progress'].includes(a.status));
  const pendingActions = assignments.filter((a) => a.status === 'Pending Approval');
  const weatherAlerts = notifications.filter((n) => n.type === 'weather_warning');

  return (
    <div className="space-y-6">
      {/* Operational Notice */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#22D3EE]" />
          <span>
            Monitoring verified database assignments, worker availability, weather advisories, and estimated OSRM route
            summaries. Live GPS telemetry is not simulated.
          </span>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Feed
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">Filter by Date</label>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">Filter by Location</label>
          <input
            type="text"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            placeholder="e.g. Indore, Pithampur"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-slate-400">Filter by Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          >
            <option value="">All Statuses</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Confirmed">Confirmed</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Rescheduled">Rescheduled</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setDateFilter('');
              setLocationFilter('');
              setStatusFilter('');
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-400">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Active & Upcoming Visits */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-[#22D3EE]" />
                Active & Scheduled Field Visits ({assignments.length})
              </h3>
              <span className="text-xs text-slate-400">{activeAssignments.length} Active / Confirmed</span>
            </div>

            {assignments.length === 0 ? (
              <p className="text-xs text-slate-400">No assignments match the selected filters.</p>
            ) : (
              <div className="space-y-3">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-slate-200 p-4 dark:border-slate-700/60 dark:bg-[#0B1220]/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-semibold">{a.title}</h4>
                          {a.is_demo && <DemoBadge />}
                          {a.decision_status && <DecisionBadge status={a.decision_status} />}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {a.site.name}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {a.date} ({a.start_time}–{a.end_time})
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            {a.workers.map((w) => w.name.replace(' [DEMO]', '')).join(', ') || 'Unassigned'}
                          </span>
                        </div>
                      </div>
                      <StatusBadge status={a.status} />
                    </div>
                    {a.route_info?.distance_km != null && (
                      <p className="mt-2 text-[11px] text-cyan-400">
                        Estimated Route: {a.route_info.distance_km} km • ~{a.route_info.estimated_duration_minutes} min
                        (road geometry estimate)
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Monitoring Column */}
        <div className="space-y-6 lg:col-span-4">
          {/* Pending Approvals */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Pending Actions ({pendingActions.length})</h3>
              <button
                type="button"
                onClick={() => navigate('/assignments')}
                className="text-xs font-medium text-[#3B82F6] hover:underline"
              >
                Manage
              </button>
            </div>
            {pendingActions.length === 0 ? (
              <p className="text-xs text-slate-400">All dispatches reviewed.</p>
            ) : (
              <div className="space-y-2">
                {pendingActions.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => navigate('/assignments')}
                    className="cursor-pointer rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs"
                  >
                    <p className="font-semibold text-amber-300">{p.title}</p>
                    <p className="mt-0.5 text-amber-200/80">
                      {p.date} {p.start_time}–{p.end_time} • {p.site.name}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Weather Warnings */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <CloudRain className="h-4 w-4 text-amber-400" />
              Weather Warnings ({weatherAlerts.length})
            </h3>
            {weatherAlerts.length === 0 ? (
              <p className="text-xs text-slate-400">No active weather advisories.</p>
            ) : (
              <div className="space-y-2">
                {weatherAlerts.slice(0, 4).map((w) => (
                  <div
                    key={w.id}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200"
                  >
                    <p className="font-semibold">{w.title}</p>
                    <p className="mt-0.5 opacity-85">{w.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Workforce Availability */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#22D3EE]" />
              Crew Status Snapshot
            </h3>
            <div className="space-y-2">
              {workers.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700/60"
                >
                  <div>
                    <p className="font-medium">{w.name}</p>
                    <p className="text-[11px] text-slate-400">{w.base_location}</p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      w.availability_status === 'available'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-slate-500/20 text-slate-400'
                    }`}
                  >
                    {w.availability_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
