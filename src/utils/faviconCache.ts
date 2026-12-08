import { idbGet, idbGetBlob, idbPutBlob, idbSet } from './localCache'
import { buildInlineSvgDataUri, fetchIconifyBatch, parseIconifyUrl } from './iconifyCache'
import { parseIconSpec, resolveDisplayIconUrl } from './iconStyle'

const DEFAULT_WORKER_ORIGIN = 'https://navi-daisy.rss-cf-proxy.workers.dev'
const MISS_TTL_MS = 24 * 60 * 60 * 1000 // 24h local negative cache

export type ResolvedFavicon =
  | { kind: 'img'; src: string }
  | { kind: 'fallback' }

// Fast synchronous in-memory cache so re-renders & repeat cards hit in 0ms
const memoryIcons = new Map<string, ResolvedFavicon>()
const inFlight = new Map<string, Promise<ResolvedFavicon>>()

function workerApiOrigin(): string {
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin
  }
  return DEFAULT_WORKER_ORIGIN
}

/**
 * Extract target hostname if `rawIcon` is a domain favicon URL (either our `/api/favicon`,
 * legacy `google.com/s2/favicons`, or `icons.duckduckgo.com/ip3`) or empty.
 * Returns `''` when `rawIcon` is a local `data:` URL, an Iconify URL, or a custom image URL.
 */
