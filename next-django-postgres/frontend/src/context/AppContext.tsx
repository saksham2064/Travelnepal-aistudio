'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  SEED_DESTINATIONS,
  SEED_BUSINESSES,
  SEED_REVIEWS,
  SEED_REPORTS,
  type DestinationRecord,
  type BusinessRecord,
  type TripRecord,
  type UserProfileRecord,
  type ReviewRecord,
  type ReportRecord,
} from '../data/nepalData';
import { parseApiResponse } from '../lib/apiClient';
import { offlineDb, type OfflineDestinationEntry, type OfflineTripEntry } from '../lib/offlineDb';
import { useOnlineStatus } from '../hooks/usePWA';

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAtIso: string;
}

interface AppContextValue {
  user: AuthUser | null;
  authReady: boolean;
  isAdmin: boolean;
  isOnline: boolean;
  profile: UserProfileRecord | null;
  destinations: DestinationRecord[];
  businesses: BusinessRecord[];
  trips: TripRecord[];
  savedSlugs: string[];
  reviews: ReviewRecord[];
  reports: ReportRecord[];
  auditLogs: AuditLogEntry[];
  offlineDestinations: OfflineDestinationEntry[];
  offlineTrips: OfflineTripEntry[];
  queuedCount: number;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  saveUserProfile: (patch: Partial<UserProfileRecord>) => Promise<void>;
  deleteAccountProfile: () => Promise<void>;
  toggleSaveDestination: (dest: DestinationRecord) => Promise<void>;
  saveDestinationOffline: (dest: DestinationRecord) => Promise<void>;
  removeDestinationOffline: (slug: string) => Promise<void>;
  saveTrip: (trip: Omit<TripRecord, 'ownerId' | 'id'> & { id?: string }) => Promise<string>;
  deleteTrip: (tripId: string) => Promise<void>;
  saveTripOffline: (trip: TripRecord) => Promise<void>;
  removeTripOffline: (tripId: string) => Promise<void>;
  createBusiness: (
    payload: Omit<
      BusinessRecord,
      'id' | 'ownerId' | 'verificationStatus' | 'isVerified' | 'rating' | 'reviewCount' | 'viewCount' | 'enquiryCount' | 'lastUpdatedLabel'
    >
  ) => Promise<string>;
  updateBusiness: (id: string, patch: Partial<BusinessRecord>) => Promise<void>;
  adminVerifyBusiness: (id: string, status: 'verified' | 'rejected') => Promise<void>;
  submitReview: (payload: {
    targetType: 'destination' | 'business';
    targetId: string;
    businessOwnerId?: string;
    rating: number;
    title: string;
    body: string;
    visitMonth: string;
  }) => Promise<void>;
  updateReview: (id: string, patch: { rating: number; title: string; body: string; visitMonth: string }) => Promise<void>;
  deleteReview: (id: string) => Promise<void>;
  respondToReview: (id: string, responseText: string) => Promise<void>;
  adminModerateReview: (id: string, status: 'approved' | 'flagged' | 'removed') => Promise<void>;
  submitReport: (payload: {
    category: ReportRecord['category'];
    targetSlug: string;
    locationName: string;
    description: string;
  }) => Promise<void>;
  adminUpdateReport: (
    id: string,
    patch: { status: ReportRecord['status']; confidence: ReportRecord['confidence']; adminNotes: string; expiresAt: string }
  ) => Promise<void>;
  adminUpsertDestination: (dest: DestinationRecord) => Promise<void>;
  refreshOfflineCache: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);
const TOKEN_KEY = 'nepal_django_access_token_v1';

