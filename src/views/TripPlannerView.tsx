import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  INTEREST_OPTIONS,
  type BudgetTier,
  type CurrencyCode,
  type ItineraryDay,
  type TripRecord,
} from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { useWallet, type BillingMetaUpdate } from '../context/WalletContext';
import { parseApiResponse } from '../lib/apiClient';
import { CREDIT_COSTS } from '../lib/billingConfig';
import {
  downloadMarkdownFile,
  formatTripToMarkdown,
  printDocumentAsPdf,
} from '../lib/exportUtils';
import { NepalMap, type MapMarkerItem } from '../components/NepalMap';
import { CostEstimatorCard } from '../components/CostEstimatorCard';

interface TripPlannerViewProps {
  preselectedDestinationSlug?: string | null;
  onSelectActiveTripForAssistant?: (trip: TripRecord | null) => void;
}

function defaultDateRange(daysCount: number) {
  const start = new Date();
  start.setDate(start.getDate() + 14);
  const end = new Date(start.getTime() + Math.max(1, daysCount - 1) * 86400000);
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  };
}

export const TripPlannerView: React.FC<TripPlannerViewProps> = ({
  preselectedDestinationSlug,
  onSelectActiveTripForAssistant,
}) => {
  const {
    user,
    profile,
    destinations,
    trips,
    isOnline,
    signInWithGoogle,
    saveTrip,
    deleteTrip,
    saveTripOffline,
  } = useApp();
  const {
    canUsePro,
    requireProOrOpenModal,
    getAuthHeaders,
    handleAiBillingError,
    syncBillingMeta,
  } = useWallet();

  const [priorityRouting, setPriorityRouting] = useState(false);

  const initialDates = defaultDateRange(profile?.tripDurationDays || 5);

  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [title, setTitle] = useState('Autumn Himalayas & Lake Escape');
  const [startLocation, setStartLocation] = useState('Kathmandu');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(
    preselectedDestinationSlug ? [preselectedDestinationSlug] : ['kathmandu-bhaktapur-valley', 'pokhara-phewa-lake']
  );
  const [startDate, setStartDate] = useState(initialDates.startDate);
  const [endDate, setEndDate] = useState(initialDates.endDate);
  const [travelers, setTravelers] = useState(profile?.travelersCount || 2);
  const [budgetTier, setBudgetTier] = useState<BudgetTier>((profile?.budgetTier as BudgetTier) || 'mid-range');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [interests, setInterests] = useState<string[]>(profile?.interests?.length ? profile.interests : ['mountains', 'culture', 'lakes']);
  const [travelStyle, setTravelStyle] = useState<string>(profile?.travelPace || 'balanced');
  const [transportPref, setTransportPref] = useState(profile?.transportPref || 'Private Car & Domestic Flight');
  const [accommodationPref, setAccommodationPref] = useState(profile?.accommodationType || 'Boutique Hotel & Teahouse');
  const [specialRequirements, setSpecialRequirements] = useState(profile?.accessibilityNotes || '');
  const [days, setDays] = useState<ItineraryDay[]>([]);

  // Staged AI proposal requiring user approval before replacing current itinerary
  const [pendingProposal, setPendingProposal] = useState<{
    summary: string;
    uncertaintyWarnings: string[];
    days: ItineraryDay[];
    isSingleDay?: number;
  } | null>(null);

  const [aiGenerating, setAiGenerating] = useState(false);
  const [regeneratingDay, setRegeneratingDay] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Manual activity modal state
  const [addingActivityDay, setAddingActivityDay] = useState<number | null>(null);
  const [newActTime, setNewActTime] = useState<'Morning' | 'Afternoon' | 'Evening'>('Afternoon');
  const [newActTitle, setNewActTitle] = useState('');
  const [newActLocation, setNewActLocation] = useState('');
  const [newActCost, setNewActCost] = useState(1500);
  const [newActNotes, setNewActNotes] = useState('');

  useEffect(() => {
    if (preselectedDestinationSlug && !selectedSlugs.includes(preselectedDestinationSlug)) {
      setSelectedSlugs((prev) => [...prev, preselectedDestinationSlug]);
      const d = destinations.find((x) => x.slug === preselectedDestinationSlug);
      if (d) setTitle(`Nepal Journey: ${d.name}`);
    }
  }, [preselectedDestinationSlug, destinations]);

  const loadTripIntoEditor = (t: TripRecord) => {
    setActiveTripId(t.id);
    setTitle(t.title);
    setStartLocation(t.startLocation);
    setSelectedSlugs(t.destinationSlugs);
    setStartDate(t.startDate);
    setEndDate(t.endDate);
    setTravelers(t.travelers);
    setBudgetTier(t.budgetTier);
    setCurrency(t.currency);
    setInterests(t.interests);
    setTravelStyle(t.travelStyle);
    setTransportPref(t.transportPref);
    setAccommodationPref(t.accommodationPref);
    setSpecialRequirements(t.specialRequirements);
    setDays(t.days);
    setPendingProposal(null);
    setStatusMessage(`Loaded "${t.title}"`);
    onSelectActiveTripForAssistant?.(t);
  };

  const resetForNewTrip = () => {
    const dates = defaultDateRange(5);
    setActiveTripId(null);
    setTitle('Custom Nepal Itinerary');
    setStartLocation('Kathmandu');
    setSelectedSlugs(['pokhara-phewa-lake']);
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    setDays([]);
    setPendingProposal(null);
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const toggleDestSlug = (slug: string) => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const tripDaysCount = useMemo(() => {
    const s = new Date(startDate);
    const e = new Date(endDate);
    const diff = Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
    return Number.isFinite(diff) && diff >= 1 ? Math.min(14, diff) : 1;
  }, [startDate, endDate]);

  const estimatedTotalNpr = useMemo(
    () => days.reduce((acc, d) => acc + (d.estimatedDayCostNpr || 0), 0),
    [days]
  );

  // Route markers & polyline for Leaflet map
  const routeVisual = useMemo(() => {
    const slugOrder = days.length > 0 ? days.map((d) => d.destinationSlug) : selectedSlugs;
    const uniqueOrdered: string[] = [];
    slugOrder.forEach((slug) => {
      if (uniqueOrdered[uniqueOrdered.length - 1] !== slug) uniqueOrdered.push(slug);
    });
    const markers: MapMarkerItem[] = [];
    const points: Array<[number, number]> = [];
    uniqueOrdered.forEach((slug, idx) => {
      const dest = destinations.find((d) => d.slug === slug);
      if (dest) {
        points.push([dest.lat, dest.lng]);
        markers.push({
          id: `${dest.slug}-${idx}`,
          title: `Stop ${idx + 1}: ${dest.name}`,
          subtitle: `${dest.region} · ${dest.elevationM}m`,
          lat: dest.lat,
          lng: dest.lng,
          kind: 'trip-stop',
          orderNumber: idx + 1,
        });
      }
    });
    return { markers, points };
  }, [days, selectedSlugs, destinations]);

  const handleGenerateItinerary = async (regenerateDayNumber?: number) => {
    if (!isOnline) {
      setErrorMessage('AI itinerary generation requires an internet connection. You can still edit existing days manually offline.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setErrorMessage('End date must be on or after the start date.');
      return;
    }
    if (selectedSlugs.length === 0) {
      setErrorMessage('Select at least one Nepal destination first.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    if (regenerateDayNumber) {
      setRegeneratingDay(regenerateDayNumber);
    } else {
      setAiGenerating(true);
    }

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/v1/ai/itinerary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          title,
          startLocation,
          destinationSlugs: selectedSlugs,
          startDate,
          endDate,
          travelers,
          budgetTier,
          interests,
          travelStyle,
          transportPref,
          accommodationPref,
          specialRequirements,
          regenerateDayNumber,
          existingDays: regenerateDayNumber ? days : undefined,
          priority: priorityRouting && canUsePro,
        }),
      });
      if (res.status === 402) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          required?: number;
          available?: number;
          guestRemaining?: number;
          feature?: string;
        };
        handleAiBillingError(res.status, errPayload);
        setErrorMessage(errPayload.error || 'More AI credits are required for this action.');
        return;
      }
      const data = await parseApiResponse<{
        summary?: string;
        uncertaintyWarnings?: string[];
        days?: ItineraryDay[];
        _billing?: BillingMetaUpdate;
      }>(res);
      syncBillingMeta(data._billing);

      // Stage proposal so user explicitly approves before replacing saved itinerary
      setPendingProposal({
        summary: data.summary || 'AI generated itinerary draft ready for your review.',
        uncertaintyWarnings: Array.isArray(data.uncertaintyWarnings) ? data.uncertaintyWarnings : [],
        days: data.days || [],
        isSingleDay: regenerateDayNumber,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate itinerary right now.');
    } finally {
      setAiGenerating(false);
      setRegeneratingDay(null);
    }
  };

  const approveProposal = () => {
    if (!pendingProposal) return;
    if (pendingProposal.isSingleDay && pendingProposal.days[0]) {
      setDays((prev) =>
        prev.map((d) =>
          d.dayNumber === pendingProposal.isSingleDay ? pendingProposal.days[0] : d
        )
      );
      setStatusMessage(`Approved regenerated Day ${pendingProposal.isSingleDay}. Click "Save trip" to persist.`);
    } else {
      setDays(pendingProposal.days);
      setStatusMessage('Approved AI itinerary draft. Review or adjust any activities, then click "Save trip".');
    }
    setPendingProposal(null);
  };

  const moveDay = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= days.length) return;
    const copy = [...days];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    // Re-index day numbers and keep dates aligned to trip start
    const startMs = new Date(startDate).getTime();
    setDays(
      copy.map((d, idx) => ({
        ...d,
        dayNumber: idx + 1,
        date: new Date(startMs + idx * 86400000).toISOString().slice(0, 10),
      }))
    );
  };

  const removeActivity = (dayIndex: number, actIndex: number) => {
    setDays((prev) =>
      prev.map((d, idx) => {
        if (idx !== dayIndex) return d;
        const nextActs = d.activities.filter((_, i) => i !== actIndex);
        return { ...d, activities: nextActs };
      })
    );
  };

  const handleAddActivity = (dayIndex: number) => {
    if (!newActTitle.trim()) return;
    setDays((prev) =>
      prev.map((d, idx) => {
        if (idx !== dayIndex) return d;
        return {
          ...d,
          estimatedDayCostNpr: d.estimatedDayCostNpr + Math.max(0, newActCost),
          activities: [
            ...d.activities,
            {
              timeOfDay: newActTime,
              title: newActTitle.trim(),
              location: newActLocation.trim() || d.accommodationArea,
              durationHours: 2,
              estimatedCostNpr: Math.max(0, newActCost),
              notes: newActNotes.trim(),
            },
          ],
        };
      })
    );
    setNewActTitle('');
    setNewActLocation('');
    setNewActNotes('');
    setAddingActivityDay(null);
  };

  const handleSaveTrip = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const regionName = destinations.find((d) => d.slug === selectedSlugs[0])?.region || 'Nepal';
      const savedId = await saveTrip({
        id: activeTripId || undefined,
        title,
        startLocation,
        region: regionName,
        destinationSlugs: selectedSlugs,
        startDate,
        endDate,
        travelers,
        budgetTier,
        currency,
        estimatedTotalNpr,
        interests,
        travelStyle,
        transportPref,
        accommodationPref,
        specialRequirements,
        days,
        status: days.length > 0 ? 'planned' : 'draft',
      });
      setActiveTripId(savedId);
      setStatusMessage('Trip saved to your account.');
      onSelectActiveTripForAssistant?.({
        id: savedId,
        ownerId: user.uid,
        title,
        startLocation,
        region: regionName,
        destinationSlugs: selectedSlugs,
        startDate,
        endDate,
        travelers,
        budgetTier,
        currency,
        estimatedTotalNpr,
        interests,
        travelStyle,
        transportPref,
        accommodationPref,
        specialRequirements,
        days,
        status: 'planned',
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save trip.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCurrentTripOffline = async () => {
    const tripObj: TripRecord = {
      id: activeTripId || `local-${Date.now()}`,
      ownerId: user?.uid || 'guest',
      title,
      startLocation,
      region: destinations.find((d) => d.slug === selectedSlugs[0])?.region || 'Nepal',
      destinationSlugs: selectedSlugs,
      startDate,
      endDate,
      travelers,
      budgetTier,
      currency,
      estimatedTotalNpr,
      interests,
      travelStyle,
      transportPref,
      accommodationPref,
      specialRequirements,
      days,
      status: 'planned',
    };
    await saveTripOffline(tripObj);
    setStatusMessage('Itinerary cached on this device for offline trail access.');
  };

  return (
    <div className="space-y-10">
      {/* Header & Saved Trips Switcher */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Trip planner & AI itinerary studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure dates, destinations, and pace. Generate AI drafts, approve changes explicitly, reorder days, and save offline.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={resetForNewTrip}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            New trip
          </button>
          <button
            type="button"
            onClick={handleSaveCurrentTripOffline}
            disabled={days.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Save offline
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={days.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={handleSaveTrip}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            {user ? (saving ? 'Saving...' : 'Save trip') : 'Sign in to save'}
          </button>
        </div>
      </section>

      {/* Saved Trips List */}
      {trips.length > 0 && (
        <section className="no-print bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Your saved Nepal trips ({trips.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {trips.map((t) => (
              <div
                key={t.id}
                className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                  activeTripId === t.id ? 'border-red-700 bg-red-50/40' : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => loadTripIntoEditor(t)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="text-sm font-semibold text-slate-900 truncate">{t.title}</div>
                  <div className="text-xs text-slate-500 font-mono-num mt-0.5">
                    {t.startDate} → {t.endDate} · {t.days.length}d · {t.travelers} pax
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteTrip(t.id);
                    if (activeTripId === t.id) resetForNewTrip();
                  }}
                  aria-label={`Delete ${t.title}`}
                  className="p-1.5 text-slate-400 hover:text-red-700"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {statusMessage && (
        <div className="no-print p-3.5 rounded-lg bg-teal-50 border border-teal-200 text-sm text-teal-900">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="no-print p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900">
          {errorMessage}
        </div>
      )}

      {/* Trip Configuration Form */}
      <section className="no-print bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trip name</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Starting location</label>
            <input
              type="text"
              value={startLocation}
              onChange={(e) => setStartLocation(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Display currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="USD">USD ($)</option>
              <option value="NPR">NPR (Rs)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="INR">INR (₹)</option>
              <option value="AUD">AUD (A$)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Start date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">End date ({tripDaysCount} days)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Travelers</label>
            <input
              type="number"
              min={1}
              max={20}
              value={travelers}
              onChange={(e) => setTravelers(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Budget tier</label>
            <select
              value={budgetTier}
              onChange={(e) => setBudgetTier(e.target.value as BudgetTier)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="budget">Budget</option>
              <option value="mid-range">Mid-range</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Travel style</label>
            <select
              value={travelStyle}
              onChange={(e) => setTravelStyle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="relaxed">Relaxed & unhurried</option>
              <option value="balanced">Balanced discovery</option>
              <option value="fast">Active & adventure-packed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Transport</label>
            <input
              type="text"
              value={transportPref}
              onChange={(e) => setTransportPref(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Accommodation</label>
            <input
              type="text"
              value={accommodationPref}
              onChange={(e) => setAccommodationPref(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Special requirements</label>
            <input
              type="text"
              value={specialRequirements}
              onChange={(e) => setSpecialRequirements(e.target.value)}
              placeholder="e.g. Vegetarian, low altitude"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            />
          </div>
        </div>

        {/* Destinations selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Destinations to include ({selectedSlugs.length} selected)
          </label>
          <div className="flex flex-wrap gap-2">
            {destinations.map((d) => {
              const active = selectedSlugs.includes(d.slug);
              return (
                <button
                  key={d.slug}
                  type="button"
                  onClick={() => toggleDestSlug(d.slug)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {d.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interests selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">Focus interests</label>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.slice(0, 12).map((opt) => {
              const active = interests.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setInterests((prev) =>
                      prev.includes(opt.id) ? prev.filter((x) => x !== opt.id) : [...prev, opt.id]
                    )
                  }
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    active
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-500">
              AI drafts are validated for date range, non-negative costs, and realistic Nepal transit times—and always await your approval before saving.
            </p>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={priorityRouting && canUsePro}
                onChange={(e) => {
                  if (!requireProOrOpenModal('priority_routing')) return;
                  setPriorityRouting(e.target.checked);
                }}
                className="rounded border-slate-300 text-red-700 focus:ring-red-700"
              />
              <span>Priority AI model routing (deeper reasoning)</span>
              {!canUsePro && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                  PRO
                </span>
              )}
            </label>
          </div>
          <button
            type="button"
            onClick={() => handleGenerateItinerary()}
            disabled={aiGenerating}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {aiGenerating
              ? 'Generating itinerary...'
              : `Generate ${tripDaysCount}-day AI itinerary (${CREDIT_COSTS.ADVANCED_FULL_ITINERARY} cr)`}
          </button>
        </div>
      </section>

      {/* Pending AI Proposal Approval Gate */}
      {pendingProposal && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-amber-900">
                Approval required before applying changes
              </p>
              <h2 className="mt-1 text-lg font-semibold text-slate-900">
                {pendingProposal.isSingleDay
                  ? `Proposed replacement for Day ${pendingProposal.isSingleDay}`
                  : `Proposed ${pendingProposal.days.length}-day itinerary draft`}
              </h2>
              <p className="mt-1 text-sm text-slate-700">{pendingProposal.summary}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingProposal(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <X className="w-3.5 h-3.5" />
                Discard draft
              </button>
              <button
                type="button"
                onClick={approveProposal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                <Check className="w-3.5 h-3.5" />
                Approve & apply
              </button>
            </div>
          </div>

          {pendingProposal.uncertaintyWarnings.length > 0 && (
            <ul className="text-xs text-amber-900 list-disc list-inside space-y-1">
              {pendingProposal.uncertaintyWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingProposal.days.map((d) => (
              <div key={d.dayNumber} className="bg-white border border-amber-200 rounded-lg p-4 text-xs">
                <div className="font-mono-num text-slate-500">
                  Day {d.dayNumber} · {d.date} · {formatCurrency(d.estimatedDayCostNpr, currency)}
                </div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{d.title}</div>
                <ul className="mt-2 space-y-1 text-slate-700">
                  {d.activities.map((a, i) => (
                    <li key={i}>
                      <strong>{a.timeOfDay}:</strong> {a.title} ({a.location})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Day-by-Day Itinerary */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              {title} — Day-by-day schedule
            </h2>
            <p className="text-xs text-slate-500 font-mono-num mt-0.5">
              {startDate} to {endDate} · {travelers} traveler{travelers > 1 ? 's' : ''} · Day-plan estimate:{' '}
              {formatCurrency(estimatedTotalNpr, currency)}
            </p>
          </div>
          {days.length > 0 && (
            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!requireProOrOpenModal('export_pdf_md')) return;
                  const md = formatTripToMarkdown({
                    id: activeTripId || 'draft',
                    ownerId: user?.uid || 'guest',
                    title,
                    startLocation,
                    region: 'Nepal',
                    destinationSlugs: selectedSlugs,
                    startDate,
                    endDate,
                    travelers,
                    budgetTier,
                    currency,
                    estimatedTotalNpr,
                    interests,
                    travelStyle,
                    transportPref,
                    accommodationPref,
                    specialRequirements,
                    days,
                    status: 'planned',
                  });
                  downloadMarkdownFile(title, md);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .md</span>
                {!canUsePro && (
                  <span className="text-[9px] font-bold uppercase px-1 py-0.25 rounded bg-red-50 text-red-700 border border-red-200">
                    PRO
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!requireProOrOpenModal('export_pdf_md')) return;
                  const md = formatTripToMarkdown({
                    id: activeTripId || 'draft',
                    ownerId: user?.uid || 'guest',
                    title,
                    startLocation,
                    region: 'Nepal',
                    destinationSlugs: selectedSlugs,
                    startDate,
                    endDate,
                    travelers,
                    budgetTier,
                    currency,
                    estimatedTotalNpr,
                    interests,
                    travelStyle,
                    transportPref,
                    accommodationPref,
                    specialRequirements,
                    days,
                    status: 'planned',
                  });
                  printDocumentAsPdf(title, md);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Export PDF</span>
                {!canUsePro && (
                  <span className="text-[9px] font-bold uppercase px-1 py-0.25 rounded bg-red-50 text-red-700 border border-red-200">
                    PRO
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {days.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h3 className="text-base font-semibold text-slate-900">No itinerary days yet</h3>
            <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
              Click "Generate {tripDaysCount}-day AI itinerary" above to create a structured Nepal schedule you can review, approve, and customize.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {days.map((day, idx) => (
              <article key={`${day.dayNumber}-${idx}`} className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs text-slate-500 font-mono-num">
                      Day {day.dayNumber} · {day.date} · Transit: {day.estimatedTravelTime} · Est.{' '}
                      {formatCurrency(day.estimatedDayCostNpr, currency)}
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-slate-900">{day.title}</h3>
                    <div className="mt-1 text-xs text-slate-600">
                      Stay area: {day.accommodationArea} · Transport: {day.transportSuggestion}
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDay(idx, -1)}
                      aria-label="Move day earlier"
                      className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === days.length - 1}
                      onClick={() => moveDay(idx, 1)}
                      aria-label="Move day later"
                      className="p-1.5 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={regeneratingDay === day.dayNumber}
                      onClick={() => handleGenerateItinerary(day.dayNumber)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${regeneratingDay === day.dayNumber ? 'animate-spin' : ''}`} />
                      Regenerate ({CREDIT_COSTS.STANDARD_REGENERATE_DAY} cr)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingActivityDay(addingActivityDay === idx ? null : idx)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add activity
                    </button>
                  </div>
                </div>

                {/* Activities */}
                <div className="mt-4 divide-y divide-slate-100">
                  {day.activities.map((act, aIdx) => (
                    <div key={aIdx} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs font-mono-num text-slate-500">
                          {act.timeOfDay} · {act.durationHours}h · {act.location} · Est.{' '}
                          {formatCurrency(act.estimatedCostNpr, currency)}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900">{act.title}</div>
                        {act.notes && <p className="mt-0.5 text-xs text-slate-600">{act.notes}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeActivity(idx, aIdx)}
                        aria-label="Remove activity"
                        className="no-print p-1 text-slate-400 hover:text-red-700 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Inline Add Activity Form */}
                {addingActivityDay === idx && (
                  <div className="no-print mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <select
                        value={newActTime}
                        onChange={(e) => setNewActTime(e.target.value as typeof newActTime)}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="Morning">Morning</option>
                        <option value="Afternoon">Afternoon</option>
                        <option value="Evening">Evening</option>
                      </select>
                      <input
                        type="text"
                        value={newActTitle}
                        onChange={(e) => setNewActTitle(e.target.value)}
                        placeholder="Activity title"
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                      <input
                        type="number"
                        min={0}
                        value={newActCost}
                        onChange={(e) => setNewActCost(Number(e.target.value) || 0)}
                        placeholder="Est. NPR"
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-mono-num"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={newActLocation}
                        onChange={(e) => setNewActLocation(e.target.value)}
                        placeholder="Location"
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                      <input
                        type="text"
                        value={newActNotes}
                        onChange={(e) => setNewActNotes(e.target.value)}
                        placeholder="Optional practical note"
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingActivityDay(null)}
                        className="px-3 py-1.5 text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddActivity(idx)}
                        className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md"
                      >
                        Add to Day {day.dayNumber}
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                  {day.practicalNotes && <p><strong className="text-slate-700">Practical note:</strong> {day.practicalNotes}</p>}
                  <p className="text-amber-800">Uncertainty notice: {day.uncertaintyNote}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Route Map + Cost Breakdown */}
      {selectedSlugs.length > 0 && (
        <section className="space-y-8">
          <div className="no-print">
            <h2 className="text-lg font-semibold text-slate-900 mb-3">Trip route map</h2>
            <NepalMap
              markers={routeVisual.markers}
              routePoints={routeVisual.points}
              heightClass="h-[380px]"
            />
          </div>

          <CostEstimatorCard
            destinationSlugs={selectedSlugs}
            defaultDays={tripDaysCount}
            defaultTravelers={travelers}
            startLocation={startLocation}
            destinations={destinations}
          />
        </section>
      )}
    </div>
  );
};
