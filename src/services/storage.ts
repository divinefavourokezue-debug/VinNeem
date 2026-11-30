import {
  Agent,
  Tenant,
  Property,
  PaymentRecord,
  PromoBanner,
  MaintenanceTicket,
  OnboardingInquiry,
  CurrentUserSession,
  RegisteredUser,
  Landlord,
  AuditLogEntry,
  SubAdmin
} from '../types';
import { db, auth } from './firebase';
import { signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  onSnapshot,
  disableNetwork,
  enableNetwork
} from 'firebase/firestore';
import { hashPassword, isPasswordHashed } from '../utils/security';

const STORAGE_KEYS = {
  AGENTS: 'vinneem_agents_v3',
  PROPERTIES: 'vinneem_properties_v3',
  TENANTS: 'vinneem_tenants_v3',
  PAYMENTS: 'vinneem_payments_v3',
  PROMOS: 'vinneem_promos_v3',
  TICKETS: 'vinneem_tickets_v3',
  INQUIRIES: 'vinneem_inquiries_v3',
  USERS: 'vinneem_users_v3',
  LANDLORDS: 'vinneem_landlords_v3',
  COUNTER: 'vinneem_prop_counter_v3',
  SESSION: 'vinneem_session_v3',
  DELETED_TENANTS: 'vinneem_deleted_tenants_v2',
  DELETED_PROPERTIES: 'vinneem_deleted_props_v2',
  DELETED_LANDLORDS: 'vinneem_deleted_landlords_v2',
  DELETED_PROMOS: 'vinneem_deleted_promos_v3',
  DELETED_PAYMENTS: 'vinneem_deleted_payments_v2',
  AUDIT_LOGS: 'vinneem_audit_logs_v3',
  SUB_ADMINS: 'vinneem_sub_admins_v3',
};

// Helper to safely read from localStorage
function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

// Helper to safely write to localStorage
function writeLocal(key: string, data: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore quota issues
  }
}

// Helper to recursively strip undefined fields so Firestore setDoc never throws 'Unsupported field value: undefined'
function cleanForFirestore<T>(data: T): T {
  if (data === null || data === undefined) return data;
  return JSON.parse(JSON.stringify(data));
}

