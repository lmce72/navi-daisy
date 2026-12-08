export type ViewMode = 'tile' | 'icon' | 'list' | 'category'
export type SortMode = 'manual' | 'name' | 'frequency' | 'recent'
export type ColorMode = 'system' | 'light' | 'dark'
export type BgType = 'none' | 'mesh' | 'color' | 'image'
export type BgMeshPreset = 'aurora' | 'midnight' | 'sunset' | 'ocean' | 'forest'
export type SurfaceStyle = 'glass' | 'solid' | 'minimal' | 'neon'
export type StartupMode = 'full' | 'search' | 'ambient'
export type MobileListMode = 'compact' | 'scroll'
export type IconBoxStyle = 'card' | 'frameless' | 'light-pad'
export type Locale = 'zh' | 'en'

export interface AtmosphereProfile {
  id: string
  name: string
  icon: string
  colorMode: ColorMode
  accentColor: string
  bgType: BgType
  bgMeshPreset: BgMeshPreset
  bgColor: string
  bgColor2: string
  bgImage: string
  bgBlur: number
  bgDim: number
  surfaceStyle: SurfaceStyle
  surfaceOpacity: number
  isBuiltin?: boolean
}

export interface NavItem {
  id: string
  categoryId: string
  title: string
  url: string
  description: string
  icon: string
  tags: string[]
  pinned: boolean
  clicks: number
  lastVisitedAt: number | null
  order: number
}

export interface NavCategory {
  id: string
  name: string
  icon: string
  collapsed: boolean
  order: number
}

export interface SearchEngine {
  id: string
  name: string
  urlTemplate: string
  shortcut: string
  enabled: boolean
  isAI?: boolean
}

export interface HistoryDomainEntry {
  domain: string
  title: string
  url: string
  icon: string
  visits: number
  lastVisitedAt: number
}

export interface CloudFontMeta {
  id: string
  name: string
  target: 'latin' | 'cjk'
  mime: string
  url: string
  size: number
  uploadedAt: string
}

export interface FontSettings {
  latinFamily: string
  latinUrl: string
  cjkFamily: string
  cjkUrl: string
}

export type BrowserShortcutId =
  | 'bookmarks'
  | 'history'
  | 'downloads'
  | 'extensions'
  | 'settings'
  | 'passwords'
  | 'devtools'

export type BrowserScheme = 'auto' | 'chrome' | 'brave' | 'edge'

export interface AppSettings {
  siteTitle: string
  activeProfileId: string
  locale: Locale
  viewMode: ViewMode
  sortMode: SortMode
  pureSearchMode: boolean
  mobileListMode: MobileListMode
  showPinned: boolean
  showPinnedLabels: boolean
  showQuickCardBadges: boolean
  showRecent: boolean
  showFrequent: boolean
  frequentLimit: number
  recentLimit: number
  quickCardPageSize: number
  quickCardCols: number
  showClockCalendar: boolean
  showBoardCard: boolean
  boardTitle: string
  boardIcon: string
  boardMarkdown: string
  showBrowserShortcuts: boolean
  browserScheme: BrowserScheme
  browserShortcuts: Record<BrowserShortcutId, boolean>
  floatingIconLabels: boolean
  showClickCounts: boolean
  showSiteUrl: boolean
  showSiteDesc: boolean
  showSiteTags: boolean
  showAIBar: boolean
  autoLocalCache: boolean
  rememberStartup: boolean
  startupMode: StartupMode
  uiScale: number
  fontSize: number
  iconSize: number
  iconBoxStyle: IconBoxStyle
  fonts: FontSettings
}

export interface NavigationConfigExport {
  version: 2
  exportedAt: string
  categories: NavCategory[]
  items: NavItem[]
  searchEngines: SearchEngine[]
  profiles: AtmosphereProfile[]
  settings: Partial<AppSettings>
  historyDomains?: HistoryDomainEntry[]
}

export interface ToastNotice {
  id: string
  message: string
  type: 'info' | 'success' | 'warning' | 'error'
  canUndo?: boolean
}

export interface UndoSnapshot {
  label: string
  categories: NavCategory[]
  items: NavItem[]
}

export type SyncProvider = 'rest' | 'webdav'

export interface CloudSyncConfig {
  provider: SyncProvider
  endpoint: string
  username: string
  password: string
  token: string
  autoSync: boolean
  lastSyncedAt: string | null
}

export interface AiConfig {
  endpoint: string
  apiKey: string
  model: string
}
