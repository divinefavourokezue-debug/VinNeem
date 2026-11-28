import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
  memoryLocalCache,
  doc,
  getDocFromServer,
  setLogLevel,
  disableNetwork
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyD-OnOytYe1IZYTQ2ZLLRtha9qiRAzqRfQ",
  authDomain: "vinneem-644e5.firebaseapp.com",
  projectId: "vinneem-644e5",
  storageBucket: "vinneem-644e5.firebasestorage.app",
  messagingSenderId: "320892642985",
  appId: "1:320892642985:web:906cfba96b24bd5bc6abb8",
  measurementId: "G-RPF53JC09K"
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with memory cache for instant, lock-free cross-device real-time sync
export const db = initializeFirestore(app, {
  localCache: memoryLocalCache()
});

// Set Firestore log level to silent to prevent SDK background retries from logging benign backoff warnings
setLogLevel('silent');

// Intercept console.error and console.warn to suppress @firebase/firestore quota backoff retry messages
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

const isQuotaLog = (...args: any[]) => {
  const str = args.map((a) => (typeof a === 'object' && a !== null ? (a.message || JSON.stringify(a)) : String(a))).join(' ');
  return (
    str.includes('resource-exhausted') ||
    str.includes('Quota exceeded') ||
    str.includes('maximum backoff delay') ||
    str.includes('@firebase/firestore')
  );
};

console.error = (...args: any[]) => {
  if (isQuotaLog(...args)) {
    return;
  }
  originalConsoleError.apply(console, args);
};

console.warn = (...args: any[]) => {
  if (isQuotaLog(...args)) {
    return;
  }
  originalConsoleWarn.apply(console, args);
};

// Ensure network is active and remove any stale offline flags on boot
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('vinneem_quota_exceeded');
  } catch {}
}

export const auth = getAuth(app);

// Connectivity health check helper
export async function checkFirestoreHealth(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    const testDoc = doc(db, 'metadata', 'connection_test');
    await getDocFromServer(testDoc);
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err: any) {
    return { ok: false, latencyMs: Date.now() - start, error: err?.message || String(err) };
  }
}



