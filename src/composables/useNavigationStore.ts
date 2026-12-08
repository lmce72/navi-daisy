import { computed, ref, watch } from 'vue'
import {
  CJK_FONT_PRESETS,
  DEFAULT_CATEGORIES,
  DEFAULT_ITEMS,
  DEFAULT_PROFILES,
  DEFAULT_SEARCH_ENGINES,
  DEFAULT_SETTINGS,
  INBOX_CATEGORY,
  INBOX_CATEGORY_ID,
  LATIN_FONT_PRESETS,
  faviconForUrl,
} from '../data/defaults'
import { MESSAGES } from '../i18n/messages'
import { clearFaviconMemoryCache } from '../utils/faviconCache'
import {
  type LocalCacheStats,
  clearAllLocalCache,
  getLocalCacheStats,
  getOrCacheBlob,
  getOrCacheBlobUrl,
  idbGet,
  idbSet,
} from '../utils/localCache'
import type {
  AiConfig,
  AppSettings,
  AtmosphereProfile,
  BoardDoc,
  CategoryViewMode,
  CloudFontMeta,
  CloudSyncConfig,
  DiyStyleConfig,
  HistoryDomainEntry,
  LegacyViewMode,
  NavCategory,
  NavItem,
  NavigationConfigExport,
  SearchEngine,
  SortMode,
  ToastNotice,
  UndoSnapshot,
  ViewMode,
} from '../types/navigation'
import { compileDiyStyle, diyHoverClassFor, hasActiveDiyStyle, mergeDiyConfigs } from '../utils/diyStyle'
import { isViewComboAllowed, normalizeViewModes } from '../utils/viewModes'

const STORAGE_KEYS = {
  categories: 'navi_daisy_categories_v1',
  items: 'navi_daisy_items_v1',
  engines: 'navi_daisy_engines_v1',
  profiles: 'navi_daisy_profiles_v2',
  settings: 'navi_daisy_settings_v2',
  cloudSync: 'navi_daisy_cloud_sync_v1',
  aiConfig: 'navi_daisy_ai_config_v1',
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

function loadJSON<T>(key: string, fallback: T, allowEmptyArray = true): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return deepClone(fallback)
    const parsed = JSON.parse(raw) as unknown
    if (parsed === null || parsed === undefined) return deepClone(fallback)
    if (Array.isArray(fallback)) {
      if (!Array.isArray(parsed)) return deepClone(fallback)
      if (!allowEmptyArray && fallback.length > 0 && parsed.length === 0) return deepClone(fallback)
    } else if (typeof fallback === 'object') {
      if (typeof parsed !== 'object' || Array.isArray(parsed)) return deepClone(fallback)
    }
    return parsed as T
  } catch {
    return deepClone(fallback)
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function ensureInboxCategory(list: NavCategory[]): NavCategory[] {
  const hasInbox = list.some((c) => c.id === INBOX_CATEGORY_ID)
  if (hasInbox) {
    return list.map((c) =>
      c.id === INBOX_CATEGORY_ID ? { ...c, isSystem: true, icon: c.icon || 'inbox' } : c,
    )
  }
  const minOrder = list.reduce((acc, c) => Math.min(acc, c.order), 0)
  return [{ ...INBOX_CATEGORY, order: Math.min(-1, minOrder - 1) }, ...list]
}

const categories = ref<NavCategory[]>(
  ensureInboxCategory(loadJSON(STORAGE_KEYS.categories, DEFAULT_CATEGORIES)),
)
const items = ref<NavItem[]>(loadJSON(STORAGE_KEYS.items, DEFAULT_ITEMS))
const searchEngines = ref<SearchEngine[]>(loadJSON(STORAGE_KEYS.engines, DEFAULT_SEARCH_ENGINES))
const profiles = ref<AtmosphereProfile[]>(loadJSON(STORAGE_KEYS.profiles, DEFAULT_PROFILES, false))
function ensureBoardDocsList(s: Partial<AppSettings>): { docs: BoardDoc[]; activeId: string } {
  const existing = Array.isArray(s.boardDocs) && s.boardDocs.length > 0 ? s.boardDocs : null
  if (existing) {
    const valid = existing.map((d, idx) => ({
      id: d.id || `board-doc-${idx + 1}`,
      title: d.title || '',
      icon: d.icon || 'lucide:layout-dashboard',
      markdown: d.markdown ?? '',
      updatedAt: d.updatedAt,
    }))
    const activeId =
      s.activeBoardDocId && valid.some((d) => d.id === s.activeBoardDocId)
        ? s.activeBoardDocId
        : valid[0]!.id
    return { docs: valid, activeId }
  }
  const initialDoc: BoardDoc = {
    id: 'board-doc-1',
    title: s.boardTitle || '',
    icon: s.boardIcon || 'lucide:layout-dashboard',
    markdown: s.boardMarkdown || '',
    updatedAt: Date.now(),
  }
  return { docs: [initialDoc], activeId: initialDoc.id }
}

const loadedSettings = loadJSON<Partial<AppSettings>>(STORAGE_KEYS.settings, {})
const defaultViews = normalizeViewModes(
  loadedSettings.defaultCategoryViewMode ?? loadedSettings.categoryViewMode,
  (loadedSettings.defaultViewMode ?? loadedSettings.viewMode) as LegacyViewMode | undefined,
)
// On fresh boot, open in user's configured default view if set, otherwise normalized view
const hasExplicitDefaultView = Boolean(
  loadedSettings.defaultCategoryViewMode || loadedSettings.defaultViewMode,
)
const initialViews = hasExplicitDefaultView
  ? defaultViews
  : normalizeViewModes(
      loadedSettings.categoryViewMode,
      loadedSettings.viewMode as LegacyViewMode | undefined,
    )
const initialBoard = ensureBoardDocsList(loadedSettings)
const settings = ref<AppSettings>({
  ...DEFAULT_SETTINGS,
  ...loadedSettings,
  categoryViewMode: initialViews.categoryViewMode,
  viewMode: initialViews.viewMode,
  defaultCategoryViewMode: defaultViews.categoryViewMode,
  defaultViewMode: defaultViews.viewMode,
  boardDocs: initialBoard.docs,
  activeBoardDocId: initialBoard.activeId,
  clockTimezones:
    Array.isArray(loadedSettings.clockTimezones) && loadedSettings.clockTimezones.length > 0
      ? loadedSettings.clockTimezones
      : [...DEFAULT_SETTINGS.clockTimezones],
  clockStackModules: Array.isArray(loadedSettings.clockStackModules)
    ? loadedSettings.clockStackModules
    : [],
  diyStyles: {
    ...(loadedSettings.diyStyles || {}),
  },
  browserShortcuts: {
    ...DEFAULT_SETTINGS.browserShortcuts,
    ...(loadedSettings.browserShortcuts || {}),
  },
  navbarButtons: {
    ...DEFAULT_SETTINGS.navbarButtons,
    ...(loadedSettings.navbarButtons || {}),
  },
  fonts: {
    ...DEFAULT_SETTINGS.fonts,
    ...(loadedSettings.fonts || {}),
  },
})

// Page-wide DIY Customizer State
export interface DiyTargetInfo {
  id: string
  group: string
  label: string
  groupLabel: string
  parentId?: string
  parentGroup?: string
  parentLabel?: string
}

const diyMode = ref(false)
const selectedDiyTarget = ref<DiyTargetInfo | null>(null)
const diyScope = ref<'single' | 'group'>('single')
const diyClipboard = ref<DiyStyleConfig | null>(null)

const cloudFonts = ref<CloudFontMeta[]>([])

export interface CloudSnapshotMeta {
  id: string
  savedAt: string
  reason: 'auto' | 'pre-restore'
  itemCount: number
  categoryCount: number
  activeProfileName: string
  hasWallpaper: boolean
  bytes: number
}

const cloudHistory = ref<CloudSnapshotMeta[]>([])

const DEFAULT_CLOUD_ORIGIN = 'https://navi-daisy.rss-cf-proxy.workers.dev'

function isHttpOrigin(): boolean {
  return typeof window !== 'undefined' && window.location.protocol.startsWith('http')
}

function resolveSyncEndpoint(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/') && !isHttpOrigin()) {
    return `${DEFAULT_CLOUD_ORIGIN}${trimmed}`
  }
  return trimmed
}

function resolveCloudOrigin(): string {
  const ep = cloudSync?.value?.endpoint?.trim() || ''
  if (/^https?:\/\//i.test(ep)) {
    try {
      return new URL(ep).origin
    } catch {
      // ignore
    }
  }
  return DEFAULT_CLOUD_ORIGIN
}

function resolveCloudAssetUrl(raw?: string): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/api/') && !isHttpOrigin()) {
    return `${resolveCloudOrigin()}${trimmed}`
  }
  return trimmed
}

function safeSaveLocalStorage(key: string, val: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(val))
  } catch {
    // Prevent QuotaExceededError (e.g. large wallpaper) from crashing Vue watchers or auto-sync
  }
}

const isExtensionRuntime =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'chrome-extension:' ||
    window.location.protocol === 'moz-extension:')

const defaultSyncEndpoint = isHttpOrigin() ? '/api/sync' : `${DEFAULT_CLOUD_ORIGIN}/api/sync`

const hasSavedCloudSync =
  typeof window !== 'undefined' && Boolean(localStorage.getItem(STORAGE_KEYS.cloudSync))
const loadedCloudSync = loadJSON<Partial<CloudSyncConfig>>(STORAGE_KEYS.cloudSync, {})
const cloudSync = ref<CloudSyncConfig>({
  provider: 'rest',
  endpoint: defaultSyncEndpoint,
  username: '',
  password: '',
  token: '',
  autoSync: isExtensionRuntime && !hasSavedCloudSync,
  lastSyncedAt: null,
  ...loadedCloudSync,
})
if (!cloudSync.value.endpoint?.trim() || (cloudSync.value.endpoint.trim() === '/api/sync' && !isHttpOrigin())) {
  cloudSync.value.endpoint = defaultSyncEndpoint
}

const aiConfig = ref<AiConfig>({
  endpoint: 'https://api.openai.com/v1/chat/completions',
  apiKey: '',
  model: 'gpt-4o-mini',
  ...loadJSON<Partial<AiConfig>>(STORAGE_KEYS.aiConfig, {}),
})

let isHydratingFromCloud = false
let autoSyncTimer: number | null = null

const searchQuery = ref('')
const searchOpen = ref(false)
const activeTagFilter = ref('')
const toasts = ref<ToastNotice[]>([])
const undoStack = ref<UndoSnapshot[]>([])
const showStartupModal = ref(!settings.value.rememberStartup)

// Live system color-scheme tracking (follows browser prefers-color-scheme)
const systemPrefersDark = ref(
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
)
if (typeof window !== 'undefined') {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', (e) => {
    systemPrefersDark.value = e.matches
  })
}

// Browser history domain aggregation (direct chrome.history in extension, live bridge or cloud-synced fallback on web)
const historyDomains = ref<HistoryDomainEntry[]>([])
const hasBrowserHistory = ref(false)
const syncState = ref<'idle' | 'syncing' | 'synced' | 'error'>('idle')
let syncStateResetTimer: number | null = null

function markSyncState(state: 'idle' | 'syncing' | 'synced' | 'error') {
  syncState.value = state
  if (syncStateResetTimer !== null) {
    window.clearTimeout(syncStateResetTimer)
    syncStateResetTimer = null
  }
  if (state === 'synced') {
    syncStateResetTimer = window.setTimeout(() => {
      if (syncState.value === 'synced') syncState.value = 'idle'
    }, 3500)
  }
}