// Helper to race cloud Firestore operations with a timeout so UI promises resolve promptly while preserving real errors
function withTimeout<T>(promise: Promise<T>, ms: number = 6000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Firestore operation timed out after ${ms}ms`));
      }
    }, ms);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

// Listeners for real-time sync
type StoreListener = () => void;
const listeners = new Set<StoreListener>();

export function subscribeToStore(listener: StoreListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const notifyListeners = () => {
  listeners.forEach((l) => l());
};

// Helper to ensure each property has a unique M-code without renumbering existing properties or breaking tenant links
function normalizePropertiesList(props: Property[]): { normalized: Property[]; changed: boolean } {
  if (!props || props.length === 0) return { normalized: props, changed: false };

  let changed = false;
  const usedNumbers = new Set<number>();

  // First pass: register all valid existing unique M-numbers
  props.forEach((p) => {
    const match = (p.mId || '').trim().match(/^M(\d+)$/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > 0 && !usedNumbers.has(num)) {
        usedNumbers.add(num);
      }
    }
  });

  const allocateNextNumber = (): number => {
    let candidate = 1;
    while (usedNumbers.has(candidate)) {
      candidate++;
    }
    usedNumbers.add(candidate);
    return candidate;
  };

  const seenCodes = new Set<string>();

  const normalized = props.map((p) => {
    let code = '';
    const existingMatch = (p.mId || '').trim().match(/^M(\d+)$/i);
    if (existingMatch) {
      const candidateCode = `M${parseInt(existingMatch[1], 10)}`;
      if (!seenCodes.has(candidateCode)) {
        code = candidateCode;
      }
    }

    if (!code) {
      const nextNum = allocateNextNumber();
      code = `M${nextNum}`;
      changed = true;
    }
    seenCodes.add(code);

    const cleanTitle = (p.title || '').replace(/^M\d+\s*[-:]\s*/i, '').trim();
    const expectedTitle = `${code} - ${cleanTitle || code}`;
    if (p.mId !== code || p.title !== expectedTitle) {
      changed = true;
    }

    // Preserve unit details and ensure consistent door codes matching this house's code
    const updatedUnits = p.units?.map((u, uIdx) => {
      const doorIdx = uIdx + 1;
      const expectedDoorCode = `${code}-P${doorIdx}`;
      const expectedId = u.id || expectedDoorCode;
      if (u.doorCode !== expectedDoorCode || !u.id || !u.doorNumber) {
        changed = true;
      }
      return {
        ...u,
        id: expectedId,
        doorCode: expectedDoorCode,
        doorNumber: u.doorNumber || `Porte ${doorIdx}`
      };
    });

    return {
      ...p,
      mId: code,
      title: expectedTitle,
      units: updatedUnits
    };
  });

  return { normalized, changed };
}

const DEFAULT_AGENTS: Agent[] = [];

const DEFAULT_PROPERTIES: Property[] = [];

const DEFAULT_PROMOS: PromoBanner[] = [
  {
    id: 'promo-1',
    title: 'Architecture Sécurisée & Séquestre VinNeem',
    subtitle: 'Transactions locatives hautement sécurisées, conciergerie VIP et contrôle d’accès multi-niveaux certifié.',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
    videoUrl: 'https://videos.pexels.com/video-files/3773486/3773486-hd_1920_1080_30fps.mp4',
    badge: 'VinNeem Vérifié',
    ctaText: 'Explorer les Propriétés',
    targetAction: 'explore_properties',
    companyName: 'VinNeem Prestige & Escrow',
    whatsappNumber: '+22602569646'
  },
  {
    id: 'promo-2',
    title: 'Résidences de Prestige & Villas Sélectionnées',
    subtitle: 'Sélection privée de demeures d’exception à Ouagadougou et Abidjan avec titres fonciers vérifiés.',
    imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1600&q=80',
    badge: 'Collection Privée',
    ctaText: 'Voir le Répertoire',
    targetAction: 'rentals',
    companyName: 'VinNeem Prestige & Escrow',
    whatsappNumber: '+22602569646'
  },
  {
    id: 'promo-3',
    title: 'Portail Partenaires & Agences Immobilières',
    subtitle: 'Rejoignez le réseau d’agences certifiées VinNeem et bénéficiez de la gestion automatisée des baux.',
    imageUrl: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1600&q=80',
    badge: 'Gestion Directe',
    ctaText: 'Contacter l’Administration',
    targetAction: 'contact_admin',
    companyName: 'VinNeem Group',
    whatsappNumber: '+22602569646'
  }
];

// Clear legacy blacklist keys from previous versions that could block records across devices
try {
  localStorage.removeItem(STORAGE_KEYS.DELETED_TENANTS);
  localStorage.removeItem(STORAGE_KEYS.DELETED_PROPERTIES);
  localStorage.removeItem(STORAGE_KEYS.DELETED_LANDLORDS);
} catch (e) {}

let deletedTenantIds = new Set<string>();
let deletedPropertyIds = new Set<string>();
let deletedLandlordIds = new Set<string>();
let deletedPromoIds = new Set<string>();
const BANNED_REFS = new Set(['PHYS-568168', 'PHYS-525611']);
let deletedPaymentIds = new Set<string>(
  readLocal<string[]>(STORAGE_KEYS.DELETED_PAYMENTS, ['PHYS-568168', 'PHYS-525611'])
);
BANNED_REFS.forEach((r) => deletedPaymentIds.add(r));

let cachedAgents: Agent[] = readLocal<Agent[]>(STORAGE_KEYS.AGENTS, []);

let cachedProperties: Property[] = (() => {
  const raw = readLocal<Property[]>(STORAGE_KEYS.PROPERTIES, []);
  const { normalized, changed } = normalizePropertiesList(raw);
  if (changed) {
    writeLocal(STORAGE_KEYS.PROPERTIES, normalized);
  }
  return normalized;
})();

let cachedTenants: Tenant[] = readLocal<Tenant[]>(STORAGE_KEYS.TENANTS, []);
let cachedPayments: PaymentRecord[] = (() => {
  const loaded = readLocal<PaymentRecord[]>(STORAGE_KEYS.PAYMENTS, []);
  const cleaned = loaded.filter(
    (p) => !BANNED_REFS.has(p.escrowReference) && !deletedPaymentIds.has(p.id) && !deletedPaymentIds.has(p.escrowReference)
  );
  if (cleaned.length !== loaded.length) {
    writeLocal(STORAGE_KEYS.PAYMENTS, cleaned);
  }
  return cleaned;
})();
const BROKEN_MIXKIT_VIDEO_URL = 'https://assets.mixkit.co/videos/preview/mixkit-modern-apartment-architecture-and-interior-41525-large.mp4';
const WORKING_DEFAULT_PROMO_VIDEO_URL = 'https://videos.pexels.com/video-files/3773486/3773486-hd_1920_1080_30fps.mp4';

function sanitizePromoVideoUrl(p: PromoBanner): PromoBanner {
  if (p.videoUrl === BROKEN_MIXKIT_VIDEO_URL) {
    return { ...p, videoUrl: WORKING_DEFAULT_PROMO_VIDEO_URL };
  }
  return p;
}

// IndexedDB helper so locally uploaded large promo videos survive page refreshes even offline
const PROMO_IDB_NAME = 'vinneem_media_cache';
const PROMO_IDB_STORE = 'promo_videos';

function openPromoMediaDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(PROMO_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(PROMO_IDB_STORE)) {
          database.createObjectStore(PROMO_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function savePromoVideoToIDB(promoId: string, dataUrl: string): Promise<void> {
  const database = await openPromoMediaDB();
  if (!database) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = database.transaction(PROMO_IDB_STORE, 'readwrite');
      tx.objectStore(PROMO_IDB_STORE).put(dataUrl, promoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function loadPromoVideoFromIDB(promoId: string): Promise<string | null> {
  const database = await openPromoMediaDB();
  if (!database) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const tx = database.transaction(PROMO_IDB_STORE, 'readonly');
      const req = tx.objectStore(PROMO_IDB_STORE).get(promoId);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function deletePromoVideoFromIDB(promoId: string): Promise<void> {
  const database = await openPromoMediaDB();
  if (!database) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = database.transaction(PROMO_IDB_STORE, 'readwrite');
      tx.objectStore(PROMO_IDB_STORE).delete(promoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

let cachedPromos: PromoBanner[] = (() => {
  const loaded = readLocal<PromoBanner[]>(STORAGE_KEYS.PROMOS, [])
    .filter((p) => !deletedPromoIds.has(p.id))
    .map(sanitizePromoVideoUrl);
  return loaded.length > 0 ? loaded : DEFAULT_PROMOS.filter((p) => !deletedPromoIds.has(p.id));
})();
let cachedTickets: MaintenanceTicket[] = readLocal(STORAGE_KEYS.TICKETS, []);
let cachedInquiries: OnboardingInquiry[] = readLocal(STORAGE_KEYS.INQUIRIES, []);
let cachedUsers: RegisteredUser[] = readLocal(STORAGE_KEYS.USERS, []);
let cachedLandlords: Landlord[] = readLocal<Landlord[]>(STORAGE_KEYS.LANDLORDS, []);
let cachedAuditLogs: AuditLogEntry[] = readLocal<AuditLogEntry[]>(STORAGE_KEYS.AUDIT_LOGS, []);
let cachedSubAdmins: SubAdmin[] = readLocal<SubAdmin[]>(STORAGE_KEYS.SUB_ADMINS, []);
let nextPropCounter: number = readLocal(STORAGE_KEYS.COUNTER, 1);
let isSyncing = false;
let lastSyncError: string | null = null;
let lastSyncTime: number = 0;
// In-memory cache for chunked videos so they never need re-downloading
const promoVideoMemoryCache = new Map<string, string>();

// Hydrate any locally cached chunked promo videos from IndexedDB on startup
if (typeof window !== 'undefined') {
  cachedPromos.forEach((p) => {
    if (p.hasChunkedVideo && !p.videoUrl) {
      loadPromoVideoFromIDB(p.id).then((localVid) => {
        if (localVid) {
          promoVideoMemoryCache.set(p.id, localVid);
          const idx = cachedPromos.findIndex((cp) => cp.id === p.id);
          if (idx >= 0) {
            cachedPromos[idx] = { ...cachedPromos[idx], videoUrl: localVid };
            notifyListeners();
          }
        }
      });
    }
  });
}

async function loadChunkedVideoForPromo(promoId: string): Promise<string | null> {
  if (promoVideoMemoryCache.has(promoId)) {
    return promoVideoMemoryCache.get(promoId)!;
  }
  const idbVideo = await loadPromoVideoFromIDB(promoId);
  if (idbVideo) {
    promoVideoMemoryCache.set(promoId, idbVideo);
    return idbVideo;
  }
  try {
    const q = query(collection(db, 'promos', promoId, 'videoChunks'), orderBy('index', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    let assembled = '';
    snap.forEach((d) => {
      const data = d.data();
      if (data && data.data) {
        assembled += data.data;
      }
    });
    if (assembled) {
      promoVideoMemoryCache.set(promoId, assembled);
      await savePromoVideoToIDB(promoId, assembled);
      return assembled;
    }
    return null;
  } catch (err) {
    console.warn('Failed to load video chunks for promo:', promoId, err);
    return null;
  }
}

let fullSyncStarted = false;
let activeUnsubscribers: Array<() => void> = [];
let authDirectoryLoaded = false;
const listenerErrors = new Map<string, string>();
let lastWriteError: string | null = null;
let lastAuthError: string | null = null;
let authInitPromise: Promise<void> | null = null;

function formatFirestoreError(err: any): { isQuota: boolean; isPerm: boolean; message: string } {
  const code = String(err?.code || '');
  const msg = String(err?.message || err || '');
  const isQuota =
    code === 'resource-exhausted' ||
    msg.toLowerCase().includes('quota') ||
    msg.includes('resource-exhausted');
  const isPerm =
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions');

  if (isQuota) {
    return {
      isQuota: true,
      isPerm: false,
      message: 'Quota quotidien Firebase atteint : mode local actif (données sauvegardées en toute sécurité).'
    };
  }
  if (isPerm && lastAuthError) {
    return { isQuota: false, isPerm: true, message: lastAuthError };
  }
  return {
    isQuota: false,
    isPerm,
    message: msg || code || 'Erreur réseau Cloud'
  };
}

function recomputeSyncError(): void {
  for (const errMsg of listenerErrors.values()) {
    if (errMsg.toLowerCase().includes('quota')) {
      lastSyncError = errMsg;
      return;
    }
  }
  if (lastAuthError) {
    lastSyncError = lastAuthError;
    return;
  }
  if (listenerErrors.size > 0) {
    const first = listenerErrors.entries().next().value as [string, string] | undefined;
    lastSyncError = first ? `[${first[0]}] ${first[1]}` : null;
    return;
  }
  if (lastWriteError) {
    lastSyncError = lastWriteError;
    return;
  }
  lastSyncError = null;
}

function detachCloudListeners() {
  activeUnsubscribers.forEach((unsub) => {
    try {
      unsub();
    } catch {}
  });
  activeUnsubscribers = [];
  listenerErrors.clear();
  fullSyncStarted = false;
}

async function ensureFirebaseAnonAuth(): Promise<void> {
  if (authInitPromise) {
    return authInitPromise;
  }
  authInitPromise = (async () => {
    try {
      // CRITICAL: wait for persisted Email/Password or Anonymous auth state before inspecting currentUser
      await auth.authStateReady();
      if (auth.currentUser) {
        lastAuthError = null;
        recomputeSyncError();
        return;
      }
      await signInAnonymously(auth);
      lastAuthError = null;
      recomputeSyncError();
    } catch (authErr: any) {
      const code = authErr?.code || authErr?.message || String(authErr);
      console.warn('Anonymous auth sign-in warning:', code);
      if (String(code).includes('configuration-not-found') || String(code).includes('CONFIGURATION_NOT_FOUND')) {
        lastAuthError = 'Firebase Authentication is not initialized (CONFIGURATION_NOT_FOUND). Enable Authentication & Anonymous Sign-In in Firebase Console.';
      } else if (String(code).includes('operation-not-allowed') || String(code).includes('admin-restricted-operation')) {
        lastAuthError = 'Firebase Anonymous Sign-In is disabled. Enable Anonymous provider under Authentication > Sign-in method in Firebase Console.';
      } else {
        lastAuthError = `Firebase Auth error: ${code}`;
      }
      recomputeSyncError();
    } finally {
      authInitPromise = null;
    }
  })();
  return authInitPromise;
}

async function attachAllCloudListeners(): Promise<void> {
  if (fullSyncStarted) return;
  fullSyncStarted = true;

  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('vinneem_quota_exceeded');
    } catch {}
  }

  try {
    await enableNetwork(db).catch(() => {});
  } catch {}

  await ensureFirebaseAnonAuth();

  const collectionsList = [
    'agents',
    'properties',
    'tenants',
    'payments',
    'promos',
    'tickets',
    'inquiries',
    'users',
    'landlords',
    'audit_logs',
    'sub_admins'
  ];

  const snapshotReceived = new Set<string>();

  for (const colName of collectionsList) {
    try {
      const unsub = onSnapshot(
        collection(db, colName),
        (snapshot) => {
          snapshotReceived.add(colName);
          listenerErrors.delete(colName);
          const docs = snapshot ? snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) : [];

          if (colName === 'agents') {
            cachedAgents = docs as Agent[];
            writeLocal(STORAGE_KEYS.AGENTS, cachedAgents);
          }
          if (colName === 'properties') {
            const rawProps = docs as Property[];
            const { normalized } = normalizePropertiesList(rawProps);
            cachedProperties = normalized;
            writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
            storageService.syncAllPropertyUnitsWithActiveTenants();
          }
          if (colName === 'tenants') {
            const rawTenants = docs as Tenant[];
            cachedTenants = rawTenants;
            writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);
            deletedTenantIds.clear();
            storageService.syncAllPropertyUnitsWithActiveTenants();
          }
          if (colName === 'payments') {
            const rawPayments = docs as PaymentRecord[];
            cachedPayments = rawPayments.filter(
              (p) => !BANNED_REFS.has(p.escrowReference) && !deletedPaymentIds.has(p.id) && !deletedPaymentIds.has(p.escrowReference)
            );
            writeLocal(STORAGE_KEYS.PAYMENTS, cachedPayments);
          }
          if (colName === 'promos') {
            const rawPromos = (docs as PromoBanner[]).map(sanitizePromoVideoUrl);
            cachedPromos = rawPromos.map((p) => {
              if (p.hasChunkedVideo) {
                if (promoVideoMemoryCache.has(p.id)) {
                  return { ...p, videoUrl: promoVideoMemoryCache.get(p.id) };
                }
                const existing = cachedPromos.find((cp) => cp.id === p.id && cp.videoUrl && cp.videoUrl.length > 100);
                if (existing?.videoUrl) {
                  promoVideoMemoryCache.set(p.id, existing.videoUrl);
                  return { ...p, videoUrl: existing.videoUrl };
                }
                loadChunkedVideoForPromo(p.id).then((assembledVideo) => {
                  if (assembledVideo) {
                    const idx = cachedPromos.findIndex((cp) => cp.id === p.id);
                    if (idx >= 0) {
                      cachedPromos[idx] = { ...cachedPromos[idx], videoUrl: assembledVideo };
                      notifyListeners();
                    }
                  }
                });
              }
              return p;
            });
            writeLocal(STORAGE_KEYS.PROMOS, cachedPromos.map((p) => ({ ...p, videoUrl: p.hasChunkedVideo ? '' : p.videoUrl })));
          }
          if (colName === 'tickets') {
            cachedTickets = docs as MaintenanceTicket[];
            writeLocal(STORAGE_KEYS.TICKETS, cachedTickets);
          }
          if (colName === 'inquiries') {
            cachedInquiries = docs as OnboardingInquiry[];
            writeLocal(STORAGE_KEYS.INQUIRIES, cachedInquiries);
          }
          if (colName === 'users') {
            cachedUsers = docs as RegisteredUser[];
            writeLocal(STORAGE_KEYS.USERS, cachedUsers);
          }
          if (colName === 'landlords') {
            cachedLandlords = docs as Landlord[];
            writeLocal(STORAGE_KEYS.LANDLORDS, cachedLandlords);
          }
          if (colName === 'audit_logs') {
            cachedAuditLogs = docs as AuditLogEntry[];
            writeLocal(STORAGE_KEYS.AUDIT_LOGS, cachedAuditLogs);
          }
          if (colName === 'sub_admins') {
            cachedSubAdmins = docs as SubAdmin[];
            writeLocal(STORAGE_KEYS.SUB_ADMINS, cachedSubAdmins);
          }
          lastSyncTime = Date.now();
          recomputeSyncError();
          isSyncing = false;
          notifyListeners();
        },
        (error) => {
          const parsed = formatFirestoreError(error);
          if (parsed.isQuota) {
            console.warn(`Firestore quota reached on collection [${colName}]. Operating in local mode.`);
          } else {
            console.warn(`Firestore listener note for ${colName}:`, error?.code || error?.message);
          }
          listenerErrors.set(colName, parsed.message);
          recomputeSyncError();
          isSyncing = false;
          notifyListeners();
        }
      );
      activeUnsubscribers.push(unsub);
    } catch (err) {
      console.warn(`Could not attach listener for ${colName}:`, err);
    }
  }

  try {
    const counterDoc = await getDoc(doc(db, 'metadata', 'propertyCounter'));
    if (counterDoc.exists()) {
      nextPropCounter = counterDoc.data().value || nextPropCounter;
      writeLocal(STORAGE_KEYS.COUNTER, nextPropCounter);
    }
  } catch {
    // ignore
  }

  setTimeout(() => {
    if (fullSyncStarted) {
      storageService.liberateAllPropertiesWithoutActiveTenants();
    }
  }, 5000);
}

// Initialize Firebase auth immediately; attach private collection listeners only when signed in
export async function initFirebaseSync() {
  await ensureFirebaseAnonAuth();
  try {
    const rawSession = localStorage.getItem(STORAGE_KEYS.SESSION);
    if (rawSession) {
      await attachAllCloudListeners();
    }
  } catch {
    // Wait until sign-in
  }
}

// Start sync immediately
initFirebaseSync();

export const storageService = {
  getSyncStatus(): { isSyncing: boolean; lastSyncError: string | null; lastSyncTime: number } {
    return { isSyncing, lastSyncError, lastSyncTime };
  },
  async startAuthenticatedSync(): Promise<void> {
    await attachAllCloudListeners();
  },
  async upgradeFirebaseEmailSession(email: string, password: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();
    if (!cleanEmail.includes('@') || !cleanPassword || cleanPassword.length < 6) {
      return;
    }

    await auth.authStateReady();
    const prevUid = auth.currentUser?.uid || null;
    const prevWasAnon = auth.currentUser?.isAnonymous ?? true;

    if (auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.email?.toLowerCase() === cleanEmail) {
      lastAuthError = null;
      lastWriteError = null;
      recomputeSyncError();
      notifyListeners();
      return;
    }

    try {
      await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      lastAuthError = null;
      lastWriteError = null;
    } catch (err: any) {
      const code = String(err?.code || err?.message || '');
      if (
        code.includes('user-not-found') ||
        code.includes('invalid-credential') ||
        code.includes('wrong-password')
      ) {
        try {
          await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
          lastAuthError = null;
          lastWriteError = null;
        } catch (createErr: any) {
          const createCode = String(createErr?.code || createErr?.message || '');
          if (createCode.includes('email-already-in-use')) {
            lastAuthError = `Firebase Auth (${cleanEmail}) already exists with a different password. Use the original password or update it in Firebase Authentication.`;
          } else if (!createCode.includes('operation-not-allowed')) {
            lastAuthError = `Firebase Auth error: ${createCode}`;
          }
        }
      } else if (!code.includes('operation-not-allowed')) {
        lastAuthError = `Firebase Auth error: ${code}`;
      }
    }

    const newUid = auth.currentUser?.uid || null;
    const nowNonAnon = Boolean(auth.currentUser && !auth.currentUser.isAnonymous);

    // If session identity upgraded (e.g. from anon -> email user or switched accounts), re-subscribe cloud listeners cleanly
    if (fullSyncStarted && (newUid !== prevUid || (prevWasAnon && nowNonAnon))) {
      detachCloudListeners();
      await attachAllCloudListeners();
    } else {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async ensureAuthDirectoryLoaded(): Promise<void> {
    if (fullSyncStarted || authDirectoryLoaded) return;
    await ensureFirebaseAnonAuth();
    try {
      const results = await Promise.allSettled([
        withTimeout(getDocs(collection(db, 'agents')), 6000),
        withTimeout(getDocs(collection(db, 'tenants')), 6000),
        withTimeout(getDocs(collection(db, 'sub_admins')), 6000),
        withTimeout(getDocs(collection(db, 'users')), 6000)
      ]);
      const [agentRes, tenantRes, subAdminRes, userRes] = results;
      if (agentRes.status === 'fulfilled' && agentRes.value && !agentRes.value.empty) {
        cachedAgents = agentRes.value.docs.map((d) => ({ id: d.id, ...d.data() })) as Agent[];
      }
      if (tenantRes.status === 'fulfilled' && tenantRes.value && !tenantRes.value.empty) {
        cachedTenants = tenantRes.value.docs.map((d) => ({ id: d.id, ...d.data() })) as Tenant[];
      }
      if (subAdminRes.status === 'fulfilled' && subAdminRes.value && !subAdminRes.value.empty) {
        cachedSubAdmins = subAdminRes.value.docs.map((d) => ({ id: d.id, ...d.data() })) as SubAdmin[];
      }
      if (userRes.status === 'fulfilled' && userRes.value && !userRes.value.empty) {
        cachedUsers = userRes.value.docs.map((d) => ({ id: d.id, ...d.data() })) as RegisteredUser[];
      }
      if (results.some((r) => r.status === 'fulfilled')) {
        authDirectoryLoaded = true;
      }
    } catch (err) {
      console.warn('On-demand auth lookup note:', err);
    }
  },
  async refreshFromCloud(): Promise<{ success: boolean; count: number; error?: string }> {
    isSyncing = true;
    notifyListeners();
    try {
      await enableNetwork(db).catch(() => {});
      await ensureFirebaseAnonAuth();
      const snap = await withTimeout(getDocs(collection(db, 'tenants')), 7000);
      const fetchedTenants = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Tenant[];
      cachedTenants = fetchedTenants.filter((t) => t && t.id);
      writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);

      const propSnap = await withTimeout(getDocs(collection(db, 'properties')), 7000);
      if (!propSnap.empty) {
        const fetchedProps = propSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Property[];
        const { normalized } = normalizePropertiesList(fetchedProps.filter((p) => p && p.id));
        cachedProperties = normalized;
        writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
      }

      const agentSnap = await withTimeout(getDocs(collection(db, 'agents')), 7000);
      if (!agentSnap.empty) {
        cachedAgents = agentSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Agent[];
        writeLocal(STORAGE_KEYS.AGENTS, cachedAgents);
      }

      const landlordSnap = await withTimeout(getDocs(collection(db, 'landlords')), 7000);
      if (!landlordSnap.empty) {
        cachedLandlords = landlordSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as Landlord[];
        writeLocal(STORAGE_KEYS.LANDLORDS, cachedLandlords);
      }

      const subAdminSnap = await withTimeout(getDocs(collection(db, 'sub_admins')), 7000);
      if (!subAdminSnap.empty) {
        cachedSubAdmins = subAdminSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as SubAdmin[];
        writeLocal(STORAGE_KEYS.SUB_ADMINS, cachedSubAdmins);
      }

      this.syncAllPropertyUnitsWithActiveTenants();
      localStorage.removeItem('vinneem_quota_exceeded');
      lastSyncTime = Date.now();
      listenerErrors.clear();
      lastWriteError = null;
      recomputeSyncError();
      isSyncing = false;
      notifyListeners();
      return { success: true, count: cachedTenants.length };
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      if (parsed.isQuota) {
        localStorage.setItem('vinneem_quota_exceeded', 'true');
        disableNetwork(db).catch(() => {});
        lastWriteError = 'Quota quotidien Firebase atteint : mode local actif (sauvegarde hors-ligne active).';
      } else {
        console.warn('Manual Cloud Sync note:', err?.message || err);
        lastWriteError = parsed.message;
      }
      recomputeSyncError();
      isSyncing = false;
      notifyListeners();
      return { success: false, count: cachedTenants.length, error: lastSyncError || parsed.message };
    }
  },

  async logActivity(entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): Promise<AuditLogEntry> {
    const fullLog: AuditLogEntry = {
      id: entry.id || `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: entry.timestamp || new Date().toISOString(),
      actionType: entry.actionType,
      title: entry.title,
      description: entry.description,
      actorRole: entry.actorRole || 'agent',
      actorName: entry.actorName || 'Agent Immobilier',
      agentId: entry.agentId,
      tenantId: entry.tenantId,
      tenantName: entry.tenantName,
      tenantCode: entry.tenantCode,
      propertyId: entry.propertyId,
      propertyTitle: entry.propertyTitle,
      doorNumber: entry.doorNumber,
      amount: entry.amount,
      reference: entry.reference,
      badge: entry.badge,
    };

    cachedAuditLogs = [fullLog, ...cachedAuditLogs.filter((l) => l.id !== fullLog.id)];
    writeLocal(STORAGE_KEYS.AUDIT_LOGS, cachedAuditLogs);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'audit_logs', fullLog.id), cleanForFirestore(fullLog)), 6000);
    } catch (err) {
      console.warn('Firestore logActivity note:', err);
    }

    return fullLog;
  },

  async recordActivity(entry: Omit<AuditLogEntry, 'id' | 'timestamp'> & { id?: string; timestamp?: string }): Promise<AuditLogEntry> {
    return this.logActivity(entry);
  },

  getAuditLogs(agentId?: string): AuditLogEntry[] {
    const logsMap = new Map<string, AuditLogEntry>();

    // 1. Explicit persisted logs
    cachedAuditLogs.forEach((l) => {
      logsMap.set(l.id, l);
    });

    // 2. Synthesize historical tenant creation logs
    cachedTenants.forEach((t) => {
      const syntheticId = `synth-tenant-${t.id}`;
      const hasExistingLog = cachedAuditLogs.some(
        (l) => (l.actionType === 'tenant_created' && (l.tenantId === t.id || l.tenantCode === t.tenantCode)) || l.id === syntheticId
      );
      if (!hasExistingLog) {
        logsMap.set(syntheticId, {
          id: syntheticId,
          timestamp: t.createdAt || new Date().toISOString(),
          actionType: 'tenant_created',
          title: `Bail Établi & Locataire Enregistré : ${t.name}`,
          description: `Attribution de ${t.doorNumber || 'porte'} (${t.propertyTitle}) · Loyer mensuel: ${(t.rentAmount || 0).toLocaleString()} CFA${t.rentCaution ? ` · Caution Loyer: ${t.rentCaution.toLocaleString()} CFA` : ''}${t.oneaCaution ? ` · Caution ONEA: ${t.oneaCaution.toLocaleString()} CFA` : ''}`,
          actorRole: 'agent',
          actorName: 'Agent Immobilier',
          agentId: t.agentId,
          tenantId: t.id,
          tenantName: t.name,
          tenantCode: t.tenantCode,
          propertyTitle: t.propertyTitle,
          doorNumber: t.doorNumber,
          amount: t.rentAmount,
          badge: t.tenantCode
        });
      }
    });

    // 3. Synthesize historical payment logs
    cachedPayments.forEach((p) => {
      const syntheticId = `synth-payment-${p.id}`;
      const hasExistingLog = cachedAuditLogs.some(
        (l) => l.reference === p.escrowReference || l.id === syntheticId
      );
      if (!hasExistingLog) {
        const matchedTenant = cachedTenants.find(
          (t) => t.id === p.tenantId || (t.name && p.tenantName && t.name.toLowerCase() === p.tenantName.toLowerCase())
        );

        let payIso = new Date().toISOString();
        if (p.date) {
          const parsed = new Date(p.date);
          if (!isNaN(parsed.getTime())) {
            payIso = parsed.toISOString();
          }
        }

        logsMap.set(syntheticId, {
          id: syntheticId,
          timestamp: payIso,
          actionType: 'payment_received',
          title: `Paiement Loyer Encaissé : ${(p.amount || 0).toLocaleString()} CFA`,
          description: `Paiement validé pour ${p.tenantName} (${p.doorNumber || 'Porte'} · ${p.propertyTitle}) · Couverture: ${p.monthsCovered || 1} mois · Réf séquestre: ${p.escrowReference}`,
          actorRole: 'agent',
          actorName: 'Caissier / Agent',
          agentId: matchedTenant?.agentId,
          tenantId: p.tenantId,
          tenantName: p.tenantName,
          propertyTitle: p.propertyTitle,
          doorNumber: p.doorNumber,
          amount: p.amount,
          reference: p.escrowReference,
          badge: p.escrowReference
        });
      }
    });

    // 4. Synthesize maintenance ticket logs
    cachedTickets.forEach((tk) => {
      const syntheticId = `synth-ticket-${tk.id}`;
      const hasExistingLog = cachedAuditLogs.some((l) => l.id === syntheticId);
      if (!hasExistingLog) {
        const matchedTenant = cachedTenants.find(
          (t) => t.id === tk.tenantId || (t.name && tk.tenantName && t.name.toLowerCase() === tk.tenantName.toLowerCase())
        );
        logsMap.set(syntheticId, {
          id: syntheticId,
          timestamp: tk.createdAt || new Date().toISOString(),
          actionType: 'ticket_created',
          title: `Incident Signalé : ${tk.issueTitle}`,
          description: `Signalement technique [${tk.category.toUpperCase()}] pour ${tk.tenantName} (${tk.propertyTitle}) · Priorité: ${tk.priority.toUpperCase()}`,
          actorRole: 'tenant',
          actorName: tk.tenantName,
          agentId: matchedTenant?.agentId,
          tenantId: tk.tenantId,
          tenantName: tk.tenantName,
          propertyTitle: tk.propertyTitle,
          badge: tk.priority.toUpperCase()
        });
      }
    });

    let allLogs = Array.from(logsMap.values());

    // Filter by agentId if specified (only activities concerning tenants of this agent)
    if (agentId) {
      const agentTenantIds = new Set<string>();
      const agentTenantCodes = new Set<string>();
      const agentTenantNames = new Set<string>();
      cachedTenants.forEach((t) => {
        if (!t.agentId || t.agentId === agentId) {
          agentTenantIds.add(t.id);
          if (t.tenantCode) agentTenantCodes.add(t.tenantCode);
          if (t.name) agentTenantNames.add(t.name.trim().toLowerCase());
        }
      });

      allLogs = allLogs.filter((l) => {
        if (l.agentId && l.agentId === agentId) return true;
        if (l.tenantId && agentTenantIds.has(l.tenantId)) return true;
        if (l.tenantCode && agentTenantCodes.has(l.tenantCode)) return true;
        if (l.tenantName && agentTenantNames.has(l.tenantName.trim().toLowerCase())) return true;
        if (l.propertyTitle) {
          const propMatch = cachedProperties.some((p) => p.agentId === agentId && p.title.trim().toLowerCase() === l.propertyTitle?.trim().toLowerCase());
          if (propMatch) return true;
        }
        return false;
      });
    }

    return allLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  },

  getAgents(): Agent[] {
    return cachedAgents;
  },
  async saveAgent(agent: Agent): Promise<void> {
    const secureAgent = { ...agent };
    if (secureAgent.tempPassword && !isPasswordHashed(secureAgent.tempPassword)) {
      secureAgent.tempPassword = await hashPassword(secureAgent.tempPassword);
    }

    const idx = cachedAgents.findIndex((a) => a.id === secureAgent.id);
    if (idx >= 0) cachedAgents[idx] = secureAgent;
    else cachedAgents.push(secureAgent);
    writeLocal(STORAGE_KEYS.AGENTS, cachedAgents);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'agents', secureAgent.id), cleanForFirestore(secureAgent)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveAgent note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deleteAgent(id: string): Promise<void> {
    cachedAgents = cachedAgents.filter((a) => a.id !== id);
    writeLocal(STORAGE_KEYS.AGENTS, cachedAgents);
    cachedUsers = cachedUsers.filter((u) => u.id !== `user-${id}`);
    writeLocal(STORAGE_KEYS.USERS, cachedUsers);
    notifyListeners();

    try {
      await withTimeout(deleteDoc(doc(db, 'agents', id)), 6000);
      await withTimeout(deleteDoc(doc(db, 'users', `user-${id}`)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteAgent note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getSubAdmins(): SubAdmin[] {
    return cachedSubAdmins;
  },
  findSubAdminByIdentifier(identifier: string): SubAdmin | undefined {
    const clean = identifier.trim().toLowerCase();
    return cachedSubAdmins.find(
      (sa) => sa.email.trim().toLowerCase() === clean || sa.accessCode.trim().toLowerCase() === clean
    );
  },
  async saveSubAdmin(subAdmin: SubAdmin): Promise<void> {
    const secureSubAdmin = { ...subAdmin };
    if (secureSubAdmin.tempPassword && !isPasswordHashed(secureSubAdmin.tempPassword)) {
      secureSubAdmin.tempPassword = await hashPassword(secureSubAdmin.tempPassword);
    }

    const idx = cachedSubAdmins.findIndex((sa) => sa.id === secureSubAdmin.id);
    if (idx >= 0) cachedSubAdmins[idx] = secureSubAdmin;
    else cachedSubAdmins.push(secureSubAdmin);
    writeLocal(STORAGE_KEYS.SUB_ADMINS, cachedSubAdmins);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'sub_admins', secureSubAdmin.id), cleanForFirestore(secureSubAdmin)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveSubAdmin note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deleteSubAdmin(id: string): Promise<void> {
    cachedSubAdmins = cachedSubAdmins.filter((sa) => sa.id !== id);
    writeLocal(STORAGE_KEYS.SUB_ADMINS, cachedSubAdmins);
    notifyListeners();

    try {
      await withTimeout(deleteDoc(doc(db, 'sub_admins', id)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteSubAdmin note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getTenants(): Tenant[] {
    return cachedTenants;
  },
  async saveTenant(tenant: Tenant): Promise<Tenant> {
    const secureTenant = { ...tenant };
    if (!secureTenant.id) {
      secureTenant.id = `tenant-${Date.now()}`;
    }
    if (secureTenant.tempPassword && !isPasswordHashed(secureTenant.tempPassword)) {
      secureTenant.tempPassword = await hashPassword(secureTenant.tempPassword);
    }

    deletedTenantIds.delete(secureTenant.id);
    writeLocal(STORAGE_KEYS.DELETED_TENANTS, Array.from(deletedTenantIds));

    const idx = cachedTenants.findIndex((t) => t.id === secureTenant.id);
    const isNew = idx < 0;
    if (idx >= 0) cachedTenants[idx] = secureTenant;
    else cachedTenants.push(secureTenant);
    writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);
    this.syncAllPropertyUnitsWithActiveTenants(true);

    // Synchronize registered user login account specifically for this tenant ID
    const tenantUserId = `user-${secureTenant.id}`;
    const userIdx = cachedUsers.findIndex((u) => u.id === tenantUserId);
    const tenantUser: RegisteredUser = {
      id: tenantUserId,
      name: secureTenant.name,
      email: secureTenant.email,
      password: secureTenant.tempPassword,
      role: 'tenant',
      createdAt: secureTenant.createdAt || new Date().toISOString()
    };
    if (userIdx >= 0) {
      cachedUsers[userIdx] = tenantUser;
    } else {
      cachedUsers.push(tenantUser);
    }
    writeLocal(STORAGE_KEYS.USERS, cachedUsers);

    // Synchronize current session if active user is this tenant
    const currentSession = this.getSession();
    if (currentSession && (currentSession.id === secureTenant.id || currentSession.tenantDetails?.id === secureTenant.id)) {
      currentSession.name = secureTenant.name;
      currentSession.email = secureTenant.email;
      currentSession.tenantDetails = secureTenant;
      this.setSession(currentSession);
    }

    // Log activity in local audit history
    if (isNew) {
      this.logActivity({
        actionType: 'tenant_created',
        title: `Bail Établi & Locataire Enregistré : ${secureTenant.name}`,
        description: `Attribution de ${secureTenant.doorNumber || 'porte'} (${secureTenant.propertyTitle}) · Loyer mensuel: ${(secureTenant.rentAmount || 0).toLocaleString()} CFA${secureTenant.rentCaution ? ` · Caution Loyer: ${secureTenant.rentCaution.toLocaleString()} CFA` : ''}${secureTenant.oneaCaution ? ` · Caution ONEA: ${secureTenant.oneaCaution.toLocaleString()} CFA` : ''}`,
        actorRole: 'agent',
        actorName: currentSession?.name || 'Agent Immobilier',
        agentId: secureTenant.agentId,
        tenantId: secureTenant.id,
        tenantName: secureTenant.name,
        tenantCode: secureTenant.tenantCode,
        propertyTitle: secureTenant.propertyTitle,
        doorNumber: secureTenant.doorNumber,
        amount: secureTenant.rentAmount,
        badge: secureTenant.tenantCode
      });
    } else {
      this.logActivity({
        actionType: 'tenant_updated',
        title: `Dossier Locataire Mis à Jour : ${secureTenant.name}`,
        description: `Modification des paramètres de bail (${secureTenant.doorNumber || ''} - ${secureTenant.propertyTitle}) · Loyer: ${(secureTenant.rentAmount || 0).toLocaleString()} CFA`,
        actorRole: 'agent',
        actorName: currentSession?.name || 'Agent Immobilier',
        agentId: secureTenant.agentId,
        tenantId: secureTenant.id,
        tenantName: secureTenant.name,
        tenantCode: secureTenant.tenantCode,
        propertyTitle: secureTenant.propertyTitle,
        doorNumber: secureTenant.doorNumber,
        amount: secureTenant.rentAmount
      });
    }

    isSyncing = true;
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'tenants', secureTenant.id), cleanForFirestore(secureTenant)), 6000);
      await withTimeout(setDoc(doc(db, 'users', tenantUser.id), cleanForFirestore(tenantUser)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveTenant sync note:', parsed.message);
      lastWriteError = parsed.isQuota ? 'Quota Firebase atteint : Sauvegardé localement' : parsed.message;
    } finally {
      recomputeSyncError();
      isSyncing = false;
      notifyListeners();
    }

    return secureTenant;
  },
  async deleteTenant(id: string): Promise<void> {
    const cleanId = id.trim();
    const tenantToDelete = cachedTenants.find((t) => t.id === cleanId || t.id.includes(cleanId) || cleanId.includes(t.id));

    // Clean up local tenant cache immediately
    cachedTenants = cachedTenants.filter((t) => t.id !== cleanId && (!tenantToDelete || t.id !== tenantToDelete.id));
    writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);

    if (tenantToDelete) {
      // Clean up registered user login credentials for this tenant
      cachedUsers = cachedUsers.filter(
        (u) => u.id !== `user-${tenantToDelete.id}` && u.email.toLowerCase() !== tenantToDelete.email.toLowerCase()
      );
      writeLocal(STORAGE_KEYS.USERS, cachedUsers);
    }

    // Liberate any property units assigned to this tenant or property title
    for (const p of cachedProperties) {
      let changed = false;
      const units = p.units ? p.units.map((u) => {
        const matches =
          u.tenantId === cleanId ||
          (tenantToDelete && (
            u.tenantId === tenantToDelete.id ||
            (tenantToDelete.doorNumber && (u.doorNumber === tenantToDelete.doorNumber || u.doorCode === tenantToDelete.doorNumber))
          )) ||
          (tenantToDelete && tenantToDelete.propertyTitle && p.title.trim().toLowerCase() === tenantToDelete.propertyTitle.trim().toLowerCase() && u.status === 'rented' && !u.tenantId);

        if (matches) {
          changed = true;
          return {
            ...u,
            status: 'available' as const,
            tenantId: undefined,
            tenantName: undefined
          };
        }
        return u;
      }) : [];

      const matchesPropTitle = tenantToDelete && tenantToDelete.propertyTitle && p.title.trim().toLowerCase() === tenantToDelete.propertyTitle.trim().toLowerCase();

      if (changed || matchesPropTitle) {
        const hasAvailable = units.length === 0 || units.some((u) => u.status === 'available');
        const updatedProp: Property = {
          ...p,
          units,
          status: hasAvailable ? 'available' : 'rented'
        };
        const pIdx = cachedProperties.findIndex((x) => x.id === updatedProp.id);
        if (pIdx >= 0) cachedProperties[pIdx] = updatedProp;
        writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
        try {
          await withTimeout(setDoc(doc(db, 'properties', updatedProp.id), cleanForFirestore(updatedProp)), 4000);
        } catch (e) {
          // ignore
        }
      }
    }

    this.liberateAllPropertiesWithoutActiveTenants();
    notifyListeners();

    if (tenantToDelete) {
      this.logActivity({
        actionType: 'tenant_deleted',
        title: `Résiliation & Départ Locataire : ${tenantToDelete.name}`,
        description: `Bail résilié et libération de la porte ${tenantToDelete.doorNumber || ''} (${tenantToDelete.propertyTitle}). Logement remis au statut disponible.`,
        actorRole: 'agent',
        actorName: this.getSession()?.name || 'Agent Immobilier',
        agentId: tenantToDelete.agentId,
        tenantId: tenantToDelete.id,
        tenantName: tenantToDelete.name,
        tenantCode: tenantToDelete.tenantCode,
        propertyTitle: tenantToDelete.propertyTitle,
        doorNumber: tenantToDelete.doorNumber,
        badge: 'LIBÉRÉ'
      });
    }

    // Delete in Firestore
    try {
      await withTimeout(deleteDoc(doc(db, 'tenants', cleanId)), 6000);
      if (tenantToDelete && tenantToDelete.id !== cleanId) {
        await withTimeout(deleteDoc(doc(db, 'tenants', tenantToDelete.id)), 6000);
      }
      if (tenantToDelete) {
        await withTimeout(deleteDoc(doc(db, 'users', `user-${tenantToDelete.id}`)), 6000);
      }
      await withTimeout(deleteDoc(doc(db, 'users', `user-${cleanId}`)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteTenant note:', parsed.message);
      lastWriteError = parsed.isQuota ? 'Quota Firebase atteint : Supprimé localement' : parsed.message;
    } finally {
      recomputeSyncError();
      isSyncing = false;
      notifyListeners();
    }
  },

  getProperties(): Property[] {
    return cachedProperties;
  },
  async saveProperty(prop: Property): Promise<void> {
    if (!prop.mId) {
      prop.mId = this.getNextPropertyCode();
    }
    // Safeguard Firestore 1MB document limit
    if (prop.imageUrl && prop.imageUrl.length > 800000) {
      prop.imageUrl = 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80';
    }

    deletedPropertyIds.delete(prop.id);
    writeLocal(STORAGE_KEYS.DELETED_PROPERTIES, Array.from(deletedPropertyIds));

    const prevProp = cachedProperties.find((p) => p.id === prop.id);
    const idx = cachedProperties.findIndex((p) => p.id === prop.id);
    if (idx >= 0) cachedProperties[idx] = prop;
    else cachedProperties.push(prop);

    // Ensure unique M-codes without renumbering unrelated properties
    const { normalized } = normalizePropertiesList(cachedProperties);
    cachedProperties = normalized;
    writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);

    const savedProp = cachedProperties.find((p) => p.id === prop.id) || prop;

    // If property title changed on edit, keep linked tenants' propertyTitle synchronized
    if (prevProp && prevProp.title !== savedProp.title) {
      const affectedTenants: Tenant[] = [];
      cachedTenants = cachedTenants.map((t) => {
        if (t.propertyId === savedProp.id || t.propertyTitle === prevProp.title) {
          const updatedT = { ...t, propertyId: savedProp.id, propertyTitle: savedProp.title };
          affectedTenants.push(updatedT);
          return updatedT;
        }
        return t;
      });
      if (affectedTenants.length > 0) {
        writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);
        affectedTenants.forEach((ut) => {
          withTimeout(setDoc(doc(db, 'tenants', ut.id), cleanForFirestore(ut)), 6000).catch(() => {});
        });
      }
    }

    // Re-sync unit occupancy for this and all properties
    this.syncAllPropertyUnitsWithActiveTenants(false);

    await this.recordPropertyCodeUsed(savedProp.mId || prop.mId);
    notifyListeners();

    try {
      const targetDoc = cachedProperties.find((p) => p.id === prop.id) || savedProp;
      await withTimeout(setDoc(doc(db, 'properties', targetDoc.id), cleanForFirestore(targetDoc)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveProperty note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deleteProperty(id: string): Promise<void> {
    cachedProperties = cachedProperties.filter((p) => p.id !== id);

    // Preserve remaining properties' M-codes so existing tenant links do not break
    const { normalized } = normalizePropertiesList(cachedProperties);
    cachedProperties = normalized;

    if (cachedProperties.length === 0) {
      nextPropCounter = 1;
      writeLocal(STORAGE_KEYS.COUNTER, 1);
      try {
        await withTimeout(setDoc(doc(db, 'metadata', 'propertyCounter'), { value: 1 }), 6000);
      } catch (err) {}
    }

    writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
    notifyListeners();

    try {
      await withTimeout(deleteDoc(doc(db, 'properties', id)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteProperty note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getNextPropertyCode(): string {
    let maxNum = 0;
    cachedProperties.forEach((p) => {
      const m = (p.mId || p.title || '').match(/^M(\d+)\b/i);
      if (m) {
        const val = parseInt(m[1], 10);
        if (val > maxNum) maxNum = val;
      }
    });
    return `M${maxNum + 1}`;
  },
  async recordPropertyCodeUsed(code: string): Promise<void> {
    const match = code.match(/M(\d+)/i);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num >= nextPropCounter) {
        nextPropCounter = num + 1;
        writeLocal(STORAGE_KEYS.COUNTER, nextPropCounter);
        try {
          await setDoc(doc(db, 'metadata', 'propertyCounter'), { value: nextPropCounter });
        } catch (err) {
          // Ignore quota or connection errors
        }
      }
    }
  },
  normalizePropertyCodes(): void {
    const { normalized, changed } = normalizePropertiesList(cachedProperties);
    if (changed) {
      cachedProperties = normalized;
      writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
      notifyListeners();
    }
  },

  getPayments(): PaymentRecord[] {
    return cachedPayments.filter(
      (p) => !BANNED_REFS.has(p.escrowReference) && !deletedPaymentIds.has(p.id) && !deletedPaymentIds.has(p.escrowReference)
    );
  },
  async savePayment(pay: PaymentRecord): Promise<void> {
    deletedPaymentIds.delete(pay.id);
    deletedPaymentIds.delete(pay.escrowReference);
    writeLocal(STORAGE_KEYS.DELETED_PAYMENTS, Array.from(deletedPaymentIds));

    const idx = cachedPayments.findIndex((p) => p.id === pay.id);
    if (idx >= 0) cachedPayments[idx] = pay;
    else cachedPayments.push(pay);
    writeLocal(STORAGE_KEYS.PAYMENTS, cachedPayments);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'payments', pay.id), cleanForFirestore(pay)), 7000);
      lastSyncTime = Date.now();
      lastWriteError = null;

      this.logActivity({
        actionType: 'payment_received',
        title: `Paiement Loyer Encaissé : ${(pay.amount || 0).toLocaleString()} CFA`,
        description: `Paiement validé pour ${pay.tenantName} (${pay.doorNumber || 'Porte'} · ${pay.propertyTitle}) · ${pay.monthsCovered || 1} mois couvert(s) · Réf séquestre: ${pay.escrowReference}`,
        actorRole: 'agent',
        actorName: this.getSession()?.name || 'Caissier / Agent',
        tenantId: pay.tenantId,
        tenantName: pay.tenantName,
        propertyTitle: pay.propertyTitle,
        doorNumber: pay.doorNumber,
        amount: pay.amount,
        reference: pay.escrowReference,
        badge: pay.escrowReference
      });
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore savePayment note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deletePayment(idOrRef: string): Promise<void> {
    const cleanId = idOrRef.trim();
    const target = cachedPayments.find((p) => p.id === cleanId || p.escrowReference === cleanId);
    if (target) {
      deletedPaymentIds.add(target.id);
      deletedPaymentIds.add(target.escrowReference);
    } else {
      deletedPaymentIds.add(cleanId);
    }
    writeLocal(STORAGE_KEYS.DELETED_PAYMENTS, Array.from(deletedPaymentIds));

    cachedPayments = cachedPayments.filter((p) => p.id !== cleanId && p.escrowReference !== cleanId);
    writeLocal(STORAGE_KEYS.PAYMENTS, cachedPayments);
    notifyListeners();

    try {
      if (target) {
        await withTimeout(deleteDoc(doc(db, 'payments', target.id)), 7000);
      } else {
        await withTimeout(deleteDoc(doc(db, 'payments', cleanId)), 7000);
      }
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deletePayment note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getPromos(): PromoBanner[] {
    return cachedPromos;
  },
  async savePromo(promo: PromoBanner): Promise<{ success: boolean; error?: string }> {
    deletedPromoIds.delete(promo.id);
    writeLocal(STORAGE_KEYS.DELETED_PROMOS, Array.from(deletedPromoIds));

    const isDataUrlVideo = typeof promo.videoUrl === 'string' && promo.videoUrl.startsWith('data:');
    const isLargeVideo = isDataUrlVideo && promo.videoUrl!.length > 400000;

    // Check if video file exceeds 16MB limit
    if (isDataUrlVideo && promo.videoUrl!.length > 16000000) {
      return {
        success: false,
        error: 'Video file exceeds 12MB limit. Please use a shorter clip or lower resolution.'
      };
    }

    if (promo.imageUrl && promo.imageUrl.length > 800000) {
      promo.imageUrl = 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80';
    }

    const fullVideoUrl = promo.videoUrl || '';
    const promoDocToSave: PromoBanner = { ...promo };

    if (isLargeVideo && fullVideoUrl) {
      promoVideoMemoryCache.set(promo.id, fullVideoUrl);
      await savePromoVideoToIDB(promo.id, fullVideoUrl);
      promoDocToSave.hasChunkedVideo = true;
      promoDocToSave.videoUrl = ''; // Main document stays light (< 1MB)
    } else {
      promoDocToSave.hasChunkedVideo = false;
      if (fullVideoUrl) {
        promoVideoMemoryCache.set(promo.id, fullVideoUrl);
      } else {
        promoVideoMemoryCache.delete(promo.id);
        await deletePromoVideoFromIDB(promo.id);
      }
    }

    // Keep full video in memory so current UI displays it immediately
    const memoryPromo: PromoBanner = { ...promo, hasChunkedVideo: isLargeVideo, videoUrl: fullVideoUrl };
    const idx = cachedPromos.findIndex((p) => p.id === promo.id);
    if (idx >= 0) cachedPromos[idx] = memoryPromo;
    else cachedPromos.push(memoryPromo);
    writeLocal(STORAGE_KEYS.PROMOS, cachedPromos.map((p) => ({ ...p, videoUrl: p.hasChunkedVideo ? '' : p.videoUrl })));
    notifyListeners();

    try {
      if (isLargeVideo && fullVideoUrl) {
        // Slice video into 400KB chunks
        const CHUNK_SIZE = 400000;
        const totalChunks = Math.ceil(fullVideoUrl.length / CHUNK_SIZE);
        promoDocToSave.videoChunksCount = totalChunks;

        for (let i = 0; i < totalChunks; i++) {
          const chunkData = fullVideoUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          await setDoc(doc(db, 'promos', promo.id, 'videoChunks', `chunk_${i}`), {
            index: i,
            total: totalChunks,
            data: chunkData,
            updatedAt: Date.now()
          });
        }
      }

      await setDoc(doc(db, 'promos', promo.id), cleanForFirestore(promoDocToSave));
      return { success: true };
    } catch (err: any) {
      console.warn('Firestore savePromo error:', err);
      return { success: false, error: err?.message || 'Failed to save to cloud' };
    }
  },
  async deletePromo(id: string): Promise<void> {
    deletedPromoIds.add(id);
    writeLocal(STORAGE_KEYS.DELETED_PROMOS, Array.from(deletedPromoIds));
    promoVideoMemoryCache.delete(id);
    await deletePromoVideoFromIDB(id);
    cachedPromos = cachedPromos.filter((p) => p.id !== id);
    writeLocal(STORAGE_KEYS.PROMOS, cachedPromos.map((p) => ({ ...p, videoUrl: p.hasChunkedVideo ? '' : p.videoUrl })));
    notifyListeners();

    try {
      // Clean up video chunks subcollection if any
      const chunkSnap = await getDocs(collection(db, 'promos', id, 'videoChunks'));
      for (const d of chunkSnap.docs) {
        await deleteDoc(doc(db, 'promos', id, 'videoChunks', d.id));
      }
      await deleteDoc(doc(db, 'promos', id));
    } catch (err) {
      console.warn('Firestore deletePromo error:', err);
    }
  },

  getTickets(): MaintenanceTicket[] {
    return cachedTickets;
  },
  async saveTicket(ticket: MaintenanceTicket): Promise<void> {
    const idx = cachedTickets.findIndex((t) => t.id === ticket.id);
    if (idx >= 0) cachedTickets[idx] = ticket;
    else cachedTickets.push(ticket);
    writeLocal(STORAGE_KEYS.TICKETS, cachedTickets);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'tickets', ticket.id), cleanForFirestore(ticket)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveTicket note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getInquiries(): OnboardingInquiry[] {
    return cachedInquiries;
  },
  async saveInquiry(inquiry: OnboardingInquiry): Promise<void> {
    const idx = cachedInquiries.findIndex((i) => i.id === inquiry.id);
    if (idx >= 0) cachedInquiries[idx] = inquiry;
    else cachedInquiries.push(inquiry);
    writeLocal(STORAGE_KEYS.INQUIRIES, cachedInquiries);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'inquiries', inquiry.id), cleanForFirestore(inquiry)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveInquiry note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deleteInquiry(id: string): Promise<void> {
    cachedInquiries = cachedInquiries.filter((i) => i.id !== id);
    writeLocal(STORAGE_KEYS.INQUIRIES, cachedInquiries);
    notifyListeners();

    try {
      await withTimeout(deleteDoc(doc(db, 'inquiries', id)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteInquiry note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getUsers(): RegisteredUser[] {
    return cachedUsers;
  },
  async saveUser(user: RegisteredUser): Promise<void> {
    const secureUser = { ...user };
    if (secureUser.password && !secureUser.password.startsWith('sha256:') && !secureUser.password.startsWith('hashed:')) {
      secureUser.password = await hashPassword(secureUser.password);
    }

    const idx = cachedUsers.findIndex((u) => u.id === secureUser.id);
    if (idx >= 0) cachedUsers[idx] = secureUser;
    else cachedUsers.push(secureUser);
    writeLocal(STORAGE_KEYS.USERS, cachedUsers);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'users', secureUser.id), cleanForFirestore(secureUser)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveUser note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  findUserByEmail(email: string): RegisteredUser | undefined {
    const clean = email.trim().toLowerCase();
    return cachedUsers.find((u) => u.email.trim().toLowerCase() === clean);
  },

  getLandlords(): Landlord[] {
    return cachedLandlords;
  },
  async saveLandlord(landlord: Landlord): Promise<void> {
    const idx = cachedLandlords.findIndex((l) => l.id === landlord.id);
    if (idx >= 0) cachedLandlords[idx] = landlord;
    else cachedLandlords.push(landlord);
    writeLocal(STORAGE_KEYS.LANDLORDS, cachedLandlords);
    notifyListeners();

    try {
      await withTimeout(setDoc(doc(db, 'landlords', landlord.id), cleanForFirestore(landlord)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore saveLandlord note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },
  async deleteLandlord(id: string): Promise<void> {
    cachedLandlords = cachedLandlords.filter((l) => l.id !== id);
    writeLocal(STORAGE_KEYS.LANDLORDS, cachedLandlords);
    notifyListeners();

    try {
      await withTimeout(deleteDoc(doc(db, 'landlords', id)), 6000);
      lastSyncTime = Date.now();
      lastWriteError = null;
    } catch (err: any) {
      const parsed = formatFirestoreError(err);
      console.warn('Firestore deleteLandlord note:', parsed.message);
      lastWriteError = parsed.message;
    } finally {
      recomputeSyncError();
      notifyListeners();
    }
  },

  getSession(): CurrentUserSession | null {
    try {
      const item = localStorage.getItem(STORAGE_KEYS.SESSION);
      return item ? JSON.parse(item) : null;
    } catch {
      return null;
    }
  },
  setSession(session: CurrentUserSession | null): void {
    if (session) {
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
      attachAllCloudListeners().catch(() => {});
    } else {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      detachCloudListeners();
      authDirectoryLoaded = false;
      lastWriteError = null;
      lastAuthError = null;
      recomputeSyncError();

      // Clear Firebase Auth user on sign-out so shared devices never inherit prior non-anonymous privileges
      signOut(auth)
        .then(() => ensureFirebaseAnonAuth())
        .catch(() => {});

      // Clear cached confidential data from memory/localStorage on sign-out when online
      if (localStorage.getItem('vinneem_quota_exceeded') !== 'true') {
        cachedAgents = [];
        cachedTenants = [];
        cachedPayments = [];
        cachedTickets = [];
        cachedInquiries = [];
        cachedUsers = [];
        cachedLandlords = [];
        cachedAuditLogs = [];
        cachedSubAdmins = [];
        [
          STORAGE_KEYS.AGENTS,
          STORAGE_KEYS.TENANTS,
          STORAGE_KEYS.PAYMENTS,
          STORAGE_KEYS.TICKETS,
          STORAGE_KEYS.INQUIRIES,
          STORAGE_KEYS.USERS,
          STORAGE_KEYS.LANDLORDS,
          STORAGE_KEYS.AUDIT_LOGS,
          STORAGE_KEYS.SUB_ADMINS
        ].forEach((k) => {
          try {
            localStorage.removeItem(k);
          } catch {}
        });
      }
    }
    notifyListeners();
  },

  async pushAllLocalDataToFirebase(): Promise<{ success: boolean; propertiesCount: number; landlordsCount: number; tenantsCount: number; error?: string }> {
    let propSuccess = 0;
    let landlordSuccess = 0;
    let tenantSuccess = 0;
    let lastError: string | undefined = undefined;

    for (const p of cachedProperties) {
      try {
        await setDoc(doc(db, 'properties', p.id), cleanForFirestore(p));
        propSuccess++;
      } catch (err: any) {
        lastError = err?.code || err?.message || String(err);
      }
    }

    for (const l of cachedLandlords) {
      try {
        await setDoc(doc(db, 'landlords', l.id), cleanForFirestore(l));
        landlordSuccess++;
      } catch (err: any) {
        lastError = err?.code || err?.message || String(err);
      }
    }

    for (const a of cachedAgents) {
      try {
        await setDoc(doc(db, 'agents', a.id), cleanForFirestore(a));
      } catch (err: any) {
        lastError = err?.code || err?.message || String(err);
      }
    }

    for (const t of cachedTenants) {
      try {
        await setDoc(doc(db, 'tenants', t.id), cleanForFirestore(t));
        tenantSuccess++;
      } catch (err: any) {
        lastError = err?.code || err?.message || String(err);
      }
    }

    for (const pr of cachedPromos) {
      if (!deletedPromoIds.has(pr.id)) {
        try {
          await setDoc(doc(db, 'promos', pr.id), cleanForFirestore(pr));
        } catch (err: any) {
          lastError = err?.code || err?.message || String(err);
        }
      }
    }

    for (const sa of cachedSubAdmins) {
      try {
        await setDoc(doc(db, 'sub_admins', sa.id), cleanForFirestore(sa));
      } catch (err: any) {
        lastError = err?.code || err?.message || String(err);
      }
    }

    return {
      success: propSuccess === cachedProperties.length && landlordSuccess === cachedLandlords.length && tenantSuccess === cachedTenants.length,
      propertiesCount: propSuccess,
      landlordsCount: landlordSuccess,
      tenantsCount: tenantSuccess,
      error: lastError
    };
  },

  exportBackupJson(): string {
    const data = {
      agents: cachedAgents,
      properties: cachedProperties,
      tenants: cachedTenants,
      landlords: cachedLandlords,
      payments: cachedPayments,
      promos: cachedPromos,
      subAdmins: cachedSubAdmins,
      exportedAt: new Date().toISOString()
    };
    return JSON.stringify(data, null, 2);
  },

  async importBackupJson(jsonString: string): Promise<{ success: boolean; message: string }> {
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed.properties) && parsed.properties.length > 0) {
        cachedProperties = parsed.properties;
        writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
      }
      if (Array.isArray(parsed.landlords) && parsed.landlords.length > 0) {
        cachedLandlords = parsed.landlords;
        writeLocal(STORAGE_KEYS.LANDLORDS, cachedLandlords);
      }
      if (Array.isArray(parsed.agents) && parsed.agents.length > 0) {
        cachedAgents = parsed.agents;
        writeLocal(STORAGE_KEYS.AGENTS, cachedAgents);
      }
      if (Array.isArray(parsed.tenants) && parsed.tenants.length > 0) {
        cachedTenants = parsed.tenants;
        writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);
      }
      if (Array.isArray(parsed.subAdmins) && parsed.subAdmins.length > 0) {
        cachedSubAdmins = parsed.subAdmins;
        writeLocal(STORAGE_KEYS.SUB_ADMINS, cachedSubAdmins);
      }
      notifyListeners();
      await this.pushAllLocalDataToFirebase();
      return { success: true, message: 'Data imported and pushed to Firebase' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Invalid JSON' };
    }
  },

  syncAllPropertyUnitsWithActiveTenants(pushChangesToFirestore: boolean = false): void {
    let changed = false;
    const activeTenants = cachedTenants.filter((t) => !deletedTenantIds.has(t.id) && t.status !== 'suspended');
    const changedProps: Property[] = [];

    const extractMToken = (text?: string): string => {
      const m = (text || '').trim().match(/^(M\d+)\b/i);
      return m ? m[1].toUpperCase() : '';
    };

    const extractDoorToken = (text?: string): string => {
      const m = (text || '').trim().match(/^(?:porte|door|p)\s*[-#]?\s*(\d+)$/i);
      return m ? m[1] : '';
    };

    cachedProperties = cachedProperties.map((p) => {
      if (!p.units || p.units.length === 0) return p;

      const propMToken = extractMToken(p.mId || p.title);
      const propTitleLower = (p.title || '').trim().toLowerCase();

      let propChanged = false;
      const updatedUnits = p.units.map((u, idx) => {
        const doorIdx = idx + 1;
        const uDoorLower = (u.doorNumber || '').trim().toLowerCase();
        const uCodeLower = (u.doorCode || '').trim().toLowerCase();
        const uDoorNumToken = extractDoorToken(u.doorNumber);

        // Find matching active tenant for this exact property and unit
        const matchingTenant = activeTenants.find((t) => {
          // 1. Property match (exact ID first, then exact title, then exact M-code token — never prefix 'M1' matching 'M10')
          const matchesProperty = t.propertyId
            ? t.propertyId === p.id
            : (
                (t.propertyTitle && t.propertyTitle.trim().toLowerCase() === propTitleLower) ||
                (propMToken !== '' && extractMToken(t.propertyTitle) === propMToken)
              );

          if (!matchesProperty) return false;

          // 2. Unit / Door match
          if (u.tenantId && t.id === u.tenantId && (!t.doorNumber || t.doorNumber.trim().toLowerCase() === uDoorLower || t.doorNumber.trim().toLowerCase() === uCodeLower)) {
            return true;
          }

          const tDoorLower = (t.doorNumber || '').trim().toLowerCase();
          if (!tDoorLower) return false;

          if (
            tDoorLower === uDoorLower ||
            tDoorLower === uCodeLower ||
            tDoorLower === `${uDoorLower} (${uCodeLower})`
          ) {
            return true;
          }

          const tDoorNumToken = extractDoorToken(t.doorNumber);
          if (tDoorNumToken && uDoorNumToken && tDoorNumToken === uDoorNumToken) {
            return true;
          }

          if (propMToken && tDoorLower === `${propMToken.toLowerCase()}-p${doorIdx}`) {
            return true;
          }

          return false;
        });

        if (matchingTenant) {
          // Only populate tenant rent from unit price if tenant rent is unset/0
          if (u.price > 0 && (!matchingTenant.rentAmount || matchingTenant.rentAmount <= 0)) {
            matchingTenant.rentAmount = u.price;
            matchingTenant.monthlyRpcFee = u.price;
            const tIdx = cachedTenants.findIndex((t) => t.id === matchingTenant.id);
            if (tIdx >= 0) {
              cachedTenants[tIdx] = { ...matchingTenant };
              writeLocal(STORAGE_KEYS.TENANTS, cachedTenants);
            }
          }

          if (u.status !== 'rented' || u.tenantId !== matchingTenant.id || u.tenantName !== matchingTenant.name) {
            propChanged = true;
            return {
              ...u,
              status: 'rented' as const,
              tenantId: matchingTenant.id,
              tenantName: matchingTenant.name
            };
          }
        } else {
          if (u.status !== 'available' || u.tenantId || u.tenantName) {
            propChanged = true;
            const availableUnit = {
              ...u,
              status: 'available' as const
            };
            delete availableUnit.tenantId;
            delete availableUnit.tenantName;
            return availableUnit;
          }
        }
        return u;
      });

      if (propChanged) {
        changed = true;
        const allRented = updatedUnits.length > 0 && updatedUnits.every((u) => u.status === 'rented');
        const updatedProp: Property = {
          ...p,
          units: updatedUnits,
          status: allRented ? 'rented' : 'available'
        };
        changedProps.push(updatedProp);
        return updatedProp;
      }
      return p;
    });

    if (changed) {
      writeLocal(STORAGE_KEYS.PROPERTIES, cachedProperties);
      if (pushChangesToFirestore) {
        changedProps.forEach((cp) => {
          withTimeout(setDoc(doc(db, 'properties', cp.id), cleanForFirestore(cp)), 2500).catch(() => {});
        });
      }
      notifyListeners();
    }
  },

  liberateAllPropertiesWithoutActiveTenants(): void {
    this.syncAllPropertyUnitsWithActiveTenants(false);
  }
};
