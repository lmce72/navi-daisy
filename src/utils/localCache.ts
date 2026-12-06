/**
 * IndexedDB Local Cache for AstroScope Navi:
 * - Persists full app state snapshots (no 5MB localStorage ceiling for wallpapers / board images)
 * - Caches remote cloud fonts & wallpapers as binary Blobs -> instant local blob: URLs (0ms load)
 */

const DB_NAME = 'astroscope_local_cache_v1'
const DB_VERSION = 1
const STORE_KV = 'kv'
const STORE_BLOBS = 'blobs'

interface BlobRecord {
  url: string
  blob: Blob
  size: number
  updatedAt: number
}

const memoryBlobUrls = new Map<string, string>()
let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV)
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'url' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'))
  })
  return dbPromise
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite')
      tx.objectStore(STORE_KV).put(value, key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore in restricted environments
  }
}

export async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb()
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly')
      const req = tx.objectStore(STORE_KV).get(key)
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

export async function idbGetBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openDb()
    const cached = await new Promise<BlobRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly')
      const req = tx.objectStore(STORE_BLOBS).get(key)
      req.onsuccess = () => resolve(req.result as BlobRecord | undefined)
      req.onerror = () => reject(req.error)
    })
    return cached?.blob ?? null
  } catch {
    return null
  }
}

export async function idbPutBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openDb()
    const record: BlobRecord = {
      url: key,
      blob,
      size: blob.size,
      updatedAt: Date.now(),
    }
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readwrite')
      tx.objectStore(STORE_BLOBS).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore IDB write error
  }
}

/**
 * Fetch a remote binary resource (cloud font, wallpaper) and cache its Blob in IndexedDB.
 * Returns the raw Blob directly (ideal for FontFace ArrayBuffer loading in MV3 extensions).
 */
export async function getOrCacheBlob(url: string): Promise<Blob | null> {
  const clean = url.trim()
  if (!clean || !/^https?:\/\//i.test(clean)) return null

  try {
    const db = await openDb()
    const cached = await new Promise<BlobRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly')
      const req = tx.objectStore(STORE_BLOBS).get(clean)
      req.onsuccess = () => resolve(req.result as BlobRecord | undefined)
      req.onerror = () => reject(req.error)
    })
    if (cached?.blob) return cached.blob
  } catch {
    // fall through to network fetch
  }

  try {
    const res = await fetch(clean, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const record: BlobRecord = {
      url: clean,
      blob,
      size: blob.size,
      updatedAt: Date.now(),
    }
    try {
      const db = await openDb()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_BLOBS, 'readwrite')
        tx.objectStore(STORE_BLOBS).put(record)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      // ignore IDB write error
    }
    return blob
  } catch {
    return null
  }
}

/**
 * Fetch a remote binary resource (cloud font, wallpaper) and cache its Blob in IndexedDB.
 * Returns a local `blob:` object URL for instant reuse.
 */
export async function getOrCacheBlobUrl(url: string): Promise<string> {
  const clean = url.trim()
  if (!clean || !/^https?:\/\//i.test(clean)) return clean

  const inMem = memoryBlobUrls.get(clean)
  if (inMem) return inMem

  const blob = await getOrCacheBlob(clean)
  if (!blob) return clean
  const objUrl = URL.createObjectURL(blob)
  memoryBlobUrls.set(clean, objUrl)
  return objUrl
}

export interface LocalCacheStats {
  blobCount: number
  blobBytes: number
  hasSnapshot: boolean
  snapshotUpdatedAt: number | null
}

export async function getLocalCacheStats(): Promise<LocalCacheStats> {
  try {
    const db = await openDb()
    const blobs = await new Promise<BlobRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly')
      const req = tx.objectStore(STORE_BLOBS).getAll()
      req.onsuccess = () => resolve((req.result as BlobRecord[]) || [])
      req.onerror = () => reject(req.error)
    })
    const meta = await idbGet<{ updatedAt?: number }>('snapshot_meta')
    const blobBytes = blobs.reduce((sum, r) => sum + (r.size || r.blob?.size || 0), 0)
    return {
      blobCount: blobs.length,
      blobBytes,
      hasSnapshot: Boolean(meta?.updatedAt),
      snapshotUpdatedAt: meta?.updatedAt ?? null,
    }
  } catch {
    return { blobCount: 0, blobBytes: 0, hasSnapshot: false, snapshotUpdatedAt: null }
  }
}

export async function clearAllLocalCache(): Promise<void> {
  for (const objUrl of memoryBlobUrls.values()) {
    URL.revokeObjectURL(objUrl)
  }
  memoryBlobUrls.clear()
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_KV, STORE_BLOBS], 'readwrite')
      tx.objectStore(STORE_KV).clear()
      tx.objectStore(STORE_BLOBS).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore
  }
  // Also clear Service Worker caches if available
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('astroscope-')).map((k) => caches.delete(k)))
    } catch {
      // ignore
    }
  }
}