function aggregateHistoryEntries(
  rawItems: Array<{
    url?: string
    title?: string
    visitCount?: number
    lastVisitTime?: number
  }>,
) {
  const map = new Map<string, HistoryDomainEntry>()
  for (const entry of rawItems) {
    if (!entry.url || !/^https?:\/\//i.test(entry.url)) continue
    try {
      const parsed = new URL(entry.url)
      const domain = parsed.hostname.replace(/^www\./, '')
      if (!domain || domain === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(domain)) continue
      const existing = map.get(domain)
      const visits = entry.visitCount ?? 1
      const lastVisit = entry.lastVisitTime ?? 0
      if (!existing) {
        map.set(domain, {
          domain,
          title: domain,
          url: `${parsed.protocol}//${parsed.hostname}`,
          icon: faviconForUrl(`${parsed.protocol}//${parsed.hostname}`),
          visits,
          lastVisitedAt: lastVisit,
        })
      } else {
        existing.visits += visits
        if (lastVisit > existing.lastVisitedAt) {
          existing.lastVisitedAt = lastVisit
        }
      }
    } catch {
      // ignore invalid URLs
    }
  }
  const aggregated = Array.from(map.values())
  if (aggregated.length > 0) {
    historyDomains.value = aggregated
    hasBrowserHistory.value = true
  }
}

function topSyncedHistoryDomains(): HistoryDomainEntry[] {
  if (historyDomains.value.length === 0) return []
  const byFreq = [...historyDomains.value].sort((a, b) => b.visits - a.visits).slice(0, 48)
  const byRecent = [...historyDomains.value]
    .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
    .slice(0, 48)
  const merged = new Map<string, HistoryDomainEntry>()
  for (const e of [...byFreq, ...byRecent]) {
    merged.set(e.domain, e)
  }
  return Array.from(merged.values()).slice(0, 64)
}

function mergeIncomingHistoryDomains(incoming?: HistoryDomainEntry[]) {
  if (!Array.isArray(incoming) || incoming.length === 0) return
  if (historyDomains.value.length === 0) {
    historyDomains.value = incoming.map((e) => ({
      ...e,
      icon: e.icon || faviconForUrl(e.url),
    }))
    hasBrowserHistory.value = historyDomains.value.length > 0
    return
  }
  const map = new Map<string, HistoryDomainEntry>()
  for (const e of historyDomains.value) map.set(e.domain, { ...e })
  for (const e of incoming) {
    const prev = map.get(e.domain)
    if (!prev) {
      map.set(e.domain, { ...e, icon: e.icon || faviconForUrl(e.url) })
    } else {
      prev.visits = Math.max(prev.visits, e.visits)
      prev.lastVisitedAt = Math.max(prev.lastVisitedAt, e.lastVisitedAt)
    }
  }
  historyDomains.value = Array.from(map.values())
  hasBrowserHistory.value = historyDomains.value.length > 0
}

async function loadBrowserHistoryDomains() {
  try {
    const chromeApi = (window as unknown as { chrome?: { history?: { search: Function } } }).chrome
    if (chromeApi?.history?.search) {
      const thirtyDaysAgo = Date.now() - 1000 * 60 * 60 * 24 * 30
      const rawItems: Array<{
        url?: string
        title?: string
        visitCount?: number
        lastVisitTime?: number
      }> = await new Promise((resolve) => {
        chromeApi.history!.search(
          { text: '', startTime: thirtyDaysAgo, maxResults: 800 },
          (results: Array<unknown>) => resolve((results as typeof rawItems) || []),
        )
      })
      aggregateHistoryEntries(rawItems)
      return
    }

    // Web mode: request live browser history from the AstroScope Navi extension bridge if installed
    if (isHttpOrigin()) {
      const requestId = `hist-${Date.now()}`
      const onMessage = (event: MessageEvent) => {
        if (event.source !== window) return
        const data = event.data as {
          type?: string
          requestId?: string
          items?: Array<{ url?: string; title?: string; visitCount?: number; lastVisitTime?: number }>
        }
        if (data?.type !== 'ASTROSCOPE_HISTORY_RESPONSE') return
        if (data.requestId && data.requestId !== requestId) return
        if (Array.isArray(data.items) && data.items.length > 0) {
          aggregateHistoryEntries(data.items)
        }
        window.removeEventListener('message', onMessage)
      }
      window.addEventListener('message', onMessage)
      window.postMessage(
        { type: 'ASTROSCOPE_REQUEST_HISTORY', requestId, days: 30, maxResults: 800 },
        window.location.origin,
      )
      // Retry once shortly after load in case content script attached slightly later
      window.setTimeout(() => {
        if (!hasBrowserHistory.value) {
          window.postMessage(
            { type: 'ASTROSCOPE_REQUEST_HISTORY', requestId, days: 30, maxResults: 800 },
            window.location.origin,
          )
        }
      }, 650)
      window.setTimeout(() => {
        window.removeEventListener('message', onMessage)
      }, 4000)
    }
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  void loadBrowserHistoryDomains()
}

// ============================================================================
// Obsidian Border Accent-Color & WCAG Contrast Engine
// ============================================================================
function srgbToLinear(c: number): number {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

function parseHex(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '')
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [76, 120, 221]
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

function hexLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex)
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

function hexToHsl(hex: string): [number, number, number] {
  const [rRaw, gRaw, bRaw] = parseHex(hex)
  const r = rRaw / 255
  const g = gRaw / 255
  const b = bRaw / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6
        break
      case g:
        h = ((b - r) / d + 2) / 6
        break
      case b:
        h = ((r - g) / d + 4) / 6
        break
    }
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]
}

const activeProfile = computed<AtmosphereProfile>(() => {
  return (
    profiles.value.find((p) => p.id === settings.value.activeProfileId) ??
    profiles.value[0] ??
    DEFAULT_PROFILES[0]!
  )
})

const effectiveDarkMode = computed<boolean>(() => {
  const mode = activeProfile.value.colorMode
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return systemPrefersDark.value
})

function updateDynamicFavicon(accentHex: string, isDark: boolean) {
  if (typeof document === 'undefined') return
  const [h, s] = hexToHsl(accentHex || '#4c78dd')
  const stroke = `hsl(${h}, ${Math.max(s, 35)}%, ${isDark ? 68 : 48}%)`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.941-15.416"/><path d="M13.5 2.1a10 10 0 0 0-9.841 15.416"/></svg>`
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.type = 'image/svg+xml'
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sn = s / 100
  const ln = l / 100
  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = ln - c / 2
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (h < 60) [r1, g1, b1] = [c, x, 0]
  else if (h < 120) [r1, g1, b1] = [x, c, 0]
  else if (h < 180) [r1, g1, b1] = [0, c, x]
  else if (h < 240) [r1, g1, b1] = [0, x, c]
  else if (h < 300) [r1, g1, b1] = [x, 0, c]
  else [r1, g1, b1] = [c, 0, x]
  return [Math.round((r1 + m) * 255), Math.round((g1 + m) * 255), Math.round((b1 + m) * 255)]
}

function rgbLuminance(r: number, g: number, b: number): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b)
}

function wcagContrast(l1: number, l2: number): number {
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

function hslToHex(h: number, s: number, l: number): string {
  const [r, g, b] = hslToRgb(h, s, l)
  return rgbToHex(r, g, b)
}

const effectivePrimaryHex = ref('#4c78dd')
const effectiveGlassPrimaryHex = ref('#60a5fa')
const effectiveAccentFg = ref<'#0f172a' | '#ffffff'>('#ffffff')
const glassSurfaceIsDark = ref(true)

/**
 * Material You / Windows 11 style tonal accent adaptation:
 * Automatically lifts accent lightness on dark surfaces and deepens it on light
 * surfaces until WCAG contrast against the target surface luminance reaches >= 5.2:1,
 * and picks the highest-contrast foreground ink (#0f172a vs #ffffff) for filled buttons.
 */
function adaptAccentForLuminance(
  h: number,
  s: number,
  l: number,
  surfaceLum: number,
  surfaceIsDark: boolean,
): { s: number; l: number; fg: '#0f172a' | '#ffffff' } {
  // Preserve vivid accent hue instead of washing out to white on mid-dark translucent glass
  const sEff = surfaceIsDark
    ? s >= 20
      ? Math.min(Math.max(s, 58), 90)
      : Math.max(s, 20)
    : Math.max(s, 28)

  const maxPossibleContrast = surfaceIsDark
    ? wcagContrast(1.0, surfaceLum)
    : wcagContrast(0.0, surfaceLum)
  const targetContrast = Math.min(5.2, Math.max(2.6, maxPossibleContrast * 0.78))

  const maxDarkL = 76
  const minLightL = 22
  let lEff = surfaceIsDark ? Math.min(Math.max(l, 60), maxDarkL) : Math.min(Math.max(l, minLightL), 48)

  for (let step = 0; step < 24; step++) {
    const [ar, ag, ab] = hslToRgb(h, sEff, lEff)
    const accentLum = rgbLuminance(ar, ag, ab)
    if (wcagContrast(accentLum, surfaceLum) >= targetContrast) break
    if (surfaceIsDark) {
      if (lEff >= maxDarkL) break
      lEff = Math.min(maxDarkL, lEff + 2)
    } else {
      if (lEff <= minLightL) break
      lEff = Math.max(minLightL, lEff - 2)
    }
  }

  const [fr, fgC, fb] = hslToRgb(h, sEff, lEff)
  const adaptedLum = rgbLuminance(fr, fgC, fb)
  const contrastWhite = wcagContrast(adaptedLum, 1.0)
  const contrastDark = wcagContrast(adaptedLum, rgbLuminance(15, 23, 42))
  const fg: '#0f172a' | '#ffffff' = contrastDark > contrastWhite ? '#0f172a' : '#ffffff'

  return { s: Math.round(sEff), l: Math.round(lEff), fg }
}

function adaptAccentForMode(
  h: number,
  s: number,
  l: number,
  isDark: boolean,
): { s: number; l: number; fg: '#0f172a' | '#ffffff' } {
  const [sr, sg, sb] = isDark ? hslToRgb(h, 15, 15) : hslToRgb(h, 18, 96)
  const surfaceLum = rgbLuminance(sr, sg, sb)
  return adaptAccentForLuminance(h, s, l, surfaceLum, isDark)
}

const rawImageLumCache = new Map<string, number>()

async function sampleRawImageLuminance(imageSrc: string): Promise<number | null> {
  const trimmed = imageSrc.trim()
  if (!trimmed || typeof document === 'undefined') return null
  const cached = rawImageLumCache.get(trimmed)
  if (cached !== undefined) return cached

  const usableSrc = /^https?:\/\//i.test(trimmed) ? await getOrCacheBlobUrl(trimmed) : trimmed

  return new Promise((resolve) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 16
        canvas.height = 16
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, 16, 16)
        const data = ctx.getImageData(0, 0, 16, 16).data
        let total = 0
        const px = data.length / 4
        for (let i = 0; i < data.length; i += 4) {
          total +=
            0.2126 * srgbToLinear(data[i]!) +
            0.7152 * srgbToLinear(data[i + 1]!) +
            0.0722 * srgbToLinear(data[i + 2]!)
        }
        const lum = total / px
        rawImageLumCache.set(trimmed, lum)
        resolve(lum)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = usableSrc
  })
}

let themeApplySeq = 0

function applyThemeVariables() {
  if (typeof document === 'undefined') return
  const seq = ++themeApplySeq
  const prof = activeProfile.value
  const root = document.documentElement
  const [h, s, l] = hexToHsl(prof.accentColor || '#4c78dd')

  root.style.setProperty('--accent-h', String(h))
  root.style.setProperty('--surface-opacity', `${prof.surfaceOpacity}%`)

  const applyWithBgLum = (bgLum: number) => {
    if (seq !== themeApplySeq) return
    const mode: 'dark' | 'light' =
      prof.colorMode === 'light' || prof.colorMode === 'dark'
        ? prof.colorMode
        : prof.bgType === 'color' || (prof.bgType === 'image' && prof.bgImage?.trim())
          ? bgLum < 0.34
            ? 'dark'
            : 'light'
          : systemPrefersDark.value
            ? 'dark'
            : 'light'

    const isDark = mode === 'dark'
    const solidAdapted = adaptAccentForMode(h, s, l, isDark)
    root.style.setProperty('--accent-s', `${solidAdapted.s}%`)
    root.style.setProperty('--accent-l', `${solidAdapted.l}%`)
    root.style.setProperty('--accent-fg', solidAdapted.fg)
    root.setAttribute('data-mode', mode)

    // Porter-Duff source-over composited luminance of translucent glass cards over the wallpaper:
    // L_eff = alpha * L_card + (1 - alpha) * L_bg
    const alpha = Math.min(Math.max(prof.surfaceOpacity ?? 74, 0), 100) / 100
    const effAlpha =
      prof.surfaceStyle === 'solid' ? 1 : prof.surfaceStyle === 'minimal' ? 0.2 : alpha
    const cardBaseLum = isDark ? 0.015 : 0.96
    const effectiveGlassLum = effAlpha * cardBaseLum + (1 - effAlpha) * bgLum
    const glassIsDark = effectiveGlassLum < 0.42
    const bgIsDark = bgLum < 0.42

    const glassAdapted = adaptAccentForLuminance(h, s, l, effectiveGlassLum, glassIsDark)
    root.style.setProperty('--glass-accent-s', `${glassAdapted.s}%`)
    root.style.setProperty('--glass-accent-l', `${glassAdapted.l}%`)
    root.style.setProperty('--glass-accent-fg', glassAdapted.fg)
    root.setAttribute('data-glass-tone', glassIsDark ? 'dark' : 'light')
    root.setAttribute('data-bg-tone', bgIsDark ? 'dark' : 'light')

    effectivePrimaryHex.value = hslToHex(h, solidAdapted.s, solidAdapted.l)
    effectiveGlassPrimaryHex.value = hslToHex(h, glassAdapted.s, glassAdapted.l)
    effectiveAccentFg.value = solidAdapted.fg
    glassSurfaceIsDark.value = glassIsDark

    updateDynamicFavicon(prof.accentColor || '#4c78dd', isDark)
  }

  if (prof.bgType === 'color') {
    const l1 = hexLuminance(prof.bgColor || '#111827')
    const l2 = prof.bgColor2?.trim() ? hexLuminance(prof.bgColor2) : l1
    applyWithBgLum((l1 + l2) / 2)
    return
  }

  if (prof.bgType === 'image' && prof.bgImage?.trim()) {
    const dimFactor = 1 - Math.min(Math.max(prof.bgDim ?? 20, 0), 100) / 100
    const cachedRaw = rawImageLumCache.get(prof.bgImage.trim())
    if (cachedRaw !== undefined) {
      applyWithBgLum(cachedRaw * dimFactor * dimFactor)
      return
    }
    // Immediate optimistic fallback while image decodes (starry/dimmed images usually dark if bgDim > 15)
    const fallbackLum = effectiveDarkMode.value ? 0.1 : 0.72
    applyWithBgLum(fallbackLum)
    void sampleRawImageLuminance(prof.bgImage).then((rawLum) => {
      if (rawLum !== null) {
        // Approximate sRGB dim factor in linear luminance (~dimFactor^2)
        applyWithBgLum(rawLum * dimFactor * dimFactor)
      }
    })
    return
  }

  // Mesh or default ambient background
  const fallbackMeshLum =
    prof.colorMode === 'dark' || (prof.colorMode === 'system' && systemPrefersDark.value)
      ? 0.08
      : 0.88
  applyWithBgLum(fallbackMeshLum)
}

