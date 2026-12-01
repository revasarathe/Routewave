import React, { useEffect } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';

// Clean SVG marker icons so Vite bundling never loses Leaflet's default PNG assets
const createPinIcon = (color: string) =>
  L.divIcon({
    className: 'custom-rw-pin',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:${color};border:2.5px solid #D1E6EC;box-shadow:0 0 14px ${color}88,0 2px 6px rgba(0,0,0,0.45);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });

const depotIcon = createPinIcon('#2DD4BF');
const siteIcon = createPinIcon('#38BDF8');
const alertIcon = createPinIcon('#E8C27A');

export interface MapMarkerItem {
  id: string | number;
  label: string;
  sublabel?: string;
  lat: number;
  lon: number;
  kind?: 'depot' | 'site' | 'warning';
}

interface OperationsMapProps {
  markers: MapMarkerItem[];
  routeGeoJson?: { type: string; coordinates: [number, number][] } | null;
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
}

const FitBoundsHelper: React.FC<{
  markers: MapMarkerItem[];
  routeCoords: [number, number][];
}> = ({ markers, routeCoords }) => {
  const map = useMap();

  useEffect(() => {
    const pts: [number, number][] = [];
    markers.forEach((m) => {
      if (Number.isFinite(m.lat) && Number.isFinite(m.lon)) {
        pts.push([m.lat, m.lon]);
      }
    });
    routeCoords.forEach((c) => pts.push(c));

    if (pts.length >= 2) {
      const bounds = L.latLngBounds(pts);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 12);
    }
  }, [map, markers, routeCoords]);

  return null;
};

export const OperationsMap: React.FC<OperationsMapProps> = ({
  markers,
  routeGeoJson,
  heightClass = 'h-72',
  center = [22.7196, 75.8577],
  zoom = 11,
}) => {
  const routeLatLngs: [number, number][] =
    routeGeoJson?.coordinates?.map(([lon, lat]) => [lat, lon]) || [];

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 ${heightClass}`}>
      <MapContainer center={center} zoom={zoom} className="h-full w-full" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitBoundsHelper markers={markers} routeCoords={routeLatLngs} />
        {routeLatLngs.length > 1 && (
          <Polyline positions={routeLatLngs} pathOptions={{ color: '#2DD4BF', weight: 4, opacity: 0.95 }} />
        )}
        {markers.map((m) => (
          <Marker
            key={m.id}
            position={[m.lat, m.lon]}
            icon={m.kind === 'depot' ? depotIcon : m.kind === 'warning' ? alertIcon : siteIcon}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-slate-900">{m.label}</p>
                {m.sublabel && <p className="mt-0.5 text-slate-600">{m.sublabel}</p>}
                <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                  {m.lat.toFixed(4)}, {m.lon.toFixed(4)}
                </p>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};
