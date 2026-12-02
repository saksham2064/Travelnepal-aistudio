import React, { useState } from 'react';
import { Check, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { INTEREST_OPTIONS, type BudgetTier } from '../data/nepalData';
import { useApp } from '../context/AppContext';

interface OnboardingPanelProps {
  onComplete: () => void;
  onSkip: () => void;
}

export const OnboardingPanel: React.FC<OnboardingPanelProps> = ({ onComplete, onSkip }) => {
  const { profile, saveUserProfile } = useApp();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(profile?.interests || []);
  const [visitorType, setVisitorType] = useState<'international' | 'domestic' | ''>(profile?.visitorType || 'international');
  const [country, setCountry] = useState(profile?.country || '');
  const [budgetTier, setBudgetTier] = useState<BudgetTier | ''>(profile?.budgetTier || 'mid-range');
  const [tripDurationDays, setTripDurationDays] = useState(profile?.tripDurationDays || 5);
  const [travelersCount, setTravelersCount] = useState(profile?.travelersCount || 2);
  const [preferredDates, setPreferredDates] = useState(profile?.preferredDates || 'Autumn (Oct–Nov)');
  const [travelPace, setTravelPace] = useState<'relaxed' | 'balanced' | 'fast' | ''>(profile?.travelPace || 'balanced');
  const [accommodationType, setAccommodationType] = useState(profile?.accommodationType || 'Boutique Hotel & Teahouse');
  const [transportPref, setTransportPref] = useState(profile?.transportPref || 'Private Car & Domestic Flight');
  const [accessibilityNotes, setAccessibilityNotes] = useState(profile?.accessibilityNotes || '');
  const [language, setLanguage] = useState(profile?.language || 'English');
  const [saving, setSaving] = useState(false);

  const toggleInterest = (id: string) => {
    setSelectedInterests((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveUserProfile({
        interests: selectedInterests,
        visitorType,
        country,
        budgetTier,
        tripDurationDays,
        travelersCount,
        preferredDates,
        travelPace,
        accommodationType,
        transportPref,
        accessibilityNotes,
        language,
        onboardingCompleted: true,
      });
      onComplete();
    } finally {
      setSaving(false);
    }
  };

  const groups = ['Nature & Peaks', 'Adventure & Wildlife', 'Heritage & Culture', 'Style & Pace'] as const;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-red-700">
            Personalize your Nepal journey · Step {step} of 2
          </p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {step === 1 ? 'What draws you to Nepal?' : 'Tailor pace, budget, and logistics'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            {step === 1
              ? 'Select as many interests as you like. We rank destinations, suggested activities, and AI itineraries around your answers—never generic tourist checklists.'
              : 'All fields below are optional. Share what you know today and update anytime from your profile.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm font-medium text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          Skip for now
        </button>
      </div>

      {step === 1 ? (
        <div className="mt-6 space-y-6">
          {groups.map((group) => (
            <div key={group}>
              <h3 className="text-xs font-semibold text-slate-500 mb-3">{group}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {INTEREST_OPTIONS.filter((opt) => opt.group === group).map((opt) => {
                  const active = selectedInterests.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleInterest(opt.id)}
                      aria-pressed={active}
                      className={`text-left p-3.5 rounded-lg border transition-all ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-slate-50/70 border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold leading-tight">{opt.label}</span>
                        {active && <Check className="w-4 h-4 text-red-400 shrink-0" />}
                      </div>
                      <p className={`mt-1 text-xs leading-snug ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <span className="text-sm text-slate-600 font-mono-num">
              {selectedInterests.length} interest{selectedInterests.length === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Save & explore now
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
              >
                Optional travel details
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Visitor type</label>
              <div className="grid grid-cols-2 gap-2">
                {(['international', 'domestic'] as const).map((vt) => (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => setVisitorType(vt)}
                    className={`py-2 px-3 text-sm font-medium rounded-lg border capitalize ${
                      visitorType === vt
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {vt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="onb-country" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Country of residence (optional)
              </label>
              <input
                id="onb-country"
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. United Kingdom, Nepal, Australia"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="onb-dates" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred travel season / dates
              </label>
              <input
                id="onb-dates"
                type="text"
                value={preferredDates}
                onChange={(e) => setPreferredDates(e.target.value)}
                placeholder="e.g. October 2026 or Spring"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Budget range</label>
              <div className="grid grid-cols-3 gap-2">
                {(['budget', 'mid-range', 'luxury'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBudgetTier(b)}
                    className={`py-2 px-2.5 text-xs font-medium rounded-lg border capitalize ${
                      budgetTier === b
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="onb-days" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trip duration (days)
              </label>
              <input
                id="onb-days"
                type="number"
                min={1}
                max={60}
                value={tripDurationDays}
                onChange={(e) => setTripDurationDays(Number(e.target.value) || 5)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="onb-travelers" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Number of travelers
              </label>
              <input
                id="onb-travelers"
                type="number"
                min={1}
                max={30}
                value={travelersCount}
                onChange={(e) => setTravelersCount(Number(e.target.value) || 1)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Travel pace</label>
              <div className="grid grid-cols-3 gap-2">
                {(['relaxed', 'balanced', 'fast'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTravelPace(p)}
                    className={`py-2 px-2.5 text-xs font-medium rounded-lg border capitalize ${
                      travelPace === p
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="onb-accomm" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred accommodation
              </label>
              <select
                id="onb-accomm"
                value={accommodationType}
                onChange={(e) => setAccommodationType(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Hostels & Budget Teahouses">Hostels & Budget Teahouses</option>
                <option value="Boutique Hotel & Teahouse">Boutique Hotel & Teahouse</option>
                <option value="Community Homestays">Community Homestays</option>
                <option value="Luxury Resorts & Eco-Lodges">Luxury Resorts & Eco-Lodges</option>
              </select>
            </div>

            <div>
              <label htmlFor="onb-transport" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred transport
              </label>
              <select
                id="onb-transport"
                value={transportPref}
                onChange={(e) => setTransportPref(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Tourist Bus & Local Jeeps">Tourist Bus & Local Jeeps</option>
                <option value="Private Car & Domestic Flight">Private Car & Domestic Flight</option>
                <option value="4WD Overland Vehicle">4WD Overland Vehicle</option>
                <option value="Domestic Flights Only">Domestic Flights Only</option>
              </select>
            </div>

            <div>
              <label htmlFor="onb-lang" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Language preference
              </label>
              <select
                id="onb-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="English">English</option>
                <option value="Nepali">Nepali (नेपाली)</option>
                <option value="Hindi">Hindi</option>
                <option value="French">French</option>
                <option value="German">German</option>
                <option value="Spanish">Spanish</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="onb-access" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Accessibility or dietary requirements (optional)
              </label>
              <input
                id="onb-access"
                type="text"
                value={accessibilityNotes}
                onChange={(e) => setAccessibilityNotes(e.target.value)}
                placeholder="e.g. Low-altitude only, step-free hotel access, vegetarian meals"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Back to interests
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4" />
              {saving ? 'Saving preferences...' : 'Save preferences & personalize'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
