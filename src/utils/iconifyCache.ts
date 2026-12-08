import { isMulticolorIconPrefix } from './iconStyle'

export interface IconifySvgData {
  body: string
  width: number
  height: number
  left: number
  top: number
}

const ICONIFY_API_HOSTS = [
  'https://api.iconify.design',
  'https://api.simplesvg.com',
  'https://api.unisvg.com',
] as const

const svgCache = new Map<string, IconifySvgData>()
const pendingFetches = new Map<string, Promise<void>>()

export function getCachedIconifySvg(iconId: string): IconifySvgData | undefined {
  return svgCache.get(iconId)
}

export function parseIconifyUrl(
  rawUrl: string,
): { iconId: string; prefix: string; name: string; color: string } | null {
  if (!/^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(rawUrl)) {
    return null
  }
  try {
    const u = new URL(rawUrl)
    const segments = u.pathname.split('/').filter(Boolean)
    if (segments.length < 2) return null
    const prefix = decodeURIComponent(segments[0]!)
    const rawName = decodeURIComponent(segments[1]!).replace(/\.svg$/i, '')
    if (!prefix || !rawName) return null
    const color = (u.searchParams.get('color') || '').trim()
    return {
      iconId: `${prefix}:${rawName}`,
      prefix,
      name: rawName,
      color,
    }
  } catch {
    return null
  }
}

export function buildInlineSvgDataUri(
  iconId: string,
  tintHex?: string,
): string | null {
  const data = svgCache.get(iconId)
  if (!data) return null
  const prefix = iconId.split(':')[0] || ''
  const isMulticolor = isMulticolorIconPrefix(prefix)
  const viewBox = `${data.left} ${data.top} ${data.width} ${data.height}`
  const body =
    !isMulticolor && tintHex
      ? data.body.replace(/currentColor/gi, tintHex)
      : data.body
  const colorAttr = !isMulticolor && tintHex ? ` color="${tintHex}"` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${colorAttr}>${body}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

interface IconifyJsonCollection {
  prefix?: string
  width?: number
  height?: number
  icons?: Record<
    string,
    {
      body: string
      width?: number
      height?: number
      left?: number
      top?: number
    }
  >
  aliases?: Record<string, { parent: string }>
}

async function fetchPrefixBatch(
  prefix: string,
  names: string[],
  signal?: AbortSignal,
): Promise<void> {
  const uniqueNames = Array.from(new Set(names)).filter((n) => !svgCache.has(`${prefix}:${n}`))
  if (uniqueNames.length === 0) return

  const key = `${prefix}:${uniqueNames.sort().join(',')}`
  const existing = pendingFetches.get(key)
  if (existing) {
    await existing
    return
  }

  const task = (async () => {
    const query = encodeURIComponent(uniqueNames.join(','))
    for (const host of ICONIFY_API_HOSTS) {
      try {
        const res = await fetch(`${host}/${encodeURIComponent(prefix)}.json?icons=${query}`, {
          signal,
        })
        if (!res.ok) continue
        const json = (await res.json()) as IconifyJsonCollection
        const defW = json.width ?? 24
        const defH = json.height ?? 24
        const icons = json.icons || {}

        for (const [name, entry] of Object.entries(icons)) {
          if (!entry?.body) continue
          svgCache.set(`${prefix}:${name}`, {
            body: entry.body,
            width: entry.width ?? defW,
            height: entry.height ?? defH,
            left: entry.left ?? 0,
            top: entry.top ?? 0,
          })
        }

        if (json.aliases) {
          for (const [aliasName, aliasObj] of Object.entries(json.aliases)) {
            const parent = svgCache.get(`${prefix}:${aliasObj.parent}`)
            if (parent) {
              svgCache.set(`${prefix}:${aliasName}`, parent)
            }
          }
        }
        return
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
      }
    }
  })()

  pendingFetches.set(key, task)
  try {
    await task
  } finally {
    pendingFetches.delete(key)
  }
}

/**
 * Fetch SVG bodies for an array of Iconify IDs (`prefix:name`) using Iconify's
 * batch JSON endpoint (groups by prefix, ~3-6 requests instead of 48 individual SVGs).
 */
export async function fetchIconifyBatch(
  iconIds: string[],
  signal?: AbortSignal,
): Promise<void> {
  const byPrefix = new Map<string, string[]>()
  for (const id of iconIds) {
    if (svgCache.has(id)) continue
    const colonIdx = id.indexOf(':')
    if (colonIdx <= 0) continue
    const prefix = id.slice(0, colonIdx)
    const name = id.slice(colonIdx + 1)
    if (!prefix || !name) continue
    const list = byPrefix.get(prefix)
    if (list) list.push(name)
    else byPrefix.set(prefix, [name])
  }

  if (byPrefix.size === 0) return

  await Promise.all(
    Array.from(byPrefix.entries()).map(([prefix, names]) =>
      fetchPrefixBatch(prefix, names, signal),
    ),
  )
}
