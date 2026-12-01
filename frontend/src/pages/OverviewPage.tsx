import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  CloudSun,
  Map as MapIcon,
  RefreshCw,
  Terminal,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { DashboardStats, WeatherResponse } from '../types';
import { DataFreshnessBadge, DemoBadge, StatusBadge, ToolStatusBadge } from '../components/common/Badges';
import { OperationsMap, type MapMarkerItem } from '../components/maps/OperationsMap';

const BAR_COLORS = ['#3B82F6', '#22D3EE', '#22C55E', '#F59E0B', '#A855F7', '#EF4444'];

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { settings, refreshUnreadCount } = useAppContext();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboardStats();
      setStats(data);
      refreshUnreadCount();

      const lat = settings?.depot_lat ?? 22.7196;
      const lon = settings?.depot_lon ?? 75.8577;
      const today = new Date().toISOString().slice(0, 10);
      try {
        const wx = await api.getWeather({ latitude: lat, longitude: lon, target_date: today, time: '10:00' });
        setWeather(wx);
      } catch {
        setWeather(null);
      }
    } catch (err) {
      setError((err as Error).message || 'Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  }, [refreshUnreadCount, settings?.depot_lat, settings?.depot_lon]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const metrics = stats?.metrics;

  const statCards = [
    {
      label: 'Total Assignments',
      value: metrics?.total_assignments ?? 0,
      icon: CalendarCheck2,
      accent: 'text-[#3B82F6]',
      bg: 'bg-[#3B82F6]/10',
    },
    {
      label: 'Active Assignments',
      value: metrics?.active_assignments ?? 0,
      icon: Activity,
      accent: 'text-[#22D3EE]',
      bg: 'bg-[#22D3EE]/10',
    },
    {
      label: 'Available Technicians',
      value: `${metrics?.available_technicians ?? 0}/${metrics?.total_technicians ?? 0}`,
      icon: Users,
      accent: 'text-[#22C55E]',
      bg: 'bg-[#22C55E]/10',
    },
    {
      label: 'Pending Approvals',
      value: metrics?.pending_approvals ?? 0,
      icon: Clock,
      accent: 'text-[#F59E0B]',
      bg: 'bg-[#F59E0B]/10',
    },
    {
      label: 'Completed Assignments',
      value: metrics?.completed_assignments ?? 0,
      icon: CheckCircle2,
      accent: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
    },
    {
      label: 'Weather Alerts',
      value: metrics?.weather_alerts ?? 0,
      icon: AlertTriangle,
      accent: 'text-[#EF4444]',
      bg: 'bg-[#EF4444]/10',
    },
  ];

  const mapMarkers: MapMarkerItem[] = [
    {
      id: 'depot',
      label: settings?.depot_name || 'Indore Central Depot',
      sublabel: 'Primary Operations Depot',
      lat: settings?.depot_lat ?? 22.7196,
      lon: settings?.depot_lon ?? 75.8577,
      kind: 'depot',
    },
    ...(stats?.recent_assignments || []).map((a) => ({
      id: `asgn-${a.id}`,
      label: a.site.name,
      sublabel: `${a.title} (${a.status})`,
      lat: a.site.latitude,
      lon: a.site.longitude,
      kind: (a.status === 'Pending Approval' ? 'warning' : 'site') as 'warning' | 'site',
    })),
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/70 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Operations Command Overview</h2>
            <DemoBadge label="DEMO SEED + LIVE TOOLS" />
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time dispatch metrics, Open-Meteo weather telemetry, OSRM routing, and verified tool execution history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => navigate('/dispatch')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
          >
            <Bot className="h-4 w-4" />
            Launch AI Dispatch
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-400">
          {error}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</span>
                <span className={`rounded-lg p-2 ${card.bg} ${card.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight">{loading && !stats ? '—' : card.value}</p>
            </div>
          );
        })}
      </div>

      {/* Weather + Route Overview + Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Weather Overview */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CloudSun className="h-5 w-5 text-[#22D3EE]" />
              <h3 className="text-sm font-semibold">Depot Weather Overview</h3>
            </div>
            {weather && (
              <DataFreshnessBadge
                source={weather.source}
                cached={weather.cached}
                cacheAgeSeconds={weather.cache_age_seconds}
              />
            )}
          </div>
          {weather?.weather ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <p className="text-3xl font-bold">{weather.weather.temperature_c ?? '—'}°C</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{weather.weather.condition_summary}</p>
                </div>
                <div className="text-right text-xs text-slate-500 dark:text-slate-400">
                  <p>{settings?.depot_name || 'Indore Central Depot'}</p>
                  <p>{weather.target_date}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 p-3 text-center text-xs dark:border-slate-700/60">
                <div>
                  <p className="text-slate-400">Precip Prob</p>
                  <p className="mt-0.5 font-semibold">{weather.weather.precipitation_probability_pct ?? 0}%</p>
                </div>
                <div>
                  <p className="text-slate-400">Rainfall</p>
                  <p className="mt-0.5 font-semibold">{weather.weather.rainfall_mm ?? 0} mm</p>
                </div>
                <div>
                  <p className="text-slate-400">Wind</p>
                  <p className="mt-0.5 font-semibold">{weather.weather.wind_speed_kmh ?? 0} km/h</p>
                </div>
              </div>
              {weather.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-400">
                  {weather.warnings[0]}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              {weather?.error || 'Live weather snapshot unavailable right now. Check connectivity or open Route Planner.'}
            </p>
          )}
        </div>

        {/* Assignment Status Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <h3 className="text-sm font-semibold">Assignment Status Distribution</h3>
          <div className="mt-3 h-44 w-full">
            {stats?.assignment_status_breakdown?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.assignment_status_breakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="status" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B1220',
                      border: '1px solid rgba(148,163,184,0.25)',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {stats.assignment_status_breakdown.map((_, idx) => (
                      <Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No assignments yet</div>
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <h3 className="text-sm font-semibold">Quick Operational Actions</h3>
          <div className="mt-4 grid grid-cols-1 gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/dispatch')}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs font-medium hover:border-[#3B82F6] hover:bg-[#3B82F6]/10 dark:border-slate-700/70"
            >
              <span className="flex items-center gap-2.5">
                <Bot className="h-4 w-4 text-[#22D3EE]" />
                Run AI Dispatch / Demo Scenarios
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/routes')}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs font-medium hover:border-[#3B82F6] hover:bg-[#3B82F6]/10 dark:border-slate-700/70"
            >
              <span className="flex items-center gap-2.5">
                <MapIcon className="h-4 w-4 text-[#3B82F6]" />
                Calculate OSRM Field Route
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/assignments')}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs font-medium hover:border-[#3B82F6] hover:bg-[#3B82F6]/10 dark:border-slate-700/70"
            >
              <span className="flex items-center gap-2.5">
                <CalendarCheck2 className="h-4 w-4 text-[#22C55E]" />
                Review Pending Approvals ({metrics?.pending_approvals ?? 0})
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/inspector')}
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-left text-xs font-medium hover:border-[#3B82F6] hover:bg-[#3B82F6]/10 dark:border-slate-700/70"
            >
              <span className="flex items-center gap-2.5">
                <Terminal className="h-4 w-4 text-amber-400" />
                Inspect Real Tool Execution Logs
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Operations Map + Recent Assignments & Tool Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 xl:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Operational Sites & Depot Map</h3>
            <span className="text-[11px] text-slate-400">Blue: Depot • Cyan: Site • Amber: Pending</span>
          </div>
          <OperationsMap markers={mapMarkers} heightClass="h-80" />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Assignments</h3>
            <button
              type="button"
              onClick={() => navigate('/assignments')}
              className="text-xs font-medium text-[#3B82F6] hover:underline"
            >
              View all
            </button>
          </div>
          <div className="space-y-3">
            {(stats?.recent_assignments || []).map((a) => (
              <div
                key={a.id}
                onClick={() => navigate('/assignments')}
                className="cursor-pointer rounded-lg border border-slate-200 p-3 transition hover:border-[#3B82F6]/50 dark:border-slate-700/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-semibold">{a.title}</p>
                      {a.is_demo && <DemoBadge />}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {a.site.name} • {a.date} ({a.start_time}-{a.end_time})
                    </p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 xl:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recent Agent & Tool Activity</h3>
            <button
              type="button"
              onClick={() => navigate('/inspector')}
              className="text-xs font-medium text-[#3B82F6] hover:underline"
            >
              Inspector
            </button>
          </div>
          <div className="space-y-2.5">
            {(stats?.recent_tool_activity || []).length === 0 ? (
              <p className="text-xs text-slate-400">No tool calls recorded yet. Run AI Dispatch or a Demo scenario.</p>
            ) : (
              stats?.recent_tool_activity.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700/60"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono font-medium">{t.tool_name}</p>
                    <p className="text-[10px] text-slate-400">
                      {t.source} • {t.duration_ms} ms
                    </p>
                  </div>
                  <ToolStatusBadge status={t.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
