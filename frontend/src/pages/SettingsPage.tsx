import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Save, Settings as SettingsIcon, Shield } from 'lucide-react';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { AppSettings } from '../types';

export const SettingsPage: React.FC = () => {
  const { setTheme, refreshSettings } = useAppContext();
  const [form, setForm] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => setForm(s))
      .catch((err) => setError((err as Error).message));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError(null);
    setSavedBanner(null);

    if (form.depot_lat < -90 || form.depot_lat > 90 || form.depot_lon < -180 || form.depot_lon > 180) {
      setError('Depot coordinates must be valid latitude (-90..90) and longitude (-180..180).');
      return;
    }

    setSaving(true);
    try {
      const updated = await api.updateSettings(form);
      setForm(updated);
      setTheme(updated.theme);
      await refreshSettings();
      setSavedBanner('Settings persisted to SQLite successfully.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <p className="text-xs text-slate-400">{error || 'Loading settings...'}</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#14233D]/60 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <SettingsIcon className="h-5 w-5 text-[#22D3EE]" />
            Platform & Operational Policy Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure AI model parameters, depot origin, weather safety thresholds, and interface theme.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{savedBanner}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* AI Provider Configuration */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#22D3EE]" />
            <h3 className="text-sm font-semibold">AI Provider Configuration</h3>
          </div>

          <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700/60 dark:bg-[#0B1220]/50">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">OpenRouter Backend Key Status</span>
              <span
                className={`font-semibold ${
                  form.openrouter_configured ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                }`}
              >
                {form.openrouter_configured ? 'Configured' : 'Not Configured'}
              </span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              Credential preview: {form.openrouter_key_preview} (kept strictly server-side in .env)
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">OpenRouter Model (tool-calling capable)</label>
            <input
              type="text"
              value={form.openrouter_model}
              onChange={(e) => setForm({ ...form, openrouter_model: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Max Agent Iterations</label>
            <input
              type="number"
              min={1}
              max={15}
              value={form.agent_max_iterations}
              onChange={(e) => setForm({ ...form, agent_max_iterations: Number(e.target.value) })}
              className="w-32 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            />
          </div>

          <div className="space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-400 dark:border-slate-700/60">
            <p>
              <strong>Weather Provider:</strong> {form.weather_provider}
            </p>
            <p>
              <strong>Routing Provider:</strong> {form.routing_provider}
            </p>
          </div>
        </div>

        {/* Depot & Travel Preferences */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <h3 className="text-sm font-semibold">Depot Location & Scheduling Preferences</h3>

          <div>
            <label className="mb-1 block text-xs font-medium">Default Depot Name</label>
            <input
              type="text"
              value={form.depot_name}
              onChange={(e) => setForm({ ...form, depot_name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Depot Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={form.depot_lat}
                onChange={(e) => setForm({ ...form, depot_lat: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Depot Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={form.depot_lon}
                onChange={(e) => setForm({ ...form, depot_lon: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Travel Buffer (min)</label>
              <input
                type="number"
                min={0}
                max={180}
                value={form.travel_buffer_minutes}
                onChange={(e) => setForm({ ...form, travel_buffer_minutes: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Shift Start</label>
              <input
                type="time"
                value={form.preferred_shift_start}
                onChange={(e) => setForm({ ...form, preferred_shift_start: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Shift End</label>
              <input
                type="time"
                value={form.preferred_shift_end}
                onChange={(e) => setForm({ ...form, preferred_shift_end: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Interface Theme</label>
            <select
              value={form.theme}
              onChange={(e) => {
                const next = e.target.value as 'dark' | 'light';
                setForm({ ...form, theme: next });
                setTheme(next);
              }}
              className="w-44 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            >
              <option value="dark">Dark (Operations Navy)</option>
              <option value="light">Light (Enterprise Slate)</option>
            </select>
          </div>
        </div>

        {/* Weather Safety Thresholds */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#22C55E]" />
            <h3 className="text-sm font-semibold">Deterministic Weather Safety Thresholds (Decision Engine)</h3>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium">Max Wind (km/h)</label>
              <input
                type="number"
                value={form.max_wind_kmh}
                onChange={(e) => setForm({ ...form, max_wind_kmh: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Max Precip Prob (%)</label>
              <input
                type="number"
                value={form.max_precip_prob_pct}
                onChange={(e) => setForm({ ...form, max_precip_prob_pct: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Max Rainfall (mm)</label>
              <input
                type="number"
                step="0.5"
                value={form.max_rainfall_mm}
                onChange={(e) => setForm({ ...form, max_rainfall_mm: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Min Temp (°C)</label>
              <input
                type="number"
                value={form.min_temp_c}
                onChange={(e) => setForm({ ...form, min_temp_c: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Max Temp (°C)</label>
              <input
                type="number"
                value={form.max_temp_c}
                onChange={(e) => setForm({ ...form, max_temp_c: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
