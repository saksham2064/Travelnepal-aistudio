export type PlanTier = 'free' | 'pro';
export type RegionCurrency = 'NPR' | 'USD';
export type PaymentMethod = 'qr_manual' | 'esewa' | 'khalti' | 'stripe';

export type CreditActionTier = 'standard' | 'advanced' | 'heavy';

export const CREDIT_COSTS = {
  LOCAL_OLLAMA: 0,
  STANDARD_ASSISTANT: 1,
  STANDARD_RECOMMENDATION: 1,
  STANDARD_REGENERATE_DAY: 1,
  ADVANCED_FULL_ITINERARY: 3,
  HEAVY_FILE_ANALYSIS: 5,
} as const;

export const WALLET_CONSTANTS = {
  WELCOME_CREDITS: 50,
  DAILY_LOGIN_CREDITS: 10,
  FREE_BUCKET_CAP: 100,
  DAILY_COOLDOWN_MS: 24 * 60 * 60 * 1000,
  PRO_MONTHLY_CREDITS: 2500,
  PRO_DURATION_DAYS: 30,
  GUEST_FREE_ACTIONS: 3,
} as const;

export const PRO_PRICING: Record<
  RegionCurrency,
  {
    currency: RegionCurrency;
    regionLabel: string;
    amountDisplay: string;
    amountMinor: number;
    cadence: string;
    paymentNote: string;
  }
> = {
  NPR: {
    currency: 'NPR',
    regionLabel: 'Nepal',
    amountDisplay: 'NPR 449',
    amountMinor: 449,
    cadence: '/ month',
    paymentNote: 'Pay by scanning the QR image (Fonepay / eSewa / Khalti)',
  },
  USD: {
    currency: 'USD',
    regionLabel: 'International',
    amountDisplay: '$19.99',
    amountMinor: 1999,
    cadence: 'USD / month',
    paymentNote: 'Pay by scanning the QR image',
  },
};

export type ProFeatureKey =
  | 'priority_routing'
  | 'file_upload'
  | 'export_pdf_md'
  | 'custom_prompts';

export const PRO_FEATURE_META: Record<
  ProFeatureKey,
  { label: string; shortDescription: string }
> = {
  priority_routing: {
    label: 'Priority AI Model Routing',
    shortDescription: 'Routes your itinerary & chat queries to our primary flagship model first with higher reasoning quality.',
  },
  file_upload: {
    label: 'File & Bulk Notes Upload (5 cr)',
    shortDescription: 'Upload .txt, .md, .csv, or .json travel notes, packing lists, or draft schedules for structured AI analysis.',
  },
  export_pdf_md: {
    label: 'Export to Markdown & PDF',
    shortDescription: 'Download clean Markdown files or print-ready PDF copies of AI itineraries and assistant answers.',
  },
  custom_prompts: {
    label: 'Saved Custom Prompts & Personas',
    shortDescription: 'Create reusable travel personas (e.g. Solo Trekker, Family Planner) synced to your account.',
  },
};

export interface UserWalletRecord {
  user_id: string;
  plan_tier: PlanTier;
  region_currency: RegionCurrency;
  free_credits_balance: number;
  paid_credits_balance: number;
  credits_balance: number;
  last_daily_claim_iso: string;
  subscription_expires_at_iso: string | null;
  payment_provider: 'none' | PaymentMethod;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProUpgradeRequestRecord {
  id: string;
  user_id: string;
  user_email: string;
  display_name: string;
  region_currency: RegionCurrency;
  amount_minor: number;
  payment_method: PaymentMethod;
  reference_code: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface CustomPromptRecord {
  id: string;
  owner_id: string;
  title: string;
  system_note: string;
  starter_text: string;
  createdAtIso: string;
}

export const SAMPLE_QR_IMAGE_PATH = '/src/assets/images/sample_payment_qr_1796481153097.jpg';

export function isSubscriptionActive(
  planTier: PlanTier | undefined,
  expiresAtIso: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (planTier !== 'pro') return false;
  if (!expiresAtIso) return true;
  const parsed = Date.parse(expiresAtIso);
  if (!Number.isFinite(parsed)) return false;
  return parsed > nowMs;
}

export function computeBucketDeduction(
  freeBalance: number,
  paidBalance: number,
  cost: number
): { ok: true; nextFree: number; nextPaid: number; nextTotal: number; fromFree: number; fromPaid: number } | { ok: false; available: number } {
  const safeFree = Math.max(0, Math.floor(freeBalance));
  const safePaid = Math.max(0, Math.floor(paidBalance));
  const safeCost = Math.max(0, Math.floor(cost));
  const available = safeFree + safePaid;

  if (available < safeCost) {
    return { ok: false, available };
  }

  // Spend free bucket first so paid monthly Pro credits last longer
  const fromFree = Math.min(safeFree, safeCost);
  const fromPaid = safeCost - fromFree;
  const nextFree = safeFree - fromFree;
  const nextPaid = safePaid - fromPaid;

  return {
    ok: true,
    nextFree,
    nextPaid,
    nextTotal: nextFree + nextPaid,
    fromFree,
    fromPaid,
  };
}

export function computeDailyClaim(
  currentFreeBalance: number,
  lastClaimMs: number,
  nowMs = Date.now()
): {
  eligible: boolean;
  granted: number;
  nextFree: number;
  msUntilNextClaim: number;
  atCap: boolean;
} {
  const safeFree = Math.max(0, Math.min(WALLET_CONSTANTS.FREE_BUCKET_CAP, Math.floor(currentFreeBalance)));
  const elapsed = nowMs - lastClaimMs;
  if (elapsed < WALLET_CONSTANTS.DAILY_COOLDOWN_MS) {
    return {
      eligible: false,
      granted: 0,
      nextFree: safeFree,
      msUntilNextClaim: WALLET_CONSTANTS.DAILY_COOLDOWN_MS - elapsed,
      atCap: safeFree >= WALLET_CONSTANTS.FREE_BUCKET_CAP,
    };
  }
  const headroom = Math.max(0, WALLET_CONSTANTS.FREE_BUCKET_CAP - safeFree);
  const granted = Math.min(WALLET_CONSTANTS.DAILY_LOGIN_CREDITS, headroom);
  return {
    eligible: true,
    granted,
    nextFree: safeFree + granted,
    msUntilNextClaim: 0,
    atCap: headroom === 0,
  };
}

export function detectRegionCurrency(signals: {
  profileCountry?: string | null;
  visitorType?: string | null;
  countryHeader?: string | null;
  timezone?: string | null;
  locale?: string | null;
}): { currency: RegionCurrency; detectedBy: string } {
  if (signals.visitorType === 'domestic') {
    return { currency: 'NPR', detectedBy: 'profile' };
  }
  if (signals.profileCountry && /\bnepal\b|^np$/i.test(signals.profileCountry.trim())) {
    return { currency: 'NPR', detectedBy: 'profile' };
  }
  if (signals.countryHeader && signals.countryHeader.trim().toUpperCase() === 'NP') {
    return { currency: 'NPR', detectedBy: 'geo_ip' };
  }
  if (signals.timezone && /asia\/kathmandu|asia\/katmandu/i.test(signals.timezone.trim())) {
    return { currency: 'NPR', detectedBy: 'timezone' };
  }
  if (signals.locale && /\bne(-np)?\b|-np\b/i.test(signals.locale.trim())) {
    return { currency: 'NPR', detectedBy: 'locale' };
  }
  return { currency: 'USD', detectedBy: 'default_international' };
}
