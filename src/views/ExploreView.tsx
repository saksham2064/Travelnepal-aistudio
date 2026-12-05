import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Map as MapIcon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  INTEREST_OPTIONS,
  searchAndRankDestinations,
  type BudgetTier,
  type DestinationRecord,
} from '../data/nepalData';
import { useApp } from '../context/AppContext';
import { useWallet, type BillingMetaUpdate } from '../context/WalletContext';
import { parseApiResponse } from '../lib/apiClient';
import { CREDIT_COSTS } from '../lib/billingConfig';
import { SafeImage } from '../components/SafeImage';
import { NepalMap, type MapMarkerItem } from '../components/NepalMap';

interface ExploreViewProps {
  initialQuery?: string;
  onSelectDestination: (slug: string) => void;
  onStartTripWithDestination: (slug: string) => void;
}

interface AiRecResult {
  strictMatched: boolean;
  summary: string;
  recommendations: Array<{
    destination: DestinationRecord;
    whyItFits: string;
    practicalTip: string;
    uncertaintyNote: string;
  }>;
}

const ONE_WORD_SUGGESTIONS = [
  'Mountain',
  'Cold',
  'Snow',
  'Lake',
  'Nature',
  'Waterfall',
  'Trekking',
  'Peaceful',
  'Adventure',
  'Culture',
  'Cheap',
  'Family',
];

