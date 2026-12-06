export type ViewMode = 'tile' | 'icon' | 'list' | 'category'
export type SortMode = 'manual' | 'name' | 'frequency' | 'recent'
export type AmbientScene =
  | 'none'
  | 'aurora'
  | 'midnight'
  | 'sunset'
  | 'ocean'
  | 'forest'
  | 'custom-image'
  | 'custom-color'
export type SurfaceStyle = 'glass' | 'solid' | 'minimal' | 'neon'
export type StartupMode = 'full' | 'search' | 'ambient'
export type MobileListMode = 'compact' | 'scroll'
export type Locale = 'zh' | 'en'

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

export interface AppSettings {
  theme: string
  locale: Locale
  viewMode: ViewMode
  sortMode: SortMode
  ambientScene: AmbientScene
  surfaceStyle: SurfaceStyle
  surfaceOpacity: number
  customBgImage: string
  customBgBlur: number
  customBgDim: number
  customBgColor: string
  customBgColor2: string
  pureSearchMode: boolean
  mobileListMode: MobileListMode
  showPinned: boolean
  showRecent: boolean
  showFrequent: boolean
  showAIBar: boolean
  rememberStartup: boolean
  startupMode: StartupMode
}

export interface NavigationConfigExport {
  version: 1
  exportedAt: string
  categories: NavCategory[]
  items: NavItem[]
  searchEngines: SearchEngine[]
  settings: Partial<AppSettings>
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
