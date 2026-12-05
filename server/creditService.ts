import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type express from 'express';
import {
  WALLET_CONSTANTS,
  computeBucketDeduction,
  detectRegionCurrency,
  isSubscriptionActive,
  type PlanTier,
  type RegionCurrency,
} from '../src/lib/billingConfig.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigFile {
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfig: FirebaseConfigFile = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../firebase-applet-config.json'), 'utf-8')
);

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';
const BOOTSTRAP_ADMIN_EMAIL = 'sakshampaudel58@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

// Cached Google public X.509 certificates for RS256 Firebase ID token verification (requires zero IAM)
let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase token signing keys (HTTP ${res.status})`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, Number(maxAgeMatch[1]))) : 3600;
  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = certs;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

function base64UrlToBuffer(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  idToken: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseCaller> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = base64UrlToBuffer(sigB64);
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Invalid authentication token signature.');
  }

  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf-8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${PROJECT_ID}`;
  if (payload.aud !== PROJECT_ID || payload.iss !== expectedIssuer) {
    throw new Error('Token audience or issuer mismatch.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please refresh the page.');
  }
  if (payload.iat && payload.iat > nowSec + 300) {
    throw new Error('Authentication token issued in the future.');
  }
  const uid = payload.sub || '';
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
    throw new Error('Invalid authenticated user identifier.');
  }

  const email = String(payload.email || '');
  const emailVerified = Boolean(payload.email_verified);
  return {
    uid,
    email,
    emailVerified,
    isAdmin: emailVerified && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
    idToken,
  };
}

export function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 20 ? token : null;
}

// Guest Trial Allowance Tracker (3 free AI actions per 24h window per guest key)
interface GuestEntry {
  used: number;
  resetAt: number;
}

export function createGuestTracker(limit: number = WALLET_CONSTANTS.GUEST_FREE_ACTIONS) {
  const store = new Map<string, GuestEntry>();
  const WINDOW_MS = 24 * 60 * 60 * 1000;
  const MAX_ENTRIES = 5000;

  const getKeyEntry = (key: string, now = Date.now()): GuestEntry => {
    const existing = store.get(key);
    if (!existing || now >= existing.resetAt) {
      if (store.size >= MAX_ENTRIES) {
        const oldestKey = store.keys().next().value;
        if (oldestKey) store.delete(oldestKey);
      }
      const fresh = { used: 0, resetAt: now + WINDOW_MS };
      store.set(key, fresh);
      return fresh;
    }
    return existing;
  };

  return {
    peek(key: string, now = Date.now()) {
      const entry = getKeyEntry(key, now);
      return {
        used: entry.used,
        limit,
        remaining: Math.max(0, limit - entry.used),
        allowed: entry.used < limit,
      };
    },
    consume(key: string, now = Date.now()) {
      const entry = getKeyEntry(key, now);
      entry.used = Math.min(limit, entry.used + 1);
      store.set(key, entry);
      return {
        used: entry.used,
        limit,
        remaining: Math.max(0, limit - entry.used),
      };
    },
  };
}

export const guestAllowanceTracker = createGuestTracker(WALLET_CONSTANTS.GUEST_FREE_ACTIONS);

function getGuestKey(req: express.Request): string {
  const rawIp =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0]
      : req.ip) || 'unknown';
  return crypto.createHash('sha256').update(rawIp.trim()).digest('hex').slice(0, 32);
}

export function getGuestRemaining(req: express.Request): number {
  return guestAllowanceTracker.peek(getGuestKey(req)).remaining;
}

// Firestore REST API helpers using the caller's own verified Firebase ID token.
// Enforces firestore.rules natively with zero extra IAM roles needed.
interface FirestoreRestDoc {
  name?: string;
  updateTime?: string;
  fields?: Record<string, {
    stringValue?: string;
    integerValue?: string;
    timestampValue?: string;
    nullValue?: null;
  }>;
}

