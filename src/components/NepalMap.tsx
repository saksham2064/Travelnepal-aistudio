import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, ExternalLink } from 'lucide-react';

export interface MapMarkerItem {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  kind: 'destination' | 'business' | 'trip-stop';
  orderNumber?: number;
}

interface NepalMapProps {
  markers: MapMarkerItem[];
  routePoints?: Array<[number, number]>;
  heightClass?: string;
  onSelectMarker?: (id: string, kind: MapMarkerItem['kind']) => void;
  allowUserLocation?: boolean;
}

export const NepalMap: React.FC<NepalMapProps> = ({
  markers,
  routePoints,
  heightClass = 'h-[440px]',
  onSelectMarker,
  allowUserLocation = false,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [28.15, 84.35],
      zoom: 7,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    mapInstanceRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [];

    if (routePoints && routePoints.length > 1) {
      L.polyline(routePoints, {
        color: '#B91C1C',
        weight: 3,
        opacity: 0.85,
        dashArray: '6 6',
      }).addTo(group);
      routePoints.forEach((pt) => boundsPoints.push(pt));
    }

    markers.forEach((item) => {
      if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) return;
      boundsPoints.push([item.lat, item.lng]);

      const bg =
        item.kind === 'business'
          ? '#0F766E'
          : item.kind === 'trip-stop'
          ? '#B91C1C'
          : '#0F172A';

      const iconHtml = `<div style="width:28px;height:28px;border-radius:9999px;background:${bg};color:#ffffff;border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;box-shadow:0 3px 8px rgba(15,23,42,0.35);">${
        item.orderNumber ? item.orderNumber : item.kind === 'business' ? 'B' : 'N'
      }</div>`;

      const icon = L.divIcon({
        html: iconHtml,
        className: 'custom-nepal-pin',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([item.lat, item.lng], { icon }).addTo(group);

      const safeTitle = item.title.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
      const safeSub = item.subtitle.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
      const osmDirUrl = `https://www.openstreetmap.org/directions?to=${item.lat.toFixed(5)}%2C${item.lng.toFixed(5)}`;

      marker.bindPopup(
        `<div style="min-width:180px;">
          <div style="font-weight:600;color:#0F172A;font-size:13px;">${safeTitle}</div>
          <div style="color:#475569;font-size:12px;margin-top:2px;">${safeSub}</div>
          <div style="margin-top:8px;display:flex;gap:10px;align-items:center;">
            <a href="${osmDirUrl}" target="_blank" rel="noopener noreferrer" style="color:#B91C1C;font-size:12px;font-weight:600;text-decoration:none;">Directions &rarr;</a>
          </div>
        </div>`
      );

      if (onSelectMarker) {
        marker.on('click', () => onSelectMarker(item.id, item.kind));
      }
    });

    if (userCoords) {
      boundsPoints.push(userCoords);
      L.circleMarker(userCoords, {
        radius: 8,
        color: '#2563EB',
        fillColor: '#3B82F6',
        fillOpacity: 0.7,
      })
        .bindPopup('Your current location')
        .addTo(group);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 11);
    } else if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 12 });
    }
  }, [markers, routePoints, userCoords, onSelectMarker]);

  const requestLocation = () => {
    setLocError(null);
    if (!navigator.geolocation) {
      setLocError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords([pos.coords.latitude, pos.coords.longitude]);
      },
      () => {
        setLocError('Location access was declined. Showing Nepal regional view.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span>Interactive OpenStreetMap</span>
          <span aria-hidden="true">·</span>
          <span>Dark pin: Destination</span>
          <span aria-hidden="true">·</span>
          <span>Teal pin: Local Business</span>
        </div>
        <div className="flex items-center gap-3">
          {allowUserLocation && (
            <button
              type="button"
              onClick={requestLocation}
              className="inline-flex items-center gap-1.5 text-slate-800 hover:text-red-700 font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              Use my location
            </button>
          )}
          <a
            href="https://www.openstreetmap.org/#map=7/28.26/84.12"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Open full map
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
      {locError && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
          {locError}
        </div>
      )}
      <div ref={mapContainerRef} className={`w-full ${heightClass}`} />
    </div>
  );
};