export const ExploreView: React.FC<ExploreViewProps> = ({
  initialQuery = '',
  onSelectDestination,
  onStartTripWithDestination,
}) => {
  const { destinations, profile, savedSlugs, toggleSaveDestination, isOnline } = useApp();
  const { getAuthHeaders, handleAiBillingError, syncBillingMeta, canUsePro } = useWallet();

  const [queryText, setQueryText] = useState(initialQuery);
  const [region, setRegion] = useState('all');
  const [category, setCategory] = useState('all');
  const [budgetTier, setBudgetTier] = useState('all');
  const [climate, setClimate] = useState('all');
  const [season, setSeason] = useState('all');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'relevance' | 'rating' | 'popularity' | 'cost_asc' | 'cost_desc'>('relevance');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 6;

  // Natural-language AI recommendation explainer
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiDays, setAiDays] = useState(profile?.tripDurationDays || 5);
  const [aiBudget, setAiBudget] = useState(profile?.budgetTier || 'budget');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiRecResult | null>(null);

  const regions = useMemo(() => Array.from(new Set(destinations.map((d) => d.region))), [destinations]);
  const categories = useMemo(() => Array.from(new Set(destinations.map((d) => d.category))), [destinations]);
  const climates = useMemo(() => Array.from(new Set(destinations.map((d) => d.climate))), [destinations]);

  const ranked = useMemo(
    () =>
      searchAndRankDestinations(destinations, {
        query: queryText,
        region,
        category,
        budgetTier,
        climate,
        season,
        interests: selectedInterests,
        sortBy,
        userInterests: profile?.interests,
      }),
    [destinations, queryText, region, category, budgetTier, climate, season, selectedInterests, sortBy, profile?.interests]
  );

  const totalPages = Math.max(1, Math.ceil(ranked.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = ranked.slice((safePage - 1) * pageSize, safePage * pageSize);

  const mapMarkers: MapMarkerItem[] = useMemo(
    () =>
      ranked.map((d) => ({
        id: d.slug,
        title: d.name,
        subtitle: `${d.region} · ${d.visitDurationLabel} · ${formatCurrency(d.minDailyNpr, 'USD')}+/day`,
        lat: d.lat,
        lng: d.lng,
        kind: 'destination',
      })),
    [ranked]
  );

  const toggleInterest = (id: string) => {
    setPage(1);
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetFilters = () => {
    setQueryText('');
    setRegion('all');
    setCategory('all');
    setBudgetTier('all');
    setClimate('all');
    setSeason('all');
    setSelectedInterests([]);
    setSortBy('relevance');
    setPage(1);
  };

  const runAiRecommendation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setAiError('AI recommendation explanations require an internet connection. Structured offline filtering still works below.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/v1/ai/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          queryText: aiPrompt || queryText || 'Best Nepal destinations matching my preferences',
          days: aiDays,
          budgetTier: aiBudget || undefined,
          season: season !== 'all' ? season : undefined,
          interests: selectedInterests.length > 0 ? selectedInterests : profile?.interests || [],
          priority: canUsePro,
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
        setAiError(errPayload.error || 'More AI credits required for this recommendation.');
        return;
      }
      const data = await parseApiResponse<AiRecResult & { _billing?: BillingMetaUpdate }>(res);
      syncBillingMeta(data._billing);
      setAiResult(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to reach AI advisor right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const hasActiveFilters =
    Boolean(queryText) ||
    region !== 'all' ||
    category !== 'all' ||
    budgetTier !== 'all' ||
    climate !== 'all' ||
    season !== 'all' ||
    selectedInterests.length > 0;

  return (
    <div className="space-y-10">
      {/* Search & Controls Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Explore Nepal destinations
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Instant tag and climate search — try one word like "Snow", "Lake", "Peaceful", or "Cheap".
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List view
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Map view
            </button>
          </div>
        </div>

        {/* Search bar + Filter toggle */}
        <div className="mt-5 flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => {
                setQueryText(e.target.value);
                setPage(1);
              }}
              placeholder="Search by place, region, climate, or mood (e.g. Mountain, Cold, Lake, Cheap, Family)..."
              className="w-full pl-10 pr-9 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => {
                  setQueryText('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                showFilters
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>

            <select
              aria-label="Sort destinations"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="rating">Sort: Highest rated</option>
              <option value="popularity">Sort: Popularity</option>
              <option value="cost_asc">Sort: Cost low to high</option>
              <option value="cost_desc">Sort: Cost high to low</option>
            </select>
          </div>
        </div>

        {/* One-word quick search suggestions */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs">
          <span className="text-slate-500 font-medium">Quick searches:</span>
          {ONE_WORD_SUGGESTIONS.map((word) => {
            const active = queryText.toLowerCase() === word.toLowerCase();
            return (
              <button
                key={word}
                type="button"
                onClick={() => {
                  setQueryText(active ? '' : word);
                  setPage(1);
                }}
                className={`transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-red-700 font-semibold underline underline-offset-4'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {word}
              </button>
            );
          })}
        </div>

        {/* Collapsible structured multi-filters */}
        {showFilters && (
          <div className="mt-5 pt-5 border-t border-slate-200 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Region</label>
                <select
                  value={region}
                  onChange={(e) => {
                    setRegion(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All regions</option>
                  {regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Budget tier</label>
                <select
                  value={budgetTier}
                  onChange={(e) => {
                    setBudgetTier(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">Any budget</option>
                  <option value="budget">Budget</option>
                  <option value="mid-range">Mid-range</option>
                  <option value="luxury">Luxury</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Climate</label>
                <select
                  value={climate}
                  onChange={(e) => {
                    setClimate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All climates</option>
                  {climates.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Best season</label>
                <select
                  value={season}
                  onChange={(e) => {
                    setSeason(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All seasons</option>
                  <option value="spring">Spring (Mar–May)</option>
                  <option value="monsoon">Monsoon (Jun–Aug)</option>
                  <option value="autumn">Autumn (Sep–Nov)</option>
                  <option value="winter">Winter (Dec–Feb)</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Filter by interest tags</span>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((opt) => {
                  const active = selectedInterests.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleInterest(opt.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-red-700 hover:underline"
                >
                  Reset all filters
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* AI Personalized Recommendation Explainer (DB Filter First, AI Explains Why) */}
      <section className="bg-slate-900 text-white rounded-xl p-6 md:p-8">
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Sparkles className="w-4 h-4 text-red-400" />
            <span>Grounded AI Recommendation Engine</span>
            <span aria-hidden="true">·</span>
            <span>Database-filtered first, explained in plain language</span>
          </div>
          <h2 className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight">
            Describe your trip and ask why each destination fits
          </h2>
          <p className="mt-1 text-sm text-slate-300">
            Example: "I have five days, a limited budget, and I love mountains and cold weather."
          </p>
        </div>

        <form onSubmit={runAiRecommendation} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="Describe your ideal Nepal trip, dates, or mood..."
            className="md:col-span-6 px-4 py-2.5 text-sm rounded-lg bg-slate-800 border border-slate-700 text-white placeholder:text-slate-400"
          />
          <div className="md:col-span-2">
            <input
              type="number"
              min={1}
              max={30}
              value={aiDays}
              onChange={(e) => setAiDays(Number(e.target.value) || 5)}
              aria-label="Available days"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-800 border border-slate-700 text-white font-mono-num"
              title="Available days"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={aiBudget}
              onChange={(e) => setAiBudget(e.target.value as BudgetTier)}
              aria-label="Budget level"
              className="w-full px-3 py-2.5 text-sm rounded-lg bg-slate-800 border border-slate-700 text-white"
            >
              <option value="budget">Budget</option>
              <option value="mid-range">Mid-range</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={aiLoading}
            className="md:col-span-2 px-4 py-2.5 text-sm font-medium bg-red-700 hover:bg-red-600 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {aiLoading ? 'Matching...' : `Explain (${CREDIT_COSTS.STANDARD_RECOMMENDATION} cr)`}
          </button>
        </form>

        {aiError && (
          <p className="mt-4 text-xs text-amber-300">{aiError}</p>
        )}

        {aiResult && (
          <div className="mt-6 pt-6 border-t border-slate-800 space-y-5">
            <p className="text-sm text-slate-200 leading-relaxed">{aiResult.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {aiResult.recommendations.map((rec) => (
                <div
                  key={rec.destination.slug}
                  className="bg-slate-800/80 border border-slate-700 rounded-lg p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>{rec.destination.region}</span>
                      <span className="font-mono-num">
                        {rec.destination.visitDurationLabel} · {formatCurrency(rec.destination.minDailyNpr, 'USD')}+/day
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-white">{rec.destination.name}</h3>
                    <p className="mt-2 text-sm text-slate-200 leading-relaxed">{rec.whyItFits}</p>
                    <p className="mt-2 text-xs text-slate-400">
                      <strong className="text-slate-300">Tip:</strong> {rec.practicalTip}
                    </p>
                    <p className="mt-1.5 text-xs text-amber-300/90">
                      Note: {rec.uncertaintyNote}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 pt-2 border-t border-slate-700/80">
                    <button
                      type="button"
                      onClick={() => onSelectDestination(rec.destination.slug)}
                      className="text-xs font-medium text-white hover:text-red-300 transition-colors"
                    >
                      View full guide &rarr;
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartTripWithDestination(rec.destination.slug)}
                      className="text-xs font-medium text-slate-300 hover:text-white transition-colors"
                    >
                      Plan trip here
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Results Count + Map or Grid */}
      <section>
        <div className="flex items-center justify-between mb-5">
          <p className="text-sm text-slate-600">
            Showing <strong className="text-slate-900 font-mono-num">{ranked.length}</strong> destination
            {ranked.length === 1 ? '' : 's'}
            {profile?.interests && profile.interests.length > 0 && !queryText ? ' ranked for your interests' : ''}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-slate-600 hover:text-red-700"
            >
              Clear filters
            </button>
          )}
        </div>

        {ranked.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Compass className="w-8 h-8 text-slate-400 mx-auto" />
            <h3 className="mt-3 text-lg font-semibold text-slate-900">No destinations match all active filters</h3>
            <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
              Try broadening your season, budget, or climate filter, or search with a single word like "Mountain", "Lake", or "Culture".
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Show all destinations
            </button>
          </div>
        ) : viewMode === 'map' ? (
          <NepalMap
            markers={mapMarkers}
            heightClass="h-[540px]"
            allowUserLocation
            onSelectMarker={(slug) => onSelectDestination(slug)}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {paginated.map((dest) => {
                const isSaved = savedSlugs.includes(dest.slug);
                return (
                  <article
                    key={dest.slug}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
                      <button
                        type="button"
                        onClick={() => onSelectDestination(dest.slug)}
                        className="block w-full h-full text-left"
                      >
                        <SafeImage
                          src={dest.imageUrl}
                          alt={`${dest.name} in ${dest.region}, Nepal`}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSaveDestination(dest)}
                        aria-label={isSaved ? `Remove ${dest.name} from saved` : `Save ${dest.name}`}
                        className={`absolute top-3 right-3 p-2 rounded-lg border transition-colors ${
                          isSaved
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-white/95 text-slate-800 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="truncate">{dest.region}</span>
                          <span className="inline-flex items-center gap-1 font-mono-num text-slate-700 shrink-0">
                            <Star className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                            {dest.rating.toFixed(1)}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-lg font-semibold text-slate-900 leading-snug">
                          <button
                            type="button"
                            onClick={() => onSelectDestination(dest.slug)}
                            className="text-left hover:text-red-700 transition-colors"
                          >
                            {dest.name}
                          </button>
                        </h3>

                        <p className="mt-2 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {dest.shortDescription}
                        </p>

                        <div className="mt-3 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>{dest.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{dest.visitDurationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {formatCurrency(dest.minDailyNpr, 'USD')}–{formatCurrency(dest.maxDailyNpr, 'USD')}/day
                          </span>
                        </div>

                        <p className="mt-2.5 text-xs text-teal-800">
                          Best months: {dest.bestMonths.join(', ')} · {dest.difficulty}
                        </p>

                        {dest.matchReasons[0] && (
                          <p className="mt-2 text-xs text-slate-500">
                            Why it ranks here: {dest.matchReasons[0]}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectDestination(dest.slug)}
                          className="text-sm font-medium text-slate-900 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
                        >
                          Read guide &rarr;
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartTripWithDestination(dest.slug)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                        >
                          + Add to trip
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-8 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <span className="text-sm text-slate-600 font-mono-num">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-700 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
