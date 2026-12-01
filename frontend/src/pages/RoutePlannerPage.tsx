import React, { useState } from 'react';
import { AlertCircle, Clock, Map as MapIcon, Navigation, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAppContext } from '../hooks/useAppContext';
import type { GeocodeMatch, RouteResponse } from '../types';
import { DataFreshnessBadge } from '../components/common/Badges';
import { OperationsMap, type MapMarkerItem } from '../components/maps/OperationsMap';

export const RoutePlannerPage: React.FC = () => {
  const { settings } = useAppContext();

  const [originQuery, setOriginQuery] = useState(settings?.depot_name || 'Indore Central Depot');
  const [originLat, setOriginLat] = useState(String(settings?.depot_lat ?? 22.7196));
  const [originLon, setOriginLon] = useState(String(settings?.depot_lon ?? 75.8577));
  const [originMatches, setOriginMatches] = useState<GeocodeMatch[]>([]);

  const [destQuery, setDestQuery] = useState('Vijay Nagar, Indore');
  const [destLat, setDestLat] = useState('22.7441');
  const [destLon, setDestLon] = useState('75.8878');
  const [destMatches, setDestMatches] = useState<GeocodeMatch[]>([]);

  const [profile, setProfile] = useState<'driving' | 'walking' | 'cycling'>('driving');
  const [geocodingSide, setGeocodingSide] = useState<'origin' | 'dest' | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [routeResult, setRouteResult] = useState<RouteResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGeocode = async (side: 'origin' | 'dest') => {
    const q = (side === 'origin' ? originQuery : destQuery).trim();
    if (q.length < 2) {
      setError('Enter at least 2 characters to search an address.');
      return;
    }
    setGeocodingSide(side);
    setError(null);
    try {
      const res = await api.geocode(q, 4);
      if (res.status !== 'ok' || res.matches.length === 0) {
        setError(res.error || `No coordinates found for "${q}". Try adding city or state.`);
        if (side === 'origin') setOriginMatches([]);
        else setDestMatches([]);
      } else {
        const first = res.matches[0];
        if (side === 'origin') {
          setOriginMatches(res.matches);
          setOriginLat(String(first.latitude));
          setOriginLon(String(first.longitude));
        } else {
          setDestMatches(res.matches);
          setDestLat(String(first.latitude));
          setDestLon(String(first.longitude));
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGeocodingSide(null);
    }
  };

  const handleCalculateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const oLat = Number(originLat);
    const oLon = Number(originLon);
    const dLat = Number(destLat);
    const dLon = Number(destLon);

    if (
      !Number.isFinite(oLat) ||
      !Number.isFinite(oLon) ||
      !Number.isFinite(dLat) ||
      !Number.isFinite(dLon) ||
      oLat < -90 ||
      oLat > 90 ||
      dLat < -90 ||
      dLat > 90 ||
      oLon < -180 ||
      oLon > 180 ||
      dLon < -180 ||
      dLon > 180
    ) {
      setError('Coordinates must be valid numbers (latitude -90..90, longitude -180..180).');
      return;
    }

    setCalculating(true);
    try {
      const res = await api.calculateRoute({
        origin_lat: oLat,
        origin_lon: oLon,
        destination_lat: dLat,
        destination_lon: dLon,
        travel_profile: profile,
      });
      setRouteResult(res);
      if (res.status !== 'ok') {
        setError(res.error || 'Unable to compute a route between these coordinates.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCalculating(false);
    }
  };

  const markers: MapMarkerItem[] = [];
  if (Number.isFinite(Number(originLat)) && Number.isFinite(Number(originLon))) {
    markers.push({
      id: 'origin',
      label: `Origin: ${originQuery || 'Depot'}`,
      lat: Number(originLat),
      lon: Number(originLon),
      kind: 'depot',
    });
  }
  if (Number.isFinite(Number(destLat)) && Number.isFinite(Number(destLon))) {
    markers.push({
      id: 'dest',
      label: `Destination: ${destQuery || 'Site'}`,
      lat: Number(destLat),
      lon: Number(destLon),
      kind: 'site',
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Form */}
      <form
        onSubmit={handleCalculateRoute}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60 xl:col-span-5"
      >
        <div className="flex items-center gap-2">
          <MapIcon className="h-5 w-5 text-[#22D3EE]" />
          <h2 className="text-base font-semibold">OSRM Route & Geocoding Planner</h2>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Origin Search */}
        <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 dark:border-slate-700/70">
          <label className="block text-xs font-semibold">Origin Search (Nominatim)</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={originQuery}
              onChange={(e) => setOriginQuery(e.target.value)}
              placeholder="City, address, or depot..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            />
            <button
              type="button"
              onClick={() => handleGeocode('origin')}
              disabled={geocodingSide === 'origin'}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              {geocodingSide === 'origin' ? '...' : 'Find'}
            </button>
          </div>
          {originMatches.length > 0 && (
            <select
              onChange={(e) => {
                const m = originMatches[Number(e.target.value)];
                if (m) {
                  setOriginLat(String(m.latitude));
                  setOriginLon(String(m.longitude));
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-[#0B1220]"
            >
              {originMatches.map((m, i) => (
                <option key={i} value={i}>
                  {m.display_name}
                </option>
              ))}
            </select>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Origin Lat</label>
              <input
                type="text"
                value={originLat}
                onChange={(e) => setOriginLat(e.target.value)}
                required
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Origin Lon</label>
              <input
                type="text"
                value={originLon}
                onChange={(e) => setOriginLon(e.target.value)}
                required
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
          </div>
        </div>

        {/* Destination Search */}
        <div className="space-y-2 rounded-lg border border-slate-200 p-3.5 dark:border-slate-700/70">
          <label className="block text-xs font-semibold">Destination Search (Nominatim)</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={destQuery}
              onChange={(e) => setDestQuery(e.target.value)}
              placeholder="Venue, site, or address..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
            />
            <button
              type="button"
              onClick={() => handleGeocode('dest')}
              disabled={geocodingSide === 'dest'}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
            >
              <Search className="h-3.5 w-3.5" />
              {geocodingSide === 'dest' ? '...' : 'Find'}
            </button>
          </div>
          {destMatches.length > 0 && (
            <select
              onChange={(e) => {
                const m = destMatches[Number(e.target.value)];
                if (m) {
                  setDestLat(String(m.latitude));
                  setDestLon(String(m.longitude));
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-[#0B1220]"
            >
              {destMatches.map((m, i) => (
                <option key={i} value={i}>
                  {m.display_name}
                </option>
              ))}
            </select>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-400">Destination Lat</label>
              <input
                type="text"
                value={destLat}
                onChange={(e) => setDestLat(e.target.value)}
                required
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-400">Destination Lon</label>
              <input
                type="text"
                value={destLon}
                onChange={(e) => setDestLon(e.target.value)}
                required
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1220]"
              />
            </div>
          </div>
        </div>

        {/* Profile & Submit */}
        <div>
          <label className="mb-1 block text-xs font-semibold">Travel Profile</label>
          <select
            value={profile}
            onChange={(e) => setProfile(e.target.value as 'driving' | 'walking' | 'cycling')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#0B1220]"
          >
            <option value="driving">Driving (Service Van / Truck)</option>
            <option value="cycling">Cycling</option>
            <option value="walking">Walking</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={calculating}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          <Navigation className="h-4 w-4" />
          {calculating ? 'Calculating Route via OSRM...' : 'Calculate Route'}
        </button>
      </form>

      {/* Right Interactive Map + Route Metrics */}
      <div className="space-y-4 xl:col-span-7">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Interactive Route Map</h3>
            {routeResult && (
              <DataFreshnessBadge
                source={routeResult.source}
                cached={routeResult.cached}
                cacheAgeSeconds={routeResult.cache_age_seconds}
                timestamp={routeResult.retrieval_timestamp}
              />
            )}
          </div>
          <OperationsMap markers={markers} routeGeoJson={routeResult?.geometry} heightClass="h-96" />
        </div>

        {routeResult?.status === 'ok' && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#14233D]/60">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700/60">
                <p className="text-xs text-slate-400">Road Distance</p>
                <p className="mt-1 text-2xl font-bold text-[#22D3EE]">{routeResult.distance_km} km</p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700/60">
                <p className="text-xs text-slate-400">Estimated Duration</p>
                <p className="mt-1 text-2xl font-bold text-[#3B82F6]">
                  {routeResult.estimated_duration_minutes} min
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700/60">
                <p className="text-xs text-slate-400">Recommended Buffer</p>
                <p className="mt-1 text-2xl font-bold text-[#22C55E]">
                  +{settings?.travel_buffer_minutes ?? 20} min
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-500/25 bg-blue-500/10 p-3 text-xs text-blue-300">
              <Clock className="h-4 w-4 shrink-0" />
              <span>{routeResult.traffic_note}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