watch([activeProfile, systemPrefersDark], applyThemeVariables, { immediate: true, deep: true })

watch(
  () => settings.value.locale,
  (locale) => {
    document.documentElement.setAttribute('lang', locale === 'zh' ? 'zh-CN' : 'en')
  },
  { immediate: true },
)

watch(
  () => settings.value.siteTitle,
  (title) => {
    if (typeof document !== 'undefined') {
      document.title = title?.trim() || 'AstroScope Navi'
    }
  },
  { immediate: true },
)

// ============================================================================
// Latin & CJK Separate Font Engine (Presets + Cloud Uploaded Fonts)
// ============================================================================
function ensureWebFontLink(id: string, href: string) {
  if (typeof document === 'undefined') return
  const existing = document.getElementById(id) as HTMLLinkElement | null
  if (!href) {
    existing?.remove()
    return
  }
  if (existing) {
    if (existing.href !== href) existing.href = href
    return
  }
  const link = document.createElement('link')
  link.id = id
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

let fontApplySeq = 0
const loadedFontFaces = new Map<string, FontFace>()

async function registerBinaryFontFace(family: string, url: string, unicodeRange: string): Promise<boolean> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return false
  try {
    const blob = await getOrCacheBlob(url)
    if (!blob) return false
    const buf = await blob.arrayBuffer()
    const prev = loadedFontFaces.get(family)
    if (prev) {
      document.fonts.delete(prev)
      loadedFontFaces.delete(family)
    }
    const face = new FontFace(family, buf, { unicodeRange, weight: '100 900', display: 'swap' })
    const loaded = await face.load()
    document.fonts.add(loaded)
    loadedFontFaces.set(family, loaded)
    return true
  } catch {
    return false
  }
}

function applyTypography() {
  if (typeof document === 'undefined') return
  const seq = ++fontApplySeq
  const fonts = settings.value.fonts ?? DEFAULT_SETTINGS.fonts
  const root = document.documentElement

  // Load Google Fonts / CDN CSS for built-in presets when no direct font binary URL is set
  const latinPreset = LATIN_FONT_PRESETS.find((p) => p.id && p.id === fonts.latinFamily)
  const cjkPreset = CJK_FONT_PRESETS.find((p) => p.id && p.id === fonts.cjkFamily)
  ensureWebFontLink('astro-font-latin-css', !fonts.latinUrl && latinPreset ? latinPreset.cssUrl : '')
  ensureWebFontLink('astro-font-cjk-css', !fonts.cjkUrl && cjkPreset ? cjkPreset.cssUrl : '')

  const resolvedLatinUrl = resolveCloudAssetUrl(fonts.latinUrl)
  const resolvedCjkUrl = resolveCloudAssetUrl(fonts.cjkUrl)

  const latinStack = resolvedLatinUrl
    ? '"AstroLatinCloud"'
    : fonts.latinFamily.trim()
      ? `"${fonts.latinFamily.trim()}"`
      : 'system-ui'
  const cjkStack = resolvedCjkUrl
    ? '"AstroCjkCloud"'
    : fonts.cjkFamily.trim()
      ? `"${fonts.cjkFamily.trim()}"`
      : '"PingFang SC", "Microsoft YaHei", sans-serif'

  root.style.setProperty('--font-latin', latinStack)
  root.style.setProperty('--font-cjk', cjkStack)
  root.style.setProperty(
    'font-family',
    `${latinStack}, ${cjkStack}, system-ui, -apple-system, sans-serif`,
    'important',
  )

  let styleEl = document.getElementById('astro-custom-font-faces') as HTMLStyleElement | null
  if (!styleEl) {
    styleEl = document.createElement('style')
    styleEl.id = 'astro-custom-font-faces'
    document.head.appendChild(styleEl)
  }

  // Load via native FontFace(ArrayBuffer) from IndexedDB/fetch (works reliably in MV3 extensions & offline),
  // falling back to CSS @font-face only if binary loading fails.
  const applyCssFallback = (latinFallback: string, cjkFallback: string) => {
    const rules: string[] = []
    if (latinFallback) {
      rules.push(`@font-face {
  font-family: "AstroLatinCloud";
  src: url("${latinFallback}");
  font-weight: 100 900;
  font-display: swap;
  unicode-range: U+0000-024F, U+1E00-1EFF, U+2000-206F, U+20A0-20CF, U+2100-214F;
}`)
    }
    if (cjkFallback) {
      rules.push(`@font-face {
  font-family: "AstroCjkCloud";
  src: url("${cjkFallback}");
  font-weight: 100 900;
  font-display: swap;
  unicode-range: U+2E80-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F;
}`)
    }
    if (styleEl) styleEl.textContent = rules.join('\n')
  }

  if (!resolvedLatinUrl && !resolvedCjkUrl) {
    styleEl.textContent = ''
    return
  }

  void Promise.all([
    resolvedLatinUrl
      ? registerBinaryFontFace(
          'AstroLatinCloud',
          resolvedLatinUrl,
          'U+0000-024F, U+1E00-1EFF, U+2000-206F, U+20A0-20CF, U+2100-214F',
        )
      : Promise.resolve(true),
    resolvedCjkUrl
      ? registerBinaryFontFace(
          'AstroCjkCloud',
          resolvedCjkUrl,
          'U+2E80-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F',
        )
      : Promise.resolve(true),
  ]).then(([latinOk, cjkOk]) => {
    if (seq !== fontApplySeq) return
    applyCssFallback(latinOk ? '' : resolvedLatinUrl, cjkOk ? '' : resolvedCjkUrl)
  })
}

function applyRootSizing() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  const rawScale = settings.value.uiScale
  const rawFont = settings.value.fontSize
  const rawIcon = settings.value.iconSize
  const isMobileViewport = window.innerWidth < 768
  const requestedScale = Math.min(Math.max(Number(rawScale) || 140, 80), 180)
  const effectiveScale = isMobileViewport ? Math.min(requestedScale, 100) : requestedScale
  const fontPx = Math.min(Math.max(Number(rawFont) || 16, 12), 22)
  const iconPx = Math.min(Math.max(Number(rawIcon) || 28, 16), 56)
  const root = document.documentElement
  root.style.fontSize = `${((fontPx * effectiveScale) / 100).toFixed(2)}px`
  root.style.setProperty('--site-icon-size', `${isMobileViewport ? Math.min(iconPx, 28) : iconPx}px`)

  const topDesktop = Math.min(5, Math.max(2, Math.round(Number(settings.value.topRowColsDesktop) || 3)))
  const topMobile = Math.min(2, Math.max(1, Math.round(Number(settings.value.topRowColsMobile) || 1)))
  const topFixedH = Math.min(480, Math.max(130, Math.round(Number(settings.value.topRowFixedHeight) || 220)))
  const navDesktop = Math.min(5, Math.max(2, Math.round(Number(settings.value.navGridColsDesktop) || 4)))
  const navMobile = Math.min(2, Math.max(1, Math.round(Number(settings.value.navGridColsMobile) || 1)))

  root.style.setProperty('--top-cols-desktop', String(topDesktop))
  root.style.setProperty('--top-cols-tablet', String(Math.min(topDesktop, 3)))
  root.style.setProperty('--top-cols-mobile', String(topMobile))
  root.style.setProperty('--top-card-fixed-height', `${topFixedH}px`)
  root.style.setProperty('--nav-cols-desktop', String(navDesktop))
  root.style.setProperty('--nav-cols-tablet', String(Math.min(navDesktop, 3)))
  root.style.setProperty('--nav-cols-mobile', String(navMobile))
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', applyRootSizing)
}

watch(
  () => [
    settings.value.uiScale,
    settings.value.fontSize,
    settings.value.iconSize,
    settings.value.topRowColsDesktop,
    settings.value.topRowColsMobile,
    settings.value.topRowFixedHeight,
    settings.value.navGridColsDesktop,
    settings.value.navGridColsMobile,
  ],
  applyRootSizing,
  { immediate: true },
)

watch(() => settings.value.fonts, applyTypography, { immediate: true, deep: true })

const t = computed(() => MESSAGES[settings.value.locale])

function pushToast(
  message: string,
  type: ToastNotice['type'] = 'info',
  canUndo = false,
  durationMs = 4500,
) {
  const id = uid('toast')
  toasts.value.push({ id, message, type, canUndo })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((x) => x.id !== id)
  }, durationMs)
}

function pushUndoSnapshot(label: string, includeFullState = false) {
  undoStack.value.push({
    label,
    categories: deepClone(categories.value),
    items: deepClone(items.value),
    ...(includeFullState
      ? {
          searchEngines: deepClone(searchEngines.value),
          profiles: deepClone(profiles.value),
          settings: deepClone(settings.value),
        }
      : {}),
  })
  if (undoStack.value.length > 20) {
    undoStack.value.shift()
  }
}

function undoLastAction() {
  const snap = undoStack.value.pop()
  if (!snap) return
  categories.value = snap.categories
  items.value = snap.items
  if (snap.searchEngines) searchEngines.value = snap.searchEngines
  if (snap.profiles) profiles.value = snap.profiles
  if (snap.settings) {
    settings.value = snap.settings
    applyTypography()
    applyRootSizing()
  }
  pushToast(t.value.toast.undone, 'info', false, 2600)
}

function scheduleAutoPush() {
  if (!cloudSync.value.autoSync || !cloudSync.value.endpoint.trim() || isHydratingFromCloud) {
    return
  }
  if (autoSyncTimer !== null) {
    window.clearTimeout(autoSyncTimer)
  }
  autoSyncTimer = window.setTimeout(() => {
    void pushToCloudInternal(true)
  }, 1500)
}

function buildSyncHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (cloudSync.value.provider === 'webdav' && cloudSync.value.username) {
    const creds = btoa(
      unescape(encodeURIComponent(`${cloudSync.value.username}:${cloudSync.value.password}`)),
    )
    headers.Authorization = `Basic ${creds}`
  } else if (cloudSync.value.provider === 'rest' && cloudSync.value.token.trim()) {
    headers.Authorization = `Bearer ${cloudSync.value.token.trim()}`
  }
  return headers
}

async function pushToCloudInternal(silent = false): Promise<boolean> {
  const url = resolveSyncEndpoint(cloudSync.value.endpoint)
  if (!url) return false
  markSyncState('syncing')
  try {
    const syncedHistory = topSyncedHistoryDomains()
    const payload: NavigationConfigExport = {
      version: 2,
      exportedAt: new Date().toISOString(),
      categories: deepClone(categories.value),
      items: deepClone(items.value),
      searchEngines: deepClone(searchEngines.value),
      profiles: deepClone(profiles.value),
      settings: deepClone(settings.value),
      ...(syncedHistory.length > 0 ? { historyDomains: syncedHistory } : {}),
    }
    const res = await fetch(url, {
      method: 'PUT',
      headers: buildSyncHeaders(),
      body: JSON.stringify(payload, null, 2),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    cloudSync.value.lastSyncedAt = new Date().toISOString()
    markSyncState('synced')
    if (!silent) pushToast(t.value.toast.syncPushed, 'success')
    return true
  } catch {
    markSyncState('error')
    if (!silent) pushToast(t.value.toast.syncFailed, 'error')
    return false
  }
}

function mergeIncomingSettings(incoming: Partial<AppSettings>) {
  const normalized = normalizeViewModes(
    incoming.categoryViewMode ?? settings.value.categoryViewMode,
    (incoming.viewMode ?? settings.value.viewMode) as LegacyViewMode,
  )
  const normalizedDefault = normalizeViewModes(
    incoming.defaultCategoryViewMode ?? settings.value.defaultCategoryViewMode ?? normalized.categoryViewMode,
    (incoming.defaultViewMode ?? settings.value.defaultViewMode ?? normalized.viewMode) as LegacyViewMode,
  )
  const mergedBoard = ensureBoardDocsList({
    ...settings.value,
    ...incoming,
  })
  settings.value = {
    ...DEFAULT_SETTINGS,
    ...settings.value,
    ...incoming,
    categoryViewMode: normalized.categoryViewMode,
    viewMode: normalized.viewMode,
    defaultCategoryViewMode: normalizedDefault.categoryViewMode,
    defaultViewMode: normalizedDefault.viewMode,
    boardDocs: mergedBoard.docs,
    activeBoardDocId: mergedBoard.activeId,
    diyStyles: {
      ...(settings.value.diyStyles || {}),
      ...(incoming.diyStyles || {}),
    },
    browserShortcuts: {
      ...DEFAULT_SETTINGS.browserShortcuts,
      ...(settings.value.browserShortcuts || {}),
      ...(incoming.browserShortcuts || {}),
    },
    navbarButtons: {
      ...DEFAULT_SETTINGS.navbarButtons,
      ...(settings.value.navbarButtons || {}),
      ...(incoming.navbarButtons || {}),
    },
    fonts: {
      ...DEFAULT_SETTINGS.fonts,
      ...(settings.value.fonts || {}),
      ...(incoming.fonts || {}),
    },
    clockTimezones:
      Array.isArray(incoming.clockTimezones) && incoming.clockTimezones.length > 0
        ? incoming.clockTimezones
        : Array.isArray(settings.value.clockTimezones) && settings.value.clockTimezones.length > 0
          ? settings.value.clockTimezones
          : [...DEFAULT_SETTINGS.clockTimezones],
    clockStackModules: Array.isArray(incoming.clockStackModules)
      ? incoming.clockStackModules
      : Array.isArray(settings.value.clockStackModules)
        ? settings.value.clockStackModules
        : [...DEFAULT_SETTINGS.clockStackModules],
  }
}

function normalizeIncomingItems(list: NavItem[]): NavItem[] {
  return list.map((it) => ({
    ...it,
    tags: Array.isArray(it.tags) ? it.tags : [],
  }))
}

async function pullFromCloudInternal(silent = false): Promise<boolean> {
  const url = resolveSyncEndpoint(cloudSync.value.endpoint)
  if (!url) return false
  markSyncState('syncing')
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: buildSyncHeaders(),
    })
    if (res.status === 404 && silent) {
      markSyncState('idle')
      return false
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as Partial<NavigationConfigExport>
    isHydratingFromCloud = true
    if (!silent) pushUndoSnapshot('pull-cloud', true)
    if (Array.isArray(data.categories) && data.categories.length > 0) {
      categories.value = ensureInboxCategory(data.categories)
    }
    if (Array.isArray(data.items)) {
      items.value = normalizeIncomingItems(data.items)
    }
    if (Array.isArray(data.searchEngines) && data.searchEngines.length > 0) {
      searchEngines.value = data.searchEngines
    }
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      profiles.value = data.profiles
    }
    if (data.settings) {
      mergeIncomingSettings(data.settings)
    }
    if (Array.isArray(data.historyDomains) && data.historyDomains.length > 0) {
      mergeIncomingHistoryDomains(data.historyDomains)
    }
    applyTypography()
    applyRootSizing()
    safeSaveLocalStorage(STORAGE_KEYS.categories, categories.value)
    safeSaveLocalStorage(STORAGE_KEYS.items, items.value)
    safeSaveLocalStorage(STORAGE_KEYS.engines, searchEngines.value)
    safeSaveLocalStorage(STORAGE_KEYS.profiles, profiles.value)
    safeSaveLocalStorage(STORAGE_KEYS.settings, settings.value)
    setLocalModifiedAt(data.exportedAt ? Date.parse(data.exportedAt) || Date.now() : Date.now())
    if (settings.value.autoLocalCache !== false) {
      void warmLocalCacheInternal(true)
    }
    cloudSync.value.lastSyncedAt = new Date().toISOString()
    markSyncState('synced')
    window.setTimeout(() => {
      isHydratingFromCloud = false
    }, 200)
    if (!silent) pushToast(t.value.toast.syncPulled, 'success', true)
    return true
  } catch {
    isHydratingFromCloud = false
    markSyncState('error')
    if (!silent) pushToast(t.value.toast.syncFailed, 'error')
    return false
  }
}

