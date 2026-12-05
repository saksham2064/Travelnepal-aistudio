import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
} from '../lib/firebase';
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
import { offlineDb, type OfflineDestinationEntry, type OfflineTripEntry } from '../lib/offlineDb';
import { useOnlineStatus } from '../hooks/usePWA';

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
  user: User | null;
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
  createBusiness: (payload: Omit<BusinessRecord, 'id' | 'ownerId' | 'verificationStatus' | 'isVerified' | 'rating' | 'reviewCount' | 'viewCount' | 'enquiryCount' | 'lastUpdatedLabel'>) => Promise<string>;
  updateBusiness: (id: string, patch: Partial<BusinessRecord>) => Promise<void>;
  adminVerifyBusiness: (id: string, status: 'verified' | 'rejected') => Promise<void>;
  submitReview: (payload: { targetType: 'destination' | 'business'; targetId: string; businessOwnerId?: string; rating: number; title: string; body: string; visitMonth: string }) => Promise<void>;
  updateReview: (id: string, patch: { rating: number; title: string; body: string; visitMonth: string }) => Promise<void>;
  deleteReview: (id: string) => Promise<void>;
  respondToReview: (id: string, responseText: string) => Promise<void>;
  adminModerateReview: (id: string, status: 'approved' | 'flagged' | 'removed') => Promise<void>;
  submitReport: (payload: { category: ReportRecord['category']; targetSlug: string; locationName: string; description: string }) => Promise<void>;
  adminUpdateReport: (id: string, patch: { status: ReportRecord['status']; confidence: ReportRecord['confidence']; adminNotes: string; expiresAt: string }) => Promise<void>;
  adminUpsertDestination: (dest: DestinationRecord) => Promise<void>;
  refreshOfflineCache: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function tsToIso(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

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

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfileRecord | null>(() => {
    try {
      const cached = localStorage.getItem('nepal_guest_prefs_v1');
      if (cached) return { ...DEFAULT_GUEST_PROFILE, ...JSON.parse(cached) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_GUEST_PROFILE;
  });

  const [firestoreDestinations, setFirestoreDestinations] = useState<DestinationRecord[]>([]);
  const [firestoreBusinesses, setFirestoreBusinesses] = useState<BusinessRecord[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);
  const [firestoreReviews, setFirestoreReviews] = useState<ReviewRecord[]>([]);
  const [firestoreReports, setFirestoreReports] = useState<ReportRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [offlineDestinations, setOfflineDestinations] = useState<OfflineDestinationEntry[]>([]);
  const [offlineTrips, setOfflineTrips] = useState<OfflineTripEntry[]>([]);
  const [queuedCount, setQueuedCount] = useState(0);

  const refreshOfflineCache = useCallback(async () => {
    try {
      const [dests, savedTrips, queue] = await Promise.all([
        offlineDb.getDestinations(),
        offlineDb.getTrips(),
        offlineDb.getQueuedActions(),
      ]);
      setOfflineDestinations(dests);
      setOfflineTrips(savedTrips);
      setQueuedCount(queue.length);
    } catch {
      // IndexedDB may be unavailable in restricted contexts
    }
  }, []);

  useEffect(() => {
    refreshOfflineCache();
  }, [refreshOfflineCache]);

  // Merge curated seed destinations with Firestore admin updates
  const destinations: DestinationRecord[] = React.useMemo(() => {
    const bySlug = new Map<string, DestinationRecord>();
    SEED_DESTINATIONS.forEach((d) => bySlug.set(d.slug, d));
    firestoreDestinations.forEach((d) => {
      const base = bySlug.get(d.slug);
      bySlug.set(d.slug, base ? { ...base, ...d } : d);
    });
    return Array.from(bySlug.values());
  }, [firestoreDestinations]);

  // Merge seed businesses with live Firestore businesses
  const businesses: BusinessRecord[] = React.useMemo(() => {
    const byId = new Map<string, BusinessRecord>();
    SEED_BUSINESSES.forEach((b) => byId.set(b.id, b));
    firestoreBusinesses.forEach((b) => byId.set(b.id, b));
    return Array.from(byId.values());
  }, [firestoreBusinesses]);

  const reviews: ReviewRecord[] = React.useMemo(() => {
    const byId = new Map<string, ReviewRecord>();
    SEED_REVIEWS.forEach((r) => byId.set(r.id, r));
    firestoreReviews.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [firestoreReviews]);

  const reports: ReportRecord[] = React.useMemo(() => {
    const byId = new Map<string, ReportRecord>();
    SEED_REPORTS.forEach((r) => byId.set(r.id, r));
    firestoreReports.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }, [firestoreReports]);

  // Auth listener & User Profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        setIsAdmin(false);
        setTrips([]);
        setSavedSlugs([]);
        setAuditLogs([]);
        try {
          const cached = localStorage.getItem('nepal_guest_prefs_v1');
          setProfile(cached ? { ...DEFAULT_GUEST_PROFILE, ...JSON.parse(cached) } : DEFAULT_GUEST_PROFILE);
        } catch {
          setProfile(DEFAULT_GUEST_PROFILE);
        }
        setAuthReady(true);
        return;
      }

      // Check admin status
      let adminFlag = Boolean(fbUser.emailVerified && fbUser.email === BOOTSTRAPPED_ADMIN_EMAIL);
      if (!adminFlag) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', fbUser.uid));
          adminFlag = adminDoc.exists();
        } catch {
          adminFlag = false;
        }
      }
      setIsAdmin(adminFlag);

      // Fetch or bootstrap user profile document
      const userRef = doc(db, 'users', fbUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserProfileRecord;
          setProfile({ ...DEFAULT_GUEST_PROFILE, ...data });
        } else {
          // Carry over any guest onboarding interests
          let guestPrefs = DEFAULT_GUEST_PROFILE;
          try {
            const raw = localStorage.getItem('nepal_guest_prefs_v1');
            if (raw) guestPrefs = { ...DEFAULT_GUEST_PROFILE, ...JSON.parse(raw) };
          } catch {
            // ignore
          }
          const initialProfile: UserProfileRecord = {
            ...guestPrefs,
            uid: fbUser.uid,
            email: (fbUser.email || 'user@example.com').slice(0, 160),
            displayName: (fbUser.displayName || 'Nepal Traveler').slice(0, 100),
            accountType: guestPrefs.accountType === 'business' ? 'business' : 'tourist',
          };
          await setDoc(userRef, {
            ...initialProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(initialProfile);
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
      }

      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public Firestore listeners (destinations, verified businesses, approved reviews, verified reports)
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    // Destinations from Firestore
    unsubs.push(
      onSnapshot(
        query(collection(db, 'destinations')),
        (snap) => {
          const list: DestinationRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            const base = SEED_DESTINATIONS.find((s) => s.slug === raw.slug) || SEED_DESTINATIONS[0];
            return {
              ...base,
              ...raw,
              id: d.id,
            } as DestinationRecord;
          });
          setFirestoreDestinations(list);
        },
        (error) => {
          console.warn('Destinations listener warning:', error.message);
        }
      )
    );

    // Verified businesses (plus own/all if authenticated/admin)
    const bizQuery = isAdmin
      ? query(collection(db, 'businesses'))
      : query(collection(db, 'businesses'), where('verificationStatus', '==', 'verified'));

    unsubs.push(
      onSnapshot(
        bizQuery,
        (snap) => {
          const list: BusinessRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              ownerId: String(raw.ownerId || ''),
              name: String(raw.name || ''),
              category: raw.category || 'Hotel',
              region: String(raw.region || ''),
              destinationSlug: String(raw.destinationSlug || ''),
              description: String(raw.description || ''),
              priceRange: raw.priceRange || 'mid-range',
              minPriceNpr: Number(raw.minPriceNpr || 0),
              maxPriceNpr: Number(raw.maxPriceNpr || 0),
              contactPhone: String(raw.contactPhone || ''),
              whatsapp: String(raw.whatsapp || ''),
              bookingUrl: String(raw.bookingUrl || ''),
              bookingInstructions: String(raw.bookingInstructions || ''),
              openingHours: String(raw.openingHours || ''),
              facilities: Array.isArray(raw.facilities) ? raw.facilities : [],
              services: Array.isArray(raw.services) ? raw.services : [],
              lat: Number(raw.lat || 27.7172),
              lng: Number(raw.lng || 85.324),
              imageUrl: String(raw.imageUrl || SEED_DESTINATIONS[0].imageUrl),
              availabilityNote: String(raw.availabilityNote || ''),
              verificationStatus: raw.verificationStatus || 'pending',
              isVerified: Boolean(raw.isVerified),
              rating: 4.7,
              reviewCount: 0,
              viewCount: Number(raw.viewCount || 0),
              enquiryCount: Number(raw.enquiryCount || 0),
              lastUpdatedLabel: tsToIso(raw.updatedAt).slice(0, 10),
            };
          });
          setFirestoreBusinesses((prev) => {
            const map = new Map<string, BusinessRecord>();
            prev.filter((b) => user && b.ownerId === user.uid).forEach((b) => map.set(b.id, b));
            list.forEach((b) => map.set(b.id, b));
            return Array.from(map.values());
          });
        },
        (error) => {
          console.warn('Businesses listener warning:', error.message);
        }
      )
    );

    // Approved reviews (or all for admin)
    const revQuery = isAdmin
      ? query(collection(db, 'reviews'))
      : query(collection(db, 'reviews'), where('moderationStatus', '==', 'approved'));

    unsubs.push(
      onSnapshot(
        revQuery,
        (snap) => {
          const list: ReviewRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              authorId: String(raw.authorId || ''),
              authorName: String(raw.authorName || 'Traveler'),
              targetType: raw.targetType || 'destination',
              targetId: String(raw.targetId || ''),
              businessOwnerId: raw.businessOwnerId ? String(raw.businessOwnerId) : undefined,
              rating: Number(raw.rating || 5),
              title: String(raw.title || ''),
              body: String(raw.body || ''),
              visitMonth: String(raw.visitMonth || ''),
              moderationStatus: raw.moderationStatus || 'approved',
              businessResponse: String(raw.businessResponse || ''),
              createdAtIso: tsToIso(raw.createdAt),
            };
          });
          setFirestoreReviews(list);
        },
        (error) => {
          console.warn('Reviews listener warning:', error.message);
        }
      )
    );

    // Verified reports (or all for admin)
    const repQuery = isAdmin
      ? query(collection(db, 'reports'))
      : query(collection(db, 'reports'), where('status', '==', 'verified'));

    unsubs.push(
      onSnapshot(
        repQuery,
        (snap) => {
          const list: ReportRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              reporterId: String(raw.reporterId || ''),
              reporterType: raw.reporterType || 'tourist',
              category: raw.category || 'other',
              targetSlug: String(raw.targetSlug || ''),
              locationName: String(raw.locationName || ''),
              description: String(raw.description || ''),
              status: raw.status || 'open',
              confidence: raw.confidence || 'unverified',
              adminNotes: String(raw.adminNotes || ''),
              expiresAt: String(raw.expiresAt || ''),
              createdAtIso: tsToIso(raw.createdAt),
            };
          });
          setFirestoreReports((prev) => {
            const map = new Map<string, ReportRecord>();
            prev.filter((r) => user && r.reporterId === user.uid).forEach((r) => map.set(r.id, r));
            list.forEach((r) => map.set(r.id, r));
            return Array.from(map.values());
          });
        },
        (error) => {
          console.warn('Reports listener warning:', error.message);
        }
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [isAdmin, user]);

  // Authenticated user-scoped listeners (trips, savedDestinations, own pending businesses, own reports, admin audit logs)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubs: Array<() => void> = [];

    // User Trips
    unsubs.push(
      onSnapshot(
        query(collection(db, 'trips'), where('ownerId', '==', user.uid)),
        (snap) => {
          const list: TripRecord[] = snap.docs.map((d) => {
            const raw = d.data();
            return {
              id: d.id,
              ownerId: String(raw.ownerId || user.uid),
              title: String(raw.title || 'Nepal Trip'),
              startLocation: String(raw.startLocation || 'Kathmandu'),
              region: String(raw.region || ''),
              destinationSlugs: Array.isArray(raw.destinationSlugs) ? raw.destinationSlugs : [],
              startDate: String(raw.startDate || ''),
              endDate: String(raw.endDate || ''),
              travelers: Number(raw.travelers || 1),
              budgetTier: raw.budgetTier || 'mid-range',
              currency: raw.currency || 'USD',
              estimatedTotalNpr: Number(raw.estimatedTotalNpr || 0),
              interests: Array.isArray(raw.interests) ? raw.interests : [],
              travelStyle: String(raw.travelStyle || 'Balanced'),
              transportPref: String(raw.transportPref || 'Private Car'),
              accommodationPref: String(raw.accommodationPref || 'Hotel / Teahouse'),
              specialRequirements: String(raw.specialRequirements || ''),
              days: Array.isArray(raw.days) ? raw.days : [],
              status: raw.status || 'planned',
              updatedAtIso: tsToIso(raw.updatedAt),
            };
          });
          setTrips(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'trips')
      )
    );

    // Saved Destinations
    unsubs.push(
      onSnapshot(
        query(collection(db, 'savedDestinations'), where('userId', '==', user.uid)),
        (snap) => {
          setSavedSlugs(snap.docs.map((d) => String(d.data().destinationSlug || '')));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'savedDestinations')
      )
    );

    // Own Business Listings (including pending/unverified)
    if (!isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses'), where('ownerId', '==', user.uid)),
          (snap) => {
            const ownBiz: BusinessRecord[] = snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                ownerId: String(raw.ownerId || user.uid),
                name: String(raw.name || ''),
                category: raw.category || 'Hotel',
                region: String(raw.region || ''),
                destinationSlug: String(raw.destinationSlug || ''),
                description: String(raw.description || ''),
                priceRange: raw.priceRange || 'mid-range',
                minPriceNpr: Number(raw.minPriceNpr || 0),
                maxPriceNpr: Number(raw.maxPriceNpr || 0),
                contactPhone: String(raw.contactPhone || ''),
                whatsapp: String(raw.whatsapp || ''),
                bookingUrl: String(raw.bookingUrl || ''),
                bookingInstructions: String(raw.bookingInstructions || ''),
                openingHours: String(raw.openingHours || ''),
                facilities: Array.isArray(raw.facilities) ? raw.facilities : [],
                services: Array.isArray(raw.services) ? raw.services : [],
                lat: Number(raw.lat || 27.7172),
                lng: Number(raw.lng || 85.324),
                imageUrl: String(raw.imageUrl || SEED_DESTINATIONS[0].imageUrl),
                availabilityNote: String(raw.availabilityNote || ''),
                verificationStatus: raw.verificationStatus || 'pending',
                isVerified: Boolean(raw.isVerified),
                rating: 4.7,
                reviewCount: 0,
                viewCount: Number(raw.viewCount || 0),
                enquiryCount: Number(raw.enquiryCount || 0),
                lastUpdatedLabel: tsToIso(raw.updatedAt).slice(0, 10),
              };
            });
            setFirestoreBusinesses((prev) => {
              const map = new Map<string, BusinessRecord>();
              prev.forEach((b) => map.set(b.id, b));
              ownBiz.forEach((b) => map.set(b.id, b));
              return Array.from(map.values());
            });
          },
          (error) => console.warn('Own businesses listener warning:', error.message)
        )
      );

      // Own Reports
      unsubs.push(
        onSnapshot(
          query(collection(db, 'reports'), where('reporterId', '==', user.uid)),
          (snap) => {
            const ownReps: ReportRecord[] = snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: d.id,
                reporterId: String(raw.reporterId || user.uid),
                reporterType: raw.reporterType || 'tourist',
                category: raw.category || 'other',
                targetSlug: String(raw.targetSlug || ''),
                locationName: String(raw.locationName || ''),
                description: String(raw.description || ''),
                status: raw.status || 'open',
                confidence: raw.confidence || 'unverified',
                adminNotes: String(raw.adminNotes || ''),
                expiresAt: String(raw.expiresAt || ''),
                createdAtIso: tsToIso(raw.createdAt),
              };
            });
            setFirestoreReports((prev) => {
              const map = new Map<string, ReportRecord>();
              prev.forEach((r) => map.set(r.id, r));
              ownReps.forEach((r) => map.set(r.id, r));
              return Array.from(map.values());
            });
          },
          (error) => console.warn('Own reports listener warning:', error.message)
        )
      );
    }

    // Admin Audit Logs
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'auditLogs')),
          (snap) => {
            const list: AuditLogEntry[] = snap.docs
              .map((d) => {
                const raw = d.data();
                return {
                  id: d.id,
                  actorId: String(raw.actorId || ''),
                  action: String(raw.action || ''),
                  targetCollection: String(raw.targetCollection || ''),
                  targetId: String(raw.targetId || ''),
                  summary: String(raw.summary || ''),
                  createdAtIso: tsToIso(raw.createdAt),
                };
              })
              .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
            setAuditLogs(list);
          },
          (error) => console.warn('Audit logs listener warning:', error.message)
        )
      );
    }

    return () => unsubs.forEach((u) => u());
  }, [authReady, user, isAdmin]);

  // Flush queued offline reports when online & signed in
  useEffect(() => {
    if (!isOnline || !user) return;
    (async () => {
      try {
        const queued = await offlineDb.getQueuedActions();
        for (const item of queued) {
          if (item.type === 'report') {
            const repId = makeSafeId('rep');
            await setDoc(doc(db, 'reports', repId), {
              reporterId: user.uid,
              reporterType: profile?.accountType || 'tourist',
              category: String(item.payload.category || 'other'),
              targetSlug: String(item.payload.targetSlug || 'pokhara-phewa-lake').slice(0, 128),
              locationName: String(item.payload.locationName || 'Nepal').slice(0, 120),
              description: String(item.payload.description || '').slice(0, 1500),
              status: 'open',
              confidence: 'unverified',
              adminNotes: '',
              expiresAt: '',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            await offlineDb.removeQueuedAction(item.id);
          }
        }
        await refreshOfflineCache();
      } catch (err) {
        console.warn('Offline queue sync deferred:', err);
      }
    })();
  }, [isOnline, user, profile?.accountType, refreshOfflineCache]);

  const recordAudit = async (action: string, targetCollection: string, targetId: string, summary: string) => {
    if (!user || !isAdmin) return;
    const logId = makeSafeId('log');
    try {
      await setDoc(doc(db, 'auditLogs', logId), {
        actorId: user.uid,
        action: action.slice(0, 100),
        targetCollection: targetCollection.slice(0, 60),
        targetId: targetId.slice(0, 128),
        summary: summary.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Audit log write skipped:', err);
    }
  };

  const authPopupInFlightRef = useRef(false);

  const signInWithGoogle = async () => {
    if (authPopupInFlightRef.current) return;
    authPopupInFlightRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      if (code === 'auth/cancelled-popup-request' || code === 'auth/popup-closed-by-user') {
        return;
      }
      throw err;
    } finally {
      authPopupInFlightRef.current = false;
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const saveUserProfile = async (patch: Partial<UserProfileRecord>) => {
    const merged: UserProfileRecord = {
      ...(profile || DEFAULT_GUEST_PROFILE),
      ...patch,
      interests: (patch.interests ?? profile?.interests ?? []).slice(0, 25),
      displayName: (patch.displayName ?? profile?.displayName ?? 'Nepal Traveler').slice(0, 100),
      country: (patch.country ?? profile?.country ?? '').slice(0, 80),
      preferredDates: (patch.preferredDates ?? profile?.preferredDates ?? '').slice(0, 80),
      accommodationType: (patch.accommodationType ?? profile?.accommodationType ?? '').slice(0, 60),
      transportPref: (patch.transportPref ?? profile?.transportPref ?? '').slice(0, 60),
      accessibilityNotes: (patch.accessibilityNotes ?? profile?.accessibilityNotes ?? '').slice(0, 400),
      language: (patch.language ?? profile?.language ?? 'English').slice(0, 40),
      travelersCount: Math.max(1, Math.min(50, Math.round(patch.travelersCount ?? profile?.travelersCount ?? 2))),
      tripDurationDays: Math.max(1, Math.min(90, Math.round(patch.tripDurationDays ?? profile?.tripDurationDays ?? 5))),
    };
    setProfile(merged);
    try {
      localStorage.setItem('nepal_guest_prefs_v1', JSON.stringify(merged));
    } catch {
      // ignore
    }

    if (!user) return;
    const userRef = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        await updateDoc(userRef, {
          displayName: merged.displayName,
          accountType: merged.accountType,
          country: merged.country,
          visitorType: merged.visitorType,
          preferredDates: merged.preferredDates,
          travelersCount: merged.travelersCount,
          budgetTier: merged.budgetTier,
          tripDurationDays: merged.tripDurationDays,
          accommodationType: merged.accommodationType,
          travelPace: merged.travelPace,
          transportPref: merged.transportPref,
          interests: merged.interests,
          accessibilityNotes: merged.accessibilityNotes,
          language: merged.language,
          onboardingCompleted: merged.onboardingCompleted,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          ...merged,
          uid: user.uid,
          email: (user.email || 'user@example.com').slice(0, 160),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  const deleteAccountProfile = async () => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid));
      // Also clean up saved destinations owned by user
      const savedQ = await getDocs(query(collection(db, 'savedDestinations'), where('userId', '==', user.uid)));
      for (const d of savedQ.docs) {
        await deleteDoc(d.ref);
      }
      await signOut(auth);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}`);
    }
  };

  const toggleSaveDestination = async (dest: DestinationRecord) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const savedId = `${user.uid}_${dest.slug}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const ref = doc(db, 'savedDestinations', savedId);
    try {
      if (savedSlugs.includes(dest.slug)) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          userId: user.uid,
          destinationSlug: dest.slug.slice(0, 100),
          destinationName: dest.name.slice(0, 120),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `savedDestinations/${savedId}`);
    }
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
      throw new Error('Please sign in to save trips to your account.');
    }
    const tripId = trip.id && trip.id.trim() ? trip.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : makeSafeId('trip');
    const ref = doc(db, 'trips', tripId);
    const sanitized = {
      ownerId: user.uid,
      title: trip.title.trim().slice(0, 120) || 'Nepal Journey',
      startLocation: trip.startLocation.trim().slice(0, 100) || 'Kathmandu',
      region: (trip.region || 'Nepal').slice(0, 80),
      destinationSlugs: (trip.destinationSlugs || []).slice(0, 20),
      startDate: trip.startDate.slice(0, 20),
      endDate: trip.endDate.slice(0, 20),
      travelers: Math.max(1, Math.min(50, Math.round(trip.travelers || 1))),
      budgetTier: trip.budgetTier,
      currency: trip.currency.slice(0, 10),
      estimatedTotalNpr: Math.max(0, Math.round(trip.estimatedTotalNpr || 0)),
      interests: (trip.interests || []).slice(0, 20),
      travelStyle: (trip.travelStyle || 'Balanced').slice(0, 60),
      transportPref: (trip.transportPref || 'Private Car').slice(0, 60),
      accommodationPref: (trip.accommodationPref || 'Hotel / Teahouse').slice(0, 60),
      specialRequirements: (trip.specialRequirements || '').slice(0, 400),
      days: (trip.days || []).slice(0, 30),
      status: trip.status || 'planned',
    };

    try {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          title: sanitized.title,
          startLocation: sanitized.startLocation,
          region: sanitized.region,
          destinationSlugs: sanitized.destinationSlugs,
          startDate: sanitized.startDate,
          endDate: sanitized.endDate,
          travelers: sanitized.travelers,
          budgetTier: sanitized.budgetTier,
          currency: sanitized.currency,
          estimatedTotalNpr: sanitized.estimatedTotalNpr,
          interests: sanitized.interests,
          travelStyle: sanitized.travelStyle,
          transportPref: sanitized.transportPref,
          accommodationPref: sanitized.accommodationPref,
          specialRequirements: sanitized.specialRequirements,
          days: sanitized.days,
          status: sanitized.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return tripId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `trips/${tripId}`);
    }
  };

  const deleteTrip = async (tripId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'trips', tripId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `trips/${tripId}`);
    }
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
    if (!user) throw new Error('Please sign in to register a local business listing.');
    const bizId = makeSafeId('biz');
    const minP = Math.max(0, Math.min(500000, Math.round(payload.minPriceNpr || 0)));
    const maxP = Math.max(minP, Math.min(1000000, Math.round(payload.maxPriceNpr || minP)));
    try {
      await setDoc(doc(db, 'businesses', bizId), {
        ownerId: user.uid,
        name: payload.name.trim().slice(0, 120),
        category: payload.category.slice(0, 60),
        region: payload.region.trim().slice(0, 80),
        destinationSlug: payload.destinationSlug.trim().slice(0, 100),
        description: payload.description.trim().slice(0, 2000),
        priceRange: payload.priceRange,
        minPriceNpr: minP,
        maxPriceNpr: maxP,
        contactPhone: (payload.contactPhone || '').slice(0, 40),
        whatsapp: (payload.whatsapp || '').slice(0, 40),
        bookingUrl: (payload.bookingUrl || '').slice(0, 300),
        bookingInstructions: (payload.bookingInstructions || '').slice(0, 500),
        openingHours: (payload.openingHours || '').slice(0, 120),
        facilities: (payload.facilities || []).slice(0, 20),
        services: (payload.services || []).slice(0, 20),
        lat: Number.isFinite(payload.lat) ? Math.min(31, Math.max(26, payload.lat)) : 27.7172,
        lng: Number.isFinite(payload.lng) ? Math.min(89, Math.max(80, payload.lng)) : 85.324,
        imageUrl: (payload.imageUrl || SEED_DESTINATIONS[0].imageUrl).slice(0, 500),
        availabilityNote: (payload.availabilityNote || '').slice(0, 200),
        verificationStatus: 'pending',
        isVerified: false,
        viewCount: 0,
        enquiryCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return bizId;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `businesses/${bizId}`);
    }
  };

  const updateBusiness = async (id: string, patch: Partial<BusinessRecord>) => {
    if (!user) throw new Error('Sign in required.');
    const minP = Math.max(0, Math.min(500000, Math.round(patch.minPriceNpr ?? 0)));
    const maxP = Math.max(minP, Math.min(1000000, Math.round(patch.maxPriceNpr ?? minP)));
    const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.name !== undefined) updatePayload.name = patch.name.trim().slice(0, 120);
    if (patch.category !== undefined) updatePayload.category = patch.category;
    if (patch.region !== undefined) updatePayload.region = patch.region.trim().slice(0, 80);
    if (patch.destinationSlug !== undefined) updatePayload.destinationSlug = patch.destinationSlug.trim().slice(0, 100);
    if (patch.description !== undefined) updatePayload.description = patch.description.trim().slice(0, 2000);
    if (patch.priceRange !== undefined) updatePayload.priceRange = patch.priceRange;
    if (patch.minPriceNpr !== undefined) updatePayload.minPriceNpr = minP;
    if (patch.maxPriceNpr !== undefined) updatePayload.maxPriceNpr = maxP;
    if (patch.contactPhone !== undefined) updatePayload.contactPhone = patch.contactPhone.slice(0, 40);
    if (patch.whatsapp !== undefined) updatePayload.whatsapp = patch.whatsapp.slice(0, 40);
    if (patch.bookingUrl !== undefined) updatePayload.bookingUrl = patch.bookingUrl.slice(0, 300);
    if (patch.bookingInstructions !== undefined) updatePayload.bookingInstructions = patch.bookingInstructions.slice(0, 500);
    if (patch.openingHours !== undefined) updatePayload.openingHours = patch.openingHours.slice(0, 120);
    if (patch.facilities !== undefined) updatePayload.facilities = patch.facilities.slice(0, 20);
    if (patch.services !== undefined) updatePayload.services = patch.services.slice(0, 20);
    if (patch.availabilityNote !== undefined) updatePayload.availabilityNote = patch.availabilityNote.slice(0, 200);
    if (patch.lat !== undefined && Number.isFinite(patch.lat)) {
      updatePayload.lat = Math.min(31, Math.max(26, patch.lat));
    }
    if (patch.lng !== undefined && Number.isFinite(patch.lng)) {
      updatePayload.lng = Math.min(89, Math.max(80, patch.lng));
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updatePayload.imageUrl = patch.imageUrl.trim().slice(0, 500);
    }
    try {
      await updateDoc(doc(db, 'businesses', id), updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${id}`);
    }
  };

  const adminVerifyBusiness = async (id: string, status: 'verified' | 'rejected') => {
    if (!user || !isAdmin) throw new Error('Administrator authorization required.');
    try {
      await updateDoc(doc(db, 'businesses', id), {
        verificationStatus: status,
        isVerified: status === 'verified',
        updatedAt: serverTimestamp(),
      });
      await recordAudit(`business_${status}`, 'businesses', id, `Marked business listing ${id} as ${status}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${id}`);
    }
  };

  const submitReview: AppContextValue['submitReview'] = async (payload) => {
    if (!user) throw new Error('Please sign in to post a review.');
    const revId = makeSafeId('rev');
    try {
      await setDoc(doc(db, 'reviews', revId), {
        authorId: user.uid,
        authorName: (profile?.displayName || user.displayName || 'Traveler').slice(0, 100),
        targetType: payload.targetType,
        targetId: payload.targetId.slice(0, 128),
        businessOwnerId: (payload.businessOwnerId || '').slice(0, 128),
        rating: Math.max(1, Math.min(5, Math.round(payload.rating))),
        title: payload.title.trim().slice(0, 120),
        body: payload.body.trim().slice(0, 2000),
        visitMonth: (payload.visitMonth || 'Recent').slice(0, 30),
        moderationStatus: 'approved',
        businessResponse: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reviews/${revId}`);
    }
  };

  const updateReview: AppContextValue['updateReview'] = async (id, patch) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'reviews', id), {
        rating: Math.max(1, Math.min(5, Math.round(patch.rating))),
        title: patch.title.trim().slice(0, 120),
        body: patch.body.trim().slice(0, 2000),
        visitMonth: patch.visitMonth.slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reviews/${id}`);
    }
  };

  const deleteReview = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'reviews', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reviews/${id}`);
    }
  };

  const respondToReview = async (id: string, responseText: string) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'reviews', id), {
        businessResponse: responseText.trim().slice(0, 1000),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reviews/${id}`);
    }
  };

  const adminModerateReview = async (id: string, status: 'approved' | 'flagged' | 'removed') => {
    if (!user || !isAdmin) throw new Error('Administrator authorization required.');
    try {
      await updateDoc(doc(db, 'reviews', id), {
        moderationStatus: status,
        updatedAt: serverTimestamp(),
      });
      await recordAudit(`review_${status}`, 'reviews', id, `Updated review ${id} moderation status to ${status}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reviews/${id}`);
    }
  };

  const submitReport: AppContextValue['submitReport'] = async (payload) => {
    if (!isOnline) {
      await offlineDb.enqueueAction({
        id: makeSafeId('queue'),
        type: 'report',
        createdAt: new Date().toISOString(),
        payload,
      });
      await refreshOfflineCache();
      return;
    }
    if (!user) throw new Error('Please sign in to submit a road or condition report.');
    const repId = makeSafeId('rep');
    try {
      await setDoc(doc(db, 'reports', repId), {
        reporterId: user.uid,
        reporterType: profile?.accountType || 'tourist',
        category: payload.category,
        targetSlug: payload.targetSlug.slice(0, 128),
        locationName: payload.locationName.trim().slice(0, 120),
        description: payload.description.trim().slice(0, 1500),
        status: 'open',
        confidence: 'unverified',
        adminNotes: '',
        expiresAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `reports/${repId}`);
    }
  };

  const adminUpdateReport: AppContextValue['adminUpdateReport'] = async (id, patch) => {
    if (!user || !isAdmin) throw new Error('Administrator authorization required.');
    try {
      await updateDoc(doc(db, 'reports', id), {
        status: patch.status,
        confidence: patch.confidence,
        adminNotes: patch.adminNotes.trim().slice(0, 600),
        expiresAt: patch.expiresAt.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(`report_${patch.status}`, 'reports', id, `Updated report ${id} to ${patch.status} (${patch.confidence})`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `reports/${id}`);
    }
  };

  const adminUpsertDestination = async (dest: DestinationRecord) => {
    if (!user || !isAdmin) throw new Error('Administrator authorization required.');
    const slugId = dest.slug.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 100);
    try {
      await setDoc(doc(db, 'destinations', slugId), {
        slug: slugId,
        name: dest.name.trim().slice(0, 120),
        region: dest.region.trim().slice(0, 80),
        category: dest.category.trim().slice(0, 60),
        shortDescription: dest.shortDescription.trim().slice(0, 360),
        description: dest.description.trim().slice(0, 3000),
        imageUrl: dest.imageUrl.slice(0, 500),
        lat: Math.min(31, Math.max(26, Number(dest.lat) || 27.7)),
        lng: Math.min(89, Math.max(80, Number(dest.lng) || 85.3)),
        elevationM: Math.min(8850, Math.max(50, Math.round(dest.elevationM || 1400))),
        budgetTier: dest.budgetTier,
        minDailyNpr: Math.max(0, Math.round(dest.minDailyNpr || 3000)),
        maxDailyNpr: Math.max(0, Math.round(dest.maxDailyNpr || 10000)),
        recommendedDays: Math.min(30, Math.max(1, Math.round(dest.recommendedDays || 3))),
        difficulty: dest.difficulty.slice(0, 40),
        bestMonths: dest.bestMonths.slice(0, 12),
        tags: dest.tags.slice(0, 20),
        featured: Boolean(dest.featured),
        sourceName: dest.sourceName.trim().slice(0, 120) || 'Admin Verified',
        lastVerifiedAt: dest.lastVerifiedAt.slice(0, 40) || new Date().toISOString().slice(0, 10),
        updatedAt: serverTimestamp(),
      });
      await recordAudit('destination_upsert', 'destinations', slugId, `Updated destination ${dest.name}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `destinations/${slugId}`);
    }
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
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
