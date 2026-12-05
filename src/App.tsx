import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Menu,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  NEPAL_IMAGES,
  searchAndRankDestinations,
  type TripRecord,
} from './data/nepalData';
import { AppProvider, useApp } from './context/AppContext';
import { WalletProvider, useWallet } from './context/WalletContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SafeImage } from './components/SafeImage';
import { OnboardingPanel } from './components/OnboardingPanel';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { HeaderWalletButton } from './components/HeaderWalletButton';
import { UpgradeModal } from './components/UpgradeModal';
import { ExploreView } from './views/ExploreView';
import { DestinationDetailView } from './views/DestinationDetailView';
import { TripPlannerView } from './views/TripPlannerView';
import { AssistantView } from './views/AssistantView';
import { DirectoryView } from './views/DirectoryView';
import { BusinessDashboardView } from './views/BusinessDashboardView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { OfflineHubView } from './views/OfflineHubView';
import { AccountView } from './views/AccountView';

type PageRoute =
  | 'home'
  | 'explore'
  | 'destination'
  | 'planner'
  | 'directory'
  | 'assistant'
  | 'offline'
  | 'account'
  | 'business'
  | 'admin';

const QUICK_SEARCH_WORDS = ['Mountain', 'Snow', 'Lake', 'Trekking', 'Culture', 'Wildlife', 'Cheap', 'Family'];