const localCacheStats = ref<LocalCacheStats>({
  blobCount: 0,
  blobBytes: 0,
  hasSnapshot: false,
  snapshotUpdatedAt: null,
})

let idbSnapshotTimer: number | null = null

async function saveFullIdbSnapshot() {
  const snapshot: NavigationConfigExport = {
    version: 2,
    exportedAt: new Date().toISOString(),
    categories: deepClone(categories.value),
    items: deepClone(items.value),
    searchEngines: deepClone(searchEngines.value),
    profiles: deepClone(profiles.value),
    settings: deepClone(settings.value),
  }
  await idbSet('state_snapshot', snapshot)
  await idbSet('snapshot_meta', { updatedAt: Date.now() })
  localCacheStats.value = await getLocalCacheStats()
}

function scheduleIdbSnapshot() {
  if (settings.value.autoLocalCache === false) return
  if (idbSnapshotTimer !== null) window.clearTimeout(idbSnapshotTimer)
  idbSnapshotTimer = window.setTimeout(() => {
    void saveFullIdbSnapshot()
  }, 600)
}

async function warmLocalCacheInternal(silent = false): Promise<void> {
  await saveFullIdbSnapshot()
  const urls: string[] = []
  const latin = resolveCloudAssetUrl(settings.value.fonts?.latinUrl)
  const cjk = resolveCloudAssetUrl(settings.value.fonts?.cjkUrl)
  if (latin) urls.push(latin)
  if (cjk) urls.push(cjk)
  for (const p of profiles.value) {
    if (p.bgType === 'image' && /^https?:\/\//i.test(p.bgImage || '')) {
      urls.push(p.bgImage.trim())
    }
  }
  await Promise.all(urls.map((u) => getOrCacheBlobUrl(u)))
  localCacheStats.value = await getLocalCacheStats()
  if (!silent) {
    pushToast(
      settings.value.locale === 'zh'
        ? '已将页面数据、壁纸与字体缓存到本地'
        : 'Cached page data, wallpapers, and fonts locally',
      'success',
    )
  }
}

async function hydrateFromIdbFallback() {
  try {
    // If localStorage missed large profiles/board data due to 5MB quota, recover from IndexedDB
    const snap = await idbGet<NavigationConfigExport>('state_snapshot')
    if (snap) {
      const hasLocalProfiles = Boolean(localStorage.getItem(STORAGE_KEYS.profiles))
      const hasLocalSettings = Boolean(localStorage.getItem(STORAGE_KEYS.settings))
      if (!hasLocalProfiles && Array.isArray(snap.profiles) && snap.profiles.length > 0) {
        profiles.value = snap.profiles
      }
      if (!hasLocalSettings && snap.settings) {
        mergeIncomingSettings(snap.settings)
        applyTypography()
        applyRootSizing()
      }
    }
    localCacheStats.value = await getLocalCacheStats()
    if (settings.value.autoLocalCache !== false) {
      void warmLocalCacheInternal(true)
    }
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  void hydrateFromIdbFallback()
}

// Persist automatically + trigger debounced cloud auto-sync & IndexedDB local snapshot
watch(
  categories,
  (val) => {
    markLocalModified()
    safeSaveLocalStorage(STORAGE_KEYS.categories, val)
    scheduleIdbSnapshot()
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  items,
  (val) => {
    markLocalModified()
    safeSaveLocalStorage(STORAGE_KEYS.items, val)
    scheduleIdbSnapshot()
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  searchEngines,
  (val) => {
    markLocalModified()
    safeSaveLocalStorage(STORAGE_KEYS.engines, val)
    scheduleIdbSnapshot()
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  profiles,
  (val) => {
    markLocalModified()
    safeSaveLocalStorage(STORAGE_KEYS.profiles, val)
    scheduleIdbSnapshot()
    scheduleAutoPush()
  },
  { deep: true },
)
watch(
  settings,
  (val) => {
    markLocalModified()
    safeSaveLocalStorage(STORAGE_KEYS.settings, val)
    scheduleIdbSnapshot()
    scheduleAutoPush()
  },
  { deep: true },
)
watch(cloudSync, (val) => safeSaveLocalStorage(STORAGE_KEYS.cloudSync, val), {
  deep: true,
})
watch(aiConfig, (val) => safeSaveLocalStorage(STORAGE_KEYS.aiConfig, val), {
  deep: true,
})

const LOCAL_MODIFIED_KEY = 'navi_daisy_local_modified_v1'
let localModifiedAt = Number(localStorage.getItem(LOCAL_MODIFIED_KEY) || '0') || 0

function setLocalModifiedAt(ts: number) {
  localModifiedAt = ts
  try {
    localStorage.setItem(LOCAL_MODIFIED_KEY, String(ts))
  } catch {
    // ignore
  }
}

function markLocalModified() {
  if (isHydratingFromCloud) return
  setLocalModifiedAt(Date.now())
}

async function syncBidirectionalInternal(silent = false): Promise<boolean> {
  const url = resolveSyncEndpoint(cloudSync.value.endpoint)
  if (!url) return false
  markSyncState('syncing')
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: buildSyncHeaders(),
    })

    // Remote is empty -> simply push local up
    if (res.status === 404) {
      return await pushToCloudInternal(silent)
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    const remote = (await res.json()) as Partial<NavigationConfigExport>
    const remoteTs = remote.exportedAt ? Date.parse(remote.exportedAt) || 0 : 0
    const remoteIsNewer = remoteTs > localModifiedAt

    isHydratingFromCloud = true
    if (!silent) pushUndoSnapshot('sync-bidirectional', true)

    // 1. Merge Categories (union by id; union-merge subcategories so concurrent edits never orphan subcategoryId)
    const remoteCats = Array.isArray(remote.categories) ? remote.categories : []
    if (remoteCats.length > 0) {
      const catMap = new Map<string, NavCategory>()
      const first = remoteIsNewer ? categories.value : remoteCats
      const second = remoteIsNewer ? remoteCats : categories.value
      for (const c of first) catMap.set(c.id, deepClone(c))
      for (const c of second) {
        const prev = catMap.get(c.id)
        const nextCat = deepClone(c)
        if (prev?.subcategories?.length || nextCat.subcategories?.length) {
          const subMap = new Map<string, NonNullable<NavCategory['subcategories']>[number]>()
          for (const s of prev?.subcategories || []) subMap.set(s.id, deepClone(s))
          for (const s of nextCat.subcategories || []) subMap.set(s.id, deepClone(s))
          nextCat.subcategories = Array.from(subMap.values())
            .sort((a, b) => a.order - b.order)
            .map((s, idx) => ({ ...s, order: idx }))
        }
        catMap.set(c.id, nextCat)
      }
      categories.value = ensureInboxCategory(
        Array.from(catMap.values()).sort((a, b) => a.order - b.order),
      )
    }

    // 2. Merge Items (union by id; merge tags, max clicks, latest lastVisitedAt)
    const remoteItems = Array.isArray(remote.items) ? normalizeIncomingItems(remote.items) : []
    if (remoteItems.length > 0) {
      const itemMap = new Map<string, NavItem>()
      const first = remoteIsNewer ? items.value : remoteItems
      const second = remoteIsNewer ? remoteItems : items.value
      for (const it of first) itemMap.set(it.id, deepClone(it))
      for (const it of second) {
        const prev = itemMap.get(it.id)
        if (!prev) {
          itemMap.set(it.id, deepClone(it))
        } else {
          const mergedTags = Array.from(new Set([...(prev.tags || []), ...(it.tags || [])]))
          itemMap.set(it.id, {
            ...deepClone(it),
            tags: mergedTags,
            clicks: Math.max(prev.clicks || 0, it.clicks || 0),
            lastVisitedAt:
              Math.max(prev.lastVisitedAt || 0, it.lastVisitedAt || 0) || null,
          })
        }
      }
      items.value = Array.from(itemMap.values())
    }

    // 3. Merge Search Engines (union by id)
    const remoteEngines = Array.isArray(remote.searchEngines) ? remote.searchEngines : []
    if (remoteEngines.length > 0) {
      const engMap = new Map<string, SearchEngine>()
      const first = remoteIsNewer ? searchEngines.value : remoteEngines
      const second = remoteIsNewer ? remoteEngines : searchEngines.value
      for (const e of first) engMap.set(e.id, deepClone(e))
      for (const e of second) engMap.set(e.id, deepClone(e))
      searchEngines.value = Array.from(engMap.values())
    }

    // 4. Merge Atmosphere Profiles (union by id; never let an unedited default mesh overwrite a custom image wallpaper!)
    const remoteProfiles = Array.isArray(remote.profiles) ? remote.profiles : []
    if (remoteProfiles.length > 0) {
      const profMap = new Map<string, AtmosphereProfile>()
      const first = remoteIsNewer ? profiles.value : remoteProfiles
      const second = remoteIsNewer ? remoteProfiles : profiles.value
      for (const p of first) profMap.set(p.id, deepClone(p))
      for (const p of second) {
        const prev = profMap.get(p.id)
        const secondIsDefaultMesh = p.bgType === 'mesh' && !p.bgImage
        const prevHasWallpaper = Boolean(prev && prev.bgType === 'image' && prev.bgImage)
        if (!remoteIsNewer && secondIsDefaultMesh && prevHasWallpaper && prev) {
          // Local untouched default profile must not clobber remote custom wallpaper & opacity
          profMap.set(p.id, deepClone(prev))
        } else {
          profMap.set(p.id, {
            ...deepClone(p),
            bgImage: p.bgImage || prev?.bgImage || '',
          })
        }
      }
      profiles.value = Array.from(profMap.values())
    }

    // 5. Merge Settings (newer side wins, preserving non-empty boardMarkdown & fonts)
    if (remote.settings) {
      const prevBoard = settings.value.boardMarkdown
      const prevFonts = deepClone(settings.value.fonts)
      if (remoteIsNewer) {
        mergeIncomingSettings(remote.settings)
        if (!settings.value.boardMarkdown && prevBoard) {
          settings.value.boardMarkdown = prevBoard
        }
        if (!settings.value.fonts.latinUrl && prevFonts.latinUrl) {
          settings.value.fonts.latinUrl = prevFonts.latinUrl
          settings.value.fonts.latinFamily = prevFonts.latinFamily
        }
        if (!settings.value.fonts.cjkUrl && prevFonts.cjkUrl) {
          settings.value.fonts.cjkUrl = prevFonts.cjkUrl
          settings.value.fonts.cjkFamily = prevFonts.cjkFamily
        }
      } else {
        // Local is newer: still backfill empty board/fonts from remote
        if (!settings.value.boardMarkdown && remote.settings.boardMarkdown) {
          settings.value.boardMarkdown = remote.settings.boardMarkdown
        }
        if (!settings.value.fonts.latinUrl && remote.settings.fonts?.latinUrl) {
          settings.value.fonts.latinUrl = remote.settings.fonts.latinUrl
          settings.value.fonts.latinFamily = remote.settings.fonts.latinFamily || settings.value.fonts.latinFamily
        }
        if (!settings.value.fonts.cjkUrl && remote.settings.fonts?.cjkUrl) {
          settings.value.fonts.cjkUrl = remote.settings.fonts.cjkUrl
          settings.value.fonts.cjkFamily = remote.settings.fonts.cjkFamily || settings.value.fonts.cjkFamily
        }
      }
    }

    if (Array.isArray(remote.historyDomains) && remote.historyDomains.length > 0) {
      mergeIncomingHistoryDomains(remote.historyDomains)
    }

    applyTypography()
    applyRootSizing()
    safeSaveLocalStorage(STORAGE_KEYS.categories, categories.value)
    safeSaveLocalStorage(STORAGE_KEYS.items, items.value)
    safeSaveLocalStorage(STORAGE_KEYS.engines, searchEngines.value)
    safeSaveLocalStorage(STORAGE_KEYS.profiles, profiles.value)
    safeSaveLocalStorage(STORAGE_KEYS.settings, settings.value)
    setLocalModifiedAt(remote.exportedAt ? Date.parse(remote.exportedAt) || Date.now() : Date.now())
    if (settings.value.autoLocalCache !== false) {
      void warmLocalCacheInternal(true)
    }

    // 6. Push merged state back to cloud so both sides converge identically
    const pushed = await pushToCloudInternal(true)
    setLocalModifiedAt(Date.now())
    window.setTimeout(() => {
      isHydratingFromCloud = false
    }, 200)

    if (!pushed) {
      if (!silent) pushToast(t.value.toast.syncFailed, 'error')
      return false
    }
    if (!silent) {
      pushToast(
        settings.value.locale === 'zh'
          ? '双向智能同步完成（已合并本地与云端）'
          : 'Bidirectional sync complete (local & cloud merged)',
        'success',
        true,
      )
    }
    return true
  } catch {
    isHydratingFromCloud = false
    markSyncState('error')
    if (!silent) pushToast(t.value.toast.syncFailed, 'error')
    return false
  }
}

const EXT_BOOTSTRAP_FLAG_KEY = 'navi_daisy_ext_bootstrapped_v1'

interface ExtensionBootstrapPayload {
  version: number
  createdAt: string
  cloudSync: Partial<CloudSyncConfig>
  snapshot?: Partial<NavigationConfigExport>
}

function resolveAbsoluteSyncEndpoint(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return `${DEFAULT_CLOUD_ORIGIN}/api/sync`
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('/')) {
    const base = isHttpOrigin() ? window.location.origin : DEFAULT_CLOUD_ORIGIN
    return `${base}${trimmed}`
  }
  return trimmed
}

function buildExtensionBootstrapPayload(includeSnapshot = true): ExtensionBootstrapPayload {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    cloudSync: {
      provider: cloudSync.value.provider,
      endpoint: resolveAbsoluteSyncEndpoint(cloudSync.value.endpoint),
      username: cloudSync.value.username,
      password: cloudSync.value.password,
      token: cloudSync.value.token,
      autoSync: true,
    },
    ...(includeSnapshot
      ? {
          snapshot: {
            version: 2,
            exportedAt: new Date().toISOString(),
            categories: deepClone(categories.value),
            items: deepClone(items.value),
            searchEngines: deepClone(searchEngines.value),
            profiles: deepClone(profiles.value),
            settings: deepClone(settings.value),
          },
        }
      : {}),
  }
}

