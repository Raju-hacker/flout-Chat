import { useEffect, useState } from 'react';

const DB_NAME = 'flout-offline-db';
const DB_VERSION = 1;
const BLOB_STORE = 'files';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const blobUrlCache = new Map<string, string>();

/** Normalizes File/Blob into a clean typed Blob so IndexedDB restores MIME types reliably across browsers. */
async function normalizeBlob(
  blob: Blob,
  fallbackMime?: string,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  const mime = blob.type || fallbackMime || 'application/octet-stream';
  if (typeof FileReader !== 'undefined') {
    try {
      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onprogress = e => {
          if (e.lengthComputable && e.total > 0) {
            onProgress?.(Math.min(70, Math.round((e.loaded / e.total) * 70)));
          }
        };
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
        reader.readAsArrayBuffer(blob);
      });
      return new Blob([buffer], { type: mime });
    } catch {
      return blob;
    }
  }
  try {
    const buffer = await blob.arrayBuffer();
    onProgress?.(70);
    return new Blob([buffer], { type: mime });
  } catch {
    return blob;
  }
}

/** Persists a file or voice blob in IndexedDB with progress reporting so offline attachments survive reloads. */
export async function saveOfflineBlob(
  key: string,
  blob: Blob,
  mimeType?: string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  onProgress?.(0);
  const normalized = await normalizeBlob(blob, mimeType || blob.type, onProgress);
  onProgress?.(78);
  const objectUrl = URL.createObjectURL(normalized);
  blobUrlCache.set(key, objectUrl);
  const db = await openDb();
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(BLOB_STORE, 'readwrite');
        tx.objectStore(BLOB_STORE).put(normalized, key);
        onProgress?.(92);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  onProgress?.(100);
  return `idb://${key}`;
}

export async function resolveOfflineUrl(
  url: string | null | undefined,
  fallbackMime?: string,
): Promise<string | null> {
  if (!url) return null;
  if (!url.startsWith('idb://')) return url;
  const key = url.slice(6);
  const cached = blobUrlCache.get(key);
  if (cached) return cached;
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(key);
      req.onsuccess = () => {
        const raw = req.result as Blob | undefined;
        if (!raw) return resolve(null);
        const typed = raw.type
          ? raw
          : new Blob([raw], { type: fallbackMime || 'application/octet-stream' });
        const objUrl = URL.createObjectURL(typed);
        blobUrlCache.set(key, objUrl);
        resolve(objUrl);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getCachedOfflineUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!url.startsWith('idb://')) return url;
  return blobUrlCache.get(url.slice(6)) ?? null;
}

export async function clearOfflineBlobs(): Promise<void> {
  blobUrlCache.forEach(u => URL.revokeObjectURL(u));
  blobUrlCache.clear();
  const db = await openDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function useResolvedMediaUrl(
  url: string | null | undefined,
  fallbackMime?: string,
): string | null {
  const [resolved, setResolved] = useState<string | null>(() => getCachedOfflineUrl(url));
  useEffect(() => {
    if (!url) {
      setResolved(null);
      return;
    }
    if (!url.startsWith('idb://')) {
      setResolved(url);
      return;
    }
    const immediate = getCachedOfflineUrl(url);
    if (immediate) {
      setResolved(immediate);
      return;
    }
    let active = true;
    resolveOfflineUrl(url, fallbackMime).then(res => {
      if (active) setResolved(res);
    });
    return () => {
      active = false;
    };
  }, [url, fallbackMime]);
  return resolved;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Triggers a reliable download for blob:, data:, idb://, or remote URLs while reporting progress (0–100%). */
export async function downloadMediaFile(
  url: string | null | undefined,
  filename: string,
  fallbackMime?: string,
  onProgress?: (percent: number) => void,
): Promise<boolean> {
  if (!url) return false;
  onProgress?.(0);

  const resolved = await resolveOfflineUrl(url, fallbackMime);
  if (!resolved) return false;
  onProgress?.(20);

  const trigger = (href: string, revokeAfter = false) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename || 'download';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (revokeAfter) setTimeout(() => URL.revokeObjectURL(href), 2000);
  };

  if (resolved.startsWith('blob:') || resolved.startsWith('data:')) {
    if (onProgress) {
      onProgress(55);
      await sleep(70);
      onProgress(85);
      await sleep(70);
    }
    trigger(resolved, false);
    onProgress?.(100);
    return true;
  }

  try {
    const res = await fetch(resolved);
    if (!res.ok) throw new Error('Network error');

    const totalHeader = res.headers.get('content-length');
    const total = totalHeader ? parseInt(totalHeader, 10) : 0;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (total > 0) {
            onProgress?.(Math.min(98, Math.max(20, Math.round((received / total) * 100))));
          } else {
            onProgress?.(Math.min(92, 20 + Math.round(received / 4096) * 5));
          }
        }
      }

      const contentType = res.headers.get('content-type') || fallbackMime || 'application/octet-stream';
      const blob = new Blob(chunks as BlobPart[], { type: contentType });
      const objectUrl = URL.createObjectURL(blob);
      trigger(objectUrl, true);
      onProgress?.(100);
      return true;
    }

    const blob = await res.blob();
    onProgress?.(90);
    const objectUrl = URL.createObjectURL(blob);
    trigger(objectUrl, true);
    onProgress?.(100);
    return true;
  } catch {
    if (onProgress) {
      onProgress(65);
      await sleep(70);
    }
    trigger(resolved, false);
    onProgress?.(100);
    return true;
  }
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return isOnline;
}

const OUTBOX_KEY = 'flout-offline-outbox';

export function getOutboxIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

export function setOutboxIds(ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function enqueueOfflineMessage(id: string) {
  const list = getOutboxIds();
  if (!list.includes(id)) {
    list.push(id);
    setOutboxIds(list);
  }
  window.dispatchEvent(new CustomEvent('flout-outbox-change'));
}

export function flushOfflineOutbox(onFlush?: (ids: string[]) => void): number {
  const list = getOutboxIds();
  if (!list.length) return 0;
  setOutboxIds([]);
  onFlush?.(list);
  window.dispatchEvent(new CustomEvent('flout-outbox-change'));
  return list.length;
}