export interface ServerWalletSnapshot {
  user_id: string;
  plan_tier: PlanTier;
  region_currency: RegionCurrency;
  free_credits_balance: number;
  paid_credits_balance: number;
  credits_balance: number;
  last_daily_claim_iso: string;
  subscription_expires_at_iso: string | null;
  payment_provider: string;
  isProActive: boolean;
  updateTime: string;
}

const FIRESTORE_DOC_ROOT = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const FIRESTORE_BASE_URL = `https://firestore.googleapis.com/v1/${FIRESTORE_DOC_ROOT}`;

function parseWalletDoc(doc: FirestoreRestDoc, fallbackUid: string): ServerWalletSnapshot {
  const f = doc.fields || {};
  const plan_tier: PlanTier = f.plan_tier?.stringValue === 'pro' ? 'pro' : 'free';
  const region_currency: RegionCurrency = f.region_currency?.stringValue === 'NPR' ? 'NPR' : 'USD';
  const free_credits_balance = Number(f.free_credits_balance?.integerValue ?? 0);
  const paid_credits_balance = Number(f.paid_credits_balance?.integerValue ?? 0);
  const credits_balance = Number(
    f.credits_balance?.integerValue ?? free_credits_balance + paid_credits_balance
  );
  const last_daily_claim_iso = f.last_daily_claim?.timestampValue || new Date().toISOString();
  const subscription_expires_at_iso = f.subscription_expires_at?.timestampValue || null;
  const payment_provider = f.payment_provider?.stringValue || 'none';

  return {
    user_id: f.user_id?.stringValue || fallbackUid,
    plan_tier,
    region_currency,
    free_credits_balance,
    paid_credits_balance,
    credits_balance,
    last_daily_claim_iso,
    subscription_expires_at_iso,
    payment_provider,
    isProActive: isSubscriptionActive(plan_tier, subscription_expires_at_iso),
    updateTime: doc.updateTime || '',
  };
}

async function fetchWalletRest(uid: string, idToken: string): Promise<ServerWalletSnapshot | null> {
  const res = await fetch(`${FIRESTORE_BASE_URL}/user_wallets/${encodeURIComponent(uid)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Wallet lookup failed (HTTP ${res.status}): ${text.slice(0, 120)}`);
  }
  const doc = (await res.json()) as FirestoreRestDoc;
  return parseWalletDoc(doc, uid);
}

async function initWalletRest(
  uid: string,
  idToken: string,
  currency: RegionCurrency
): Promise<ServerWalletSnapshot> {
  const docName = `${FIRESTORE_DOC_ROOT}/user_wallets/${uid}`;
  const commitRes = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          currentDocument: { exists: false },
          update: {
            name: docName,
            fields: {
              user_id: { stringValue: uid },
              plan_tier: { stringValue: 'free' },
              region_currency: { stringValue: currency },
              free_credits_balance: { integerValue: String(WALLET_CONSTANTS.WELCOME_CREDITS) },
              paid_credits_balance: { integerValue: '0' },
              credits_balance: { integerValue: String(WALLET_CONSTANTS.WELCOME_CREDITS) },
              subscription_expires_at: { nullValue: null },
              payment_provider: { stringValue: 'none' },
            },
          },
          updateTransforms: [
            { fieldPath: 'last_daily_claim', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
        },
      ],
    }),
  });

  // Ignore already-exists race condition and fetch fresh doc
  if (!commitRes.ok && commitRes.status !== 409 && commitRes.status !== 400) {
    const errText = await commitRes.text().catch(() => '');
    throw new Error(`Unable to initialize user wallet (HTTP ${commitRes.status}): ${errText.slice(0, 120)}`);
  }

  const fetched = await fetchWalletRest(uid, idToken);
  if (!fetched) {
    throw new Error('Wallet initialization succeeded but could not be read back.');
  }
  return fetched;
}

