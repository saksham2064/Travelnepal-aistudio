import React, { useEffect, useRef, useState } from 'react';
import { Coins, Crown, Gift, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWallet } from '../context/WalletContext';
import { PRO_PRICING, WALLET_CONSTANTS } from '../lib/billingConfig';

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Ready now';
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}

export function HeaderWalletButton() {
  const { user, signInWithGoogle } = useApp();
  const {
    wallet,
    guestRemaining,
    isPro,
    canUsePro,
    regionCurrency,
    setRegionCurrency,
    dailyClaimInfo,
    claimDailyCredits,
    openUpgradeModal,
  } = useWallet();

  const [open, setOpen] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleClaim = async () => {
    setClaiming(true);
    setClaimMsg(null);
    try {
      const res = await claimDailyCredits();
      if (res.claimed) {
        setClaimMsg(`+${res.amount} daily credits added!`);
      } else if (res.reason) {
        setClaimMsg(res.reason);
      }
    } catch (err) {
      setClaimMsg(err instanceof Error ? err.message : 'Unable to claim right now.');
    } finally {
      setClaiming(false);
    }
  };

  const plan = PRO_PRICING[regionCurrency];
  const totalCredits = wallet?.credits_balance ?? 0;

  return (
    <div className="relative shrink-0" ref={wrapRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setClaimMsg(null);
        }}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
          canUsePro
            ? 'border-red-200 bg-red-50 text-red-800 hover:bg-red-100/80'
            : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
        }`}
        aria-expanded={open}
        aria-label="Open AI credits wallet"
      >
        {canUsePro ? (
          <Crown className="w-3.5 h-3.5 text-red-700 shrink-0" />
        ) : (
          <Coins className="w-3.5 h-3.5 text-teal-700 shrink-0" />
        )}
        {user ? (
          <span className="font-mono tabular-nums">
            {totalCredits.toLocaleString()} cr
            {isPro ? ' · PRO' : ''}
          </span>
        ) : (
          <span className="font-mono tabular-nums">
            {guestRemaining} free {guestRemaining === 1 ? 'try' : 'tries'}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-4 z-50 space-y-3">
          {user ? (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    AI Credit Wallet
                  </p>
                  <p className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {totalCredits.toLocaleString()}{' '}
                    <span className="text-xs font-sans font-normal text-slate-500">credits</span>
                  </p>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                    isPro
                      ? 'bg-red-700 text-white'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {isPro ? 'PRO' : 'FREE'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                  <div className="text-[10px] text-slate-500">Free bucket</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {wallet?.free_credits_balance ?? 0} / {WALLET_CONSTANTS.FREE_BUCKET_CAP}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2">
                  <div className="text-[10px] text-slate-500">Paid Pro</div>
                  <div className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                    {(wallet?.paid_credits_balance ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Daily Claim Row */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Gift className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>Daily +{WALLET_CONSTANTS.DAILY_LOGIN_CREDITS}</span>
                </div>
                {dailyClaimInfo.eligible && !dailyClaimInfo.atCap ? (
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={handleClaim}
                    className="px-2 py-1 rounded bg-teal-700 text-white text-[11px] font-semibold hover:bg-teal-800 disabled:opacity-50"
                  >
                    {claiming ? 'Claiming…' : `Claim +${dailyClaimInfo.granted}`}
                  </button>
                ) : (
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {dailyClaimInfo.atCap
                      ? 'Cap reached'
                      : formatCountdown(dailyClaimInfo.msUntilNextClaim)}
                  </span>
                )}
              </div>

              {claimMsg && (
                <p className="text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded px-2.5 py-1.5">
                  {claimMsg}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-2.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Guest AI Allowance
                </p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {guestRemaining} / {WALLET_CONSTANTS.GUEST_FREE_ACTIONS} left
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  Sign in with Google for{' '}
                  <strong>{WALLET_CONSTANTS.WELCOME_CREDITS} free welcome credits</strong> +{' '}
                  <strong>+{WALLET_CONSTANTS.DAILY_LOGIN_CREDITS}/day</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void signInWithGoogle();
                }}
                className="w-full py-2 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
              >
                Sign in with Google
              </button>
            </div>
          )}

          {/* Region Toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px]">
            <span className="text-slate-500">Pricing region</span>
            <div className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => void setRegionCurrency('NPR')}
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  regionCurrency === 'NPR' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                NPR
              </button>
              <button
                type="button"
                onClick={() => void setRegionCurrency('USD')}
                className={`px-1.5 py-0.5 rounded font-semibold ${
                  regionCurrency === 'USD' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                USD
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              openUpgradeModal({ reason: 'manual' });
            }}
            className="w-full py-2 px-3 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 transition-colors flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isPro ? 'Manage Pro Plan' : `Upgrade to Pro · ${plan.amountDisplay}/mo`}
            </span>
          </button>

          <p className="text-[10px] text-slate-400 text-center">
            Local Ollama chat is always free (0 credits).
          </p>
        </div>
      )}
    </div>
  );
}