async function hydrateExtensionBootstrapAndSync() {
  if (typeof window === 'undefined') return
  if (isExtensionRuntime && !localStorage.getItem(EXT_BOOTSTRAP_FLAG_KEY)) {
    try {
      const res = await fetch('./sync-bootstrap.json', { cache: 'no-store' })
      if (res.ok) {
        const boot = (await res.json()) as Partial<ExtensionBootstrapPayload>
        if (boot.cloudSync) {
          cloudSync.value = {
            ...cloudSync.value,
            ...boot.cloudSync,
            endpoint: resolveAbsoluteSyncEndpoint(boot.cloudSync.endpoint || cloudSync.value.endpoint),
            autoSync: true,
          }
          safeSaveLocalStorage(STORAGE_KEYS.cloudSync, cloudSync.value)
        }
        if (boot.snapshot && localModifiedAt === 0) {
          isHydratingFromCloud = true
          if (Array.isArray(boot.snapshot.categories) && boot.snapshot.categories.length > 0) {
            categories.value = ensureInboxCategory(boot.snapshot.categories)
          }
          if (Array.isArray(boot.snapshot.items)) {
            items.value = normalizeIncomingItems(boot.snapshot.items)
          }
          if (Array.isArray(boot.snapshot.searchEngines) && boot.snapshot.searchEngines.length > 0) {
            searchEngines.value = boot.snapshot.searchEngines
          }
          if (Array.isArray(boot.snapshot.profiles) && boot.snapshot.profiles.length > 0) {
            profiles.value = boot.snapshot.profiles
          }
          if (boot.snapshot.settings) {
            mergeIncomingSettings(boot.snapshot.settings)
          }
          applyTypography()
          applyRootSizing()
          safeSaveLocalStorage(STORAGE_KEYS.categories, categories.value)
          safeSaveLocalStorage(STORAGE_KEYS.items, items.value)
          safeSaveLocalStorage(STORAGE_KEYS.engines, searchEngines.value)
          safeSaveLocalStorage(STORAGE_KEYS.profiles, profiles.value)
          safeSaveLocalStorage(STORAGE_KEYS.settings, settings.value)
          isHydratingFromCloud = false
        }
      }
    } catch {
      // No bundled sync-bootstrap.json present; continue with default cloud sync
    }
    try {
      localStorage.setItem(EXT_BOOTSTRAP_FLAG_KEY, '1')
    } catch {
      // ignore
    }
  }

  if (cloudSync.value.autoSync && cloudSync.value.endpoint.trim()) {
    await syncBidirectionalInternal(true)
  }
}

