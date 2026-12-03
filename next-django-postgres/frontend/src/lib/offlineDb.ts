import type { DestinationRecord, TripRecord } from '../data/nepalData';

const DB_NAME = 'nepal-companion-offline-v1';
const DB_VERSION = 1;

export interface OfflineDestinationEntry {
  slug: string;
  savedAt: string;
  data: DestinationRecord;
}

export interface OfflineTripEntry {
  id: string;
  savedAt: string;
  data: TripRecord;
}

export interface OfflineQueuedAction {
  id: string;
  type: 'report';
  createdAt: string;
  payload: Record<string, unknown>;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('destinations')) {
        db.createObjectStore('destinations', { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains('trips')) {
        db.createObjectStore('trips', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('syncQueue')) {
        db.createObjectStore('syncQueue', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putItem<T>(storeName: string, value: T): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllItems<T>(storeName: string): Promise<T[]> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function deleteItem(storeName: string, key: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const offlineDb = {
  saveDestination: (dest: DestinationRecord) =>
    putItem<OfflineDestinationEntry>('destinations', {
      slug: dest.slug,
      savedAt: new Date().toISOString(),
      data: dest,
    }),
  getDestinations: () => getAllItems<OfflineDestinationEntry>('destinations'),
  removeDestination: (slug: string) => deleteItem('destinations', slug),

  saveTrip: (trip: TripRecord) =>
    putItem<OfflineTripEntry>('trips', {
      id: trip.id,
      savedAt: new Date().toISOString(),
      data: trip,
    }),
  getTrips: () => getAllItems<OfflineTripEntry>('trips'),
  removeTrip: (id: string) => deleteItem('trips', id),

  enqueueAction: (action: OfflineQueuedAction) => putItem<OfflineQueuedAction>('syncQueue', action),
  getQueuedActions: () => getAllItems<OfflineQueuedAction>('syncQueue'),
  removeQueuedAction: (id: string) => deleteItem('syncQueue', id),
};
