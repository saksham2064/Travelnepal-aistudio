import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Globe,
  Lock,
  QrCode,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWallet } from '../context/WalletContext';
import {
  CREDIT_COSTS,
  PRO_FEATURE_META,
  PRO_PRICING,
  SAMPLE_QR_IMAGE_PATH,
  WALLET_CONSTANTS,
  type ProFeatureKey,
} from '../lib/billingConfig';

const PRO_FEATURE_KEYS: ProFeatureKey[] = [
  'priority_routing',
  'file_upload',
  'export_pdf_md',
  'custom_prompts',
];

export function UpgradeModal() {
  const { user, signInWithGoogle } = useApp();
  const {
    wallet,
    regionCurrency,
    detectedBy,
    setRegionCurrency,
    upgradeModalOpen,
    upgradeContext,
    closeUpgradeModal,
    canUsePro,
    isPro,
    upgradeRequests,
    submitUpgradeRequest,
  } = useWallet();

  const plan = PRO_PRICING[regionCurrency];
  const [referenceCode, setReferenceCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [qrImageError, setQrImageError] = useState(false);

  const qrSectionRef = useRef<HTMLDivElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (upgradeModalOpen) {
      setSubmitError(null);
      setSubmitSuccess(null);
    }
  }, [upgradeModalOpen]);

  if (!upgradeModalOpen) return null;

  const detectedCaption =
    detectedBy === 'profile'
      ? 'Auto-detected from your traveler profile'
      : detectedBy === 'geo_ip'
        ? 'Auto-detected from your connection region'
        : detectedBy === 'timezone'
          ? 'Auto-detected from Asia/Kathmandu timezone'
          : detectedBy === 'locale'
            ? 'Auto-detected from browser language'
            : detectedBy === 'manual'
              ? 'Selected manually'
              : 'International standard pricing';

  const userPendingRequest = user
    ? upgradeRequests.find((r) => r.user_id === user.uid && r.status === 'pending')
    : undefined;

  const scrollToQrPayment = () => {
    qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => refInputRef.current?.focus(), 300);
  };

  const handleSubmitReference = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);
    try {
      await submitUpgradeRequest({
        paymentMethod: 'qr_manual',
        referenceCode,
        currency: regionCurrency,
      });
      setReferenceCode('');
      setSubmitSuccess(
        'Payment reference submitted for review. Your Pro plan (2,500 credits / 30 days) will activate once verified.'
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit payment reference.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeUpgradeModal();
      }}
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200 bg-slate-50/80">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-700">
              <Crown className="w-3.5 h-3.5" />
              <span>AI Credits &amp; Pro Companion</span>
            </div>
            <h2
              id="upgrade-modal-title"
              className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 tracking-tight"
            >
              Plan smarter across Nepal with predictable AI credits
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Local Ollama chat stays free (0 credits). Cloud AI uses transparent per-action credits.
            </p>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors shrink-0"
            aria-label="Close pricing modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Contextual Trigger Alert */}
          {upgradeContext.reason === 'GUEST_LIMIT_REACHED' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-amber-950">
                  All {WALLET_CONSTANTS.GUEST_FREE_ACTIONS} free guest AI actions used
                </p>
                <p className="text-xs text-amber-900/90 mt-0.5">
                  {upgradeContext.message ||
                    `Sign in with Google to receive ${WALLET_CONSTANTS.WELCOME_CREDITS} free welcome credits plus +${WALLET_CONSTANTS.DAILY_LOGIN_CREDITS} daily login credits.`}
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors shrink-0"
                >
                  Sign in for {WALLET_CONSTANTS.WELCOME_CREDITS} Free Credits
                </button>
              )}
            </div>
          )}

          {upgradeContext.reason === 'INSUFFICIENT_CREDITS' && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-950">
                More AI credits needed
                {typeof upgradeContext.required === 'number' &&
                typeof upgradeContext.available === 'number'
                  ? ` (${upgradeContext.required} required · ${upgradeContext.available} available)`
                  : ''}
              </p>
              <p className="text-xs text-red-900/90 mt-0.5">
                {upgradeContext.message ||
                  'Claim your +10 daily login bonus when eligible, switch to free local Ollama, or upgrade to Pro for 2,500 monthly credits.'}
              </p>
            </div>
          )}

          {upgradeContext.reason === 'PRO_REQUIRED' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-3">
              <Lock className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {upgradeContext.featureLabel || 'Pro Feature'} requires Pro Companion
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {upgradeContext.message ||
                    'Unlock priority AI routing, file/bulk notes upload, Markdown & PDF export, and saved travel personas.'}
                </p>
              </div>
            </div>
          )}

          {/* Region Pricing Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Globe className="w-4 h-4 text-teal-700 shrink-0" />
              <span>{detectedCaption}</span>
            </div>
            <div
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 self-start sm:self-auto"
              role="group"
              aria-label="Pricing region"
            >
              <button
                type="button"
                onClick={() => void setRegionCurrency('NPR')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  regionCurrency === 'NPR'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Nepal (NPR)
              </button>
              <button
                type="button"
                onClick={() => void setRegionCurrency('USD')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  regionCurrency === 'USD'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                International (USD)
              </button>
            </div>
          </div>

          {/* Free vs Pro Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Free Explorer */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Free Explorer</h3>
                  {!canUsePro && user && (
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      Current Plan
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                    {regionCurrency === 'NPR' ? 'NPR 0' : '$0'}
                  </span>
                  <span className="text-xs text-slate-500">/ forever</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Ideal for browsing Nepal destinations, maps, weather, and casual AI planning.
                </p>

                <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                    <span>
                      <strong className="font-mono tabular-nums">{WALLET_CONSTANTS.WELCOME_CREDITS}</strong> welcome credits on sign-up
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                    <span>
                      <strong className="font-mono tabular-nums">+{WALLET_CONSTANTS.DAILY_LOGIN_CREDITS}</strong> daily login credits (separate bucket capped at{' '}
                      <span className="font-mono tabular-nums">{WALLET_CONSTANTS.FREE_BUCKET_CAP}</span>)
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                    <span>
                      Unlimited local Ollama chat (<strong className="font-mono">0</strong> credits)
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                    <span>All destinations, maps, weather &amp; offline hub</span>
                  </li>
                  <li className="flex items-start gap-2.5 text-slate-400">
                    <X className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>Priority model routing, file uploads &amp; PDF/MD export</span>
                  </li>
                </ul>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100">
                {!user ? (
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors"
                  >
                    Sign in — Claim {WALLET_CONSTANTS.WELCOME_CREDITS} Free Credits
                  </button>
                ) : (
                  <div className="text-xs text-slate-500 flex items-center justify-between font-mono tabular-nums">
                    <span>Free bucket balance</span>
                    <span className="font-semibold text-slate-800">
                      {wallet?.free_credits_balance ?? 0} / {WALLET_CONSTANTS.FREE_BUCKET_CAP} cr
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Pro Companion */}
            <div className="rounded-xl border-2 border-red-700 bg-white p-5 flex flex-col justify-between relative">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Crown className="w-4 h-4 text-red-700" />
                    <h3 className="text-base font-bold text-slate-900">Pro Companion</h3>
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-red-800 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                    {isPro ? 'Active' : `${plan.regionLabel} Rate`}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                    {plan.amountDisplay}
                  </span>
                  <span className="text-xs text-slate-500">{plan.cadence}</span>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  Built for frequent travelers, trekkers, trip planners, and local Nepal operators.
                </p>

                <ul className="mt-4 space-y-2.5 text-sm text-slate-800">
                  <li className="flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
                    <span>
                      <strong className="font-mono tabular-nums">
                        {WALLET_CONSTANTS.PRO_MONTHLY_CREDITS.toLocaleString()}
                      </strong>{' '}
                      monthly paid credits (spent after free daily credits)
                    </span>
                  </li>
                  {PRO_FEATURE_KEYS.map((key) => (
                    <li key={key} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
                      <span>{PRO_FEATURE_META[key].label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={scrollToQrPayment}
                  className="w-full py-2.5 px-4 rounded-lg bg-red-700 text-white text-sm font-semibold hover:bg-red-800 transition-colors flex items-center justify-center gap-2"
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {isPro
                      ? `Extend Pro via QR (${plan.amountDisplay})`
                      : `Pay via QR — ${plan.amountDisplay}`}
                  </span>
                </button>
                <p className="mt-2 text-[11px] text-center text-slate-500">
                  {plan.paymentNote}
                </p>
              </div>
            </div>
          </div>

          {/* Direct Sample QR Payment Section (No API keys required) */}
          <div
            ref={qrSectionRef}
            className="rounded-xl border border-slate-300 bg-white p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Scan QR to Upgrade — {plan.amountDisplay} {plan.cadence} ({plan.regionLabel})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Placeholder sample QR image — swap this file with your real payment QR later.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded self-start">
                <ShieldCheck className="w-3.5 h-3.5" />
                Manual QR verification
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Sample QR Image */}
              <div className="md:col-span-5 flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="w-52 h-52 rounded-lg overflow-hidden bg-white border border-slate-200 flex items-center justify-center">
                  {!qrImageError ? (
                    <img
                      src={SAMPLE_QR_IMAGE_PATH}
                      alt="Sample Pro Payment QR Code"
                      referrerPolicy="no-referrer"
                      onError={() => setQrImageError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center p-4 text-slate-500">
                      <QrCode className="w-16 h-16 mx-auto text-slate-400" />
                      <p className="text-xs font-semibold mt-2 text-slate-700">SAMPLE QR</p>
                      <p className="text-[11px] mt-0.5">{plan.amountDisplay} / month</p>
                    </div>
                  )}
                </div>
                <p className="mt-2.5 text-xs font-semibold text-slate-900 font-mono tabular-nums">
                  {plan.amountDisplay} {plan.cadence}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 text-center">
                  Sample image only — replace before accepting real payments.
                </p>
              </div>

              {/* Reference Code Submission */}
              <div className="md:col-span-7 space-y-3">
                <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
                  <li>
                    Scan the QR image and pay{' '}
                    <strong className="text-slate-900 font-mono">{plan.amountDisplay}</strong>{' '}
                    for 30 days of Pro +{' '}
                    <strong className="text-slate-900 font-mono">
                      {WALLET_CONSTANTS.PRO_MONTHLY_CREDITS.toLocaleString()}
                    </strong>{' '}
                    credits.
                  </li>
                  <li>Enter your transaction or receipt reference code below.</li>
                  <li>An admin approves your request in the Admin Console to activate Pro.</li>
                </ol>

                {!user ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                    <p className="text-sm font-semibold text-slate-900">
                      Sign in to submit your payment reference
                    </p>
                    <p className="text-xs text-slate-600">
                      Signing in links your Pro subscription and also grants{' '}
                      {WALLET_CONSTANTS.WELCOME_CREDITS} free welcome credits immediately.
                    </p>
                    <button
                      type="button"
                      onClick={handleSignIn}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
                    >
                      Sign in with Google
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitReference} className="space-y-3 pt-1">
                    <div>
                      <label
                        htmlFor="pro-ref-input"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Payment / QR Reference Code
                      </label>
                      <input
                        ref={refInputRef}
                        id="pro-ref-input"
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        value={referenceCode}
                        onChange={(e) => setReferenceCode(e.target.value)}
                        placeholder={
                          regionCurrency === 'NPR'
                            ? 'e.g. TXN-984100 or Fonepay/eSewa remarks'
                            : 'e.g. TXN-2026-1024'
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-700/20 focus:border-red-700"
                      />
                    </div>

                    {submitError && (
                      <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                        {submitError}
                      </p>
                    )}
                    {submitSuccess && (
                      <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                        {submitSuccess}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || referenceCode.trim().length < 3}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
                    >
                      {submitting ? 'Submitting reference…' : 'Submit Payment Reference'}
                    </button>

                    {userPendingRequest && (
                      <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Pending request on file:{' '}
                        <span className="font-mono font-semibold">
                          {userPendingRequest.reference_code}
                        </span>{' '}
                        ({userPendingRequest.region_currency})
                      </div>
                    )}
                  </form>
                )}
              </div>
            </div>
          </div>

          {/* Transparent Credit Schedule */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-700 mb-3">
              <Coins className="w-3.5 h-3.5 text-teal-700" />
              <span>AI Action Credit Schedule</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="font-mono font-bold text-teal-700 tabular-nums">
                  {CREDIT_COSTS.LOCAL_OLLAMA} cr · Free
                </div>
                <div className="text-slate-700 font-medium mt-0.5">Local Ollama</div>
                <div className="text-slate-500 text-[11px]">Private on-device chat</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="font-mono font-bold text-slate-900 tabular-nums">
                  {CREDIT_COSTS.STANDARD_ASSISTANT} credit
                </div>
                <div className="text-slate-700 font-medium mt-0.5">Standard AI</div>
                <div className="text-slate-500 text-[11px]">Cloud chat, recs, 1-day regen</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="font-mono font-bold text-slate-900 tabular-nums">
                  {CREDIT_COSTS.ADVANCED_FULL_ITINERARY} credits
                </div>
                <div className="text-slate-700 font-medium mt-0.5">Advanced AI</div>
                <div className="text-slate-500 text-[11px]">Full multi-day itinerary</div>
              </div>
              <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                <div className="font-mono font-bold text-red-700 tabular-nums">
                  {CREDIT_COSTS.HEAVY_FILE_ANALYSIS} credits · PRO
                </div>
                <div className="text-slate-700 font-medium mt-0.5">Heavy File AI</div>
                <div className="text-slate-500 text-[11px]">.txt, .md, .csv, .json review</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
