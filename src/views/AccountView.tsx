import React, { useState } from 'react';
import { Building2, Coins, Crown, Gift, LogOut, Shield, SlidersHorizontal, Trash2, User } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWallet } from '../context/WalletContext';
import { PRO_PRICING, WALLET_CONSTANTS } from '../lib/billingConfig';
import { OnboardingPanel } from '../components/OnboardingPanel';

interface AccountViewProps {
  onSelectDestination: (slug: string) => void;
  onOpenBusinessDashboard: () => void;
  onOpenAdminDashboard: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  onSelectDestination,
  onOpenBusinessDashboard,
  onOpenAdminDashboard,
}) => {
  const {
    user,
    isAdmin,
    profile,
    destinations,
    savedSlugs,
    trips,
    signInWithGoogle,
    logout,
    saveUserProfile,
    deleteAccountProfile,
  } = useApp();

  const {
    wallet,
    isPro,
    regionCurrency,
    setRegionCurrency,
    dailyClaimInfo,
    claimDailyCredits,
    upgradeRequests,
    openUpgradeModal,
  } = useWallet();

  const [editingPrefs, setEditingPrefs] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);

  const myUpgradeRequests = user ? upgradeRequests.filter((r) => r.user_id === user.uid) : [];
  const planPricing = PRO_PRICING[regionCurrency];

  const savedDests = destinations.filter((d) => savedSlugs.includes(d.slug));

  if (!user) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
        <User className="w-8 h-8 text-slate-400 mx-auto" />
        <h1 className="mt-3 text-2xl font-semibold text-slate-900">Sign in to Nepal Companion</h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Sync your travel interests, saved destinations, multi-day itineraries, reviews, and local business listings securely across devices with Google authentication.
        </p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="mt-6 px-6 py-2.5 text-sm font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 transition-colors"
        >
          Continue with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">
            Signed in as {user.email} · Role: {isAdmin ? 'Administrator' : profile?.accountType === 'business' ? 'Business Partner' : 'Tourist'}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            {profile?.displayName || user.displayName}
          </h1>
          <p className="mt-1 text-xs text-slate-600 font-mono-num">
            {savedSlugs.length} saved destinations · {trips.length} trips · {profile?.interests?.length || 0} travel interests
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEditingPrefs((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {editingPrefs ? 'Close preferences' : 'Edit travel preferences'}
          </button>
          <button
            type="button"
            onClick={onOpenBusinessDashboard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Building2 className="w-3.5 h-3.5" />
            Business dashboard
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              <Shield className="w-3.5 h-3.5" />
              Admin console
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-red-700"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </section>

      {editingPrefs && (
        <OnboardingPanel
          onComplete={() => setEditingPrefs(false)}
          onSkip={() => setEditingPrefs(false)}
        />
      )}

      {/* AI Credits & Pro Subscription Wallet */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              {isPro ? (
                <Crown className="w-4 h-4 text-red-700" />
              ) : (
                <Coins className="w-4 h-4 text-teal-700" />
              )}
              <h2 className="text-base font-semibold text-slate-900">AI Credits &amp; Subscription</h2>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                  isPro
                    ? 'bg-red-700 text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {isPro ? 'PRO PLAN' : 'FREE PLAN'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {isPro && wallet?.subscription_expires_at_iso
                ? `Pro active through ${new Date(wallet.subscription_expires_at_iso).toLocaleDateString()}. Local Ollama stays free (0 cr).`
                : `Free bucket fills with +${WALLET_CONSTANTS.DAILY_LOGIN_CREDITS} daily login credits (capped at ${WALLET_CONSTANTS.FREE_BUCKET_CAP}). Local Ollama stays free (0 cr).`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => void setRegionCurrency('NPR')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  regionCurrency === 'NPR' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Nepal · NPR 449
              </button>
              <button
                type="button"
                onClick={() => void setRegionCurrency('USD')}
                className={`px-2.5 py-1 rounded-md font-medium ${
                  regionCurrency === 'USD' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Abroad · $19.99
              </button>
            </div>
            <button
              type="button"
              onClick={() => openUpgradeModal({ reason: 'manual' })}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors"
            >
              {isPro ? 'Extend / Manage Pro' : `Upgrade · ${planPricing.amountDisplay}/mo`}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Total available credits</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {(wallet?.credits_balance ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Free daily bucket (spent first)</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {wallet?.free_credits_balance ?? 0}
              <span className="text-sm font-normal text-slate-400">
                {' '}
                / {WALLET_CONSTANTS.FREE_BUCKET_CAP}
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs text-slate-500">Paid Pro credits</div>
            <div className="mt-1 text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {(wallet?.paid_credits_balance ?? 0).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Gift className="w-4 h-4 text-teal-700" />
            <span>
              {dailyClaimInfo.eligible && !dailyClaimInfo.atCap
                ? `Your +${dailyClaimInfo.granted} daily login bonus is ready to claim.`
                : dailyClaimInfo.atCap
                  ? `Free bucket is full (${WALLET_CONSTANTS.FREE_BUCKET_CAP}/${WALLET_CONSTANTS.FREE_BUCKET_CAP}).`
                  : `Next +${WALLET_CONSTANTS.DAILY_LOGIN_CREDITS} daily bonus unlocks in ~${Math.max(1, Math.ceil(dailyClaimInfo.msUntilNextClaim / 3600000))}h.`}
            </span>
          </div>
          {dailyClaimInfo.eligible && !dailyClaimInfo.atCap && (
            <button
              type="button"
              disabled={claimingDaily}
              onClick={async () => {
                setClaimingDaily(true);
                setClaimFeedback(null);
                try {
                  const res = await claimDailyCredits();
                  setClaimFeedback(
                    res.claimed
                      ? `Claimed +${res.amount} daily login credits.`
                      : res.reason || 'Unable to claim yet.'
                  );
                } finally {
                  setClaimingDaily(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 disabled:opacity-50"
            >
              {claimingDaily ? 'Claiming…' : `Claim +${dailyClaimInfo.granted} credits`}
            </button>
          )}
        </div>

        {claimFeedback && (
          <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
            {claimFeedback}
          </p>
        )}

        {myUpgradeRequests.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">Your Pro upgrade requests</h3>
            <div className="divide-y divide-slate-100 text-xs">
              {myUpgradeRequests.slice(0, 5).map((req) => (
                <div key={req.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-slate-900">
                      {req.reference_code}
                    </span>{' '}
                    <span className="text-slate-500">
                      · {req.region_currency === 'NPR' ? 'NPR 449' : '$19.99'} via {req.payment_method}
                    </span>
                    {req.admin_note && (
                      <span className="text-slate-600"> — {req.admin_note}</span>
                    )}
                  </div>
                  <span
                    className={`uppercase font-semibold text-[10px] px-2 py-0.5 rounded ${
                      req.status === 'approved'
                        ? 'bg-teal-50 text-teal-800 border border-teal-200'
                        : req.status === 'rejected'
                          ? 'bg-red-50 text-red-800 border border-red-200'
                          : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Account Type Toggle */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Account experience mode</h2>
        <p className="mt-1 text-xs text-slate-600">
          Choose whether you primarily browse as a traveler or manage hospitality/guide listings.
        </p>
        <div className="mt-4 flex gap-3">
          {(['tourist', 'business'] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => saveUserProfile({ accountType: type })}
              className={`px-4 py-2 text-sm font-medium rounded-lg border capitalize ${
                profile?.accountType === type
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {type} account
            </button>
          ))}
        </div>
      </section>

      {/* Saved Destinations */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Saved Nepal destinations ({savedDests.length})</h2>
        {savedDests.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Bookmark destinations from Explore to build your personal shortlist.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedDests.map((d) => (
              <button
                key={d.slug}
                type="button"
                onClick={() => onSelectDestination(d.slug)}
                className="text-left p-4 rounded-lg border border-slate-200 hover:border-slate-400 transition-colors"
              >
                <div className="text-xs text-slate-500">{d.region}</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-900">{d.name}</div>
                <div className="mt-1 text-xs text-slate-600">{d.visitDurationLabel} · Best: {d.bestMonths.slice(0, 4).join(', ')}</div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & Data Deletion */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">Privacy & account deletion</h2>
        <p className="mt-1 text-xs text-slate-600 max-w-2xl">
          Your profile email and travel preferences are stored privately under Firestore owner-only rules. You can delete your stored profile and saved destination bookmarks at any time.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete profile data
          </button>
        ) : (
          <div className="mt-4 p-4 rounded-lg bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-red-900 font-medium">
              Confirm permanent deletion of your profile preferences and bookmarks?
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteAccountProfile}
                className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-md"
              >
                Confirm delete & sign out
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
