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
const FONTS_INDEX_KEY = 'navi-daisy:fonts:index'
const FONT_PREFIX = 'navi-daisy:font:'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Font-Name, X-Font-Target',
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

        await env.NAVI_KV.put(CONFIG_KEY, raw)
        console.log(JSON.stringify({ event: 'sync_put', bytes: raw.length }))
        return jsonResponse({ ok: true, updatedAt: new Date().toISOString() })
      }

      return jsonResponse({ error: 'Method not allowed' }, 405)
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

        const rawName = decodeURIComponent(request.headers.get('X-Font-Name') || 'custom-font.woff2')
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

    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
