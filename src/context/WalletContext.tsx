import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';
import { useApp } from './AppContext';
import {
  PRO_FEATURE_META,
  PRO_PRICING,
  WALLET_CONSTANTS,
  computeDailyClaim,
  detectRegionCurrency,
  isSubscriptionActive,
  type CustomPromptRecord,
  type PaymentMethod,
  type ProFeatureKey,
  type ProUpgradeRequestRecord,
  type RegionCurrency,
  type UserWalletRecord,
} from '../lib/billingConfig';

export interface UpgradeModalTriggerContext {
  reason: 'manual' | 'INSUFFICIENT_CREDITS' | 'GUEST_LIMIT_REACHED' | 'PRO_REQUIRED';
  message?: string;
  required?: number;
  available?: number;
  featureKey?: ProFeatureKey;
  featureLabel?: string;
}

export interface BillingMetaUpdate {
  deducted?: number;
  creditsRemaining?: number | null;
  freeRemaining?: number;
  paidRemaining?: number;
  guestRemaining?: number;
}

interface WalletContextValue {
  wallet: UserWalletRecord | null;
  walletLoading: boolean;
  regionCurrency: RegionCurrency;
  detectedBy: string;
  guestRemaining: number;
  isPro: boolean;
  canUsePro: boolean;
  dailyClaimInfo: {
    eligible: boolean;
    granted: number;
    nextFree: number;
    msUntilNextClaim: number;
    atCap: boolean;
  };
  dailyBonusNotice: string | null;
  dismissDailyBonusNotice: () => void;
  upgradeRequests: ProUpgradeRequestRecord[];
  customPrompts: CustomPromptRecord[];
  upgradeModalOpen: boolean;
  upgradeContext: UpgradeModalTriggerContext;
  openUpgradeModal: (ctx?: Partial<UpgradeModalTriggerContext>) => void;
  closeUpgradeModal: () => void;
  hasFeature: (feature: ProFeatureKey) => boolean;
  requireProOrOpenModal: (feature: ProFeatureKey) => boolean;
  setRegionCurrency: (currency: RegionCurrency) => Promise<void>;
  claimDailyCredits: () => Promise<{ claimed: boolean; amount: number; reason?: string }>;
  submitUpgradeRequest: (input: {
    paymentMethod: PaymentMethod;
    referenceCode: string;
    currency?: RegionCurrency;
  }) => Promise<void>;
  adminReviewUpgradeRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    adminNote: string
  ) => Promise<void>;
  saveCustomPrompt: (input: {
    title: string;
    systemNote: string;
    starterText: string;
  }) => Promise<void>;
  deleteCustomPrompt: (id: string) => Promise<void>;
  getAuthHeaders: () => Promise<Record<string, string>>;
  syncBillingMeta: (meta?: BillingMetaUpdate | null) => void;
  handleAiBillingError: (
    status: number,
    payload: {
      code?: string;
      error?: string;
      required?: number;
      available?: number;
      guestRemaining?: number;
      feature?: string;
    }
  ) => boolean;
}

const WalletContext = createContext<WalletContextValue | null>(null);