export function extractFaviconDomain(rawIcon?: string, siteUrl?: string): string {
  const base = parseIconSpec(rawIcon).base.trim()
  if (base) {
    // Local inline data URL or Iconify SVG -> NOT a domain favicon
    if (base.startsWith('data:') || base.startsWith('blob:')) return ''
    if (/^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)) {
      return ''
    }
    // Our own Worker favicon URL
    if (base.startsWith('/api/favicon') || /\/api\/favicon\b/i.test(base)) {
      try {
        const u = new URL(base, DEFAULT_WORKER_ORIGIN)
        const d = (u.searchParams.get('domain') || '').trim().toLowerCase()
        if (d) return d
      } catch {
        // ignore
      }
    }
    // Legacy Google S2 favicon URL -> transparently upgrade to Worker/local pipeline!
    if (/^https?:\/\/(?:www\.)?google\.com\/s2\/favicons/i.test(base) || /gstatic\.com\/faviconV2/i.test(base)) {
      try {
        const u = new URL(base)
        const d = (u.searchParams.get('domain') || u.searchParams.get('url') || '')
          .replace(/^https?:\/\//i, '')
          .replace(/[/?#].*$/, '')
          .trim()
          .toLowerCase()
        if (d) return d
      } catch {
        // ignore
      }
    }
    // DuckDuckGo favicon URL
    if (/^https?:\/\/icons\.duckduckgo\.com\/ip3\//i.test(base)) {
      const m = base.match(/\/ip3\/([^/?#]+)\.ico/i)
      if (m?.[1]) return decodeURIComponent(m[1]).toLowerCase()
    }
    // Custom direct image URL (user manually pasted a custom logo PNG/SVG URL)
    return ''
  }

  if (siteUrl) {
    try {
      return new URL(siteUrl).hostname.toLowerCase()
    } catch {
      return ''
    }
  }
  return ''
}

/**
 * Synchronous fast-path check:
 * - Local `data:` / `blob:` icons -> immediate return (no multi-tier pipeline)
 * - Iconify icons -> immediate accent-tinted URL
 * - Already cached in memory -> immediate return
 */
export function peekSmartFaviconSync(
  rawIcon: string | undefined,
  siteUrl: string | undefined,
  fallbackAccentHex: string,
): ResolvedFavicon | null {
  const base = parseIconSpec(rawIcon).base.trim()
  if (base.startsWith('data:') || base.startsWith('blob:')) {
    return { kind: 'img', src: base }
  }
  if (/^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)) {
    const resolved = resolveDisplayIconUrl(rawIcon, fallbackAccentHex)
    const parsedIconify = parseIconifyUrl(resolved)
    if (parsedIconify) {
      const cachedDataUri = buildInlineSvgDataUri(parsedIconify.iconId, parsedIconify.color || fallbackAccentHex)
      if (cachedDataUri) {
        return { kind: 'img', src: cachedDataUri }
      }
      // Return null so async resolver fetches via batch JSON API instead of hitting rate-limited .svg endpoint
      return null
    }
    return { kind: 'img', src: resolved }
  }

  const domain = extractFaviconDomain(rawIcon, siteUrl)
  if (!domain) {
    if (!base) return { kind: 'fallback' }
    const mem = memoryIcons.get(`custom:${base}`)
    return mem ?? { kind: 'img', src: base }
  }

  return memoryIcons.get(domain) ?? null
}

/**
 * Multi-tier local-first favicon resolver:
 * 0. Local icon (`data:` / `blob:` / IndexedDB local blob cache) -> immediate, no network hops
 * 1. Worker KV persistent cache (`/api/favicon?domain=...`) -> caches winning icon into IndexedDB
 * 2. Online direct fallback (only if Worker is unreachable / offline) -> caches into IndexedDB
 * 3. Unified fallback (`kind: 'fallback'`) -> renders crisp accent-colored Lucide Globe icon
 */
export async function resolveSmartFavicon(
  rawIcon: string | undefined,
  siteUrl: string | undefined,
  fallbackAccentHex: string,
): Promise<ResolvedFavicon> {
  const syncHit = peekSmartFaviconSync(rawIcon, siteUrl, fallbackAccentHex)
  if (syncHit) return syncHit

  const base = parseIconSpec(rawIcon).base.trim()
  if (/^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)) {
    const resolved = resolveDisplayIconUrl(rawIcon, fallbackAccentHex)
    const parsedIconify = parseIconifyUrl(resolved)
    if (parsedIconify) {
      await fetchIconifyBatch([parsedIconify.iconId])
      const dataUri = buildInlineSvgDataUri(parsedIconify.iconId, parsedIconify.color || fallbackAccentHex)
      if (dataUri) {
        return { kind: 'img', src: dataUri }
      }
    }
    return { kind: 'img', src: resolved }
  }

  const domain = extractFaviconDomain(rawIcon, siteUrl)
  if (!domain) {
    const base = parseIconSpec(rawIcon).base.trim()
    return base ? { kind: 'img', src: base } : { kind: 'fallback' }
  }

  const existing = inFlight.get(domain)
  if (existing) return existing

  const task = (async (): Promise<ResolvedFavicon> => {
    const blobKey = `favicon:${domain}`
    const missKey = `favicon_miss:${domain}`

    // Tier 0: Check local IndexedDB cache first (if present, skip all network steps!)
    const localBlob = await idbGetBlob(blobKey)
    if (localBlob && localBlob.size > 0) {
      const objUrl = URL.createObjectURL(localBlob)
      const res: ResolvedFavicon = { kind: 'img', src: objUrl }
      memoryIcons.set(domain, res)
      return res
    }

    const missAt = await idbGet<number>(missKey)
    if (missAt && Date.now() - missAt < MISS_TTL_MS) {
      const res: ResolvedFavicon = { kind: 'fallback' }
      memoryIcons.set(domain, res)
      return res
    }

    // Tier 1: Fetch from our Cloudflare Worker KV persistent cache
    const workerUrl = `${workerApiOrigin()}/api/favicon?domain=${encodeURIComponent(domain)}`
    let workerReached = false
    try {
      const res = await fetch(workerUrl, { mode: 'cors' })
      if (res.ok) {
        workerReached = true
        const source = (res.headers.get('X-Favicon-Source') || '').toLowerCase()
        if (source === 'fallback') {
          await idbSet(missKey, Date.now())
          const fb: ResolvedFavicon = { kind: 'fallback' }
          memoryIcons.set(domain, fb)
          return fb
        }
        const blob = await res.blob()
        if (blob.size > 0) {
          await idbPutBlob(blobKey, blob)
          const objUrl = URL.createObjectURL(blob)
          const ok: ResolvedFavicon = { kind: 'img', src: objUrl }
          memoryIcons.set(domain, ok)
          return ok
        }
      }
    } catch {
      // Worker unreachable (offline / blocked) -> proceed to Tier 2 online fallback
    }

    // Tier 2: Direct online fallback (only when Worker could not be reached)
    if (!workerReached) {
      try {
        const directUrl = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`
        const res = await fetch(directUrl, { mode: 'cors' })
        if (res.ok) {
          const blob = await res.blob()
          if (blob.size >= 120) {
            await idbPutBlob(blobKey, blob)
            const objUrl = URL.createObjectURL(blob)
            const ok: ResolvedFavicon = { kind: 'img', src: objUrl }
            memoryIcons.set(domain, ok)
            return ok
          }
        }
      } catch {
        // ignore
      }
    }

    // Tier 3: Unified generic icon
    const fb: ResolvedFavicon = { kind: 'fallback' }
    memoryIcons.set(domain, fb)
    return fb
  })()

  inFlight.set(domain, task)
  try {
    return await task
  } finally {
    inFlight.delete(domain)
  }
}

export function clearFaviconMemoryCache() {
  for (const entry of memoryIcons.values()) {
    if (entry.kind === 'img' && entry.src.startsWith('blob:')) {
      URL.revokeObjectURL(entry.src)
    }
  }
  memoryIcons.clear()
}