function MainAppShell() {
  const { user, isAdmin, profile, destinations, signInWithGoogle } = useApp();
  const { dailyBonusNotice, dismissDailyBonusNotice } = useWallet();

  const [route, setRoute] = useState<PageRoute>('home');
  const [selectedDestSlug, setSelectedDestSlug] = useState<string>('pokhara-phewa-lake');
  const [exploreQuery, setExploreQuery] = useState('');
  const [heroSearch, setHeroSearch] = useState('');
  const [plannerDestSlug, setPlannerDestSlug] = useState<string | null>(null);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [activeTripForAssistant, setActiveTripForAssistant] = useState<TripRecord | null>(null);
  const [dismissedOnboarding, setDismissedOnboarding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigate = (next: PageRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openDestination = (slug: string) => {
    setSelectedDestSlug(slug);
    navigate('destination');
  };

  const openPlannerWithDest = (slug: string) => {
    setPlannerDestSlug(slug);
    navigate('planner');
  };

  const openExploreWithQuery = (q: string) => {
    setExploreQuery(q);
    navigate('explore');
  };

  const openBusinessProfile = (id: string) => {
    setSelectedBusinessId(id);
    navigate('directory');
  };

  const personalizedPicks = useMemo(() => {
    const interests = profile?.interests || [];
    return searchAndRankDestinations(destinations, {
      userInterests: interests,
      budgetTier: profile?.budgetTier || undefined,
      sortBy: 'relevance',
    }).slice(0, 6);
  }, [destinations, profile?.interests, profile?.budgetTier]);

  const showOnboardingBanner = !profile?.onboardingCompleted && !dismissedOnboarding;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
          >
            Nepal Companion
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            {(
              [
                { id: 'explore', label: 'Explore' },
                { id: 'planner', label: 'Planner' },
                { id: 'directory', label: 'Directory' },
                { id: 'assistant', label: 'Assistant' },
                { id: 'offline', label: 'Offline' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`transition-colors whitespace-nowrap shrink-0 py-1 ${
                  route === item.id
                    ? 'text-slate-900 font-semibold border-b-2 border-red-700'
                    : 'hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Credit Wallet Badge + Primary Account Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <HeaderWalletButton />
            {user ? (
              <button
                type="button"
                onClick={() => navigate('account')}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 max-w-[160px] truncate"
              >
                {profile?.displayName?.split(' ')[0] || 'Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                className="px-4 py-2 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-slate-700 hover:text-slate-900"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'explore', label: 'Explore Destinations' },
                { id: 'planner', label: 'Trip Planner' },
                { id: 'directory', label: 'Local Directory' },
                { id: 'assistant', label: 'AI Assistant' },
                { id: 'offline', label: 'Offline Vault' },
                { id: 'business', label: 'Business Portal' },
                ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin Console' }] : []),
                { id: 'account', label: 'Account & Preferences' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className="block w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {dailyBonusNotice && (
        <div className="no-print bg-teal-50 border-b border-teal-200 text-teal-950">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">{dailyBonusNotice}</span>
            <button
              type="button"
              onClick={dismissDailyBonusNotice}
              className="p-1 text-teal-700 hover:text-teal-950 rounded"
              aria-label="Dismiss credit bonus notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 py-8 md:py-10">
        {route === 'home' && (
          <div className="space-y-12">
            {/* Editorial Full-Width Hero */}
            <section className="relative rounded-2xl overflow-hidden bg-slate-900 min-h-[440px] md:min-h-[500px] flex items-end">
              <SafeImage
                src={NEPAL_IMAGES.pokhara}
                alt="Golden hour reflections of Annapurna and Machapuchare over Phewa Lake in Pokhara, Nepal"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/15" />

              <div className="relative z-10 w-full p-6 sm:p-10 md:p-12 max-w-3xl">
                <p className="text-xs font-medium text-slate-200 tracking-wide">
                  Nepal Discovery · Transparent Costs · Live Forecasts · Offline Trail Ready
                </p>
                <h1 className="mt-2.5 text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1]">
                  Plan Nepal with grounded local guidance, not guesswork
                </h1>
                <p className="mt-3.5 text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                  Search destinations by mood, climate, or budget, build AI-assisted day-by-day itineraries with realistic mountain travel times, verify road advisories, and save your trip offline.
                </p>

                {/* Instant One-Word Search Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    openExploreWithQuery(heroSearch);
                  }}
                  className="mt-6 flex flex-col sm:flex-row gap-2.5"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={heroSearch}
                      onChange={(e) => setHeroSearch(e.target.value)}
                      placeholder="Try 'Snow', 'Lake', 'Trekking', 'Culture', or 'Cheap'..."
                      className="w-full pl-11 pr-4 py-3 text-sm rounded-lg bg-white text-slate-900 placeholder:text-slate-500 border border-white/20"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-6 py-3 text-sm font-semibold text-white bg-red-700 hover:bg-red-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Explore Nepal
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-slate-200">
                  <span className="text-slate-400">Popular searches:</span>
                  {QUICK_SEARCH_WORDS.map((word) => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => openExploreWithQuery(word)}
                      className="hover:text-white underline underline-offset-4 decoration-white/30 hover:decoration-white transition-colors"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Visual Interest Onboarding (Personalize first, never blocks exploring) */}
            {showOnboardingBanner ? (
              <OnboardingPanel
                onComplete={() => setDismissedOnboarding(true)}
                onSkip={() => setDismissedOnboarding(true)}
              />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4 py-4 px-5 bg-white border border-slate-200 rounded-xl text-sm">
                <div className="text-slate-700">
                  {profile?.interests && profile.interests.length > 0 ? (
                    <>
                      Personalized for your interests:{' '}
                      <strong className="text-slate-900">{profile.interests.slice(0, 5).join(', ')}</strong>
                      {profile.budgetTier ? ` · ${profile.budgetTier} budget` : ''}
                    </>
                  ) : (
                    'Want tailored Nepal recommendations based on your interests, pace, and season?'
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedOnboarding(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 hover:text-red-800 whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Customize travel profile
                </button>
              </div>
            )}

            {/* Personalized / Featured Destinations Grid */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    {profile?.interests && profile.interests.length > 0
                      ? 'Recommended for your Nepal profile'
                      : 'Iconic regions across Nepal'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Every destination includes verified permit tariffs, seasonal climate notes, live weather, and nearby local businesses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('explore')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-700 hover:text-red-800 whitespace-nowrap shrink-0"
                >
                  View all {destinations.length} destinations
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {personalizedPicks.map((dest) => (
                  <article
                    key={dest.slug}
                    className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openDestination(dest.slug)}
                      className="aspect-[4/3] w-full overflow-hidden bg-slate-100 text-left"
                    >
                      <SafeImage
                        src={dest.imageUrl}
                        alt={dest.name}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </button>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>{dest.region}</span>
                          <span className="inline-flex items-center gap-1 font-mono-num text-slate-800">
                            <Star className="w-3.5 h-3.5 text-amber-500" fill="currentColor" />
                            {dest.rating.toFixed(1)}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-lg font-semibold text-slate-900">
                          <button
                            type="button"
                            onClick={() => openDestination(dest.slug)}
                            className="text-left hover:text-red-700 transition-colors"
                          >
                            {dest.name}
                          </button>
                        </h3>
                        <p className="mt-2 text-sm text-slate-600 line-clamp-2 leading-relaxed">
                          {dest.shortDescription}
                        </p>
                        <div className="mt-3 text-xs text-slate-500 font-mono-num">
                          {dest.visitDurationLabel} · {formatCurrency(dest.minDailyNpr, 'USD')}+/day · {dest.bestMonths.slice(0, 4).join(', ')}
                        </div>
                        {dest.matchReasons[0] && (
                          <p className="mt-2 text-xs text-teal-800">{dest.matchReasons[0]}</p>
                        )}
                      </div>
                      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => openDestination(dest.slug)}
                          className="text-slate-900 hover:text-red-700"
                        >
                          Full guide &amp; weather &rarr;
                        </button>
                        <button
                          type="button"
                          onClick={() => openPlannerWithDest(dest.slug)}
                          className="text-slate-600 hover:text-slate-900"
                        >
                          Plan trip
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Editorial Capability Band */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-slate-900 text-white rounded-xl p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs text-slate-400">01. Trip Studio &amp; AI Companion</p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight">
                    Generate day-by-day itineraries you control
                  </h2>
                  <p className="mt-2.5 text-sm text-slate-300 leading-relaxed max-w-xl">
                    Build multi-stop Nepal trips with realistic mountain driving times, verified permit fees, and budget tiers in NPR, USD, EUR, GBP, AUD, or INR. Chat directly with your local Ollama qwen3:4b assistant with live streaming.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('planner')}
                    className="px-5 py-2.5 text-sm font-medium bg-red-700 hover:bg-red-600 text-white rounded-lg transition-colors"
                  >
                    Open Trip Planner
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('assistant')}
                    className="px-5 py-2.5 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg border border-slate-700 transition-colors"
                  >
                    Ask AI Assistant
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between gap-6">
                <div>
                  <p className="text-xs text-slate-500">02. Local Ecosystem &amp; Trail Resilience</p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">
                    Verified local stays, licensed guides, and offline trail access
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Browse admin-verified hotels, restaurants, trekking agencies, and 4WD providers—or cache your itinerary to IndexedDB before leaving mobile reception.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-sm font-semibold">
                  <button
                    type="button"
                    onClick={() => navigate('directory')}
                    className="text-slate-900 hover:text-red-700 transition-colors"
                  >
                    Browse directory &rarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('business')}
                    className="text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    List a business &rarr;
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => navigate('admin')}
                      className="text-teal-800 hover:underline"
                    >
                      Admin console &rarr;
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {route === 'explore' && (
          <ExploreView
            initialQuery={exploreQuery}
            onSelectDestination={openDestination}
            onStartTripWithDestination={openPlannerWithDest}
          />
        )}

        {route === 'destination' && (
          <DestinationDetailView
            slug={selectedDestSlug}
            onBack={() => navigate('explore')}
            onSelectDestination={openDestination}
            onPlanTrip={openPlannerWithDest}
            onSelectBusiness={openBusinessProfile}
          />
        )}

        {route === 'planner' && (
          <TripPlannerView
            preselectedDestinationSlug={plannerDestSlug}
            onSelectActiveTripForAssistant={setActiveTripForAssistant}
          />
        )}

        {route === 'directory' && (
          <DirectoryView
            initialBusinessId={selectedBusinessId}
            onOpenBusinessDashboard={() => navigate('business')}
          />
        )}

        {route === 'assistant' && (
          <AssistantView
            activeTrip={activeTripForAssistant}
            selectedDestinationSlug={selectedDestSlug}
          />
        )}

        {route === 'offline' && <OfflineHubView onSelectDestination={openDestination} />}

        {route === 'business' && <BusinessDashboardView />}

        {route === 'admin' && <AdminDashboardView />}

        {route === 'account' && (
          <AccountView
            onSelectDestination={openDestination}
            onOpenBusinessDashboard={() => navigate('business')}
            onOpenAdminDashboard={() => navigate('admin')}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="no-print mt-16 border-t border-slate-200 bg-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="font-display font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-4 h-4 text-red-700" />
              Nepal AI Travel Companion
            </div>
            <p className="mt-1 text-xs text-slate-500 max-w-md">
              Weather forecasts powered by Open-Meteo. Maps &copy; OpenStreetMap contributors. Cost ranges are transparent planning estimates—verify live permits and supplier rates directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
            <button type="button" onClick={() => navigate('business')} className="hover:text-slate-900">
              Business Portal
            </button>
            {isAdmin && (
              <button type="button" onClick={() => navigate('admin')} className="hover:text-slate-900">
                Admin Console
              </button>
            )}
            <button type="button" onClick={() => navigate('offline')} className="hover:text-slate-900">
              Offline Vault
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      <OfflineBanner />
      <UpgradeModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <WalletProvider>
          <MainAppShell />
        </WalletProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