function tsToIso(val: unknown, fallback = new Date().toISOString()): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return fallback;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady, isAdmin, profile } = useApp();

  const initialRegion = useMemo(
    () =>
      detectRegionCurrency({
        timezone: getBrowserTimezone(),
        locale: typeof navigator !== 'undefined' ? navigator.language : null,
      }),
    []
  );

  const [wallet, setWallet] = useState<UserWalletRecord | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [regionCurrency, setRegionCurrencyState] = useState<RegionCurrency>(initialRegion.currency);
  const [detectedBy, setDetectedBy] = useState<string>(initialRegion.detectedBy);
  const [manualRegionOverride, setManualRegionOverride] = useState(false);
  const [guestRemaining, setGuestRemaining] = useState<number>(WALLET_CONSTANTS.GUEST_FREE_ACTIONS);
  const [dailyBonusNotice, setDailyBonusNotice] = useState<string | null>(null);
  const [upgradeRequests, setUpgradeRequests] = useState<ProUpgradeRequestRecord[]>([]);
  const [customPrompts, setCustomPrompts] = useState<CustomPromptRecord[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeContext, setUpgradeContext] = useState<UpgradeModalTriggerContext>({
    reason: 'manual',
  });

  const initInFlightRef = useRef<string | null>(null);
  const autoClaimAttemptedRef = useRef<string | null>(null);

  // Fetch server-side geo detection once on mount
  useEffect(() => {
    let active = true;
    const tz = encodeURIComponent(getBrowserTimezone());
    const locale = encodeURIComponent(typeof navigator !== 'undefined' ? navigator.language : '');
    fetch(`/api/v1/billing/region?tz=${tz}&locale=${locale}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            currency?: RegionCurrency;
            detectedBy?: string;
            guestRemaining?: number;
          } | null
        ) => {
          if (!active || !data) return;
          if (typeof data.guestRemaining === 'number') {
            setGuestRemaining(Math.max(0, data.guestRemaining));
          }
          if (!manualRegionOverride && data.currency && (data.currency === 'NPR' || data.currency === 'USD')) {
            setRegionCurrencyState(data.currency);
            setDetectedBy(data.detectedBy || 'geo_ip');
          }
        }
      )
      .catch(() => {
        // Fallback silently to browser timezone detection
      });
    return () => {
      active = false;
    };
  }, [manualRegionOverride]);

  // Refine currency signal from user profile if signed in without wallet override yet
  useEffect(() => {
    if (!profile || manualRegionOverride || wallet) return;
    const detected = detectRegionCurrency({
      profileCountry: profile.country,
      visitorType: profile.visitorType,
      timezone: getBrowserTimezone(),
      locale: typeof navigator !== 'undefined' ? navigator.language : null,
    });
    if (detected.detectedBy === 'profile') {
      setRegionCurrencyState(detected.currency);
      setDetectedBy('profile');
    }
  }, [profile, manualRegionOverride, wallet]);

  // Subscribe to user_wallets/{uid}, auto-initialize 50 welcome credits, and auto-claim +10 daily credits
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setWallet(null);
      setWalletLoading(false);
      initInFlightRef.current = null;
      autoClaimAttemptedRef.current = null;
      return;
    }

    setWalletLoading(true);
    const walletRef = doc(db, 'user_wallets', user.uid);

    const unsub = onSnapshot(
      walletRef,
      async (snap) => {
        if (!snap.exists()) {
          if (initInFlightRef.current === user.uid) return;
          initInFlightRef.current = user.uid;
          try {
            const initialDetected = detectRegionCurrency({
              profileCountry: profile?.country,
              visitorType: profile?.visitorType,
              timezone: getBrowserTimezone(),
              locale: typeof navigator !== 'undefined' ? navigator.language : null,
            });
            await setDoc(walletRef, {
              user_id: user.uid,
              plan_tier: 'free',
              region_currency: initialDetected.currency,
              free_credits_balance: WALLET_CONSTANTS.WELCOME_CREDITS,
              paid_credits_balance: 0,
              credits_balance: WALLET_CONSTANTS.WELCOME_CREDITS,
              last_daily_claim: serverTimestamp(),
              subscription_expires_at: null,
              payment_provider: 'none',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setDailyBonusNotice(
              `Welcome! ${WALLET_CONSTANTS.WELCOME_CREDITS} free AI credits have been added to your wallet.`
            );
          } catch (err) {
            console.warn('Wallet initialization skipped/deferred:', err);
          } finally {
            setWalletLoading(false);
          }
          return;
        }

        const raw = snap.data();
        const freeBal = Math.max(0, Number(raw.free_credits_balance ?? 0));
        const paidBal = Math.max(0, Number(raw.paid_credits_balance ?? 0));
        const parsed: UserWalletRecord = {
          user_id: String(raw.user_id || user.uid),
          plan_tier: raw.plan_tier === 'pro' ? 'pro' : 'free',
          region_currency: raw.region_currency === 'NPR' ? 'NPR' : 'USD',
          free_credits_balance: freeBal,
          paid_credits_balance: paidBal,
          credits_balance: Number(raw.credits_balance ?? freeBal + paidBal),
          last_daily_claim_iso: tsToIso(raw.last_daily_claim),
          subscription_expires_at_iso: raw.subscription_expires_at
            ? tsToIso(raw.subscription_expires_at)
            : null,
          payment_provider: (raw.payment_provider || 'none') as UserWalletRecord['payment_provider'],
          createdAtIso: tsToIso(raw.createdAt),
          updatedAtIso: tsToIso(raw.updatedAt),
        };
        setWallet(parsed);
        setWalletLoading(false);
        if (!manualRegionOverride) {
          setRegionCurrencyState(parsed.region_currency);
        }

        // Auto-claim +10 daily login bonus once per 24h on login (capped at 100 free bucket)
        const claimKey = `${user.uid}:${parsed.last_daily_claim_iso}`;
        if (autoClaimAttemptedRef.current !== claimKey && raw.last_daily_claim) {
          const claimCheck = computeDailyClaim(freeBal, Date.parse(parsed.last_daily_claim_iso));
          if (claimCheck.eligible && claimCheck.granted > 0) {
            autoClaimAttemptedRef.current = claimKey;
            try {
              await updateDoc(walletRef, {
                free_credits_balance: claimCheck.nextFree,
                credits_balance: claimCheck.nextFree + paidBal,
                last_daily_claim: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              setDailyBonusNotice(
                `+${claimCheck.granted} daily login AI credits claimed (${claimCheck.nextFree}/${WALLET_CONSTANTS.FREE_BUCKET_CAP} free bucket).`
              );
            } catch {
              // Ignore server clock skew silently; user can still press Claim +10 manually
            }
          }
        }
      },
      (err) => {
        setWalletLoading(false);
        handleFirestoreError(err, OperationType.GET, `user_wallets/${user.uid}`);
      }
    );

    return () => unsub();
  }, [authReady, user, profile?.country, profile?.visitorType, manualRegionOverride]);

  // Subscribe to pro_upgrade_requests (admin sees all pending/recent, regular user sees own)
  useEffect(() => {
    if (!authReady || !user) {
      setUpgradeRequests([]);
      return;
    }

    const reqQuery = isAdmin
      ? query(collection(db, 'pro_upgrade_requests'), limit(50))
      : query(
          collection(db, 'pro_upgrade_requests'),
          where('user_id', '==', user.uid),
          limit(20)
        );

    const unsub = onSnapshot(
      reqQuery,
      (snap) => {
        const list: ProUpgradeRequestRecord[] = snap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              user_id: String(r.user_id || ''),
              user_email: String(r.user_email || ''),
              display_name: String(r.display_name || 'Traveler'),
              region_currency: (r.region_currency === 'NPR' ? 'NPR' : 'USD') as RegionCurrency,
              amount_minor: Number(r.amount_minor ?? 0),
              payment_method: (r.payment_method || 'qr_manual') as PaymentMethod,
              reference_code: String(r.reference_code || ''),
              status: (r.status || 'pending') as ProUpgradeRequestRecord['status'],
              admin_note: String(r.admin_note || ''),
              createdAtIso: tsToIso(r.createdAt),
              updatedAtIso: tsToIso(r.updatedAt),
            };
          })
          .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
        setUpgradeRequests(list);
      },
      (err) => {
        console.warn('Upgrade requests listener error:', err.message);
      }
    );

    return () => unsub();
  }, [authReady, user, isAdmin]);

  // Subscribe to user's own custom_prompts (Pro-saved personas)
  useEffect(() => {
    if (!authReady || !user) {
      setCustomPrompts([]);
      return;
    }

    const q = query(
      collection(db, 'custom_prompts'),
      where('owner_id', '==', user.uid),
      limit(30)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: CustomPromptRecord[] = snap.docs
          .map((d) => {
            const r = d.data();
            return {
              id: d.id,
              owner_id: String(r.owner_id || ''),
              title: String(r.title || ''),
              system_note: String(r.system_note || ''),
              starter_text: String(r.starter_text || ''),
              createdAtIso: tsToIso(r.createdAt),
            };
          })
          .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
        setCustomPrompts(items);
      },
      (err) => {
        console.warn('Custom prompts listener error:', err.message);
      }
    );

    return () => unsub();
  }, [authReady, user]);

  const isPro = useMemo(
    () => isSubscriptionActive(wallet?.plan_tier, wallet?.subscription_expires_at_iso),
    [wallet?.plan_tier, wallet?.subscription_expires_at_iso]
  );

  const canUsePro = isPro || isAdmin;

  const dailyClaimInfo = useMemo(() => {
    if (!wallet) {
      return {
        eligible: false,
        granted: 0,
        nextFree: 0,
        msUntilNextClaim: WALLET_CONSTANTS.DAILY_COOLDOWN_MS,
        atCap: false,
      };
    }
    return computeDailyClaim(
      wallet.free_credits_balance,
      Date.parse(wallet.last_daily_claim_iso)
    );
  }, [wallet]);

  const openUpgradeModal = useCallback((ctx?: Partial<UpgradeModalTriggerContext>) => {
    setUpgradeContext({
      reason: ctx?.reason || 'manual',
      message: ctx?.message,
      required: ctx?.required,
      available: ctx?.available,
      featureKey: ctx?.featureKey,
      featureLabel: ctx?.featureLabel,
    });
    setUpgradeModalOpen(true);
  }, []);

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
  }, []);

  const hasFeature = useCallback(
    (_feature: ProFeatureKey) => canUsePro,
    [canUsePro]
  );

  const requireProOrOpenModal = useCallback(
    (feature: ProFeatureKey) => {
      if (canUsePro) return true;
      const meta = PRO_FEATURE_META[feature];
      openUpgradeModal({
        reason: 'PRO_REQUIRED',
        featureKey: feature,
        featureLabel: meta.label,
        message: `${meta.label} is included in the Pro Companion plan along with 2,500 monthly AI credits.`,
      });
      return false;
    },
    [canUsePro, openUpgradeModal]
  );

  const setRegionCurrency = useCallback(
    async (currency: RegionCurrency) => {
      setManualRegionOverride(true);
      setRegionCurrencyState(currency);
      setDetectedBy('manual');
      if (user && wallet) {
        try {
          await updateDoc(doc(db, 'user_wallets', user.uid), {
            region_currency: currency,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Could not persist currency preference:', err);
        }
      }
    },
    [user, wallet]
  );

  const claimDailyCredits = useCallback(async () => {
    if (!user || !wallet) {
      return { claimed: false, amount: 0, reason: 'Sign in to claim daily credits.' };
    }
    const check = computeDailyClaim(
      wallet.free_credits_balance,
      Date.parse(wallet.last_daily_claim_iso)
    );
    if (!check.eligible) {
      const hoursLeft = Math.max(1, Math.ceil(check.msUntilNextClaim / (60 * 60 * 1000)));
      return {
        claimed: false,
        amount: 0,
        reason: `Next +${WALLET_CONSTANTS.DAILY_LOGIN_CREDITS} daily bonus unlocks in ~${hoursLeft}h.`,
      };
    }
    if (check.atCap || check.granted <= 0) {
      return {
        claimed: false,
        amount: 0,
        reason: `Your free credit bucket is already at the ${WALLET_CONSTANTS.FREE_BUCKET_CAP}-credit cap.`,
      };
    }

    await updateDoc(doc(db, 'user_wallets', user.uid), {
      free_credits_balance: check.nextFree,
      credits_balance: check.nextFree + wallet.paid_credits_balance,
      last_daily_claim: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setDailyBonusNotice(
      `+${check.granted} daily login AI credits claimed (${check.nextFree}/${WALLET_CONSTANTS.FREE_BUCKET_CAP} free bucket).`
    );
    return { claimed: true, amount: check.granted };
  }, [user, wallet]);

  const submitUpgradeRequest = useCallback(
    async (input: {
      paymentMethod: PaymentMethod;
      referenceCode: string;
      currency?: RegionCurrency;
    }) => {
      if (!user || !user.email) {
        throw new Error('Please sign in with Google before submitting a payment reference.');
      }
      const trimmedRef = input.referenceCode.trim();
      if (trimmedRef.length < 3 || trimmedRef.length > 120) {
        throw new Error('Please enter a reference or transaction code (3–120 characters).');
      }
      const curr = input.currency || regionCurrency;
      const plan = PRO_PRICING[curr];
      const reqId = makeDocId('proreq');

      // Ensure caller wallet exists so admin approval always updates a valid doc
      const walletRef = doc(db, 'user_wallets', user.uid);
      const walletSnap = await getDoc(walletRef);
      if (!walletSnap.exists()) {
        await setDoc(walletRef, {
          user_id: user.uid,
          plan_tier: 'free',
          region_currency: curr,
          free_credits_balance: WALLET_CONSTANTS.WELCOME_CREDITS,
          paid_credits_balance: 0,
          credits_balance: WALLET_CONSTANTS.WELCOME_CREDITS,
          last_daily_claim: serverTimestamp(),
          subscription_expires_at: null,
          payment_provider: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(doc(db, 'pro_upgrade_requests', reqId), {
        user_id: user.uid,
        user_email: user.email,
        display_name: (profile?.displayName || user.displayName || 'Traveler').slice(0, 100),
        region_currency: curr,
        amount_minor: plan.amountMinor,
        payment_method: input.paymentMethod,
        reference_code: trimmedRef,
        status: 'pending',
        admin_note: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [user, profile?.displayName, regionCurrency]
  );

  const adminReviewUpgradeRequest = useCallback(
    async (requestId: string, decision: 'approved' | 'rejected', adminNote: string) => {
      if (!user || !isAdmin) {
        throw new Error('Admin privileges required.');
      }
      const target = upgradeRequests.find((r) => r.id === requestId);
      if (!target) {
        throw new Error('Upgrade request not found.');
      }

      const safeNote = adminNote.trim().slice(0, 400);
      await updateDoc(doc(db, 'pro_upgrade_requests', requestId), {
        status: decision,
        admin_note: safeNote,
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        const walletRef = doc(db, 'user_wallets', target.user_id);
        const walletSnap = await getDoc(walletRef);
        if (!walletSnap.exists()) {
          throw new Error(
            'Target user wallet document does not exist yet. Ask the user to sign in once so their wallet initializes.'
          );
        }
        const raw = walletSnap.data();
        const prevFree = Math.max(0, Number(raw.free_credits_balance ?? 0));
        const prevPaid = Math.max(0, Number(raw.paid_credits_balance ?? 0));
        const nextPaid = prevPaid + WALLET_CONSTANTS.PRO_MONTHLY_CREDITS;
        const baseExpiryMs =
          raw.subscription_expires_at &&
          typeof raw.subscription_expires_at.toDate === 'function' &&
          raw.subscription_expires_at.toDate().getTime() > Date.now()
            ? raw.subscription_expires_at.toDate().getTime()
            : Date.now();
        const nextExpiry = Timestamp.fromDate(
          new Date(baseExpiryMs + WALLET_CONSTANTS.PRO_DURATION_DAYS * 24 * 60 * 60 * 1000)
        );

        await updateDoc(walletRef, {
          plan_tier: 'pro',
          region_currency: target.region_currency,
          paid_credits_balance: nextPaid,
          credits_balance: prevFree + nextPaid,
          subscription_expires_at: nextExpiry,
          payment_provider: target.payment_method,
          updatedAt: serverTimestamp(),
        });
      }

      // Immutable admin audit log entry
      const logId = makeDocId('audit');
      await setDoc(doc(db, 'auditLogs', logId), {
        actorId: user.uid,
        action: decision === 'approved' ? 'approve_pro_upgrade' : 'reject_pro_upgrade',
        targetCollection: 'pro_upgrade_requests',
        targetId: requestId,
        summary: `${decision === 'approved' ? 'Approved' : 'Rejected'} Pro request (${target.region_currency} via ${target.payment_method}) for ${target.user_email} [ref: ${target.reference_code}]`.slice(
          0,
          400
        ),
        createdAt: serverTimestamp(),
      });
    },
    [user, isAdmin, upgradeRequests]
  );

  const saveCustomPrompt = useCallback(
    async (input: { title: string; systemNote: string; starterText: string }) => {
      if (!user) throw new Error('Sign in required.');
      if (!canUsePro) {
        requireProOrOpenModal('custom_prompts');
        throw new Error('Saved custom prompts require an active Pro plan.');
      }
      const title = input.title.trim().slice(0, 80);
      const systemNote = input.systemNote.trim().slice(0, 600);
      const starterText = input.starterText.trim().slice(0, 400);
      if (title.length < 2) throw new Error('Title must be at least 2 characters.');
      if (systemNote.length < 5) throw new Error('Style note must be at least 5 characters.');

      const id = makeDocId('prompt');
      await setDoc(doc(db, 'custom_prompts', id), {
        owner_id: user.uid,
        title,
        system_note: systemNote,
        starter_text: starterText,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    },
    [user, canUsePro, requireProOrOpenModal]
  );

  const deleteCustomPrompt = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'custom_prompts', id));
  }, []);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    const tz = getBrowserTimezone();
    if (tz) headers['X-User-Timezone'] = tz;
    if (user) {
      try {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Proceed without token if refresh failed
      }
    }
    return headers;
  }, [user]);

  const syncBillingMeta = useCallback((meta?: BillingMetaUpdate | null) => {
    if (!meta) return;
    if (typeof meta.guestRemaining === 'number') {
      setGuestRemaining(Math.max(0, meta.guestRemaining));
    }
  }, []);

  const handleAiBillingError = useCallback(
    (
      status: number,
      payload: {
        code?: string;
        error?: string;
        required?: number;
        available?: number;
        guestRemaining?: number;
        feature?: string;
      }
    ): boolean => {
      if (typeof payload.guestRemaining === 'number') {
        setGuestRemaining(Math.max(0, payload.guestRemaining));
      }
      if (
        status === 402 ||
        payload.code === 'INSUFFICIENT_CREDITS' ||
        payload.code === 'GUEST_LIMIT_REACHED' ||
        payload.code === 'PRO_REQUIRED'
      ) {
        const reason =
          payload.code === 'GUEST_LIMIT_REACHED' ||
          payload.code === 'PRO_REQUIRED' ||
          payload.code === 'INSUFFICIENT_CREDITS'
            ? payload.code
            : 'INSUFFICIENT_CREDITS';
        openUpgradeModal({
          reason,
          message: payload.error,
          required: payload.required,
          available: payload.available,
          featureLabel: payload.feature,
        });
        return true;
      }
      return false;
    },
    [openUpgradeModal]
  );

  const dismissDailyBonusNotice = useCallback(() => setDailyBonusNotice(null), []);

  const value = useMemo<WalletContextValue>(
    () => ({
      wallet,
      walletLoading,
      regionCurrency,
      detectedBy,
      guestRemaining,
      isPro,
      canUsePro,
      dailyClaimInfo,
      dailyBonusNotice,
      dismissDailyBonusNotice,
      upgradeRequests,
      customPrompts,
      upgradeModalOpen,
      upgradeContext,
      openUpgradeModal,
      closeUpgradeModal,
      hasFeature,
      requireProOrOpenModal,
      setRegionCurrency,
      claimDailyCredits,
      submitUpgradeRequest,
      adminReviewUpgradeRequest,
      saveCustomPrompt,
      deleteCustomPrompt,
      getAuthHeaders,
      syncBillingMeta,
      handleAiBillingError,
    }),
    [
      wallet,
      walletLoading,
      regionCurrency,
      detectedBy,
      guestRemaining,
      isPro,
      canUsePro,
      dailyClaimInfo,
      dailyBonusNotice,
      dismissDailyBonusNotice,
      upgradeRequests,
      customPrompts,
      upgradeModalOpen,
      upgradeContext,
      openUpgradeModal,
      closeUpgradeModal,
      hasFeature,
      requireProOrOpenModal,
      setRegionCurrency,
      claimDailyCredits,
      submitUpgradeRequest,
      adminReviewUpgradeRequest,
      saveCustomPrompt,
      deleteCustomPrompt,
      getAuthHeaders,
      syncBillingMeta,
      handleAiBillingError,
    ]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallet must be used inside a WalletProvider');
  }
  return ctx;
}
