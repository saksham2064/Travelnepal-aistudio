import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CalendarPlus,
  CheckCircle2,
  CloudSun,
  Download,
  Flag,
  MapPin,
  Mountain,
  ShieldAlert,
  Star,
  Trash2,
} from 'lucide-react';
import {
  formatCurrency,
  type ReportRecord,
  type WeatherData,
} from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { SafeImage } from '../components/SafeImage';
import { NepalMap, type MapMarkerItem } from '../components/NepalMap';
import { CostEstimatorCard } from '../components/CostEstimatorCard';

interface DestinationDetailViewProps {
  slug: string;
  onBack: () => void;
  onSelectDestination: (slug: string) => void;
  onPlanTrip: (slug: string) => void;
  onSelectBusiness: (id: string) => void;
}

export const DestinationDetailView: React.FC<DestinationDetailViewProps> = ({
  slug,
  onBack,
  onSelectDestination,
  onPlanTrip,
  onSelectBusiness,
}) => {
  const {
    user,
    destinations,
    businesses,
    reviews,
    reports,
    savedSlugs,
    offlineDestinations,
    isOnline,
    signInWithGoogle,
    toggleSaveDestination,
    saveDestinationOffline,
    submitReview,
    deleteReview,
    submitReport,
  } = useApp();

  const dest = destinations.find((d) => d.slug === slug);
  const [activePhoto, setActivePhoto] = useState(0);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [offlineSavedFeedback, setOfflineSavedFeedback] = useState(false);

  // Review form
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revMonth, setRevMonth] = useState('November 2026');
  const [revBusy, setRevBusy] = useState(false);
  const [revMsg, setRevMsg] = useState<string | null>(null);

  // Report issue form
  const [showReportForm, setShowReportForm] = useState(false);
  const [repCategory, setRepCategory] = useState<ReportRecord['category']>('road_blockage');
  const [repLocation, setRepLocation] = useState('');
  const [repDesc, setRepDesc] = useState('');
  const [repMsg, setRepMsg] = useState<string | null>(null);

  useEffect(() => {
    setActivePhoto(0);
    if (!dest) return;
    setRepLocation(dest.name);
    if (!isOnline) {
      setWeatherError('Offline mode — live forecast unavailable; review seasonal climate guidance below.');
      return;
    }
    setWeatherLoading(true);
    setWeatherError(null);
    fetch(`/api/v1/weather?lat=${dest.lat}&lng=${dest.lng}&name=${encodeURIComponent(dest.name)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Weather unavailable');
        setWeather(data);
      })
      .catch((err) => {
        setWeatherError(err instanceof Error ? err.message : 'Live weather temporarily unavailable.');
      })
      .finally(() => setWeatherLoading(false));
  }, [dest?.slug, isOnline]);

  const nearbyDestinations = useMemo(
    () => (dest ? destinations.filter((d) => dest.nearbySlugs.includes(d.slug)) : []),
    [dest, destinations]
  );

  const localBusinesses = useMemo(
    () => (dest ? businesses.filter((b) => b.destinationSlug === dest.slug) : []),
    [dest, businesses]
  );

  const destReviews = useMemo(
    () =>
      reviews.filter(
        (r) => r.targetType === 'destination' && r.targetId === slug && r.moderationStatus === 'approved'
      ),
    [reviews, slug]
  );

  const destReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.targetSlug === slug &&
          (r.status === 'verified' || (user && r.reporterId === user.uid))
      ),
    [reports, slug, user]
  );

  if (!dest) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <h2 className="text-xl font-semibold text-slate-900">Destination not found</h2>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
        >
          Back to Explore
        </button>
      </div>
    );
  }

  const isSaved = savedSlugs.includes(dest.slug);
  const isCachedOffline = offlineDestinations.some((o) => o.slug === dest.slug);

  const mapMarkers: MapMarkerItem[] = [
    {
      id: dest.slug,
      title: dest.name,
      subtitle: `${dest.elevationM.toLocaleString()}m · ${dest.region}`,
      lat: dest.lat,
      lng: dest.lng,
      kind: 'destination',
    },
    ...localBusinesses.map((b) => ({
      id: b.id,
      title: b.name,
      subtitle: `${b.category} · ${b.isVerified ? 'Verified' : 'Unverified'}`,
      lat: b.lat,
      lng: b.lng,
      kind: 'business' as const,
    })),
  ];

  const handleSaveOffline = async () => {
    await saveDestinationOffline(dest);
    setOfflineSavedFeedback(true);
    setTimeout(() => setOfflineSavedFeedback(false), 3000);
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (revTitle.trim().length < 2 || revBody.trim().length < 5) {
      setRevMsg('Please enter a short headline and at least a sentence describing your visit.');
      return;
    }
    setRevBusy(true);
    setRevMsg(null);
    try {
      await submitReview({
        targetType: 'destination',
        targetId: dest.slug,
        rating: revRating,
        title: revTitle,
        body: revBody,
        visitMonth: revMonth,
      });
      setRevTitle('');
      setRevBody('');
      setRevMsg('Your review has been published.');
    } catch (err) {
      setRevMsg(err instanceof Error ? err.message : 'Unable to post review.');
    } finally {
      setRevBusy(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (repDesc.trim().length < 10) {
      setRepMsg('Please describe the road, price, or safety condition in at least 10 characters.');
      return;
    }
    try {
      await submitReport({
        category: repCategory,
        targetSlug: dest.slug,
        locationName: repLocation || dest.name,
        description: repDesc,
      });
      setRepDesc('');
      setRepMsg(
        isOnline
          ? 'Report submitted for administrator verification. Thank you for keeping Nepal travel notes accurate.'
          : 'Saved offline — your report will sync automatically once internet connectivity returns.'
      );
      setShowReportForm(false);
    } catch (err) {
      setRepMsg(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  return (
    <div className="space-y-10">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to destinations
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => toggleSaveDestination(dest)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isSaved
                ? 'bg-red-700 text-white border-red-700'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
            {isSaved ? 'Saved' : 'Save destination'}
          </button>

          <button
            type="button"
            onClick={handleSaveOffline}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {offlineSavedFeedback ? 'Saved to device' : isCachedOffline ? 'Update offline copy' : 'Save offline'}
          </button>

          <button
            type="button"
            onClick={() => onPlanTrip(dest.slug)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-red-700 text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Add to trip planner
          </button>
        </div>
      </div>

      {/* Hero Split: Gallery + Key Facts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="aspect-[16/10] w-full rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
            <SafeImage
              src={dest.gallery[activePhoto] || dest.imageUrl}
              alt={dest.name}
              className="w-full h-full object-cover"
            />
          </div>
          {dest.gallery.length > 1 && (
            <div className="grid grid-cols-3 gap-3">
              {dest.gallery.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setActivePhoto(idx)}
                  className={`aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all ${
                    activePhoto === idx ? 'border-red-700' : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <SafeImage src={img} alt={`${dest.name} view ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>{dest.region}</span>
              <span aria-hidden="true">·</span>
              <span>{dest.category}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-800 font-mono-num">
                <Star className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                {dest.rating.toFixed(1)}
              </span>
            </div>

            <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              {dest.name}
            </h1>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">{dest.description}</p>

            <dl className="mt-6 grid grid-cols-2 gap-4 pt-5 border-t border-slate-200 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Recommended stay</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">{dest.visitDurationLabel}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Elevation & climate</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">
                  {dest.elevationM.toLocaleString()}m · {dest.climate}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Daily budget band</dt>
                <dd className="mt-0.5 font-semibold text-slate-900 font-mono-num">
                  {formatCurrency(dest.minDailyNpr, 'USD')} – {formatCurrency(dest.maxDailyNpr, 'USD')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Difficulty</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{dest.difficulty}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
            <p>
              <strong className="text-slate-700">Best months:</strong> {dest.bestMonths.join(', ')}
            </p>
            <p>
              Source: {dest.sourceName} · Verified {dest.lastVerifiedAt}
            </p>
          </div>
        </div>
      </section>

      {/* Why Visit & Things to Do */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Why visit {dest.name}</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            {dest.whyVisit.map((point, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>{point}</span>
              </li>
            ))}
          </ul>

          <h3 className="mt-6 pt-5 border-t border-slate-200 text-base font-semibold text-slate-900">
            Permits, accessibility & entry tariffs
          </h3>
          <p className="mt-2 text-sm text-slate-600">{dest.accessibilityNotes}</p>
          <p className="mt-2 text-xs text-slate-600 font-mono-num">{dest.entryFeeNote}</p>
          <ul className="mt-3 space-y-1.5 text-xs text-slate-600 list-disc list-inside">
            {dest.travelRequirements.map((req, idx) => (
              <li key={idx}>{req}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Top things to do</h2>
          <ol className="mt-4 space-y-3 text-sm text-slate-700">
            {dest.thingsToDo.map((act, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="font-mono-num text-xs font-semibold text-red-700 mt-0.5">
                  0{idx + 1}.
                </span>
                <span>{act}</span>
              </li>
            ))}
          </ol>

          <div className="mt-6 pt-5 border-t border-slate-200 space-y-2.5 text-sm">
            <h3 className="text-base font-semibold text-slate-900">How to reach & road conditions</h3>
            <p className="text-slate-600">{dest.howToReach}</p>
            <p className="text-xs text-slate-600">
              <strong className="text-slate-800">Transport notes:</strong> {dest.roadAndTransportNotes}
            </p>
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
              <strong>Safety & practical guidance:</strong> {dest.safetyNotes}
            </p>
          </div>
        </div>
      </section>

      {/* Live Weather Forecast vs Seasonal Climate Guidance */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <CloudSun className="w-4 h-4 text-red-700" />
              <span>Live Meteorological Forecast (Open-Meteo)</span>
              {weather && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Updated {new Date(weather.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              Current weather & 7-day forecast vs. seasonal climate
            </h2>
          </div>
          {weather && (
            <div className="text-right font-mono-num">
              <div className="text-2xl font-semibold text-slate-900">{weather.current.temperatureC}°C</div>
              <div className="text-xs text-slate-500">
                {weather.current.conditionLabel} · Wind {weather.current.windSpeedKmh} km/h
              </div>
            </div>
          )}
        </div>

        {weatherLoading ? (
          <div className="py-8 text-sm text-slate-500">Fetching live forecast from Open-Meteo...</div>
        ) : weatherError ? (
          <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-600">
            {weatherError}
          </div>
        ) : weather ? (
          <div className="mt-5 space-y-4">
            {weather.alerts.length > 0 && (
              <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1">
                {weather.alerts.map((al, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{al}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {weather.daily.map((d) => (
                <div key={d.date} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                  <div className="font-mono-num font-semibold text-slate-800">{d.date.slice(5)}</div>
                  <div className="mt-1 text-slate-600 truncate" title={d.conditionLabel}>
                    {d.conditionLabel}
                  </div>
                  <div className="mt-2 font-mono-num text-slate-900 font-semibold">
                    {d.tempMaxC}° / {d.tempMinC}°C
                  </div>
                  <div className="mt-1 text-slate-500 font-mono-num">
                    Rain {d.precipProbMax}%{d.snowfallCm > 0 ? ` · Snow ${d.snowfallCm}cm` : ''}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-600">{weather.suitabilityNote}</p>
          </div>
        ) : null}

        {/* Long-term Seasonal Guidance (clearly separated from live forecast) */}
        <div className="mt-6 pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Long-term seasonal climate patterns (not a live forecast)
          </h3>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-900">Spring (Mar–May)</div>
              <p className="mt-1 text-slate-600 leading-relaxed">{dest.seasonalGuidance.spring}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-900">Monsoon (Jun–Aug)</div>
              <p className="mt-1 text-slate-600 leading-relaxed">{dest.seasonalGuidance.monsoon}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-900">Autumn (Sep–Nov)</div>
              <p className="mt-1 text-slate-600 leading-relaxed">{dest.seasonalGuidance.autumn}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="font-semibold text-slate-900">Winter (Dec–Feb)</div>
              <p className="mt-1 text-slate-600 leading-relaxed">{dest.seasonalGuidance.winter}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Cost & Time Estimator */}
      <CostEstimatorCard
        destinationSlugs={[dest.slug]}
        defaultDays={dest.recommendedDays}
        destinations={destinations}
      />

      {/* Road & Safety Reports + Submit Report */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Road & local condition reports</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reports always display verification state, reporter type, and expiry date—stale advisories are explicitly flagged.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowReportForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Flag className="w-3.5 h-3.5" />
            Report condition or correction
          </button>
        </div>

        {repMsg && (
          <div className="mt-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
            {repMsg}
          </div>
        )}

        {showReportForm && (
          <form onSubmit={handleReportSubmit} className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Report category</label>
                <select
                  value={repCategory}
                  onChange={(e) => setRepCategory(e.target.value as ReportRecord['category'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="road_blockage">Road blockage / landslide</option>
                  <option value="unsafe_conditions">Unsafe weather or trail conditions</option>
                  <option value="closed_destination">Closed destination / site</option>
                  <option value="incorrect_price">Incorrect permit or price</option>
                  <option value="outdated_info">Outdated travel information</option>
                  <option value="wrong_location">Wrong map location</option>
                  <option value="other">Other issue</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Specific location</label>
                <input
                  type="text"
                  value={repLocation}
                  onChange={(e) => setRepLocation(e.target.value)}
                  placeholder="e.g. Mugling bridge, Ulleri steps"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Details observed</label>
              <textarea
                rows={3}
                value={repDesc}
                onChange={(e) => setRepDesc(e.target.value)}
                placeholder="Share clear factual details, date observed, and practical impact on travelers..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                Submit report
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 space-y-3">
          {destReports.length === 0 ? (
            <p className="text-sm text-slate-500">
              No active verified road closures or hazard advisories logged for {dest.name}. Always verify mountain roads locally before early-morning departures.
            </p>
          ) : (
            destReports.map((rep) => {
              const isStale = rep.expiresAt ? new Date(rep.expiresAt) < new Date() : false;
              return (
                <div key={rep.id} className="p-4 rounded-lg border border-slate-200 bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      <span>{rep.locationName}</span>
                    </div>
                    <div className="text-slate-500 font-mono-num">
                      Status: {rep.status} · Confidence: {rep.confidence.replace('_', ' ')} · Reported {rep.createdAtIso.slice(0, 10)}
                      {rep.expiresAt ? ` · Valid until ${rep.expiresAt}` : ''}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{rep.description}</p>
                  {isStale && (
                    <p className="mt-2 text-xs font-medium text-amber-800">
                      Stale advisory notice: This report passed its verification window and should not be treated as live status.
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Interactive Map + Local Businesses Nearby */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7">
          <h2 className="text-lg font-semibold text-slate-900 mb-3">Location & nearby businesses map</h2>
          <NepalMap
            markers={mapMarkers}
            heightClass="h-[380px]"
            onSelectMarker={(id, kind) => {
              if (kind === 'business') onSelectBusiness(id);
            }}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Nearby stays, dining & guides</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Bookings are completed directly with listed providers—we do not process live reservations.
          </p>
          <div className="mt-4 space-y-4">
            {localBusinesses.length === 0 ? (
              <p className="text-sm text-slate-500">
                No local businesses listed for this destination yet. Local providers can submit listings from the Business Dashboard.
              </p>
            ) : (
              localBusinesses.map((biz) => (
                <div key={biz.id} className="pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      {biz.category} · {biz.isVerified ? 'Verified partner' : 'Unverified listing'}
                    </span>
                    <span className="font-mono-num text-slate-700">
                      {formatCurrency(biz.minPriceNpr, 'USD')}–{formatCurrency(biz.maxPriceNpr, 'USD')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectBusiness(biz.id)}
                    className="mt-1 text-sm font-semibold text-slate-900 hover:text-red-700 text-left"
                  >
                    {biz.name}
                  </button>
                  <p className="mt-1 text-xs text-slate-600 line-clamp-2">{biz.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* FAQs & Similar Destinations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Frequently asked questions</h2>
          <div className="mt-4 divide-y divide-slate-200">
            {dest.faqs.map((faq, idx) => (
              <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                <h3 className="text-sm font-semibold text-slate-900">{faq.question}</h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-900">Nearby & similar destinations</h2>
          <div className="mt-4 space-y-3">
            {nearbyDestinations.map((nd) => (
              <button
                key={nd.slug}
                type="button"
                onClick={() => onSelectDestination(nd.slug)}
                className="w-full text-left flex items-center gap-3.5 p-2.5 rounded-lg border border-slate-200 hover:border-slate-400 transition-colors"
              >
                <div className="w-16 h-12 rounded-md overflow-hidden shrink-0 bg-slate-100">
                  <SafeImage src={nd.imageUrl} alt={nd.name} className="w-full h-full object-cover" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 truncate">{nd.name}</div>
                  <div className="text-xs text-slate-500">
                    {nd.region} · {nd.visitDurationLabel}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Traveler Reviews */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Traveler reviews</h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              {destReviews.length} community review{destReviews.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {/* Write a review */}
        <form onSubmit={handleReviewSubmit} className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-900">Share your experience</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  aria-label={`Rate ${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={`w-4 h-4 ${star <= revRating ? 'text-amber-500' : 'text-slate-300'}`}
                    fill={star <= revRating ? 'currentColor' : 'none'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Review headline"
              className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
            <input
              type="text"
              value={revMonth}
              onChange={(e) => setRevMonth(e.target.value)}
              placeholder="Month visited (e.g. Oct 2026)"
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <textarea
            rows={3}
            value={revBody}
            onChange={(e) => setRevBody(e.target.value)}
            placeholder="Share practical tips on trails, timing, visibility, or logistics..."
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          />

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-600">{revMsg || (!user ? 'Sign in with Google to publish.' : '')}</span>
            <button
              type="submit"
              disabled={revBusy}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {user ? (revBusy ? 'Publishing...' : 'Publish review') : 'Sign in & publish'}
            </button>
          </div>
        </form>

        <div className="mt-6 divide-y divide-slate-200">
          {destReviews.map((rev) => (
            <div key={rev.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-slate-900">{rev.title}</span>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {rev.authorName} · Visited {rev.visitMonth} · Rating {rev.rating}/5
                  </div>
                </div>
                {user && rev.authorId === user.uid && (
                  <button
                    type="button"
                    onClick={() => deleteReview(rev.id)}
                    aria-label="Delete review"
                    className="p-1.5 text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed">{rev.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