async function deductWalletRestAtomic(
  uid: string,
  idToken: string,
  cost: number,
  initialSnapshot: ServerWalletSnapshot
): Promise<{
  free_credits_balance: number;
  paid_credits_balance: number;
  credits_balance: number;
  deducted: number;
}> {
  let snapshot: ServerWalletSnapshot | null = initialSnapshot;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!snapshot) {
      throw new Error('Wallet no longer found during credit deduction.');
    }
    const calc = computeBucketDeduction(
      snapshot.free_credits_balance,
      snapshot.paid_credits_balance,
      cost
    );
    if (!calc.ok) {
      throw new Error('Insufficient credits at deduction commit time.');
    }

    const docName = `${FIRESTORE_DOC_ROOT}/user_wallets/${uid}`;
    const res = await fetch(`${FIRESTORE_BASE_URL}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        writes: [
          {
            currentDocument: snapshot.updateTime
              ? { updateTime: snapshot.updateTime }
              : { exists: true },
            updateMask: {
              fieldPaths: ['free_credits_balance', 'paid_credits_balance', 'credits_balance'],
            },
            update: {
              name: docName,
              fields: {
                free_credits_balance: { integerValue: String(calc.nextFree) },
                paid_credits_balance: { integerValue: String(calc.nextPaid) },
                credits_balance: { integerValue: String(calc.nextTotal) },
              },
            },
            updateTransforms: [
              { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });

    if (res.ok) {
      return {
        free_credits_balance: calc.nextFree,
        paid_credits_balance: calc.nextPaid,
        credits_balance: calc.nextTotal,
        deducted: cost,
      };
    }

    // Retry once on optimistic concurrency conflict
    if ((res.status === 400 || res.status === 409) && attempt === 0) {
      snapshot = await fetchWalletRest(uid, idToken);
      continue;
    }

    const txt = await res.text().catch(() => '');
    throw new Error(`Atomic credit deduction failed (HTTP ${res.status}): ${txt.slice(0, 120)}`);
  }

  throw new Error('Credit deduction conflict; please retry.');
}

export interface CreditGateSuccess {
  ok: true;
  mode: 'free_local_ollama' | 'guest' | 'authenticated';
  cost: number;
  isPro: boolean;
  priorityActive: boolean;
  uid?: string;
  remainingBefore: number;
  commit: () => Promise<{
    deducted: number;
    creditsRemaining: number | null;
    freeRemaining?: number;
    paidRemaining?: number;
    guestRemaining?: number;
  }>;
}

export interface CreditGateDenied {
  ok: false;
  status: 401 | 402 | 403;
  code: 'AUTH_INVALID' | 'GUEST_LIMIT_REACHED' | 'INSUFFICIENT_CREDITS' | 'PRO_REQUIRED';
  message: string;
  required: number;
  available: number;
  guestRemaining?: number;
  feature?: string;
}

export type CreditGateResult = CreditGateSuccess | CreditGateDenied;

/**
 * Reusable AI Credit & Pro Feature Pre-Check Helper.
 * Call BEFORE running an AI model; invoke `gate.commit()` ONLY AFTER the AI call succeeds.
 */
export async function checkAiCreditAccess(
  req: express.Request,
  options: {
    cost: 0 | 1 | 3 | 5;
    bypassForLocalOllama?: boolean;
    requirePro?: boolean;
    requestPriority?: boolean;
    featureName?: string;
  }
): Promise<CreditGateResult> {
  // Local Ollama stays 100% free (0 credits)
  if (options.bypassForLocalOllama || options.cost === 0) {
    return {
      ok: true,
      mode: 'free_local_ollama',
      cost: 0,
      isPro: false,
      priorityActive: false,
      remainingBefore: Number.MAX_SAFE_INTEGER,
      commit: async () => ({ deducted: 0, creditsRemaining: null }),
    };
  }

  const bearerToken = extractBearerToken(req);

  // Guest visitor path (3 free guest AI actions)
  if (!bearerToken) {
    const guestKey = getGuestKey(req);
    const status = guestAllowanceTracker.peek(guestKey);

    if (options.requirePro) {
      return {
        ok: false,
        status: 402,
        code: 'PRO_REQUIRED',
        feature: options.featureName,
        required: options.cost,
        available: status.remaining,
        guestRemaining: status.remaining,
        message: `${options.featureName || 'This feature'} is available on the Pro plan. Sign in to view NPR 449 / $19.99 Pro options.`,
      };
    }

    if (!status.allowed) {
      return {
        ok: false,
        status: 402,
        code: 'GUEST_LIMIT_REACHED',
        required: options.cost,
        available: 0,
        guestRemaining: 0,
        message: `You have used all ${WALLET_CONSTANTS.GUEST_FREE_ACTIONS} free guest AI actions. Sign in with Google to receive ${WALLET_CONSTANTS.WELCOME_CREDITS} free welcome credits.`,
      };
    }

    return {
      ok: true,
      mode: 'guest',
      cost: options.cost,
      isPro: false,
      priorityActive: false,
      remainingBefore: status.remaining,
      commit: async () => {
        const after = guestAllowanceTracker.consume(guestKey);
        return {
          deducted: 0,
          creditsRemaining: null,
          guestRemaining: after.remaining,
        };
      },
    };
  }

  // Signed-in Firebase user path
  let caller: VerifiedFirebaseCaller;
  try {
    caller = await verifyFirebaseIdToken(bearerToken);
  } catch (err) {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_INVALID',
      required: options.cost,
      available: 0,
      message: err instanceof Error ? err.message : 'Invalid authentication session. Please sign in again.',
    };
  }

  if (!caller.emailVerified) {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_INVALID',
      required: options.cost,
      available: 0,
      message: 'Please sign in with a verified email account to use AI credits.',
    };
  }

  const countryHeader =
    (typeof req.headers['x-appengine-country'] === 'string' && req.headers['x-appengine-country']) ||
    (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
    (typeof req.headers['x-vercel-ip-country'] === 'string' && req.headers['x-vercel-ip-country']) ||
    null;
  const detected = detectRegionCurrency({
    countryHeader,
    locale: typeof req.headers['accept-language'] === 'string' ? req.headers['accept-language'] : null,
    timezone: typeof req.headers['x-user-timezone'] === 'string' ? req.headers['x-user-timezone'] : null,
  });

  let wallet = await fetchWalletRest(caller.uid, caller.idToken);
  if (!wallet) {
    wallet = await initWalletRest(caller.uid, caller.idToken, detected.currency);
  }

  const effectivePro = wallet.isProActive || caller.isAdmin;

  if (options.requirePro && !effectivePro) {
    return {
      ok: false,
      status: 402,
      code: 'PRO_REQUIRED',
      feature: options.featureName,
      required: options.cost,
      available: wallet.credits_balance,
      message: `${options.featureName || 'This Pro feature'} requires an active Pro plan (2,500 monthly credits + full Pro toolkit).`,
    };
  }

  if (wallet.credits_balance < options.cost) {
    return {
      ok: false,
      status: 402,
      code: 'INSUFFICIENT_CREDITS',
      required: options.cost,
      available: wallet.credits_balance,
      message: `Insufficient AI credits: this action needs ${options.cost} credit${options.cost === 1 ? '' : 's'}, and your wallet has ${wallet.credits_balance}. Claim your daily +10 bonus or upgrade to Pro for 2,500 monthly credits.`,
    };
  }

  const walletSnapshot = wallet;
  return {
    ok: true,
    mode: 'authenticated',
    cost: options.cost,
    isPro: effectivePro,
    priorityActive: Boolean(options.requestPriority && effectivePro),
    uid: caller.uid,
    remainingBefore: walletSnapshot.credits_balance,
    commit: async () => {
      try {
        const updated = await deductWalletRestAtomic(
          caller.uid,
          caller.idToken,
          options.cost,
          walletSnapshot
        );
        return {
          deducted: updated.deducted,
          creditsRemaining: updated.credits_balance,
          freeRemaining: updated.free_credits_balance,
          paidRemaining: updated.paid_credits_balance,
        };
      } catch (err) {
        console.warn('Credit deduction warning after AI response:', err instanceof Error ? err.message : err);
        return {
          deducted: 0,
          creditsRemaining: walletSnapshot.credits_balance,
        };
      }
    },
  };
}