const DEFAULT_GUEST_PROFILE: UserProfileRecord = {
  uid: 'guest',
  email: '',
  displayName: 'Guest Traveler',
  accountType: 'tourist',
  country: '',
  visitorType: '',
  preferredDates: '',
  travelersCount: 2,
  budgetTier: '',
  tripDurationDays: 5,
  accommodationType: '',
  travelPace: '',
  transportPref: '',
  interests: [],
  accessibilityNotes: '',
  language: 'English',
  onboardingCompleted: false,
};

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 204) return undefined as T;
  return parseApiResponse<T>(res);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(DEFAULT_GUEST_PROFILE);

  const [destinations, setDestinations] = useState<DestinationRecord[]>(SEED_DESTINATIONS);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>(SEED_BUSINESSES);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>(SEED_REVIEWS);
  const [reports, setReports] = useState<ReportRecord[]>(SEED_REPORTS);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [offlineDestinations, setOfflineDestinations] = useState<OfflineDestinationEntry[]>([]);
  const [offlineTrips, setOfflineTrips] = useState<OfflineTripEntry[]>([]);
  const [queuedCount, setQueuedCount] = useState(0);

  // Django Email / Password Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authAccountType, setAuthAccountType] = useState<'tourist' | 'business'>('tourist');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const refreshOfflineCache = useCallback(async () => {
    try {
      const [d, t, q] = await Promise.all([
        offlineDb.getDestinations(),
        offlineDb.getTrips(),
        offlineDb.getQueue(),
      ]);
      setOfflineDestinations(d);
      setOfflineTrips(t);
      setQueuedCount(q.length);
    } catch {
      // ignore IndexedDB unavailable
    }
  }, []);

  const loadPublicData = useCallback(async () => {
    try {
      const [destRes, bizRes, revRes, repRes] = await Promise.all([
        apiFetch<{ items: DestinationRecord[] }>('/api/v1/destinations?pageSize=50'),
        apiFetch<{ items: BusinessRecord[] }>('/api/v1/businesses'),
        apiFetch<{ items: ReviewRecord[] }>('/api/v1/reviews'),
        apiFetch<{ items: ReportRecord[] }>('/api/v1/reports'),
      ]);
      if (destRes.items?.length) setDestinations(destRes.items);
      if (bizRes.items?.length) setBusinesses(bizRes.items);
      if (revRes.items?.length) setReviews(revRes.items);
      if (repRes.items?.length) setReports(repRes.items);
    } catch {
      // Fallback gracefully to bundled seed catalog if offline
    }
  }, []);

  const loadAuthenticatedData = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setIsAdmin(false);
      setTrips([]);
      setSavedSlugs([]);
      setAuditLogs([]);
      setAuthReady(true);
      return;
    }

    try {
      const me = await apiFetch<{ profile: UserProfileRecord & { isAdmin?: boolean } }>('/api/v1/auth/me');
      setProfile(me.profile);
      setUser({
        uid: me.profile.uid,
        email: me.profile.email,
        displayName: me.profile.displayName,
      });
      const adminFlag = Boolean(me.profile.isAdmin);
      setIsAdmin(adminFlag);

      const [tripsRes, savedRes] = await Promise.all([
        apiFetch<{ items: TripRecord[] }>('/api/v1/trips'),
        apiFetch<{ slugs: string[] }>('/api/v1/saved-destinations'),
      ]);
      setTrips(tripsRes.items || []);
      setSavedSlugs(savedRes.slugs || []);

      if (adminFlag) {
        const logs = await apiFetch<{ items: AuditLogEntry[] }>('/api/v1/audit-logs');
        setAuditLogs(logs.items || []);
      }
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
      setIsAdmin(false);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    try {
      const cached = localStorage.getItem('nepal_guest_prefs_v1');
      if (cached) {
        setProfile({ ...DEFAULT_GUEST_PROFILE, ...JSON.parse(cached) });
      }
    } catch {
      // ignore
    }
    refreshOfflineCache();
    loadPublicData();
    loadAuthenticatedData();
  }, [refreshOfflineCache, loadPublicData, loadAuthenticatedData]);

  // Flush queued offline reports when online
  useEffect(() => {
    if (!isOnline || !user) return;
    (async () => {
      const queue = await offlineDb.getQueue();
      for (const item of queue) {
        if (item.kind === 'report') {
          try {
            await apiFetch('/api/v1/reports', { method: 'POST', body: JSON.stringify(item.payload) });
            await offlineDb.removeQueueItem(item.id);
          } catch {
            // keep in queue
          }
        }
      }
      await refreshOfflineCache();
      await loadPublicData();
    })();
  }, [isOnline, user, refreshOfflineCache, loadPublicData]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    setAuthModalOpen(true);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const endpoint = authMode === 'register' ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const body =
        authMode === 'register'
          ? { email: authEmail, password: authPassword, displayName: authName, accountType: authAccountType }
          : { email: authEmail, password: authPassword };
      const res = await apiFetch<{
        tokens: { access: string };
        profile: UserProfileRecord & { isAdmin?: boolean };
      }>(endpoint, { method: 'POST', body: JSON.stringify(body) });

      localStorage.setItem(TOKEN_KEY, res.tokens.access);
      setAuthModalOpen(false);
      setAuthPassword('');
      await loadAuthenticatedData();
      await loadPublicData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const logout = async () => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setIsAdmin(false);
    setProfile(DEFAULT_GUEST_PROFILE);
    setTrips([]);
    setSavedSlugs([]);
    setAuditLogs([]);
    await loadPublicData();
  };

  const saveUserProfile = async (patch: Partial<UserProfileRecord>) => {
    const merged = { ...(profile || DEFAULT_GUEST_PROFILE), ...patch };
    setProfile(merged);
    try {
      localStorage.setItem('nepal_guest_prefs_v1', JSON.stringify(merged));
    } catch {
      // ignore
    }
    if (!user) return;
    const res = await apiFetch<{ profile: UserProfileRecord }>('/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setProfile(res.profile);
  };

  const deleteAccountProfile = async () => {
    if (!user) return;
    await apiFetch('/api/v1/auth/me', { method: 'DELETE' });
    await logout();
  };

  const toggleSaveDestination = async (dest: DestinationRecord) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const res = await apiFetch<{ saved: boolean; slug: string }>('/api/v1/saved-destinations', {
      method: 'POST',
      body: JSON.stringify({ slug: dest.slug }),
    });
    setSavedSlugs((prev) =>
      res.saved ? Array.from(new Set([...prev, dest.slug])) : prev.filter((s) => s !== dest.slug)
    );
  };

  const saveDestinationOffline = async (dest: DestinationRecord) => {
    await offlineDb.saveDestination(dest);
    await refreshOfflineCache();
  };

  const removeDestinationOffline = async (slug: string) => {
    await offlineDb.removeDestination(slug);
    await refreshOfflineCache();
  };

  const saveTrip = async (trip: Omit<TripRecord, 'ownerId' | 'id'> & { id?: string }): Promise<string> => {
    if (!user) {
      setAuthModalOpen(true);
      throw new Error('Please sign in to save trips.');
    }
    const saved = await apiFetch<TripRecord>('/api/v1/trips', {
      method: 'POST',
      body: JSON.stringify(trip),
    });
    setTrips((prev) => [saved, ...prev.filter((t) => t.id !== saved.id)]);
    return saved.id;
  };

  const deleteTrip = async (tripId: string) => {
    await apiFetch(`/api/v1/trips/${encodeURIComponent(tripId)}`, { method: 'DELETE' });
    setTrips((prev) => prev.filter((t) => t.id !== tripId));
  };

  const saveTripOffline = async (trip: TripRecord) => {
    await offlineDb.saveTrip(trip);
    await refreshOfflineCache();
  };

  const removeTripOffline = async (tripId: string) => {
    await offlineDb.removeTrip(tripId);
    await refreshOfflineCache();
  };

  const createBusiness: AppContextValue['createBusiness'] = async (payload) => {
    if (!user) {
      setAuthModalOpen(true);
      throw new Error('Please sign in to list a business.');
    }
    const created = await apiFetch<BusinessRecord>('/api/v1/businesses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setBusinesses((prev) => [created, ...prev]);
    return created.id;
  };

  const updateBusiness = async (id: string, patch: Partial<BusinessRecord>) => {
    const updated = await apiFetch<BusinessRecord>(`/api/v1/businesses/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setBusinesses((prev) => prev.map((b) => (b.id === id ? updated : b)));
  };

  const adminVerifyBusiness = async (id: string, status: 'verified' | 'rejected') => {
    const updated = await apiFetch<BusinessRecord>(`/api/v1/businesses/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    setBusinesses((prev) => prev.map((b) => (b.id === id ? updated : b)));
    await loadAuthenticatedData();
  };

  const submitReview: AppContextValue['submitReview'] = async (payload) => {
    if (!user) {
      setAuthModalOpen(true);
      throw new Error('Please sign in to submit a review.');
    }
    const created = await apiFetch<ReviewRecord>('/api/v1/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setReviews((prev) => [created, ...prev]);
  };

  const updateReview: AppContextValue['updateReview'] = async (id, patch) => {
    const updated = await apiFetch<ReviewRecord>(`/api/v1/reviews/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    setReviews((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const deleteReview = async (id: string) => {
    await apiFetch(`/api/v1/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setReviews((prev) => prev.filter((r) => r.id !== id));
  };

  const respondToReview = async (id: string, responseText: string) => {
    const updated = await apiFetch<ReviewRecord>(`/api/v1/reviews/${encodeURIComponent(id)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ businessResponse: responseText }),
    });
    setReviews((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const adminModerateReview = async (id: string, status: 'approved' | 'flagged' | 'removed') => {
    const updated = await apiFetch<ReviewRecord>(`/api/v1/reviews/${encodeURIComponent(id)}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    setReviews((prev) => prev.map((r) => (r.id === id ? updated : r)));
    await loadAuthenticatedData();
  };

  const submitReport: AppContextValue['submitReport'] = async (payload) => {
    if (!isOnline) {
      await offlineDb.enqueueAction('report', payload);
      await refreshOfflineCache();
      return;
    }
    if (!user) {
      setAuthModalOpen(true);
      throw new Error('Please sign in to report conditions.');
    }
    const created = await apiFetch<ReportRecord>('/api/v1/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setReports((prev) => [created, ...prev]);
  };

  const adminUpdateReport: AppContextValue['adminUpdateReport'] = async (id, patch) => {
    const updated = await apiFetch<ReportRecord>(`/api/v1/reports/${encodeURIComponent(id)}/moderate`, {
      method: 'POST',
      body: JSON.stringify(patch),
    });
    setReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
    await loadAuthenticatedData();
  };

  const adminUpsertDestination = async (dest: DestinationRecord) => {
    const saved = await apiFetch<DestinationRecord>('/api/v1/destinations', {
      method: 'POST',
      body: JSON.stringify(dest),
    });
    setDestinations((prev) => [saved, ...prev.filter((d) => d.slug !== saved.slug)]);
    await loadAuthenticatedData();
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        isOnline,
        profile,
        destinations,
        businesses,
        trips,
        savedSlugs,
        reviews,
        reports,
        auditLogs,
        offlineDestinations,
        offlineTrips,
        queuedCount,
        signInWithGoogle,
        logout,
        saveUserProfile,
        deleteAccountProfile,
        toggleSaveDestination,
        saveDestinationOffline,
        removeDestinationOffline,
        saveTrip,
        deleteTrip,
        saveTripOffline,
        removeTripOffline,
        createBusiness,
        updateBusiness,
        adminVerifyBusiness,
        submitReview,
        updateReview,
        deleteReview,
        respondToReview,
        adminModerateReview,
        submitReport,
        adminUpdateReport,
        adminUpsertDestination,
        refreshOfflineCache,
      }}
    >
      {children}

      {/* Django Email & Password Auth Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in or create an account"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">
                {authMode === 'login' ? 'Sign in to Nepal Companion' : 'Create your account'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close dialog"
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Full name</label>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g., Maya Gurung"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Account type</label>
                    <select
                      value={authAccountType}
                      onChange={(e) => setAuthAccountType(e.target.value as 'tourist' | 'business')}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="tourist">Tourist / Traveler</option>
                      <option value="business">Local Business Partner</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {authError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-60"
              >
                {authSubmitting
                  ? 'Please wait...'
                  : authMode === 'login'
                  ? 'Sign in'
                  : 'Create account'}
              </button>
            </form>

            <div className="mt-4 pt-3 border-t border-slate-100 text-center text-xs text-slate-600">
              {authMode === 'login' ? (
                <>
                  New to Nepal Companion?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                    }}
                    className="font-semibold text-red-700 hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                    }}
                    className="font-semibold text-red-700 hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
