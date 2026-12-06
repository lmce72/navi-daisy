const MULTICOLOR_PREFIXES = new Set([
  'logos',
  'fluent-emoji',
  'fluent-emoji-flat',
  'noto',
  'twemoji',
  'vscode-icons',
  'skill-icons',
  'flat-color-icons',
  'circle-flags',
  'flag',
  'emojione',
  'openmoji',
  'streamline-emojis',
  'devicon',
  'cif',
])

export type IconBlendMode = '' | 'multiply' | 'screen'

export interface ParsedIconSpec {
  base: string
  bg: string
  fg: string
  blend: IconBlendMode
  invert: boolean
}

/**
 * Compute high-contrast black or white foreground color for a given hex background
 * using WCAG relative luminance.
 */
export function contrastBwForHex(hex: string): '#ffffff' | '#111827' {
  const clean = hex.trim().replace(/^#/, '')
  let r = 0
  let g = 0
  let b = 0
  if (clean.length === 3) {
    r = parseInt(clean[0]! + clean[0]!, 16)
    g = parseInt(clean[1]! + clean[1]!, 16)
    b = parseInt(clean[2]! + clean[2]!, 16)
  } else if (clean.length >= 6) {
    r = parseInt(clean.slice(0, 2), 16)
    g = parseInt(clean.slice(2, 4), 16)
    b = parseInt(clean.slice(4, 6), 16)
  } else {
    return '#ffffff'
  }
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff'
  const toLin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const lum = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b)
  return lum > 0.42 ? '#111827' : '#ffffff'
}

export function isValidHex(hex: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim())
}

/**
 * Parse an icon string that may include `#bg=#xxxxxx&fg=#yyyyyy` style fragment
 * and/or Iconify `?color=#yyyyyy` query param.
 */
export function parseIconSpec(raw?: string): ParsedIconSpec {
  const trimmed = (raw || '').trim()
  if (!trimmed) return { base: '', bg: '', fg: '', blend: '', invert: false }

  let base = trimmed
  let bg = ''
  let fg = ''
  let blend: IconBlendMode = ''
  let invert = false

  const hashIdx = trimmed.indexOf('#')
  if (hashIdx >= 0) {
    const frag = trimmed.slice(hashIdx + 1)
    if (frag.includes('bg=') || frag.includes('fg=') || frag.includes('blend=') || frag.includes('invert=')) {
      base = trimmed.slice(0, hashIdx)
      const params = new URLSearchParams(frag)
      const b = params.get('bg') || ''
      const f = params.get('fg') || ''
      const bl = params.get('blend') || ''
      if (isValidHex(b)) bg = b
      if (isValidHex(f)) fg = f
      if (bl === 'multiply' || bl === 'screen') blend = bl
      invert = params.get('invert') === '1'
    }
  }

  // Also inspect Iconify URL ?color= param if fg isn't explicitly set
  if (!fg && /^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)) {
    try {
      const parsed = new URL(base)
      const c = parsed.searchParams.get('color') || ''
      if (isValidHex(c)) fg = c
    } catch {
      // ignore
    }
  }

  return { base, bg, fg, blend, invert }
}

/**
 * Rebuild an icon string with optional background color (`bg`), foreground color (`fg`),
 * blend mode (`multiply` removes white bg, `screen` removes black bg), and invert flag.
 */
export function buildStyledIcon(
  rawIcon: string,
  opts: { bg?: string; fg?: string; blend?: IconBlendMode; invert?: boolean },
): string {
  const parsed = parseIconSpec(rawIcon)
  let base = parsed.base
  const bg = opts.bg !== undefined ? (isValidHex(opts.bg) ? opts.bg.trim() : '') : parsed.bg
  const fg = opts.fg !== undefined ? (isValidHex(opts.fg) ? opts.fg.trim() : '') : parsed.fg
  const blend = opts.blend !== undefined ? opts.blend : parsed.blend
  const invert = opts.invert !== undefined ? opts.invert : parsed.invert

  const isIconifyUrl = /^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)
  if (isIconifyUrl) {
    try {
      const u = new URL(base)
      const prefix = decodeURIComponent(u.pathname.split('/')[1] || '')
      if (fg && !MULTICOLOR_PREFIXES.has(prefix)) {
        u.searchParams.set('color', fg)
      } else if (!fg) {
        u.searchParams.delete('color')
      }
      base = u.toString()
    } catch {
      // ignore
    }
  }

  const frag = new URLSearchParams()
  if (bg) frag.set('bg', bg)
  if (fg && !isIconifyUrl) frag.set('fg', fg)
  if (blend) frag.set('blend', blend)
  if (invert) frag.set('invert', '1')

  const fragStr = frag.toString()
  return fragStr ? `${base}#${fragStr}` : base
}

export function isMulticolorIconPrefix(prefix: string): boolean {
  return MULTICOLOR_PREFIXES.has(prefix.toLowerCase())
}

/**
 * Resolve an icon URL for display. If it is a monochrome Iconify URL without an
 * explicit foreground color, automatically tint it with `fallbackAccentHex`
 * (or high-contrast B/W if a custom background color is set) so it follows the
 * active accent color and adaptive contrast.
 */
export function resolveDisplayIconUrl(rawIcon: string | undefined, fallbackAccentHex: string): string {
  const spec = parseIconSpec(rawIcon)
  const base = spec.base
  if (!base) return ''

  const isIconifyUrl = /^https?:\/\/api\.(?:iconify\.design|simplesvg\.com|unisvg\.com)\//i.test(base)
  if (isIconifyUrl) {
    try {
      const u = new URL(base)
      const prefix = decodeURIComponent(u.pathname.split('/')[1] || '')
      if (!isMulticolorIconPrefix(prefix) && !spec.fg) {
        const autoColor = spec.bg ? contrastBwForHex(spec.bg) : fallbackAccentHex
        if (autoColor) {
          u.searchParams.set('color', autoColor)
        }
      }
      return u.toString()
    } catch {
      return base
    }
  }
  return base
}

export function iconImgStyle(icon?: string): Record<string, string> | undefined {
  const spec = parseIconSpec(icon)
  if (!spec.blend && !spec.invert) return undefined
  const style: Record<string, string> = {}
  if (spec.blend) style.mixBlendMode = spec.blend
  if (spec.invert) style.filter = 'invert(1) hue-rotate(180deg)'
  return style
}
