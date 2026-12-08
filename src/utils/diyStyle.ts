import type { CSSProperties } from 'vue'
import type { DiyStyleConfig } from '../types/navigation'

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = (hex || '#4c78dd').trim().replace(/^#/, '')
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [76, 120, 221]
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

export function hexWithAlpha(hex: string, alphaPercent: number): string {
  const [r, g, b] = hexToRgb(hex)
  const a = clamp(alphaPercent, 0, 100) / 100
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`
}

export function parseSafeCustomCss(raw?: string): Record<string, string> {
  if (!raw || !raw.trim()) return {}
  const out: Record<string, string> = {}
  const parts = raw.split(';')
  for (const part of parts) {
    const idx = part.indexOf(':')
    if (idx <= 0) continue
    const prop = part.slice(0, idx).trim().toLowerCase()
    const val = part.slice(idx + 1).trim()
    if (!prop || !val) continue
    if (!/^[a-z-]{2,40}$/.test(prop)) continue
    if (/javascript:|expression\(|@import|behavior:/i.test(val)) continue
    out[prop] = val
  }
  return out
}

export function mergeDiyConfigs(
  groupCfg?: DiyStyleConfig,
  itemCfg?: DiyStyleConfig,
): DiyStyleConfig | undefined {
  if (!groupCfg && !itemCfg) return undefined
  const merged: DiyStyleConfig = { ...(groupCfg || {}) }
  if (itemCfg) {
    for (const [k, v] of Object.entries(itemCfg)) {
      if (v !== undefined && v !== '' && v !== 'default') {
        ;(merged as Record<string, unknown>)[k] = v
      }
    }
  }
  return hasActiveDiyStyle(merged) ? merged : undefined
}

export function hasActiveDiyStyle(cfg?: DiyStyleConfig): boolean {
  if (!cfg) return false
  if (cfg.bgMode && cfg.bgMode !== 'default') return true
  if (cfg.backdropBlur !== undefined && cfg.backdropBlur >= 0) return true
  if (cfg.backdropSaturate !== undefined) return true
  if (cfg.backdropBrightness !== undefined) return true
  if (cfg.borderStyle && cfg.borderStyle !== 'default') return true
  if (cfg.borderWidth !== undefined) return true
  if (cfg.borderColor) return true
  if (cfg.borderRadius !== undefined) return true
  if (cfg.shadowPreset && cfg.shadowPreset !== 'default') return true
  if (cfg.textColor) return true
  if (cfg.accentColor) return true
  if (cfg.paddingScale !== undefined && cfg.paddingScale !== 100) return true
  if (cfg.hoverEffect && cfg.hoverEffect !== 'default') return true
  if (cfg.customCss && cfg.customCss.trim().length > 0) return true
  return false
}

export function compileDiyStyle(cfg?: DiyStyleConfig): CSSProperties {
  if (!cfg || !hasActiveDiyStyle(cfg)) return {}
  const style: Record<string, string> = {}

  // 1. Background mode
  const alpha = cfg.bgOpacity ?? 72
  if (cfg.bgMode === 'transparent') {
    style.background = 'transparent'
  } else if (cfg.bgMode === 'solid') {
    style.background = hexWithAlpha(cfg.bgColor1 || '#1e293b', alpha)
  } else if (cfg.bgMode === 'linear') {
    const angle = clamp(cfg.bgAngle ?? 135, 0, 360)
    const c1 = hexWithAlpha(cfg.bgColor1 || '#4c78dd', alpha)
    const c2 = hexWithAlpha(cfg.bgColor2 || '#8b5cf6', alpha)
    const stops = cfg.bgColor3
      ? `${c1}, ${c2}, ${hexWithAlpha(cfg.bgColor3, alpha)}`
      : `${c1}, ${c2}`
    style.background = `linear-gradient(${angle}deg, ${stops})`
  } else if (cfg.bgMode === 'radial') {
    const c1 = hexWithAlpha(cfg.bgColor1 || '#4c78dd', alpha)
    const c2 = hexWithAlpha(cfg.bgColor2 || '#0f172a', alpha)
    const stops = cfg.bgColor3
      ? `${c1} 0%, ${c2} 55%, ${hexWithAlpha(cfg.bgColor3, alpha)} 100%`
      : `${c1} 0%, ${c2} 100%`
    style.background = `radial-gradient(circle at 20% 20%, ${stops})`
  }

  // 2. Backdrop filter (Glassmorphism)
  const filterParts: string[] = []
  if (cfg.backdropBlur !== undefined && cfg.backdropBlur >= 0) {
    filterParts.push(`blur(${clamp(cfg.backdropBlur, 0, 48)}px)`)
  }
  if (cfg.backdropSaturate !== undefined) {
    filterParts.push(`saturate(${clamp(cfg.backdropSaturate, 50, 240)}%)`)
  }
  if (cfg.backdropBrightness !== undefined) {
    filterParts.push(`brightness(${clamp(cfg.backdropBrightness, 50, 160)}%)`)
  }
  if (filterParts.length > 0) {
    const bf = filterParts.join(' ')
    style.backdropFilter = bf
    style.webkitBackdropFilter = bf
  }

  // 3. Border
  if (cfg.borderStyle === 'none') {
    style.borderStyle = 'none'
    style.borderWidth = '0px'
  } else {
    if (cfg.borderStyle && cfg.borderStyle !== 'default') {
      style.borderStyle = cfg.borderStyle
    }
    if (cfg.borderWidth !== undefined) {
      style.borderWidth = `${clamp(cfg.borderWidth, 0, 6)}px`
    }
    if (cfg.borderColor) {
      style.borderColor = hexWithAlpha(cfg.borderColor, cfg.borderOpacity ?? 45)
    }
  }

  // 4. Border Radius
  if (cfg.borderRadius !== undefined) {
    style.borderRadius = `${clamp(cfg.borderRadius, 0, 48)}px`
  }

  // 5. Shadow & Glow
  if (cfg.shadowPreset === 'none') {
    style.boxShadow = 'none'
  } else if (cfg.shadowPreset === 'soft') {
    style.boxShadow = '0 8px 24px -8px rgba(0, 0, 0, 0.22)'
  } else if (cfg.shadowPreset === 'elevated') {
    style.boxShadow = '0 18px 42px -12px rgba(0, 0, 0, 0.42), 0 2px 8px rgba(0, 0, 0, 0.14)'
  } else if (cfg.shadowPreset === 'glow') {
    const glow = cfg.glowColor || cfg.accentColor || '#6366f1'
    const intensity = clamp(cfg.glowIntensity ?? 55, 10, 100)
    const spread = Math.round(14 + intensity * 0.32)
    style.boxShadow = `0 0 0 1px ${hexWithAlpha(glow, Math.min(85, intensity + 15))}, 0 0 ${spread}px -4px ${hexWithAlpha(glow, intensity)}`
  }

  // 6. Typography & Accent override
  if (cfg.textColor) {
    style.color = cfg.textColor
    style['--color-base-content'] = cfg.textColor
  }
  if (cfg.accentColor) {
    style['--color-primary'] = cfg.accentColor
  }

  // 7. Padding scale (applied via CSS custom property to .card-body or direct container)
  if (cfg.paddingScale !== undefined && cfg.paddingScale !== 100) {
    style['--diy-pad-scale'] = String(clamp(cfg.paddingScale, 60, 160) / 100)
  }

  // 8. Custom CSS declarations (highest priority)
  const extra = parseSafeCustomCss(cfg.customCss)
  Object.assign(style, extra)

  return style as CSSProperties
}

export function diyHoverClassFor(cfg?: DiyStyleConfig): string {
  if (!cfg?.hoverEffect || cfg.hoverEffect === 'default') return ''
  if (cfg.hoverEffect === 'none') return 'diy-hover-none'
  if (cfg.hoverEffect === 'lift') return 'diy-hover-lift'
  if (cfg.hoverEffect === 'scale') return 'diy-hover-scale'
  if (cfg.hoverEffect === 'glow') return 'diy-hover-glow'
  return ''
}

export interface DiyStylePreset {
  id: string
  nameZh: string
  nameEn: string
  previewBg: string
  config: DiyStyleConfig
}

export const DIY_STYLE_PRESETS: DiyStylePreset[] = [
  {
    id: 'aurora-glass',
    nameZh: '冰晶极光',
    nameEn: 'Aurora Glass',
    previewBg: 'linear-gradient(135deg, rgba(76,120,221,0.75), rgba(139,92,246,0.72))',
    config: {
      bgMode: 'linear',
      bgColor1: '#4c78dd',
      bgColor2: '#8b5cf6',
      bgAngle: 135,
      bgOpacity: 32,
      backdropBlur: 24,
      backdropSaturate: 165,
      borderStyle: 'solid',
      borderColor: '#a5b4fc',
      borderOpacity: 42,
      borderWidth: 1,
      shadowPreset: 'glow',
      glowColor: '#6366f1',
      glowIntensity: 38,
    },
  },
  {
    id: 'liquid-frost',
    nameZh: '液态玻璃',
    nameEn: 'Liquid Frost',
    previewBg: 'linear-gradient(135deg, rgba(255,255,255,0.45), rgba(148,163,184,0.28))',
    config: {
      bgMode: 'linear',
      bgColor1: '#ffffff',
      bgColor2: '#cbd5e1',
      bgAngle: 145,
      bgOpacity: 18,
      backdropBlur: 32,
      backdropSaturate: 195,
      backdropBrightness: 108,
      borderStyle: 'solid',
      borderColor: '#ffffff',
      borderOpacity: 36,
      borderWidth: 1,
      borderRadius: 22,
      shadowPreset: 'soft',
    },
  },
  {
    id: 'cyber-neon',
    nameZh: '赛博霓虹',
    nameEn: 'Cyber Neon',
    previewBg: 'linear-gradient(135deg, #0f172a, #4c1d95)',
    config: {
      bgMode: 'linear',
      bgColor1: '#0f172a',
      bgColor2: '#2e1065',
      bgAngle: 135,
      bgOpacity: 74,
      backdropBlur: 20,
      backdropSaturate: 180,
      borderStyle: 'solid',
      borderColor: '#38bdf8',
      borderOpacity: 70,
      borderWidth: 1,
      shadowPreset: 'glow',
      glowColor: '#38bdf8',
      glowIntensity: 62,
      textColor: '#f1f5f9',
      hoverEffect: 'glow',
    },
  },
  {
    id: 'sunset-mist',
    nameZh: '暮光暖雾',
    nameEn: 'Sunset Mist',
    previewBg: 'linear-gradient(135deg, rgba(244,63,94,0.75), rgba(245,158,11,0.72))',
    config: {
      bgMode: 'linear',
      bgColor1: '#f43f5e',
      bgColor2: '#f59e0b',
      bgAngle: 125,
      bgOpacity: 28,
      backdropBlur: 22,
      backdropSaturate: 160,
      borderStyle: 'solid',
      borderColor: '#fda4af',
      borderOpacity: 40,
      borderWidth: 1,
      shadowPreset: 'soft',
    },
  },
  {
    id: 'emerald-sea',
    nameZh: '深海翡翠',
    nameEn: 'Emerald Sea',
    previewBg: 'linear-gradient(135deg, rgba(16,185,129,0.75), rgba(8,145,178,0.75))',
    config: {
      bgMode: 'linear',
      bgColor1: '#10b981',
      bgColor2: '#0891b2',
      bgAngle: 135,
      bgOpacity: 30,
      backdropBlur: 22,
      backdropSaturate: 160,
      borderStyle: 'solid',
      borderColor: '#5eead4',
      borderOpacity: 40,
      borderWidth: 1,
      shadowPreset: 'glow',
      glowColor: '#14b8a6',
      glowIntensity: 36,
    },
  },
  {
    id: 'ghost-wire',
    nameZh: '极简通透',
    nameEn: 'Ultra Transparent',
    previewBg: 'linear-gradient(135deg, rgba(148,163,184,0.16), rgba(148,163,184,0.06))',
    config: {
      bgMode: 'transparent',
      backdropBlur: 6,
      borderStyle: 'dashed',
      borderColor: '#94a3b8',
      borderOpacity: 42,
      borderWidth: 1,
      shadowPreset: 'none',
    },
  },
  {
    id: 'deep-frost',
    nameZh: '重度磨砂',
    nameEn: 'Heavy Matte',
    previewBg: 'linear-gradient(135deg, rgba(30,41,59,0.82), rgba(15,23,42,0.88))',
    config: {
      bgMode: 'solid',
      bgColor1: '#0f172a',
      bgOpacity: 62,
      backdropBlur: 38,
      backdropSaturate: 135,
      borderStyle: 'solid',
      borderColor: '#cbd5e1',
      borderOpacity: 20,
      borderWidth: 1,
      shadowPreset: 'elevated',
      textColor: '#f8fafc',
    },
  },
  {
    id: 'radial-halo',
    nameZh: '星云径向',
    nameEn: 'Nebula Radial',
    previewBg: 'radial-gradient(circle at 25% 25%, #818cf8, #1e1b4b)',
    config: {
      bgMode: 'radial',
      bgColor1: '#818cf8',
      bgColor2: '#1e1b4b',
      bgOpacity: 46,
      backdropBlur: 24,
      backdropSaturate: 170,
      borderStyle: 'solid',
      borderColor: '#c7d2fe',
      borderOpacity: 35,
      borderWidth: 1,
      shadowPreset: 'glow',
      glowColor: '#818cf8',
      glowIntensity: 45,
      hoverEffect: 'lift',
    },
  },
]

export const DIY_GRADIENT_SWATCHES: Array<{ name: string; c1: string; c2: string; c3?: string }> = [
  { name: 'Aurora', c1: '#4c78dd', c2: '#8b5cf6' },
  { name: 'Ocean', c1: '#06b6d4', c2: '#3b82f6' },
  { name: 'Sunset', c1: '#f43f5e', c2: '#f59e0b' },
  { name: 'Emerald', c1: '#10b981', c2: '#0891b2' },
  { name: 'Twilight', c1: '#6366f1', c2: '#ec4899', c3: '#f97316' },
  { name: 'Midnight', c1: '#0f172a', c2: '#312e81' },
  { name: 'Frost', c1: '#ffffff', c2: '#cbd5e1' },
  { name: 'Gold', c1: '#f59e0b', c2: '#ef4444' },
]
