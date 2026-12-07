export interface Env {
  ASSETS: Fetcher
  NAVI_KV: KVNamespace
  SYNC_SECRET?: string
}

interface CloudFontMeta {
  id: string
  name: string
  target: 'latin' | 'cjk'
  mime: string
  url: string
  size: number
  uploadedAt: string
}

const CONFIG_KEY = 'navi-daisy:config'
const HISTORY_INDEX_KEY = 'navi-daisy:history:index'
const HISTORY_PREFIX = 'navi-daisy:history:'
const MAX_HISTORY_SNAPSHOTS = 20
const FONTS_INDEX_KEY = 'navi-daisy:fonts:index'
const FONT_PREFIX = 'navi-daisy:font:'
const FAVICON_PREFIX = 'navi-daisy:favicon:'

interface CloudSnapshotMeta {
  id: string
  savedAt: string
  reason: 'auto' | 'pre-restore'
  itemCount: number
  categoryCount: number
  activeProfileName: string
  hasWallpaper: boolean
  bytes: number
}

async function readHistoryIndex(kv: KVNamespace): Promise<CloudSnapshotMeta[]> {
  const raw = await kv.get(HISTORY_INDEX_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as CloudSnapshotMeta[]) : []
  } catch {
    return []
  }
}

async function archiveCurrentConfig(
  kv: KVNamespace,
  reason: 'auto' | 'pre-restore' = 'auto',
): Promise<void> {
  try {
    const existingRaw = await kv.get(CONFIG_KEY)
    if (!existingRaw) return
    const parsed = JSON.parse(existingRaw) as {
      categories?: unknown[]
      items?: unknown[]
      profiles?: Array<{ id?: string; name?: string; bgType?: string; bgImage?: string }>
      settings?: { activeProfileId?: string }
    }
    const activeId = parsed.settings?.activeProfileId
    const activeProf =
      (parsed.profiles || []).find((p) => p.id === activeId) || (parsed.profiles || [])[0]
    const hasWallpaper = Boolean(activeProf?.bgType === 'image' && activeProf?.bgImage)
    const activeProfileName = activeProf?.name || 'Default'
    const itemCount = Array.isArray(parsed.items) ? parsed.items.length : 0
    const categoryCount = Array.isArray(parsed.categories) ? parsed.categories.length : 0

    const list = await readHistoryIndex(kv)
    const latest = list[0]
    // Throttle redundant auto-snapshots within 90s unless wallpaper/profile/counts changed
    if (
      reason === 'auto' &&
      latest &&
      Date.now() - Date.parse(latest.savedAt) < 90_000 &&
      latest.hasWallpaper === hasWallpaper &&
      latest.itemCount === itemCount &&
      latest.activeProfileName === activeProfileName
    ) {
      return
    }

    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    const meta: CloudSnapshotMeta = {
      id,
      savedAt: new Date().toISOString(),
      reason,
      itemCount,
      categoryCount,
      activeProfileName,
      hasWallpaper,
      bytes: existingRaw.length,
    }
    await kv.put(`${HISTORY_PREFIX}${id}`, existingRaw)
    list.unshift(meta)
    const dropped = list.splice(MAX_HISTORY_SNAPSHOTS)
    await kv.put(HISTORY_INDEX_KEY, JSON.stringify(list))
    for (const old of dropped) {
      await kv.delete(`${HISTORY_PREFIX}${old.id}`).catch(() => {})
    }
  } catch {
    // never block sync if archival fails
  }
}

const UNIFIED_FALLBACK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Font-Name, X-Font-Target',
  'Access-Control-Expose-Headers': 'X-Favicon-Source',
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  })
}

function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const bufA = enc.encode(a)
  const bufB = enc.encode(b)
  if (bufA.byteLength !== bufB.byteLength) return false
  let diff = 0
  for (let i = 0; i < bufA.byteLength; i++) {
    diff |= bufA[i]! ^ bufB[i]!
  }
  return diff === 0
}

