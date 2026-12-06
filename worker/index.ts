export interface Env {
  ASSETS: Fetcher
  NAVI_KV: KVNamespace
  SYNC_SECRET?: string
}

const CONFIG_KEY = 'navi-daisy:config'

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        hasKv: Boolean(env.NAVI_KV),
        requiresAuth: Boolean(env.SYNC_SECRET?.trim()),
      })
    }

    if (url.pathname === '/api/sync') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS })
      }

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

    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
