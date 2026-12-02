import React, { useState } from 'react';
import { CheckCircle2, CloudOff, Download, Trash2, Wifi, WifiOff, XCircle } from 'lucide-react';
import { formatCurrency } from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface OfflineHubViewProps {
  onSelectDestination: (slug: string) => void;
}

export const OfflineHubView: React.FC<OfflineHubViewProps> = ({ onSelectDestination }) => {
  const {
    isOnline,
    offlineDestinations,
    offlineTrips,
    queuedCount,
    removeDestinationOffline,
    removeTripOffline,
  } = useApp();

  const [expandedTripId, setExpandedTripId] = useState<string | null>(null);

  return (
    <div className="space-y-10">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium">
            {isOnline ? (
              <span className="inline-flex items-center gap-1.5 text-teal-800">
                <Wifi className="w-4 h-4" />
                Online — Cloud sync & live forecasts active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-800">
                <WifiOff className="w-4 h-4" />
                Offline Mode — Serving local IndexedDB trail vault
              </span>
            )}
          </div>
          <h1 className="mt-1.5 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Offline trail vault & PWA install
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Install Nepal Guide to your home screen and save key destinations and itineraries to your device before heading into mountain valleys with limited cell reception.
          </p>
        </div>

        <PWAInstallButton />
      </section>

      {/* Honest Offline Availability Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-700" />
            Available without internet
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 list-disc list-inside">
            <li>Saved destination guides, permit notes, safety tips, and seasonal climate patterns.</li>
            <li>Saved day-by-day trip itineraries and offline cost reference tables.</li>
            <li>Core application shell cached via Workbox Service Worker.</li>
            <li>Queuing new road or safety reports (auto-syncs to Firestore once online).</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-slate-500" />
            Requires internet connectivity
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 list-disc list-inside">
            <li>Live AI travel assistant chat and AI itinerary generation.</li>
            <li>Live Open-Meteo 7-day meteorological forecasts.</li>
            <li>Unvisited OpenStreetMap map tiles (bulk tile scraping is intentionally not performed to respect OSM tile usage policies).</li>
            <li>New cloud sign-ins and real-time community review updates.</li>
          </ul>
        </div>
      </section>

      {queuedCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <strong>{queuedCount}</strong> offline report(s) queued in IndexedDB. They will automatically upload as soon as you reconnect and sign in.
        </div>
      )}

      {/* Offline Saved Itineraries */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Saved offline itineraries ({offlineTrips.length})
          </h2>
        </div>

        {offlineTrips.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <CloudOff className="w-6 h-6 mx-auto text-slate-400 mb-2" />
            No itineraries saved for offline viewing yet. Open the Trip Planner and click "Save offline".
          </div>
        ) : (
          <div className="space-y-4">
            {offlineTrips.map((entry) => {
              const expanded = expandedTripId === entry.id;
              return (
                <div key={entry.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50/60">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-semibold text-slate-900">{entry.data.title}</div>
                      <div className="text-xs text-slate-500 font-mono-num mt-0.5">
                        {entry.data.startDate} → {entry.data.endDate} · {entry.data.days.length} days · Cached{' '}
                        {entry.savedAt.slice(0, 10)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedTripId(expanded ? null : entry.id)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md"
                      >
                        {expanded ? 'Hide schedule' : 'Read offline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTripOffline(entry.id)}
                        aria-label="Remove offline itinerary"
                        className="p-1.5 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                      {entry.data.days.map((d) => (
                        <div key={d.dayNumber} className="bg-white p-3.5 rounded-md border border-slate-200 text-xs">
                          <div className="font-mono-num text-slate-500">
                            Day {d.dayNumber} · {d.date} · {d.accommodationArea}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">{d.title}</div>
                          <ul className="mt-2 space-y-1 text-slate-700">
                            {d.activities.map((a, idx) => (
                              <li key={idx}>
                                <strong>{a.timeOfDay}:</strong> {a.title} ({a.location})
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Offline Saved Destinations */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Saved offline destination guides ({offlineDestinations.length})
        </h2>

        {offlineDestinations.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            <Download className="w-6 h-6 mx-auto text-slate-400 mb-2" />
            No destination guides cached yet. Open any destination page and click "Save offline".
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {offlineDestinations.map((entry) => (
              <div key={entry.slug} className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{entry.data.region}</span>
                    <span className="font-mono-num">Cached {entry.savedAt.slice(0, 10)}</span>
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">{entry.data.name}</h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{entry.data.shortDescription}</p>
                  <p className="mt-2 text-xs text-slate-700 font-mono-num">
                    {entry.data.elevationM}m · {formatCurrency(entry.data.minDailyNpr, 'USD')}+/day · Best: {entry.data.bestMonths.join(', ')}
                  </p>
                  <p className="mt-1.5 text-xs text-amber-800">
                    <strong>Safety:</strong> {entry.data.safetyNotes}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => onSelectDestination(entry.slug)}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Open full guide &rarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => removeDestinationOffline(entry.slug)}
                    className="text-xs text-slate-500 hover:text-red-700"
                  >
                    Remove copy
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