function isAuthorized(request: Request, env: Env): boolean {
  const secret = env.SYNC_SECRET?.trim()
  if (!secret) return true
  const auth = request.headers.get('Authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  return token.length > 0 && timingSafeEqual(token, secret)
}

function mimeForFont(filename: string, fallback: string): string {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.woff2')) return 'font/woff2'
  if (lower.endsWith('.woff')) return 'font/woff'
  if (lower.endsWith('.otf')) return 'font/otf'
  if (lower.endsWith('.ttf')) return 'font/ttf'
  return fallback || 'application/octet-stream'
}

async function readFontsIndex(kv: KVNamespace): Promise<CloudFontMeta[]> {
  const raw = await kv.get(FONTS_INDEX_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as CloudFontMeta[]) : []
  } catch {
    return []
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    if (url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        hasKv: Boolean(env.NAVI_KV),
        requiresAuth: Boolean(env.SYNC_SECRET?.trim()),
      })
    }

    // =========================================================================
    // Search Engine Autocomplete Suggestions Proxy: GET /api/suggest?q=&engine=
    // =========================================================================
    if (url.pathname === '/api/suggest' && request.method === 'GET') {
      const q = (url.searchParams.get('q') || '').trim()
      const engine = (url.searchParams.get('engine') || 'google').toLowerCase()
      if (!q) {
        return jsonResponse({ query: '', engine, suggestions: [] })
      }

      const fetchSuggestList = async (targetEngine: string): Promise<string[]> => {
        const enc = encodeURIComponent(q)
        const headers = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
        }
        if (targetEngine.includes('bilibili')) {
          const r = await fetch(`https://s.search.bilibili.com/main/suggest?term=${enc}&main_ver=v1`, {
            headers,
          })
          if (!r.ok) return []
          const data = (await r.json()) as { result?: { tag?: Array<{ value?: string }> } }
          return (data.result?.tag || []).map((t) => String(t.value || '').trim()).filter(Boolean)
        }
        if (targetEngine.includes('duckduckgo')) {
          const r = await fetch(`https://duckduckgo.com/ac/?q=${enc}&type=list`, { headers })
          if (!r.ok) return []
          const data = (await r.json()) as [string, string[]]
          return Array.isArray(data?.[1]) ? data[1].map((s) => String(s).trim()).filter(Boolean) : []
        }
        if (targetEngine.includes('bing')) {
          const r = await fetch(`https://api.bing.com/osjson.aspx?query=${enc}`, { headers })
          if (!r.ok) return []
          const data = (await r.json()) as [string, string[]]
          return Array.isArray(data?.[1]) ? data[1].map((s) => String(s).trim()).filter(Boolean) : []
        }
        // Default: Google Chrome suggest endpoint
        const r = await fetch(
          `https://suggestqueries.google.com/complete/search?client=chrome&q=${enc}`,
          { headers },
        )
        if (!r.ok) return []
        const data = (await r.json()) as [string, string[]]
        return Array.isArray(data?.[1]) ? data[1].map((s) => String(s).trim()).filter(Boolean) : []
      }

      let suggestions: string[] = []
      try {
        suggestions = await fetchSuggestList(engine)
        if (suggestions.length === 0 && !engine.includes('duckduckgo')) {
          suggestions = await fetchSuggestList('duckduckgo')
        }
      } catch {
        try {
          suggestions = await fetchSuggestList('duckduckgo')
        } catch {
          suggestions = []
        }
      }

      const unique = Array.from(new Set(suggestions)).slice(0, 8)
      return new Response(JSON.stringify({ query: q, engine, suggestions: unique }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=60',
          ...CORS_HEADERS,
        },
      })
    }

    // =========================================================================
    // Page Metadata Fetcher for Auto-Fill Site Name: GET /api/meta?url=
    // =========================================================================
    if (url.pathname === '/api/meta' && request.method === 'GET') {
      const raw = (url.searchParams.get('url') || '').trim()
      if (!raw) return jsonResponse({ error: 'Missing url' }, 400)
      let target: URL
      try {
        target = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
      } catch {
        return jsonResponse({ error: 'Invalid url' }, 400)
      }
      if (!['http:', 'https:'].includes(target.protocol)) {
        return jsonResponse({ error: 'Unsupported protocol' }, 400)
      }
      const host = target.hostname.toLowerCase()
      if (
        host === 'localhost' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
        host.includes(':')
      ) {
        return jsonResponse({ title: host, description: '', hostname: host })
      }

      const fallbackTitle = host.replace(/^www\./, '').split('.')[0] || host
      const prettyFallback = fallbackTitle.charAt(0).toUpperCase() + fallbackTitle.slice(1)

      const decodeEntities = (str: string) =>
        str
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
          .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
          .replace(/\s+/g, ' ')
          .trim()

      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 4500)
      try {
        const res = await fetch(target.toString(), {
          signal: ctrl.signal,
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          },
        })

        let html = ''
        if (res.ok && res.body) {
          const reader = res.body.getReader()
          const dec = new TextDecoder('utf-8', { fatal: false })
          let bytes = 0
          while (bytes < 48000) {
            const { value, done } = await reader.read()
            if (done || !value) break
            bytes += value.byteLength
            html += dec.decode(value, { stream: true })
            if (/<\/head>/i.test(html)) break
          }
          reader.cancel().catch(() => {})
        }

        const ogTitle =
          html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1] ||
          ''
        const tagTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''
        const metaDesc =
          html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1] ||
          html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
          ''

        // Prioritize actual HTML <title> tag first, falling back to og:title then hostname
        const resolvedTitle = decodeEntities(tagTitle || ogTitle) || prettyFallback
        const resolvedDesc = decodeEntities(metaDesc).slice(0, 140)
        return jsonResponse({ title: resolvedTitle, description: resolvedDesc, hostname: host })
      } catch {
        return jsonResponse({ title: prettyFallback, description: '', hostname: host })
      } finally {
        clearTimeout(timer)
      }
    }

    // =========================================================================
    // Config Sync API: GET / PUT /api/sync
    // =========================================================================
    if (url.pathname === '/api/sync') {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }

      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
      }

      if (request.method === 'GET') {
        const raw = await env.NAVI_KV.get(CONFIG_KEY)
        if (!raw) {
          return jsonResponse({ empty: true }, 404)
        }
        return new Response(raw, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...CORS_HEADERS,
          },
        })
      }

      if (request.method === 'PUT') {
        const raw = await request.text()
        if (!raw || raw.length > 20 * 1024 * 1024) {
          return jsonResponse({ error: 'Payload missing or too large' }, 400)
        }
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>
          if (!parsed || typeof parsed !== 'object') {
            return jsonResponse({ error: 'Invalid JSON object' }, 400)
          }
        } catch {
          return jsonResponse({ error: 'Malformed JSON' }, 400)
        }

        await archiveCurrentConfig(env.NAVI_KV, 'auto')
        await env.NAVI_KV.put(CONFIG_KEY, raw)
        console.log(JSON.stringify({ event: 'sync_put', bytes: raw.length }))
        return jsonResponse({ ok: true, updatedAt: new Date().toISOString() })
      }

      return jsonResponse({ error: 'Method not allowed' }, 405)
    }

    // =========================================================================
    // Cloud Version History API: GET /api/sync/history & POST /api/sync/restore
    // =========================================================================
    if (url.pathname === '/api/sync/history') {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }
      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
      }
      if (request.method === 'GET') {
        const snapshots = await readHistoryIndex(env.NAVI_KV)
        return jsonResponse({ snapshots })
      }
      return jsonResponse({ error: 'Method not allowed' }, 405)
    }

    if (url.pathname === '/api/sync/restore') {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }
      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
      }
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405)
      }
      try {
        const body = (await request.json()) as { id?: string }
        const id = String(body.id || '').trim()
        if (!id || id.includes('/')) {
          return jsonResponse({ error: 'Invalid snapshot id' }, 400)
        }
        const snapRaw = await env.NAVI_KV.get(`${HISTORY_PREFIX}${id}`)
        if (!snapRaw) {
          return jsonResponse({ error: 'Snapshot not found' }, 404)
        }
        // Archive current state before restoring so every restore is reversible
        await archiveCurrentConfig(env.NAVI_KV, 'pre-restore')
        const parsed = JSON.parse(snapRaw) as Record<string, unknown>
        parsed.exportedAt = new Date().toISOString()
        const restoredText = JSON.stringify(parsed, null, 2)
        await env.NAVI_KV.put(CONFIG_KEY, restoredText)
        console.log(JSON.stringify({ event: 'sync_restore', id, bytes: restoredText.length }))
        return jsonResponse({ ok: true, restoredId: id, updatedAt: parsed.exportedAt })
      } catch {
        return jsonResponse({ error: 'Failed to restore snapshot' }, 400)
      }
    }

    // =========================================================================
    // External Agent Quick-Add Site API: POST /api/sites
    // =========================================================================
    if (url.pathname === '/api/sites') {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }
      if (!isAuthorized(request, env)) {
        return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
      }
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405)
      }

      try {
        const body = (await request.json()) as {
          title?: string
          url?: string
          description?: string
          category?: string
          categoryId?: string
          icon?: string
          tags?: string[]
          pinned?: boolean
        }
        const rawUrl = String(body.url || '').trim()
        if (!rawUrl) {
          return jsonResponse({ error: 'Missing required field: url' }, 400)
        }
        const normalizedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
        const parsedHost = new URL(normalizedUrl).hostname

        const existingRaw = await env.NAVI_KV.get(CONFIG_KEY)
        const config = existingRaw
          ? (JSON.parse(existingRaw) as {
              version?: number
              exportedAt?: string
              categories?: Array<{
                id: string
                name: string
                icon: string
                collapsed: boolean
                order: number
              }>
              items?: Array<Record<string, unknown>>
              searchEngines?: unknown[]
              profiles?: unknown[]
              settings?: Record<string, unknown>
            })
          : { version: 2, categories: [], items: [], searchEngines: [], profiles: [], settings: {} }

        if (!Array.isArray(config.categories)) config.categories = []
        if (!Array.isArray(config.items)) config.items = []

        // Match category by id or case-insensitive name, or create if provided
        let catId = body.categoryId?.trim() || ''
        if (!catId && body.category?.trim()) {
          const wanted = body.category.trim().toLowerCase()
          const matched = config.categories.find(
            (c) => c.id.toLowerCase() === wanted || c.name.toLowerCase().includes(wanted),
          )
          if (matched) {
            catId = matched.id
          } else {
            catId = `cat-${Date.now().toString(36)}`
            config.categories.push({
              id: catId,
              name: body.category.trim(),
              icon: 'folder',
              collapsed: false,
              order: config.categories.length,
            })
          }
        }
        if (!catId) {
          if (config.categories.length === 0) {
            catId = 'cat-general'
            config.categories.push({
              id: catId,
              name: 'General',
              icon: 'folder',
              collapsed: false,
              order: 0,
            })
          } else {
            catId = config.categories[0]!.id
          }
        }

        const catCount = config.items.filter((i) => i.categoryId === catId).length
        const newItem = {
          id: `agent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          categoryId: catId,
          title: String(body.title || parsedHost.replace(/^www\./, '')).trim(),
          url: normalizedUrl,
          description: String(body.description || '').trim(),
          icon:
            String(body.icon || '').trim() ||
            `/api/favicon?domain=${encodeURIComponent(parsedHost.toLowerCase())}`,
          tags: Array.isArray(body.tags) ? body.tags.map((x) => String(x).trim()).filter(Boolean) : [],
          pinned: Boolean(body.pinned),
          clicks: 0,
          lastVisitedAt: null,
          order: catCount,
        }

        config.items.push(newItem)
        config.exportedAt = new Date().toISOString()
        await env.NAVI_KV.put(CONFIG_KEY, JSON.stringify(config, null, 2))
        console.log(JSON.stringify({ event: 'agent_add_site', id: newItem.id, url: normalizedUrl }))

        return jsonResponse({ ok: true, item: newItem }, 201)
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Invalid request payload' },
          400,
        )
      }
    }

    // =========================================================================
    // Cloud Fonts API: GET / POST /api/fonts & GET / DELETE /api/fonts/:id
    // =========================================================================
    if (url.pathname === '/api/fonts') {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }

      if (request.method === 'GET') {
        const list = await readFontsIndex(env.NAVI_KV)
        return jsonResponse({ fonts: list })
      }

      if (request.method === 'POST') {
        if (!isAuthorized(request, env)) {
          return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
        }

        const rawHeaderName = request.headers.get('X-Font-Name') || 'custom-font.woff2'
        let rawName = rawHeaderName
        try {
          rawName = decodeURIComponent(rawHeaderName)
        } catch {
          rawName = rawHeaderName
        }
        const target = request.headers.get('X-Font-Target') === 'cjk' ? 'cjk' : 'latin'
        const buf = await request.arrayBuffer()
        if (buf.byteLength === 0 || buf.byteLength > 20 * 1024 * 1024) {
          return jsonResponse({ error: 'Font file empty or exceeds 20 MB limit' }, 400)
        }

        const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
        const mime = mimeForFont(rawName, request.headers.get('Content-Type') || '')
        const cleanName = rawName.replace(/\.[^.]+$/, '').slice(0, 64) || 'CustomFont'

        await env.NAVI_KV.put(`${FONT_PREFIX}${id}`, buf, {
          metadata: { mime, name: cleanName, target },
        })

        const entry: CloudFontMeta = {
          id,
          name: cleanName,
          target,
          mime,
          url: `/api/fonts/${id}`,
          size: buf.byteLength,
          uploadedAt: new Date().toISOString(),
        }

        const list = await readFontsIndex(env.NAVI_KV)
        list.unshift(entry)
        await env.NAVI_KV.put(FONTS_INDEX_KEY, JSON.stringify(list))
        console.log(JSON.stringify({ event: 'font_upload', id, target, bytes: buf.byteLength }))

        return jsonResponse({ font: entry, fonts: list }, 201)
      }

      return jsonResponse({ error: 'Method not allowed' }, 405)
    }

    if (url.pathname.startsWith('/api/fonts/')) {
      if (!env.NAVI_KV) {
        return jsonResponse({ error: 'NAVI_KV binding not configured' }, 500)
      }
      const id = url.pathname.slice('/api/fonts/'.length).trim()
      if (!id || id.includes('/')) {
        return jsonResponse({ error: 'Invalid font ID' }, 400)
      }

      if (request.method === 'GET') {
        const { value, metadata } = await env.NAVI_KV.getWithMetadata<{ mime?: string }>(
          `${FONT_PREFIX}${id}`,
          'arrayBuffer',
        )
        if (!value) {
          return jsonResponse({ error: 'Font not found' }, 404)
        }
        return new Response(value, {
          status: 200,
          headers: {
            'Content-Type': metadata?.mime || 'font/woff2',
            'Cache-Control': 'public, max-age=31536000, immutable',
            ...CORS_HEADERS,
          },
        })
      }

      if (request.method === 'DELETE') {
        if (!isAuthorized(request, env)) {
          return jsonResponse({ error: 'Unauthorized: invalid sync secret' }, 401)
        }
        await env.NAVI_KV.delete(`${FONT_PREFIX}${id}`)
        const list = (await readFontsIndex(env.NAVI_KV)).filter((f) => f.id !== id)
        await env.NAVI_KV.put(FONTS_INDEX_KEY, JSON.stringify(list))
        return jsonResponse({ ok: true, fonts: list })
      }

      return jsonResponse({ error: 'Method not allowed' }, 405)
    }

    // =========================================================================
    // Persistent Favicon Cache & Multi-Source Proxy: GET /api/favicon?domain=
    // 1. Check NAVI_KV persistent cache
    // 2. On miss, fetch from multiple online sources server-side & save to KV
    // 3. Always return 200 (never 404 console spam), using X-Favicon-Source header
    // =========================================================================
    if (url.pathname === '/api/favicon' && (request.method === 'GET' || request.method === 'HEAD')) {
      const isHead = request.method === 'HEAD'
      const rawDomain = (url.searchParams.get('domain') || '').trim().toLowerCase()
      const domain = rawDomain
        .replace(/^https?:\/\//, '')
        .replace(/[/?#].*$/, '')
        .replace(/:\d+$/, '')
        .trim()

      const fallbackSvgResponse = (maxAge = 86400) =>
        new Response(isHead ? null : UNIFIED_FALLBACK_SVG, {
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': `public, max-age=${maxAge}`,
            'X-Favicon-Source': 'fallback',
            ...CORS_HEADERS,
          },
        })

      if (
        !domain ||
        domain.length > 253 ||
        domain === 'localhost' ||
        /^\d+\.\d+\.\d+\.\d+$/.test(domain) ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)
      ) {
        return fallbackSvgResponse(86400)
      }

      const kvKey = `${FAVICON_PREFIX}${domain}`
      const forceRefresh = url.searchParams.get('refresh') === '1'

      // 1. Check persistent KV cache first (valid icons are stored permanently without expiration)
      if (env.NAVI_KV && !forceRefresh) {
        try {
          const cached = await env.NAVI_KV.getWithMetadata<{ mime?: string; miss?: boolean }>(
            kvKey,
            'arrayBuffer',
          )
          if (cached.metadata?.miss) {
            return fallbackSvgResponse(86400)
          }
          if (cached.value && cached.value.byteLength > 0) {
            return new Response(isHead ? null : cached.value, {
              status: 200,
              headers: {
                'Content-Type': cached.metadata?.mime || 'image/png',
                'Cache-Control': 'public, max-age=31536000, immutable',
                'X-Favicon-Source': 'kv',
                ...CORS_HEADERS,
              },
            })
          }
        } catch {
          // continue to upstream fetch
        }
      }

      // 2. Server-side multi-source fetch with tight per-source timeout
      const tryFetchIcon = async (
        targetUrl: string,
        minBytes = 120,
      ): Promise<{ buf: ArrayBuffer; mime: string } | null> => {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 3500)
        try {
          const res = await fetch(targetUrl, {
            signal: controller.signal,
            redirect: 'follow',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/x-icon,image/*;q=0.8,*/*;q=0.1',
            },
          })
          if (!res.ok) return null
          const ct = (res.headers.get('Content-Type') || '').toLowerCase()
          if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
            return null
          }
          const buf = await res.arrayBuffer()
          if (buf.byteLength < minBytes || buf.byteLength > 256 * 1024) return null
          const mime = ct.startsWith('image/') ? ct.split(';')[0]!.trim() : 'image/png'
          return { buf, mime }
        } catch {
          return null
        } finally {
          clearTimeout(timer)
        }
      }

      const encDomain = encodeURIComponent(domain)
      const candidates = [
        `https://www.google.com/s2/favicons?domain=${encDomain}&sz=64`,
        `https://icons.duckduckgo.com/ip3/${encDomain}.ico`,
        `https://${domain}/favicon.ico`,
      ]

      let found: { buf: ArrayBuffer; mime: string } | null = null
      for (const candidate of candidates) {
        found = await tryFetchIcon(candidate)
        if (found) break
      }

      if (found) {
        if (env.NAVI_KV) {
          try {
            // Store permanently in KV (no expirationTtl) so valid icons never expire
            await env.NAVI_KV.put(kvKey, found.buf, {
              metadata: { mime: found.mime, cachedAt: Date.now() },
            })
          } catch {
            // ignore KV write error
          }
        }
        return new Response(isHead ? null : found.buf, {
          status: 200,
          headers: {
            'Content-Type': found.mime,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Favicon-Source': 'fetched',
            ...CORS_HEADERS,
          },
        })
      }

      // 3. Negative-cache misses for 7 days so dead domains never stall or log 404s
      if (env.NAVI_KV) {
        try {
          await env.NAVI_KV.put(kvKey, new Uint8Array([0]), {
            metadata: { miss: true, cachedAt: Date.now() },
            expirationTtl: 60 * 60 * 24 * 7,
          })
        } catch {
          // ignore
        }
      }
      return fallbackSvgResponse(86400)
    }

    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