if (typeof window !== 'undefined') {
  void hydrateExtensionBootstrapAndSync()
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function scoreMatch(item: NavItem, query: string): number {
  const q = query.trim().toLowerCase().replace(/^#/, '')
  if (!q) return 1
  const title = item.title.toLowerCase()
  const url = item.url.toLowerCase()
  const desc = item.description.toLowerCase()
  const tags = item.tags.join(' ').toLowerCase()

  let score = 0
  if (title === q) score += 100
  else if (title.startsWith(q)) score += 70
  else if (title.includes(q)) score += 50

  if (tags.includes(q)) score += 35
  if (url.includes(q)) score += 25
  if (desc.includes(q)) score += 20

  if (score === 0) {
    let qi = 0
    for (let i = 0; i < title.length && qi < q.length; i++) {
      if (title[i] === q[qi]) qi++
    }
    if (qi === q.length) score += 15
  }
  return score
}

function sortItems(list: NavItem[], mode: SortMode): NavItem[] {
  const copy = [...list]
  switch (mode) {
    case 'name':
      return copy.sort((a, b) => a.title.localeCompare(b.title))
    case 'frequency':
      return copy.sort((a, b) => b.clicks - a.clicks || a.order - b.order)
    case 'recent':
      return copy.sort(
        (a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0) || b.clicks - a.clicks,
      )
    case 'manual':
    default:
      return copy.sort((a, b) => a.order - b.order)
  }
}

export function useNavigationStore() {
  const surfaceClass = computed(() => {
    switch (activeProfile.value.surfaceStyle) {
      case 'solid':
        return 'surface-solid'
      case 'minimal':
        return 'surface-minimal'
      case 'neon':
        return 'surface-neon'
      case 'glass':
      default:
        return 'surface-glass'
    }
  })

  const sortedCategories = computed(() =>
    [...categories.value].sort((a, b) => a.order - b.order),
  )

  const enabledSearchEngines = computed(() =>
    searchEngines.value.filter((e) => e.enabled).slice(0, 5),
  )

  const matchingItems = computed(() => {
    const q = searchQuery.value.trim()
    if (!q) return []
    return items.value
      .map((item) => ({ item, score: scoreMatch(item, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.item.clicks - a.item.clicks)
      .map((entry) => entry.item)
  })

  const pinnedItems = computed(() =>
    sortItems(
      items.value.filter((item) => item.pinned),
      settings.value.sortMode,
    ),
  )

  const recentItems = computed(() => {
    const list = [...items.value]
      .filter((item) => item.lastVisitedAt !== null)
      .sort((a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0))
    const limit = Number(settings.value.recentLimit) || 0
    return limit > 0 ? list.slice(0, limit) : list
  })

  const frequentItems = computed(() => {
    const list = [...items.value]
      .filter((item) => item.clicks > 0)
      .sort((a, b) => b.clicks - a.clicks)
    const limit = Number(settings.value.frequentLimit) || 0
    return limit > 0 ? list.slice(0, limit) : list
  })

  const historyRecentDomains = computed(() => {
    const list = [...historyDomains.value].sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
    const limit = Number(settings.value.recentLimit) || 0
    return limit > 0 ? list.slice(0, limit) : list
  })

  const historyFrequentDomains = computed(() => {
    const list = [...historyDomains.value].sort((a, b) => b.visits - a.visits)
    const limit = Number(settings.value.frequentLimit) || 0
    return limit > 0 ? list.slice(0, limit) : list
  })

  const allTags = computed<Array<{ tag: string; count: number }>>(() => {
    const map = new Map<string, number>()
    for (const item of items.value) {
      for (const rawTag of item.tags || []) {
        const tag = rawTag.trim()
        if (!tag) continue
        map.set(tag, (map.get(tag) || 0) + 1)
      }
    }
    return Array.from(map.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
  })

  watch(allTags, (tags) => {
    if (activeTagFilter.value && !tags.some((e) => e.tag === activeTagFilter.value)) {
      activeTagFilter.value = ''
    }
  })

  function itemsForCategory(categoryId: string): NavItem[] {
    const q = searchQuery.value.trim()
    const tagFilter = activeTagFilter.value.trim().toLowerCase()
    let list = items.value.filter((item) => item.categoryId === categoryId)
    if (tagFilter) {
      list = list.filter((item) =>
        (item.tags || []).some((tg) => tg.trim().toLowerCase() === tagFilter),
      )
    }
    if (q) {
      list = list.filter((item) => scoreMatch(item, q) > 0)
    }
    return sortItems(list, settings.value.sortMode)
  }

  function recordVisit(item: NavItem) {
    const target = items.value.find((x) => x.id === item.id)
    if (target) {
      target.clicks += 1
      target.lastVisitedAt = Date.now()
    }
    window.open(item.url, '_blank', 'noopener,noreferrer')
  }

  function addItem(payload: {
    categoryId: string
    subcategoryId?: string
    title: string
    url: string
    description: string
    icon: string
    tags: string[]
    pinned: boolean
  }) {
    const url = normalizeUrl(payload.url)
    let fallbackHost = url
    try {
      fallbackHost = new URL(url).hostname
    } catch {
      fallbackHost = url || 'Site'
    }
    const categoryItems = items.value.filter((i) => i.categoryId === payload.categoryId)
    const subId = payload.subcategoryId?.trim() || undefined
    const newItem: NavItem = {
      id: uid('site'),
      categoryId: payload.categoryId,
      ...(subId ? { subcategoryId: subId } : {}),
      title: payload.title.trim() || fallbackHost,
      url,
      description: payload.description.trim(),
      icon: payload.icon.trim() || faviconForUrl(url),
      tags: payload.tags.filter(Boolean),
      pinned: payload.pinned,
      clicks: 0,
      lastVisitedAt: null,
      order: categoryItems.length,
    }
    items.value.push(newItem)
    pushToast(`${t.value.toast.added}: ${newItem.title}`, 'success')
  }

  function updateItem(id: string, patch: Partial<Omit<NavItem, 'id'>>) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    pushUndoSnapshot(`edit:${target.title}`)
    if (patch.url) {
      patch.url = normalizeUrl(patch.url)
      if (!patch.icon) {
        patch.icon = faviconForUrl(patch.url)
      }
    }
    const nextCatId = patch.categoryId ?? target.categoryId
    if ('subcategoryId' in patch) {
      patch.subcategoryId = patch.subcategoryId?.trim() || undefined
    } else if (patch.categoryId && patch.categoryId !== target.categoryId) {
      const nextCat = categories.value.find((c) => c.id === nextCatId)
      const validSub = (nextCat?.subcategories || []).some((s) => s.id === target.subcategoryId)
      if (!validSub) patch.subcategoryId = undefined
    }
    Object.assign(target, patch)
    if (!target.subcategoryId) delete target.subcategoryId
    pushToast(`${t.value.toast.updated}: ${target.title}`, 'success', true)
  }

  function deleteItem(id: string) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    pushUndoSnapshot(`delete:${target.title}`)
    items.value = items.value.filter((i) => i.id !== id)
    pushToast(`${t.value.toast.deleted}: ${target.title}`, 'warning', true)
  }

  function batchDeleteItems(ids: string[]) {
    if (ids.length === 0) return
    const idSet = new Set(ids)
    const count = items.value.filter((i) => idSet.has(i.id)).length
    if (count === 0) return
    pushUndoSnapshot(`batch-delete:${count}`)
    items.value = items.value.filter((i) => !idSet.has(i.id))
    pushToast(`${t.value.toast.deleted} (${count})`, 'warning', true)
  }

  function togglePin(id: string) {
    const target = items.value.find((i) => i.id === id)
    if (!target) return
    target.pinned = !target.pinned
  }

  function reorderItem(sourceId: string, targetId: string) {
    if (settings.value.sortMode !== 'manual' || sourceId === targetId) return
    const source = items.value.find((i) => i.id === sourceId)
    const target = items.value.find((i) => i.id === targetId)
    if (!source || !target) return

    pushUndoSnapshot(`reorder-item:${source.title}`)
    const sameCategory = source.categoryId === target.categoryId
    source.categoryId = target.categoryId
    if (target.subcategoryId) {
      source.subcategoryId = target.subcategoryId
    } else {
      delete source.subcategoryId
    }

    if (sameCategory) {
      const siblings = items.value
        .filter((i) => i.categoryId === target.categoryId)
        .sort((a, b) => a.order - b.order)
      const sourceIdx = siblings.findIndex((i) => i.id === source.id)
      const targetIdx = siblings.findIndex((i) => i.id === target.id)
      if (sourceIdx >= 0 && targetIdx >= 0) {
        siblings.splice(sourceIdx, 1)
        siblings.splice(targetIdx, 0, source)
        siblings.forEach((item, idx) => {
          item.order = idx
        })
      }
      return
    }

    const siblings = items.value
      .filter((i) => i.categoryId === target.categoryId && i.id !== source.id)
      .sort((a, b) => a.order - b.order)
    const targetIdx = siblings.findIndex((i) => i.id === target.id)
    siblings.splice(targetIdx < 0 ? siblings.length : targetIdx, 0, source)
    siblings.forEach((item, idx) => {
      item.order = idx
    })
  }

  function batchMoveItems(ids: string[], categoryId: string, subcategoryId?: string) {
    if (ids.length === 0) return
    const cat = categories.value.find((c) => c.id === categoryId)
    if (!cat) return
    const normalizedSubId = subcategoryId || undefined
    const idSet = new Set(ids)
    const matched = items.value.filter(
      (i) =>
        idSet.has(i.id) &&
        (i.categoryId !== categoryId || (i.subcategoryId || undefined) !== normalizedSubId),
    )
    if (matched.length === 0) return
    pushUndoSnapshot(`batch-move:${matched.length}`)
    let nextOrder =
      items.value
        .filter((i) => i.categoryId === categoryId && !idSet.has(i.id))
        .reduce((max, i) => Math.max(max, i.order), -1) + 1
    for (const item of matched) {
      const changedCat = item.categoryId !== categoryId
      item.categoryId = categoryId
      if (normalizedSubId) {
        item.subcategoryId = normalizedSubId
      } else {
        delete item.subcategoryId
      }
      if (changedCat) {
        item.order = nextOrder++
      }
    }
    const sub = normalizedSubId
      ? (cat.subcategories || []).find((s) => s.id === normalizedSubId)
      : undefined
    const destLabel = sub ? `${cat.name} / ${sub.name}` : cat.name
    pushToast(
      settings.value.locale === 'zh'
        ? `已移动 ${matched.length} 个站点至「${destLabel}」`
        : `Moved ${matched.length} site(s) to "${destLabel}"`,
      'success',
      true,
    )
  }

  function moveItemToSubcategory(itemId: string, categoryId: string, subcategoryId?: string) {
    batchMoveItems([itemId], categoryId, subcategoryId)
  }

  function reorderCategory(sourceCatId: string, targetCatId: string) {
    if (settings.value.sortMode !== 'manual' || sourceCatId === targetCatId) return
    const ordered = [...categories.value].sort((a, b) => a.order - b.order)
    const sourceIdx = ordered.findIndex((c) => c.id === sourceCatId)
    const targetIdx = ordered.findIndex((c) => c.id === targetCatId)
    if (sourceIdx < 0 || targetIdx < 0) return
    pushUndoSnapshot('reorder-cat')
    const [moved] = ordered.splice(sourceIdx, 1)
    if (!moved) return
    ordered.splice(targetIdx, 0, moved)
    ordered.forEach((cat, idx) => {
      cat.order = idx
    })
  }

  function normalizeSubcategoriesInput(
    subcategories?: Array<{ id?: string; name: string; icon?: string; collapsed?: boolean }>,
  ) {
    const seen = new Set<string>()
    const cleaned: Array<{ id: string; name: string; icon?: string; order: number; collapsed: boolean }> = []
    for (const s of subcategories || []) {
      const trimmed = s.name.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      cleaned.push({
        id: s.id?.trim() || uid('sub'),
        name: trimmed,
        ...(s.icon?.trim() ? { icon: s.icon.trim() } : {}),
        order: cleaned.length,
        collapsed: Boolean(s.collapsed),
      })
    }
    return cleaned
  }

  function addCategory(name: string, icon: string, subcategories?: Array<{ id?: string; name: string; icon?: string }>) {
    const normalizedSubs = normalizeSubcategoriesInput(subcategories)
    const cat: NavCategory = {
      id: uid('cat'),
      name: name.trim(),
      icon: icon.trim() || 'folder',
      collapsed: false,
      order: categories.value.length,
      ...(normalizedSubs.length > 0 ? { subcategories: normalizedSubs } : {}),
    }
    categories.value.push(cat)
    pushToast(`${t.value.addCategory}: ${cat.name}`, 'success')
    return cat
  }

  function updateCategory(
    id: string,
    name: string,
    icon: string,
    subcategories?: Array<{ id?: string; name: string; icon?: string; collapsed?: boolean }>,
  ) {
    const target = categories.value.find((c) => c.id === id)
    if (!target) return
    pushUndoSnapshot(`edit-cat:${target.name}`)
    target.name = name.trim()
    target.icon = icon.trim() || 'folder'
    if (subcategories !== undefined) {
      const nextSubs = normalizeSubcategoriesInput(subcategories)
      const validIds = new Set(nextSubs.map((s) => s.id))
      target.subcategories = nextSubs
      // Gracefully unassign sites whose subcategory was removed
      for (const it of items.value) {
        if (it.categoryId === id && it.subcategoryId && !validIds.has(it.subcategoryId)) {
          delete it.subcategoryId
        }
      }
    }
    pushToast(`${t.value.editCategory}: ${target.name}`, 'success', true)
  }

  function addSubcategory(categoryId: string, name: string, icon?: string) {
    const cat = categories.value.find((c) => c.id === categoryId)
    const trimmed = name.trim()
    if (!cat || !trimmed) return null
    if (!Array.isArray(cat.subcategories)) cat.subcategories = []
    const existing = cat.subcategories.find((s) => s.name.toLowerCase() === trimmed.toLowerCase())
    if (existing) return existing
    const sub = {
      id: uid('sub'),
      name: trimmed,
      ...(icon?.trim() ? { icon: icon.trim() } : {}),
      order: cat.subcategories.length,
      collapsed: false,
    }
    cat.subcategories.push(sub)
    pushToast(
      settings.value.locale === 'zh'
        ? `已添加二级分类：${sub.name}`
        : `Added subcategory: ${sub.name}`,
      'success',
    )
    return sub
  }

  function deleteSubcategory(categoryId: string, subId: string) {
    const cat = categories.value.find((c) => c.id === categoryId)
    if (!cat || !Array.isArray(cat.subcategories)) return
    const target = cat.subcategories.find((s) => s.id === subId)
    if (!target) return
    pushUndoSnapshot(`delete-sub:${target.name}`)
    cat.subcategories = cat.subcategories
      .filter((s) => s.id !== subId)
      .map((s, idx) => ({ ...s, order: idx }))
    for (const it of items.value) {
      if (it.categoryId === categoryId && it.subcategoryId === subId) {
        delete it.subcategoryId
      }
    }
    pushToast(`${t.value.toast.deleted}: ${target.name}`, 'warning', true)
  }

  function toggleSubcategoryCollapse(categoryId: string, subId: string) {
    const cat = categories.value.find((c) => c.id === categoryId)
    const sub = cat?.subcategories?.find((s) => s.id === subId)
    if (sub) {
      sub.collapsed = !sub.collapsed
    }
  }

  function deleteCategory(id: string) {
    if (id === INBOX_CATEGORY_ID) {
      pushToast(
        settings.value.locale === 'zh'
          ? 'Inbox 为系统固定收件箱分类，无法删除'
          : 'Inbox is a fixed system category and cannot be deleted',
        'warning',
      )
      return
    }
    const target = categories.value.find((c) => c.id === id)
    if (!target) return
    pushUndoSnapshot(`delete-cat:${target.name}`)
    categories.value = categories.value.filter((c) => c.id !== id)
    items.value = items.value.filter((i) => i.categoryId !== id)
    if (settings.value.defaultCategoryId === id) {
      settings.value.defaultCategoryId = INBOX_CATEGORY_ID
    }
    pushToast(`${t.value.toast.deleted}: ${target.name}`, 'warning', true)
  }

  const resolvedDefaultCategoryId = computed<string>(() => {
    const pref = settings.value.defaultCategoryId || INBOX_CATEGORY_ID
    if (categories.value.some((c) => c.id === pref)) return pref
    return INBOX_CATEGORY_ID
  })

  function setDefaultCategory(categoryId: string) {
    const target = categories.value.find((c) => c.id === categoryId)
    if (!target) return
    settings.value.defaultCategoryId = target.id
    pushToast(
      settings.value.locale === 'zh'
        ? `已将「${target.name}」设为默认分类`
        : `Set "${target.name}" as default category`,
      'success',
    )
  }

  function normalizeHostKey(rawUrl: string): string {
    try {
      const normalized = /^https?:\/\//i.test(rawUrl.trim())
        ? rawUrl.trim()
        : `https://${rawUrl.trim()}`
      const u = new URL(normalized)
      const path = u.pathname.replace(/\/+$/, '')
      return `${u.hostname.replace(/^www\./, '').toLowerCase()}${path}`
    } catch {
      return rawUrl.trim().toLowerCase()
    }
  }

  function isUrlCollected(rawUrl: string): boolean {
    const key = normalizeHostKey(rawUrl)
    if (!key) return false
    const hostOnly = key.split('/')[0] || key
    return items.value.some((it) => {
      const itemKey = normalizeHostKey(it.url)
      return itemKey === key || itemKey === hostOnly || itemKey.split('/')[0] === hostOnly
    })
  }

  function collectUrlToInbox(payload: {
    url: string
    title?: string
    icon?: string
    pinned?: boolean
    description?: string
  }): NavItem | null {
    const trimmed = payload.url.trim()
    if (!trimmed) return null
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    let fallbackTitle = trimmed
    try {
      fallbackTitle = new URL(normalized).hostname.replace(/^www\./, '')
    } catch {
      // keep raw
    }

    const key = normalizeHostKey(normalized)
    const existing = items.value.find((it) => {
      const ik = normalizeHostKey(it.url)
      return ik === key || (ik.split('/')[0] === key.split('/')[0] && !normalized.replace(/^https?:\/\/[^/]+/, '').replace(/\/+$/, ''))
    })
    if (existing) {
      if (payload.pinned && !existing.pinned) {
        existing.pinned = true
        pushToast(
          settings.value.locale === 'zh'
            ? `已将「${existing.title}」固定到置顶`
            : `Pinned "${existing.title}"`,
          'success',
        )
      } else {
        pushToast(
          settings.value.locale === 'zh'
            ? `「${existing.title}」已在导航页中`
            : `"${existing.title}" is already in your bookmarks`,
          'info',
        )
      }
      return existing
    }

    categories.value = ensureInboxCategory(categories.value)
    const inboxItems = items.value.filter((i) => i.categoryId === INBOX_CATEGORY_ID)
    const created: NavItem = {
      id: uid('item'),
      categoryId: INBOX_CATEGORY_ID,
      title: (payload.title || '').trim() || fallbackTitle,
      url: normalized,
      description: (payload.description || '').trim(),
      icon: (payload.icon || '').trim() || faviconForUrl(normalized),
      tags: [],
      pinned: Boolean(payload.pinned),
      clicks: 0,
      lastVisitedAt: null,
      order: inboxItems.length,
    }
    pushUndoSnapshot(`collect:${created.title}`)
    items.value.push(created)
    pushToast(
      settings.value.locale === 'zh'
        ? payload.pinned
          ? `已添加到 Inbox 并置顶：${created.title}`
          : `已一键收录至 Inbox：${created.title}`
        : payload.pinned
          ? `Added & pinned to Inbox: ${created.title}`
          : `Saved to Inbox: ${created.title}`,
      'success',
      true,
    )
    return created
  }

  function toggleCategoryCollapse(id: string) {
    const target = categories.value.find((c) => c.id === id)
    if (target) target.collapsed = !target.collapsed
  }

  function setAllCategoriesCollapsed(collapsed: boolean) {
    categories.value.forEach((c) => {
      c.collapsed = collapsed
    })
  }

  function batchAddItems(
    categoryId: string,
    parsed: Array<{ title: string; url: string; description: string; icon?: string }>,
    options: { includeDesc: boolean; includeIcon: boolean },
  ) {
    if (parsed.length === 0) return
    pushUndoSnapshot('batch-add')
    let orderStart = items.value.filter((i) => i.categoryId === categoryId).length
    for (const entry of parsed) {
      const url = normalizeUrl(entry.url)
      if (!url) continue
      items.value.push({
        id: uid('site'),
        categoryId,
        title: entry.title.trim() || url,
        url,
        description: options.includeDesc ? entry.description.trim() : '',
        icon: options.includeIcon ? entry.icon?.trim() || faviconForUrl(url) : '',
        tags: [],
        pinned: false,
        clicks: 0,
        lastVisitedAt: null,
        order: orderStart++,
      })
    }
    pushToast(`${t.value.toast.batchAdded} (${parsed.length})`, 'success', true)
  }

  // Atmosphere Profile Management
  function selectProfile(id: string) {
    if (profiles.value.some((p) => p.id === id)) {
      settings.value.activeProfileId = id
    }
  }

  function updateActiveProfile(patch: Partial<Omit<AtmosphereProfile, 'id'>>) {
    const target = profiles.value.find((p) => p.id === activeProfile.value.id)
    if (target) {
      Object.assign(target, patch)
    }
  }

  function createCustomProfile(name?: string): AtmosphereProfile {
    const base = deepClone(activeProfile.value)
    const created: AtmosphereProfile = {
      ...base,
      id: uid('profile'),
      name: name?.trim() || `${t.value.drawer.newProfile} ${profiles.value.length + 1}`,
      icon: 'palette',
      isBuiltin: false,
    }
    profiles.value.push(created)
    settings.value.activeProfileId = created.id
    pushToast(t.value.toast.profileCreated, 'success')
    return created
  }

  function deleteProfile(id: string) {
    if (profiles.value.length <= 1) return
    profiles.value = profiles.value.filter((p) => p.id !== id)
    if (settings.value.activeProfileId === id) {
      settings.value.activeProfileId = profiles.value[0]!.id
    }
  }

  function exportConfig(): NavigationConfigExport {
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      categories: categories.value,
      items: items.value,
      searchEngines: searchEngines.value,
      profiles: profiles.value,
      settings: settings.value,
    }
  }

  function importConfig(data: Partial<NavigationConfigExport>) {
    pushUndoSnapshot('import-json', true)
    if (Array.isArray(data.categories) && data.categories.length > 0) {
      categories.value = ensureInboxCategory(data.categories)
    }
    if (Array.isArray(data.items)) {
      items.value = normalizeIncomingItems(data.items)
    }
    if (Array.isArray(data.searchEngines) && data.searchEngines.length > 0) {
      searchEngines.value = data.searchEngines
    }
    if (Array.isArray(data.profiles) && data.profiles.length > 0) {
      profiles.value = data.profiles
    }
    if (data.settings) {
      mergeIncomingSettings(data.settings)
    }
    pushToast(t.value.toast.imported, 'success', true)
  }

  async function pushToCloud(): Promise<boolean> {
    return pushToCloudInternal(false)
  }

  async function pullFromCloud(): Promise<boolean> {
    return pullFromCloudInternal(false)
  }

  async function syncBidirectional(): Promise<boolean> {
    const ok = await syncBidirectionalInternal(false)
    if (ok) void fetchCloudHistory()
    return ok
  }

  function resolveSyncHistoryBase(): string {
    const ep = resolveSyncEndpoint(cloudSync.value.endpoint)
    if (!ep) return `${DEFAULT_CLOUD_ORIGIN}/api/sync`
    return ep.replace(/\/+$/, '')
  }

  async function fetchCloudHistory(): Promise<CloudSnapshotMeta[]> {
    if (cloudSync.value.provider !== 'rest') {
      cloudHistory.value = []
      return []
    }
    try {
      const res = await fetch(`${resolveSyncHistoryBase()}/history`, {
        method: 'GET',
        headers: buildSyncHeaders(),
      })
      if (!res.ok) return cloudHistory.value
      const data = (await res.json()) as { snapshots?: CloudSnapshotMeta[] }
      cloudHistory.value = Array.isArray(data.snapshots) ? data.snapshots : []
      return cloudHistory.value
    } catch {
      return cloudHistory.value
    }
  }

  async function restoreCloudSnapshot(id: string): Promise<boolean> {
    if (!id || cloudSync.value.provider !== 'rest') return false
    markSyncState('syncing')
    try {
      const res = await fetch(`${resolveSyncHistoryBase()}/restore`, {
        method: 'POST',
        headers: buildSyncHeaders(),
        body: JSON.stringify({ id }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const pulled = await pullFromCloudInternal(true)
      await fetchCloudHistory()
      if (pulled) {
        pushToast(
          settings.value.locale === 'zh'
            ? '已成功还原到所选历史版本（原版本已自动备份）'
            : 'Restored selected history snapshot (previous state backed up)',
          'success',
        )
      }
      return pulled
    } catch {
      markSyncState('error')
      pushToast(
        settings.value.locale === 'zh' ? '历史版本还原失败' : 'Failed to restore snapshot',
        'error',
      )
      return false
    }
  }

  function resolveFontsApiBase(): string {
    const syncEp = resolveSyncEndpoint(cloudSync.value.endpoint)
    if (syncEp.endsWith('/api/sync')) {
      return syncEp.replace(/\/api\/sync$/, '/api/fonts')
    }
    if (isHttpOrigin()) {
      return '/api/fonts'
    }
    return `${DEFAULT_CLOUD_ORIGIN}/api/fonts`
  }

  async function fetchCloudFonts(): Promise<CloudFontMeta[]> {
    try {
      const res = await fetch(resolveFontsApiBase(), { method: 'GET' })
      if (!res.ok) return []
      const data = (await res.json()) as { fonts?: CloudFontMeta[] }
      cloudFonts.value = Array.isArray(data.fonts) ? data.fonts : []
      return cloudFonts.value
    } catch {
      return []
    }
  }

  async function uploadCloudFont(file: File, target: 'latin' | 'cjk'): Promise<CloudFontMeta | null> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': file.type || 'application/octet-stream',
        'X-Font-Name': encodeURIComponent(file.name),
        'X-Font-Target': target,
      }
      if (cloudSync.value.token.trim()) {
        headers.Authorization = `Bearer ${cloudSync.value.token.trim()}`
      }
      const res = await fetch(resolveFontsApiBase(), {
        method: 'POST',
        headers,
        body: file,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as { font?: CloudFontMeta; fonts?: CloudFontMeta[] }
      if (Array.isArray(data.fonts)) {
        cloudFonts.value = data.fonts
      }
      if (data.font) {
        applyCloudFont(data.font, target)
        pushToast(`${data.font.name} uploaded`, 'success')
        return data.font
      }
      return null
    } catch {
      pushToast(t.value.toast.syncFailed, 'error')
      return null
    }
  }

  function applyCloudFont(font: CloudFontMeta, target: 'latin' | 'cjk') {
    const base = resolveFontsApiBase()
    const resolvedUrl = base.startsWith('http')
      ? `${base.replace(/\/api\/fonts$/, '')}${font.url}`
      : font.url
    if (target === 'latin') {
      settings.value.fonts.latinFamily = font.name
      settings.value.fonts.latinUrl = resolvedUrl
    } else {
      settings.value.fonts.cjkFamily = font.name
      settings.value.fonts.cjkUrl = resolvedUrl
    }
  }

  async function deleteCloudFont(id: string): Promise<boolean> {
    try {
      const headers: Record<string, string> = {}
      if (cloudSync.value.token.trim()) {
        headers.Authorization = `Bearer ${cloudSync.value.token.trim()}`
      }
      const res = await fetch(`${resolveFontsApiBase()}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as { fonts?: CloudFontMeta[] }
      if (Array.isArray(data.fonts)) {
        cloudFonts.value = data.fonts
      } else {
        cloudFonts.value = cloudFonts.value.filter((f) => f.id !== id)
      }
      return true
    } catch {
      pushToast(t.value.toast.syncFailed, 'error')
      return false
    }
  }

  function localIconKeywordFallback(desc: string): string[] {
    const text = desc.toLowerCase()
    const rules: Array<[RegExp, string[]]> = [
      [/书|图书|电子书|阅读|文献|论文|epub|book|read|pdf/, ['book', 'book-open', 'library', 'bookmark']],
      [/视频|影视|电影|番剧|字幕|录屏|剪辑|b站|video|film|youtube/, ['video', 'film', 'play', 'tv', 'clapperboard']],
      [/音乐|音频|播客|歌|music|audio|sound/, ['music', 'headphones', 'disc', 'radio']],
      [/云|网盘|存储|备份|同步|drive|cloud|disk/, ['cloud', 'hard-drive', 'folder', 'database']],
      [/代码|编程|开发|前端|后端|算法|linux|git|code|dev|tech/, ['code', 'terminal', 'cpu', 'git-branch', 'braces']],
      [/ai|智能|模型|对话|机器人|llm|gpt|claude|gemini/, ['sparkles', 'bot', 'brain', 'wand']],
      [/设计|图标|字体|画|素材|配色|ui|figma|design|art/, ['palette', 'pen-tool', 'image', 'layers', 'figma']],
      [/邮箱|邮件|mail|email|outlook|gmail/, ['mail', 'inbox', 'send']],
      [/论坛|社区|讨论|问答|社交|forum|reddit|chat/, ['message-square', 'messages-square', 'users', 'globe']],
      [/搜索|百科|词典|查询|search|wiki/, ['search', 'compass', 'globe', 'telescope']],
      [/工具|转换|压缩|计算|效率|tool|util/, ['wrench', 'hammer', 'sliders', 'zap']],
      [/经济|金融|新闻|资讯|市场|news|econ|finance/, ['newspaper', 'trending-up', 'bar-chart', 'landmark']],
      [/英语|外语|翻译|单词|english|translate/, ['languages', 'globe', 'book-a', 'graduation-cap']],
      [/数学|科学|学术|math|science|arxiv/, ['sigma', 'calculator', 'atom', 'flask-conical']],
    ]
    const matched = new Set<string>()
    for (const [re, words] of rules) {
      if (re.test(text)) {
        words.forEach((w) => matched.add(w))
      }
    }
    const asciiWords = text.match(/[a-z][a-z0-9-]{2,}/g) || []
    asciiWords.slice(0, 3).forEach((w) => matched.add(w))
    if (matched.size === 0) {
      return ['globe', 'bookmark', 'link', 'star']
    }
    return Array.from(matched).slice(0, 6)
  }

  async function suggestIconKeywords(
    description: string,
  ): Promise<{ keywords: string[]; usedAi: boolean; error?: string }> {
    const prompt = description.trim()
    if (!prompt) return { keywords: [], usedAi: false }

    const endpoint = aiConfig.value.endpoint.trim()
    const apiKey = aiConfig.value.apiKey.trim()
    const model = aiConfig.value.model.trim() || 'gpt-4o-mini'
    const isLocalOllama = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(endpoint)

    if (!endpoint || (!apiKey && !isLocalOllama)) {
      return { keywords: localIconKeywordFallback(prompt), usedAi: false }
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [
            {
              role: 'system',
              content:
                'You are an icon keyword assistant for Iconify (Simple Icons, Lucide, Remix, Feather, FontAwesome, Logos). Given a user description of a website or category in any language, return ONLY a valid JSON array of 4 to 6 short lowercase English icon search keywords (single words or brand slugs, e.g. ["book","library","ebook","bookmark"]). No markdown fences, no explanation.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const rawContent = data.choices?.[0]?.message?.content?.trim() || ''
      const arrayMatch = rawContent.match(/\[[\s\S]*\]/)
      let parsed: string[] = []
      if (arrayMatch) {
        const arr = JSON.parse(arrayMatch[0]) as unknown
        if (Array.isArray(arr)) {
          parsed = arr
            .map((x) => String(x).trim().toLowerCase())
            .filter((x) => /^[a-z0-9][a-z0-9 -]{0,28}$/.test(x))
        }
      }
      if (parsed.length === 0) {
        parsed = rawContent
          .split(/[,\n]/)
          .map((s) => s.replace(/^["'\-\d.\s]+|["'\s]+$/g, '').toLowerCase())
          .filter((x) => /^[a-z0-9][a-z0-9 -]{0,28}$/.test(x))
      }
      if (parsed.length === 0) {
        return { keywords: localIconKeywordFallback(prompt), usedAi: false }
      }
      return { keywords: Array.from(new Set(parsed)).slice(0, 6), usedAi: true }
    } catch (err) {
      return {
        keywords: localIconKeywordFallback(prompt),
        usedAi: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }

  async function aiParseSiteDraft(input: string): Promise<{
    title: string
    url: string
    description: string
    categoryId: string
    tags: string[]
    usedAi: boolean
  } | null> {
    const raw = input.trim()
    if (!raw) return null

    const urlMatch = raw.match(/https?:\/\/[^\s,，。)]+|[a-z0-9.-]+\.[a-z]{2,}(\/[^\s,，。)]*)?/i)
    const fallbackUrl = urlMatch ? normalizeUrl(urlMatch[0]) : ''
    const fallbackTitle = (() => {
      if (!fallbackUrl) return raw.slice(0, 32)
      try {
        return new URL(fallbackUrl).hostname.replace(/^www\./, '')
      } catch {
        return fallbackUrl
      }
    })()

    const defaultCatId = sortedCategories.value[0]?.id || ''
    const endpoint = aiConfig.value.endpoint.trim()
    const apiKey = aiConfig.value.apiKey.trim()
    const model = aiConfig.value.model.trim() || 'gpt-4o-mini'
    const isLocalOllama = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(endpoint)

    if (!endpoint || (!apiKey && !isLocalOllama)) {
      return {
        title: fallbackTitle,
        url: fallbackUrl,
        description: raw.replace(urlMatch?.[0] || '', '').trim(),
        categoryId: defaultCatId,
        tags: [],
        usedAi: false,
      }
    }

    try {
      const catList = sortedCategories.value.map((c) => `${c.id}: ${c.name}`).join('\n')
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content: `You help add bookmarks to a navigation homepage. Given a user request or URL, return ONLY a JSON object with keys: "title" (concise site name), "url" (valid https URL), "description" (brief 1-sentence description in the user's language), "categoryId" (choose the best matching id from the list below), "tags" (array of 1-3 short tags). No markdown fences.\nAvailable categories:\n${catList}`,
            },
            { role: 'user', content: raw },
          ],
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const content = data.choices?.[0]?.message?.content?.trim() || ''
      const objMatch = content.match(/\{[\s\S]*\}/)
      if (!objMatch) throw new Error('No JSON object')
      const parsed = JSON.parse(objMatch[0]) as Record<string, unknown>
      const validCat = sortedCategories.value.some((c) => c.id === parsed.categoryId)
        ? String(parsed.categoryId)
        : defaultCatId
      return {
        title: String(parsed.title || fallbackTitle).trim(),
        url: normalizeUrl(String(parsed.url || fallbackUrl)),
        description: String(parsed.description || '').trim(),
        categoryId: validCat,
        tags: Array.isArray(parsed.tags) ? parsed.tags.map((x) => String(x).trim()).filter(Boolean) : [],
        usedAi: true,
      }
    } catch {
      return {
        title: fallbackTitle,
        url: fallbackUrl,
        description: raw.replace(urlMatch?.[0] || '', '').trim(),
        categoryId: defaultCatId,
        tags: [],
        usedAi: false,
      }
    }
  }

  function toggleSearchEngine(id: string) {
    const target = searchEngines.value.find((e) => e.id === id)
    if (!target) return
    if (!target.enabled && enabledSearchEngines.value.length >= 5) {
      pushToast(t.value.toast.maxEngines, 'warning')
      return
    }
    target.enabled = !target.enabled
  }

  function addSearchEngine(name: string, urlTemplate: string) {
    if (!name.trim() || !urlTemplate.includes('{q}')) return
    const canEnable = enabledSearchEngines.value.length < 5
    searchEngines.value.push({
      id: uid('eng'),
      name: name.trim(),
      urlTemplate: urlTemplate.trim(),
      shortcut: name.trim().slice(0, 2).toLowerCase(),
      enabled: canEnable,
    })
  }

  function removeSearchEngine(id: string) {
    searchEngines.value = searchEngines.value.filter((e) => e.id !== id)
  }

  function setCategoryViewMode(mode: CategoryViewMode): boolean {
    if (!isViewComboAllowed(mode, settings.value.viewMode)) {
      return false
    }
    settings.value.categoryViewMode = mode
    return true
  }

  function setViewMode(mode: ViewMode): boolean {
    if (!isViewComboAllowed(settings.value.categoryViewMode, mode)) {
      return false
    }
    settings.value.viewMode = mode
    return true
  }

  const isCurrentViewDefault = computed(
    () =>
      settings.value.categoryViewMode === settings.value.defaultCategoryViewMode &&
      settings.value.viewMode === settings.value.defaultViewMode,
  )

  function setDefaultViewCombo(catMode: CategoryViewMode, siteMode: ViewMode, applyNow = false): boolean {
    if (!isViewComboAllowed(catMode, siteMode)) return false
    settings.value.defaultCategoryViewMode = catMode
    settings.value.defaultViewMode = siteMode
    if (applyNow) {
      settings.value.categoryViewMode = catMode
      settings.value.viewMode = siteMode
    }
    const catName = t.value.views.categoryModes[catMode]
    const siteName = t.value.views[siteMode]
    pushToast(
      settings.value.locale === 'zh'
        ? `已设为默认视图：${catName} · ${siteName}`
        : `Default view set: ${catName} · ${siteName}`,
      'success',
    )
    return true
  }

  function saveCurrentViewAsDefault() {
    setDefaultViewCombo(settings.value.categoryViewMode, settings.value.viewMode, false)
  }

  // Personal Board Multi-Document Helpers (pure computed — never mutates state inside getter)
  const boardDocs = computed<BoardDoc[]>(() => {
    if (Array.isArray(settings.value.boardDocs) && settings.value.boardDocs.length > 0) {
      return settings.value.boardDocs
    }
    return ensureBoardDocsList(settings.value).docs
  })

  const activeBoardDoc = computed<BoardDoc>(() => {
    const list = boardDocs.value
    return list.find((d) => d.id === settings.value.activeBoardDocId) ?? list[0]!
  })

  function syncLegacyBoardFields(doc: BoardDoc) {
    settings.value.boardTitle = doc.title
    settings.value.boardIcon = doc.icon
    settings.value.boardMarkdown = doc.markdown
  }

  function selectBoardDoc(id: string) {
    const target = boardDocs.value.find((d) => d.id === id)
    if (!target) return
    settings.value.activeBoardDocId = target.id
    syncLegacyBoardFields(target)
  }

  function stepBoardDoc(delta: number) {
    const list = boardDocs.value
    if (list.length <= 1) return
    const idx = Math.max(0, list.findIndex((d) => d.id === activeBoardDoc.value.id))
    const nextIdx = (idx + delta + list.length) % list.length
    selectBoardDoc(list[nextIdx]!.id)
  }

  function createBoardDoc(title?: string, icon = 'lucide:file-text'): BoardDoc {
    const list = boardDocs.value
    const nextNum = list.length + 1
    const created: BoardDoc = {
      id: uid('bdoc'),
      title:
        title?.trim() ||
        (settings.value.locale === 'zh' ? `看板文档 ${nextNum}` : `Board Note ${nextNum}`),
      icon,
      markdown: '',
      updatedAt: Date.now(),
    }
    settings.value.boardDocs = [...list, created]
    settings.value.activeBoardDocId = created.id
    syncLegacyBoardFields(created)
    return created
  }

  function updateBoardDoc(id: string, patch: Partial<Omit<BoardDoc, 'id'>>) {
    const list = boardDocs.value
    const nextList = list.map((d) =>
      d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d,
    )
    settings.value.boardDocs = nextList
    const updated = nextList.find((d) => d.id === id)
    if (updated && settings.value.activeBoardDocId === id) {
      syncLegacyBoardFields(updated)
    }
  }

  function deleteBoardDoc(id: string) {
    const list = boardDocs.value
    if (list.length <= 1) return
    const nextList = list.filter((d) => d.id !== id)
    settings.value.boardDocs = nextList
    if (settings.value.activeBoardDocId === id) {
      settings.value.activeBoardDocId = nextList[0]!.id
      syncLegacyBoardFields(nextList[0]!)
    }
  }

  function toggleDiyMode(force?: boolean) {
    diyMode.value = typeof force === 'boolean' ? force : !diyMode.value
    if (!diyMode.value) {
      selectedDiyTarget.value = null
    }
  }

  function diyKeyFor(target: DiyTargetInfo, scope: 'single' | 'group' = diyScope.value): string {
    return scope === 'group' ? `group:${target.group}` : target.id
  }

  function getDiyConfig(key: string): DiyStyleConfig {
    return settings.value.diyStyles?.[key] || {}
  }

  function updateDiyStyle(key: string, patch: Partial<DiyStyleConfig>) {
    const prev = settings.value.diyStyles?.[key] || {}
    const next: DiyStyleConfig = { ...prev, ...patch }
    // Clean empty/default keys to keep stored config compact
    const cleaned: DiyStyleConfig = {}
    for (const [k, v] of Object.entries(next)) {
      if (v !== undefined && v !== '' && v !== 'default') {
        ;(cleaned as Record<string, unknown>)[k] = v
      }
    }
    const nextMap = { ...(settings.value.diyStyles || {}) }
    if (hasActiveDiyStyle(cleaned)) {
      nextMap[key] = cleaned
    } else {
      delete nextMap[key]
    }
    settings.value.diyStyles = nextMap
  }

  function replaceDiyStyle(key: string, config: DiyStyleConfig) {
    const nextMap = { ...(settings.value.diyStyles || {}) }
    if (hasActiveDiyStyle(config)) {
      nextMap[key] = deepClone(config)
    } else {
      delete nextMap[key]
    }
    settings.value.diyStyles = nextMap
  }

  function resetDiyStyle(key: string) {
    if (!settings.value.diyStyles?.[key]) return
    const nextMap = { ...(settings.value.diyStyles || {}) }
    delete nextMap[key]
    settings.value.diyStyles = nextMap
  }

  function resetAllDiyStyles() {
    settings.value.diyStyles = {}
    pushToast(
      settings.value.locale === 'zh' ? '已重置全部 DIY 样式' : 'All DIY styles reset',
      'info',
    )
  }

  function getDiyStyleFor(id: string, group?: string) {
    const map = settings.value.diyStyles
    if (!map) return undefined
    const merged = mergeDiyConfigs(group ? map[`group:${group}`] : undefined, map[id])
    if (!merged) return undefined
    return compileDiyStyle(merged)
  }

  function getDiyHoverClassFor(id: string, group?: string): string {
    const map = settings.value.diyStyles
    if (!map) return ''
    const merged = mergeDiyConfigs(group ? map[`group:${group}`] : undefined, map[id])
    return diyHoverClassFor(merged)
  }

  function hasDiyStyleFor(id: string, group?: string): boolean {
    const map = settings.value.diyStyles
    if (!map) return false
    return Boolean(
      hasActiveDiyStyle(map[id]) || (group && hasActiveDiyStyle(map[`group:${group}`])),
    )
  }

  function setSortMode(mode: SortMode) {
    settings.value.sortMode = mode
  }

  function resetToDefaults() {
    pushUndoSnapshot('reset', true)
    categories.value = deepClone(DEFAULT_CATEGORIES)
    items.value = deepClone(DEFAULT_ITEMS)
    searchEngines.value = deepClone(DEFAULT_SEARCH_ENGINES)
    profiles.value = deepClone(DEFAULT_PROFILES)
    const nextSettings = deepClone(DEFAULT_SETTINGS)
    const ensured = ensureBoardDocsList(nextSettings)
    nextSettings.boardDocs = ensured.docs
    nextSettings.activeBoardDocId = ensured.activeId
    settings.value = nextSettings
    applyTypography()
    applyRootSizing()
    pushToast(t.value.toast.resetDone, 'info', true)
  }

  async function refreshLocalCacheStats() {
    localCacheStats.value = await getLocalCacheStats()
    return localCacheStats.value
  }

  async function warmLocalCache(): Promise<void> {
    await warmLocalCacheInternal(false)
  }

  async function purgeLocalCache(): Promise<void> {
    clearFaviconMemoryCache()
    await clearAllLocalCache()
    localCacheStats.value = await getLocalCacheStats()
    pushToast(
      settings.value.locale === 'zh' ? '已清除本地加速缓存' : 'Cleared local fast-load cache',
      'info',
    )
  }

  return {
    categories,
    sortedCategories,
    items,
    searchEngines,
    enabledSearchEngines,
    profiles,
    activeProfile,
    effectiveDarkMode,
    effectivePrimaryHex,
    effectiveGlassPrimaryHex,
    effectiveAccentFg,
    glassSurfaceIsDark,
    settings,
    surfaceClass,
    cloudSync,
    syncState,
    cloudHistory,
    cloudFonts,
    localCacheStats,
    aiConfig,
    searchQuery,
    searchOpen,
    activeTagFilter,
    allTags,
    toasts,
    undoStack,
    showStartupModal,
    hasBrowserHistory,
    isExtensionRuntime,
    historyRecentDomains,
    historyFrequentDomains,
    t,
    matchingItems,
    pinnedItems,
    recentItems,
    frequentItems,
    itemsForCategory,
    recordVisit,
    addItem,
    updateItem,
    deleteItem,
    batchDeleteItems,
    batchMoveItems,
    togglePin,
    reorderItem,
    reorderCategory,
    moveItemToSubcategory,
    addCategory,
    updateCategory,
    deleteCategory,
    addSubcategory,
    deleteSubcategory,
    toggleSubcategoryCollapse,
    resolvedDefaultCategoryId,
    setDefaultCategory,
    isUrlCollected,
    collectUrlToInbox,
    toggleCategoryCollapse,
    setAllCategoriesCollapsed,
    batchAddItems,
    selectProfile,
    updateActiveProfile,
    createCustomProfile,
    deleteProfile,
    exportConfig,
    importConfig,
    buildExtensionBootstrapPayload,
    pushToCloud,
    pullFromCloud,
    syncBidirectional,
    fetchCloudHistory,
    restoreCloudSnapshot,
    refreshLocalCacheStats,
    warmLocalCache,
    purgeLocalCache,
    fetchCloudFonts,
    uploadCloudFont,
    applyCloudFont,
    deleteCloudFont,
    suggestIconKeywords,
    aiParseSiteDraft,
    toggleSearchEngine,
    addSearchEngine,
    removeSearchEngine,
    setCategoryViewMode,
    setViewMode,
    isCurrentViewDefault,
    setDefaultViewCombo,
    saveCurrentViewAsDefault,
    boardDocs,
    activeBoardDoc,
    selectBoardDoc,
    stepBoardDoc,
    createBoardDoc,
    updateBoardDoc,
    deleteBoardDoc,
    setSortMode,
    diyMode,
    selectedDiyTarget,
    diyScope,
    diyClipboard,
    toggleDiyMode,
    diyKeyFor,
    getDiyConfig,
    updateDiyStyle,
    replaceDiyStyle,
    resetDiyStyle,
    resetAllDiyStyles,
    getDiyStyleFor,
    getDiyHoverClassFor,
    hasDiyStyleFor,
    undoLastAction,
    pushToast,
    resetToDefaults,
  }
}
